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

interface Swap {
  approved: boolean;
  cards?: object[];
}
interface Squad {
  cards: object[];
  swaps?: Record<string, Swap>;
}
interface Draft {
  offered: string[];
  completed?: { own: Squad; opponent: Squad };
}

const draftOf = async (roomId: string, token: string) =>
  ((await (await send('GET', `/rooms/${roomId}`, token)).json()) as { draft: Draft }).draft;
const squads = async (roomId: string, token: string) => (await draftOf(roomId, token)).completed!;

/** A draft with every card picked, except the last `missing` cards of the second player. */
async function draft(mode: 'own' | 'opponent' = 'own', missing = 0) {
  const created = (await (
    await send('POST', '/rooms', undefined, { nickname: 'Alex' })
  ).json()) as { roomId: string; token: string };
  const { roomId, token: creator } = created;
  const joined = await send('POST', `/rooms/${roomId}/players`, undefined, { nickname: 'Sam' });
  const { token: second } = (await joined.json()) as { token: string };
  await send('PUT', `/rooms/${roomId}/mode`, creator, { mode });
  await send('POST', `/rooms/${roomId}/start`, creator);
  for (const token of [creator, second]) {
    const [formation] = (await draftOf(roomId, token)).offered;
    await send('PUT', `/rooms/${roomId}/formation`, token, { formation });
  }
  for (const [token, count] of [
    [creator, 11],
    [second, 11 - missing],
  ] as const) {
    for (let slot = 0; slot < count; slot += 1) {
      await send('POST', `/rooms/${roomId}/slots/${slot}/cards`, token);
      await send('PUT', `/rooms/${roomId}/slots/${slot}/card`, token, { card: 0 });
    }
  }
  return { roomId, creator, second };
}

const ask = (roomId: string, token: string | undefined, slot: number) =>
  send('POST', `/rooms/${roomId}/swaps/${slot}`, token);
const approve = (roomId: string, token: string, slot: number, offer: unknown) =>
  send('POST', `/rooms/${roomId}/swaps/${slot}/approval`, token, { offer });
const refuse = (roomId: string, token: string, slot: number) =>
  send('POST', `/rooms/${roomId}/swaps/${slot}/refusal`, token);
const take = (roomId: string, token: string, slot: number, card: unknown) =>
  send('PUT', `/rooms/${roomId}/swaps/${slot}/card`, token, { card });

describe('swapping a rule card', () => {
  it('FTR-DRAFT-5-S1-T1 shows the request to the other player', async () => {
    const { roomId, creator, second } = await draft('opponent');

    expect((await ask(roomId, creator, 3)).status).toBe(201);
    // Asking again changes nothing.
    expect((await ask(roomId, creator, 3)).status).toBe(201);

    expect((await squads(roomId, second)).opponent.swaps).toEqual({ '3': { approved: false } });
    expect((await squads(roomId, creator)).own.swaps).toEqual({ '3': { approved: false } });
  });

  it('FTR-DRAFT-5-S2-T1 rejects a request until both squads are full', async () => {
    const { roomId, creator } = await draft('own', 1);

    expect((await ask(roomId, creator, 3)).status).toBe(409);
  });

  it('FTR-DRAFT-5-S4-T2 does not let the owner approve', async () => {
    const { roomId, creator } = await draft();
    const before = (await squads(roomId, creator)).own.cards;
    await ask(roomId, creator, 3);

    expect((await approve(roomId, creator, 3, 'one')).status).toBe(409);
    expect((await squads(roomId, creator)).own.cards).toEqual(before);
  });

  it('FTR-DRAFT-5-S5-T1 closes a refused request', async () => {
    const { roomId, creator, second } = await draft();
    const before = (await squads(roomId, creator)).own.cards;
    await ask(roomId, creator, 3);

    expect((await refuse(roomId, second, 3)).status).toBe(201);

    const { own } = await squads(roomId, creator);
    expect(own.swaps).toBeUndefined();
    expect(own.cards).toEqual(before);
  });

  it('FTR-DRAFT-5-S6-T1 rejects any other kind of answer', async () => {
    const { roomId, creator, second } = await draft();
    await ask(roomId, creator, 3);

    expect((await approve(roomId, second, 3, 'ten')).status).toBe(400);
  });

  it('FTR-DRAFT-5-S7-T1 gives the owner five cards that the approver does not see', async () => {
    const { roomId, creator, second } = await draft();
    const before = (await squads(roomId, creator)).own.cards;
    await ask(roomId, creator, 3);
    expect((await approve(roomId, second, 3, 'five')).status).toBe(201);

    const swap = (await squads(roomId, creator)).own.swaps!['3']!;
    expect(swap.cards).toHaveLength(5);
    expect(swap.cards).not.toContainEqual(before[3]);
    expect((await squads(roomId, second)).opponent.swaps).toEqual({ '3': { approved: true } });
    expect((await squads(roomId, creator)).own.cards).toEqual(before);

    expect((await take(roomId, creator, 3, 7)).status).toBe(400);
    expect((await take(roomId, creator, 3, 1)).status).toBe(200);
    const { own } = await squads(roomId, creator);
    expect(own.cards[3]).toEqual(swap.cards![1]);
    expect(own.swaps).toBeUndefined();
  });

  it('FTR-DRAFT-5-S8-T1 replaces the card at once with one random card', async () => {
    const { roomId, creator, second } = await draft();
    const before = (await squads(roomId, creator)).own.cards;
    await ask(roomId, creator, 3);

    await approve(roomId, second, 3, 'one');

    const { own } = await squads(roomId, creator);
    expect(own.cards[3]).not.toEqual(before[3]);
    expect(own.swaps).toBeUndefined();
    expect((await squads(roomId, second)).opponent.cards).toEqual(own.cards);
  });

  it('rejects someone who is not a player, and a position that does not exist', async () => {
    const { roomId, creator } = await draft();

    expect((await ask(roomId, undefined, 3)).status).toBe(403);
    expect((await ask(roomId, creator, 11)).status).toBe(404);
  });

  it('FTR-ROOM-4-S2-T1 counts swapping as activity', async () => {
    const { roomId, creator, second } = await draft();
    time += 23 * HOUR;
    await ask(roomId, creator, 3);
    time += 23 * HOUR;
    await approve(roomId, second, 3, 'five');
    time += 23 * HOUR;
    await take(roomId, creator, 3, 0);
    time += 23 * HOUR;

    expect((await send('GET', `/rooms/${roomId}`)).status).toBe(200);
  });
});
