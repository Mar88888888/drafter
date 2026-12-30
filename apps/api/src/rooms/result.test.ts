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

const client = new PGlite();
const db = drizzle(client);
let app: INestApplication;
let url: string;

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
  tasks?: { own?: { dealt: string[] } };
  result?: { own: { total: number }; opponent: { total: number }; winner: string | null };
  draft: { offered: string[] };
}

const fetchRoom = (roomId: string, token: string) => send('GET', `/rooms/${roomId}`, token);
const tasksOf = async (roomId: string, token: string) =>
  ((await (await fetchRoom(roomId, token)).json()) as View).tasks;

/** A room with secret tasks where Alex entered 2-1, which Sam may have confirmed. */
async function played({ confirmed }: { confirmed: boolean }) {
  const created = await send('POST', '/rooms', undefined, { nickname: 'Alex' });
  const { roomId, token: creator } = (await created.json()) as { roomId: string; token: string };
  const joined = await send('POST', `/rooms/${roomId}/players`, undefined, { nickname: 'Sam' });
  const { token: second } = (await joined.json()) as { token: string };
  await send('PUT', `/rooms/${roomId}/tasks`, creator, { on: true });
  await send('POST', `/rooms/${roomId}/start`, creator);
  for (const token of [creator, second]) {
    const { draft } = (await (await fetchRoom(roomId, token)).json()) as View;
    await send('PUT', `/rooms/${roomId}/formation`, token, { formation: draft.offered[0] });
    for (let slot = 0; slot < 11; slot += 1) {
      await send('POST', `/rooms/${roomId}/slots/${slot}/cards`, token);
      await send('PUT', `/rooms/${roomId}/slots/${slot}/card`, token, { card: 0 });
    }
  }
  for (const token of [creator, second]) {
    const task = (await tasksOf(roomId, token))!.own!.dealt[0];
    await send('PUT', `/rooms/${roomId}/task`, token, { task });
  }
  await send('PUT', `/rooms/${roomId}/score`, creator, { own: 2, opponent: 1 });
  if (confirmed) {
    const score = { own: 1, opponent: 2 };
    await send('POST', `/rooms/${roomId}/score/confirmation`, second, score);
  }
  return { roomId, creator, second };
}

const resultOf = async (roomId: string, token: string) =>
  ((await (await fetchRoom(roomId, token)).json()) as View).result;
const mark = (roomId: string, token: string, claim: string) =>
  send('PUT', `/rooms/${roomId}/task/claim`, token, { claim });

describe('the result', () => {
  it('FTR-MATCH-2-S8-T1 FTR-MATCH-2-S13-T1 FTR-MATCH-2-S18-T1 is sent to both once both have marked an easy task', async () => {
    const { roomId, creator, second } = await played({ confirmed: true });
    await mark(roomId, creator, 'not-completed');
    expect(await resultOf(roomId, creator)).toBeUndefined();

    await mark(roomId, second, 'completed');

    const alex = { scored: 2, task: 0, shootout: 0, total: 2 };
    const sam = { scored: 1, task: 1, shootout: 0, total: 2 };
    expect(await resultOf(roomId, creator)).toEqual({ own: alex, opponent: sam, winner: null });
    expect(await resultOf(roomId, second)).toEqual({ own: sam, opponent: alex, winner: null });
  });

  it('FTR-MATCH-2-S11-T1 changes when a correction is confirmed', async () => {
    const { roomId, creator, second } = await played({ confirmed: true });
    await mark(roomId, creator, 'completed');
    await mark(roomId, second, 'not-completed');
    const level = { own: 2, opponent: 2 };
    await send('PUT', `/rooms/${roomId}/score`, second, level);
    expect(await resultOf(roomId, creator)).toMatchObject({
      own: { total: 3 },
      opponent: { total: 1 },
    });

    await send('POST', `/rooms/${roomId}/score/confirmation`, creator, level);

    expect(await resultOf(roomId, creator)).toMatchObject({
      own: { total: 3 },
      opponent: { total: 2 },
      winner: 'own',
    });
  });
});
