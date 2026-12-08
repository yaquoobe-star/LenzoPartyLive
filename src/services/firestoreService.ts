import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
  increment,
  Timestamp,
  arrayUnion,
  arrayRemove,
  deleteField,
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../firebase';
import { sendPushNotification } from './pushNotificationService';
import { apiFetch } from '../utils/apiConfig';
import { 
  UserProfile, 
  VideoItem, 
  LiveStream, 
  PartyRoom, 
  Conversation, 
  ChatMessage, 
  NotificationItem, 
  Transaction 
} from '../types';
import {
  clampPartyMaxSeatsForHostLevel,
  getActiveSeatCapacity,
  isSeatLockedByHostLevel,
  resolveSafeMaxSeats,
  sanitizeUserLevel,
} from '../utils/partySeatRules';
import {
  CURRENT_ROOM_SCHEMA_VERSION,
  migratePartyRoomSchema,
} from '../shared/roomSchemaMigration';

/**
 * 1. REAL POSTS / VIDEOS FIRESTORE SERVICE
 */
export async function fetchFirestoreVideos(): Promise<VideoItem[]> {
  const collPath = 'posts';
  try {
    const q = query(collection(db, collPath), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        creator: data.creator || data.user || {
          id: data.userId || 'unknown',
          name: 'Creator',
          avatar: '',
          level: 0,
          fansCount: '0',
          followingCount: 0,
          likesCount: '0',
          coins: 0,
          diamonds: 0,
          vipLevel: 0,
          isVIP: false,
          bio: '',
          displayId: '',
        },
        videoUrl: data.videoUrl,
        thumbnailUrl: data.thumbnailUrl || data.videoUrl,
        description: data.description || '',
        musicTitle: data.musicTitle || 'Original Sound - Lenzo Party Live',
        hashtags: data.hashtags || ['#viral', '#lenzo'],
        likesCount: data.likesCount || 0,
        commentsCount: data.commentsCount || 0,
        sharesCount: data.sharesCount || 0,
        repostsCount: data.repostsCount || 0,
        isLiked: false,
        isSaved: false,
        isPrivate: data.isPrivate || false,
        createdAt: data.createdAt ? (data.createdAt as Timestamp).toDate().toISOString() : new Date().toISOString(),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, collPath);
    return [];
  }
}

export function subscribeFirestoreVideos(onUpdate: (videos: VideoItem[]) => void) {
  const collPath = 'posts';
  const q = query(collection(db, collPath), orderBy('createdAt', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const vids = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          creator: data.creator || data.user || {
            id: data.userId || 'unknown',
            name: 'Creator',
            avatar: '',
            level: 0,
            fansCount: '0',
            followingCount: 0,
            likesCount: '0',
            coins: 0,
            diamonds: 0,
            vipLevel: 0,
            isVIP: false,
            bio: '',
            displayId: '',
          },
          videoUrl: data.videoUrl,
          thumbnailUrl: data.thumbnailUrl || data.videoUrl,
          description: data.description || '',
          musicTitle: data.musicTitle || 'Original Sound - Lenzo Party Live',
          hashtags: data.hashtags || ['#viral', '#lenzo'],
          likesCount: data.likesCount || 0,
          commentsCount: data.commentsCount || 0,
          sharesCount: data.sharesCount || 0,
          repostsCount: data.repostsCount || 0,
          isLiked: false,
          isSaved: false,
          isPrivate: data.isPrivate || false,
          createdAt: data.createdAt ? (data.createdAt as Timestamp).toDate().toISOString() : new Date().toISOString(),
        };
      });
      onUpdate(vids);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, collPath);
    }
  );
}

export async function createFirestoreVideo(video: {
  videoUrl: string;
  thumbnailUrl?: string;
  description: string;
  musicTitle?: string;
  isPrivate?: boolean;
}): Promise<string> {
  const collPath = 'posts';
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('Authentication required to upload a video.');

  try {
    const docRef = await addDoc(collection(db, collPath), {
      videoUrl: video.videoUrl,
      thumbnailUrl: video.thumbnailUrl || video.videoUrl,
      description: video.description,
      musicTitle: video.musicTitle || 'Original Sound - Lenzo Party Live',
      isPrivate: video.isPrivate || false,
      userId: currentUser.uid,
      user: {
        id: currentUser.uid,
        name: currentUser.displayName || 'Lenzo Creator',
        username: `@${(currentUser.email?.split('@')[0] || 'user').toLowerCase()}`,
        avatar: currentUser.photoURL || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
        level: 0,
      },
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, collPath);
    throw err;
  }
}

export async function toggleLikeVideo(videoId: string, isLiked: boolean): Promise<void> {
  const docRef = doc(db, 'posts', videoId);
  try {
    await updateDoc(docRef, {
      likesCount: increment(isLiked ? 1 : -1),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `posts/${videoId}`);
  }
}

/**
 * Deep-sanitize payloads before writing to Cloud Firestore.
 * - Removes all `undefined` object keys (Firestore rejects `undefined` with INVALID_ARGUMENT).
 * - Converts `undefined` array elements to `null`.
 * - Preserves Firestore FieldValue / Timestamp sentinel objects intact.
 */
const VALID_DOC_ID_REGEX = /^[a-zA-Z0-9_\-]+$/;

function isFirestoreSentinelOrTimestamp(val: any): boolean {
  if (!val || typeof val !== 'object') return false;
  if (val instanceof Timestamp) return true;
  if (typeof val._methodName === 'string') return true;
  if (typeof val.toDate === 'function' && typeof val.seconds === 'number') return true;
  return false;
}

export function stripUndefinedDeep<T>(value: T): T {
  if (value === undefined) return null as unknown as T;
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'number' && !Number.isFinite(value)) {
      return 0 as unknown as T;
    }
    return value;
  }
  if (isFirestoreSentinelOrTimestamp(value)) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => (item === undefined ? null : stripUndefinedDeep(item))) as unknown as T;
  }
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(value as Record<string, any>)) {
    if (v === undefined) continue;
    out[k] = stripUndefinedDeep(v);
  }
  return out as T;
}

function safeImageUrlForCard(url?: string | null, maxBytes = 160000): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  // Guard against oversized inline base64 images exceeding Firestore's 1 MiB document limit
  if (trimmed.startsWith('data:') && trimmed.length > maxBytes) {
    return '';
  }
  return trimmed;
}

export function sanitizeFirestoreUserCard(
  user: Partial<UserProfile> | null | undefined,
  forcedUid?: string
): UserProfile {
  const uid = forcedUid || user?.id || auth.currentUser?.uid || 'unknown';
  const card: Record<string, any> = {
    id: String(uid),
    name: String(user?.name || auth.currentUser?.displayName || 'Lenzo User').slice(0, 80),
    username: String(user?.username || `@${String(uid).slice(0, 8)}`).slice(0, 60),
    displayId: String(user?.displayId || String(uid).slice(0, 8)),
    avatar: safeImageUrlForCard(user?.avatar || auth.currentUser?.photoURL || ''),
    level: typeof user?.level === 'number' && Number.isFinite(user.level) ? user.level : 0,
    fansCount: String(user?.fansCount ?? '0'),
    followingCount: typeof user?.followingCount === 'number' ? user.followingCount : 0,
    likesCount: String(user?.likesCount ?? '0'),
    coins: typeof user?.coins === 'number' ? user.coins : 0,
    diamonds: typeof user?.diamonds === 'number' ? user.diamonds : 0,
    vipLevel: typeof user?.vipLevel === 'number' ? user.vipLevel : 0,
    isVIP: Boolean(user?.isVIP),
    superVipLevel: typeof user?.superVipLevel === 'number' ? user.superVipLevel : 0,
    isSuperVIP: Boolean(user?.isSuperVIP),
    bio: String(user?.bio || '').slice(0, 200),
    isOnline: true,
  };
  const safeCover = safeImageUrlForCard(user?.coverImage, 120000);
  if (safeCover) card.coverImage = safeCover;
  if (typeof user?.isVerified === 'boolean') card.isVerified = user.isVerified;
  if (user?.verificationTier) card.verificationTier = user.verificationTier;
  if (user?.country) card.country = user.country;
  if (user?.activeFrameType) card.activeFrameType = user.activeFrameType;
  if (typeof user?.equippedVipFrame === 'number') card.equippedVipFrame = user.equippedVipFrame;
  if (typeof user?.equippedSuperVipFrame === 'number') card.equippedSuperVipFrame = user.equippedSuperVipFrame;
  if (Array.isArray(user?.equippedBadges) && user.equippedBadges.length > 0) {
    card.equippedBadges = user.equippedBadges.slice(0, 6);
  }
  return card as UserProfile;
}

function toMillis(val: any, fallback = Date.now()): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val && typeof val.toMillis === 'function') return val.toMillis();
  if (val && typeof val.seconds === 'number') return val.seconds * 1000;
  return fallback;
}

const FIRESTORE_STALE_SESSION_TTL_MS = 15 * 60 * 1000;
const FIRESTORE_EMPTY_ROOM_GRACE_MS = 5 * 1000;

function isFirestoreRoomStillVisible(data: any, now = Date.now()): boolean {
  if (!data) return false;
  if (data.status === 'closed' || data.status === 'ended') return false;
  if (data.status === 'empty') {
    if (typeof data.closesAt === 'number' && data.closesAt <= now) {
      return false;
    }
    const emptyBase = toMillis(data.emptySince ?? data.updatedAt ?? data.startTime, 0);
    if (emptyBase > 0 && now - emptyBase >= FIRESTORE_EMPTY_ROOM_GRACE_MS) {
      return false;
    }
  }
  // Auto-hide abandoned/app-closed rooms whose host heartbeat stopped for >= 5 minutes
  const lastActivity = toMillis(data.hostLastSeen ?? data.updatedAt ?? data.startTime ?? data.createdAt, 0);
  if (lastActivity > 0 && now - lastActivity >= FIRESTORE_STALE_SESSION_TTL_MS) {
    return false;
  }
  return true;
}

function isFirestoreStreamStillVisible(data: any, now = Date.now()): boolean {
  if (!data) return false;
  // Only show live cards for genuinely active live broadcasts where the host is actively live
  if (data.isLive !== true) return false;
  if (data.status === 'closed' || data.status === 'ended' || data.status === 'empty') return false;
  if (data.hostPresent === false) return false;
  if (typeof data.closesAt === 'number' && data.closesAt <= now) return false;
  // Auto-hide abandoned/app-closed live streams whose host heartbeat stopped for >= 5 minutes
  const lastActivity = toMillis(data.hostLastSeen ?? data.updatedAt ?? data.startTime ?? data.createdAt, 0);
  if (lastActivity > 0 && now - lastActivity >= FIRESTORE_STALE_SESSION_TTL_MS) {
    return false;
  }
  return true;
}

function normalizeFirestorePartyRoom(id: string, data: any): PartyRoom {
  const hostCard = sanitizeFirestoreUserCard(data?.host);
  const hostLevel = sanitizeUserLevel(hostCard.level);
  const rawSeats = Array.isArray(data?.seats) ? data.seats : [];
  // Strictly preserve the persisted room seat count (4, 6, 8, 16) without auto-changing or shrinking below occupied seats
  const requestedMaxSeats = typeof data?.maxSeats === 'number' && data.maxSeats > 0 ? data.maxSeats : rawSeats.length || 8;
  const maxSeats = resolveSafeMaxSeats(requestedMaxSeats, rawSeats, 8);
  const seats: (UserProfile | null)[] = Array(maxSeats).fill(null);
  for (let i = 0; i < Math.min(maxSeats, rawSeats.length); i++) {
    // Preserve every genuinely occupied seat — never knock a seated user off due to transient level hydration
    seats[i] = rawSeats[i] ? sanitizeFirestoreUserCard(rawSeats[i]) : null;
  }
  const seatedCount = seats.filter(Boolean).length;
  const numericParticipants =
    typeof data?.numericParticipants === 'number'
      ? Math.max(0, Math.floor(data.numericParticipants))
      : typeof data?.viewersCount === 'number'
        ? Math.max(0, Math.floor(data.viewersCount))
        : seatedCount;

  const hostPresent =
    typeof data?.hostPresent === 'boolean'
      ? data.hostPresent
      : typeof data?.isOwnerPresent === 'boolean'
        ? data.isOwnerPresent
        : seats.some((s) => s?.id === hostCard.id);

  const normalizedStatus: 'active' | 'empty' | 'closed' =
    data?.status === 'closed' || data?.status === 'ended'
      ? 'closed'
      : data?.status === 'empty'
        ? 'empty'
        : 'active';

  const baseNormalized: PartyRoom = {
    id,
    displayId: String(data?.displayId || id.replace(/[^0-9]/g, '').slice(-5) || '10001'),
    title: String(data?.title || 'Party Voice Room'),
    category: (data?.category || 'Party') as PartyRoom['category'],
    host: hostCard,
    coverImage: String(data?.coverImage || data?.host?.avatar || ''),
    iconType: data?.iconType || 'heart',
    participantCount: String(numericParticipants),
    numericParticipants,
    isAudioRoom: true,
    maxSeats,
    roomType: data?.roomType === 'private' ? 'private' : 'public',
    ...(data?.password ? { password: String(data.password) } : {}),
    announcement: String(data?.announcement || 'Welcome to my party voice room!'),
    seats,
    seatMeta: data?.seatMeta && typeof data.seatMeta === 'object' ? data.seatMeta : undefined,
    mutedSeatIndices: Array.isArray(data?.mutedSeatIndices) ? data.mutedSeatIndices : [],
    seatRequests: Array.isArray(data?.seatRequests) ? data.seatRequests : [],
    isLocked: Boolean(data?.isLocked),
    allowJoin: data?.allowJoin !== false,
    isOwnerPresent: hostPresent,
    hostPresent,
    hostLastSeen: toMillis(data?.hostLastSeen ?? data?.updatedAt ?? data?.startTime ?? data?.createdAt),
    updatedAt: toMillis(data?.updatedAt ?? data?.hostLastSeen ?? data?.startTime ?? data?.createdAt),
    status: normalizedStatus,
    emptySince: typeof data?.emptySince === 'number' ? data.emptySince : null,
    closesAt: typeof data?.closesAt === 'number' ? data.closesAt : null,
    startTime: toMillis(data?.startTime ?? data?.createdAt),
    likesCount: typeof data?.likesCount === 'number' ? data.likesCount : 0,
    backgroundType:
      data?.backgroundType === 'host_dp' || data?.backgroundType === 'custom'
        ? data.backgroundType
        : 'preset',
    backgroundId: typeof data?.backgroundId === 'string' && data.backgroundId.trim() ? data.backgroundId : 'royal_castle',
    backgroundImage: typeof data?.backgroundImage === 'string' ? data.backgroundImage : '',
    seatTheme: data?.seatTheme === 'gold' || data?.seatTheme === 'green' ? data.seatTheme : 'default',
    seatDesign:
      data?.seatDesign === 'crystal' || data?.seatDesign === 'cyber'
        ? data.seatDesign
        : 'throne',
    roomSchemaVersion:
      typeof data?.roomSchemaVersion === 'number' ? data.roomSchemaVersion : 1,
  };
  return migratePartyRoomSchema(baseNormalized).room;
}

function normalizeFirestoreLiveStream(id: string, data: any): LiveStream {
  const numericViewers =
    typeof data?.numericViewers === 'number'
      ? Math.max(0, Math.floor(data.numericViewers))
      : typeof data?.viewersCount === 'number'
        ? Math.max(0, Math.floor(data.viewersCount))
        : 0;
  const normalizedStatus: 'active' | 'empty' | 'closed' =
    data?.status === 'closed' || data?.status === 'ended' || data?.isLive === false
      ? 'closed'
      : data?.status === 'empty'
        ? 'empty'
        : 'active';
  const hostPresent =
    typeof data?.hostPresent === 'boolean'
      ? data.hostPresent
      : normalizedStatus !== 'empty' && normalizedStatus !== 'closed';
  return {
    id,
    title: String(data?.title || 'Live Broadcast'),
    category: String(data?.category || 'Live'),
    host: sanitizeFirestoreUserCard(data?.host),
    coverImage: String(data?.coverImage || data?.host?.avatar || ''),
    viewerCount: String(numericViewers),
    numericViewers,
    isLive: data?.isLive !== false && normalizedStatus !== 'closed',
    status: normalizedStatus,
    hostPresent,
    hostLastSeen: toMillis(data?.hostLastSeen ?? data?.updatedAt ?? data?.startTime ?? data?.createdAt),
    updatedAt: toMillis(data?.updatedAt ?? data?.hostLastSeen ?? data?.startTime ?? data?.createdAt),
    emptySince: typeof data?.emptySince === 'number' ? data.emptySince : null,
    closesAt: typeof data?.closesAt === 'number' ? data.closesAt : null,
    streamType: data?.streamType === 'pk' ? 'pk' : data?.streamType === 'live' ? 'live' : 'solo',
    tags: Array.isArray(data?.tags) ? data.tags : [String(data?.category || 'Live')],
    guests: Array.isArray(data?.guests) ? data.guests : [],
    likesCount: typeof data?.likesCount === 'number' ? data.likesCount : 0,
    commentsCount: typeof data?.commentsCount === 'number' ? data.commentsCount : 0,
    startTime: toMillis(data?.startTime ?? data?.createdAt),
    allowGuests: data?.allowGuests !== false,
    isPrivate: Boolean(data?.isPrivate),
  };
}

/**
 * 2. REAL PARTY ROOMS FIRESTORE SERVICE
 */
function dedupePartyRoomsByHost(rooms: PartyRoom[]): PartyRoom[] {
  const sorted = [...rooms].sort(
    (a, b) =>
      (b.hostLastSeen || b.updatedAt || b.startTime || 0) -
        (a.hostLastSeen || a.updatedAt || a.startTime || 0) ||
      (b.startTime || 0) - (a.startTime || 0)
  );
  const byHost = new Map<string, PartyRoom>();
  for (const room of sorted) {
    const hostKey = room.host?.id || room.id;
    if (!byHost.has(hostKey)) {
      byHost.set(hostKey, room);
    }
  }
  return Array.from(byHost.values()).sort((a, b) => (b.startTime || 0) - (a.startTime || 0));
}

export async function fetchFirestorePartyRooms(): Promise<PartyRoom[]> {
  const collPath = 'party_rooms';
  try {
    const q = query(collection(db, collPath), limit(100));
    const snap = await getDocs(q);
    const now = Date.now();
    const visible = snap.docs
      .filter((d) => isFirestoreRoomStillVisible(d.data(), now))
      .map((d) => normalizeFirestorePartyRoom(d.id, d.data()));
    return dedupePartyRoomsByHost(visible);
  } catch (err) {
    console.warn('[Firestore] fetchFirestorePartyRooms notice:', err);
    return [];
  }
}

export function subscribeFirestorePartyRooms(onUpdate: (rooms: PartyRoom[]) => void) {
  const collPath = 'party_rooms';
  const q = query(collection(db, collPath), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now();
      const visible = snap.docs
        .filter((d) => isFirestoreRoomStillVisible(d.data(), now))
        .map((d) => normalizeFirestorePartyRoom(d.id, d.data()));
      onUpdate(dedupePartyRoomsByHost(visible));
    },
    (err) => {
      console.warn('[Firestore] subscribeFirestorePartyRooms notice:', err);
    }
  );
}

export async function createFirestorePartyRoom(room: PartyRoom | Omit<PartyRoom, 'id'>): Promise<string> {
  const collPath = 'party_rooms';
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Authentication required to create a party room.');
  }

  try {
    const rawId = 'id' in room && room.id ? String(room.id) : `party_${uid}`;
    const safeId = VALID_DOC_ID_REGEX.test(rawId) ? rawId : `party_${uid}`;
    const safeHost = sanitizeFirestoreUserCard(room.host, uid);
    const maxSeats = clampPartyMaxSeatsForHostLevel(room.maxSeats, safeHost.level);
    const rawSeats = Array.isArray(room.seats) ? room.seats : Array(maxSeats).fill(null);
    const safeSeats: (UserProfile | null)[] = Array(maxSeats).fill(null);
    for (let i = 0; i < Math.min(maxSeats, rawSeats.length); i++) {
      const occupant = rawSeats[i];
      if (occupant && !isSeatLockedByHostLevel(i, safeHost.level)) {
        const isHostOccupant = i === 0 || occupant.id === room.host?.id || occupant.id === uid;
        safeSeats[i] = sanitizeFirestoreUserCard(occupant, isHostOccupant ? uid : occupant.id);
      }
    }

    // Delete any older/duplicate party_rooms docs owned by this host so strictly ONE Party Room card exists per host
    try {
      const existingSnap = await getDocs(query(collection(db, collPath), limit(100)));
      const staleDeletes: Promise<void>[] = [];
      existingSnap.docs.forEach((docSnap) => {
        const data = docSnap.data();
        if (docSnap.id !== safeId && data?.host?.id === uid) {
          staleDeletes.push(deleteDoc(doc(db, collPath, docSnap.id)).catch(() => {}));
        }
      });
      if (staleDeletes.length > 0) {
        await Promise.all(staleDeletes);
      }
    } catch {
      // Non-fatal cleanup
    }

    const now = Date.now();
    const payload: Record<string, any> = stripUndefinedDeep({
      id: safeId,
      displayId: room.displayId || String(Math.floor(10000 + Math.random() * 90000)),
      title: String(room.title || 'Party Voice Room').trim().slice(0, 100),
      category: String(room.category || 'Party'),
      host: safeHost,
      coverImage: safeImageUrlForCard(room.coverImage, 160000) || safeHost.avatar || '',
      iconType: room.iconType || 'heart',
      participantCount: String(
        room.participantCount || `1/${getActiveSeatCapacity(maxSeats, safeHost.level)}`
      ),
      numericParticipants: typeof room.numericParticipants === 'number' ? room.numericParticipants : 1,
      viewersCount: typeof room.numericParticipants === 'number' ? room.numericParticipants : 1,
      isAudioRoom: true,
      maxSeats,
      roomType: room.roomType === 'private' ? 'private' : 'public',
      announcement: String(room.announcement || 'Welcome to my party voice room!').slice(0, 200),
      seats: safeSeats,
      mutedSeatIndices: Array.isArray(room.mutedSeatIndices) ? room.mutedSeatIndices : [],
      seatRequests: [],
      isLocked: Boolean(room.isLocked),
      allowJoin: room.allowJoin !== false,
      startTime: typeof room.startTime === 'number' ? room.startTime : now,
      updatedAt: now,
      hostLastSeen: now,
      likesCount: typeof room.likesCount === 'number' ? room.likesCount : 0,
      backgroundType:
        room.backgroundType === 'host_dp' || room.backgroundType === 'custom'
          ? room.backgroundType
          : 'preset',
      backgroundId:
        typeof room.backgroundId === 'string' && room.backgroundId.trim()
          ? room.backgroundId.trim().slice(0, 48)
          : 'royal_castle',
      backgroundImage:
        room.backgroundType === 'host_dp'
          ? safeImageUrlForCard(room.backgroundImage || safeHost.avatar, 160000) || ''
          : room.backgroundType === 'custom'
          ? safeImageUrlForCard(room.backgroundImage, 160000) || ''
          : '',
      seatTheme: room.seatTheme === 'gold' || room.seatTheme === 'green' ? room.seatTheme : 'default',
      seatDesign:
        room.seatDesign === 'crystal' || room.seatDesign === 'cyber'
          ? room.seatDesign
          : 'throne',
      status: 'active',
      hostPresent: true,
      isOwnerPresent: true,
      emptySince: null,
      closesAt: null,
      roomSchemaVersion: CURRENT_ROOM_SCHEMA_VERSION,
    });

    if (room.roomType === 'private' && room.password && room.password.trim()) {
      payload.password = room.password.trim();
    }

    await setDoc(doc(db, collPath, safeId), {
      ...payload,
      createdAt: serverTimestamp(),
    });
    return safeId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, collPath);
    throw err;
  }
}

export async function updateFirestorePartyRoom(roomId: string, updates: Partial<PartyRoom>): Promise<void> {
  if (!auth.currentUser || !VALID_DOC_ID_REGEX.test(roomId)) return;
  const docRef = doc(db, 'party_rooms', roomId);
  try {
    const cleanUpdates: Record<string, any> = stripUndefinedDeep({ ...updates });
    const updateHostLevel =
      updates.host && typeof updates.host.level === 'number'
        ? sanitizeUserLevel(updates.host.level)
        : undefined;
    if (typeof updates.maxSeats === 'number' && updateHostLevel !== undefined) {
      cleanUpdates.maxSeats = clampPartyMaxSeatsForHostLevel(updates.maxSeats, updateHostLevel);
    }
    if (Array.isArray(updates.seats)) {
      const clampedSeats = updates.seats.map((s, idx) =>
        s && (updateHostLevel === undefined || !isSeatLockedByHostLevel(idx, updateHostLevel))
          ? sanitizeFirestoreUserCard(s)
          : null
      );
      cleanUpdates.seats =
        typeof cleanUpdates.maxSeats === 'number'
          ? clampedSeats.slice(0, cleanUpdates.maxSeats)
          : clampedSeats;
    }
    if (updates.host) {
      cleanUpdates.host = sanitizeFirestoreUserCard(updates.host);
    }
    delete cleanUpdates.id;
    if (Object.keys(cleanUpdates).length === 0) return;
    await updateDoc(docRef, cleanUpdates);
  } catch (err) {
    console.warn(`[Firestore] updateFirestorePartyRoom (${roomId}) notice:`, err);
  }
}

export async function deleteFirestorePartyRoom(roomId: string): Promise<void> {
  if (!auth.currentUser || !VALID_DOC_ID_REGEX.test(roomId)) return;
  const docRef = doc(db, 'party_rooms', roomId);
  try {
    await deleteDoc(docRef);
  } catch (err) {
    console.warn(`[Firestore] deleteFirestorePartyRoom (${roomId}) notice:`, err);
  }
}

/**
 * 3. REAL LIVE STREAMS FIRESTORE SERVICE
 */
function dedupeStreamsByHost(streams: LiveStream[]): LiveStream[] {
  const sorted = [...streams].sort(
    (a, b) => (b.startTime || 0) - (a.startTime || 0) || (b.numericViewers || 0) - (a.numericViewers || 0)
  );
  const byHost = new Map<string, LiveStream>();
  for (const stream of sorted) {
    const hostKey = stream.host?.id || stream.id;
    if (!byHost.has(hostKey)) {
      byHost.set(hostKey, stream);
    }
  }
  return Array.from(byHost.values()).sort(
    (a, b) => (b.numericViewers || 0) - (a.numericViewers || 0) || (b.startTime || 0) - (a.startTime || 0)
  );
}

export async function fetchFirestoreLiveStreams(): Promise<LiveStream[]> {
  const collPath = 'live_streams';
  try {
    const q = query(collection(db, collPath), limit(100));
    const snap = await getDocs(q);
    const now = Date.now();
    const list = snap.docs
      .filter((d) => isFirestoreStreamStillVisible(d.data(), now))
      .map((d) => normalizeFirestoreLiveStream(d.id, d.data()));
    return dedupeStreamsByHost(list);
  } catch (err) {
    console.warn('[Firestore] fetchFirestoreLiveStreams notice:', err);
    return [];
  }
}

export function subscribeFirestoreLiveStreams(onUpdate: (streams: LiveStream[]) => void) {
  const collPath = 'live_streams';
  const q = query(collection(db, collPath), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now();
      const list = snap.docs
        .filter((d) => isFirestoreStreamStillVisible(d.data(), now))
        .map((d) => normalizeFirestoreLiveStream(d.id, d.data()));
      onUpdate(dedupeStreamsByHost(list));
    },
    (err) => {
      console.warn('[Firestore] subscribeFirestoreLiveStreams notice:', err);
    }
  );
}

export async function createFirestoreLiveStream(stream: LiveStream | Omit<LiveStream, 'id'>): Promise<string> {
  const collPath = 'live_streams';
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Authentication required to start a live stream.');
  }

  try {
    const rawId = 'id' in stream && stream.id ? String(stream.id) : `live_${Date.now()}`;
    const safeId = VALID_DOC_ID_REGEX.test(rawId) ? rawId : `live_${Date.now()}`;
    const safeHost = sanitizeFirestoreUserCard(stream.host, uid);

    // Clean up any stale/previous live_streams docs owned by this host so strictly ONE Solo Live card exists per host
    try {
      const existingSnap = await getDocs(query(collection(db, collPath), limit(100)));
      const staleDeletes: Promise<void>[] = [];
      existingSnap.docs.forEach((docSnap) => {
        const data = docSnap.data();
        if (docSnap.id !== safeId && data?.host?.id === uid) {
          staleDeletes.push(deleteDoc(doc(db, collPath, docSnap.id)).catch(() => {}));
        }
      });
      if (staleDeletes.length > 0) {
        await Promise.all(staleDeletes);
      }
    } catch {
      // Non-fatal cleanup
    }

    const now = Date.now();
    const payload: Record<string, any> = stripUndefinedDeep({
      id: safeId,
      title: String(stream.title || 'Live Broadcast').trim().slice(0, 120),
      category: String(stream.category || 'Live'),
      host: safeHost,
      coverImage: safeImageUrlForCard(stream.coverImage, 160000) || safeHost.coverImage || safeHost.avatar || '',
      viewerCount: String(stream.viewerCount ?? '0'),
      numericViewers: typeof stream.numericViewers === 'number' ? stream.numericViewers : 0,
      viewersCount: typeof stream.numericViewers === 'number' ? stream.numericViewers : 0,
      isLive: true,
      status: 'active',
      hostPresent: true,
      emptySince: null,
      closesAt: null,
      streamType: 'solo',
      tags: Array.isArray(stream.tags) ? stream.tags.slice(0, 8) : [String(stream.category || 'Live'), 'Live'],
      guests: [],
      likesCount: typeof stream.likesCount === 'number' ? stream.likesCount : 0,
      commentsCount: typeof stream.commentsCount === 'number' ? stream.commentsCount : 0,
      startTime: typeof stream.startTime === 'number' ? stream.startTime : now,
      updatedAt: now,
      hostLastSeen: now,
      allowGuests: stream.allowGuests !== false,
      isPrivate: Boolean(stream.isPrivate),
    });

    await setDoc(doc(db, collPath, safeId), {
      ...payload,
      createdAt: serverTimestamp(),
    });
    return safeId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, collPath);
    throw err;
  }
}

export async function updateFirestoreLiveStream(streamId: string, updates: Partial<LiveStream>): Promise<void> {
  if (!auth.currentUser || !VALID_DOC_ID_REGEX.test(streamId)) return;
  const docRef = doc(db, 'live_streams', streamId);
  try {
    const cleanUpdates: Record<string, any> = stripUndefinedDeep({ ...updates });
    if (updates.host) {
      cleanUpdates.host = sanitizeFirestoreUserCard(updates.host);
    }
    delete cleanUpdates.id;
    if (Object.keys(cleanUpdates).length === 0) return;
    await updateDoc(docRef, cleanUpdates);
  } catch (err) {
    console.warn(`[Firestore] updateFirestoreLiveStream (${streamId}) notice:`, err);
  }
}

export async function endFirestoreLiveStream(streamId: string): Promise<void> {
  if (!auth.currentUser || !VALID_DOC_ID_REGEX.test(streamId)) return;
  const docRef = doc(db, 'live_streams', streamId);
  try {
    await deleteDoc(docRef);
  } catch (err) {
    console.warn(`[Firestore] endFirestoreLiveStream (${streamId}) notice:`, err);
  }
}

/**
 * Clean up any abandoned, expired, or duplicate Party Rooms / Solo Live docs belonging to this user
 * (e.g., if they force-closed the app or stayed away >5 minutes in an earlier session).
 */
export async function cleanupStaleOwnFirestoreSessions(
  activeRoomId?: string | null,
  activeStreamId?: string | null
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const now = Date.now();
  try {
    const [roomsSnap, streamsSnap] = await Promise.all([
      getDocs(query(collection(db, 'party_rooms'), limit(100))),
      getDocs(query(collection(db, 'live_streams'), limit(100))),
    ]);

    const deletes: Promise<void>[] = [];

    const FRESH_SESSION_GUARD_MS = 60_000;

    const ownRooms = roomsSnap.docs.filter((d) => d.data()?.host?.id === uid);
    ownRooms.forEach((docSnap) => {
      if (activeRoomId && docSnap.id === activeRoomId) return;
      const data = docSnap.data();
      const recentTs = toMillis(data.updatedAt ?? data.hostLastSeen ?? data.startTime ?? data.createdAt, 0);
      if (recentTs > 0 && now - recentTs < FRESH_SESSION_GUARD_MS) return;
      // Delete only genuinely stale/abandoned rooms left from a prior closed session
      if (!isFirestoreRoomStillVisible(data, now) || (!activeRoomId && recentTs > 0 && now - recentTs >= FRESH_SESSION_GUARD_MS)) {
        deletes.push(deleteDoc(doc(db, 'party_rooms', docSnap.id)).catch(() => {}));
      }
    });

    const ownStreams = streamsSnap.docs.filter((d) => d.data()?.host?.id === uid);
    ownStreams.forEach((docSnap) => {
      if (activeStreamId && docSnap.id === activeStreamId) return;
      const data = docSnap.data();
      const recentTs = toMillis(data.updatedAt ?? data.hostLastSeen ?? data.startTime ?? data.createdAt, 0);
      if (recentTs > 0 && now - recentTs < FRESH_SESSION_GUARD_MS) return;
      if (!isFirestoreStreamStillVisible(data, now) || (!activeStreamId && recentTs > 0 && now - recentTs >= FRESH_SESSION_GUARD_MS)) {
        deletes.push(deleteDoc(doc(db, 'live_streams', docSnap.id)).catch(() => {}));
      }
    });

    if (deletes.length > 0) {
      await Promise.all(deletes);
    }
  } catch {
    // Non-fatal startup cleanup
  }
}

export async function syncFirestoreFollow(
  followerId: string,
  followingId: string,
  follow: boolean
): Promise<void> {
  if (!auth.currentUser || !followerId || !followingId || followerId === followingId) return;
  const followId = `${followerId}_${followingId}`;
  const ref = doc(db, 'follows', followId);
  try {
    if (follow) {
      await setDoc(ref, {
        followerId,
        followingId,
        createdAt: new Date().toISOString(),
      });
    } else {
      await deleteDoc(ref);
    }
  } catch (err) {
    handleFirestoreError(err, follow ? OperationType.CREATE : OperationType.DELETE, `follows/${followId}`);
  }
}

/**
 * 4. REAL TRANSACTIONS & COIN BALANCE FIRESTORE SERVICE
 */
export async function recordUserTransaction(transaction: {
  type: 'recharge' | 'gift_sent' | 'gift_received' | 'reward';
  amount: number;
  coinsChange: number;
  description: string;
}): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) return;

  const collPath = `users/${currentUser.uid}/transactions`;
  try {
    await addDoc(collection(db, collPath), {
      ...transaction,
      userId: currentUser.uid,
      timestamp: serverTimestamp(),
    });

    // Update user balance in their Firestore profile
    const userRef = doc(db, 'users', currentUser.uid);
    await updateDoc(userRef, {
      coins: increment(transaction.coinsChange),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, collPath);
  }
}

/**
 * 5. REAL NOTIFICATIONS FIRESTORE SERVICE
 */
export async function sendFirestoreNotification(targetUserId: string, notification: {
  title: string;
  message: string;
  type: 'system' | 'like' | 'follow' | 'gift';
  actionUrl?: string;
}): Promise<void> {
  const mappedType =
    notification.type === 'gift'
      ? 'gifts'
      : notification.type === 'follow' || notification.type === 'like'
        ? 'followers'
        : 'system';
  await sendPushNotification({
    targetUserId,
    type: mappedType,
    title: notification.title,
    message: notification.message,
    actionUrl: notification.actionUrl,
  });
}

export function subscribeUserNotifications(
  userId: string,
  onUpdate: (notifications: NotificationItem[]) => void
) {
  const collPath = `users/${userId}/notifications`;
  const q = query(collection(db, collPath), orderBy('createdAt', 'desc'), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        id: d.id,
        ...d.data(),
        time: 'Just now',
      } as unknown as NotificationItem));
      onUpdate(items);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, collPath);
    }
  );
}

/**
 * 6. REAL MESSAGING & WHATSAPP-STYLE FIRESTORE SERVICE
 */
export function buildDirectChatId(uidA: string, uidB: string): string {
  const a = String(uidA || '').trim();
  const b = String(uidB || '').trim();
  if (!a || !b) return `conv_${b || a}`;
  const sorted = [a, b].sort();
  return `dm_${sorted[0]}_${sorted[1]}`;
}

export async function syncPublicProfile(user: {
  id?: string;
  uid?: string;
  displayId?: string;
  name?: string;
  fullName?: string;
  username?: string;
  avatar?: string;
  profileImage?: string;
  level?: number;
  vipLevel?: number;
  isOnline?: boolean;
}): Promise<void> {
  const uid = String(user.uid || user.id || '').trim();
  if (!uid || uid === 'user_current_01' || uid.length > 128) return;
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;

  const displayId = String(user.displayId || `LP${uid.slice(0, 6).toUpperCase()}`)
    .trim()
    .slice(0, 32);
  const name = String(user.name || user.fullName || 'Lenzo User')
    .trim()
    .slice(0, 80);
  const rawUsername = String(user.username || `@${displayId.toLowerCase()}`)
    .trim()
    .slice(0, 50);
  const avatar = String(user.avatar || user.profileImage || '')
    .trim()
    .slice(0, 195000);
  const level = Math.max(0, Math.min(100, Math.floor(Number(user.level || 0))));
  const vipLevel = Math.max(0, Math.min(12, Math.floor(Number(user.vipLevel || 0))));

  try {
    await setDoc(
      doc(db, 'public_profiles', uid),
      {
        uid,
        displayId: displayId || `LP${uid.slice(0, 6).toUpperCase()}`,
        name: name || 'Lenzo User',
        username: rawUsername || `@${displayId.toLowerCase()}`,
        avatar,
        level,
        vipLevel,
        isOnline: user.isOnline !== false,
        updatedAtMillis: Date.now(),
      },
      { merge: true }
    );
  } catch {
    // Non-blocking best-effort public discovery sync
  }
}

function buildPublicUserProfile(raw: Record<string, any>, fallbackUid: string): UserProfile | null {
  const uid = String(raw.uid || raw.id || fallbackUid || '').trim();
  if (!uid) return null;
  const displayId = String(raw.displayId || `LP${uid.slice(0, 6).toUpperCase()}`).trim();
  const name = String(raw.name || raw.fullName || 'Lenzo User').trim();
  const usernameRaw = String(raw.username || '').trim();
  const username = usernameRaw
    ? usernameRaw.startsWith('@')
      ? usernameRaw
      : `@${usernameRaw}`
    : `@${displayId.toLowerCase()}`;
  const avatar =
    String(raw.avatar || raw.profileImage || '').trim() ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=8B20FF&color=fff`;
  const level = Math.max(0, Math.min(100, Math.floor(Number(raw.level || 0))));
  const vipLevel = Math.max(0, Math.min(12, Math.floor(Number(raw.vipLevel || 0))));

  return {
    id: uid,
    displayId,
    name,
    username,
    avatar,
    bio: '',
    level,
    vipLevel,
    isVIP: Boolean(raw.isVIP || vipLevel > 0),
    coins: 0,
    diamonds: 0,
    followersCount: Number(raw.followersCount || 0),
    followingCount: Number(raw.followingCount || 0),
    fansCount: String(raw.fansCount || '0'),
    likesCount: String(raw.likesCount || '0'),
  };
}

export async function searchUsersForChat(
  queryText: string,
  currentUserId: string,
  seedUsers: UserProfile[] = []
): Promise<UserProfile[]> {
  const rawQuery = String(queryText || '').trim();
  if (!rawQuery) return [];
  const lower = rawQuery.toLowerCase();
  const cleanHandle = lower.replace(/^@/, '');

  const candidates = new Map<string, UserProfile>();
  const addCandidate = (u: UserProfile | null | undefined) => {
    if (!u || !u.id || u.id === currentUserId) return;
    const existing = candidates.get(u.id);
    if (!existing) {
      candidates.set(u.id, u);
    } else {
      candidates.set(u.id, {
        ...existing,
        name: existing.name && existing.name !== 'Lenzo User' ? existing.name : u.name,
        displayId: existing.displayId || u.displayId,
        username: existing.username || u.username,
        avatar: existing.avatar || u.avatar,
        level: Math.max(existing.level || 0, u.level || 0),
        vipLevel: Math.max(existing.vipLevel || 0, u.vipLevel || 0),
        isVIP: Boolean(existing.isVIP || u.isVIP),
      });
    }
  };

  seedUsers.forEach((u) => addCandidate(u));

  const tasks: Promise<void>[] = [];

  // 1) PII-free Firestore public_profiles directory
  tasks.push(
    (async () => {
      try {
        const snap = await getDocs(query(collection(db, 'public_profiles'), limit(200)));
        snap.forEach((d) => {
          addCandidate(buildPublicUserProfile(d.data() as Record<string, any>, d.id));
        });
      } catch {
        // ignore if empty or offline
      }
    })()
  );

  // 2) Live Express backend user search (/api/users/search)
  tasks.push(
    (async () => {
      try {
        const res = await apiFetch(`/api/users/search?q=${encodeURIComponent(rawQuery)}`);
        if (res.ok) {
          const data = await res.json();
          const list = Array.isArray(data?.users) ? data.users : [];
          list.forEach((u: any) => addCandidate(buildPublicUserProfile(u, String(u?.id || ''))));
        }
      } catch {
        // ignore network errors
      }
    })()
  );

  // 3) Active party rooms & live streams hosts in Firestore (covers users who hosted before public_profiles sync)
  tasks.push(
    (async () => {
      try {
        const [roomsSnap, liveSnap] = await Promise.all([
          getDocs(query(collection(db, 'party_rooms'), limit(60))),
          getDocs(query(collection(db, 'live_streams'), limit(60))),
        ]);
        roomsSnap.forEach((d) => {
          const r = d.data() as any;
          if (r?.host && typeof r.host === 'object') {
            addCandidate(buildPublicUserProfile(r.host, String(r.host.id || r.hostId || '')));
          } else if (r?.hostId) {
            addCandidate(
              buildPublicUserProfile(
                {
                  id: r.hostId,
                  name: r.hostName || 'Host',
                  avatar: r.hostAvatar || '',
                  displayId: r.hostDisplayId || '',
                },
                String(r.hostId)
              )
            );
          }
        });
        liveSnap.forEach((d) => {
          const l = d.data() as any;
          if (l?.host && typeof l.host === 'object') {
            addCandidate(buildPublicUserProfile(l.host, String(l.host.id || l.hostId || '')));
          }
        });
      } catch {
        // ignore
      }
    })()
  );

  // 4) Direct UID lookup if query resembles a Firebase UID
  if (/^[a-zA-Z0-9_-]{18,128}$/.test(rawQuery)) {
    tasks.push(
      (async () => {
        try {
          const snap = await getDoc(doc(db, 'users', rawQuery));
          if (snap.exists()) {
            addCandidate(buildPublicUserProfile(snap.data() as Record<string, any>, snap.id));
          }
        } catch {
          // ignore
        }
      })()
    );
  }

  // 5) Optional full /users directory lookup (succeeds automatically for Admin / Coin Seller Agency owners)
  tasks.push(
    (async () => {
      try {
        const snap = await getDocs(query(collection(db, 'users'), limit(150)));
        snap.forEach((d) => {
          addCandidate(buildPublicUserProfile(d.data() as Record<string, any>, d.id));
        });
      } catch {
        // Expected for standard non-admin accounts (PII protection on /users)
      }
    })()
  );

  await Promise.all(tasks);

  const matched = Array.from(candidates.values()).filter((u) => {
    const nameL = (u.name || '').toLowerCase();
    const handleL = (u.username || '').toLowerCase().replace(/^@/, '');
    const dispL = (u.displayId || '').toLowerCase();
    const idL = (u.id || '').toLowerCase();
    return (
      nameL.includes(lower) ||
      handleL.includes(cleanHandle) ||
      dispL.includes(lower) ||
      idL.includes(lower)
    );
  });

  // Rank exact displayId matches first, then name/username prefix matches
  matched.sort((a, b) => {
    const score = (u: UserProfile) => {
      const dispL = (u.displayId || '').toLowerCase();
      const nameL = (u.name || '').toLowerCase();
      const handleL = (u.username || '').toLowerCase().replace(/^@/, '');
      if (dispL === lower || u.id.toLowerCase() === lower) return 100;
      if (dispL.startsWith(lower)) return 80;
      if (nameL === lower || handleL === cleanHandle) return 70;
      if (nameL.startsWith(lower) || handleL.startsWith(cleanHandle)) return 50;
      return 10;
    };
    return score(b) - score(a);
  });

  return matched.slice(0, 25);
}

export function subscribeChatClearedAt(
  chatId: string,
  userId: string,
  onUpdate: (clearedAtMillis: number) => void
) {
  if (!chatId || !userId) {
    onUpdate(0);
    return () => {};
  }
  const chatRef = doc(db, 'chats', chatId);
  return onSnapshot(
    chatRef,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(0);
        return;
      }
      const data = snap.data() as any;
      const clearedAt = Number(data?.clearedAtByUser?.[userId] || 0);
      onUpdate(Number.isFinite(clearedAt) ? clearedAt : 0);
    },
    () => {
      onUpdate(0);
    }
  );
}

export function subscribeUserDirectConversations(
  currentUserId: string,
  onUpdate: (conversations: Conversation[]) => void
) {
  if (!currentUserId || !auth.currentUser || auth.currentUser.uid !== currentUserId) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'chats'),
    where('participantIds', 'array-contains', currentUserId)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: Conversation[] = snap.docs
        .map((d) => {
          const data = d.data() as any;
          const updatedAtMillis = Number(data.updatedAtMillis || 0);
          const clearedAtMillis = Number(data.clearedAtByUser?.[currentUserId] || 0);
          const deletedForUsers: string[] = Array.isArray(data.deletedForUsers)
            ? data.deletedForUsers
            : [];

          // Hide conversation if user deleted it and no newer message has arrived since
          if (deletedForUsers.includes(currentUserId) && updatedAtMillis <= clearedAtMillis) {
            return null;
          }

          const participantIds: string[] = Array.isArray(data.participantIds) ? data.participantIds : [];
          const otherUid = participantIds.find((uid) => uid !== currentUserId) || data.lastMessageSenderId || d.id;
          const participantsMap = data.participants && typeof data.participants === 'object' ? data.participants : {};
          const otherMeta = participantsMap[otherUid] || {};
          const formattedTime = updatedAtMillis
            ? new Date(updatedAtMillis).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : 'Recent';

          const otherUser: UserProfile = {
            id: otherUid,
            displayId: String(otherMeta.displayId || `LP${otherUid.slice(0, 6).toUpperCase()}`),
            name: String(otherMeta.name || 'Lenzo User'),
            username: String(otherMeta.username || `@${String(otherMeta.displayId || otherUid.slice(0, 6)).toLowerCase()}`),
            avatar:
              String(otherMeta.avatar || '') ||
              `https://ui-avatars.com/api/?name=${encodeURIComponent(String(otherMeta.name || 'User'))}&background=8B20FF&color=fff`,
            bio: '',
            level: typeof otherMeta.level === 'number' ? otherMeta.level : 0,
            vipLevel: Number(otherMeta.vipLevel || 0),
            isVIP: Number(otherMeta.vipLevel || 0) > 0,
            coins: 0,
            diamonds: 0,
            followersCount: 0,
            followingCount: 0,
            fansCount: '0',
            likesCount: '0',
          };

          const unreadMap =
            data.unreadCountBy && typeof data.unreadCountBy === 'object'
              ? (data.unreadCountBy as Record<string, unknown>)
              : null;
          const lastReadMap =
            data.lastReadAtBy && typeof data.lastReadAtBy === 'object'
              ? (data.lastReadAtBy as Record<string, unknown>)
              : null;
          const lastReadAt = Number(lastReadMap?.[currentUserId] || 0);
          const resolvedUnread =
            unreadMap && typeof unreadMap[currentUserId] === 'number'
              ? Math.max(0, Math.floor(Number(unreadMap[currentUserId])))
              : data.lastMessageSenderId &&
                  data.lastMessageSenderId !== currentUserId &&
                  updatedAtMillis > lastReadAt
                ? 1
                : 0;

          return {
            id: d.id,
            user: otherUser,
            lastMessage: String(data.lastMessage || 'Started conversation'),
            timestamp: formattedTime,
            unreadCount: resolvedUnread,
            isOnline: true,
            type: 'direct' as const,
            clearedAtMillis,
            _updatedAtMillis: updatedAtMillis,
          };
        })
        .filter((item): item is any => item !== null)
        .sort((a: any, b: any) => (b._updatedAtMillis || 0) - (a._updatedAtMillis || 0))
        .map(({ _updatedAtMillis: _ignored, ...conv }: any) => conv as Conversation);

      onUpdate(list);
    },
    (err) => {
      if ((err as { code?: string })?.code !== 'permission-denied' || auth.currentUser) {
        console.warn('Direct conversations subscription notice:', err);
      }
      onUpdate([]);
    }
  );
}

export function subscribeChatMessages(
  chatId: string,
  onUpdate: (messages: ChatMessage[]) => void
) {
  const collPath = `chats/${chatId}/messages`;
  const q = query(collection(db, collPath), orderBy('createdAtMillis', 'asc'), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      const msgs = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          senderId: data.senderId,
          senderName: data.senderName || 'User',
          senderAvatar: data.senderAvatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
          senderVip: data.senderVip || 0,
          isHost: data.isHost || false,
          isPinned: data.isPinned || false,
          text: data.text || '',
          timestamp: data.timestamp || (data.createdAt ? (data.createdAt as Timestamp).toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Now'),
          createdAtMillis: data.createdAtMillis || Date.now(),
          status: data.status || 'read',
          type: data.type || 'text',
          mediaUrl: data.mediaUrl,
          mediaName: data.mediaName,
          mediaSize: data.mediaSize,
          voiceDuration: data.voiceDuration,
          voiceWaveform: data.voiceWaveform,
          replyTo: data.replyTo,
          reactions: data.reactions || [],
          mentions: data.mentions || [],
          isEdited: data.isEdited || false,
          isStarred: data.isStarred || false,
          isForwarded: data.isForwarded || false,
          deletedForEveryone: data.deletedForEveryone || false,
          deletedForUsers: data.deletedForUsers || [],
          roomInvite: data.roomInvite,
          coinRequest: data.coinRequest,
          gift: data.gift,
        } as ChatMessage;
      });
      onUpdate(msgs);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, collPath);
    }
  );
}

export async function sendChatMessage(
  chatId: string,
  message: {
    text: string;
    senderId: string;
    senderName: string;
    senderAvatar: string;
    senderDisplayId?: string;
    senderVip?: number;
    recipientId?: string;
    recipientName?: string;
    recipientAvatar?: string;
    recipientDisplayId?: string;
    type?: 'text' | 'voice' | 'image' | 'video' | 'file' | 'room_invite' | 'coin_request';
    mediaUrl?: string;
    mediaName?: string;
    mediaSize?: string;
    voiceDuration?: number;
    voiceWaveform?: number[];
    replyTo?: any;
    roomInvite?: any;
    coinRequest?: {
      coins: number;
      agencyId: string;
      agencyName: string;
      agencyCode: string;
      buyerDisplayId: string;
      note?: string;
    };
  }
): Promise<string> {
  const collPath = `chats/${chatId}/messages`;
  try {
    const cleanPayload: Record<string, any> = {
      ...message,
      status: 'sent',
      createdAt: serverTimestamp(),
      createdAtMillis: Date.now(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      reactions: [],
      deletedForEveryone: false,
      deletedForUsers: [],
    };
    if (!cleanPayload.recipientId) {
      delete cleanPayload.recipientId;
    }
    delete cleanPayload.recipientName;
    delete cleanPayload.recipientAvatar;
    delete cleanPayload.recipientDisplayId;
    delete cleanPayload.senderDisplayId;
    if (!cleanPayload.coinRequest) {
      delete cleanPayload.coinRequest;
    }
    const docRef = await addDoc(collection(db, collPath), cleanPayload);

    // Update conversation metadata (including symmetric participantIds so BOTH sides see inbox live!)
    const chatRef = doc(db, 'chats', chatId);
    const chatMeta: Record<string, any> = {
      lastMessage:
        message.type === 'voice'
          ? '🎤 Voice message'
          : message.type === 'image'
            ? '📷 Payment Slip / Photo'
            : message.type === 'room_invite'
              ? '🎉 Room invitation'
              : message.type === 'coin_request' && message.coinRequest
                ? `🪙 Coin Request: ${message.coinRequest.coins.toLocaleString()} Coins`
                : message.text,
      lastMessageType: message.type || 'text',
      lastMessageStatus: 'sent',
      lastMessageSenderId: message.senderId,
      updatedAt: serverTimestamp(),
      updatedAtMillis: Date.now(),
    };

    if (message.recipientId) {
      chatMeta.participantIds = Array.from(new Set([message.senderId, message.recipientId]));
      chatMeta.deletedForUsers = arrayRemove(message.senderId, message.recipientId);
      chatMeta.participants = {
        [message.senderId]: {
          id: message.senderId,
          name: message.senderName || 'User',
          avatar: message.senderAvatar || '',
          displayId: message.senderDisplayId || `LP${message.senderId.slice(0, 6).toUpperCase()}`,
        },
        [message.recipientId]: {
          id: message.recipientId,
          name: message.recipientName || 'User',
          avatar: message.recipientAvatar || '',
          displayId: message.recipientDisplayId || `LP${message.recipientId.slice(0, 6).toUpperCase()}`,
        },
      };
      if (message.recipientId !== message.senderId) {
        chatMeta.unreadCountBy = {
          [message.recipientId]: increment(1),
          [message.senderId]: 0,
        };
        chatMeta.lastReadAtBy = {
          [message.senderId]: Date.now(),
        };
      }
    } else {
      chatMeta.deletedForUsers = arrayRemove(message.senderId);
    }

    await setDoc(chatRef, chatMeta, { merge: true });

    // Dispatch real-time push notification to direct message recipient
    if (message.recipientId && message.recipientId !== message.senderId) {
      const senderLabel = message.senderName || 'Someone';
      const isRoomInvite = message.type === 'room_invite';
      const isCoinReq = message.type === 'coin_request';
      void sendPushNotification({
        targetUserId: message.recipientId,
        type: isRoomInvite ? 'rooms' : isCoinReq ? 'wallet' : 'messages',
        title: isRoomInvite
          ? `🎉 ${senderLabel} invited you to a Room`
          : isCoinReq
            ? `🪙 Coin Request from ${senderLabel}`
            : `💬 ${senderLabel}`,
        message: String(chatMeta.lastMessage || 'Sent you a message').slice(0, 180),
        avatar: message.senderAvatar || undefined,
        senderId: message.senderId,
        senderName: senderLabel,
        actionType: 'open_chat',
        targetId: message.senderId,
        priority: isRoomInvite || isCoinReq ? 'high' : 'normal',
        eventKey: 'dm_msg',
      });
    }

    return docRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, collPath);
    return '';
  }
}

export async function markDirectChatRead(chatId: string, userId: string): Promise<void> {
  if (!chatId || !userId || !auth.currentUser) return;
  try {
    await setDoc(
      doc(db, 'chats', chatId),
      {
        unreadCountBy: { [userId]: 0 },
        lastReadAtBy: { [userId]: Date.now() },
      },
      { merge: true }
    );
  } catch {
    // Non-fatal
  }
}

export async function editChatMessage(
  chatId: string,
  messageId: string,
  newText: string
): Promise<void> {
  const docPath = `chats/${chatId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'chats', chatId, 'messages', messageId), {
      text: newText,
      isEdited: true,
      editedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function deleteChatMessage(
  chatId: string,
  messageId: string,
  mode: 'for_everyone' | 'for_me',
  userId: string
): Promise<{ success: boolean; error?: string }> {
  const docPath = `chats/${chatId}/messages/${messageId}`;
  // Guard optimistic client-only IDs if clicked before Firestore ack
  if (
    !chatId ||
    !messageId ||
    /^(m_|v_|inv_|img_|coinreq_)\d+$/.test(messageId)
  ) {
    return { success: true };
  }
  try {
    const msgRef = doc(db, 'chats', chatId, 'messages', messageId);
    if (mode === 'for_everyone') {
      await updateDoc(msgRef, {
        deletedForEveryone: true,
        text: '🚫 This message was deleted',
        type: 'text',
        isPinned: false,
        mediaUrl: deleteField(),
        voiceWaveform: deleteField(),
        voiceDuration: deleteField(),
        coinRequest: deleteField(),
        roomInvite: deleteField(),
      });

      // Keep conversation preview in sync if this was the latest message
      try {
        const latestSnap = await getDocs(
          query(collection(db, `chats/${chatId}/messages`), orderBy('createdAtMillis', 'desc'), limit(1))
        );
        if (!latestSnap.empty && latestSnap.docs[0].id === messageId) {
          await setDoc(
            doc(db, 'chats', chatId),
            {
              lastMessage: '🚫 This message was deleted',
              lastMessageType: 'text',
            },
            { merge: true }
          );
        }
      } catch {
        // Non-blocking preview refresh
      }
    } else {
      await updateDoc(msgRef, {
        deletedForUsers: arrayUnion(userId),
      });
    }
    return { success: true };
  } catch (err: any) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
    return { success: false, error: err?.message || 'Failed to delete message' };
  }
}

export async function deleteChatForUser(
  chatId: string,
  userId: string,
  partnerId?: string
): Promise<{ success: boolean; clearedAtMillis: number; error?: string }> {
  const now = Date.now();
  if (!chatId || !userId) {
    return { success: false, clearedAtMillis: now, error: 'Invalid chat or user' };
  }
  const docPath = `chats/${chatId}`;
  try {
    const chatRef = doc(db, 'chats', chatId);
    const payload: Record<string, any> = {
      deletedForUsers: arrayUnion(userId),
      clearedAtByUser: {
        [userId]: now,
      },
    };
    if (partnerId && partnerId !== userId) {
      payload.participantIds = arrayUnion(userId, partnerId);
    }
    await setDoc(chatRef, payload, { merge: true });
    return { success: true, clearedAtMillis: now };
  } catch (err: any) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
    return { success: false, clearedAtMillis: now, error: err?.message || 'Failed to delete chat' };
  }
}

export async function reactToChatMessage(
  chatId: string,
  messageId: string,
  emoji: string,
  userId: string,
  userName: string
): Promise<void> {
  const docPath = `chats/${chatId}/messages/${messageId}`;
  try {
    const msgRef = doc(db, 'chats', chatId, 'messages', messageId);
    const snap = await getDoc(msgRef);
    if (!snap.exists()) return;

    let reactions: any[] = snap.data().reactions || [];
    const existingIndex = reactions.findIndex((r) => r.userId === userId);

    if (existingIndex >= 0) {
      if (reactions[existingIndex].emoji === emoji) {
        reactions.splice(existingIndex, 1);
      } else {
        reactions[existingIndex].emoji = emoji;
      }
    } else {
      reactions.push({ emoji, userId, userName });
    }

    await updateDoc(msgRef, { reactions });

    const msgSenderId = String(snap.data()?.senderId || '');
    if (msgSenderId && msgSenderId !== userId && existingIndex < 0) {
      void sendPushNotification({
        targetUserId: msgSenderId,
        type: 'messages',
        title: `${emoji} ${userName} reacted to your message`,
        message: String(snap.data()?.text || 'New message reaction').slice(0, 120),
        senderId: userId,
        senderName: userName,
        actionType: 'open_chat',
        targetId: userId,
        eventKey: 'dm_react',
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function pinChatMessage(
  chatId: string,
  messageId: string,
  isPinned: boolean
): Promise<void> {
  const docPath = `chats/${chatId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'chats', chatId, 'messages', messageId), { isPinned });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function starChatMessage(
  chatId: string,
  messageId: string,
  isStarred: boolean
): Promise<void> {
  const docPath = `chats/${chatId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'chats', chatId, 'messages', messageId), { isStarred });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

/**
 * 7. REAL STORE PURCHASE & USER BALANCE SERVICE
 */
export async function purchaseStoreItem(
  userId: string,
  item: {
    id: string;
    name: string;
    category: string;
    price: number;
    currency: 'coins' | 'diamonds' | 'usd';
  },
  quantity: number = 1
): Promise<{ success: boolean; newBalance: number; error?: string }> {
  try {
    const userRef = doc(db, 'users', userId);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      return { success: false, newBalance: 0, error: 'User profile not found' };
    }

    const userData = snap.data();
    const totalCost = item.price * quantity;

    if (item.currency === 'coins') {
      const currentCoins = userData.coins || 0;
      if (currentCoins < totalCost) {
        return { success: false, newBalance: currentCoins, error: 'Insufficient coins balance' };
      }
      const newCoins = currentCoins - totalCost;
      await updateDoc(userRef, { coins: newCoins });
      
      // Add transaction history
      await addDoc(collection(db, `users/${userId}/transactions`), {
        type: 'store_purchase',
        title: `Purchased ${item.name} (${quantity}x)`,
        amount: -totalCost,
        currency: 'coins',
        timestamp: serverTimestamp(),
      });

      return { success: true, newBalance: newCoins };
    } else if (item.currency === 'diamonds') {
      const currentDiamonds = userData.diamonds || 0;
      if (currentDiamonds < totalCost) {
        return { success: false, newBalance: currentDiamonds, error: 'Insufficient diamonds balance' };
      }
      const newDiamonds = currentDiamonds - totalCost;
      await updateDoc(userRef, { diamonds: newDiamonds });
      
      return { success: true, newBalance: newDiamonds };
    } else {
      return { success: false, newBalance: userData.coins || 0, error: 'Use Wallet Recharge packages to add coins.' };
    }
  } catch (err: any) {
    return { success: false, newBalance: 0, error: err?.message || 'Transaction failed' };
  }
}

