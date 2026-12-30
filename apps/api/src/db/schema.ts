import type { Card, StoredScore } from '@drafter/domain';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  jsonb,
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
    tasksOn: boolean('tasks_on').notNull().default(false),
    tasksRevealed: boolean('tasks_revealed').notNull().default(false),
    finalScore: jsonb('final_score').$type<StoredScore>(),
    /** The score that waits for the other player, and the index of the player who entered it. */
    enteredScore: jsonb('entered_score').$type<{ score: StoredScore; by: number }>(),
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
    dealtTasks: text('dealt_tasks').array(),
    task: text('task'),
    claim: text('claim', { enum: ['completed', 'not-completed'] }),
  },
  (table) => [
    primaryKey({ columns: [table.roomId, table.seat] }),
    check('players_seat_check', sql`${table.seat} in (1, 2)`),
  ],
);

/** A position of a squad that has cards. `seat` is the player whose squad it is. */
export const slots = pgTable(
  'slots',
  {
    roomId: text('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    seat: smallint('seat').notNull(),
    slot: smallint('slot').notNull(),
    offered: jsonb('offered').$type<Card[]>().notNull(),
    picked: smallint('picked'),
    swapRequested: boolean('swap_requested').notNull().default(false),
    /** The five cards offered when a swap was approved. */
    swapCards: jsonb('swap_cards').$type<Card[]>(),
  },
  (table) => [primaryKey({ columns: [table.roomId, table.seat, table.slot] })],
);
