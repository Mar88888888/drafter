import type { Card } from './cards.ts';
import type { DraftMode } from './lobby.ts';
import { draftedSeat, type Slot, type SlotView } from './picking.ts';
import { viewResult, type ResultView } from './result.ts';
import { viewScore, type ScoreView, type StoredScore } from './score.ts';
import { TASKS, type Task } from './task-list.ts';

/** How a player marked their own task after the match. */
export type Claim = 'completed' | 'not-completed';

export interface Player {
  nickname: string;
  /** Set when the draft starts. */
  offeredFormations?: readonly string[];
  formation?: string;
  /** The IDs of the two tasks dealt to the player, once both squads are full. */
  dealtTasks?: readonly string[];
  /** The ID of the task they kept. */
  task?: string;
  /** Set once they have marked it. */
  claim?: Claim;
}

/** A full squad, as both players see it once the draft is completed. */
export interface SquadView {
  formation: string;
  /** In the order of the formation's positions. */
  cards: readonly Card[];
  /** The open swap requests, by position. */
  swaps?: Readonly<Record<number, SwapView>>;
}

export interface SwapView {
  approved: boolean;
  /** The five cards to choose from. Only the squad's owner gets them. */
  cards?: readonly Card[];
}

/** A player's own tasks, by ID. */
export interface OwnTasks {
  /** The easy one first. */
  dealt: readonly string[];
  kept: string | null;
  /** Once they have marked it. */
  claim?: Claim;
}

/** What a player may know about the opponent's tasks. Only `difficulty` is there before secret ones are revealed. */
export interface OpponentTasks {
  /** Of the task the opponent kept. Null while they haven't kept one. */
  difficulty: Task['difficulty'] | null;
  /** The IDs of the two tasks dealt to the opponent, the easy one first. */
  dealt?: readonly string[];
  /** The ID of the one they kept. */
  kept?: string;
  claim?: Claim;
}

/** What a player may know about the draft once it has started. */
export interface DraftView {
  offered: readonly string[];
  formation: string | null;
  /** The formation of the squad the player drafts for the opponent. Null in own-team mode. */
  opponentFormation: string | null;
  /** The 11 positions of the squad the player drafts, once its owner has chosen a formation. */
  slots?: readonly SlotView[];
  /** Both squads, from the moment each has 11 rule cards. */
  completed?: { own: SquadView; opponent: SquadView };
}

/** The positions of each player's squad that have cards, by player and then by position. */
export type Squads = readonly (ReadonlyMap<number, Slot> | undefined)[];

function viewSlots(squad: ReadonlyMap<number, Slot> | undefined): SlotView[] {
  return Array.from({ length: 11 }, (_, index) => {
    const slot = squad?.get(index);
    if (!slot) return {};
    return slot.picked === undefined
      ? { offered: slot.offered }
      : { card: slot.offered[slot.picked]! };
  });
}

export interface Room {
  /** The creator first. */
  players: readonly Player[];
  mode: DraftMode;
  /** Whether the creator has started the draft. */
  started: boolean;
  /** Secret tasks are off and secret until the creator says otherwise. */
  tasksOn?: boolean;
  tasksRevealed?: boolean;
  /** Set once a score has been entered. */
  scoreEntered?: boolean;
  finalScore?: StoredScore;
  /** The score that waits for a confirmation, and the player who entered it. */
  enteredScore?: { score: StoredScore; by: number };
}

export type JoinRefusal = 'room-full' | 'invalid-nickname';

/** What one person may know about a room. */
export type RoomView =
  | {
      status: 'player';
      opponent: string | null;
      opponentOffline: boolean;
      creator: boolean;
      mode: DraftMode;
      started: boolean;
      draft?: DraftView;
      /** Only while tasks are on. */
      tasks?: { revealed: boolean; own?: OwnTasks; opponent?: OpponentTasks };
      /** Once a score can be entered. */
      score?: ScoreView;
      /** Once the score is final and every task is marked. */
      result?: ResultView;
    }
  | { status: 'open' }
  | { status: 'full' };

const MAX_PLAYERS = 2;
const MAX_NICKNAME_LENGTH = 20;

/** The nickname as it is stored, or null if it isn't valid. */
function parseNickname(nickname: string): string | null {
  const trimmed = nickname.trim();
  // Spreading counts code points, so an emoji such as 🏆 is one character.
  const length = [...trimmed].length;
  return length < 1 || length > MAX_NICKNAME_LENGTH ? null : trimmed;
}

/** A new room with its creator in it, or null if the nickname isn't valid. */
export function createRoom(nickname: string): Room | null {
  const parsed = parseNickname(nickname);
  return parsed === null ? null : { players: [{ nickname: parsed }], mode: 'own', started: false };
}

/** The open requests of a squad, without the offered cards unless the viewer owns it. */
function viewSwaps(squad: ReadonlyMap<number, Slot> | undefined, owned: boolean) {
  const open = [...(squad ?? [])].flatMap(([index, { swap }]) =>
    swap
      ? [[index, { approved: !!swap.cards, ...(owned && swap.cards && { cards: swap.cards }) }]]
      : [],
  );
  return open.length > 0 ? (Object.fromEntries(open) as Record<number, SwapView>) : undefined;
}

/** Both squads as the viewer's own and the opponent's, or undefined while one isn't full. */
function completedDraft(room: Room, viewer: number, squads: Squads): DraftView['completed'] {
  const full = [0, 1].map((seat): SquadView | undefined => {
    const formation = room.players[seat]?.formation;
    const cards = viewSlots(squads[seat]).flatMap(({ card }) => card ?? []);
    if (formation === undefined || cards.length !== 11) return undefined;
    const swaps = viewSwaps(squads[seat], seat === viewer);
    return { formation, cards, ...(swaps && { swaps }) };
  });
  const [own, opponent] = [full[viewer], full[1 - viewer]];
  return own && opponent ? { own, opponent } : undefined;
}

/** What the other player may know of a player's tasks, or undefined if that is nothing. */
function viewOpponentTasks(
  { dealtTasks, task, claim }: Player,
  revealed: boolean,
): OpponentTasks | undefined {
  const difficulty = TASKS.find(({ id }) => id === task)?.difficulty ?? null;
  if (!revealed) return difficulty === null ? undefined : { difficulty };
  if (!dealtTasks) return undefined;
  return {
    difficulty,
    dealt: dealtTasks,
    ...(task !== undefined && { kept: task }),
    ...(claim && { claim }),
  };
}

/** The room with the newcomer in it, or why they can't join. */
export function joinRoom(room: Room, nickname: string): Room | JoinRefusal {
  if (room.players.length >= MAX_PLAYERS) return 'room-full';
  const parsed = parseNickname(nickname);
  if (parsed === null) return 'invalid-nickname';
  return { ...room, players: [...room.players, { nickname: parsed }] };
}

/**
 * `viewer` is the index of the player who asks, or undefined for anyone else. `connected` holds the
 * indexes of the players who have a page of the room open.
 */
export function viewRoom(
  room: Room,
  viewer: number | undefined,
  connected: ReadonlySet<number> = new Set(),
  squads: Squads = [],
): RoomView {
  if (viewer === undefined) {
    return { status: room.players.length < MAX_PLAYERS ? 'open' : 'full' };
  }
  const index = room.players.findIndex((_, other) => other !== viewer);
  const completed = completedDraft(room, viewer, squads);
  const { dealtTasks, task, claim } = room.players[viewer] ?? {};
  const other = room.players[index];
  const score = viewScore(room, viewer, squads);
  const result = viewResult(room, viewer);
  // Secret tasks are revealed once the score is final.
  const revealed = room.tasksRevealed === true || room.finalScore !== undefined;
  const opponentTasks = other && viewOpponentTasks(other, revealed);
  return {
    status: 'player',
    opponent: room.players[index]?.nickname ?? null,
    opponentOffline: index !== -1 && !connected.has(index),
    creator: viewer === 0,
    mode: room.mode,
    started: room.started,
    ...(room.tasksOn && {
      tasks: {
        revealed: room.tasksRevealed === true,
        ...(dealtTasks && {
          own: { dealt: dealtTasks, kept: task ?? null, ...(claim && { claim }) },
        }),
        ...(opponentTasks && { opponent: opponentTasks }),
      },
    }),
    ...(score && { score }),
    ...(result && { result }),
    ...(room.started && {
      draft: {
        offered: room.players[viewer]?.offeredFormations ?? [],
        formation: room.players[viewer]?.formation ?? null,
        opponentFormation:
          room.mode === 'opponent' ? (room.players[index]?.formation ?? null) : null,
        // Only the squad this player drafts: the other one's cards stay with its drafter.
        ...(room.players[draftedSeat(room, viewer)]?.formation !== undefined && {
          slots: viewSlots(squads[draftedSeat(room, viewer)]),
        }),
        ...(completed && { completed }),
      },
    }),
  };
}
