const ROOM_LIFETIME_MS = 24 * 60 * 60 * 1000;

/** A room whose last activity was at or before this time has expired. */
export function expiryCutoff(now: Date): Date {
  return new Date(now.getTime() - ROOM_LIFETIME_MS);
}
