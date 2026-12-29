import { loadToken } from './token.ts';

/** Asks the server to change something in the room. False if it didn't. */
export async function sendToRoom(
  roomId: string,
  path: string,
  method: string,
  body?: object,
): Promise<boolean> {
  const headers: Record<string, string> = { authorization: `Bearer ${loadToken(roomId)}` };
  if (body) headers['content-type'] = 'application/json';
  const init = { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) };
  const response = await fetch(`/api/rooms/${roomId}/${path}`, init).catch(() => undefined);
  return response?.ok ?? false;
}
