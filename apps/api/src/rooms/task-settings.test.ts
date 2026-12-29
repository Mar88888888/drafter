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

async function room() {
  const created = (await (
    await send('POST', '/rooms', undefined, { nickname: 'Alex' })
  ).json()) as { roomId: string; token: string };
  const { roomId, token: creator } = created;
  const joined = await send('POST', `/rooms/${roomId}/players`, undefined, { nickname: 'Sam' });
  const { token: second } = (await joined.json()) as { token: string };
  return { roomId, creator, second };
}

const change = (roomId: string, token: string | undefined, body: object) =>
  send('PUT', `/rooms/${roomId}/tasks`, token, body);
const start = (roomId: string, token: string) => send('POST', `/rooms/${roomId}/start`, token);
const tasks = async (roomId: string, token: string) =>
  ((await (await send('GET', `/rooms/${roomId}`, token)).json()) as { tasks?: object }).tasks;

describe('the task settings', () => {
  it('FTR-TASK-6-S1-T1 are off for a new room', async () => {
    const { roomId, creator } = await room();

    expect(await tasks(roomId, creator)).toBeUndefined();
  });

  it('FTR-TASK-6-S2-T1 show both players that the creator turned tasks on', async () => {
    const { roomId, creator, second } = await room();

    expect((await change(roomId, creator, { on: true })).status).toBe(200);

    expect(await tasks(roomId, creator)).toEqual({ revealed: false });
    expect(await tasks(roomId, second)).toEqual({ revealed: false });
  });

  it('FTR-TASK-6-S2-T2 cannot be turned on once the draft has started', async () => {
    const { roomId, creator } = await room();
    await start(roomId, creator);

    expect((await change(roomId, creator, { on: true })).status).toBe(409);
    expect(await tasks(roomId, creator)).toBeUndefined();
  });

  it('FTR-TASK-6-S3-T1 cannot be turned on by the second player', async () => {
    const { roomId, creator, second } = await room();

    expect((await change(roomId, second, { on: true })).status).toBe(403);
    expect((await change(roomId, undefined, { on: true })).status).toBe(403);
    expect(await tasks(roomId, creator)).toBeUndefined();
  });

  it('FTR-TASK-6-S6-T1 show both players that tasks are revealed', async () => {
    const { roomId, creator, second } = await room();
    expect((await change(roomId, creator, { revealed: true })).status).toBe(409);
    await change(roomId, creator, { on: true });

    expect((await change(roomId, creator, { revealed: true })).status).toBe(200);

    expect(await tasks(roomId, second)).toEqual({ revealed: true });
  });

  it('FTR-TASK-6-S6-T2 keep the visibility once the draft has started', async () => {
    const { roomId, creator } = await room();
    await change(roomId, creator, { on: true });
    await start(roomId, creator);

    expect((await change(roomId, creator, { revealed: true })).status).toBe(409);
    expect(await tasks(roomId, creator)).toEqual({ revealed: false });
  });

  it('FTR-TASK-6-S7-T1 keep the visibility when the second player asks to change it', async () => {
    const { roomId, creator, second } = await room();
    await change(roomId, creator, { on: true });

    expect((await change(roomId, second, { revealed: true })).status).toBe(403);
    expect(await tasks(roomId, creator)).toEqual({ revealed: false });
  });

  it('rejects a request that names no setting', async () => {
    const { roomId, creator } = await room();

    expect((await change(roomId, creator, { on: 'yes' })).status).toBe(400);
    expect((await change(roomId, creator, {})).status).toBe(400);
  });

  it('FTR-ROOM-4-S2-T1 counts changing the task settings as activity', async () => {
    const { roomId, creator } = await room();
    time += 23 * HOUR;
    await change(roomId, creator, { on: true });
    time += 23 * HOUR;
    await change(roomId, creator, { revealed: true });
    time += 23 * HOUR;

    expect((await send('GET', `/rooms/${roomId}`)).status).toBe(200);
  });
});
