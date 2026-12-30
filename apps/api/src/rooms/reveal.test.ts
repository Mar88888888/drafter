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
  tasks?: { own?: { dealt: string[]; kept: string }; opponent?: object };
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

describe('revealing secret tasks', () => {
  it('FTR-TASK-5-S7-T2 FTR-TASK-5-S7-T1 FTR-TASK-5-S6-T1 happens when the score is confirmed', async () => {
    const { roomId, creator, second } = await played({ confirmed: false });
    for (const token of [creator, second]) {
      expect((await tasksOf(roomId, token))!.opponent).toEqual({ difficulty: 'easy' });
    }

    const score = { own: 1, opponent: 2 };
    await send('POST', `/rooms/${roomId}/score/confirmation`, second, score);

    for (const [token, other] of [
      [creator, second],
      [second, creator],
    ] as const) {
      const { dealt, kept } = (await tasksOf(roomId, other))!.own!;
      expect((await tasksOf(roomId, token))!.opponent).toEqual({ difficulty: 'easy', dealt, kept });
    }
  });

  it('FTR-TASK-5-S8-T1 shows a claim as soon as it is recorded', async () => {
    const { roomId, creator, second } = await played({ confirmed: true });

    await send('PUT', `/rooms/${roomId}/task/claim`, second, { claim: 'completed' });

    expect((await tasksOf(roomId, creator))!.opponent).toMatchObject({ claim: 'completed' });
  });
});
