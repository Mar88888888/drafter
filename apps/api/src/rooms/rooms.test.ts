import 'reflect-metadata';
import { PGlite } from '@electric-sql/pglite';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.ts';
import { MIGRATIONS_FOLDER } from '../db/database.ts';
import { players, rooms } from '../db/schema.ts';

const client = new PGlite();
const db = drizzle(client);
let app: INestApplication;
let url: string;

beforeAll(async () => {
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  app = await NestFactory.create(AppModule.forRoot(db), { logger: false });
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

const post = (nickname: unknown) =>
  fetch(`${url}/rooms`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ nickname }),
  });

async function create(nickname: string) {
  const response = await post(nickname);
  expect(response.status).toBe(201);
  return (await response.json()) as { roomId: string; token: string };
}

const membersOf = (roomId: string) => db.select().from(players).where(eq(players.roomId, roomId));

async function expectRejected(nickname: unknown) {
  const response = await post(nickname);

  expect(response.status).toBe(400);
  expect(await db.select().from(rooms)).toEqual([]);
  expect(await db.select().from(players)).toEqual([]);
}

describe('POST /rooms', () => {
  it('FTR-ROOM-1-S1-T1 creates a room whose only member is the creator', async () => {
    const { roomId } = await create('Alex');

    expect((await db.select().from(rooms)).map((room) => room.id)).toEqual([roomId]);
    expect((await membersOf(roomId)).map((member) => member.nickname)).toEqual(['Alex']);
  });

  it('FTR-ROOM-1-S3-T1 rejects a nickname of only spaces', async () => {
    await expectRejected('   ');
  });

  it('FTR-ROOM-1-S3-T2 rejects a nickname of 21 characters', async () => {
    await expectRejected('a'.repeat(21));
  });

  it('FTR-ROOM-1-S3-T1 rejects a request without a nickname', async () => {
    await expectRejected(undefined);
  });

  it('FTR-ROOM-1-S3-T3 stores a 20 character nickname without the spaces around it', async () => {
    const { roomId } = await create(` ${'a'.repeat(20)} `);

    expect((await membersOf(roomId)).map((member) => member.nickname)).toEqual(['a'.repeat(20)]);
  });

  it('FTR-ROOM-1-S3-T4 creates a room with a nickname of 20 emoji', async () => {
    const { roomId } = await create('🏆'.repeat(20));

    expect((await membersOf(roomId)).map((member) => member.nickname)).toEqual(['🏆'.repeat(20)]);
  });

  it('FTR-ROOM-1-S3-T5 rejects a nickname of 21 emoji', async () => {
    await expectRejected('🏆'.repeat(21));
  });

  const createRoomIds = async (count: number) => {
    const ids: string[] = [];
    for (let index = 0; index < count; index += 1) ids.push((await create('Alex')).roomId);
    return ids;
  };

  it('FTR-ROOM-1-S5-T1 makes room IDs of only letters and digits', async () => {
    const ids = await createRoomIds(100);

    expect(ids.filter((id) => !/^[A-Za-z0-9]+$/.test(id))).toEqual([]);
  });

  it('FTR-ROOM-1-S6-T1 makes different room IDs of at least 22 characters', async () => {
    const ids = await createRoomIds(100);

    expect(new Set(ids).size).toBe(100);
    expect(ids.filter((id) => id.length < 22)).toEqual([]);
  });

  it('FTR-ROOM-1-S4-T1 gives a different random token for each room', async () => {
    const first = await create('Alex');
    const second = await create('Alex');

    expect(first.token).toMatch(/^[\w-]{43}$/);
    expect(second.token).toMatch(/^[\w-]{43}$/);
    expect(second.token).not.toBe(first.token);
    // Only a hash is stored.
    expect((await membersOf(first.roomId))[0]?.tokenHash).not.toBe(first.token);
  });
});

describe('GET /rooms/:roomId', () => {
  it('FTR-ROOM-1-S2-T1 leads to the room with that ID and no other', async () => {
    const first = await create('Alex');
    const second = await create('Sam');

    const response = await fetch(`${url}/rooms/${first.roomId}`);

    expect(second.roomId).not.toBe(first.roomId);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ roomId: first.roomId, status: 'open' });
  });

  it('answers 404 for a room that does not exist', async () => {
    const response = await fetch(`${url}/rooms/nothing`);

    expect(response.status).toBe(404);
  });
});
