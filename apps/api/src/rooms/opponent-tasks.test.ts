import 'reflect-metadata';
import { PGlite } from '@electric-sql/pglite';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { and, eq } from 'drizzle-orm';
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
  app = await NestFactory.create(AppModule.forRoot(db), {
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
  tasks?: { opponent?: object };
  draft: { offered: string[] };
}

const see = async (roomId: string, token: string) =>
  (await (await send('GET', `/rooms/${roomId}`, token)).json()) as View;
const opponent = async (roomId: string, token: string) =>
  (await see(roomId, token)).tasks?.opponent;

/** A room with both squads full. Alex was dealt E01 and H01, and Sam E02 and H02. */
async function dealt({ revealed }: { revealed: boolean }) {
  const created = await send('POST', '/rooms', undefined, { nickname: 'Alex' });
  const { roomId, token: creator } = (await created.json()) as { roomId: string; token: string };
  const joined = await send('POST', `/rooms/${roomId}/players`, undefined, { nickname: 'Sam' });
  const { token: second } = (await joined.json()) as { token: string };
  await send('PUT', `/rooms/${roomId}/tasks`, creator, { on: true });
  await send('PUT', `/rooms/${roomId}/tasks`, creator, { revealed });
  await send('POST', `/rooms/${roomId}/start`, creator);
  for (const token of [creator, second]) {
    const [formation] = (await see(roomId, token)).draft.offered;
    await send('PUT', `/rooms/${roomId}/formation`, token, { formation });
    for (let slot = 0; slot < 11; slot += 1) {
      await send('POST', `/rooms/${roomId}/slots/${slot}/cards`, token);
      await send('PUT', `/rooms/${roomId}/slots/${slot}/card`, token, { card: 0 });
    }
  }
  // The tasks were dealt at random, so replace them with known ones.
  for (const [seat, dealtTasks] of [
    [1, ['E01', 'H01']],
    [2, ['E02', 'H02']],
  ] as const) {
    await db
      .update(players)
      .set({ dealtTasks: [...dealtTasks] })
      .where(and(eq(players.roomId, roomId), eq(players.seat, seat)));
  }
  return { roomId, creator, second };
}

const keep = (roomId: string, token: string, task: string) =>
  send('PUT', `/rooms/${roomId}/task`, token, { task });

/** Everything a player's open page is sent, up to the first message that has `text` in it. */
async function streamUntil(
  roomId: string,
  token: string,
  text: string,
  act: () => Promise<unknown>,
) {
  const page = new AbortController();
  const response = await fetch(`${url}/rooms/${roomId}/events`, {
    headers: { authorization: `Bearer ${token}` },
    signal: page.signal,
  });
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let received = '';
  await act();
  while (!received.includes(text)) {
    const { value, done } = await reader.read();
    if (done) throw new Error('The server ended the stream');
    received += value;
  }
  page.abort();
  return received;
}

describe("the opponent's tasks", () => {
  it('FTR-TASK-2-S4-T1 FTR-TASK-2-S5-T1 show only the difficulty once one is kept in secret', async () => {
    const { roomId, creator, second } = await dealt({ revealed: false });
    expect(await opponent(roomId, creator)).toBeUndefined();

    await keep(roomId, second, 'H02');

    expect(await opponent(roomId, creator)).toEqual({ difficulty: 'hard' });
  });

  it('FTR-TASK-2-S6-T1 FTR-TASK-2-S12-T1 are in nothing the server sends while secret', async () => {
    const { roomId, creator, second } = await dealt({ revealed: false });

    const streamed = await streamUntil(roomId, creator, '"difficulty":"hard"', () =>
      keep(roomId, second, 'H02'),
    );
    const fetched = await (await send('GET', `/rooms/${roomId}`, creator)).text();
    const refused = await (await keep(roomId, creator, 'H02')).text();

    // The player's own tasks show that the IDs would be found in this form.
    expect(streamed).toContain('"H01"');
    for (const sent of [streamed, fetched, refused]) {
      expect(sent).not.toContain('"E02"');
      expect(sent).not.toContain('"H02"');
    }
  });

  it('FTR-TASK-2-S13-T1 show both dealt tasks at once while revealed', async () => {
    const { roomId, creator } = await dealt({ revealed: true });

    expect(await opponent(roomId, creator)).toEqual({ difficulty: null, dealt: ['E02', 'H02'] });
  });

  it('FTR-TASK-2-S10-T1 show which one was kept as soon as it is, while revealed', async () => {
    const { roomId, creator, second } = await dealt({ revealed: true });

    await streamUntil(roomId, creator, '"kept":"H02"', () => keep(roomId, second, 'H02'));

    expect(await opponent(roomId, creator)).toEqual({
      difficulty: 'hard',
      dealt: ['E02', 'H02'],
      kept: 'H02',
    });
  });
});
