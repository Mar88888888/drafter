import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MIGRATIONS_FOLDER } from './database.ts';
import { players, rooms } from './schema.ts';

const client = new PGlite();
const db = drizzle(client);

beforeAll(() => migrate(db, { migrationsFolder: MIGRATIONS_FOLDER }));
afterAll(() => client.close());

/** Inserts straight into the table, so no check in the code can be what stops it. */
const claim = (seat: number, tokenHash: string) =>
  db.insert(players).values({ roomId: 'room', seat, nickname: 'Sam', tokenHash });

describe('places in a room', () => {
  beforeEach(async () => {
    await db.delete(rooms);
    await db.insert(rooms).values({ id: 'room' });
    await claim(1, 'creator');
  });

  it('the database gives the second place to only one of two claims made at once', async () => {
    const results = await Promise.allSettled([claim(2, 'first'), claim(2, 'second')]);

    expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
    // 23505 is unique_violation.
    expect(results.find((result) => result.status === 'rejected')?.reason).toMatchObject({
      cause: { code: '23505' },
    });
    expect(await db.select().from(players)).toHaveLength(2);
  });

  it('the database has no third place', async () => {
    await claim(2, 'second');

    // 23514 is check_violation.
    await expect(claim(3, 'third')).rejects.toMatchObject({ cause: { code: '23514' } });
  });
});
