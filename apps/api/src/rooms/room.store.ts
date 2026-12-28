import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { Room } from '@drafter/domain';
import { eq } from 'drizzle-orm';
import { DATABASE, type Database } from '../db/database.ts';
import { players, rooms } from '../db/schema.ts';

const randomId = (bytes: number): string => randomBytes(bytes).toString('base64url');
const hash = (token: string): string => createHash('sha256').update(token).digest('hex');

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

  async exists(roomId: string): Promise<boolean> {
    const found = await this.database.select().from(rooms).where(eq(rooms.id, roomId));
    return found.length > 0;
  }
}
