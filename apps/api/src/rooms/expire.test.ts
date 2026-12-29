import 'reflect-metadata';
import { PGlite } from '@electric-sql/pglite';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../app.module.ts';
import { MIGRATIONS_FOLDER } from '../db/database.ts';
import { players, rooms } from '../db/schema.ts';

const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;

const client = new PGlite();
const db = drizzle(client);
let app: INestApplication;
let url: string;
/** The time as the API sees it. */
let time = Date.parse('2027-01-01T12:00:00Z');
const now = () => new Date(time);
const pass = (milliseconds: number) => {
  time += milliseconds;
};

async function startApi(sweepMs?: number) {
  const api = await NestFactory.create(AppModule.forRoot(db, { now, sweepMs }), {
    logger: false,
    forceCloseConnections: true,
  });
  await api.listen(0, '127.0.0.1');
  return api;
}

beforeAll(async () => {
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  app = await startApi();
  url = await app.getUrl();
});

beforeEach(async () => {
  await db.delete(rooms);
});

afterAll(async () => {
  await app.close();
  await client.close();
});

const auth = (token?: string): Record<string, string> =>
  token ? { authorization: `Bearer ${token}` } : {};

const post = (path: string, nickname: string) =>
  fetch(`${url}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ nickname }),
  });

const open = (roomId: string, token?: string) =>
  fetch(`${url}/rooms/${roomId}`, { headers: auth(token) });

async function createRoom() {
  const response = await post('/rooms', 'Alex');
  const body = (await response.json()) as { roomId: string; token: string };
  return { roomId: body.roomId, creator: body.token };
}

const join = (roomId: string, nickname = 'Sam') => post(`/rooms/${roomId}/players`, nickname);

async function expectNothingStored() {
  expect(await db.select().from(rooms)).toEqual([]);
  expect(await db.select().from(players)).toEqual([]);
}

describe('deleting inactive rooms', () => {
  it('FTR-ROOM-4-S1-T1 deletes a room 24 hours after its last activity', async () => {
    const { roomId } = await createRoom();
    await join(roomId);
    pass(24 * HOUR);

    expect((await open(roomId)).status).toBe(404);
    await expectNothingStored();
  });

  it('FTR-ROOM-4-S1-T2 keeps a room one minute short of that', async () => {
    const { roomId, creator } = await createRoom();
    pass(24 * HOUR - MINUTE);

    const response = await open(roomId, creator);

    expect(await response.json()).toMatchObject({ status: 'player' });
  });

  it('FTR-ROOM-4-S2-T1 counts joining as activity', async () => {
    const { roomId } = await createRoom();
    pass(23 * HOUR);
    await join(roomId);
    pass(23 * HOUR);

    expect((await open(roomId)).status).toBe(200);
  });

  it('FTR-ROOM-4-S3-T1 counts a player reloading the room as activity', async () => {
    const { roomId, creator } = await createRoom();
    pass(23 * HOUR);
    await open(roomId, creator);
    pass(23 * HOUR);

    expect((await open(roomId)).status).toBe(200);
  });

  it('FTR-ROOM-4-S4-T1 deletes a room whose page is only left open', async () => {
    const sweeping = await startApi(10);
    const page = new AbortController();
    try {
      const { roomId, creator } = await createRoom();
      pass(23 * HOUR);
      const events = await fetch(`${url}/rooms/${roomId}/events`, {
        headers: auth(creator),
        signal: page.signal,
      });
      expect(events.status).toBe(200);
      pass(HOUR);

      // Nobody asks for the room, so the API has to delete it by itself.
      await vi.waitFor(expectNothingStored);
    } finally {
      page.abort();
      await sweeping.close();
    }
  });

  it('FTR-ROOM-4-S5-T1 does not count someone else opening the link', async () => {
    const { roomId } = await createRoom();
    await join(roomId);
    pass(23 * HOUR);
    expect((await open(roomId)).status).toBe(200);
    expect((await join(roomId, 'Kim')).status).toBe(409);
    pass(HOUR);

    expect((await open(roomId)).status).toBe(404);
  });
});
