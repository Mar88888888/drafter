import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { joinRoom, type JoinRefusal, type Room } from '@drafter/domain';
import { asc, eq } from 'drizzle-orm';
import { DATABASE, type Database } from '../db/database.ts';
import { players, rooms } from '../db/schema.ts';

const randomId = (bytes: number): string => randomBytes(bytes).toString('base64url');
const hash = (token: string): string => createHash('sha256').update(token).digest('hex');

/** Drizzle wraps the Postgres error, whose code 23505 is unique_violation. */
const isTaken = (error: unknown): boolean =>
  (error as { cause?: { code?: unknown } }).cause?.code === '23505';

@Injectable()
export class RoomStore {
  private readonly database: Database;

  constructor(@Inject(DATABASE) database: Database) {
    this.database = database;
  }

  /** Stores a new room and returns its ID and the creator's secret token. */
  async create(room: Room): Promise<{ roomId: string; token: string }> {
    const roomId = randomId(16);
    const token = randomId(32);
    await this.database.transaction(async (transaction) => {
      await transaction.insert(rooms).values({ id: roomId });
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

    const token = randomId(32);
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
    return { token };
  }
}
