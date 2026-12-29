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

interface Card {
  position: string;
  conditions: object[];
}
interface Slot {
  offered?: Card[];
  card?: Card;
}

const view = async (roomId: string, token: string) =>
  (await (await send('GET', `/rooms/${roomId}`, token)).json()) as {
    draft: { offered: string[]; slots?: Slot[] };
  };
const slots = async (roomId: string, token: string) => (await view(roomId, token)).draft.slots!;

async function chooseFormation(roomId: string, token: string) {
  const [formation] = (await view(roomId, token)).draft.offered;
  await send('PUT', `/rooms/${roomId}/formation`, token, { formation });
}

async function draft(mode: 'own' | 'opponent' = 'own', chosen = true) {
  const created = (await (
    await send('POST', '/rooms', undefined, { nickname: 'Alex' })
  ).json()) as { roomId: string; token: string };
  const { roomId, token: creator } = created;
  const joined = await send('POST', `/rooms/${roomId}/players`, undefined, { nickname: 'Sam' });
  const { token: second } = (await joined.json()) as { token: string };
  await send('PUT', `/rooms/${roomId}/mode`, creator, { mode });
  await send('POST', `/rooms/${roomId}/start`, creator);
  if (chosen) {
    await chooseFormation(roomId, creator);
    await chooseFormation(roomId, second);
  }
  return { roomId, creator, second };
}

const offer = (roomId: string, token: string | undefined, slot: number) =>
  send('POST', `/rooms/${roomId}/slots/${slot}/cards`, token);
const pick = (roomId: string, token: string | undefined, slot: number, card: unknown) =>
  send('PUT', `/rooms/${roomId}/slots/${slot}/card`, token, { card });

describe('dealing rule cards', () => {
  it('FTR-DRAFT-2-S4-T1 deals cards for the chosen position', async () => {
    const { roomId, creator } = await draft();

    expect((await offer(roomId, creator, 0)).status).toBe(201);

    const squad = await slots(roomId, creator);
    expect(squad).toHaveLength(11);
    expect(squad[0]!.offered!.every((card) => card.position === 'GK')).toBe(true);
    expect(squad.slice(1).every((slot) => !slot.offered)).toBe(true);
  });

  it('FTR-DRAFT-2-S5-T1 shows five different cards', async () => {
    const { roomId, creator } = await draft();
    await offer(roomId, creator, 4);

    const cards = (await slots(roomId, creator))[4]!.offered!;

    expect(new Set(cards.map((card) => JSON.stringify(card))).size).toBe(5);
  });

  it('FTR-DRAFT-2-S6-T1 keeps the same five cards', async () => {
    const { roomId, creator } = await draft();
    await offer(roomId, creator, 4);
    const before = (await slots(roomId, creator))[4];

    await offer(roomId, creator, 4);

    expect((await slots(roomId, creator))[4]).toEqual(before);
  });

  it('FTR-DRAFT-2-S7-T1 rejects a card that was not offered', async () => {
    const { roomId, creator } = await draft();
    await offer(roomId, creator, 4);
    const before = await slots(roomId, creator);

    for (const card of [5, -1, 1.5, '1']) {
      expect((await pick(roomId, creator, 4, card)).status).toBe(400);
    }
    expect((await pick(roomId, creator, 5, 0)).status).toBe(400);
    expect(await slots(roomId, creator)).toEqual(before);
  });

  it('FTR-DRAFT-2-S8-T1 keeps the first card picked for a position', async () => {
    const { roomId, creator } = await draft();
    await offer(roomId, creator, 4);
    const cards = (await slots(roomId, creator))[4]!.offered!;

    expect((await pick(roomId, creator, 4, 2)).status).toBe(200);
    expect((await pick(roomId, creator, 4, 3)).status).toBe(409);
    expect((await offer(roomId, creator, 4)).status).toBe(409);

    expect((await slots(roomId, creator))[4]).toEqual({ card: cards[2] });
  });

  it('FTR-DRAFT-4-S4-T1 deals nothing until the formation is chosen', async () => {
    const { roomId, creator } = await draft('opponent', false);
    await chooseFormation(roomId, creator);

    expect((await offer(roomId, creator, 0)).status).toBe(409);
  });

  it("FTR-DRAFT-1-S10-T1 deals for the other player's squad in opponent's-team mode", async () => {
    const { roomId, creator, second } = await draft('opponent');
    await offer(roomId, creator, 0);
    await pick(roomId, creator, 0, 0);

    expect((await slots(roomId, creator))[0]!.card).toBeDefined();
    // The owner of that squad sees neither the cards offered nor the pick.
    expect((await slots(roomId, second))[0]).toEqual({});
  });

  it("does not send a player the other player's cards", async () => {
    const { roomId, creator, second } = await draft();
    await offer(roomId, creator, 0);

    expect((await slots(roomId, second))[0]).toEqual({});
  });

  it('rejects someone who is not a player, and a position that does not exist', async () => {
    const { roomId, creator } = await draft();

    expect((await offer(roomId, undefined, 0)).status).toBe(403);
    expect((await offer(roomId, creator, 11)).status).toBe(404);
  });

  it('FTR-ROOM-4-S2-T1 counts dealing and picking as activity', async () => {
    const { roomId, creator } = await draft();
    time += 23 * HOUR;
    await offer(roomId, creator, 0);
    time += 23 * HOUR;
    await pick(roomId, creator, 0, 0);
    time += 23 * HOUR;

    expect((await send('GET', `/rooms/${roomId}`)).status).toBe(200);
  });
});
