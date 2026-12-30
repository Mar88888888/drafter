import { TASKS } from '@drafter/domain';

/** The task in words, with its difficulty. */
export function describeTask(id: string): string {
  const task = TASKS.find((other) => other.id === id);
  return task ? `${task.text} (${task.difficulty})` : id;
}
