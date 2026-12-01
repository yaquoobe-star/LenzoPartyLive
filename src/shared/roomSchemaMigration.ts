import { PartyRoom, PartySeatMeta, UserProfile } from '../types';
import {
  buildSeatMetadataMap,
  deduplicatePartySeats,
  resolveSafeMaxSeats,
} from '../utils/partySeatRules';

/**
 * Party room data schema version — versioned independently from app versionName/versionCode
 * so older and newer app clients remain backward-compatible across deployments.
 */
export const CURRENT_ROOM_SCHEMA_VERSION = 2;

/**
 * Expiry thresholds for authoritative stale seat reconciliation.
 * Designed to NEVER drop actively seated users on brief network hiccups, while cleanly
 * pruning orphaned seat assignments left behind by crashed/updated/reinstalled clients.
 */
export const SEAT_HEARTBEAT_ACTIVE_WINDOW_MS = 90_000;
export const SEAT_RECONNECT_GRACE_WINDOW_MS = 75_000;
export const SEAT_ORPHAN_EXPIRY_MS = 120_000;

export interface RoomSeatPresenceSignal {
  userId: string;
  lastSeen: number;
  joinedAt?: number;
  isSpeaker?: boolean;
  connected?: boolean;
}

export interface RoomSchemaMigrationResult {
  room: PartyRoom;
  previousSchemaVersion: number;
  migrated: boolean;
  deduplicatedCount: number;
}

export interface SeatReconciliationEntry {
  seatIndex: number;
  userId: string;
  userName: string;
  reason: 'missing_presence_expired' | 'heartbeat_expired' | 'host_slot_conflict' | 'duplicate_seat';
}

export interface AuthoritativeSeatReconciliationResult {
  seats: (UserProfile | null)[];
  seatMeta: Record<string, PartySeatMeta>;
  removedStaleSeats: SeatReconciliationEntry[];
  restoredCurrentUserSeatIndex: number | null;
  changed: boolean;
  roomSchemaVersion: number;
}

function toSafeMillis(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val && typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    try {
      return (val as { toMillis: () => number }).toMillis();
    } catch {
      return 0;
    }
  }
  if (val && typeof (val as { seconds?: number }).seconds === 'number') {
    return (val as { seconds: number }).seconds * 1000;
  }
  return 0;
}

/**
 * Backward-compatible Party Room schema migration (v1 / legacy -> v2).
 *
 * Guarantees:
 * - Preserves room ID, host ID, active seated users, and seat positions.
 * - Converts legacy/outdated fields safely (`viewersCount` -> `numericParticipants`,
 *   missing `seatMeta` -> normalized metadata map, legacy `host` / `seats` shapes).
 * - Deduplicates duplicate user IDs across seats so two seats never hold the same user.
 * - Never deletes valid room history or active users.
 */
export function migratePartyRoomSchema(raw: Record<string, any> & Partial<PartyRoom>): RoomSchemaMigrationResult {
  const previousSchemaVersion =
    typeof raw.roomSchemaVersion === 'number' && Number.isFinite(raw.roomSchemaVersion)
      ? Math.max(1, Math.floor(raw.roomSchemaVersion))
      : 1;

  const hostId = typeof raw.host?.id === 'string' ? raw.host.id.trim() : '';
  const rawSeats: (UserProfile | null)[] = Array.isArray(raw.seats) ? raw.seats : [];
  const safeMaxSeats = resolveSafeMaxSeats(raw.maxSeats, rawSeats, 8);

  const rawOccupiedCount = rawSeats.filter((s) => Boolean(s && s.id)).length;
  const dedupedSeats = deduplicatePartySeats(rawSeats, safeMaxSeats, false, hostId);
  const dedupedOccupiedCount = dedupedSeats.filter((s) => Boolean(s && s.id)).length;
  const deduplicatedCount = Math.max(0, rawOccupiedCount - dedupedOccupiedCount);

  const mutedSeatIndices = Array.isArray(raw.mutedSeatIndices)
    ? raw.mutedSeatIndices
        .filter((i: unknown): i is number => typeof i === 'number' && Number.isInteger(i) && i >= 0 && i < safeMaxSeats)
    : [];

  const now = Date.now();
  const normalizedSeatMeta = buildSeatMetadataMap(
    dedupedSeats,
    hostId || null,
    mutedSeatIndices,
    raw.seatMeta && typeof raw.seatMeta === 'object' ? raw.seatMeta : undefined,
    now
  );

  const numericParticipants =
    typeof raw.numericParticipants === 'number' && Number.isFinite(raw.numericParticipants)
      ? Math.max(dedupedOccupiedCount, Math.floor(raw.numericParticipants))
      : typeof (raw as any).viewersCount === 'number' && Number.isFinite((raw as any).viewersCount)
      ? Math.max(dedupedOccupiedCount, Math.floor((raw as any).viewersCount))
      : dedupedOccupiedCount;

  const updatedAt = toSafeMillis(raw.updatedAt ?? raw.hostLastSeen ?? raw.startTime ?? (raw as any).createdAt) || now;
  const hostLastSeen = toSafeMillis(raw.hostLastSeen ?? raw.updatedAt ?? raw.startTime ?? (raw as any).createdAt) || updatedAt;

  const migratedRoom: PartyRoom = {
    ...(raw as PartyRoom),
    maxSeats: safeMaxSeats,
    seats: dedupedSeats,
    seatMeta: normalizedSeatMeta,
    mutedSeatIndices,
    numericParticipants,
    participantCount: String(numericParticipants),
    updatedAt,
    hostLastSeen,
    roomSchemaVersion: CURRENT_ROOM_SCHEMA_VERSION,
  };

  const migrated =
    previousSchemaVersion < CURRENT_ROOM_SCHEMA_VERSION ||
    deduplicatedCount > 0 ||
    !raw.seatMeta ||
    typeof raw.numericParticipants !== 'number';

  return {
    room: migratedRoom,
    previousSchemaVersion,
    migrated,
    deduplicatedCount,
  };
}

/**
 * Reconcile authoritative room seats against live participant presence, backend connection state,
 * and server timestamps.
 *
 * Rules:
 * 1. Never blindly trusts stale local cached seats.
 * 2. Never removes active users whose heartbeat or audio is fresh, or who are within reconnect grace.
 * 3. Never removes Host Seat #0 during transient disconnects unless Host explicitly left.
 * 4. Removes genuinely expired/orphaned seats left over from crashed/outdated sessions.
 * 5. Enforces strict seat uniqueness: one user per seat, one seat per user.
 * 6. Supports safe reconnection restoration when a reconnecting user's previous seat is valid and vacant.
 */
export function reconcileAuthoritativeRoomSeats(params: {
  authoritativeSeats: (UserProfile | null | undefined)[];
  maxSeats: number;
  hostId: string;
  existingSeatMeta?: Record<string, PartySeatMeta> | null;
  mutedSeatIndices?: number[];
  participantPresence: Map<string, RoomSeatPresenceSignal>;
  backendConnectedUserIds?: Set<string> | null;
  backendAuthoritativeSeats?: (UserProfile | null | undefined)[] | null;
  activeAudioUserIds?: Set<string> | null;
  currentUserId?: string | null;
  currentUserProfile?: UserProfile | null;
  preferredReconnectSeatIndex?: number | null;
  allowReconnectRestore?: boolean;
  hostExplicitlyLeft?: boolean;
  roomUpdatedAt?: number;
  serverNowMs?: number;
  hasAuthoritativePresenceSnapshot: boolean;
}): AuthoritativeSeatReconciliationResult {
  const {
    authoritativeSeats,
    maxSeats: rawMax,
    hostId,
    existingSeatMeta,
    mutedSeatIndices = [],
    participantPresence,
    backendConnectedUserIds = null,
    backendAuthoritativeSeats = null,
    activeAudioUserIds = null,
    currentUserId = null,
    currentUserProfile = null,
    preferredReconnectSeatIndex = null,
    allowReconnectRestore = false,
    hostExplicitlyLeft = false,
    roomUpdatedAt = 0,
    serverNowMs = Date.now(),
    hasAuthoritativePresenceSnapshot,
  } = params;

  const cleanHostId = typeof hostId === 'string' ? hostId.trim() : '';
  const safeMax = resolveSafeMaxSeats(rawMax, authoritativeSeats, 8);
  const removedStaleSeats: SeatReconciliationEntry[] = [];
  const seenUids = new Set<string>();
  const nextSeats: (UserProfile | null)[] = Array(safeMax).fill(null);

  for (let idx = 0; idx < safeMax; idx++) {
    const occupant = authoritativeSeats[idx] || null;
    if (!occupant || !occupant.id) {
      nextSeats[idx] = null;
      continue;
    }

    const uid = String(occupant.id);

    // Seat #0 exclusivity guard
    if (idx === 0 && cleanHostId && uid !== cleanHostId) {
      removedStaleSeats.push({
        seatIndex: idx,
        userId: uid,
        userName: occupant.name || 'User',
        reason: 'host_slot_conflict',
      });
      nextSeats[idx] = null;
      continue;
    }

    // Duplicate user guard: one user cannot occupy two seats simultaneously
    if (seenUids.has(uid)) {
      removedStaleSeats.push({
        seatIndex: idx,
        userId: uid,
        userName: occupant.name || 'User',
        reason: 'duplicate_seat',
      });
      nextSeats[idx] = null;
      continue;
    }

    // Host protection: keep Host Seat #0 unless Host explicitly left
    if (cleanHostId && uid === cleanHostId) {
      if (hostExplicitlyLeft) {
        nextSeats[idx] = null;
        continue;
      }
      seenUids.add(uid);
      nextSeats[idx] = occupant;
      continue;
    }

    // Always preserve current active user while inside the room
    if (currentUserId && uid === currentUserId) {
      seenUids.add(uid);
      nextSeats[idx] = occupant;
      continue;
    }

    // Preserve any user with active remote audio or active backend WS connection
    if (activeAudioUserIds?.has(uid) || backendConnectedUserIds?.has(uid)) {
      seenUids.add(uid);
      nextSeats[idx] = occupant;
      continue;
    }

    // If backend explicitly confirms this exact user on this seat and presence hasn't expired, preserve
    const backendSeatUser = backendAuthoritativeSeats?.[idx];
    const meta = existingSeatMeta?.[String(idx)];
    const seatJoinedAt = typeof meta?.joinedAt === 'number' && meta.joinedAt > 0 ? meta.joinedAt : roomUpdatedAt;
    const seatAgeMs = seatJoinedAt > 0 ? Math.max(0, serverNowMs - seatJoinedAt) : 0;

    if (!hasAuthoritativePresenceSnapshot) {
      // Without authoritative participant presence yet, never speculatively drop seats
      seenUids.add(uid);
      nextSeats[idx] = occupant;
      continue;
    }

    const presence = participantPresence.get(uid);
    if (presence) {
      const lastSeenAge = presence.lastSeen > 0 ? Math.max(0, serverNowMs - presence.lastSeen) : 0;
      if (presence.connected || lastSeenAge <= SEAT_ORPHAN_EXPIRY_MS) {
        seenUids.add(uid);
        nextSeats[idx] = occupant;
        continue;
      }
      removedStaleSeats.push({
        seatIndex: idx,
        userId: uid,
        userName: occupant.name || 'Member',
        reason: 'heartbeat_expired',
      });
      nextSeats[idx] = null;
      continue;
    }

    // No participant presence doc exists for this seated user.
    // Protect brand-new/reconnecting seats inside grace window; prune genuinely expired orphan seats.
    const confirmedAbsentOnBackend =
      backendConnectedUserIds !== null &&
      !backendConnectedUserIds.has(uid) &&
      (!backendSeatUser || backendSeatUser.id !== uid);

    if (seatAgeMs >= SEAT_RECONNECT_GRACE_WINDOW_MS || (confirmedAbsentOnBackend && seatAgeMs >= 30_000)) {
      removedStaleSeats.push({
        seatIndex: idx,
        userId: uid,
        userName: occupant.name || 'Member',
        reason: 'missing_presence_expired',
      });
      nextSeats[idx] = null;
      continue;
    }

    seenUids.add(uid);
    nextSeats[idx] = occupant;
  }

  // Safe reconnection seat restoration: if current user temporarily disconnected and their
  // previous seat is vacant (never overwriting another user!), restore it if allowed.
  let restoredCurrentUserSeatIndex: number | null = null;
  if (
    allowReconnectRestore &&
    currentUserId &&
    currentUserProfile &&
    typeof preferredReconnectSeatIndex === 'number' &&
    Number.isInteger(preferredReconnectSeatIndex) &&
    preferredReconnectSeatIndex >= 0 &&
    preferredReconnectSeatIndex < safeMax &&
    !seenUids.has(currentUserId)
  ) {
    const isHostSeatRequest = preferredReconnectSeatIndex === 0;
    const allowedForSlot = !isHostSeatRequest || !cleanHostId || currentUserId === cleanHostId;
    if (allowedForSlot && nextSeats[preferredReconnectSeatIndex] === null) {
      nextSeats[preferredReconnectSeatIndex] = currentUserProfile;
      seenUids.add(currentUserId);
      restoredCurrentUserSeatIndex = preferredReconnectSeatIndex;
    }
  }

  const prevSig = Array.from({ length: safeMax }, (_, i) => `${i}:${authoritativeSeats[i]?.id || ''}`).join('|');
  const nextSig = nextSeats.map((s, i) => `${i}:${s?.id || ''}`).join('|');
  const seatMeta = buildSeatMetadataMap(
    nextSeats,
    cleanHostId || null,
    mutedSeatIndices,
    existingSeatMeta || undefined,
    serverNowMs
  );

  return {
    seats: nextSeats,
    seatMeta,
    removedStaleSeats,
    restoredCurrentUserSeatIndex,
    changed: prevSig !== nextSig,
    roomSchemaVersion: CURRENT_ROOM_SCHEMA_VERSION,
  };
}
