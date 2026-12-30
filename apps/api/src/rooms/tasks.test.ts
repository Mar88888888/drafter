import 'reflect-metadata';
import { TASKS } from '@drafter/domain';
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
  tasks?: { revealed: boolean; own?: { dealt: string[]; kept: string | null } };
  draft: { offered: string[] };
}

const see = async (roomId: string, token: string) =>
  (await (await send('GET', `/rooms/${roomId}`, token)).json()) as View;
const own = async (roomId: string, token: string) => (await see(roomId, token)).tasks?.own;

async function fill(roomId: string, token: string, slot: number) {
  await send('POST', `/rooms/${roomId}/slots/${slot}/cards`, token);
  return send('PUT', `/rooms/${roomId}/slots/${slot}/card`, token, { card: 0 });
}

/** A room where each player has one position left to fill. */
async function almostFull({ on = true } = {}) {
  const created = await send('POST', '/rooms', undefined, { nickname: 'Alex' });
  const { roomId, token: creator } = (await created.json()) as { roomId: string; token: string };
  const joined = await send('POST', `/rooms/${roomId}/players`, undefined, { nickname: 'Sam' });
  const { token: second } = (await joined.json()) as { token: string };
  await send('PUT', `/rooms/${roomId}/tasks`, creator, { on });
  await send('POST', `/rooms/${roomId}/start`, creator);
  for (const token of [creator, second]) {
    const [formation] = (await see(roomId, token)).draft.offered;
    await send('PUT', `/rooms/${roomId}/formation`, token, { formation });
    for (let slot = 0; slot < 10; slot += 1) await fill(roomId, token, slot);
  }
  return { roomId, creator, second };
}

async function dealt() {
  const room = await almostFull();
  await fill(room.roomId, room.creator, 10);
  await fill(room.roomId, room.second, 10);
  return room;
}

const keep = (roomId: string, token: string | undefined, task: unknown) =>
  send('PUT', `/rooms/${roomId}/task`, token, { task });

const difficultyOf = (id: string) => TASKS.find((task) => task.id === id)?.difficulty;

describe('choosing a task', () => {
  it('FTR-TASK-1-S5-T1 waits until both squads are full', async () => {
    const { roomId, creator, second } = await almostFull();
    await fill(roomId, creator, 10);
    expect((await see(roomId, creator)).tasks).toEqual({ revealed: false });

    await fill(roomId, second, 10);

    expect(await own(roomId, creator)).toBeDefined();
  });

  it('FTR-TASK-1-S9-T1 deals each player one easy and one hard task, which stay', async () => {
    const { roomId, creator, second } = await dealt();

    for (const token of [creator, second]) {
      const { tasks } = await see(roomId, token);
      expect(tasks).toEqual({
        revealed: false,
        own: { dealt: expect.any(Array) as string[], kept: null },
      });
      expect(tasks!.own!.dealt.map(difficultyOf)).toEqual(['easy', 'hard']);
      expect(await own(roomId, token)).toEqual(tasks!.own);
    }
  });

  it('FTR-TASK-1-S9-T1 deals when both players make their last pick at once', async () => {
    const { roomId, creator, second } = await almostFull();

    await Promise.all([fill(roomId, creator, 10), fill(roomId, second, 10)]);

    expect((await own(roomId, creator))?.dealt).toHaveLength(2);
    expect((await own(roomId, second))?.dealt).toHaveLength(2);
  });

  it('FTR-TASK-6-S4-T1 deals no task while tasks are off', async () => {
    const { roomId, creator, second } = await almostFull({ on: false });
    await fill(roomId, creator, 10);
    await fill(roomId, second, 10);

    expect((await see(roomId, creator)).tasks).toBeUndefined();
  });

  it('FTR-TASK-1-S10-T1 keeps one of the two', async () => {
    const { roomId, creator, second } = await dealt();
    const { dealt: ids } = (await own(roomId, creator))!;

    expect((await keep(roomId, creator, ids[1])).status).toBe(200);

    expect(await own(roomId, creator)).toEqual({ dealt: ids, kept: ids[1] });
    expect((await own(roomId, second))!.kept).toBeNull();
  });

  it('FTR-TASK-1-S10-T2 rejects a task the player was not dealt', async () => {
    const { roomId, creator } = await dealt();
    const { dealt: ids } = (await own(roomId, creator))!;
    const other = TASKS.find(({ id }) => !ids.includes(id))!.id;

    expect((await keep(roomId, creator, other)).status).toBe(400);
    expect((await keep(roomId, creator, undefined)).status).toBe(400);
    expect((await keep(roomId, undefined, ids[0])).status).toBe(403);
    expect((await own(roomId, creator))!.kept).toBeNull();
  });

  it('FTR-TASK-1-S6-T1 rejects a change once a task is kept', async () => {
    const { roomId, creator } = await dealt();
    const { dealt: ids } = (await own(roomId, creator))!;
    await keep(roomId, creator, ids[0]);

    expect((await keep(roomId, creator, ids[1])).status).toBe(409);
    expect((await own(roomId, creator))!.kept).toBe(ids[0]);
  });

  it('FTR-TASK-1-S6-T1 lets only one of two choices at once win', async () => {
    const { roomId, creator } = await dealt();
    const { dealt: ids } = (await own(roomId, creator))!;

    const answers = await Promise.all(ids.map((id) => keep(roomId, creator, id)));

    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
    const winner = ids[answers.findIndex(({ status }) => status === 200)];
    expect((await own(roomId, creator))!.kept).toBe(winner);
  });

  it('FTR-ROOM-4-S2-T1 counts keeping a task as activity', async () => {
    const { roomId, creator } = await dealt();
    const { dealt: ids } = (await own(roomId, creator))!;
    time += 23 * HOUR;
    await keep(roomId, creator, ids[0]);
    time += 23 * HOUR;

    expect((await send('GET', `/rooms/${roomId}`)).status).toBe(200);
  });
});
