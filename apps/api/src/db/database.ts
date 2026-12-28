import { fileURLToPath } from 'node:url';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';

/** Any Drizzle Postgres database: a real server when the app runs, PGlite in tests. */
export type Database = PgDatabase<PgQueryResultHKT>;

/** Injection token for the database. */
export const DATABASE = Symbol('DATABASE');

// Two levels up from both src/db and dist/db.
export const MIGRATIONS_FOLDER = fileURLToPath(new URL('../../drizzle', import.meta.url));
