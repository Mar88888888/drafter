import 'reflect-metadata';
import { PGlite } from '@electric-sql/pglite';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.ts';
import { MIGRATIONS_FOLDER } from '../db/database.ts';
import { players, rooms } from '../db/schema.ts';

const client = new PGlite();
const db = drizzle(client);
let app: INestApplication;
let url: string;
const openPages: AbortController[] = [];

beforeAll(async () => {
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  app = await NestFactory.create(AppModule.forRoot(db), {
    logger: false,
    forceCloseConnections: true,
  });
  await app.listen(0, '127.0.0.1');
  url = await app.getUrl();
});

beforeEach(async () => {
  await db.delete(rooms);
});

afterEach(() => {
  for (const page of openPages.splice(0)) page.abort();
});

afterAll(async () => {
  await app.close();
  await client.close();
});

const auth = (token?: string): Record<string, string> =>
  token ? { authorization: `Bearer ${token}` } : {};

async function post(path: string, nickname: string) {
  const response = await fetch(`${url}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ nickname }),
  });
  return {
    status: response.status,
    body: (await response.json()) as { roomId: string; token: string },
  };
}

const view = async (roomId: string, token?: string) =>
  (await (await fetch(`${url}/rooms/${roomId}`, { headers: auth(token) })).json()) as object;

async function createRoom() {
  const { body } = await post('/rooms', 'Alex');
  return { roomId: body.roomId, creator: body.token };
}

async function fullRoom() {
  const room = await createRoom();
  const { body } = await post(`/rooms/${room.roomId}/players`, 'Sam');
  return { ...room, second: body.token };
}

/** A page of the room that stays open until it is closed. */
async function openPage(roomId: string, token: string) {
  const page = new AbortController();
  openPages.push(page);
  const response = await fetch(`${url}/rooms/${roomId}/events`, {
    headers: auth(token),
    signal: page.signal,
  });
  expect(response.status).toBe(200);
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let received = '';
  let latest: unknown;

  return {
    close: () => page.abort(),
    received: () => received,
    /** Reads until the server's latest message matches. The test times out if it never does. */
    async sees(expected: object) {
      const matches = () =>
        Object.entries(expected).every(
          ([key, value]) => (latest as Record<string, unknown> | undefined)?.[key] === value,
        );
      while (!matches()) {
        const { value, done } = await reader.read();
        if (done) throw new Error('The server ended the stream');
        received += value;
        const data = received.match(/^data: .*(?=\n\n)/gm)?.at(-1);
        if (data) latest = JSON.parse(data.slice('data: '.length));
      }
    },
  };
}

describe('returning to a room', () => {
  it('FTR-ROOM-3-S1-T1 gives a player the same place after a reload', async () => {
    const { roomId, second } = await fullRoom();

    const before = await view(roomId, second);

    expect(before).toMatchObject({ status: 'player', opponent: 'Alex' });
    expect(await view(roomId, second)).toEqual(before);
    expect(await db.select().from(players)).toHaveLength(2);
  });

  it('FTR-ROOM-3-S1-T2 puts the creator back and leaves the second place free', async () => {
    const { roomId, creator } = await createRoom();

    expect(await view(roomId, creator)).toMatchObject({ status: 'player', opponent: null });
    expect(await view(roomId)).toMatchObject({ status: 'open' });
  });

  it('FTR-ROOM-3-S2-T1 does not give a place back without the token', async () => {
    const { roomId } = await fullRoom();

    expect(await view(roomId)).toEqual({ roomId, status: 'full' });
    const events = await fetch(`${url}/rooms/${roomId}/events`);
    expect(events.status).toBe(403);
  });

  it('FTR-ROOM-3-S2-T2 does not accept the token of another room', async () => {
    const other = await createRoom();
    const { roomId } = await fullRoom();

    expect(await view(roomId, other.creator)).toEqual({ roomId, status: 'full' });
    const events = await fetch(`${url}/rooms/${roomId}/events`, { headers: auth(other.creator) });
    expect(events.status).toBe(403);
  });

  it('FTR-ROOM-3-S3-T1 keeps the place of a player who closed the page', async () => {
    const { roomId, creator, second } = await fullRoom();
    const mine = await openPage(roomId, creator);
    const theirs = await openPage(roomId, second);
    theirs.close();
    await mine.sees({ opponentOffline: true });

    expect((await post(`/rooms/${roomId}/players`, 'Kim')).status).toBe(409);
    expect(await view(roomId, second)).toMatchObject({ status: 'player', opponent: 'Alex' });
  });
});

describe('an offline opponent', () => {
  it('FTR-ROOM-3-S4-T1 is shown when their only page closes', async () => {
    const { roomId, creator, second } = await fullRoom();
    const mine = await openPage(roomId, creator);
    const theirs = await openPage(roomId, second);
    await mine.sees({ opponentOffline: false });

    theirs.close();

    await mine.sees({ opponentOffline: true });
    expect(await view(roomId, creator)).toMatchObject({ opponentOffline: true });
  });

  it('FTR-ROOM-3-S4-T2 is no longer shown when they open the room again', async () => {
    const { roomId, creator, second } = await fullRoom();
    const mine = await openPage(roomId, creator);
    await mine.sees({ opponentOffline: true });

    await openPage(roomId, second);

    await mine.sees({ opponentOffline: false });
  });

  it('FTR-ROOM-3-S4-T3 is not shown while one of their two tabs is open', async () => {
    const { roomId, creator, second } = await fullRoom();
    const mine = await openPage(roomId, creator);
    const firstTab = await openPage(roomId, second);
    await openPage(roomId, second);

    firstTab.close();
    // Give the server time to notice, then make it send the room again.
    await new Promise((resolve) => setTimeout(resolve, 100));
    await openPage(roomId, creator);

    await mine.sees({ opponentOffline: false });
    expect(await view(roomId, creator)).toMatchObject({ opponentOffline: false });
  });

  it('FTR-ROOM-2-S7-T1 reaches the creator as soon as the second player joins', async () => {
    const { roomId, creator } = await createRoom();
    const mine = await openPage(roomId, creator);
    await mine.sees({ opponent: null });

    await post(`/rooms/${roomId}/players`, 'Sam');

    await mine.sees({ opponent: 'Sam' });
  });

  it("FTR-ROOM-2-S6-T1 is reported without the opponent's token", async () => {
    const { roomId, creator, second } = await fullRoom();
    const mine = await openPage(roomId, creator);
    await openPage(roomId, second);
    await mine.sees({ opponentOffline: false });

    expect(mine.received()).not.toContain(second);
    expect(mine.received()).not.toContain(creator);
  });
});
