import { createHash, randomBytes, randomInt } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { expiryCutoff, joinRoom, type JoinRefusal, type Room } from '@drafter/domain';
import { and, asc, eq, lte } from 'drizzle-orm';
import { CLOCK, type Clock } from '../clock.ts';
import { DATABASE, type Database } from '../db/database.ts';
import { players, rooms } from '../db/schema.ts';

const randomToken = (): string => randomBytes(32).toString('base64url');

// Only letters and digits, so that chat apps don't break links. 62^22 is more than 2^128.
const ROOM_ID_CHARACTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const randomRoomId = (): string =>
  Array.from({ length: 22 }, () => ROOM_ID_CHARACTERS[randomInt(ROOM_ID_CHARACTERS.length)]).join(
    '',
  );
const hash = (token: string): string => createHash('sha256').update(token).digest('hex');

/** Drizzle wraps the Postgres error, whose code 23505 is unique_violation. */
const isTaken = (error: unknown): boolean =>
  (error as { cause?: { code?: unknown } }).cause?.code === '23505';

@Injectable()
export class RoomStore {
  private readonly database: Database;

  private readonly now: Clock;

  constructor(@Inject(DATABASE) database: Database, @Inject(CLOCK) now: Clock) {
    this.database = database;
    this.now = now;
  }

  /** Deletes the expired rooms, or only that one if it has expired. Players go with their room. */
  async deleteExpired(roomId?: string): Promise<void> {
    const expired = lte(rooms.lastActivityAt, expiryCutoff(this.now()));
    await this.database
      .delete(rooms)
      .where(roomId === undefined ? expired : and(eq(rooms.id, roomId), expired));
  }

  /** Records that a player did something in the room just now. */
  async touch(roomId: string): Promise<void> {
    await this.database
      .update(rooms)
      .set({ lastActivityAt: this.now() })
      .where(eq(rooms.id, roomId));
  }

  /** Stores a new room and returns its ID and the creator's secret token. */
  async create(room: Room): Promise<{ roomId: string; token: string }> {
    const roomId = randomRoomId();
    const token = randomToken();
    await this.database.transaction(async (transaction) => {
      await transaction.insert(rooms).values({ id: roomId, lastActivityAt: this.now() });
      await transaction.insert(players).values(
        room.players.map(({ nickname }, index) => ({
          roomId,
          seat: index + 1,
          nickname,
          tokenHash: hash(token),
        })),
      );
    });
    return { roomId, token };
  }

  /** The room, and which of its players the token belongs to. Null if there is no such room. */
  async find(
    roomId: string,
    token?: string,
  ): Promise<{ room: Room; viewer: number | undefined } | null> {
    await this.deleteExpired(roomId);
    const found = await this.database
      .select()
      .from(players)
      .where(eq(players.roomId, roomId))
      .orderBy(asc(players.seat));
    // A room is created together with its creator, so no players means no room.
    if (found.length === 0) return null;
    const tokenHash = token === undefined ? undefined : hash(token);
    const viewer = found.findIndex((player) => player.tokenHash === tokenHash);
    return {
      room: { players: found.map(({ nickname }) => ({ nickname })) },
      viewer: viewer === -1 ? undefined : viewer,
    };
  }

  /** Stores the second player and returns their secret token. */
  async join(
    roomId: string,
    nickname: string,
  ): Promise<{ token: string } | JoinRefusal | 'not-found'> {
    const found = await this.find(roomId);
    if (!found) return 'not-found';
    const joined = joinRoom(found.room, nickname);
    if (typeof joined === 'string') return joined;

    const token = randomToken();
    try {
      await this.database.insert(players).values({
        roomId,
        seat: joined.players.length,
        nickname: joined.players.at(-1)!.nickname,
        tokenHash: hash(token),
      });
    } catch (error) {
      // Someone else took the seat after it was read. The database lets only one of them in.
      if (isTaken(error)) return 'room-full';
      throw error;
    }
    await this.touch(roomId);
    return { token };
  }
}
