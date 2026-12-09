import type { PartySeatMeta } from '../types';

export type PartySeatCount = 4 | 5 | 6 | 8 | 10 | 12 | 16;

export const VALID_PARTY_SEAT_COUNTS: readonly PartySeatCount[] = [4, 5, 6, 8, 10, 12, 16] as const;

export type GuestSeatCount = 4 | 8 | 12 | 16;

export const VALID_GUEST_SEAT_COUNTS: readonly GuestSeatCount[] = [4, 8, 12, 16] as const;

export const SELECTABLE_PARTY_SEAT_COUNTS: readonly GuestSeatCount[] = [4, 8, 12, 16] as const;

export function isValidGuestSeatCount(value: unknown): value is GuestSeatCount {
  return typeof value === 'number' && (VALID_GUEST_SEAT_COUNTS as readonly number[]).includes(value);
}

export function normalizeGuestSeatCount(raw?: number | null): GuestSeatCount {
  const num = Number(raw);
  if (num === 4 || num === 8 || num === 12 || num === 16) return num;
  if (Number.isFinite(num)) {
    if (num > 12) return 16;
    if (num > 8) return 12;
    if (num > 4) return 8;
    if (num > 0) return 4;
  }
  return 8;
}

export const GUEST_SEAT_REQUIRED_LEVEL: Record<GuestSeatCount, number> = {
  4: 0,
  8: 0,
  12: 10,
  16: 15,
};

export function getRequiredLevelForGuestSeats(count: GuestSeatCount): number {
  return GUEST_SEAT_REQUIRED_LEVEL[count] ?? 0;
}

export function isGuestSeatLayoutUnlocked(
  count: GuestSeatCount,
  rawHostLevel?: number | null,
  isAdmin = false
): boolean {
  if (isAdmin) return true;
  const required = getRequiredLevelForGuestSeats(count);
  if (required <= 0) return true;
  return sanitizeUserLevel(rawHostLevel) >= required;
}

export interface PartySeatTierInfo {
  tierNumber: 1 | 2 | 3 | 4;
  tierLabel: string;
  maxSeats: GuestSeatCount;
  minLevel: number;
  title: string;
  shortLabel: string;
  description: string;
}

export const PARTY_SEAT_TIERS: PartySeatTierInfo[] = [
  {
    tierNumber: 1,
    tierLabel: '4 Seats',
    maxSeats: 4,
    minLevel: 0,
    title: '4 Seats',
    shortLabel: '4 Seats',
    description: 'Compact 4-guest voice lounge',
  },
  {
    tierNumber: 2,
    tierLabel: '8 Seats',
    maxSeats: 8,
    minLevel: 0,
    title: '8 Seats',
    shortLabel: '8 Seats',
    description: 'Classic 8-guest party stage (Host + VIP + 8)',
  },
  {
    tierNumber: 3,
    tierLabel: '12 Seats',
    maxSeats: 12,
    minLevel: 10,
    title: '12 Seats',
    shortLabel: '12 Seats',
    description: 'Auto-unlocks at Host Level 10',
  },
  {
    tierNumber: 4,
    tierLabel: '16 Seats',
    maxSeats: 16,
    minLevel: 15,
    title: '16 Seats',
    shortLabel: '16 Seats',
    description: 'Auto-unlocks at Host Level 15',
  },
];

export type PartySeatSizeTier = '4' | '5' | '6' | '8' | '10' | '12' | '16';

export interface PartySeatLayoutConfig {
  maxSeats: PartySeatCount;
  sizeTier: PartySeatSizeTier;
  heroCount: number;
  gridCols: number;
  rowCount: number;
}

export function makeSeatId(seatIndex: number): string {
  return `seat_${Math.max(0, Math.floor(seatIndex))}`;
}

export function isValidPartySeatCount(value: unknown): value is PartySeatCount {
  return typeof value === 'number' && (VALID_PARTY_SEAT_COUNTS as readonly number[]).includes(value);
}

export function sanitizeUserLevel(rawLevel?: number | null): number {
  if (typeof rawLevel !== 'number' || !Number.isFinite(rawLevel)) return 0;
  return Math.max(0, Math.floor(rawLevel));
}

export function getAllowedSeatTierForLevel(rawHostLevel?: number | null): {
  hostLevel: number;
  maxUnlockedSeats: PartySeatCount;
  isCoHostSeatUnlocked: boolean;
  canSelect8Seats: boolean;
  canSelect12Seats: boolean;
  canSelect16Seats: boolean;
  unlockedOptions: PartySeatCount[];
} {
  const hostLevel = sanitizeUserLevel(rawHostLevel);
  const canSelect12Seats = hostLevel >= GUEST_SEAT_REQUIRED_LEVEL[12];
  const canSelect16Seats = hostLevel >= GUEST_SEAT_REQUIRED_LEVEL[16];
  const unlockedOptions: PartySeatCount[] = [4, 8];
  if (canSelect12Seats) unlockedOptions.push(12);
  if (canSelect16Seats) unlockedOptions.push(16);
  const maxUnlockedSeats: PartySeatCount = canSelect16Seats ? 16 : canSelect12Seats ? 12 : 8;
  return {
    hostLevel,
    maxUnlockedSeats,
    isCoHostSeatUnlocked: true,
    canSelect8Seats: true,
    canSelect12Seats,
    canSelect16Seats,
    unlockedOptions,
  };
}

export function isSeatModeUnlockedForLevel(seats: PartySeatCount, rawHostLevel?: number | null): boolean {
  if (seats === 16) return sanitizeUserLevel(rawHostLevel) >= GUEST_SEAT_REQUIRED_LEVEL[16];
  if (seats === 12) return sanitizeUserLevel(rawHostLevel) >= GUEST_SEAT_REQUIRED_LEVEL[12];
  return true;
}

/**
 * Normalizes a requested seat count to a supported party room capacity (4, 5, 6, 8, 10, 12, or 16).
 * CRITICAL: Never clamps 16 -> 8 or 4 -> 5 based on host level, so existing rooms and seated
 * participants are NEVER truncated or dropped during synchronization.
 */
export function clampPartyMaxSeatsForHostLevel(
  requestedSeats: number | undefined | null,
  _rawHostLevel?: number | null
): PartySeatCount {
  const num = Number(requestedSeats);
  if (Number.isFinite(num)) {
    if ((VALID_PARTY_SEAT_COUNTS as readonly number[]).includes(num)) {
      return num as PartySeatCount;
    }
    if (num > 12) return 16;
    if (num > 10) return 12;
    if (num > 8) return 10;
    if (num > 6) return 8;
    if (num > 5) return 6;
    if (num === 5) return 5;
    if (num > 0 && num <= 4) return 4;
  }
  return 8;
}

export function normalizePartyMaxSeats(raw?: number | null, hostLevel?: number | null): PartySeatCount {
  return clampPartyMaxSeatsForHostLevel(raw, hostLevel);
}

/**
 * Resolves a safe seat capacity that NEVER truncates any currently occupied seat.
 */
export function resolveSafeMaxSeats(
  requestedSeats: number | undefined | null,
  rawSeats?: (unknown | null | undefined)[] | null,
  fallback: PartySeatCount = 8
): PartySeatCount {
  const requested = isValidPartySeatCount(Number(requestedSeats))
    ? (Number(requestedSeats) as PartySeatCount)
    : requestedSeats !== undefined && requestedSeats !== null && Number.isFinite(Number(requestedSeats))
      ? clampPartyMaxSeatsForHostLevel(Number(requestedSeats))
      : fallback;

  let highestOccupiedIndex = -1;
  if (Array.isArray(rawSeats)) {
    for (let i = rawSeats.length - 1; i >= 0; i--) {
      if (rawSeats[i]) {
        highestOccupiedIndex = i;
        break;
      }
    }
  }
  const minRequired = highestOccupiedIndex + 1;
  if (requested >= minRequired) return requested;
  for (const tier of VALID_PARTY_SEAT_COUNTS) {
    if (tier >= minRequired) return tier;
  }
  return 16;
}

/**
 * Seat #2 (index 1) and all non-host seats are unlocked by default.
 */
export function isSeatLockedByHostLevel(_seatIndex: number, _rawHostLevel?: number | null): boolean {
  return false;
}

/**
 * Checks whether a seat index is within the room's active capacity.
 */
export function isSeatIndexAllowedForRoom(
  seatIndex: number,
  maxSeats: number | undefined | null,
  rawHostLevel?: number | null
): boolean {
  if (typeof seatIndex !== 'number' || !Number.isInteger(seatIndex) || seatIndex < 0) {
    return false;
  }
  const safeMax = clampPartyMaxSeatsForHostLevel(maxSeats, rawHostLevel);
  return seatIndex < safeMax;
}

/**
 * Returns deterministic responsive layout configuration for 4, 5, 6, 8, 10, 12, and 16 seats
 * designed to fit cleanly inside the upper 70% Party Room viewport with zero overflow.
 */
export function getSeatLayoutConfig(maxSeats: number): PartySeatLayoutConfig {
  const normalized = clampPartyMaxSeatsForHostLevel(maxSeats);
  switch (normalized) {
    case 4:
      return { maxSeats: 4, sizeTier: '4', heroCount: 2, gridCols: 2, rowCount: 1 };
    case 5:
      return { maxSeats: 5, sizeTier: '5', heroCount: 2, gridCols: 3, rowCount: 1 };
    case 6:
      return { maxSeats: 6, sizeTier: '6', heroCount: 2, gridCols: 4, rowCount: 1 };
    case 8:
      return { maxSeats: 8, sizeTier: '8', heroCount: 2, gridCols: 3, rowCount: 2 };
    case 10:
      return { maxSeats: 10, sizeTier: '10', heroCount: 2, gridCols: 4, rowCount: 2 };
    case 12:
      return { maxSeats: 12, sizeTier: '12', heroCount: 2, gridCols: 5, rowCount: 2 };
    case 16:
    default:
      return { maxSeats: 16, sizeTier: '16', heroCount: 2, gridCols: 5, rowCount: 3 };
  }
}

/**
 * Deduplicates a seat array so every user ID occupies AT MOST ONE seat
 * and every seat slot holds AT MOST ONE user (or null).
 * Seat #0 (Host Throne) is strictly preserved for `hostId` whenever `hostId` is provided.
 */
export function deduplicatePartySeats<T extends { id?: string } | null | undefined>(
  rawSeats: T[] | undefined | null,
  targetLength?: number,
  preferLatest = false,
  hostId?: string | null
): (Exclude<T, undefined> | null)[] {
  const arr = Array.isArray(rawSeats) ? rawSeats : [];
  const len = typeof targetLength === 'number' && targetLength > 0 ? targetLength : arr.length;
  const next: (Exclude<T, undefined> | null)[] = Array(len).fill(null);
  const seenIds = new Set<string>();
  const cleanHostId = typeof hostId === 'string' ? hostId.trim() : '';

  // Always reserve seat_0 exclusively for hostId if hostId is present in seat_0
  if (len > 0 && arr[0]) {
    const uid0 = typeof arr[0] === 'object' && arr[0] && 'id' in arr[0] ? String((arr[0] as any).id || '').trim() : '';
    if (!cleanHostId || uid0 === cleanHostId) {
      if (uid0) seenIds.add(uid0);
      next[0] = arr[0] as Exclude<T, undefined>;
    }
  }

  if (preferLatest) {
    for (let i = Math.min(len, arr.length) - 1; i >= 0; i--) {
      if (i === 0 && next[0]) continue;
      const seat = arr[i];
      if (!seat) continue;
      const uid = typeof seat === 'object' && seat && 'id' in seat ? String((seat as any).id || '').trim() : '';
      if (i === 0 && cleanHostId && uid && uid !== cleanHostId) continue;
      if (uid) {
        if (seenIds.has(uid)) continue;
        seenIds.add(uid);
      }
      next[i] = seat as Exclude<T, undefined>;
    }
  } else {
    for (let i = 0; i < Math.min(len, arr.length); i++) {
      if (i === 0 && next[0]) continue;
      const seat = arr[i];
      if (!seat) continue;
      const uid = typeof seat === 'object' && seat && 'id' in seat ? String((seat as any).id || '').trim() : '';
      if (i === 0 && cleanHostId && uid && uid !== cleanHostId) continue;
      if (uid) {
        if (seenIds.has(uid)) continue;
        seenIds.add(uid);
      }
      next[i] = seat as Exclude<T, undefined>;
    }
  }

  return next;
}

/**
 * Builds persistent seat metadata keyed by stable seatId (`seat_0` .. `seat_N`),
 * preserving `joinedAt` timestamps for unchanged occupants.
 */
export function buildSeatMetadataMap<T extends { id?: string } | null | undefined>(
  seats: T[],
  hostId?: string | null,
  mutedSeatIndices?: number[],
  previousMeta?: Record<string, PartySeatMeta> | null,
  now = Date.now()
): Record<string, PartySeatMeta> {
  const mutedSet = new Set(Array.isArray(mutedSeatIndices) ? mutedSeatIndices : []);
  const meta: Record<string, PartySeatMeta> = {};
  for (let idx = 0; idx < seats.length; idx++) {
    const seatId = makeSeatId(idx);
    const occupant = seats[idx];
    const uid =
      occupant && typeof occupant === 'object' && 'id' in occupant
        ? String((occupant as any).id || '').trim() || null
        : null;
    const prev = previousMeta?.[seatId];
    const sameOccupant = Boolean(uid && prev?.occupiedByUserId === uid);
    meta[seatId] = {
      seatId,
      seatPosition: idx,
      occupiedByUserId: uid,
      joinedAt: uid ? (sameOccupant && typeof prev?.joinedAt === 'number' ? prev.joinedAt : now) : null,
      audioStatus: uid ? (sameOccupant && prev?.audioStatus && prev.audioStatus !== 'idle' ? prev.audioStatus : 'connected') : 'idle',
      isMicMuted: uid ? mutedSet.has(idx) : false,
      isHostSeat: idx === 0 || Boolean(hostId && uid && uid === hostId),
    };
  }
  return meta;
}

/**
 * Pure atomic seat assignment engine:
 * - Permanently reserves Seat #0 (`seat_0`) exclusively for `hostId`.
 * - Never overwrites or displaces an already-occupied seat.
 * - Never shifts or reorders existing participants.
 * - If user already sits in a seat and `autoAssign` is requested, keeps them in place.
 * - If no seats are vacant, returns `{ ok: false, full: true }` without mutating any seat.
 */
export function assignSeatAtomically<T extends { id: string }>(params: {
  seats: (T | null | undefined)[];
  maxSeats: number;
  hostId?: string | null;
  user: T;
  targetSeatIndex?: number | null;
  autoAssign?: boolean;
  mutedSeatIndices?: number[];
  existingMeta?: Record<string, PartySeatMeta> | null;
  now?: number;
}): {
  ok: boolean;
  conflict?: boolean;
  full?: boolean;
  assignedSeatIndex: number;
  seats: (T | null)[];
  seatMeta: Record<string, PartySeatMeta>;
  error?: string;
} {
  const {
    seats: rawSeats,
    maxSeats: rawMax,
    hostId,
    user,
    targetSeatIndex,
    autoAssign = false,
    mutedSeatIndices,
    existingMeta,
    now = Date.now(),
  } = params;

  const cleanHostId = typeof hostId === 'string' ? hostId.trim() : '';
  const safeMax = resolveSafeMaxSeats(rawMax, rawSeats);
  const nextSeats = deduplicatePartySeats(rawSeats, safeMax, false, cleanHostId) as (T | null)[];
  const isHostUser = Boolean(cleanHostId && user.id === cleanHostId);

  const existingIdx = nextSeats.findIndex((s) => s?.id === user.id);

  // Determine target index
  let chosenIdx: number = -1;
  if (typeof targetSeatIndex === 'number' && Number.isInteger(targetSeatIndex)) {
    if (targetSeatIndex < 0 || targetSeatIndex >= safeMax) {
      return {
        ok: false,
        assignedSeatIndex: -1,
        seats: nextSeats,
        seatMeta: buildSeatMetadataMap(nextSeats, cleanHostId, mutedSeatIndices, existingMeta, now),
        error: 'Selected seat is outside this room layout.',
      };
    }
    if (targetSeatIndex === 0 && cleanHostId && !isHostUser) {
      if (!autoAssign) {
        return {
          ok: false,
          conflict: true,
          assignedSeatIndex: -1,
          seats: nextSeats,
          seatMeta: buildSeatMetadataMap(nextSeats, cleanHostId, mutedSeatIndices, existingMeta, now),
          error: 'Seat #1 is permanently reserved for the Room Host.',
        };
      }
    } else {
      chosenIdx = targetSeatIndex;
    }
  }

  // If explicit target chosen, validate occupancy
  if (chosenIdx >= 0) {
    const occupant = nextSeats[chosenIdx];
    if (occupant && occupant.id !== user.id) {
      if (!autoAssign) {
        return {
          ok: false,
          conflict: true,
          assignedSeatIndex: -1,
          seats: nextSeats,
          seatMeta: buildSeatMetadataMap(nextSeats, cleanHostId, mutedSeatIndices, existingMeta, now),
          error: `Seat #${chosenIdx + 1} is already occupied.`,
        };
      }
      chosenIdx = -1;
    }
  }

  // Auto-assign to an open seat if needed (never steal Seat #0 for non-host)
  if (chosenIdx < 0) {
    if (existingIdx >= 0 && !(existingIdx === 0 && cleanHostId && !isHostUser)) {
      chosenIdx = existingIdx;
    } else if (isHostUser && (!nextSeats[0] || nextSeats[0]?.id === user.id)) {
      chosenIdx = 0;
    } else {
      const startIdx = cleanHostId && !isHostUser ? 1 : 0;
      for (let i = startIdx; i < safeMax; i++) {
        if (!nextSeats[i]) {
          chosenIdx = i;
          break;
        }
      }
    }
  }

  if (chosenIdx < 0) {
    return {
      ok: false,
      full: true,
      assignedSeatIndex: -1,
      seats: nextSeats,
      seatMeta: buildSeatMetadataMap(nextSeats, cleanHostId, mutedSeatIndices, existingMeta, now),
      error: 'All seats are currently full.',
    };
  }

  // Move user only if changing from an old seat to a different vacant seat; never touch any other user
  if (existingIdx >= 0 && existingIdx !== chosenIdx && nextSeats[existingIdx]?.id === user.id) {
    nextSeats[existingIdx] = null;
  }
  nextSeats[chosenIdx] = user;

  return {
    ok: true,
    assignedSeatIndex: chosenIdx,
    seats: nextSeats,
    seatMeta: buildSeatMetadataMap(nextSeats, cleanHostId, mutedSeatIndices, existingMeta, now),
  };
}

/**
 * Pure atomic seat release:
 * - Clears ONLY the seat(s) occupied by `targetUserId`.
 * - Permanently protects `hostId` from being removed by any non-host actor.
 * - Never shifts, reorders, or affects any other seated participant.
 */
export function releaseSeatByUserId<T extends { id: string }>(params: {
  seats: (T | null | undefined)[];
  maxSeats: number;
  hostId?: string | null;
  targetUserId: string;
  actorUserId?: string | null;
  mutedSeatIndices?: number[];
  existingMeta?: Record<string, PartySeatMeta> | null;
  now?: number;
}): {
  ok: boolean;
  changed: boolean;
  clearedIndices: number[];
  seats: (T | null)[];
  mutedSeatIndices: number[];
  seatMeta: Record<string, PartySeatMeta>;
  error?: string;
} {
  const {
    seats: rawSeats,
    maxSeats: rawMax,
    hostId,
    targetUserId,
    actorUserId,
    mutedSeatIndices = [],
    existingMeta,
    now = Date.now(),
  } = params;

  const cleanHostId = typeof hostId === 'string' ? hostId.trim() : '';
  const safeMax = resolveSafeMaxSeats(rawMax, rawSeats);
  const nextSeats = deduplicatePartySeats(rawSeats, safeMax, false, cleanHostId) as (T | null)[];

  if (cleanHostId && targetUserId === cleanHostId && actorUserId && actorUserId !== cleanHostId) {
    return {
      ok: false,
      changed: false,
      clearedIndices: [],
      seats: nextSeats,
      mutedSeatIndices: [...mutedSeatIndices],
      seatMeta: buildSeatMetadataMap(nextSeats, cleanHostId, mutedSeatIndices, existingMeta, now),
      error: 'The Room Host cannot be removed from the Host seat.',
    };
  }

  const clearedIndices: number[] = [];
  for (let i = 0; i < nextSeats.length; i++) {
    if (nextSeats[i]?.id === targetUserId) {
      nextSeats[i] = null;
      clearedIndices.push(i);
    }
  }

  const clearedSet = new Set(clearedIndices);
  const nextMuted = mutedSeatIndices.filter((idx) => !clearedSet.has(idx) && idx < safeMax);

  return {
    ok: true,
    changed: clearedIndices.length > 0,
    clearedIndices,
    seats: nextSeats,
    mutedSeatIndices: nextMuted,
    seatMeta: buildSeatMetadataMap(nextSeats, cleanHostId, nextMuted, existingMeta, now),
  };
}

/**
 * Safely merges incoming seat snapshots without ever wiping, shifting, or displacing
 * existing seated participants on stale/partial Express WebSocket broadcasts.
 *
 * When `incomingIsAuthoritative` is true (Firestore room doc snapshot or direct transaction return),
 * it applies the exact authoritative seat array while still enforcing Seat #0 Host exclusivity
 * and deduplication.
 *
 * When `incomingIsAuthoritative` is false (Express WS snapshot), it NEVER removes or shifts an
 * already-seated user from `currentSeats` and only fills vacant slots or updates profile metadata
 * in-place.
 */
export function mergeAuthoritativeSeats<T extends { id: string }>(params: {
  currentSeats: (T | null | undefined)[];
  incomingSeats: (T | null | undefined)[];
  maxSeats: number;
  hostId?: string | null;
  hostProfile?: T | null;
  incomingIsAuthoritative: boolean;
  hostExplicitlyLeft?: boolean;
}): (T | null)[] {
  const {
    currentSeats,
    incomingSeats,
    maxSeats: rawMax,
    hostId,
    hostProfile,
    incomingIsAuthoritative,
    hostExplicitlyLeft = false,
  } = params;

  const cleanHostId = typeof hostId === 'string' ? hostId.trim() : '';
  const safeMax = resolveSafeMaxSeats(
    rawMax,
    incomingIsAuthoritative ? incomingSeats : [...(currentSeats || []), ...(incomingSeats || [])]
  );

  if (incomingIsAuthoritative) {
    const clean = deduplicatePartySeats(incomingSeats, safeMax, false, cleanHostId) as (T | null)[];
    // Protect Host in Seat #0 if Host was previously seated and has not explicitly left
    if (
      cleanHostId &&
      !hostExplicitlyLeft &&
      !clean[0] &&
      !clean.some((s) => s?.id === cleanHostId) &&
      currentSeats?.[0]?.id === cleanHostId
    ) {
      clean[0] = (hostProfile && hostProfile.id === cleanHostId ? hostProfile : currentSeats[0]) as T;
    }
    return clean;
  }

  // Non-authoritative (Express WS) merge: preserve all existing seated users in their exact seats
  const base = deduplicatePartySeats(currentSeats, safeMax, false, cleanHostId) as (T | null)[];
  const incoming = deduplicatePartySeats(incomingSeats, safeMax, false, cleanHostId) as (T | null)[];
  const existingUserPositions = new Map<string, number>();
  base.forEach((s, idx) => {
    if (s?.id) existingUserPositions.set(s.id, idx);
  });

  const merged = [...base];
  for (let i = 0; i < safeMax; i++) {
    const inc = incoming[i];
    if (!inc?.id) continue;
    if (i === 0 && cleanHostId && inc.id !== cleanHostId) continue;

    const existingPos = existingUserPositions.get(inc.id);
    if (existingPos !== undefined) {
      // User already sits in `existingPos`: update their profile in-place WITHOUT shifting seats
      merged[existingPos] = { ...merged[existingPos]!, ...inc };
      continue;
    }

    // Only place new participant if the target seat is vacant
    if (!merged[i]) {
      merged[i] = inc;
      existingUserPositions.set(inc.id, i);
    }
  }

  return merged;
}

/**
 * Safely resizes a party room's seat layout without ever evicting an occupied seat.
 */
export function resizePartySeatsSafely<T extends { id?: string }>(
  currentSeats: (T | null | undefined)[],
  requestedMaxSeats: number,
  hostId?: string | null
): { maxSeats: PartySeatCount; seats: (T | null)[] } {
  const safeMax = resolveSafeMaxSeats(requestedMaxSeats, currentSeats);
  const nextSeats = deduplicatePartySeats(currentSeats, safeMax, false, hostId) as (T | null)[];
  return { maxSeats: safeMax, seats: nextSeats };
}

/**
 * Sanitizes a room's seat array so its length matches the resolved `maxSeats`
 * and every user appears in at most one seat (preserving all occupied seats).
 */
export function sanitizePartySeatsForHostLevel<T>(
  rawSeats: (T | null | undefined)[] | undefined | null,
  maxSeats: number | undefined | null,
  _rawHostLevel?: number | null
): (T | null)[] {
  const safeMax = resolveSafeMaxSeats(maxSeats, rawSeats);
  const next: (T | null)[] = Array(safeMax).fill(null);
  const seenIds = new Set<string>();
  if (Array.isArray(rawSeats)) {
    for (let i = 0; i < Math.min(safeMax, rawSeats.length); i++) {
      const occupant = rawSeats[i];
      if (occupant) {
        const uid =
          typeof occupant === 'object' && occupant && 'id' in (occupant as any)
            ? String((occupant as any).id || '').trim()
            : '';
        if (uid) {
          if (seenIds.has(uid)) continue;
          seenIds.add(uid);
        }
        next[i] = occupant as T;
      }
    }
  }
  return next;
}

/**
 * Counts currently occupied valid (in-bounds, unique) seats.
 */
export function countActiveOccupiedSeats(
  rawSeats: (unknown | null | undefined)[] | undefined | null,
  maxSeats: number | undefined | null,
  _rawHostLevel?: number | null
): number {
  const safeMax = resolveSafeMaxSeats(maxSeats, rawSeats);
  if (!Array.isArray(rawSeats)) return 0;
  let count = 0;
  const seenIds = new Set<string>();
  for (let i = 0; i < Math.min(safeMax, rawSeats.length); i++) {
    const occupant = rawSeats[i];
    if (occupant) {
      const uid =
        typeof occupant === 'object' && occupant && 'id' in (occupant as any)
          ? String((occupant as any).id || '').trim()
          : '';
      if (uid) {
        if (seenIds.has(uid)) continue;
        seenIds.add(uid);
      }
      count++;
    }
  }
  return count;
}

/**
 * Returns the usable seat capacity of the room.
 */
export function getActiveSeatCapacity(maxSeats: number, _rawHostLevel?: number | null): number {
  return clampPartyMaxSeatsForHostLevel(maxSeats);
}

/**
 * Enforces valid seat capacity (4, 5, 6, 8, 10, 12, 16), deduplication,
 * and permanent Host Seat #0 protection on any PartyRoom object.
 */
export function enforcePartyRoomSeatPolicy<
  T extends {
    maxSeats?: number;
    host?: { id?: string; level?: number };
    seats?: (any | null)[];
  }
>(room: T): T {
  const rawSeats = Array.isArray(room?.seats) ? room.seats : undefined;
  const safeMaxSeats = resolveSafeMaxSeats(room?.maxSeats, rawSeats, 8);
  const safeSeats = rawSeats
    ? deduplicatePartySeats(rawSeats, safeMaxSeats, false, room?.host?.id)
    : undefined;
  return {
    ...room,
    maxSeats: safeMaxSeats,
    ...(safeSeats !== undefined ? { seats: safeSeats } : {}),
  };
}
