import 'reflect-metadata';
import { PGlite } from '@electric-sql/pglite';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { asc, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as fc from 'fast-check';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../app.module.ts';
import { MIGRATIONS_FOLDER } from '../db/database.ts';
import { players, rooms } from '../db/schema.ts';
import { RoomStore } from './room.store.ts';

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

/** One request, with everything the server sent back. */
async function send(path: string, init?: RequestInit) {
  const response = await fetch(`${url}${path}`, init);
  const text = await response.text();
  return {
    status: response.status,
    body: JSON.parse(text) as { roomId?: string; token?: string; status?: string },
    sent: JSON.stringify([...response.headers]) + text,
  };
}

const post = (path: string, nickname: string) =>
  send(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ nickname }),
  });
const join = (roomId: string, nickname: string) => post(`/rooms/${roomId}/players`, nickname);
const view = (roomId: string, token?: string) =>
  send(`/rooms/${roomId}`, token ? { headers: { authorization: `Bearer ${token}` } } : {});

async function create(nickname = 'Alex') {
  const { body } = await post('/rooms', nickname);
  return { roomId: body.roomId ?? '', token: body.token ?? '' };
}

const nicknamesIn = async (roomId: string) =>
  (
    await db.select().from(players).where(eq(players.roomId, roomId)).orderBy(asc(players.seat))
  ).map((player) => player.nickname);

describe('POST /rooms/:roomId/players', () => {
  it('FTR-ROOM-2-S1-T1 adds the second player', async () => {
    const { roomId } = await create();

    expect((await join(roomId, 'Sam')).status).toBe(201);
    expect(await nicknamesIn(roomId)).toEqual(['Alex', 'Sam']);
  });

  it('FTR-ROOM-2-S1-T2 keeps two players with the same nickname apart', async () => {
    const creator = await create('Alex');
    const second = await join(creator.roomId, 'Alex');

    expect(await nicknamesIn(creator.roomId)).toEqual(['Alex', 'Alex']);
    expect(second.body.token).not.toBe(creator.token);
  });

  it('FTR-ROOM-2-S2-T1 rejects a third player', async () => {
    const { roomId } = await create();
    await join(roomId, 'Sam');

    expect((await join(roomId, 'Kim')).status).toBe(409);
    expect(await nicknamesIn(roomId)).toEqual(['Alex', 'Sam']);
  });

  it('FTR-ROOM-2-S2-T2 gives the place to only one of two people joining at once', async () => {
    const { roomId } = await create();
    // Hold both joins until each has seen the free place, so that no check in the code can stop either.
    const store = app.get(RoomStore);
    const read = store.find.bind(store);
    const seen: number[] = [];
    let release = () => {};
    const bothHaveRead = new Promise<void>((resolve) => (release = resolve));
    const spy = vi.spyOn(store, 'find').mockImplementation(async (...args) => {
      const found = await read(...args);
      seen.push(found?.room.players.length ?? 0);
      if (seen.length === 2) release();
      await bothHaveRead;
      return found;
    });

    const results = await Promise.all([join(roomId, 'Sam'), join(roomId, 'Kim')]);
    spy.mockRestore();

    expect(seen).toEqual([1, 1]);
    expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
    expect(await nicknamesIn(roomId)).toHaveLength(2);
  });

  it('FTR-ROOM-2-S4-T1 rejects a nickname of only spaces', async () => {
    const { roomId } = await create();

    expect((await join(roomId, '   ')).status).toBe(400);
    expect(await nicknamesIn(roomId)).toEqual(['Alex']);
  });

  it('FTR-ROOM-2-S4-T2 rejects a nickname of 21 characters', async () => {
    const { roomId } = await create();

    expect((await join(roomId, 'a'.repeat(21))).status).toBe(400);
    expect(await nicknamesIn(roomId)).toEqual(['Alex']);
  });

  it('FTR-ROOM-2-S5-T1 gives the second player their own token', async () => {
    const creator = await create();
    const second = await join(creator.roomId, 'Sam');

    expect(second.body.token).toMatch(/^[\w-]{43}$/);
    expect(second.body.token).not.toBe(creator.token);
  });

  it('FTR-ROOM-2-S10-T1 answers 404 when the room has been deleted', async () => {
    const { roomId } = await create();
    await db.delete(rooms);

    expect((await join(roomId, 'Sam')).status).toBe(404);
  });
});

describe('GET /rooms/:roomId', () => {
  it('FTR-ROOM-2-S7-T1 tells each player the nickname of the other', async () => {
    const creator = await create('Alex');
    const second = await join(creator.roomId, 'Sam');

    expect((await view(creator.roomId, creator.token)).body).toMatchObject({ opponent: 'Sam' });
    expect((await view(creator.roomId, second.body.token)).body).toMatchObject({
      opponent: 'Alex',
    });
  });

  it('FTR-ROOM-2-S3-T1 tells a third person only that the room is full', async () => {
    const creator = await create();
    await join(creator.roomId, 'Sam');
    const other = await create();

    for (const token of [undefined, 'wrong', other.token]) {
      expect((await view(creator.roomId, token)).body).toEqual({
        roomId: creator.roomId,
        status: 'full',
      });
    }
  });

  it('FTR-ROOM-2-S6-T1 never sends a player the token of the opponent', async () => {
    const creator = await create();
    const second = await join(creator.roomId, 'Sam');
    const toCreator = await view(creator.roomId, creator.token);
    const toSecond = await view(creator.roomId, second.body.token);

    expect(second.sent).not.toContain(creator.token);
    expect(toCreator.sent).not.toContain(second.body.token);
    expect(toSecond.sent).not.toContain(creator.token);
  });

  it('FTR-ROOM-2-S8-T1 answers 404 for a room that was never created', async () => {
    expect((await view('nothing')).status).toBe(404);
  });

  it('FTR-ROOM-2-S8-T2 answers 404 for a room that has been deleted', async () => {
    const { roomId, token } = await create();
    await db.delete(rooms);

    expect((await view(roomId, token)).status).toBe(404);
  });
});

type Action =
  | { type: 'create' }
  | { type: 'join'; room: number; atOnce: number }
  | { type: 'view'; room: number; token: number | undefined };

const action: fc.Arbitrary<Action> = fc.oneof(
  fc.record({ type: fc.constant('create' as const) }),
  fc.record({
    type: fc.constant('join' as const),
    room: fc.nat(3),
    atOnce: fc.integer({ min: 1, max: 3 }),
  }),
  fc.record({
    type: fc.constant('view' as const),
    room: fc.nat(3),
    token: fc.option(fc.nat(7), { nil: undefined }),
  }),
);

/** Runs the actions and calls `check` after each one. */
async function play(
  actions: Action[],
  check: (answers: Awaited<ReturnType<typeof send>>[], tokens: string[]) => Promise<void>,
) {
  await db.delete(rooms);
  const roomIds: string[] = [];
  const tokens: string[] = [];
  for (const step of [{ type: 'create' } as const, ...actions]) {
    let answers;
    if (step.type === 'create') {
      answers = [await post('/rooms', 'Alex')];
      roomIds.push(answers[0]?.body.roomId ?? '');
    } else {
      const roomId = roomIds[step.room % roomIds.length] ?? '';
      answers =
        step.type === 'join'
          ? await Promise.all(Array.from({ length: step.atOnce }, () => join(roomId, 'Sam')))
          : [await view(roomId, tokens[step.token ?? -1])];
    }
    tokens.push(...answers.flatMap((answer) => answer.body.token ?? []));
    await check(answers, tokens);
  }
}

const actionSequences = fc.array(action, { maxLength: 15 });

describe('after any sequence of actions', () => {
  it('FTR-ROOM-2-S2-T1 no room has more than two players', async () => {
    await fc.assert(
      fc.asyncProperty(actionSequences, (actions) =>
        play(actions, async (answers) => {
          for (const answer of answers) expect([200, 201, 409]).toContain(answer.status);
          for (const room of await db.select().from(rooms)) {
            expect((await nicknamesIn(room.id)).length).toBeLessThanOrEqual(2);
          }
        }),
      ),
      { numRuns: 25 },
    );
  });

  it("FTR-ROOM-2-S6-T1 nothing sent to one person contains another player's token", async () => {
    await fc.assert(
      fc.asyncProperty(actionSequences, (actions) =>
        play(actions, (answers, tokens) => {
          for (const answer of answers) {
            // The only token in an answer is the one it has just issued to its receiver.
            for (const token of tokens) {
              if (token !== answer.body.token) expect(answer.sent).not.toContain(token);
            }
          }
          return Promise.resolve();
        }),
      ),
      { numRuns: 25 },
    );
  });
});
