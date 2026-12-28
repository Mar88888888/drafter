import { sql } from 'drizzle-orm';
import { check, pgTable, primaryKey, smallint, text } from 'drizzle-orm/pg-core';

export const rooms = pgTable('rooms', {
  id: text('id').primaryKey(),
});

export const players = pgTable(
  'players',
  {
    roomId: text('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    seat: smallint('seat').notNull(),
    nickname: text('nickname').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
  },
  (table) => [
    primaryKey({ columns: [table.roomId, table.seat] }),
    check('players_seat_check', sql`${table.seat} in (1, 2)`),
  ],
);
