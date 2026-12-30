import { areFull } from './picking.ts';
import type { Room, Squads } from './room.ts';

/** The result of the match as one player sees it. The goals of a shoot-out are not in it. */
export interface Score {
  own: number;
  opponent: number;
  /** Who won the penalty shoot-out, if there was one. */
  shootout?: 'own' | 'opponent';
}

/** The result by seat, as a room stores it. */
export interface StoredScore {
  goals: readonly [number, number];
  shootout?: 0 | 1;
}

/** What both players may know about the score, once one can be entered. */
export interface ScoreView {
  final: Score | null;
  /** The score that waits for one player's confirmation. It is a correction if there is a final one. */
  entered: { score: Score; byYou: boolean } | null;
}

export type ScoreRefusal =
  'not-player' | 'not-completed' | 'task-missing' | 'invalid-score' | 'outdated' | 'own-score';

const MAX_GOALS = 99;

const isGoals = (goals: number): boolean =>
  Number.isInteger(goals) && goals >= 0 && goals <= MAX_GOALS;

/** The score by seat, or null if there is no such result. */
function parseScore({ own, opponent, shootout }: Score, viewer: number): StoredScore | null {
  if (!isGoals(own) || !isGoals(opponent)) return null;
  if (shootout && own !== opponent) return null;
  const winner = shootout === 'own' ? viewer : 1 - viewer;
  return {
    goals: viewer === 0 ? [own, opponent] : [opponent, own],
    ...(shootout && { shootout: winner === 0 ? 0 : 1 }),
  };
}

function scoreFor({ goals, shootout }: StoredScore, viewer: number): Score {
  return {
    own: goals[viewer]!,
    opponent: goals[1 - viewer]!,
    ...(shootout !== undefined && { shootout: shootout === viewer ? 'own' : 'opponent' }),
  };
}

const isSame = (a: StoredScore, b: StoredScore): boolean =>
  a.goals[0] === b.goals[0] && a.goals[1] === b.goals[1] && a.shootout === b.shootout;

/** Why no score can be entered yet, or null if one can. */
function notYet(room: Room, squads: Squads): 'not-completed' | 'task-missing' | null {
  if (!areFull(squads)) return 'not-completed';
  return room.tasksOn && room.players.some(({ task }) => task === undefined)
    ? 'task-missing'
    : null;
}

function finish(room: Room, score: StoredScore): Room {
  const next: Room = { ...room, finalScore: score };
  delete next.enteredScore;
  return next;
}

/**
 * The room with the score that a player entered, which waits for the other player. It is final if
 * the other player had entered the same. If there is a final score, a different one is a correction.
 */
export function enterScore(
  room: Room,
  viewer: number | undefined,
  squads: Squads,
  entry: Score,
): Room | ScoreRefusal {
  if (viewer === undefined || !room.players[viewer]) return 'not-player';
  const refusal = notYet(room, squads);
  if (refusal) return refusal;
  const score = parseScore(entry, viewer);
  if (!score) return 'invalid-score';
  const waiting = room.enteredScore;
  if (waiting && isSame(waiting.score, score)) {
    return waiting.by === viewer ? room : finish(room, score);
  }
  if (!waiting && room.finalScore && isSame(room.finalScore, score)) return room;
  return { ...room, scoreEntered: true, enteredScore: { score, by: viewer } };
}

/** The other player confirms the entered score. `entry` is the one they saw. */
export function confirmScore(
  room: Room,
  viewer: number | undefined,
  entry: Score,
): Room | ScoreRefusal {
  if (viewer === undefined || !room.players[viewer]) return 'not-player';
  const score = parseScore(entry, viewer);
  if (!score) return 'invalid-score';
  const waiting = room.enteredScore;
  if (!waiting || !isSame(waiting.score, score)) return 'outdated';
  return waiting.by === viewer ? 'own-score' : finish(room, score);
}

/** What a player sees of the score, or undefined while none can be entered. */
export function viewScore(room: Room, viewer: number, squads: Squads): ScoreView | undefined {
  if (notYet(room, squads)) return undefined;
  const { finalScore, enteredScore } = room;
  return {
    final: finalScore ? scoreFor(finalScore, viewer) : null,
    entered: enteredScore
      ? { score: scoreFor(enteredScore.score, viewer), byYou: enteredScore.by === viewer }
      : null,
  };
}
