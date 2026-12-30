import { createHash, randomBytes, randomInt } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  approveSwap,
  changeMode,
  confirmScore,
  chooseFormation,
  dealFormations,
  dealTasks,
  draftedSeat,
  enterScore,
  offerCards,
  pickCard,
  refuseSwap,
  requestSwap,
  setTasks,
  setTaskVisibility,
  expiryCutoff,
  joinRoom,
  keepTask,
  markTask,
  startDraft,
  takeSwapCard,
  type Claim,
  type ClaimRefusal,
  type DraftMode,
  type FormationRefusal,
  type JoinRefusal,
  type ModeRefusal,
  type PickRefusal,
  type Room,
  type Score,
  type ScoreRefusal,
  type Slot,
  type Squads,
  type StartRefusal,
  type SwapOffer,
  type SwapRefusal,
  type TaskRefusal,
  type TaskVisibilityRefusal,
} from '@drafter/domain';
import { and, asc, eq, isNotNull, isNull, lte } from 'drizzle-orm';
import { CLOCK, type Clock } from '../clock.ts';
import { DATABASE, type Database } from '../db/database.ts';
import { players, rooms, slots } from '../db/schema.ts';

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
  async deleteExpired(roomId?: string, database: Database = this.database): Promise<void> {
    const expired = lte(rooms.lastActivityAt, expiryCutoff(this.now()));
    await database
      .delete(rooms)
      .where(roomId === undefined ? expired : and(eq(rooms.id, roomId), expired));
  }

  /** Records that a player did something in the room just now. */
  async touch(roomId: string, database: Database = this.database): Promise<void> {
    await database.update(rooms).set({ lastActivityAt: this.now() }).where(eq(rooms.id, roomId));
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
    database: Database = this.database,
  ): Promise<{ room: Room; viewer: number | undefined } | null> {
    await this.deleteExpired(roomId, database);
    const found = await database
      .select()
      .from(players)
      .innerJoin(rooms, eq(players.roomId, rooms.id))
      .where(eq(players.roomId, roomId))
      .orderBy(asc(players.seat));
    // A room is created together with its creator, so no players means no room.
    const [first] = found;
    if (!first) return null;
    const tokenHash = token === undefined ? undefined : hash(token);
    const { finalScore, enteredScore } = first.rooms;
    const viewer = found.findIndex((row) => row.players.tokenHash === tokenHash);
    return {
      room: {
        players: found.map(
          ({ players: { nickname, offeredFormations, formation, dealtTasks, task, claim } }) => ({
            nickname,
            ...(offeredFormations && { offeredFormations }),
            ...(formation !== null && { formation }),
            ...(dealtTasks && { dealtTasks }),
            ...(task !== null && { task }),
            ...(claim && { claim }),
          }),
        ),
        mode: first.rooms.mode,
        started: first.rooms.started,
        tasksOn: first.rooms.tasksOn,
        tasksRevealed: first.rooms.tasksRevealed,
        scoreEntered: finalScore !== null || enteredScore !== null,
        ...(finalScore && { finalScore }),
        ...(enteredScore && { enteredScore }),
      },
      viewer: viewer === -1 ? undefined : viewer,
    };
  }

  /** The positions that have cards, for the squad of each player. */
  async squads(roomId: string, database: Database = this.database): Promise<Squads> {
    const found = await database.select().from(slots).where(eq(slots.roomId, roomId));
    const squads = [new Map<number, Slot>(), new Map<number, Slot>()];
    for (const { seat, slot, offered, picked, swapRequested, swapCards } of found) {
      squads[seat - 1]!.set(slot, {
        offered,
        ...(picked !== null && { picked }),
        ...(swapRequested && { swap: swapCards ? { cards: swapCards } : {} }),
      });
    }
    return squads;
  }

  /** Deals the cards for a position, unless it already has them. */
  async offer(
    roomId: string,
    token: string | undefined,
    slot: number,
  ): Promise<PickRefusal | 'not-found' | undefined> {
    const found = await this.find(roomId, token);
    if (!found) return 'not-found';
    const { room, viewer } = found;
    const squads = await this.squads(roomId);
    const owner = viewer === undefined ? 0 : draftedSeat(room, viewer);
    const current = squads[owner]?.get(slot);
    const offered = offerCards(room, viewer, slot, current, (count) => randomInt(count));
    if (typeof offered === 'string') return offered;
    // If another tab dealt them first, its cards stay.
    await this.database
      .insert(slots)
      .values({ roomId, seat: owner + 1, slot, offered: [...offered.offered] })
      .onConflictDoNothing();
    await this.touch(roomId);
    return undefined;
  }

  /** Stores the card a player picked for a position. The last pick of the draft deals the tasks. */
  async pick(
    roomId: string,
    token: string | undefined,
    slot: number,
    index: number,
  ): Promise<PickRefusal | 'not-found' | undefined> {
    const found = await this.find(roomId, token);
    if (!found) return 'not-found';
    const { room, viewer } = found;
    const squads = await this.squads(roomId);
    const owner = viewer === undefined ? 0 : draftedSeat(room, viewer);
    const picked = pickCard(room, viewer, squads[owner]?.get(slot), index);
    if (typeof picked === 'string') return picked;
    return this.database.transaction(async (transaction) => {
      const updated = await transaction
        .update(slots)
        .set({ picked: index })
        .where(
          and(
            eq(slots.roomId, roomId),
            eq(slots.seat, owner + 1),
            eq(slots.slot, slot),
            isNull(slots.picked),
          ),
        )
        .returning({ slot: slots.slot });
      // Another of the player's tabs may have picked since the position was read.
      if (updated.length === 0) return 'filled';
      // This locks the room's row until the commit. So if both players make their last pick at once,
      // the second one reads the squads after the first pick is stored, and deals the tasks.
      await this.touch(roomId, transaction);
      const squadsNow = await this.squads(roomId, transaction);
      const dealt = dealTasks(room, squadsNow, (count) => randomInt(count));
      for (const [seat, { dealtTasks }] of (dealt?.players ?? []).entries()) {
        await transaction
          .update(players)
          .set({ dealtTasks: [...dealtTasks!] })
          .where(and(eq(players.roomId, roomId), eq(players.seat, seat + 1)));
      }
      return undefined;
    });
  }

  /** Changes the score. `rule` says what the room becomes, or why nothing changes. */
  private async changeScore(
    roomId: string,
    token: string | undefined,
    rule: (room: Room, viewer: number | undefined, squads: Squads) => Room | ScoreRefusal,
  ): Promise<ScoreRefusal | 'not-found' | undefined> {
    return this.database.transaction(async (transaction) => {
      // Locks the room, so that two players who act at once do so one after the other.
      await transaction.select().from(rooms).where(eq(rooms.id, roomId)).for('update');
      const found = await this.find(roomId, token, transaction);
      if (!found) return 'not-found';
      const next = rule(found.room, found.viewer, await this.squads(roomId, transaction));
      if (typeof next === 'string') return next;
      await transaction
        .update(rooms)
        .set({ finalScore: next.finalScore ?? null, enteredScore: next.enteredScore ?? null })
        .where(eq(rooms.id, roomId));
      await this.touch(roomId, transaction);
      return undefined;
    });
  }

  enterScore(roomId: string, token: string | undefined, score: Score) {
    return this.changeScore(roomId, token, (room, viewer, squads) =>
      enterScore(room, viewer, squads, score),
    );
  }

  confirmScore(roomId: string, token: string | undefined, score: Score) {
    return this.changeScore(roomId, token, (room, viewer) => confirmScore(room, viewer, score));
  }

  /** Does one step of a swap. `rule` says what the position becomes, or why nothing does. */
  private async swap(
    roomId: string,
    token: string | undefined,
    slot: number,
    whose: 'own' | 'opponent',
    rule: (room: Room, viewer: number, squads: Squads) => Slot | SwapRefusal,
  ): Promise<SwapRefusal | 'not-found' | undefined> {
    const found = await this.find(roomId, token);
    if (!found) return 'not-found';
    const { room, viewer } = found;
    if (viewer === undefined) return 'not-player';
    const squads = await this.squads(roomId);
    const owner = whose === 'own' ? viewer : 1 - viewer;
    const next = rule(room, viewer, squads);
    if (typeof next === 'string') return next;
    const before = squads[owner]!.get(slot)!;
    const updated = await this.database
      .update(slots)
      .set({
        offered: [...next.offered],
        swapRequested: next.swap !== undefined,
        swapCards: next.swap?.cards ? [...next.swap.cards] : null,
      })
      .where(
        and(
          eq(slots.roomId, roomId),
          eq(slots.seat, owner + 1),
          eq(slots.slot, slot),
          // Only if nothing happened to the position since it was read.
          eq(slots.offered, [...before.offered]),
          eq(slots.swapRequested, before.swap !== undefined),
          before.swap?.cards ? isNotNull(slots.swapCards) : isNull(slots.swapCards),
        ),
      )
      .returning({ slot: slots.slot });
    if (updated.length === 0) return 'no-request';
    await this.touch(roomId);
    return undefined;
  }

  requestSwap(roomId: string, token: string | undefined, slot: number) {
    return this.swap(roomId, token, slot, 'own', (room, viewer, squads) =>
      requestSwap(room, viewer, squads, slot),
    );
  }

  approveSwap(roomId: string, token: string | undefined, slot: number, offer: SwapOffer) {
    return this.swap(roomId, token, slot, 'opponent', (room, viewer, squads) =>
      approveSwap(room, viewer, squads, slot, offer, (count) => randomInt(count)),
    );
  }

  refuseSwap(roomId: string, token: string | undefined, slot: number) {
    return this.swap(roomId, token, slot, 'opponent', (room, viewer, squads) =>
      refuseSwap(room, viewer, squads, slot),
    );
  }

  takeSwapCard(roomId: string, token: string | undefined, slot: number, index: number) {
    return this.swap(roomId, token, slot, 'own', (room, viewer, squads) =>
      takeSwapCard(room, viewer, squads, slot, index),
    );
  }

  /** Changes the mode, if the one who asks may do that. */
  async setMode(
    roomId: string,
    token: string | undefined,
    mode: DraftMode,
  ): Promise<ModeRefusal | 'not-found' | undefined> {
    const found = await this.find(roomId, token);
    if (!found) return 'not-found';
    const changed = changeMode(found.room, found.viewer, mode);
    if (typeof changed === 'string') return changed;
    return (await this.updateLobby(roomId, { mode })) ? undefined : 'started';
  }

  /** Turns tasks on or off, or chooses secret or revealed, if the one who asks may. */
  async setTaskSetting(
    roomId: string,
    token: string | undefined,
    setting: { on: boolean } | { revealed: boolean },
  ): Promise<TaskVisibilityRefusal | 'not-found' | undefined> {
    const found = await this.find(roomId, token);
    if (!found) return 'not-found';
    const { room, viewer } = found;
    const changed =
      'on' in setting
        ? setTasks(room, viewer, setting.on)
        : setTaskVisibility(room, viewer, setting.revealed);
    if (typeof changed === 'string') return changed;
    const change = 'on' in setting ? { tasksOn: setting.on } : { tasksRevealed: setting.revealed };
    return (await this.updateLobby(roomId, change)) ? undefined : 'started';
  }

  /** Starts the draft, if the one who asks may do that. */
  async start(
    roomId: string,
    token: string | undefined,
  ): Promise<StartRefusal | 'not-found' | undefined> {
    const found = await this.find(roomId, token);
    if (!found) return 'not-found';
    const started = startDraft(found.room, found.viewer);
    if (typeof started === 'string') return started;
    const dealt = dealFormations(started, (count) => randomInt(count));
    return this.database.transaction(async (transaction) => {
      if (!(await this.updateLobby(roomId, { started: true }, transaction))) return 'started';
      for (const [index, { offeredFormations }] of dealt.players.entries()) {
        await transaction
          .update(players)
          .set({ offeredFormations: [...offeredFormations!] })
          .where(and(eq(players.roomId, roomId), eq(players.seat, index + 1)));
      }
      return undefined;
    });
  }

  /** Stores the formation a player chose, if they may choose it. */
  async chooseFormation(
    roomId: string,
    token: string | undefined,
    formation: string,
  ): Promise<FormationRefusal | 'not-found' | undefined> {
    const found = await this.find(roomId, token);
    if (!found) return 'not-found';
    const chosen = chooseFormation(found.room, found.viewer, formation);
    if (typeof chosen === 'string') return chosen;
    const updated = await this.database
      .update(players)
      .set({ formation })
      .where(
        and(
          eq(players.roomId, roomId),
          eq(players.seat, found.viewer! + 1),
          isNull(players.formation),
        ),
      )
      .returning({ seat: players.seat });
    // Another of the player's tabs may have chosen since the room was read.
    if (updated.length === 0) return 'already-chosen';
    await this.touch(roomId);
    return undefined;
  }

  /** Stores the task a player keeps, if they may keep it. */
  async keepTask(
    roomId: string,
    token: string | undefined,
    task: string,
  ): Promise<TaskRefusal | 'not-found' | undefined> {
    const found = await this.find(roomId, token);
    if (!found) return 'not-found';
    const kept = keepTask(found.room, found.viewer, task);
    if (typeof kept === 'string') return kept;
    const updated = await this.database
      .update(players)
      .set({ task })
      .where(
        and(eq(players.roomId, roomId), eq(players.seat, found.viewer! + 1), isNull(players.task)),
      )
      .returning({ seat: players.seat });
    // Another of the player's tabs may have kept one since the room was read.
    if (updated.length === 0) return 'already-kept';
    await this.touch(roomId);
    return undefined;
  }

  /** Stores how a player marked their own task, if they may mark it. */
  async markTask(
    roomId: string,
    token: string | undefined,
    claim: Claim,
  ): Promise<ClaimRefusal | 'not-found' | undefined> {
    const found = await this.find(roomId, token);
    if (!found) return 'not-found';
    const marked = markTask(found.room, found.viewer, claim);
    if (typeof marked === 'string') return marked;
    const updated = await this.database
      .update(players)
      .set({ claim })
      .where(
        and(eq(players.roomId, roomId), eq(players.seat, found.viewer! + 1), isNull(players.claim)),
      )
      .returning({ seat: players.seat });
    // Another of the player's tabs may have marked it since the room was read.
    if (updated.length === 0) return 'already-marked';
    await this.touch(roomId);
    return undefined;
  }

  /** False if the draft was started after the room was read, so that nothing was changed. */
  private async updateLobby(
    roomId: string,
    change: Partial<
      Pick<typeof rooms.$inferInsert, 'mode' | 'started' | 'tasksOn' | 'tasksRevealed'>
    >,
    database: Database = this.database,
  ): Promise<boolean> {
    const updated = await database
      .update(rooms)
      .set({ ...change, lastActivityAt: this.now() })
      .where(and(eq(rooms.id, roomId), eq(rooms.started, false)))
      .returning({ id: rooms.id });
    return updated.length > 0;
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
