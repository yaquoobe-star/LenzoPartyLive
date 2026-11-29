export type RoomLifecycleStatus = 'active' | 'empty' | 'closed';

/**
 * Duration (5 seconds) an empty or host-vacated Party Room stays open
 * before automatically closing cleanly.
 */
export const PARTY_EMPTY_ROOM_CLEANUP_MS = 5 * 1000;

/**
 * Default duration (5 minutes) an empty Solo Live Room
 * stays visible before the backend automatically closes it.
 */
export const EMPTY_ROOM_CLEANUP_MS = 5 * 60 * 1000;

/**
 * Grace period (20 seconds) before a genuinely disconnected WebSocket
 * participant (network drop or app force-close) is marked LEFT and removed from their seat.
 */
export const DISCONNECT_GRACE_MS = 20 * 1000;

/**
 * Heartbeat stale threshold (32 seconds — 4x the 8s heartbeat interval) for participants
 * who lost internet or closed the app without cleanly disconnecting.
 */
export const HEARTBEAT_STALE_MS = 32 * 1000;

/**
 * Duration (15 minutes) to remember auto-closed/ended room IDs on the server
 * so late Firestore hydration or stale heartbeats cannot resurrect them.
 */
export const RECENTLY_CLOSED_TTL_MS = 15 * 60 * 1000;

/**
 * Format remaining countdown milliseconds as MM:SS (e.g. "04:59").
 */
export function formatCountdownMMSS(remainingMs: number): string {
  const safeSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(safeSec / 60);
  const secs = safeSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
