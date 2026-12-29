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

const headers = (token?: string): Record<string, string> => ({
  'content-type': 'application/json',
  ...(token ? { authorization: `Bearer ${token}` } : {}),
});

const send = (method: string, path: string, token?: string, body?: object) =>
  fetch(`${url}${path}`, {
    method,
    headers: headers(token),
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

async function createRoom() {
  const response = await send('POST', '/rooms', undefined, { nickname: 'Alex' });
  const body = (await response.json()) as { roomId: string; token: string };
  return { roomId: body.roomId, creator: body.token };
}

async function join(roomId: string) {
  const response = await send('POST', `/rooms/${roomId}/players`, undefined, { nickname: 'Sam' });
  return ((await response.json()) as { token: string }).token;
}

async function fullRoom() {
  const room = await createRoom();
  return { ...room, second: await join(room.roomId) };
}

const setMode = (roomId: string, token: string | undefined, mode: unknown) =>
  send('PUT', `/rooms/${roomId}/mode`, token, { mode });
const start = (roomId: string, token?: string) => send('POST', `/rooms/${roomId}/start`, token);
const view = async (roomId: string, token?: string) =>
  (await (await send('GET', `/rooms/${roomId}`, token)).json()) as object;

describe('the lobby', () => {
  it('FTR-DRAFT-6-S1-T1 gives a new room own-team mode', async () => {
    const { roomId, creator } = await createRoom();

    expect(await view(roomId, creator)).toMatchObject({ mode: 'own', started: false });
  });

  it('FTR-DRAFT-6-S2-T1 shows both players the mode the creator chose', async () => {
    const { roomId, creator, second } = await fullRoom();

    expect((await setMode(roomId, creator, 'opponent')).status).toBe(200);

    expect(await view(roomId, creator)).toMatchObject({ mode: 'opponent', creator: true });
    expect(await view(roomId, second)).toMatchObject({ mode: 'opponent', creator: false });
  });

  it('FTR-DRAFT-6-S2-T1 rejects a mode that does not exist', async () => {
    const { roomId, creator } = await fullRoom();

    expect((await setMode(roomId, creator, 'both')).status).toBe(400);
    expect(await view(roomId, creator)).toMatchObject({ mode: 'own' });
  });

  it('FTR-DRAFT-6-S2-T2 keeps the mode once the draft has started', async () => {
    const { roomId, creator } = await fullRoom();
    await start(roomId, creator);

    expect((await setMode(roomId, creator, 'opponent')).status).toBe(409);
    expect(await view(roomId, creator)).toMatchObject({ mode: 'own' });
  });

  it('FTR-DRAFT-6-S3-T1 rejects a change of mode from the second player', async () => {
    const { roomId, creator, second } = await fullRoom();

    expect((await setMode(roomId, second, 'opponent')).status).toBe(403);
    expect((await setMode(roomId, undefined, 'opponent')).status).toBe(403);
    expect(await view(roomId, creator)).toMatchObject({ mode: 'own' });
  });

  it('FTR-DRAFT-6-S4-T1 starts the draft for both players', async () => {
    const { roomId, creator, second } = await fullRoom();

    expect((await start(roomId, creator)).status).toBe(201);

    expect(await view(roomId, creator)).toMatchObject({ started: true });
    expect(await view(roomId, second)).toMatchObject({ started: true });
  });

  it('FTR-DRAFT-6-S4-T2 does not let the second player start the draft', async () => {
    const { roomId, second } = await fullRoom();

    expect((await start(roomId, second)).status).toBe(403);
    expect(await view(roomId, second)).toMatchObject({ started: false });
  });

  it('FTR-DRAFT-6-S4-T3 does not start the draft with one player', async () => {
    const { roomId, creator } = await createRoom();

    expect((await start(roomId, creator)).status).toBe(409);
    expect(await view(roomId, creator)).toMatchObject({ started: false });
  });

  it('FTR-ROOM-4-S2-T1 counts changing the mode and starting as activity', async () => {
    const { roomId, creator } = await fullRoom();
    time += 23 * HOUR;
    await setMode(roomId, creator, 'opponent');
    time += 23 * HOUR;
    await start(roomId, creator);
    time += 23 * HOUR;

    expect((await send('GET', `/rooms/${roomId}`)).status).toBe(200);
  });
});
