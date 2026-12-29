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

interface Draft {
  offered: string[];
  formation: string | null;
  opponentFormation: string | null;
}

async function room(mode: 'own' | 'opponent' = 'own', start = true) {
  const created = (await (
    await send('POST', '/rooms', undefined, { nickname: 'Alex' })
  ).json()) as { roomId: string; token: string };
  const { roomId, token: creator } = created;
  const joined = await send('POST', `/rooms/${roomId}/players`, undefined, { nickname: 'Sam' });
  const { token: second } = (await joined.json()) as { token: string };
  await send('PUT', `/rooms/${roomId}/mode`, creator, { mode });
  if (start) await send('POST', `/rooms/${roomId}/start`, creator);
  return { roomId, creator, second };
}

const draft = async (roomId: string, token: string) =>
  ((await (await send('GET', `/rooms/${roomId}`, token)).json()) as { draft: Draft }).draft;
const choose = (roomId: string, token: string | undefined, formation: unknown) =>
  send('PUT', `/rooms/${roomId}/formation`, token, { formation });

describe('choosing a formation', () => {
  it('FTR-DRAFT-4-S1-T1 offers each player five different formations', async () => {
    const { roomId, creator, second } = await room();

    for (const token of [creator, second]) {
      const { offered } = await draft(roomId, token);
      expect(new Set(offered).size).toBe(5);
      expect((await draft(roomId, token)).offered).toEqual(offered);
    }
  });

  it('FTR-DRAFT-4-S2-T1 rejects a formation that was not offered', async () => {
    const { roomId, creator } = await room();

    expect((await choose(roomId, creator, 'nothing')).status).toBe(400);
    expect((await draft(roomId, creator)).formation).toBeNull();
  });

  it('FTR-DRAFT-4-S3-T1 keeps the chosen formation', async () => {
    const { roomId, creator } = await room();
    const [one, two] = (await draft(roomId, creator)).offered;

    expect((await choose(roomId, creator, one)).status).toBe(200);
    expect((await choose(roomId, creator, two)).status).toBe(409);
    expect((await draft(roomId, creator)).formation).toBe(one);
  });

  it("FTR-DRAFT-4-S5-T1 sends the drafter the owner's formation in opponent's-team mode", async () => {
    const { roomId, creator, second } = await room('opponent');
    const [one] = (await draft(roomId, second)).offered;
    await choose(roomId, second, one);

    expect((await draft(roomId, creator)).opponentFormation).toBe(one);
  });

  it('FTR-DRAFT-4-S6-T1 rejects a choice until the draft has started', async () => {
    const { roomId, creator } = await room('own', false);

    expect((await choose(roomId, creator, '4-4-2')).status).toBe(409);
  });

  it("FTR-DRAFT-4-S7-T1 does not send the other player's formation in own-team mode", async () => {
    const { roomId, creator, second } = await room();
    const [one] = (await draft(roomId, second)).offered;
    await choose(roomId, second, one);

    expect((await draft(roomId, creator)).opponentFormation).toBeNull();
  });

  it('rejects someone who is not a player', async () => {
    const { roomId } = await room();

    expect((await choose(roomId, undefined, '4-4-2')).status).toBe(403);
  });

  it('FTR-ROOM-4-S2-T1 counts choosing a formation as activity', async () => {
    const { roomId, creator } = await room();
    const [one] = (await draft(roomId, creator)).offered;
    time += 23 * HOUR;
    await choose(roomId, creator, one);
    time += 23 * HOUR;

    expect((await send('GET', `/rooms/${roomId}`)).status).toBe(200);
  });
});
