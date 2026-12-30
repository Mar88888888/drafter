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
  tasks?: { own?: { dealt: string[]; claim?: string }; opponent?: { claim?: string } };
  draft: { offered: string[] };
}

const fetchRoom = (roomId: string, token: string) => send('GET', `/rooms/${roomId}`, token);
const tasksOf = async (roomId: string, token: string) =>
  ((await (await fetchRoom(roomId, token)).json()) as View).tasks;
const claimOf = async (roomId: string, token: string) => (await tasksOf(roomId, token))?.own?.claim;

/** A room where the match is over. Alex entered 2-1, which Sam confirms unless told otherwise. */
async function played({ on = true, revealed = false, confirmed = true } = {}) {
  const created = await send('POST', '/rooms', undefined, { nickname: 'Alex' });
  const { roomId, token: creator } = (await created.json()) as { roomId: string; token: string };
  const joined = await send('POST', `/rooms/${roomId}/players`, undefined, { nickname: 'Sam' });
  const { token: second } = (await joined.json()) as { token: string };
  if (on) {
    await send('PUT', `/rooms/${roomId}/tasks`, creator, { on });
    await send('PUT', `/rooms/${roomId}/tasks`, creator, { revealed });
  }
  await send('POST', `/rooms/${roomId}/start`, creator);
  for (const token of [creator, second]) {
    const { draft } = (await (await fetchRoom(roomId, token)).json()) as View;
    await send('PUT', `/rooms/${roomId}/formation`, token, { formation: draft.offered[0] });
    for (let slot = 0; slot < 11; slot += 1) {
      await send('POST', `/rooms/${roomId}/slots/${slot}/cards`, token);
      await send('PUT', `/rooms/${roomId}/slots/${slot}/card`, token, { card: 0 });
    }
  }
  for (const token of on ? [creator, second] : []) {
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

const mark = (roomId: string, token: string | undefined, claim: unknown) =>
  send('PUT', `/rooms/${roomId}/task/claim`, token, { claim });

describe('marking your own task', () => {
  it('FTR-TASK-3-S1-T1 FTR-TASK-3-S1-T2 records the claim of each player', async () => {
    const { roomId, creator, second } = await played();

    expect((await mark(roomId, creator, 'completed')).status).toBe(200);
    expect((await mark(roomId, second, 'not-completed')).status).toBe(200);

    expect(await claimOf(roomId, creator)).toBe('completed');
    expect(await claimOf(roomId, second)).toBe('not-completed');
  });

  it('FTR-TASK-3-S2-T1 is rejected until both players have confirmed the score', async () => {
    const { roomId, creator } = await played({ confirmed: false });

    expect((await mark(roomId, creator, 'completed')).status).toBe(409);
    expect(await claimOf(roomId, creator)).toBeUndefined();
  });

  it('FTR-TASK-3-S5-T1 cannot be changed', async () => {
    const { roomId, creator } = await played();
    await mark(roomId, creator, 'completed');

    expect((await mark(roomId, creator, 'not-completed')).status).toBe(409);
    expect(await claimOf(roomId, creator)).toBe('completed');
  });

  it('FTR-TASK-3-S5-T1 records only one of two claims at once', async () => {
    const { roomId, creator } = await played();
    const claims = ['completed', 'not-completed'];

    const answers = await Promise.all(claims.map((claim) => mark(roomId, creator, claim)));

    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
    const winner = claims[answers.findIndex(({ status }) => status === 200)];
    expect(await claimOf(roomId, creator)).toBe(winner);
  });

  it('FTR-TASK-3-S7-T1 is rejected without a task', async () => {
    const { roomId, creator } = await played({ on: false });

    expect((await mark(roomId, creator, 'completed')).status).toBe(409);
  });

  it('rejects anyone else, and anything that is not a claim', async () => {
    const { roomId, creator } = await played();

    expect((await mark(roomId, undefined, 'completed')).status).toBe(403);
    expect((await mark('nowhere', creator, 'completed')).status).toBe(404);
    expect((await mark(roomId, creator, 'maybe')).status).toBe(400);
    expect(await claimOf(roomId, creator)).toBeUndefined();
  });

  it('FTR-TASK-2-S8-T1 is not sent to the opponent while tasks are secret', async () => {
    const { roomId, creator, second } = await played();
    const before = await tasksOf(roomId, creator);

    expect((await mark(roomId, second, 'completed')).status).toBe(200);

    expect(await tasksOf(roomId, creator)).toEqual(before);
    expect(await (await fetchRoom(roomId, creator)).text()).not.toContain('"claim"');
  });

  it('FTR-TASK-2-S11-T1 is shown to the opponent while tasks are revealed', async () => {
    const { roomId, creator, second } = await played({ revealed: true });

    await mark(roomId, second, 'completed');

    expect((await tasksOf(roomId, creator))!.opponent!.claim).toBe('completed');
  });

  it('FTR-ROOM-4-S2-T1 counts as activity', async () => {
    const { roomId, creator } = await played();
    time += 23 * HOUR;
    await mark(roomId, creator, 'completed');
    time += 23 * HOUR;

    expect((await send('GET', `/rooms/${roomId}`)).status).toBe(200);
  });
});
