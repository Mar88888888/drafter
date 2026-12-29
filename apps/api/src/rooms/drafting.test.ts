import 'reflect-metadata';
import { PGlite } from '@electric-sql/pglite';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as fc from 'fast-check';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.ts';
import { MIGRATIONS_FOLDER } from '../db/database.ts';
import { rooms, slots } from '../db/schema.ts';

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

interface Slot {
  offered?: object[];
  card?: object;
}
interface Draft {
  offered: string[];
  slots?: Slot[];
  completed?: { own: { cards: object[] }; opponent: { cards: object[] } };
}

const draftOf = async (roomId: string, token: string) =>
  ((await (await send('GET', `/rooms/${roomId}`, token)).json()) as { draft: Draft }).draft;

async function draft(mode: 'own' | 'opponent' = 'own') {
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
  return { roomId, creator, second };
}

const offer = (roomId: string, token: string, slot: number) =>
  send('POST', `/rooms/${roomId}/slots/${slot}/cards`, token);
const pick = (roomId: string, token: string, slot: number, extra: object = {}) =>
  send('PUT', `/rooms/${roomId}/slots/${slot}/card`, token, { card: 0, ...extra });

async function fill(roomId: string, token: string, slot: number) {
  await offer(roomId, token, slot);
  return pick(roomId, token, slot);
}

/** The stored picks of the squad of the player in a seat. */
const picksOf = async (seat: number) =>
  (await db.select().from(slots)).filter((row) => row.seat === seat && row.picked !== null);

describe('drafting in parallel', () => {
  it('FTR-DRAFT-1-S3-T1 rejects a pick while the creator is alone', async () => {
    const created = await send('POST', '/rooms', undefined, { nickname: 'Alex' });
    const { roomId, token } = (await created.json()) as { roomId: string; token: string };

    expect((await offer(roomId, token, 0)).status).toBe(409);
    expect((await pick(roomId, token, 0)).status).toBe(409);
    expect(await db.select().from(slots)).toEqual([]);
  });

  it('FTR-DRAFT-1-S8-T1 accepts two picks while the other player has picked nothing', async () => {
    const { roomId, creator } = await draft();

    expect((await fill(roomId, creator, 0)).status).toBe(200);
    expect((await fill(roomId, creator, 1)).status).toBe(200);
  });

  it("FTR-DRAFT-1-S9-T1 adds a pick to the player's own squad in own-team mode", async () => {
    const { roomId, creator } = await draft('own');

    await fill(roomId, creator, 0);

    expect(await picksOf(1)).toHaveLength(1);
    expect(await picksOf(2)).toHaveLength(0);
  });

  it("FTR-DRAFT-1-S10-T1 adds a pick to the other squad in opponent's-team mode", async () => {
    const { roomId, creator } = await draft('opponent');

    await fill(roomId, creator, 0);

    expect(await picksOf(2)).toHaveLength(1);
    expect(await picksOf(1)).toHaveLength(0);
  });

  it('FTR-DRAFT-1-S11-T1 rejects a pick for the squad the player does not draft', async () => {
    const { roomId, creator, second } = await draft('opponent');
    // Sam has cards waiting for Alex's squad, which Alex tries to pick from.
    await offer(roomId, second, 0);
    const before = await db.select().from(slots);

    expect((await pick(roomId, creator, 0, { seat: 1 })).status).toBe(400);
    expect(await db.select().from(slots)).toEqual(before);
  });

  it('FTR-DRAFT-1-S11-T1 only ever changes the squad a player drafts', async () => {
    const step = fc.record({
      player: fc.constantFrom(0, 1),
      slot: fc.nat(2),
      pick: fc.boolean(),
      seat: fc.constantFrom(1, 2),
    });

    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('own' as const, 'opponent' as const),
        fc.array(step, { maxLength: 12 }),
        async (mode, steps) => {
          await db.delete(rooms);
          const { roomId, creator, second } = await draft(mode);
          for (const { player, slot, pick: picking, seat } of steps) {
            const token = [creator, second][player]!;
            const drafted = (mode === 'own' ? player : 1 - player) + 1;
            const others = async () =>
              (await db.select().from(slots)).filter((row) => row.seat !== drafted);
            const before = await others();

            await (picking ? pick(roomId, token, slot, { seat }) : offer(roomId, token, slot));

            expect(await others()).toEqual(before);
          }
        },
      ),
      { numRuns: 15 },
    );
  });

  it("FTR-DRAFT-1-S12-T1 sends none of the other player's picks before both are finished", async () => {
    const { roomId, creator, second } = await draft('own');
    for (let slot = 0; slot < 11; slot += 1) await fill(roomId, creator, slot);
    for (let slot = 0; slot < 10; slot += 1) await fill(roomId, second, slot);

    const seen = await draftOf(roomId, creator);

    expect(seen.completed).toBeUndefined();
    expect(seen.slots!.filter((slot) => slot.card)).toHaveLength(11);
  });

  it('FTR-DRAFT-1-S13-T1 shows both players both squads after the last pick', async () => {
    const { roomId, creator, second } = await draft('opponent');
    for (let slot = 0; slot < 11; slot += 1) await fill(roomId, creator, slot);
    for (let slot = 0; slot < 10; slot += 1) await fill(roomId, second, slot);
    expect((await draftOf(roomId, creator)).completed).toBeUndefined();

    await fill(roomId, second, 10);

    const mine = (await draftOf(roomId, creator)).completed!;
    const theirs = (await draftOf(roomId, second)).completed!;
    expect(mine.own.cards).toHaveLength(11);
    expect(mine.opponent.cards).toHaveLength(11);
    expect(theirs).toEqual({ own: mine.opponent, opponent: mine.own });
  });

  it('FTR-DRAFT-1-S14-T1 picks nothing for a player who stays away', async () => {
    const { roomId, creator } = await draft();
    await offer(roomId, creator, 0);
    time += 23 * HOUR;

    const seen = await draftOf(roomId, creator);

    expect(seen.slots![0]!.offered).toHaveLength(5);
    expect(await picksOf(1)).toHaveLength(0);
  });
});
