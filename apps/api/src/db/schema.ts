import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const rooms = pgTable(
  'rooms',
  {
    id: text('id').primaryKey(),
    lastActivityAt: timestamp('last_activity_at', { withTimezone: true }).notNull().defaultNow(),
    mode: text('mode', { enum: ['own', 'opponent'] })
      .notNull()
      .default('own'),
    started: boolean('started').notNull().default(false),
  },
  (table) => [check('rooms_mode_check', sql`${table.mode} in ('own', 'opponent')`)],
);

export const players = pgTable(
  'players',
  {
    roomId: text('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    seat: smallint('seat').notNull(),
    nickname: text('nickname').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    offeredFormations: text('offered_formations').array(),
    formation: text('formation'),
  },
  (table) => [
    primaryKey({ columns: [table.roomId, table.seat] }),
    check('players_seat_check', sql`${table.seat} in (1, 2)`),
  ],
);
