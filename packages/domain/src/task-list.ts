/**
 * The tasks for FC 27, from FTR-TASK-1-C1. This is data: change it together with TASKS_VERSION. An ID
 * is stored with a room, so never reuse or rename one.
 */
export const TASKS_VERSION = 'fc27-1';

export interface Task {
  id: string;
  difficulty: 'easy' | 'hard';
  text: string;
}

export const TASKS: readonly Task[] = [
  { id: 'E01', difficulty: 'easy', text: 'Score the first goal of the match' },
  {
    id: 'E02',
    difficulty: 'easy',
    text: 'Score with a midfielder (CDM, CM, CAM, RM or LM in your formation)',
  },
  { id: 'E03', difficulty: 'easy', text: 'Score with a substitute' },
  { id: 'E04', difficulty: 'easy', text: "Score with a player's weaker foot" },
  { id: 'E05', difficulty: 'easy', text: 'Score with an outside-of-the-foot shot' },
  { id: 'E06', difficulty: 'easy', text: 'Score from outside the box' },
  { id: 'E07', difficulty: 'easy', text: 'Score 2 goals with the same player' },
  { id: 'E08', difficulty: 'easy', text: 'Have three different goalscorers' },
  { id: 'E09', difficulty: 'easy', text: 'Finish with more possession than your opponent' },
  { id: 'E10', difficulty: 'easy', text: 'Finish with at least 120 passes' },
  { id: 'E11', difficulty: 'easy', text: 'Finish without a yellow or red card' },
  { id: 'E12', difficulty: 'easy', text: 'Win at least 5 corners' },
  { id: 'H01', difficulty: 'hard', text: 'Score with a chip shot' },
  { id: 'H02', difficulty: 'hard', text: 'Score directly from a free kick' },
  { id: 'H03', difficulty: 'hard', text: 'Score with a bicycle or scissor kick' },
  { id: 'H04', difficulty: 'hard', text: 'Score with a header' },
  { id: 'H05', difficulty: 'hard', text: 'Score a hat-trick with one player' },
  {
    id: 'H06',
    difficulty: 'hard',
    text: 'Score with a defender (RB, CB or LB in your formation) in open play, not from a set piece',
  },
  {
    id: 'H07',
    difficulty: 'hard',
    text: 'Score from a corner, before the opponent clears the ball',
  },
  {
    id: 'H08',
    difficulty: 'hard',
    text: 'Score after running from your own half with one player, without passing',
  },
  { id: 'H09', difficulty: 'hard', text: 'Score 2 goals from outside the box' },
  { id: 'H10', difficulty: 'hard', text: 'Score 2 goals within 10 minutes of each other' },
  { id: 'H11', difficulty: 'hard', text: 'Score before the 15th minute' },
  { id: 'H12', difficulty: 'hard', text: "Don't concede in the first half" },
];
