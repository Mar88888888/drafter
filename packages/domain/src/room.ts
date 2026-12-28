export interface Player {
  nickname: string;
}

export interface Room {
  players: readonly Player[];
}

const MAX_NICKNAME_LENGTH = 20;

/** A new room with its creator in it, or null if the nickname isn't valid. */
export function createRoom(nickname: string): Room | null {
  const trimmed = nickname.trim();
  // Spreading counts code points, so an emoji such as 🏆 is one character.
  const length = [...trimmed].length;
  if (length < 1 || length > MAX_NICKNAME_LENGTH) return null;
  return { players: [{ nickname: trimmed }] };
}
