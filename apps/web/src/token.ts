/** The browser keeps one secret token for each room. */
export function saveToken(roomId: string, token: string): void {
  localStorage.setItem(`drafter.token.${roomId}`, token);
}
