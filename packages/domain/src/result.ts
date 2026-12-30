import type { Player, Room } from './room.ts';
import { TASKS, type Task } from './task-list.ts';

/** How a player's total comes about. */
export interface PlayerResult {
  /** Their goals in the final score. */
  scored: number;
  /** The extra goals for a completed task: 1 for an easy one, 3 for a hard one, otherwise 0. */
  task: number;
  /** The extra goal for a won penalty shoot-out, otherwise 0. */
  shootout: number;
  total: number;
}

/** The result in Drafter as one player sees it. */
export interface ResultView {
  own: PlayerResult;
  opponent: PlayerResult;
  /** Null after a draw. */
  winner: 'own' | 'opponent' | null;
}

const TASK_GOALS: Record<Task['difficulty'], number> = { easy: 1, hard: 3 };
const SHOOTOUT_GOALS = 1;

function taskGoals({ task, claim }: Player): number {
  if (claim !== 'completed') return 0;
  const kept = TASKS.find(({ id }) => id === task);
  return kept ? TASK_GOALS[kept.difficulty] : 0;
}

/** The result, or undefined while the score isn't final or a player has to mark their task. */
export function viewResult(room: Room, viewer: number): ResultView | undefined {
  const { finalScore, players } = room;
  if (!finalScore) return undefined;
  if (players.some(({ task, claim }) => task !== undefined && !claim)) return undefined;
  const resultOf = (seat: number): PlayerResult => {
    const scored = finalScore.goals[seat]!;
    const task = taskGoals(players[seat]!);
    const shootout = finalScore.shootout === seat ? SHOOTOUT_GOALS : 0;
    return { scored, task, shootout, total: scored + task + shootout };
  };
  const [own, opponent] = [resultOf(viewer), resultOf(1 - viewer)];
  const ahead = own.total > opponent.total ? 'own' : 'opponent';
  return { own, opponent, winner: own.total === opponent.total ? null : ahead };
}
