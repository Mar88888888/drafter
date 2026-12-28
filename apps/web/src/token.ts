/** The browser keeps one secret token for each room. */
const key = (roomId: string) => `drafter.token.${roomId}`;

export function loadToken(roomId: string): string | null {
  return localStorage.getItem(key(roomId));
}

export function saveToken(roomId: string, token: string): void {
  localStorage.setItem(key(roomId), token);
}
