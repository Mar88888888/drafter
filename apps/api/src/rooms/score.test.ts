import 'reflect-metadata';
import { PGlite } from '@electric-sql/pglite';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.ts';
import { MIGRATIONS_FOLDER } from '../db/database.ts';
import { rooms } from '../db/schema.ts';

const HOUR = 60 * 60 * 1000;

const client = new PGlite();
const db = drizzle(client);
let app: INestApplication;
let url: string;
let time = Date.parse('2027-01-01T12:00:00Z');

beforeAll(async () => {
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  app = await NestFactory.create(AppModule.forRoot(db, { now: () => new Date(time) }), {
    logger: false,
    forceCloseConnections: true,
  });
  await app.listen(0, '127.0.0.1');
  url = await app.getUrl();
});

beforeEach(async () => {
  await db.delete(rooms);
});

afterAll(async () => {
  await app.close();
  await client.close();
});

const send = (method: string, path: string, token?: string, body?: object) =>
  fetch(`${url}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

interface View {
  score?: { final: object | null; entered: { score: object; byYou: boolean } | null };
  tasks?: { own: { dealt: string[] } };
  draft: { offered: string[] };
}

const see = async (roomId: string, token: string) =>
  (await (await send('GET', `/rooms/${roomId}`, token)).json()) as View;
const seen = async (roomId: string, token: string) => (await see(roomId, token)).score;

/** A room where the creator's squad is full, and the second player's has this many cards. */
async function drafted({ tasks = false, cards = 11 } = {}) {
  const created = await send('POST', '/rooms', undefined, { nickname: 'Alex' });
  const { roomId, token: creator } = (await created.json()) as { roomId: string; token: string };
  const joined = await send('POST', `/rooms/${roomId}/players`, undefined, { nickname: 'Sam' });
  const { token: second } = (await joined.json()) as { token: string };
  await send('PUT', `/rooms/${roomId}/tasks`, creator, { on: tasks });
  await send('POST', `/rooms/${roomId}/start`, creator);
  for (const [token, count] of [
    [creator, 11],
    [second, cards],
  ] as const) {
    const [formation] = (await see(roomId, token)).draft.offered;
    await send('PUT', `/rooms/${roomId}/formation`, token, { formation });
    for (let slot = 0; slot < count; slot += 1) {
      await send('POST', `/rooms/${roomId}/slots/${slot}/cards`, token);
      await send('PUT', `/rooms/${roomId}/slots/${slot}/card`, token, { card: 0 });
    }
  }
  return { roomId, creator, second };
}

const enter = (roomId: string, token: string | undefined, score: object) =>
  send('PUT', `/rooms/${roomId}/score`, token, score);
const confirm = (roomId: string, token: string | undefined, score: object) =>
  send('POST', `/rooms/${roomId}/score/confirmation`, token, score);

/** 2-1 for Alex, entered by Alex and confirmed by Sam. */
async function finished() {
  const room = await drafted();
  await enter(room.roomId, room.creator, { own: 2, opponent: 1 });
  await confirm(room.roomId, room.second, { own: 1, opponent: 2 });
  return room;
}

describe('the score', () => {
  it('FTR-MATCH-1-S2-T1 FTR-MATCH-1-S1-T2 can be entered by either player, and is not final yet', async () => {
    const { roomId, creator, second } = await drafted();

    expect((await enter(roomId, second, { own: 2, opponent: 1 })).status).toBe(200);

    expect(await seen(roomId, second)).toEqual({
      final: null,
      entered: { score: { own: 2, opponent: 1 }, byYou: true },
    });
    expect(await seen(roomId, creator)).toEqual({
      final: null,
      entered: { score: { own: 1, opponent: 2 }, byYou: false },
    });
    expect((await enter(roomId, undefined, { own: 0, opponent: 0 })).status).toBe(403);
    expect((await enter('nowhere', creator, { own: 0, opponent: 0 })).status).toBe(404);
  });

  it('FTR-MATCH-1-S1-T1 FTR-MATCH-1-S3-T1 is final once the other player confirms it', async () => {
    const { roomId, creator, second } = await drafted();
    await enter(roomId, creator, { own: 2, opponent: 1 });

    expect((await confirm(roomId, creator, { own: 2, opponent: 1 })).status).toBe(409);
    expect((await confirm(roomId, second, { own: 1, opponent: 2 })).status).toBe(201);

    expect(await seen(roomId, creator)).toEqual({
      final: { own: 2, opponent: 1 },
      entered: null,
    });
  });

  it('FTR-MATCH-1-S3-T2 is final when both enter the same at once', async () => {
    const { roomId, creator, second } = await drafted();

    await Promise.all([
      enter(roomId, creator, { own: 2, opponent: 1 }),
      enter(roomId, second, { own: 1, opponent: 2 }),
    ]);

    expect((await seen(roomId, creator))!.final).toEqual({ own: 2, opponent: 1 });
  });

  it('FTR-MATCH-1-S4-T1 FTR-MATCH-1-S5-T1 is replaced by a different one, which must be confirmed', async () => {
    const { roomId, creator, second } = await drafted();
    await enter(roomId, creator, { own: 2, opponent: 1 });
    await enter(roomId, second, { own: 2, opponent: 2 });

    expect((await confirm(roomId, second, { own: 1, opponent: 2 })).status).toBe(409);
    expect(await seen(roomId, creator)).toEqual({
      final: null,
      entered: { score: { own: 2, opponent: 2 }, byYou: false },
    });
  });

  it('FTR-MATCH-1-S6-T1 is rejected while a squad is not full', async () => {
    const { roomId, creator } = await drafted({ cards: 10 });

    expect((await enter(roomId, creator, { own: 2, opponent: 1 })).status).toBe(409);
    expect(await seen(roomId, creator)).toBeUndefined();
  });

  it('FTR-MATCH-1-S7-T1 FTR-MATCH-1-S7-T2 is rejected until both players have kept a task', async () => {
    const { roomId, creator, second } = await drafted({ tasks: true });
    const keepOne = async (token: string) => {
      const [task] = (await see(roomId, token)).tasks!.own.dealt;
      await send('PUT', `/rooms/${roomId}/task`, token, { task });
    };
    await keepOne(creator);
    expect((await enter(roomId, creator, { own: 2, opponent: 1 })).status).toBe(409);

    await keepOne(second);

    expect((await enter(roomId, creator, { own: 2, opponent: 1 })).status).toBe(200);
  });

  it('FTR-MATCH-1-S8-T1 FTR-MATCH-1-S10-T1 is rejected if it is not a possible score', async () => {
    const { roomId, creator } = await drafted();
    for (const wrong of [
      { own: 100, opponent: 0 },
      { own: -1, opponent: 0 },
      { own: 1.5, opponent: 0 },
      { own: '2', opponent: 1 },
      { own: 2 },
      {},
      { own: 2, opponent: 1, shootout: 'own' },
      { own: 1, opponent: 1, shootout: 'Sam' },
    ]) {
      expect((await enter(roomId, creator, wrong)).status).toBe(400);
    }
    expect((await seen(roomId, creator))!.entered).toBeNull();
  });

  it('FTR-MATCH-1-S9-T1 has the winner of a shoot-out', async () => {
    const { roomId, creator, second } = await drafted();

    await enter(roomId, creator, { own: 1, opponent: 1, shootout: 'opponent' });

    expect((await seen(roomId, second))!.entered!.score).toEqual({
      own: 1,
      opponent: 1,
      shootout: 'own',
    });
  });

  it('FTR-MATCH-1-S11-T1 FTR-MATCH-1-S12-T1 FTR-MATCH-1-S12-T2 changes only once both agree on a correction', async () => {
    const { roomId, creator, second } = await finished();
    await enter(roomId, second, { own: 2, opponent: 2 });
    expect(await seen(roomId, creator)).toEqual({
      final: { own: 2, opponent: 1 },
      entered: { score: { own: 2, opponent: 2 }, byYou: false },
    });

    await confirm(roomId, creator, { own: 2, opponent: 2 });

    expect(await seen(roomId, second)).toEqual({ final: { own: 2, opponent: 2 }, entered: null });
  });

  it('FTR-DRAFT-5-S3-T1 ends the swaps once it is entered', async () => {
    const { roomId, creator, second } = await drafted();
    await enter(roomId, creator, { own: 2, opponent: 1 });

    expect((await send('POST', `/rooms/${roomId}/swaps/0`, second)).status).toBe(409);
  });

  it('FTR-ROOM-4-S2-T1 counts entering and confirming it as activity', async () => {
    const { roomId, creator, second } = await drafted();
    time += 23 * HOUR;
    await enter(roomId, creator, { own: 2, opponent: 1 });
    time += 23 * HOUR;
    await confirm(roomId, second, { own: 1, opponent: 2 });
    time += 23 * HOUR;

    expect((await send('GET', `/rooms/${roomId}`)).status).toBe(200);
  });
});
