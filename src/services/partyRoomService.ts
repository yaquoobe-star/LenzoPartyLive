/**
 * Lenzo Party — Clean Party Room Client Service (REST + Real-Time WebSocket + Firestore Card Mirror)
 *
 * - Single-roundtrip create/join/takeSeat returning authoritative room state + role-enforced RTC credentials.
 * - Real-time WebSocket synchronization for seats, mics, speaking levels, chat, gifts, requests, and invites.
 * - Non-destructive Firestore `party_rooms` card mirror so external Party Cards stay synchronized across Web & Android.
 */

import { doc, setDoc, deleteDoc, collection, onSnapshot, query } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { apiFetch, getWsUrl } from '../utils/apiConfig';
import { isLowBandwidthNetwork } from '../utils/networkQuality';
import type {
  GiftItem,
  HostModeratorRecord,
  PartyMusicState,
  PartyRoom,
  PartySeatDesign,
  RoomKickDuration,
  RoomKickRecord,
  SeatInviteEntry,
  SeatRequest,
  UserProfile,
} from '../types';
import type { RtcEngineId } from '../shared/rtcEngineTypes';

import type { GuestSeatCount } from '../utils/partySeatRules';

export interface YouTubeSearchResultItem {
  videoId: string;
  title: string;
  artist: string;
  durationSec: number;
  durationLabel: string;
  thumbnailUrl: string;
}

export type PartyMusicControlPayload =
  | {
      action: 'play_track' | 'enqueue';
      track: {
        id?: string;
        title: string;
        artist?: string;
        durationSec?: number;
        youtubeVideoId: string;
        thumbnailUrl?: string;
      };
      autoPlay?: boolean;
    }
  | { action: 'play_index'; index: number }
  | { action: 'remove_from_queue'; index?: number; trackId?: string; videoId?: string }
  | { action: 'play' | 'pause' | 'previous' | 'stop' | 'clear_queue' }
  | { action: 'next'; autoFromEnded?: boolean }
  | { action: 'seek'; positionSec: number }
  | { action: 'volume'; volume: number };

export type PartyParticipantRole = 'host' | 'vip' | 'guest' | 'listener';

export interface PartyParticipantRecord {
  user: UserProfile;
  role: PartyParticipantRole;
  seatIndex: number | null;
  isVipSeat?: boolean;
  isModerator?: boolean;
  isMuted: boolean;
  hostMuted: boolean;
  joinedAt: number;
  lastSeen: number;
  connectionState: 'connecting' | 'connected' | 'reconnecting';
}

export interface SeatLayoutConflict {
  code: 'SEAT_CAPACITY_CONFLICT';
  occupiedCount: number;
  targetCapacity: GuestSeatCount;
  excessCount: number;
  occupiedGuests: Array<{ seatIndex: number; seatNumber: number; user: UserProfile }>;
}

export interface PartyChatReplyMeta {
  messageId: string;
  userId: string;
  userName: string;
  text: string;
}

export interface PartyChatMentionMeta {
  userId: string;
  userName: string;
}

export interface PartyChatMessage {
  id: string;
  roomId: string;
  userId: string;
  userName: string;
  userAvatar: string;
  userLevel: number;
  vipLevel?: number;
  isModerator?: boolean;
  text: string;
  type: 'chat' | 'system' | 'gift' | 'join' | 'leave';
  timestamp: number;
  isEdited?: boolean;
  editedAt?: number;
  replyTo?: PartyChatReplyMeta;
  mentions?: PartyChatMentionMeta[];
}

export interface PartyRtcCredentials {
  engine: RtcEngineId;
  provider: 'agora' | 'cloudflare_sfu';
  role: 'host' | 'speaker' | 'audience';
  canPublish: boolean;
  roomId: string;
  channelName: string;
  uid: string;
  appId?: string;
  token?: string | null;
  tokenRequired?: boolean;
  configured?: boolean;
  rtcSessionToken?: string;
  iceServers?: RTCIceServer[];
  expiresAt?: number | null;
}

export interface PartyRoomState extends PartyRoom {
  guestSeatCount?: GuestSeatCount;
  guestSeats?: (UserProfile | null)[];
  vipSeat?: UserProfile | null;
  allMuted?: boolean;
  roomCode?: string;
  lockedSeatIndices?: number[];
  hostMutedUserIds?: string[];
  agoraChannelName?: string;
  themeId?: string;
  customBackgroundImage?: string;
  musicState?: PartyMusicState;
  moderatorIds?: string[];
  moderators?: HostModeratorRecord[];
  activeKicks?: RoomKickRecord[];
}

export interface PartyGiftBroadcastEvent {
  eventId: string;
  roomId: string;
  sender: UserProfile;
  recipient: { id: string; name: string; avatar?: string };
  recipients: Array<{ id: string; name: string; avatar?: string }>;
  gift: GiftItem;
  quantity: number;
  totalCoins: number;
  comboCount?: number;
  comboGroupId?: string;
  comboSequence?: number;
  timestamp: number;
  chatMessage?: PartyChatMessage;
}

export interface PartyRoomJoinPayload {
  room: PartyRoomState;
  participants: PartyParticipantRecord[];
  messages: PartyChatMessage[];
  rtcCredentials: PartyRtcCredentials;
}

function toUserPayload(user: UserProfile) {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    avatar: user.avatar || '',
    level:
      typeof user.level === 'number' && Number.isFinite(user.level)
        ? Math.max(0, Math.min(100, Math.floor(user.level)))
        : 0,
    vipLevel: user.vipLevel || 0,
    superVipLevel: user.superVipLevel || 0,
    isVIP: Boolean(user.isVIP || (user.vipLevel || 0) > 0),
    isSuperVIP: Boolean(user.isSuperVIP || (user.superVipLevel || 0) > 0),
    isVerified: Boolean(user.isVerified),
    verificationTier: user.verificationTier || 'none',
    displayId: user.displayId,
    equippedVipFrame: user.equippedVipFrame || 0,
    equippedSuperVipFrame: user.equippedSuperVipFrame || 0,
    activeFrameType: user.activeFrameType || 'none',
  };
}

function buildHeaders(_userId?: string): Record<string, string> {
  // Never attach custom X-User-Id header here: cross-origin preflights from Capacitor Android
  // (https://localhost) and Cloudflare Web must only send headers allowed by api.lenzoparty.com CORS.
  // Identity is sent via Firebase Bearer Authorization (apiFetch) and JSON body `userId`.
  return {
    'Content-Type': 'application/json',
  };
}

async function parseJsonOrThrow<T>(res: Response, fallbackMsg: string): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `${fallbackMsg} (HTTP ${res.status})`);
  }
  return data as T;
}

/**
 * Mirrors an active Party Room card to Cloud Firestore `party_rooms/{roomId}` (non-blocking)
 * so both Web and Android clients see the live Party Card immediately in discovery feeds.
 * Strictly conforms to existing `firestore.rules` for `party_rooms`.
 */
async function mirrorRoomCardToFirestore(room: PartyRoomState): Promise<void> {
  const activeUid = auth.currentUser?.uid;
  if (!activeUid || !room?.id || room.isTestRoom) return;
  if (room.host?.id !== activeUid) return;
  try {
    const cleanSeats = Array.isArray(room.seats)
      ? room.seats.slice(0, room.maxSeats).map((s) => (s ? toUserPayload(s) : null))
      : Array(room.maxSeats).fill(null);

    await setDoc(
      doc(db, 'party_rooms', room.id),
      {
        id: room.id,
        title: room.title,
        category: room.category || 'Party',
        host: toUserPayload(room.host),
        coverImage: room.coverImage || room.host.avatar || '',
        iconType: room.iconType || 'mic',
        participantCount: room.participantCount || '1',
        numericParticipants: room.numericParticipants || 1,
        isAudioRoom: true,
        maxSeats: room.maxSeats || 8,
        seatDesign: room.seatDesign || 'star',
        roomType: room.roomType || 'public',
        announcement: room.announcement || '',
        seats: cleanSeats,
        mutedSeatIndices: Array.isArray(room.mutedSeatIndices) ? room.mutedSeatIndices : [],
        allowJoin: room.allowJoin !== false,
        isLocked: Boolean(room.isLocked),
        status: room.status || 'active',
        hostPresent: room.hostPresent !== false,
        isOwnerPresent: room.hostPresent !== false,
        startTime: room.startTime || Date.now(),
        updatedAt: Date.now(),
        roomSchemaVersion: 2,
        rtcEngine: room.rtcEngine || 'AGORA',
        rtcProvider: room.rtcProvider || 'agora',
      },
      { merge: true }
    );
  } catch {
    // Non-fatal: Express backend remains authoritative even if offline/guest
  }
}

async function removeRoomCardFromFirestore(roomId: string, hostId?: string): Promise<void> {
  const activeUid = auth.currentUser?.uid;
  if (!activeUid || !roomId || (hostId && hostId !== activeUid)) return;
  try {
    await deleteDoc(doc(db, 'party_rooms', roomId));
  } catch {
    // Non-fatal
  }
}

// ============================================================================
// PREFETCH CACHE (Instant 0ms Room Join when Tapping a Party Card)
// ============================================================================
interface PrefetchedJoinEntry {
  roomId: string;
  userId: string;
  promise: Promise<PartyRoomJoinPayload>;
  startedAt: number;
}
let prefetchedJoin: PrefetchedJoinEntry | null = null;

export const partyRoomService = {
  async listRooms(): Promise<PartyRoomState[]> {
    const res = await apiFetch('/api/party-rooms', { method: 'GET', timeoutMs: 7000 });
    const data = await parseJsonOrThrow<{ rooms?: PartyRoomState[] }>(res, 'Failed to load party rooms');
    return Array.isArray(data.rooms) ? data.rooms : [];
  },

  async createRoom(params: {
    host: UserProfile;
    title: string;
    category?: PartyRoom['category'];
    maxSeats?: number;
    guestSeatCount?: GuestSeatCount;
    allowJoin?: boolean;
    announcement?: string;
    coverImage?: string;
    themeId?: string;
    customBackgroundImage?: string;
    seatDesign?: PartySeatDesign;
    rtcEngine?: RtcEngineId;
  }): Promise<PartyRoomJoinPayload> {
    const chosenGuestSeats = params.guestSeatCount ?? params.maxSeats ?? 8;
    const res = await apiFetch('/api/party-rooms', {
      method: 'POST',
      headers: buildHeaders(params.host.id),
      timeoutMs: 15000,
      retries: 1,
      body: JSON.stringify({
        host: toUserPayload(params.host),
        userId: params.host.id,
        title: params.title,
        category: params.category || 'Party',
        guestSeatCount: chosenGuestSeats,
        maxSeats: chosenGuestSeats,
        allowJoin: params.allowJoin !== false,
        announcement: params.announcement || '',
        coverImage: params.coverImage || params.host.avatar || '',
        ...(params.themeId ? { themeId: params.themeId } : {}),
        ...(params.customBackgroundImage
          ? { customBackgroundImage: params.customBackgroundImage }
          : {}),
        ...(params.seatDesign ? { seatDesign: params.seatDesign } : {}),
        ...(params.rtcEngine ? { rtcEngine: params.rtcEngine } : {}),
      }),
    });
    const data = await parseJsonOrThrow<PartyRoomJoinPayload>(res, 'Could not create Party Room');
    void mirrorRoomCardToFirestore(data.room);
    return data;
  },

  prefetchJoinRoom(
    roomId: string,
    user: UserProfile,
    options?: { silentGhost?: boolean }
  ): void {
    if (!roomId || !user?.id) return;
    if (
      prefetchedJoin &&
      prefetchedJoin.roomId === roomId &&
      prefetchedJoin.userId === user.id &&
      Date.now() - prefetchedJoin.startedAt < 6000
    ) {
      return;
    }
    const promise = this.joinRoomDirect(roomId, user, options);
    prefetchedJoin = { roomId, userId: user.id, promise, startedAt: Date.now() };
    promise.catch(() => {
      if (prefetchedJoin?.promise === promise) {
        prefetchedJoin = null;
      }
    });
  },

  async joinRoomDirect(
    roomId: string,
    user: UserProfile,
    options?: { silentGhost?: boolean }
  ): Promise<PartyRoomJoinPayload> {
    const res = await apiFetch(`/api/party-rooms/${encodeURIComponent(roomId)}/join`, {
      method: 'POST',
      headers: buildHeaders(user.id),
      timeoutMs: 8000,
      body: JSON.stringify({
        userId: user.id,
        user: toUserPayload(user),
        ...(options?.silentGhost ? { silentGhost: true } : {}),
      }),
    });
    return parseJsonOrThrow<PartyRoomJoinPayload>(res, 'Could not join Party Room');
  },

  async joinRoom(
    roomId: string,
    user: UserProfile,
    options?: { silentGhost?: boolean }
  ): Promise<PartyRoomJoinPayload> {
    if (
      prefetchedJoin &&
      prefetchedJoin.roomId === roomId &&
      prefetchedJoin.userId === user.id &&
      Date.now() - prefetchedJoin.startedAt < 6000
    ) {
      const p = prefetchedJoin.promise;
      prefetchedJoin = null;
      try {
        return await p;
      } catch {
        // Fallback to fresh join
      }
    }
    return this.joinRoomDirect(roomId, user, options);
  },

  async leaveRoom(roomId: string, userId: string, closeRoom = false): Promise<void> {
    if (!roomId || !userId) return;
    try {
      await apiFetch(`/api/party-rooms/${encodeURIComponent(roomId)}/leave`, {
        method: 'POST',
        headers: buildHeaders(userId),
        keepalive: true,
        timeoutMs: 5000,
        body: JSON.stringify({ userId, closeRoom }),
      });
    } catch {
      // Best-effort instant exit
    }
    if (closeRoom) {
      void removeRoomCardFromFirestore(roomId, userId);
    }
  },

  async closeRoom(roomId: string, hostId: string): Promise<void> {
    const res = await apiFetch(`/api/party-rooms/${encodeURIComponent(roomId)}/close`, {
      method: 'POST',
      headers: buildHeaders(hostId),
      timeoutMs: 6000,
      body: JSON.stringify({ userId: hostId }),
    });
    await parseJsonOrThrow(res, 'Could not close Party Room');
    void removeRoomCardFromFirestore(roomId, hostId);
  },

  async fetchRtcCredentials(roomId: string, userId: string): Promise<PartyRtcCredentials> {
    const res = await apiFetch(`/api/party-rooms/${encodeURIComponent(roomId)}/rtc-credentials`, {
      method: 'POST',
      headers: buildHeaders(userId),
      timeoutMs: 6000,
      body: JSON.stringify({ userId }),
    });
    const data = await parseJsonOrThrow<{ rtcCredentials: PartyRtcCredentials }>(
      res,
      'Could not refresh RTC credentials'
    );
    return data.rtcCredentials;
  },

  async takeSeat(
    roomId: string,
    user: UserProfile,
    seatIndex?: number
  ): Promise<{
    seatIndex: number;
    room: PartyRoomState;
    participants: PartyParticipantRecord[];
    rtcCredentials: PartyRtcCredentials;
  }> {
    const res = await apiFetch(`/api/party-rooms/${encodeURIComponent(roomId)}/seats/take`, {
      method: 'POST',
      headers: buildHeaders(user.id),
      timeoutMs: 15000,
      retries: 2,
      body: JSON.stringify({
        userId: user.id,
        user: toUserPayload(user),
        ...(typeof seatIndex === 'number' ? { seatIndex } : {}),
      }),
    });
    return parseJsonOrThrow(res, 'Could not take seat');
  },

  async leaveSeat(
    roomId: string,
    userId: string
  ): Promise<{
    room: PartyRoomState;
    participants: PartyParticipantRecord[];
    rtcCredentials: PartyRtcCredentials;
  }> {
    const res = await apiFetch(`/api/party-rooms/${encodeURIComponent(roomId)}/seats/leave`, {
      method: 'POST',
      headers: buildHeaders(userId),
      timeoutMs: 15000,
      retries: 2,
      body: JSON.stringify({ userId }),
    });
    return parseJsonOrThrow(res, 'Could not leave seat');
  },

  async requestSeat(
    roomId: string,
    user: UserProfile,
    seatIndex?: number,
    cancel = false
  ): Promise<{ room: PartyRoomState }> {
    const res = await apiFetch(`/api/party-rooms/${encodeURIComponent(roomId)}/seats/request`, {
      method: 'POST',
      headers: buildHeaders(user.id),
      timeoutMs: 15000,
      retries: 2,
      body: JSON.stringify({
        userId: user.id,
        user: toUserPayload(user),
        ...(typeof seatIndex === 'number' ? { seatIndex } : {}),
        cancel,
      }),
    });
    return parseJsonOrThrow(res, cancel ? 'Could not cancel request' : 'Could not request seat');
  },

  async inviteToSeat(
    roomId: string,
    hostId: string,
    targetUserId: string,
    seatIndex?: number,
    cancel = false
  ): Promise<{ room: PartyRoomState; invite?: SeatInviteEntry; cancelled?: boolean }> {
    const res = await apiFetch(`/api/party-rooms/${encodeURIComponent(roomId)}/seats/invite`, {
      method: 'POST',
      headers: buildHeaders(hostId),
      timeoutMs: 15000,
      retries: 2,
      body: JSON.stringify({
        userId: hostId,
        targetUserId,
        ...(typeof seatIndex === 'number' ? { seatIndex } : {}),
        ...(cancel ? { cancel: true } : {}),
      }),
    });
    return parseJsonOrThrow(res, cancel ? 'Could not cancel seat invite' : 'Could not send seat invite');
  },

  async respondSeat(
    roomId: string,
    user: UserProfile,
    action: 'accept_request' | 'decline_request' | 'accept_invite' | 'decline_invite',
    targetUserId?: string
  ): Promise<{
    accepted: boolean;
    seatIndex?: number;
    room: PartyRoomState;
    rtcCredentials?: PartyRtcCredentials;
  }> {
    const res = await apiFetch(`/api/party-rooms/${encodeURIComponent(roomId)}/seats/respond`, {
      method: 'POST',
      headers: buildHeaders(user.id),
      timeoutMs: 15000,
      retries: 2,
      body: JSON.stringify({
        userId: user.id,
        user: toUserPayload(user),
        action,
        ...(targetUserId ? { targetUserId } : {}),
      }),
    });
    return parseJsonOrThrow(res, 'Could not process seat response');
  },

  async removeGuestFromSeat(
    roomId: string,
    hostId: string,
    targetUserId: string
  ): Promise<{ room: PartyRoomState; participants: PartyParticipantRecord[] }> {
    const res = await apiFetch(`/api/party-rooms/${encodeURIComponent(roomId)}/seats/remove`, {
      method: 'POST',
      headers: buildHeaders(hostId),
      timeoutMs: 15000,
      retries: 2,
      body: JSON.stringify({ userId: hostId, targetUserId }),
    });
    return parseJsonOrThrow(res, 'Could not remove guest from seat');
  },

  async lockSeat(
    roomId: string,
    hostId: string,
    seatIndex: number,
    locked: boolean
  ): Promise<{ room: PartyRoomState }> {
    const res = await apiFetch(`/api/party-rooms/${encodeURIComponent(roomId)}/seats/lock`, {
      method: 'POST',
      headers: buildHeaders(hostId),
      timeoutMs: 15000,
      retries: 2,
      body: JSON.stringify({ userId: hostId, seatIndex, locked }),
    });
    return parseJsonOrThrow(res, 'Could not update seat lock');
  },

  async hostMuteGuest(
    roomId: string,
    hostId: string,
    targetUserId: string,
    muted: boolean
  ): Promise<{ room: PartyRoomState }> {
    const res = await apiFetch(`/api/party-rooms/${encodeURIComponent(roomId)}/seats/mute`, {
      method: 'POST',
      headers: buildHeaders(hostId),
      timeoutMs: 15000,
      retries: 2,
      body: JSON.stringify({ userId: hostId, targetUserId, muted }),
    });
    return parseJsonOrThrow(res, 'Could not update guest microphone');
  },

  async muteAllSpeakers(
    roomId: string,
    actorId: string,
    muted: boolean
  ): Promise<{ allMuted: boolean; affectedCount: number; room: PartyRoomState; participants: PartyParticipantRecord[] }> {
    const res = await apiFetch(`/api/party-rooms/${encodeURIComponent(roomId)}/seats/mute-all`, {
      method: 'POST',
      headers: buildHeaders(actorId),
      timeoutMs: 15000,
      retries: 2,
      body: JSON.stringify({ userId: actorId, muted }),
    });
    return parseJsonOrThrow(res, 'Could not update speaker microphones');
  },

  async changeSeatLayout(
    roomId: string,
    actorId: string,
    guestSeatCount: GuestSeatCount
  ): Promise<
    | {
        ok: true;
        guestSeatCount: GuestSeatCount;
        relocatedCount: number;
        room: PartyRoomState;
        participants: PartyParticipantRecord[];
      }
    | {
        ok: false;
        error: string;
        conflict?: SeatLayoutConflict;
        room?: PartyRoomState;
      }
  > {
    const res = await apiFetch(`/api/party-rooms/${encodeURIComponent(roomId)}/seat-layout`, {
      method: 'POST',
      headers: buildHeaders(actorId),
      timeoutMs: 15000,
      retries: 2,
      body: JSON.stringify({ userId: actorId, guestSeatCount }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 409 && data?.code === 'SEAT_CAPACITY_CONFLICT') {
      return {
        ok: false,
        error: data.error || 'Too many guests seated for this layout.',
        conflict: {
          code: 'SEAT_CAPACITY_CONFLICT',
          occupiedCount: Number(data.occupiedCount || 0),
          targetCapacity: guestSeatCount,
          excessCount: Number(data.excessCount || 0),
          occupiedGuests: Array.isArray(data.occupiedGuests) ? data.occupiedGuests : [],
        },
        room: data.room,
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        error: data?.error || `Could not change seat layout (HTTP ${res.status})`,
      };
    }
    if (data.room) {
      void mirrorRoomCardToFirestore(data.room);
    }
    return {
      ok: true,
      guestSeatCount: data.guestSeatCount || guestSeatCount,
      relocatedCount: Number(data.relocatedCount || 0),
      room: data.room,
      participants: Array.isArray(data.participants) ? data.participants : [],
    };
  },

  async moveGuestSeat(
    roomId: string,
    actorId: string,
    targetUserId: string,
    toSeatIndex: number
  ): Promise<{ room: PartyRoomState; participants: PartyParticipantRecord[] }> {
    const res = await apiFetch(`/api/party-rooms/${encodeURIComponent(roomId)}/seats/move`, {
      method: 'POST',
      headers: buildHeaders(actorId),
      timeoutMs: 6000,
      body: JSON.stringify({ userId: actorId, targetUserId, toSeatIndex }),
    });
    return parseJsonOrThrow(res, 'Could not move guest to target seat');
  },

  async assignVip(
    roomId: string,
    actorId: string,
    targetUserId: string | null
  ): Promise<{ vipSeat: UserProfile | null; room: PartyRoomState; participants: PartyParticipantRecord[] }> {
    const res = await apiFetch(`/api/party-rooms/${encodeURIComponent(roomId)}/vip`, {
      method: 'POST',
      headers: buildHeaders(actorId),
      timeoutMs: 6000,
      body: JSON.stringify({ userId: actorId, targetUserId }),
    });
    const data = await parseJsonOrThrow<{
      vipSeat: UserProfile | null;
      room: PartyRoomState;
      participants: PartyParticipantRecord[];
    }>(res, 'Could not update VIP seat');
    if (data.room) {
      void mirrorRoomCardToFirestore(data.room);
    }
    return data;
  },

  async setSelfMicMuted(
    roomId: string,
    userId: string,
    muted: boolean
  ): Promise<{ isMuted: boolean; hostMuted: boolean; room: PartyRoomState }> {
    const res = await apiFetch(`/api/party-rooms/${encodeURIComponent(roomId)}/mic`, {
      method: 'POST',
      headers: buildHeaders(userId),
      timeoutMs: 6000,
      body: JSON.stringify({ userId, muted }),
    });
    return parseJsonOrThrow(res, 'Could not toggle microphone');
  },

  async updateSettings(
    roomId: string,
    hostId: string,
    patch: {
      title?: string;
      announcement?: string;
      allowJoin?: boolean;
      isLocked?: boolean;
      maxSeats?: number;
      category?: PartyRoom['category'];
      themeId?: string;
      customBackgroundImage?: string;
      seatDesign?: PartySeatDesign;
    }
  ): Promise<{ room: PartyRoomState }> {
    const res = await apiFetch(`/api/party-rooms/${encodeURIComponent(roomId)}/settings`, {
      method: 'PATCH',
      headers: buildHeaders(hostId),
      timeoutMs: 15000,
      retries: 2,
      body: JSON.stringify({ userId: hostId, ...patch }),
    });
    const data = await parseJsonOrThrow<{ room: PartyRoomState }>(res, 'Could not update settings');
    void mirrorRoomCardToFirestore(data.room);
    return data;
  },

  async sendChat(
    roomId: string,
    user: UserProfile,
    text: string,
    options?: {
      replyTo?: PartyChatReplyMeta;
      mentions?: PartyChatMentionMeta[];
    }
  ): Promise<{ message: PartyChatMessage }> {
    const res = await apiFetch(`/api/party-rooms/${encodeURIComponent(roomId)}/chat`, {
      method: 'POST',
      headers: buildHeaders(user.id),
      timeoutMs: 6000,
      body: JSON.stringify({
        userId: user.id,
        user: toUserPayload(user),
        text,
        ...(options?.replyTo ? { replyTo: options.replyTo } : {}),
        ...(options?.mentions && options.mentions.length > 0 ? { mentions: options.mentions } : {}),
      }),
    });
    return parseJsonOrThrow(res, 'Could not send message');
  },

  async editChatMessage(
    roomId: string,
    userId: string,
    messageId: string,
    text: string
  ): Promise<{ message: PartyChatMessage }> {
    const res = await apiFetch(
      `/api/party-rooms/${encodeURIComponent(roomId)}/chat/${encodeURIComponent(messageId)}`,
      {
        method: 'PATCH',
        headers: buildHeaders(userId),
        timeoutMs: 6000,
        body: JSON.stringify({ userId, text }),
      }
    );
    return parseJsonOrThrow(res, 'Could not edit comment');
  },

  async deleteChatMessage(
    roomId: string,
    userId: string,
    messageId: string
  ): Promise<{ messageId: string }> {
    const res = await apiFetch(
      `/api/party-rooms/${encodeURIComponent(roomId)}/chat/${encodeURIComponent(messageId)}`,
      {
        method: 'DELETE',
        headers: buildHeaders(userId),
        timeoutMs: 6000,
        body: JSON.stringify({ userId }),
      }
    );
    return parseJsonOrThrow(res, 'Could not delete comment');
  },

  async clearChatHistory(
    roomId: string,
    actorId: string
  ): Promise<{ systemMessage: PartyChatMessage }> {
    const res = await apiFetch(`/api/party-rooms/${encodeURIComponent(roomId)}/chat/clear`, {
      method: 'POST',
      headers: buildHeaders(actorId),
      timeoutMs: 6000,
      body: JSON.stringify({ userId: actorId }),
    });
    return parseJsonOrThrow(res, 'Could not clear chat history');
  },

  async syncHostModerators(
    hostId: string,
    moderators: HostModeratorRecord[]
  ): Promise<{ moderators: HostModeratorRecord[] }> {
    const res = await apiFetch('/api/party-rooms/moderators/sync', {
      method: 'POST',
      headers: buildHeaders(hostId),
      timeoutMs: 6000,
      body: JSON.stringify({ hostId, userId: hostId, moderators }),
    });
    return parseJsonOrThrow(res, 'Could not sync moderators');
  },

  async addRoomModerator(
    roomId: string,
    hostId: string,
    targetUser: Pick<UserProfile, 'id' | 'name' | 'username' | 'displayId' | 'avatar'>
  ): Promise<{ moderator: HostModeratorRecord; moderators: HostModeratorRecord[]; room: PartyRoomState }> {
    const res = await apiFetch(`/api/party-rooms/${encodeURIComponent(roomId)}/moderators/add`, {
      method: 'POST',
      headers: buildHeaders(hostId),
      timeoutMs: 6000,
      body: JSON.stringify({
        userId: hostId,
        targetUserId: targetUser.id,
        targetUser,
      }),
    });
    return parseJsonOrThrow(res, 'Could not assign moderator');
  },

  async removeRoomModerator(
    roomId: string,
    hostId: string,
    targetUserId: string
  ): Promise<{ moderators: HostModeratorRecord[]; room: PartyRoomState }> {
    const res = await apiFetch(`/api/party-rooms/${encodeURIComponent(roomId)}/moderators/remove`, {
      method: 'POST',
      headers: buildHeaders(hostId),
      timeoutMs: 6000,
      body: JSON.stringify({ userId: hostId, targetUserId }),
    });
    return parseJsonOrThrow(res, 'Could not remove moderator');
  },

  async kickParticipant(
    roomId: string,
    actorId: string,
    targetUser: Pick<UserProfile, 'id' | 'name' | 'avatar'>,
    durationType: RoomKickDuration
  ): Promise<{ kick: RoomKickRecord; room: PartyRoomState; participants: PartyParticipantRecord[] }> {
    const res = await apiFetch(`/api/party-rooms/${encodeURIComponent(roomId)}/kick`, {
      method: 'POST',
      headers: buildHeaders(actorId),
      timeoutMs: 6000,
      body: JSON.stringify({
        userId: actorId,
        targetUserId: targetUser.id,
        targetUser,
        durationType,
      }),
    });
    return parseJsonOrThrow(res, 'Could not kick user');
  },

  async unkickParticipant(
    roomId: string,
    actorId: string,
    targetUserId: string
  ): Promise<{ room: PartyRoomState }> {
    const res = await apiFetch(`/api/party-rooms/${encodeURIComponent(roomId)}/unkick`, {
      method: 'POST',
      headers: buildHeaders(actorId),
      timeoutMs: 6000,
      body: JSON.stringify({ userId: actorId, targetUserId }),
    });
    return parseJsonOrThrow(res, 'Could not lift kick');
  },

  async blockParticipantFromRoom(
    roomId: string,
    actorId: string,
    targetUser: Pick<UserProfile, 'id' | 'name' | 'avatar'>
  ): Promise<{ room: PartyRoomState; participants: PartyParticipantRecord[] }> {
    const res = await apiFetch(`/api/party-rooms/${encodeURIComponent(roomId)}/block`, {
      method: 'POST',
      headers: buildHeaders(actorId),
      timeoutMs: 6000,
      body: JSON.stringify({
        userId: actorId,
        targetUserId: targetUser.id,
        targetUser,
      }),
    });
    return parseJsonOrThrow(res, 'Could not block user');
  },

  async broadcastGift(
    roomId: string,
    params: {
      eventId: string;
      sender: UserProfile;
      recipients: UserProfile[];
      gift: GiftItem;
      quantity: number;
      comboCount?: number;
      comboGroupId?: string;
      comboSequence?: number;
    }
  ): Promise<{ giftEvent?: PartyGiftBroadcastEvent; duplicate?: boolean }> {
    const res = await apiFetch(`/api/party-rooms/${encodeURIComponent(roomId)}/gift`, {
      method: 'POST',
      headers: buildHeaders(params.sender.id),
      timeoutMs: 15000,
      retries: 2,
      body: JSON.stringify({
        eventId: params.eventId,
        userId: params.sender.id,
        sender: toUserPayload(params.sender),
        recipients: params.recipients.map((r) => ({ id: r.id, name: r.name, avatar: r.avatar || '' })),
        gift: params.gift,
        quantity: params.quantity,
        comboCount: params.comboCount || 1,
        comboGroupId: params.comboGroupId || undefined,
        comboSequence: params.comboSequence || params.comboCount || 1,
      }),
    });
    return parseJsonOrThrow(res, 'Could not broadcast gift');
  },

  async searchYouTube(query: string): Promise<YouTubeSearchResultItem[]> {
    const clean = query.trim();
    if (!clean) return [];
    const res = await apiFetch(
      `/api/party-rooms/youtube/search?q=${encodeURIComponent(clean)}`,
      {
        method: 'GET',
        timeoutMs: 9000,
      }
    );
    const data = await parseJsonOrThrow<{ items?: YouTubeSearchResultItem[] }>(
      res,
      'Could not search YouTube'
    );
    return Array.isArray(data.items) ? data.items : [];
  },

  async controlMusic(
    roomId: string,
    actorId: string,
    payload: PartyMusicControlPayload
  ): Promise<{ musicState: PartyMusicState; room: PartyRoomState }> {
    const res = await apiFetch(`/api/party-rooms/${encodeURIComponent(roomId)}/music`, {
      method: 'POST',
      headers: buildHeaders(actorId),
      timeoutMs: 7000,
      body: JSON.stringify({
        userId: actorId,
        ...payload,
      }),
    });
    return parseJsonOrThrow(res, 'Could not update room music');
  },

  /**
   * Subscribes to Firestore `party_rooms` snapshots (non-destructive) to merge with Express directory.
   */
  subscribeFirestorePartyRooms(onChange: (rooms: PartyRoomState[]) => void): () => void {
    if (!auth.currentUser) return () => {};
    try {
      const q = query(collection(db, 'party_rooms'));
      return onSnapshot(
        q,
        (snap) => {
          const list: PartyRoomState[] = [];
          snap.forEach((docSnap) => {
            const d = docSnap.data() as any;
            if (!d || d.status === 'closed' || d.isTestRoom) return;
            // Only keep fresh v2 rooms (prevents old stale docs from ghosting)
            if (d.roomSchemaVersion !== 2) return;
            list.push({
              ...d,
              id: docSnap.id,
            });
          });
          onChange(list);
        },
        () => {
          // Ignore snapshot errors silently; Express directory stays authoritative
        }
      );
    } catch {
      return () => {};
    }
  },
};

// ============================================================================
// REAL-TIME ROOM WEBSOCKET CLIENT
// ============================================================================
export interface PartyRoomSocketHandlers {
  onSyncState?: (payload: {
    room: PartyRoomState;
    participants: PartyParticipantRecord[];
    messages: PartyChatMessage[];
    stateVersion?: number;
  }) => void;
  onState?: (payload: {
    room: PartyRoomState;
    participants: PartyParticipantRecord[];
    stateVersion?: number;
  }) => void;
  onParticipantJoined?: (payload: {
    participant: PartyParticipantRecord;
    isFreshJoin?: boolean;
    isModerator?: boolean;
    joinMessage?: PartyChatMessage | null;
  }) => void;
  onParticipantLeft?: (payload: {
    userId: string;
    reason?: string;
    leaveMessage?: PartyChatMessage | null;
  }) => void;
  onChat?: (message: PartyChatMessage) => void;
  onChatUpdated?: (message: PartyChatMessage) => void;
  onChatDeleted?: (payload: { messageId: string; deletedBy?: string }) => void;
  onChatCleared?: (payload: { clearedBy?: string; systemMessage?: PartyChatMessage }) => void;
  onGift?: (event: PartyGiftBroadcastEvent) => void;
  onSpeaking?: (payload: { userId: string; speaking: boolean; level: number }) => void;
  onMicUpdated?: (payload: { userId: string; isMuted: boolean; hostMuted: boolean; byHost: boolean }) => void;
  onSeatInvite?: (invite: SeatInviteEntry) => void;
  onSeatInviteResult?: (payload: {
    accepted: boolean;
    userId: string;
    userName: string;
    seatIndex?: number;
  }) => void;
  onSeatRequest?: (request: SeatRequest) => void;
  onSeatRequestResult?: (payload: { accepted: boolean; seatIndex?: number }) => void;
  onSeatRemoved?: (payload: { targetUserId: string; reason?: string }) => void;
  onVipUpdated?: (payload: { vipSeat: UserProfile | null; previousVipUserId?: string | null }) => void;
  onLayoutUpdated?: (payload: { guestSeatCount: GuestSeatCount; relocatedCount?: number; room?: PartyRoomState }) => void;
  onMusicUpdated?: (musicState: PartyMusicState) => void;
  onModeratorsUpdated?: (payload: { moderatorIds: string[]; moderators: HostModeratorRecord[] }) => void;
  onKicked?: (payload: { reason: string; kick?: RoomKickRecord; blocked?: boolean }) => void;
  onSfuTrackPublished?: (payload: { userId: string; sessionId: string; trackName: string }) => void;
  onClosed?: (reason: string) => void;
  onSocketStatus?: (connected: boolean) => void;
}

const WS_HEARTBEAT_INTERVAL_MS = 10_000;
const WS_STALE_SOCKET_TIMEOUT_MS = 23_000;

export class PartyRoomSocketClient {
  private ws: WebSocket | null = null;
  private roomId: string;
  private userId: string;
  private handlers: PartyRoomSocketHandlers;
  private closedByCaller = false;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private lastServerActivityAt = Date.now();
  private lastSpeakingSentAt = 0;
  private lastSpeakingLevel = 0;
  private lifecycleBound = false;

  constructor(roomId: string, userId: string, handlers: PartyRoomSocketHandlers) {
    this.roomId = roomId;
    this.userId = userId;
    this.handlers = handlers;
    this.bindLifecycleListeners();
    this.connect();
  }

  private handleOnline = () => {
    if (this.closedByCaller) return;
    this.reconnectAttempts = 0;
    if (!this.ws || this.ws.readyState === WebSocket.CLOSED || this.ws.readyState === WebSocket.CLOSING) {
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      this.connect();
    } else if (this.ws.readyState === WebSocket.OPEN) {
      // Probe open socket immediately after Wi-Fi/cellular handoff; if stale, watchdog will recycle it
      this.sendHeartbeat();
    }
  };

  private handleVisibilityChange = () => {
    if (this.closedByCaller || typeof document === 'undefined' || document.visibilityState !== 'visible') {
      return;
    }
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      this.forceReconnect();
      return;
    }
    if (Date.now() - this.lastServerActivityAt > WS_STALE_SOCKET_TIMEOUT_MS) {
      this.forceReconnect();
      return;
    }
    // Re-subscribe to refresh authoritative room state & clear any server grace timers
    try {
      this.ws.send(
        JSON.stringify({
          type: 'subscribe_party_room',
          roomId: this.roomId,
          userId: this.userId,
        })
      );
      this.sendHeartbeat();
    } catch {
      this.forceReconnect();
    }
  };

  private bindLifecycleListeners() {
    if (this.lifecycleBound || typeof window === 'undefined') return;
    this.lifecycleBound = true;
    window.addEventListener('online', this.handleOnline);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  private unbindLifecycleListeners() {
    if (!this.lifecycleBound || typeof window === 'undefined') return;
    this.lifecycleBound = false;
    window.removeEventListener('online', this.handleOnline);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  public forceReconnect() {
    if (this.closedByCaller) return;
    this.stopHeartbeat();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      const oldWs = this.ws;
      this.ws = null;
      try {
        oldWs.onopen = null;
        oldWs.onclose = null;
        oldWs.onerror = null;
        oldWs.onmessage = null;
        oldWs.close();
      } catch {
        // ignore
      }
    }
    this.reconnectAttempts = 0;
    this.connect();
  }

  private connect() {
    if (this.closedByCaller) return;
    try {
      const ws = new WebSocket(getWsUrl('/ws'));
      this.ws = ws;

      ws.onopen = () => {
        if (this.closedByCaller || this.ws !== ws) {
          try {
            ws.close();
          } catch {
            // ignore
          }
          return;
        }
        if (ws.readyState !== WebSocket.OPEN) return;
        this.reconnectAttempts = 0;
        this.lastServerActivityAt = Date.now();
        this.handlers.onSocketStatus?.(true);
        try {
          ws.send(JSON.stringify({ type: 'auth', userId: this.userId }));
          ws.send(
            JSON.stringify({
              type: 'subscribe_party_room',
              roomId: this.roomId,
              userId: this.userId,
            })
          );
        } catch {
          // ignore transient socket state errors
        }
        this.startHeartbeat();
      };

      ws.onmessage = (evt) => {
        if (this.closedByCaller || this.ws !== ws) return;
        this.lastServerActivityAt = Date.now();
        try {
          const parsed = JSON.parse(String(evt.data || '{}'));
          const event = parsed.event;
          const payload = parsed.payload;
          if (!event || !payload) return;
          if (event === 'party:heartbeat_ack' || event === 'pong') return;
          if (payload.roomId && payload.roomId !== this.roomId) return;

          switch (event) {
            case 'party:sync_state':
              this.handlers.onSyncState?.(payload);
              break;
            case 'party:state':
              this.handlers.onState?.(payload);
              break;
            case 'party:participant_joined':
              if (payload.participant) this.handlers.onParticipantJoined?.(payload);
              break;
            case 'party:participant_left':
              this.handlers.onParticipantLeft?.(payload);
              break;
            case 'party:chat':
              if (payload.message) this.handlers.onChat?.(payload.message);
              break;
            case 'party:chat_updated':
              if (payload.message) this.handlers.onChatUpdated?.(payload.message);
              break;
            case 'party:chat_deleted':
              if (payload.messageId) this.handlers.onChatDeleted?.(payload);
              break;
            case 'party:chat_cleared':
              this.handlers.onChatCleared?.(payload);
              break;
            case 'party:gift':
              this.handlers.onGift?.(payload);
              break;
            case 'party:speaking':
              this.handlers.onSpeaking?.(payload);
              break;
            case 'party:mic_updated':
              this.handlers.onMicUpdated?.(payload);
              break;
            case 'party:seat_invite':
              if (payload.invite) this.handlers.onSeatInvite?.(payload.invite);
              break;
            case 'party:seat_invite_result':
              this.handlers.onSeatInviteResult?.(payload);
              break;
            case 'party:seat_request':
              if (payload.request) this.handlers.onSeatRequest?.(payload.request);
              break;
            case 'party:seat_request_result':
              this.handlers.onSeatRequestResult?.(payload);
              break;
            case 'party:seat_removed':
              this.handlers.onSeatRemoved?.(payload);
              break;
            case 'party:vip_updated':
              this.handlers.onVipUpdated?.(payload);
              break;
            case 'party:layout_updated':
              this.handlers.onLayoutUpdated?.(payload);
              break;
            case 'party:music_updated':
              if (payload.musicState) this.handlers.onMusicUpdated?.(payload.musicState);
              break;
            case 'party:moderators_updated':
              this.handlers.onModeratorsUpdated?.(payload);
              break;
            case 'party:kicked':
              this.handlers.onKicked?.(payload);
              break;
            case 'party:sfu_track_published':
              this.handlers.onSfuTrackPublished?.(payload);
              break;
            case 'party:closed':
              this.handlers.onClosed?.(payload.reason || 'Party room closed.');
              break;
          }
        } catch {
          // ignore malformed WS frames
        }
      };

      ws.onclose = () => {
        this.stopHeartbeat();
        if (this.ws === ws) this.ws = null;
        this.handlers.onSocketStatus?.(false);
        if (!this.closedByCaller) {
          this.scheduleReconnect();
        }
      };

      ws.onerror = () => {
        // Handled cleanly by onclose
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private sendHeartbeat() {
    if (this.ws?.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(
          JSON.stringify({
            type: 'party:heartbeat',
            roomId: this.roomId,
            userId: this.userId,
          })
        );
      } catch {
        this.forceReconnect();
      }
    }
  }

  private startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (this.closedByCaller) return;
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        this.forceReconnect();
        return;
      }
      // Detect half-open silent TCP sockets on mobile Wi-Fi <-> 4G/5G switches before the 45s grace expires
      if (Date.now() - this.lastServerActivityAt > WS_STALE_SOCKET_TIMEOUT_MS) {
        this.forceReconnect();
        return;
      }
      this.sendHeartbeat();
    }, WS_HEARTBEAT_INTERVAL_MS);
  }

  private stopHeartbeat() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private scheduleReconnect() {
    if (this.closedByCaller || this.reconnectTimer) return;
    this.reconnectAttempts += 1;
    const baseDelay = Math.min(5000, 400 * Math.pow(1.55, Math.min(this.reconnectAttempts, 6)));
    const jitter = Math.floor(Math.random() * 250);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, baseDelay + jitter);
  }

  public sendSpeakingLevel(level: number) {
    const rawLevel = Math.round(Math.max(0, Math.min(100, level)));
    // Clean noise-gate floor so ambient mic hiss never sends unnecessary WebSocket traffic
    const cleanLevel = rawLevel <= 5 ? 0 : rawLevel;
    const now = Date.now();
    const isSilenceDrop = cleanLevel === 0 && this.lastSpeakingLevel > 0;
    const isSpeechStart = cleanLevel > 5 && this.lastSpeakingLevel <= 5;
    const minIntervalMs = isLowBandwidthNetwork() ? 420 : 220;
    if (!isSilenceDrop && !isSpeechStart) {
      if (now - this.lastSpeakingSentAt < minIntervalMs) return;
      if (Math.abs(cleanLevel - this.lastSpeakingLevel) < 8) return;
    }
    if (cleanLevel === 0 && this.lastSpeakingLevel === 0) return;
    this.lastSpeakingSentAt = now;
    this.lastSpeakingLevel = cleanLevel;
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'party:speaking',
          roomId: this.roomId,
          userId: this.userId,
          level: cleanLevel,
        })
      );
    }
  }

  public notifySfuTrackPublished(sessionId: string, trackName: string) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'party:sfu_track_published',
          roomId: this.roomId,
          userId: this.userId,
          sessionId,
          trackName,
        })
      );
    }
  }

  public disconnect() {
    this.closedByCaller = true;
    this.unbindLifecycleListeners();
    this.stopHeartbeat();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'unsubscribe_party_room', roomId: this.roomId }));
        }
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }
}

/**
 * Lightweight global directory WebSocket subscriber so Party Cards on Home / Rooms
 * appear and disappear instantaneously when hosts start or close rooms.
 */
export function subscribePartyDirectorySocket(
  onDirectoryEvent: (evt: { roomId: string; action: 'created' | 'updated' | 'closed'; room: PartyRoomState | null }) => void
): () => void {
  let ws: WebSocket | null = null;
  let closed = false;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;

  const connect = () => {
    if (closed) return;
    try {
      ws = new WebSocket(getWsUrl('/ws'));
      ws.onmessage = (e) => {
        try {
          const parsed = JSON.parse(String(e.data || '{}'));
          if (parsed.event === 'party:directory_updated' && parsed.payload?.roomId) {
            onDirectoryEvent(parsed.payload);
          }
        } catch {
          // ignore
        }
      };
      ws.onclose = () => {
        ws = null;
        if (!closed) {
          retryTimer = setTimeout(connect, 3000);
        }
      };
      ws.onerror = () => {};
    } catch {
      if (!closed) retryTimer = setTimeout(connect, 4000);
    }
  };

  connect();

  return () => {
    closed = true;
    if (retryTimer) clearTimeout(retryTimer);
    try {
      ws?.close();
    } catch {
      // ignore
    }
    ws = null;
  };
}
