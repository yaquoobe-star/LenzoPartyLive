/**
 * Lenzo Party — Server-Authoritative Party Room Engine
 *
 * Production-hardened Party Room backend with Dynamic Guest Seat Management:
 *
 * 1. Separate Host + VIP + Dynamic Guest Seats (4 / 8 / 12 / 16):
 *    - Host card is permanently fixed for the room owner.
 *    - VIP card is dedicated to the assigned VIP user (full speaker RTC privileges).
 *    - Guest Seats are an independent 4-column grid of 4, 8, 12, or 16 seats (`guestSeats[0..N-1]`).
 * 2. Non-Destructive Dynamic Layout Switching:
 *    - Only Host or verified Admin may change Guest Seat layout (`POST /:roomId/seat-layout`).
 *    - NEVER automatically removes a guest when shrinking capacity; returns `409 SEAT_CAPACITY_CONFLICT`
 *      with occupied guest details so the Host resolves excess occupants first.
 *    - Never interrupts Agora or Cloudflare SFU audio sessions during layout changes or seat moves.
 * 3. Strict Server-Side Authorization & RTC Role Enforcement:
 *    - Host, VIP, and Seated Guests receive publish-capable grants (`host` / `speaker`).
 *    - Listeners ALWAYS receive subscribe-only grants (`audience`).
 * 4. Full Host Management Suite:
 *    - Mute All non-host speakers, per-speaker mute/unmute, lock/unlock seats, move guests between
 *      seats, assign/clear VIP, invite listeners, approve/decline requests, and room settings.
 */

import crypto from 'crypto';
import express, { Request, Response } from 'express';
import {
  buildSeatMetadataMap,
  getRequiredLevelForGuestSeats,
  isGuestSeatLayoutUnlocked,
  isValidGuestSeatCount,
  normalizeGuestSeatCount,
  type GuestSeatCount,
} from '../src/utils/partySeatRules';
import { buildPartyAgoraChannelName } from '../src/utils/agoraChannel';
import type { RtcEngineId, RtcRoomBinding } from '../src/shared/rtcEngineTypes';

export interface PartyAuthenticatedRequest extends Request {
  firebaseUser?: {
    uid: string;
    email?: string;
    name?: string;
    picture?: string;
  } | null;
}

export interface PartyUserSnapshot {
  id: string;
  name: string;
  username?: string;
  avatar: string;
  level: number;
  vipLevel?: number;
  superVipLevel?: number;
  isVIP?: boolean;
  isSuperVIP?: boolean;
  isVerified?: boolean;
  verificationTier?: 'none' | 'blue' | 'gold';
  displayId?: string;
  equippedVipFrame?: number;
  equippedSuperVipFrame?: number;
  activeFrameType?: 'none' | 'vip' | 'super_vip';
}

export type PartyParticipantRole = 'host' | 'vip' | 'guest' | 'listener';

export interface PartyParticipantRecord {
  user: PartyUserSnapshot;
  role: PartyParticipantRole;
  seatIndex: number | null; // 0..guestSeatCount-1 for guests; null for host/vip/listener
  isVipSeat: boolean;
  isMuted: boolean;
  hostMuted: boolean;
  joinedAt: number;
  lastSeen: number;
  connectionState: 'connecting' | 'connected' | 'reconnecting';
  /** True when user entered via Ghost ID Private Mode (hidden from audience list & silent join/leave) */
  isGhostHidden?: boolean;
}

export type SeatFlowStatus = 'pending' | 'accepted' | 'rejected' | 'expired' | 'cancelled';

export interface PartySeatRequestRecord {
  id: string;
  user: PartyUserSnapshot;
  seatIndex: number;
  requestedAt: number;
  status: SeatFlowStatus;
  resolvedAt?: number;
  resolvedByName?: string;
  assignedSeatIndex?: number;
}

export interface PartySeatInviteRecord {
  id: string;
  seatIndex: number;
  toUserId: string;
  toUserName?: string;
  toUserAvatar?: string;
  fromHost: PartyUserSnapshot;
  createdAt: number;
  expiresAt: number;
  status: SeatFlowStatus;
  resolvedAt?: number;
  assignedSeatIndex?: number;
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

export interface PartyChatMessageRecord {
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

export type ServerKickDuration = 'session' | '24h' | '7d' | '15d';

export interface ServerRoomKickRecord {
  id: string;
  roomId: string;
  roomTitle: string;
  hostId: string;
  targetUserId: string;
  targetUserName: string;
  targetUserAvatar?: string;
  durationType: ServerKickDuration;
  kickedBy: string;
  kickedByName: string;
  kickedAt: number;
  expiresAt: number | null;
}

export interface ServerHostModeratorRecord {
  id: string;
  hostId: string;
  moderatorUserId: string;
  moderatorName: string;
  moderatorUsername?: string;
  moderatorDisplayId?: string;
  moderatorAvatar?: string;
  assignedByName?: string;
  assignedAt: number;
}

export interface PartyRtcCredentials {
  engine: RtcEngineId;
  provider: 'agora' | 'cloudflare_sfu';
  role: 'host' | 'speaker' | 'audience';
  canPublish: boolean;
  roomId: string;
  channelName: string;
  uid: string;
  // Agora fields
  appId?: string;
  token?: string | null;
  tokenRequired?: boolean;
  configured?: boolean;
  // Cloudflare SFU fields
  rtcSessionToken?: string;
  iceServers?: Array<{ urls: string | string[]; username?: string; credential?: string }>;
  expiresAt?: number | null;
}

export interface ServerPartyMusicTrackMeta {
  id: string;
  title: string;
  artist?: string;
  sourceType: 'youtube';
  durationSec: number;
  youtubeVideoId: string;
  thumbnailUrl?: string;
}

export interface ServerPartyMusicState {
  roomId: string;
  hostId: string;
  status: 'idle' | 'playing' | 'paused' | 'stopped';
  activeTrack: ServerPartyMusicTrackMeta | null;
  queue: ServerPartyMusicTrackMeta[];
  currentIndex: number;
  positionSec: number;
  volume: number;
  updatedAt: number;
  serverTime?: number;
  updatedBy: string;
  audioTransport: 'youtube_sync' | 'none';
}

export interface YouTubeSearchItem {
  videoId: string;
  title: string;
  artist: string;
  durationSec: number;
  durationLabel: string;
  thumbnailUrl: string;
}

interface InternalPartyRoom {
  id: string;
  roomCode: string;
  title: string;
  category: 'Party' | 'Music' | 'Game' | 'Chat' | 'Friendship' | 'Trending' | 'Love' | 'Dance';
  announcement: string;
  coverImage: string;
  themeId: string;
  customBackgroundImage: string;
  seatDesign: 'star' | 'mic_square' | 'mic_round' | 'throne' | 'crystal' | 'cyber';
  iconType: 'mic' | 'game' | 'heart' | 'chat' | 'lips' | 'music' | 'dance';
  roomType: 'public' | 'private';
  guestSeatCount: GuestSeatCount;
  allowJoin: boolean; // true = open seats, false = request to join
  isLocked: boolean;
  allMuted: boolean;
  host: PartyUserSnapshot;
  vipSeat: PartyUserSnapshot | null;
  guestSeats: (PartyUserSnapshot | null)[];
  lockedSeatIndices: Set<number>; // 0..guestSeatCount-1
  selfMutedUserIds: Set<string>;
  hostMutedUserIds: Set<string>;
  participants: Map<string, PartyParticipantRecord>;
  seatRequests: PartySeatRequestRecord[];
  seatInvites: PartySeatInviteRecord[];
  seatRequestHistory: PartySeatRequestRecord[];
  seatInviteHistory: PartySeatInviteRecord[];
  recentActivityByUser: Map<string, { type: 'join' | 'leave'; at: number }>;
  seatCoinsReceived: Record<string, number>;
  messages: PartyChatMessageRecord[];
  giftEventIds: Map<string, number>;
  musicState: ServerPartyMusicState;
  rtcEngine: RtcEngineId;
  agoraChannelName: string;
  status: 'active' | 'empty' | 'closed';
  hostPresent: boolean;
  hostLastSeen: number;
  createdAt: number;
  updatedAt: number;
  emptySince: number | null;
  closesAt: number | null;
  likesCount: number;
  isTestRoom: boolean;
  stateVersion: number;
  directoryBroadcastTimer: ReturnType<typeof setTimeout> | null;
  disconnectTimers: Map<string, ReturnType<typeof setTimeout>>;
}

export interface PartyRoomEngineDeps {
  isVerifiedAdmin: (req: any) => boolean;
  isProtectedPlatformStaff?: (userId: string) => boolean;
  isGhostUser?: (userId: string) => boolean;
  isGhostSilentMode?: (userId: string) => boolean;
  isUserBlockedBy: (hostId: string, userId: string) => boolean;
  broadcastToRoom: (roomId: string, event: string, payload: any) => void;
  broadcastToUser: (userId: string, event: string, payload: any) => void;
  broadcastToUserInRoom: (userId: string, roomId: string, event: string, payload: any) => void;
  broadcastAll: (event: string, payload: any) => void;
  hasOtherSocketInRoom: (userId: string, roomId: string, excludeWs?: any) => boolean;
  mintAgoraRtcToken: (
    channelName: string,
    uid: string,
    role: 'broadcaster' | 'audience',
    expireSeconds?: number
  ) => {
    configured: boolean;
    tokenRequired: boolean;
    token: string | null;
    appId: string;
    channelName: string;
    uid: string;
    role: 'broadcaster' | 'audience';
    expiresAt: number | null;
    serverTime: number;
    reason?: string;
  };
  getRtcEngineController: () => {
    ensureRoomBinding: (params: {
      roomId: string;
      roomKind: 'party' | 'live' | 'test';
      hostId: string;
      isTestRoom?: boolean;
      requestedEngine?: RtcEngineId;
      isAdmin?: boolean;
    }) => RtcRoomBinding;
    recordParticipantJoin: (roomId: string, userId: string, engine?: RtcEngineId) => void;
    recordParticipantLeave: (roomId: string, userId: string) => void;
    clearUserTracksInRoom: (roomId: string, userId: string, keepSessionId?: string) => void;
    markRoomEnded: (roomId: string) => void;
    issueSignedRoomToken: (payload: {
      roomId: string;
      userId: string;
      role: 'host' | 'speaker' | 'audience';
      engine: RtcEngineId;
      isTestRoom: boolean;
    }) => { token: string; expiresAt: number };
    buildIceServersForClient: () => Promise<
      Array<{ urls: string | string[]; username?: string; credential?: string }>
    >;
    isCloudflareConfigured: () => boolean;
  } | null;
  recordGiftRankingMetric?: (params: {
    roomId: string;
    host: PartyUserSnapshot;
    totalCoins: number;
    senderId: string;
  }) => void;
}

const ALLOWED_CATEGORIES = new Set([
  'Party',
  'Music',
  'Game',
  'Chat',
  'Friendship',
  'Trending',
  'Love',
  'Dance',
]);

const ALLOWED_ICONS = new Set(['mic', 'game', 'heart', 'chat', 'lips', 'music', 'dance']);

const MAX_CHAT_HISTORY = 120;
const GIFT_IDEMPOTENCY_TTL_MS = 120_000;
const INVITE_TTL_MS = 90_000;
const EMPTY_ROOM_CLEANUP_MS = 45_000;
const HOST_DISCONNECT_GRACE_MS = 45_000;
const PARTICIPANT_DISCONNECT_GRACE_MS = 45_000;
const STALE_PARTICIPANT_MS = 90_000;
const DIRECTORY_UPDATE_COALESCE_MS = 450;
const CHAT_RATE_WINDOW_MS = 5_000;
const CHAT_RATE_MAX = 8;

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function sanitizeSafeUrl(raw: unknown, maxLen = 180_000): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > maxLen) return '';
  if (/^(javascript:|vbscript:|file:)/i.test(trimmed)) return '';
  return trimmed;
}

function sanitizeUserSnapshot(raw: any, enforcedId: string): PartyUserSnapshot {
  const safeId = sanitizeText(enforcedId, 128) || 'user';
  const name = sanitizeText(raw?.name || raw?.fullName || raw?.username, 60) || 'Guest';
  const username =
    sanitizeText(raw?.username, 40) ||
    `@${name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16) || 'user'}`;
  const avatar = sanitizeSafeUrl(raw?.avatar || raw?.profileImage || '');
  const level = Math.max(0, Math.min(100, Math.floor(Number(raw?.level || 1) || 1)));
  const vipLevel = Math.max(0, Math.min(12, Math.floor(Number(raw?.vipLevel || 0) || 0)));
  const superVipLevel = Math.max(0, Math.min(6, Math.floor(Number(raw?.superVipLevel || 0) || 0)));

  return {
    id: safeId,
    name,
    username,
    avatar,
    level,
    vipLevel,
    superVipLevel,
    isVIP: Boolean(raw?.isVIP || vipLevel > 0),
    isSuperVIP: Boolean(raw?.isSuperVIP || superVipLevel > 0),
    isVerified: Boolean(raw?.isVerified),
    verificationTier:
      raw?.verificationTier === 'gold' || raw?.verificationTier === 'blue' ? raw.verificationTier : 'none',
    displayId: sanitizeText(raw?.displayId, 32) || undefined,
    equippedVipFrame: Math.max(0, Math.min(12, Math.floor(Number(raw?.equippedVipFrame || 0) || 0))),
    equippedSuperVipFrame: Math.max(0, Math.min(6, Math.floor(Number(raw?.equippedSuperVipFrame || 0) || 0))),
    activeFrameType:
      raw?.activeFrameType === 'vip' || raw?.activeFrameType === 'super_vip' ? raw.activeFrameType : 'none',
  };
}

function generateRoomCode(): string {
  const num = crypto.randomInt(100000, 999999);
  return `LP-${num}`;
}

function formatParticipantCount(count: number): string {
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return String(Math.max(0, count));
}

const MAX_HOST_MODERATORS = 10;

const KICK_DURATION_MS: Record<ServerKickDuration, number | null> = {
  session: null,
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '15d': 15 * 24 * 60 * 60 * 1000,
};

const KICK_DURATION_LABEL: Record<ServerKickDuration, string> = {
  session: 'this stream',
  '24h': '24 Hours',
  '7d': '7 Days',
  '15d': '15 Days',
};

function formatRemainingServerKick(kick: ServerRoomKickRecord, now = Date.now()): string {
  if (kick.durationType === 'session' || typeof kick.expiresAt !== 'number') {
    return 'You can rejoin in the host’s next stream.';
  }
  const diffMs = Math.max(0, kick.expiresAt - now);
  const totalMins = Math.ceil(diffMs / 60000);
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  if (days > 0) return `${days}d ${hours}h remaining.`;
  if (hours > 0) return `${hours}h ${mins}m remaining.`;
  return `${Math.max(1, mins)}m remaining.`;
}

export function createPartyRoomEngine(deps: PartyRoomEngineDeps) {
  const rooms = new Map<string, InternalPartyRoom>();
  const channelToRoomId = new Map<string, string>();
  const chatRateWindows = new Map<string, number[]>();
  // Permanent per-host moderators (keyed by hostId -> Map<moderatorUserId, ServerHostModeratorRecord>)
  const hostModerators = new Map<string, Map<string, ServerHostModeratorRecord>>();
  // Session kicks (keyed by `${roomId}:${targetUserId}`) — lifted automatically on host's next stream
  const sessionRoomKicks = new Map<string, ServerRoomKickRecord>();
  // Timed kicks 24h / 7d / 15d (keyed by `${hostId}:${targetUserId}`) — persist across host's streams until expiresAt
  const hostTimedKicks = new Map<string, ServerRoomKickRecord>();
  // Room-level host blocks (keyed by hostId -> Set<blockedUserId>)
  const hostRoomBlocks = new Map<string, Set<string>>();

  function getHostModeratorsMap(hostId: string): Map<string, ServerHostModeratorRecord> {
    let m = hostModerators.get(hostId);
    if (!m) {
      m = new Map<string, ServerHostModeratorRecord>();
      hostModerators.set(hostId, m);
    }
    return m;
  }

  function isHostModerator(hostId: string, userId: string): boolean {
    if (!hostId || !userId || hostId === userId) return false;
    return getHostModeratorsMap(hostId).has(userId);
  }

  function getHostModeratorsList(hostId: string): ServerHostModeratorRecord[] {
    return Array.from(getHostModeratorsMap(hostId).values()).sort((a, b) => b.assignedAt - a.assignedAt);
  }

  function isUserBlockedFromHostRooms(hostId: string, userId: string): boolean {
    if (!hostId || !userId || hostId === userId) return false;
    if (deps.isUserBlockedBy(hostId, userId)) return true;
    return Boolean(hostRoomBlocks.get(hostId)?.has(userId));
  }

  function getActiveKick(room: InternalPartyRoom, userId: string, now = Date.now()): ServerRoomKickRecord | null {
    if (!userId || userId === room.host.id) return null;
    const sessionKey = `${room.id}:${userId}`;
    const sKick = sessionRoomKicks.get(sessionKey);
    if (sKick) return sKick;
    const timedKey = `${room.host.id}:${userId}`;
    const tKick = hostTimedKicks.get(timedKey);
    if (tKick) {
      if (typeof tKick.expiresAt === 'number' && tKick.expiresAt > now) {
        return tKick;
      }
      hostTimedKicks.delete(timedKey);
    }
    return null;
  }

  function getActiveKicksForRoom(room: InternalPartyRoom, now = Date.now()): ServerRoomKickRecord[] {
    const out: ServerRoomKickRecord[] = [];
    const seen = new Set<string>();
    for (const [k, rec] of Array.from(hostTimedKicks.entries())) {
      if (rec.hostId !== room.host.id) continue;
      if (typeof rec.expiresAt === 'number' && rec.expiresAt <= now) {
        hostTimedKicks.delete(k);
        continue;
      }
      if (!seen.has(rec.targetUserId)) {
        seen.add(rec.targetUserId);
        out.push(rec);
      }
    }
    for (const rec of sessionRoomKicks.values()) {
      if (rec.roomId !== room.id) continue;
      if (!seen.has(rec.targetUserId)) {
        seen.add(rec.targetUserId);
        out.push(rec);
      }
    }
    return out.sort((a, b) => b.kickedAt - a.kickedAt);
  }

  function resolveActorId(req: PartyAuthenticatedRequest): string {
    if (req.firebaseUser?.uid) {
      return req.firebaseUser.uid;
    }
    const headerUid = sanitizeText(req.headers['x-user-id'], 128);
    if (headerUid) return headerUid;
    const bodyUid = sanitizeText(req.body?.userId || req.body?.host?.id || req.body?.user?.id, 128);
    if (bodyUid) return bodyUid;
    return sanitizeText(req.query?.userId, 128);
  }

  function isHostOrAdmin(room: InternalPartyRoom, actorId: string, req: PartyAuthenticatedRequest): boolean {
    if (!actorId) return false;
    return actorId === room.host.id || deps.isVerifiedAdmin(req);
  }

  function canManageRoom(room: InternalPartyRoom, actorId: string, req: PartyAuthenticatedRequest): boolean {
    if (!actorId) return false;
    return actorId === room.host.id || isHostModerator(room.host.id, actorId) || deps.isVerifiedAdmin(req);
  }

  function canModerateTarget(
    room: InternalPartyRoom,
    actorId: string,
    targetUserId: string,
    req: PartyAuthenticatedRequest
  ): { allowed: boolean; error?: string } {
    if (!targetUserId) return { allowed: false, error: 'Target user is required.' };
    if (targetUserId === room.host.id) {
      return { allowed: false, error: 'The room Host cannot be kicked, blocked, or removed.' };
    }
    if (deps.isProtectedPlatformStaff?.(targetUserId)) {
      return { allowed: false, error: 'This account is protected and cannot be kicked or blocked.' };
    }
    if (targetUserId === actorId) {
      return { allowed: false, error: 'You cannot perform this moderation action on yourself.' };
    }
    if (!canManageRoom(room, actorId, req)) {
      return { allowed: false, error: 'Only the Host or a Moderator can perform this action.' };
    }
    const actorIsHostOrAdmin = isHostOrAdmin(room, actorId, req);
    if (!actorIsHostOrAdmin && isHostModerator(room.host.id, targetUserId)) {
      return { allowed: false, error: 'Moderators cannot moderate other Moderators.' };
    }
    return { allowed: true };
  }

  function findGuestSeatIndex(room: InternalPartyRoom, userId: string): number {
    return room.guestSeats.findIndex((s) => s?.id === userId);
  }

  function isVipOccupant(room: InternalPartyRoom, userId: string): boolean {
    return Boolean(room.vipSeat && room.vipSeat.id === userId);
  }

  function isSeatedSpeaker(room: InternalPartyRoom, userId: string): boolean {
    return (
      userId === room.host.id ||
      isVipOccupant(room, userId) ||
      findGuestSeatIndex(room, userId) >= 0
    );
  }

  function computeAuthoritativeRole(room: InternalPartyRoom, userId: string): PartyParticipantRole {
    if (userId === room.host.id) return 'host';
    if (isVipOccupant(room, userId)) return 'vip';
    if (findGuestSeatIndex(room, userId) >= 0) return 'guest';
    return 'listener';
  }

  function resolveAuthoritativeRtcRole(roomId: string, userId: string): 'host' | 'speaker' | 'audience' | null {
    const directRoom =
      rooms.get(roomId) ||
      (channelToRoomId.has(roomId) ? rooms.get(channelToRoomId.get(roomId)!) : undefined);
    if (!directRoom || directRoom.status === 'closed') return null;
    if (userId === directRoom.host.id) return 'host';
    if (isVipOccupant(directRoom, userId) || findGuestSeatIndex(directRoom, userId) >= 0) {
      return 'speaker';
    }
    return 'audience';
  }

  function computeMutedGuestSeatIndices(room: InternalPartyRoom): number[] {
    const out: number[] = [];
    for (let i = 0; i < room.guestSeats.length; i++) {
      const occ = room.guestSeats[i];
      if (!occ) continue;
      if (room.selfMutedUserIds.has(occ.id) || room.hostMutedUserIds.has(occ.id)) {
        out.push(i);
      }
    }
    return out;
  }

  function getOccupiedGuestsList(room: InternalPartyRoom) {
    const occupied: Array<{ seatIndex: number; seatNumber: number; user: PartyUserSnapshot }> = [];
    for (let i = 0; i < room.guestSeats.length; i++) {
      const u = room.guestSeats[i];
      if (u) {
        occupied.push({ seatIndex: i, seatNumber: i + 1, user: u });
      }
    }
    return occupied;
  }

  function getAllNonHostSpeakerIds(room: InternalPartyRoom): string[] {
    const ids = new Set<string>();
    if (room.vipSeat?.id && room.vipSeat.id !== room.host.id) {
      ids.add(room.vipSeat.id);
    }
    for (const g of room.guestSeats) {
      if (g?.id && g.id !== room.host.id) {
        ids.add(g.id);
      }
    }
    return Array.from(ids);
  }

  function findFirstOpenGuestSeatIndex(room: InternalPartyRoom): number {
    for (let i = 0; i < room.guestSeatCount; i++) {
      if (!room.guestSeats[i] && !room.lockedSeatIndices.has(i)) {
        return i;
      }
    }
    return -1;
  }

  function clearUserFromGuestSeats(room: InternalPartyRoom, userId: string): boolean {
    let changed = false;
    for (let i = 0; i < room.guestSeats.length; i++) {
      if (room.guestSeats[i]?.id === userId) {
        room.guestSeats[i] = null;
        changed = true;
      }
    }
    return changed;
  }

  function syncParticipantRoles(room: InternalPartyRoom) {
    for (const [uid, p] of room.participants.entries()) {
      const guestIdx = findGuestSeatIndex(room, uid);
      const isVip = isVipOccupant(room, uid);
      p.seatIndex = guestIdx >= 0 ? guestIdx : null;
      p.isVipSeat = isVip;
      p.role = uid === room.host.id ? 'host' : isVip ? 'vip' : guestIdx >= 0 ? 'guest' : 'listener';
      p.hostMuted = room.hostMutedUserIds.has(uid);
      p.isMuted = p.role === 'listener' ? true : p.hostMuted || room.selfMutedUserIds.has(uid);
    }
  }

  const MAX_SEAT_FLOW_HISTORY = 25;

  function pushSeatRequestHistory(room: InternalPartyRoom, record: PartySeatRequestRecord) {
    room.seatRequestHistory = [
      record,
      ...room.seatRequestHistory.filter((item) => item.id !== record.id),
    ].slice(0, MAX_SEAT_FLOW_HISTORY);
  }

  function pushSeatInviteHistory(room: InternalPartyRoom, record: PartySeatInviteRecord) {
    room.seatInviteHistory = [
      record,
      ...room.seatInviteHistory.filter((item) => item.id !== record.id),
    ].slice(0, MAX_SEAT_FLOW_HISTORY);
  }

  function broadcastToManagers(room: InternalPartyRoom, event: string, payload: any) {
    const recipientIds = new Set<string>([room.host.id]);
    const mods = getHostModeratorsMap(room.host.id);
    for (const modId of mods.keys()) {
      if (room.participants.has(modId)) {
        recipientIds.add(modId);
      }
    }
    for (const uid of recipientIds) {
      deps.broadcastToUserInRoom(uid, room.id, event, payload);
    }
  }

  function pruneExpiredInvites(room: InternalPartyRoom): boolean {
    const now = Date.now();
    let changed = false;
    const active: PartySeatInviteRecord[] = [];
    for (const inv of room.seatInvites) {
      if (inv.expiresAt > now) {
        active.push(inv);
      } else {
        changed = true;
        pushSeatInviteHistory(room, {
          ...inv,
          status: 'expired',
          resolvedAt: now,
        });
      }
    }
    if (changed) {
      room.seatInvites = active;
      room.updatedAt = now;
    }
    return changed;
  }

  /**
   * Builds a backward-compatible `seats` array of length `guestSeatCount` (4|8|12|16)
   * so external Party Cards (`HDLiveRoomCard.tsx`) and Firestore mirror continue showing
   * Host DP (index 0, gold ring), VIP DP, and seated Guests accurately without any schema changes.
   */
  function buildCardPreviewSeats(room: InternalPartyRoom): (PartyUserSnapshot | null)[] {
    const preview: (PartyUserSnapshot | null)[] = Array(room.guestSeatCount).fill(null);
    const seen = new Set<string>();
    let cursor = 0;

    if (room.hostPresent && room.host) {
      preview[cursor++] = room.host;
      seen.add(room.host.id);
    }
    if (room.vipSeat && !seen.has(room.vipSeat.id) && cursor < room.guestSeatCount) {
      preview[cursor++] = room.vipSeat;
      seen.add(room.vipSeat.id);
    }
    for (const guest of room.guestSeats) {
      if (guest && !seen.has(guest.id) && cursor < room.guestSeatCount) {
        preview[cursor++] = guest;
        seen.add(guest.id);
      }
    }
    return preview;
  }

  // ============================================================================
  // YOUTUBE MUSIC SEARCH & SYNCHRONIZED PLAYBACK HELPERS
  // ============================================================================
  const ytSearchCache = new Map<string, { items: YouTubeSearchItem[]; expiresAt: number }>();

  function extractYouTubeVideoId(input: unknown): string | null {
    if (typeof input !== 'string') return null;
    const trimmed = input.trim();
    if (!trimmed) return null;
    if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
    try {
      const normalizedUrl = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      const u = new URL(normalizedUrl);
      const host = u.hostname.replace(/^www\./i, '').toLowerCase();
      if (host === 'youtu.be') {
        const id = u.pathname.replace(/^\/+/, '').split('/')[0];
        if (/^[a-zA-Z0-9_-]{11}$/.test(id)) return id;
      }
      if (
        host === 'youtube.com' ||
        host === 'm.youtube.com' ||
        host === 'music.youtube.com' ||
        host === 'youtube-nocookie.com'
      ) {
        const vParam = u.searchParams.get('v');
        if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) return vParam;
        const parts = u.pathname.split('/').filter(Boolean);
        if (
          parts.length >= 2 &&
          ['shorts', 'embed', 'live', 'v'].includes(parts[0].toLowerCase()) &&
          /^[a-zA-Z0-9_-]{11}$/.test(parts[1])
        ) {
          return parts[1];
        }
      }
    } catch {
      // Not a URL — treat as search text
    }
    return null;
  }

  function parseDurationLabelToSec(label: unknown): number {
    if (typeof label !== 'string') return 0;
    const parts = label
      .trim()
      .split(':')
      .map((p) => Number(p.replace(/[^0-9]/g, '')));
    if (parts.some((n) => !Number.isFinite(n))) return 0;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return 0;
  }

  function formatDurationLabel(sec: number): string {
    if (!Number.isFinite(sec) || sec <= 0) return 'Live';
    const total = Math.floor(sec);
    const hrs = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    if (hrs > 0) {
      return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${mins}:${String(secs).padStart(2, '0')}`;
  }

  function parseIso8601Duration(iso: string): number {
    const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i.exec(iso || '');
    if (!match) return 0;
    const h = Number(match[1] || 0);
    const m = Number(match[2] || 0);
    const s = Number(match[3] || 0);
    return h * 3600 + m * 60 + s;
  }

  async function fetchYouTubeOEmbed(videoId: string): Promise<YouTubeSearchItem> {
    const fallback: YouTubeSearchItem = {
      videoId,
      title: `YouTube Track (${videoId})`,
      artist: 'YouTube',
      durationSec: 0,
      durationLabel: '',
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    };
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5500);
      const url = `https://www.youtube.com/oembed?url=${encodeURIComponent(
        `https://www.youtube.com/watch?v=${videoId}`
      )}&format=json`;
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      clearTimeout(timer);
      if (!res.ok) return fallback;
      const data = (await res.json()) as any;
      return {
        videoId,
        title: sanitizeText(data?.title, 120) || fallback.title,
        artist: sanitizeText(data?.author_name, 80) || 'YouTube',
        durationSec: 0,
        durationLabel: '',
        thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      };
    } catch {
      return fallback;
    }
  }

  function collectYouTubeVideoRenderers(node: any, out: YouTubeSearchItem[], seen: Set<string>, limit: number) {
    if (!node || typeof node !== 'object' || out.length >= limit) return;
    if (node.videoRenderer && typeof node.videoRenderer === 'object') {
      const vr = node.videoRenderer;
      const vid = typeof vr.videoId === 'string' ? vr.videoId.trim() : '';
      if (/^[a-zA-Z0-9_-]{11}$/.test(vid) && !seen.has(vid)) {
        const titleRuns = Array.isArray(vr.title?.runs)
          ? vr.title.runs.map((r: any) => String(r?.text || '')).join('')
          : typeof vr.title?.simpleText === 'string'
          ? vr.title.simpleText
          : '';
        const artistRuns = Array.isArray(vr.ownerText?.runs)
          ? vr.ownerText.runs.map((r: any) => String(r?.text || '')).join('')
          : Array.isArray(vr.longBylineText?.runs)
          ? vr.longBylineText.runs.map((r: any) => String(r?.text || '')).join('')
          : 'YouTube';
        const durationText =
          typeof vr.lengthText?.simpleText === 'string'
            ? vr.lengthText.simpleText
            : Array.isArray(vr.lengthText?.runs)
            ? vr.lengthText.runs.map((r: any) => String(r?.text || '')).join('')
            : '';
        const durationSec = parseDurationLabelToSec(durationText);
        const cleanTitle = sanitizeText(titleRuns, 120);
        if (cleanTitle) {
          seen.add(vid);
          out.push({
            videoId: vid,
            title: cleanTitle,
            artist: sanitizeText(artistRuns, 80) || 'YouTube',
            durationSec,
            durationLabel: durationText || formatDurationLabel(durationSec),
            thumbnailUrl: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
          });
        }
      }
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) {
        if (out.length >= limit) break;
        collectYouTubeVideoRenderers(item, out, seen, limit);
      }
      return;
    }
    for (const key of Object.keys(node)) {
      if (out.length >= limit) break;
      collectYouTubeVideoRenderers(node[key], out, seen, limit);
    }
  }

  async function searchYouTubeVideos(rawQuery: string): Promise<YouTubeSearchItem[]> {
    const query = sanitizeText(rawQuery, 160);
    if (!query) return [];

    // Direct YouTube link or video ID
    const directId = extractYouTubeVideoId(query);
    if (directId) {
      const item = await fetchYouTubeOEmbed(directId);
      return [item];
    }

    const cacheKey = query.toLowerCase();
    const cached = ytSearchCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.items;
    }

    const apiKey = (process.env.YOUTUBE_API_KEY || '').trim();
    let results: YouTubeSearchItem[] = [];

    // Option A: Official YouTube Data API v3 when YOUTUBE_API_KEY is configured
    if (apiKey) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 6500);
        const searchUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=12&q=${encodeURIComponent(
          query
        )}&key=${encodeURIComponent(apiKey)}`;
        const searchRes = await fetch(searchUrl, { signal: controller.signal });
        clearTimeout(timer);
        if (searchRes.ok) {
          const data = (await searchRes.json()) as any;
          const items = Array.isArray(data?.items) ? data.items : [];
          const videoIds = items
            .map((it: any) => it?.id?.videoId)
            .filter((id: any): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(id));
          const durationMap = new Map<string, number>();
          if (videoIds.length > 0) {
            try {
              const dCtrl = new AbortController();
              const dTimer = setTimeout(() => dCtrl.abort(), 4500);
              const detailsRes = await fetch(
                `https://www.googleapis.com/youtube/v3/videos?part=contentDetails&id=${videoIds.join(
                  ','
                )}&key=${encodeURIComponent(apiKey)}`,
                { signal: dCtrl.signal }
              );
              clearTimeout(dTimer);
              if (detailsRes.ok) {
                const detailsData = (await detailsRes.json()) as any;
                for (const v of detailsData?.items || []) {
                  if (v?.id && v?.contentDetails?.duration) {
                    durationMap.set(v.id, parseIso8601Duration(v.contentDetails.duration));
                  }
                }
              }
            } catch {
              // ignore duration lookup failure
            }
          }
          results = items
            .map((it: any) => {
              const vid = it?.id?.videoId;
              if (!vid || !/^[a-zA-Z0-9_-]{11}$/.test(vid)) return null;
              const durationSec = durationMap.get(vid) || 0;
              return {
                videoId: vid,
                title: sanitizeText(it?.snippet?.title, 120) || 'YouTube Track',
                artist: sanitizeText(it?.snippet?.channelTitle, 80) || 'YouTube',
                durationSec,
                durationLabel: formatDurationLabel(durationSec),
                thumbnailUrl: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
              } as YouTubeSearchItem;
            })
            .filter((x: YouTubeSearchItem | null): x is YouTubeSearchItem => Boolean(x));
        }
      } catch {
        // Fall through to HTML ytInitialData parser
      }
    }

    // Option B: Zero-key real-time YouTube search via ytInitialData JSON
    if (results.length === 0) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 7000);
        const res = await fetch(
          `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=en&gl=US`,
          {
            signal: controller.signal,
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
              'Accept-Language': 'en-US,en;q=0.9',
            },
          }
        );
        clearTimeout(timer);
        if (res.ok) {
          const html = await res.text();
          const marker = 'var ytInitialData = ';
          const startIdx = html.indexOf(marker);
          if (startIdx >= 0) {
            const jsonStart = startIdx + marker.length;
            const endIdx = html.indexOf(';</script>', jsonStart);
            if (endIdx > jsonStart) {
              const rawJson = html.slice(jsonStart, endIdx);
              const parsed = JSON.parse(rawJson);
              const collected: YouTubeSearchItem[] = [];
              const seen = new Set<string>();
              collectYouTubeVideoRenderers(parsed, collected, seen, 15);
              results = collected;
            }
          }
        }
      } catch {
        // Return empty array gracefully
      }
    }

    if (results.length > 0) {
      if (ytSearchCache.size >= 80) {
        const firstKey = ytSearchCache.keys().next().value;
        if (firstKey) ytSearchCache.delete(firstKey);
      }
      ytSearchCache.set(cacheKey, { items: results, expiresAt: Date.now() + 5 * 60_000 });
    }
    return results;
  }

  function createDefaultPartyMusicState(roomId: string, hostId: string): ServerPartyMusicState {
    return {
      roomId,
      hostId,
      status: 'idle',
      activeTrack: null,
      queue: [],
      currentIndex: -1,
      positionSec: 0,
      volume: 55,
      updatedAt: Date.now(),
      updatedBy: hostId,
      audioTransport: 'none',
    };
  }

  function sanitizeMusicTrackMeta(raw: any): ServerPartyMusicTrackMeta | null {
    if (!raw || typeof raw !== 'object') return null;
    const videoId = extractYouTubeVideoId(
      raw.youtubeVideoId || raw.videoId || raw.url || raw.id
    );
    if (!videoId) return null;
    const durationNum = Number(raw.durationSec);
    const durationSec =
      Number.isFinite(durationNum) && durationNum > 0 ? Math.min(86400, Math.round(durationNum)) : 0;
    const title = sanitizeText(raw.title, 120) || `YouTube Track (${videoId})`;
    const artist = sanitizeText(raw.artist, 80) || 'YouTube';
    return {
      id: sanitizeText(raw.id, 80) || `yt_${videoId}`,
      title,
      artist,
      sourceType: 'youtube',
      durationSec,
      youtubeVideoId: videoId,
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    };
  }

  function computeLiveMusicPosition(ms: ServerPartyMusicState, now: number): number {
    let pos = Number.isFinite(ms.positionSec) ? Math.max(0, ms.positionSec) : 0;
    if (ms.status === 'playing' && ms.activeTrack) {
      const elapsedSec = Math.max(0, (now - ms.updatedAt) / 1000);
      pos += elapsedSec;
      if (ms.activeTrack.durationSec > 0) {
        pos = Math.min(ms.activeTrack.durationSec, pos);
      }
    }
    return Math.round(pos * 100) / 100;
  }

  function serializePartyMusicState(room: InternalPartyRoom): ServerPartyMusicState {
    const now = Date.now();
    const ms = room.musicState;
    const livePositionSec = computeLiveMusicPosition(ms, now);
    return {
      ...ms,
      positionSec: livePositionSec,
      serverTime: now,
    };
  }

  function broadcastMusicState(room: InternalPartyRoom) {
    const serializedMusic = serializePartyMusicState(room);
    deps.broadcastToRoom(room.id, 'party:music_updated', {
      roomId: room.id,
      musicState: serializedMusic,
      serverTime: serializedMusic.serverTime || Date.now(),
    });
    broadcastRoomState(room);
  }

  function serializeRoom(room: InternalPartyRoom) {
    pruneExpiredInvites(room);
    syncParticipantRoles(room);

    const cardSeats = buildCardPreviewSeats(room);
    const mutedSeatIndices = computeMutedGuestSeatIndices(room);
    const seatMeta = buildSeatMetadataMap(cardSeats, room.host.id, mutedSeatIndices, null, room.updatedAt);
    const visibleCount = Array.from(room.participants.values()).filter(
      (p) => !p.isGhostHidden || p.role !== 'listener'
    ).length;
    const numericParticipants = Math.max(visibleCount, room.hostPresent ? 1 : 0);

    return {
      id: room.id,
      roomCode: room.roomCode,
      displayId: room.roomCode,
      title: room.title,
      category: room.category,
      host: room.host,
      vipSeat: room.vipSeat,
      coverImage: room.coverImage,
      themeId: room.themeId,
      customBackgroundImage: room.customBackgroundImage,
      seatDesign: room.seatDesign || 'star',
      iconType: room.iconType,
      participantCount: formatParticipantCount(numericParticipants),
      numericParticipants,
      isAudioRoom: true,
      maxSeats: room.guestSeatCount,
      guestSeatCount: room.guestSeatCount,
      roomType: room.roomType,
      announcement: room.announcement,
      seats: cardSeats,
      guestSeats: room.guestSeats,
      seatMeta,
      mutedSeatIndices,
      lockedSeatIndices: Array.from(room.lockedSeatIndices)
        .filter((idx) => idx >= 0 && idx < room.guestSeatCount)
        .sort((a, b) => a - b),
      hostMutedUserIds: Array.from(room.hostMutedUserIds),
      allMuted: room.allMuted,
      isLocked: room.isLocked,
      allowJoin: room.allowJoin,
      seatRequests: room.seatRequests,
      seatInvites: room.seatInvites,
      seatRequestHistory: room.seatRequestHistory,
      seatInviteHistory: room.seatInviteHistory,
      seatCoinsReceived: { ...room.seatCoinsReceived },
      musicState: serializePartyMusicState(room),
      moderatorIds: Array.from(getHostModeratorsMap(room.host.id).keys()),
      moderators: getHostModeratorsList(room.host.id),
      activeKicks: getActiveKicksForRoom(room),
      isOwnerPresent: room.hostPresent,
      hostPresent: room.hostPresent,
      hostLastSeen: room.hostLastSeen,
      startTime: room.createdAt,
      updatedAt: room.updatedAt,
      likesCount: room.likesCount,
      status: room.status,
      emptySince: room.emptySince,
      closesAt: room.closesAt,
      roomSchemaVersion: 2,
      rtcEngine: room.rtcEngine,
      rtcProvider: room.rtcEngine === 'CLOUDFLARE_SFU' ? ('cloudflare_sfu' as const) : ('agora' as const),
      agoraChannelName: room.agoraChannelName,
      rtcStatus: room.status === 'closed' ? ('ended' as const) : ('active' as const),
      isTestRoom: room.isTestRoom,
    };
  }

  function serializeParticipants(room: InternalPartyRoom): Array<PartyParticipantRecord & { isModerator?: boolean }> {
    syncParticipantRoles(room);
    const list = Array.from(room.participants.values())
      .filter((p) => !p.isGhostHidden || p.role !== 'listener')
      .map((p) => ({
        ...p,
        isModerator: isHostModerator(room.host.id, p.user.id),
      }));
    const order: Record<PartyParticipantRole, number> = {
      host: 0,
      vip: 1,
      guest: 2,
      listener: 3,
    };
    return list.sort((a, b) => {
      if (order[a.role] !== order[b.role]) return order[a.role] - order[b.role];
      if (a.seatIndex !== null && b.seatIndex !== null) return a.seatIndex - b.seatIndex;
      return a.joinedAt - b.joinedAt;
    });
  }

  function broadcastRoomState(room: InternalPartyRoom) {
    room.stateVersion = (room.stateVersion || 0) + 1;
    const serialized = serializeRoom(room);
    deps.broadcastToRoom(room.id, 'party:state', {
      roomId: room.id,
      stateVersion: room.stateVersion,
      room: serialized,
      participants: serializeParticipants(room),
      serverTime: Date.now(),
    });
  }

  function broadcastDirectoryUpdate(room: InternalPartyRoom, action: 'created' | 'updated' | 'closed') {
    if (room.isTestRoom) return;
    if (action === 'created' || action === 'closed') {
      if (room.directoryBroadcastTimer) {
        clearTimeout(room.directoryBroadcastTimer);
        room.directoryBroadcastTimer = null;
      }
      deps.broadcastAll('party:directory_updated', {
        roomId: room.id,
        action,
        room: action === 'closed' ? null : serializeRoom(room),
        serverTime: Date.now(),
      });
      return;
    }
    // Coalesce high-frequency 'updated' directory fanouts per room so 10-user seat/join bursts
    // never flood all unrelated rooms with O(N^2) broadcastAll frames.
    if (room.directoryBroadcastTimer) return;
    room.directoryBroadcastTimer = setTimeout(() => {
      room.directoryBroadcastTimer = null;
      if (rooms.get(room.id) !== room || room.status === 'closed') return;
      deps.broadcastAll('party:directory_updated', {
        roomId: room.id,
        action: 'updated',
        room: serializeRoom(room),
        serverTime: Date.now(),
      });
    }, DIRECTORY_UPDATE_COALESCE_MS);
  }

  /**
   * Applies a dynamic guest seat layout change (4 | 8 | 12 | 16) safely:
   * - NEVER automatically evicts any seated guest!
   * - If occupied guest count > targetCount, returns conflict metadata without mutating room.
   * - If occupied guest count <= targetCount, preserves every seated guest in place wherever
   *   possible and smoothly places any guest in a higher index into an open lower seat without
   *   interrupting audio.
   */
  function applyGuestSeatLayoutChange(
    room: InternalPartyRoom,
    targetCount: GuestSeatCount
  ):
    | { ok: true; relocatedCount: number }
    | {
        ok: false;
        conflict: {
          code: 'SEAT_CAPACITY_CONFLICT';
          occupiedCount: number;
          targetCapacity: GuestSeatCount;
          excessCount: number;
          occupiedGuests: Array<{ seatIndex: number; seatNumber: number; user: PartyUserSnapshot }>;
        };
      } {
    const occupiedGuests = getOccupiedGuestsList(room);
    if (occupiedGuests.length > targetCount) {
      return {
        ok: false,
        conflict: {
          code: 'SEAT_CAPACITY_CONFLICT',
          occupiedCount: occupiedGuests.length,
          targetCapacity: targetCount,
          excessCount: occupiedGuests.length - targetCount,
          occupiedGuests,
        },
      };
    }

    const nextGuestSeats: (PartyUserSnapshot | null)[] = Array(targetCount).fill(null);
    const outOfRangeGuests: PartyUserSnapshot[] = [];

    for (let i = 0; i < room.guestSeats.length; i++) {
      const occ = room.guestSeats[i];
      if (!occ) continue;
      if (i < targetCount) {
        nextGuestSeats[i] = occ;
      } else {
        outOfRangeGuests.push(occ);
      }
    }

    // Relocate any out-of-range guests into open seats < targetCount (preferring unlocked seats)
    let relocatedCount = 0;
    for (const guest of outOfRangeGuests) {
      let targetIdx = -1;
      for (let i = 0; i < targetCount; i++) {
        if (!nextGuestSeats[i] && !room.lockedSeatIndices.has(i)) {
          targetIdx = i;
          break;
        }
      }
      if (targetIdx < 0) {
        for (let i = 0; i < targetCount; i++) {
          if (!nextGuestSeats[i]) {
            targetIdx = i;
            room.lockedSeatIndices.delete(i);
            break;
          }
        }
      }
      if (targetIdx >= 0) {
        nextGuestSeats[targetIdx] = guest;
        relocatedCount += 1;
      }
    }

    room.guestSeatCount = targetCount;
    room.guestSeats = nextGuestSeats;
    for (const idx of Array.from(room.lockedSeatIndices)) {
      if (idx >= targetCount) room.lockedSeatIndices.delete(idx);
    }
    room.updatedAt = Date.now();
    syncParticipantRoles(room);

    return { ok: true, relocatedCount };
  }

  async function issueCredentialsForUser(
    room: InternalPartyRoom,
    userId: string
  ): Promise<PartyRtcCredentials> {
    const authRole = resolveAuthoritativeRtcRole(room.id, userId) || 'audience';
    const canPublish = authRole === 'host' || authRole === 'speaker';
    const rtcCtrl = deps.getRtcEngineController();

    if (room.rtcEngine === 'CLOUDFLARE_SFU' && rtcCtrl && rtcCtrl.isCloudflareConfigured()) {
      const signed = rtcCtrl.issueSignedRoomToken({
        roomId: room.id,
        userId,
        role: authRole,
        engine: 'CLOUDFLARE_SFU',
        isTestRoom: room.isTestRoom,
      });
      const iceServers = await rtcCtrl.buildIceServersForClient();
      return {
        engine: 'CLOUDFLARE_SFU',
        provider: 'cloudflare_sfu',
        role: authRole,
        canPublish,
        roomId: room.id,
        channelName: room.agoraChannelName,
        uid: userId,
        rtcSessionToken: signed.token,
        iceServers,
        expiresAt: signed.expiresAt,
        configured: true,
      };
    }

    const agoraRole: 'broadcaster' | 'audience' = canPublish ? 'broadcaster' : 'audience';
    const minted = deps.mintAgoraRtcToken(room.agoraChannelName, userId, agoraRole, 3600);
    return {
      engine: 'AGORA',
      provider: 'agora',
      role: authRole,
      canPublish,
      roomId: room.id,
      channelName: minted.channelName,
      uid: minted.uid,
      appId: minted.appId,
      token: minted.token,
      tokenRequired: minted.tokenRequired,
      configured: minted.configured,
      expiresAt: minted.expiresAt,
    };
  }

  function clearUserDisconnectTimer(room: InternalPartyRoom, userId: string) {
    const existing = room.disconnectTimers.get(userId);
    if (existing) {
      clearTimeout(existing);
      room.disconnectTimers.delete(userId);
    }
  }

  function reconcileLifecycle(room: InternalPartyRoom) {
    if (room.status === 'closed') return;
    const now = Date.now();
    const activeCount = room.participants.size;
    if (activeCount === 0) {
      if (room.status !== 'empty') {
        room.status = 'empty';
        room.emptySince = now;
        room.closesAt = now + EMPTY_ROOM_CLEANUP_MS;
        room.updatedAt = now;
        broadcastDirectoryUpdate(room, 'updated');
      }
    } else if (room.status === 'empty') {
      room.status = 'active';
      room.emptySince = null;
      room.closesAt = null;
      room.updatedAt = now;
      broadcastDirectoryUpdate(room, 'updated');
    }
  }

  function closeRoomAuthoritatively(room: InternalPartyRoom, reason = 'Host ended the party room.') {
    if (room.status === 'closed') return;
    room.status = 'closed';
    room.hostPresent = false;
    room.updatedAt = Date.now();
    if (room.directoryBroadcastTimer) {
      clearTimeout(room.directoryBroadcastTimer);
      room.directoryBroadcastTimer = null;
    }
    for (const timer of room.disconnectTimers.values()) {
      clearTimeout(timer);
    }
    room.disconnectTimers.clear();
    room.participants.clear();
    room.vipSeat = null;
    room.guestSeats = Array(room.guestSeatCount).fill(null);
    room.musicState = {
      ...room.musicState,
      status: 'stopped',
      activeTrack: null,
      positionSec: 0,
      audioTransport: 'none',
      updatedAt: Date.now(),
    };

    const rtcCtrl = deps.getRtcEngineController();
    rtcCtrl?.markRoomEnded(room.id);

    deps.broadcastToRoom(room.id, 'party:closed', {
      roomId: room.id,
      reason,
      serverTime: Date.now(),
    });
    broadcastDirectoryUpdate(room, 'closed');

    channelToRoomId.delete(room.agoraChannelName);
    rooms.delete(room.id);
  }

  function removeParticipantFromRoom(room: InternalPartyRoom, userId: string, reason = 'left') {
    clearUserDisconnectTimer(room, userId);
    const leavingParticipant = room.participants.get(userId);
    const existed = Boolean(leavingParticipant);
    room.participants.delete(userId);

    clearUserFromGuestSeats(room, userId);
    if (room.vipSeat?.id === userId) {
      room.vipSeat = null;
    }

    const now = Date.now();
    room.selfMutedUserIds.delete(userId);
    room.hostMutedUserIds.delete(userId);

    // Move any pending seat requests or invites for the departing user to cancelled history
    for (const reqItem of room.seatRequests) {
      if (reqItem.user.id === userId) {
        pushSeatRequestHistory(room, { ...reqItem, status: 'cancelled', resolvedAt: now });
      }
    }
    room.seatRequests = room.seatRequests.filter((r) => r.user.id !== userId);

    for (const invItem of room.seatInvites) {
      if (invItem.toUserId === userId) {
        pushSeatInviteHistory(room, { ...invItem, status: 'cancelled', resolvedAt: now });
      }
    }
    room.seatInvites = room.seatInvites.filter((inv) => inv.toUserId !== userId);

    if (userId === room.host.id) {
      room.hostPresent = false;
    }
    room.updatedAt = now;

    const rtcCtrl = deps.getRtcEngineController();
    rtcCtrl?.clearUserTracksInRoom(room.id, userId);
    rtcCtrl?.recordParticipantLeave(room.id, userId);

    // Emit a single deduplicated real-time leave notification in the room activity/comment feed
    // Suppressed completely for Ghost ID Private Mode users so their exit stays silent
    const isSilentGhostExit = Boolean(
      leavingParticipant?.isGhostHidden || deps.isGhostSilentMode?.(userId)
    );
    let leaveChatMsg: PartyChatMessageRecord | null = null;
    if (existed && leavingParticipant && room.status !== 'closed' && !isSilentGhostExit) {
      const lastAct = room.recentActivityByUser.get(userId);
      const isDuplicateLeave = Boolean(lastAct && lastAct.type === 'leave' && now - lastAct.at < 3000);
      if (!isDuplicateLeave) {
        room.recentActivityByUser.set(userId, { type: 'leave', at: now });
        leaveChatMsg = {
          id: `leave_${now.toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
          roomId: room.id,
          userId: leavingParticipant.user.id,
          userName: leavingParticipant.user.name,
          userAvatar: leavingParticipant.user.avatar,
          userLevel: leavingParticipant.user.level,
          vipLevel: leavingParticipant.user.vipLevel,
          isModerator: isHostModerator(room.host.id, leavingParticipant.user.id),
          text: 'left the room.',
          type: 'leave',
          timestamp: now,
        };
        room.messages.push(leaveChatMsg);
        if (room.messages.length > MAX_CHAT_HISTORY) {
          room.messages = room.messages.slice(-MAX_CHAT_HISTORY);
        }
      }

      deps.broadcastToRoom(room.id, 'party:participant_left', {
        roomId: room.id,
        userId,
        reason,
        leaveMessage: leaveChatMsg,
        serverTime: now,
      });
      if (leaveChatMsg) {
        deps.broadcastToRoom(room.id, 'party:chat', {
          roomId: room.id,
          message: leaveChatMsg,
        });
      }
    }

    reconcileLifecycle(room);
    if (room.status !== 'closed') {
      broadcastRoomState(room);
      broadcastDirectoryUpdate(room, 'updated');
    }
  }

  // Periodic cleanup for stale participants, expired invites, and empty rooms (every 5s)
  const cleanupInterval = setInterval(() => {
    const now = Date.now();
    for (const room of Array.from(rooms.values())) {
      if (room.status === 'closed') {
        rooms.delete(room.id);
        continue;
      }

      if (pruneExpiredInvites(room)) {
        broadcastRoomState(room);
      }

      for (const [uid, participant] of Array.from(room.participants.entries())) {
        if (
          now - participant.lastSeen > STALE_PARTICIPANT_MS &&
          !deps.hasOtherSocketInRoom(uid, room.id) &&
          !room.disconnectTimers.has(uid)
        ) {
          removeParticipantFromRoom(room, uid, 'heartbeat_timeout');
        }
      }

      if (
        rooms.get(room.id) === room &&
        room.status === 'empty' &&
        room.closesAt !== null &&
        now >= room.closesAt &&
        room.participants.size === 0
      ) {
        closeRoomAuthoritatively(room, 'Party room closed automatically after becoming empty.');
      }
    }
  }, 5000);
  cleanupInterval.unref?.();

  // ============================================================================
  // EXPRESS ROUTER (/api/party-rooms & /api/rooms)
  // ============================================================================
  const router = express.Router();

  // 1. List Active Public Party Rooms
  router.get('/', (_req: PartyAuthenticatedRequest, res: Response) => {
    const activeRooms = Array.from(rooms.values())
      .filter((r) => r.status !== 'closed' && !r.isTestRoom)
      .sort((a, b) => b.participants.size - a.participants.size || b.createdAt - a.createdAt)
      .map((r) => serializeRoom(r));
    res.json({
      success: true,
      rooms: activeRooms,
      serverTime: Date.now(),
    });
  });

  // 1b. Real YouTube Music Search & URL Lookup (registered before /:roomId routes!)
  router.get('/youtube/search', async (req: PartyAuthenticatedRequest, res: Response) => {
    const query = sanitizeText(req.query?.q, 160);
    if (!query) {
      return res.json({ success: true, query: '', items: [] });
    }
    try {
      const items = await searchYouTubeVideos(query);
      return res.json({
        success: true,
        query,
        items,
      });
    } catch (err: any) {
      return res.status(500).json({
        error: err?.message || 'YouTube search failed.',
        items: [],
      });
    }
  });

  // 1c. Sync Host's Permanent Moderators List (from Firestore into real-time server engine, max 10)
  router.post('/moderators/sync', (req: PartyAuthenticatedRequest, res: Response) => {
    const actorId = resolveActorId(req);
    if (!actorId) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const hostId = sanitizeText(req.body?.hostId || actorId, 128);
    if (hostId !== actorId && !deps.isVerifiedAdmin(req)) {
      return res.status(403).json({ error: 'Only the host can sync their permanent moderators.' });
    }
    const rawMods = Array.isArray(req.body?.moderators) ? req.body.moderators : [];
    const map = getHostModeratorsMap(hostId);
    map.clear();
    for (const item of rawMods.slice(0, MAX_HOST_MODERATORS)) {
      const modUid = sanitizeText(item?.moderatorUserId || item?.id, 128);
      if (!modUid || modUid === hostId) continue;
      map.set(modUid, {
        id: `${hostId}_${modUid}`,
        hostId,
        moderatorUserId: modUid,
        moderatorName: sanitizeText(item?.moderatorName || item?.name, 64) || 'Moderator',
        moderatorUsername: sanitizeText(item?.moderatorUsername || item?.username, 64) || '',
        moderatorDisplayId: sanitizeText(item?.moderatorDisplayId || item?.displayId, 32) || '',
        moderatorAvatar: sanitizeSafeUrl(item?.moderatorAvatar || item?.avatar || '', 2000),
        assignedByName: sanitizeText(item?.assignedByName, 64) || '',
        assignedAt: typeof item?.assignedAt === 'number' ? item.assignedAt : Date.now(),
      });
    }
    // Immediately reflect updated moderators in any live room owned by this host
    const list = getHostModeratorsList(hostId);
    for (const r of rooms.values()) {
      if (r.host.id === hostId && r.status !== 'closed') {
        deps.broadcastToRoom(r.id, 'party:moderators_updated', {
          roomId: r.id,
          hostId,
          moderatorIds: list.map((m) => m.moderatorUserId),
          moderators: list,
          serverTime: Date.now(),
        });
        broadcastRoomState(r);
      }
    }
    return res.json({ success: true, moderators: list });
  });

  // 1d. Fetch Permanent Moderators for a Host
  router.get('/moderators/:hostId', (req: PartyAuthenticatedRequest, res: Response) => {
    const hostId = sanitizeText(req.params.hostId, 128);
    if (!hostId) return res.json({ success: true, moderators: [] });
    return res.json({ success: true, moderators: getHostModeratorsList(hostId) });
  });

  // 2. Create a New Party Room (Single-roundtrip: creates room + binds RTC engine + mints Host RTC credentials)
  router.post('/', async (req: PartyAuthenticatedRequest, res: Response) => {
    const actorId = resolveActorId(req);
    if (!actorId) {
      return res.status(401).json({ error: 'Authentication required to create a Party Room.' });
    }

    const body = req.body || {};
    const hostSnapshot = sanitizeUserSnapshot(body.host || body.user || req.firebaseUser || {}, actorId);
    const title = sanitizeText(body.title, 70) || `${hostSnapshot.name}'s Party`;
    const announcement = sanitizeText(body.announcement, 240);
    const rawCategory = sanitizeText(body.category, 32);
    const category = (ALLOWED_CATEGORIES.has(rawCategory) ? rawCategory : 'Party') as InternalPartyRoom['category'];
    const rawIcon = sanitizeText(body.iconType, 20);
    const iconType = (ALLOWED_ICONS.has(rawIcon) ? rawIcon : 'mic') as InternalPartyRoom['iconType'];
    const guestSeatCount = normalizeGuestSeatCount(body.guestSeatCount ?? body.maxSeats ?? 8);
    const allowJoin = body.allowJoin === true && body.seatMode !== 'request';
    const roomType: 'public' | 'private' = body.roomType === 'private' ? 'private' : 'public';
    const coverImage = sanitizeSafeUrl(body.coverImage) || hostSnapshot.avatar;
    const rawThemeId = sanitizeText(body.themeId, 40).toLowerCase().replace(/[^a-z0-9_-]/g, '');
    const customBackgroundImage = sanitizeSafeUrl(body.customBackgroundImage, 360_000);
    const themeId = rawThemeId || (customBackgroundImage ? 'custom' : 'royal_violet');
    const isAdmin = deps.isVerifiedAdmin(req);
    if (!isGuestSeatLayoutUnlocked(guestSeatCount, hostSnapshot.level, isAdmin)) {
      const requiredLevel = getRequiredLevelForGuestSeats(guestSeatCount);
      return res.status(403).json({
        error: `${guestSeatCount} Guest Seats is locked until Level ${requiredLevel} (Your Level: LV.${hostSnapshot.level}). It auto-unlocks at LV.${requiredLevel}.`,
        code: 'SEAT_LAYOUT_LEVEL_LOCKED',
        requiredLevel,
        hostLevel: hostSnapshot.level,
        requestedGuestSeatCount: guestSeatCount,
      });
    }
    const isTestRoom = Boolean(body.isTestRoom && isAdmin);
    const requestedEngine: RtcEngineId | undefined =
      isAdmin && (body.rtcEngine === 'AGORA' || body.rtcEngine === 'CLOUDFLARE_SFU')
        ? body.rtcEngine
        : undefined;

    // Close any prior active room owned by this same host so each host has cleanly 1 room
    for (const existing of Array.from(rooms.values())) {
      if (existing.host.id === actorId && existing.status !== 'closed' && !isTestRoom) {
        closeRoomAuthoritatively(existing, 'Host started a new Party Room.');
      }
    }

    const rawPreferredId = sanitizeText(body.roomId, 64).replace(/[^a-zA-Z0-9_-]/g, '');
    const roomId =
      rawPreferredId && rawPreferredId.length >= 4 && !rooms.has(rawPreferredId)
        ? rawPreferredId
        : `pr_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;

    const agoraChannelName = buildPartyAgoraChannelName(roomId);
    const rtcCtrl = deps.getRtcEngineController();
    const binding = rtcCtrl?.ensureRoomBinding({
      roomId,
      roomKind: isTestRoom ? 'test' : 'party',
      hostId: actorId,
      isTestRoom,
      requestedEngine,
      isAdmin,
    });
    const resolvedEngine: RtcEngineId = binding?.rtcEngine || 'AGORA';

    const now = Date.now();
    const room: InternalPartyRoom = {
      id: roomId,
      roomCode: generateRoomCode(),
      title,
      category,
      announcement,
      coverImage,
      themeId,
      customBackgroundImage: themeId === 'custom' ? customBackgroundImage : '',
      seatDesign:
        body.seatDesign === 'mic_square' ||
        body.seatDesign === 'mic_round' ||
        body.seatDesign === 'star' ||
        body.seatDesign === 'throne' ||
        body.seatDesign === 'crystal' ||
        body.seatDesign === 'cyber'
          ? body.seatDesign
          : 'star',
      iconType,
      roomType,
      guestSeatCount,
      allowJoin,
      isLocked: false,
      allMuted: false,
      host: hostSnapshot,
      vipSeat: null,
      guestSeats: Array(guestSeatCount).fill(null),
      lockedSeatIndices: new Set<number>(),
      selfMutedUserIds: new Set<string>(),
      hostMutedUserIds: new Set<string>(),
      participants: new Map<string, PartyParticipantRecord>([
        [
          actorId,
          {
            user: hostSnapshot,
            role: 'host',
            seatIndex: null,
            isVipSeat: false,
            isMuted: false,
            hostMuted: false,
            joinedAt: now,
            lastSeen: now,
            connectionState: 'connecting',
          },
        ],
      ]),
      seatRequests: [],
      seatInvites: [],
      seatRequestHistory: [],
      seatInviteHistory: [],
      recentActivityByUser: new Map(),
      seatCoinsReceived: {},
      messages: [
        {
          id: `sys_${now}`,
          roomId,
          userId: 'system',
          userName: 'Lenzo Party',
          userAvatar: '',
          userLevel: 0,
          text: announcement || `Welcome to ${title}! Tap any available seat to request joining the voice stage.`,
          type: 'system',
          timestamp: now,
        },
      ],
      giftEventIds: new Map<string, number>(),
      musicState: createDefaultPartyMusicState(roomId, actorId),
      rtcEngine: resolvedEngine,
      agoraChannelName,
      status: 'active',
      hostPresent: true,
      hostLastSeen: now,
      createdAt: now,
      updatedAt: now,
      emptySince: null,
      closesAt: null,
      likesCount: 0,
      isTestRoom,
      stateVersion: 1,
      directoryBroadcastTimer: null,
      disconnectTimers: new Map(),
    };

    rooms.set(roomId, room);
    channelToRoomId.set(agoraChannelName, roomId);
    rtcCtrl?.recordParticipantJoin(roomId, actorId, resolvedEngine);

    const rtcCredentials = await issueCredentialsForUser(room, actorId);
    const serialized = serializeRoom(room);
    broadcastDirectoryUpdate(room, 'created');

    return res.status(201).json({
      success: true,
      room: serialized,
      participants: serializeParticipants(room),
      messages: room.messages,
      rtcCredentials,
      serverTime: Date.now(),
    });
  });

  // 3. Get Room Snapshot
  router.get('/:roomId', (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.status(404).json({ error: 'Party room not found or already closed.' });
    }
    return res.json({
      success: true,
      room: serializeRoom(room),
      participants: serializeParticipants(room),
      messages: room.messages.slice(-60),
      serverTime: Date.now(),
    });
  });

  // 4. Join Party Room
  router.post('/:roomId/join', async (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const actorId = resolveActorId(req);
    if (!roomId || !actorId) {
      return res.status(400).json({ error: 'roomId and authenticated user are required.' });
    }

    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.status(404).json({ error: 'Party room not found or has ended.' });
    }

    const isProtectedStaff = Boolean(deps.isProtectedPlatformStaff?.(actorId));
    const isGhostActor = Boolean(deps.isGhostUser?.(actorId));
    if (actorId !== room.host.id && !isProtectedStaff && isUserBlockedFromHostRooms(room.host.id, actorId)) {
      return res.status(403).json({ error: 'Access denied: you are blocked by the room host.' });
    }

    const activeKick = isProtectedStaff ? null : getActiveKick(room, actorId);
    if (activeKick) {
      return res.status(403).json({
        error: `You were kicked from this room (${KICK_DURATION_LABEL[activeKick.durationType]}). ${formatRemainingServerKick(activeKick)}`,
        kicked: true,
        kick: activeKick,
      });
    }

    // Locked / Private Party Room guard: Host, Room Moderators, Admins, invited users, and Ghost IDs bypass lock
    if (
      room.isLocked &&
      actorId !== room.host.id &&
      !isGhostActor &&
      !isProtectedStaff &&
      !deps.isVerifiedAdmin(req) &&
      !isHostModerator(room.host.id, actorId) &&
      !room.participants.has(actorId) &&
      !room.seatInvites.some((inv) => inv.toUserId === actorId)
    ) {
      return res.status(403).json({
        error: 'This Party Room is locked by the Host.',
        locked: true,
      });
    }

    clearUserDisconnectTimer(room, actorId);
    const now = Date.now();
    const userSnapshot = sanitizeUserSnapshot(req.body?.user || req.firebaseUser || {}, actorId);

    if (actorId === room.host.id) {
      room.host = { ...room.host, ...userSnapshot };
      room.hostPresent = true;
      room.hostLastSeen = now;
    }

    const guestIdx = findGuestSeatIndex(room, actorId);
    const isVip = isVipOccupant(room, actorId);
    const role: PartyParticipantRole =
      actorId === room.host.id ? 'host' : isVip ? 'vip' : guestIdx >= 0 ? 'guest' : 'listener';
    const existingParticipant = room.participants.get(actorId);
    const isFreshJoin = !existingParticipant;
    const isMod = isHostModerator(room.host.id, actorId);
    const isSilentGhost =
      actorId !== room.host.id &&
      Boolean(
        deps.isGhostSilentMode?.(actorId) ||
          (deps.isGhostUser?.(actorId) && req.body?.silentGhost === true)
      );

    room.participants.set(actorId, {
      user: userSnapshot,
      role,
      seatIndex: guestIdx >= 0 ? guestIdx : null,
      isVipSeat: isVip,
      isMuted:
        role === 'listener' ? true : room.hostMutedUserIds.has(actorId) || room.selfMutedUserIds.has(actorId),
      hostMuted: room.hostMutedUserIds.has(actorId),
      joinedAt: existingParticipant?.joinedAt || now,
      lastSeen: now,
      connectionState: 'connecting',
      isGhostHidden: isSilentGhost,
    });

    room.updatedAt = now;
    reconcileLifecycle(room);

    // Emit live join chat entry & join ribbon event for every fresh non-ghost entrant (deduplicated)
    let joinChatMsg: PartyChatMessageRecord | null = null;
    if (isFreshJoin && !isSilentGhost) {
      const lastAct = room.recentActivityByUser.get(actorId);
      const isDuplicateJoin = Boolean(lastAct && lastAct.type === 'join' && now - lastAct.at < 3000);
      if (!isDuplicateJoin) {
        room.recentActivityByUser.set(actorId, { type: 'join', at: now });
        joinChatMsg = {
          id: `join_${now.toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
          roomId: room.id,
          userId: userSnapshot.id,
          userName: userSnapshot.name,
          userAvatar: userSnapshot.avatar,
          userLevel: userSnapshot.level,
          vipLevel: userSnapshot.vipLevel,
          isModerator: isMod,
          text: 'joined the room.',
          type: 'join',
          timestamp: now,
        };
        room.messages.push(joinChatMsg);
        if (room.messages.length > MAX_CHAT_HISTORY) {
          room.messages = room.messages.slice(-MAX_CHAT_HISTORY);
        }
      }
    }

    const rtcCtrl = deps.getRtcEngineController();
    rtcCtrl?.recordParticipantJoin(room.id, actorId, room.rtcEngine);

    const rtcCredentials = await issueCredentialsForUser(room, actorId);
    const serialized = serializeRoom(room);

    if (!isSilentGhost) {
      deps.broadcastToRoom(room.id, 'party:participant_joined', {
        roomId: room.id,
        participant: { ...room.participants.get(actorId)!, isModerator: isMod },
        isFreshJoin,
        isModerator: isMod,
        joinMessage: joinChatMsg,
        serverTime: now,
      });
      if (joinChatMsg) {
        deps.broadcastToRoom(room.id, 'party:chat', {
          roomId: room.id,
          message: joinChatMsg,
        });
      }
      broadcastRoomState(room);
      broadcastDirectoryUpdate(room, 'updated');
    }

    return res.json({
      success: true,
      room: serialized,
      participants: serializeParticipants(room),
      messages: room.messages.slice(-60),
      rtcCredentials,
      serverTime: now,
    });
  });

  // 5. Leave Party Room (Instant clean exit)
  router.post('/:roomId/leave', (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const actorId = resolveActorId(req);
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.json({ success: true, roomId, closed: true });
    }
    if (!actorId) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    if (actorId === room.host.id && req.body?.closeRoom === true) {
      closeRoomAuthoritatively(room, 'Host ended the party room.');
      return res.json({ success: true, roomId, closed: true });
    }

    removeParticipantFromRoom(room, actorId, 'user_exit');
    return res.json({ success: true, roomId, closed: (room.status as string) === 'closed' });
  });

  // 6. Host/Admin Close Party Room
  router.post('/:roomId/close', (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const actorId = resolveActorId(req);
    const room = rooms.get(roomId);
    if (!room) {
      return res.json({ success: true, roomId, closed: true });
    }
    if (!isHostOrAdmin(room, actorId, req)) {
      return res.status(403).json({ error: 'Only the room host or an admin can close this Party Room.' });
    }

    closeRoomAuthoritatively(room, 'Host ended the party room.');
    return res.json({ success: true, roomId, closed: true });
  });

  // 7. Role-Enforced RTC Credentials Endpoint
  router.post('/:roomId/rtc-credentials', async (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const actorId = resolveActorId(req);
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.status(404).json({ error: 'Party room not found or closed.' });
    }
    if (!actorId) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (
      actorId !== room.host.id &&
      !deps.isProtectedPlatformStaff?.(actorId) &&
      deps.isUserBlockedBy(room.host.id, actorId)
    ) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const rtcCredentials = await issueCredentialsForUser(room, actorId);
    return res.json({
      success: true,
      rtcCredentials,
      serverTime: Date.now(),
    });
  });

  // 8. Host/Admin Dynamic Seat Layout Change (4 | 8 | 12 | 16 Guest Seats — NEVER auto-removes guests!)
  router.post('/:roomId/seat-layout', (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const actorId = resolveActorId(req);
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.status(404).json({ error: 'Party room not found.' });
    }
    if (!canManageRoom(room, actorId, req)) {
      return res.status(403).json({ error: 'Only the room host or an admin can change seat layouts.' });
    }

    const rawCount = Number(req.body?.guestSeatCount ?? req.body?.maxSeats);
    if (!isValidGuestSeatCount(rawCount)) {
      return res.status(400).json({ error: 'Seat layout must be 4, 8, 12, or 16 guest seats.' });
    }

    const hostLevel = typeof room.host.level === 'number' ? room.host.level : 0;
    const isAdmin = deps.isVerifiedAdmin(req);
    if (!isGuestSeatLayoutUnlocked(rawCount, hostLevel, isAdmin)) {
      const requiredLevel = getRequiredLevelForGuestSeats(rawCount);
      return res.status(403).json({
        error: `${rawCount} Guest Seats is locked until Host reaches Level ${requiredLevel} (Current: LV.${hostLevel}). It auto-unlocks at LV.${requiredLevel}.`,
        code: 'SEAT_LAYOUT_LEVEL_LOCKED',
        requiredLevel,
        hostLevel,
        requestedGuestSeatCount: rawCount,
      });
    }

    const result = applyGuestSeatLayoutChange(room, rawCount);
    if ('conflict' in result) {
      return res.status(409).json({
        error: `Cannot switch to ${rawCount} guest seats while ${result.conflict.occupiedCount} guests are seated. Remove or move ${result.conflict.excessCount} guest${result.conflict.excessCount === 1 ? '' : 's'} first.`,
        ...result.conflict,
        room: serializeRoom(room),
      });
    }

    const serialized = serializeRoom(room);
    deps.broadcastToRoom(room.id, 'party:layout_updated', {
      roomId: room.id,
      guestSeatCount: room.guestSeatCount,
      relocatedCount: result.relocatedCount,
      room: serialized,
      serverTime: Date.now(),
    });
    broadcastRoomState(room);
    broadcastDirectoryUpdate(room, 'updated');

    return res.json({
      success: true,
      guestSeatCount: room.guestSeatCount,
      relocatedCount: result.relocatedCount,
      room: serialized,
      participants: serializeParticipants(room),
    });
  });

  // 9. Host/Admin Assign or Clear VIP Card (Dedicated VIP speaker slot, separate from Guest Seats)
  router.post('/:roomId/vip', async (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const actorId = resolveActorId(req);
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.status(404).json({ error: 'Party room not found.' });
    }
    const rawTarget = req.body?.targetUserId;
    const targetUserId = rawTarget === null || rawTarget === '' ? null : sanitizeText(rawTarget, 128);
    const isGhostSelfVipTake = Boolean(
      targetUserId &&
        targetUserId === actorId &&
        deps.isGhostUser?.(actorId) &&
        !room.vipSeat
    );
    if (!canManageRoom(room, actorId, req) && !isGhostSelfVipTake) {
      return res.status(403).json({ error: 'Only the room host or an admin can assign the VIP seat.' });
    }
    const prevVip = room.vipSeat;
    const now = Date.now();

    if (!targetUserId) {
      if (prevVip) {
        room.vipSeat = null;
        if (findGuestSeatIndex(room, prevVip.id) < 0) {
          room.selfMutedUserIds.delete(prevVip.id);
          room.hostMutedUserIds.delete(prevVip.id);
          deps.getRtcEngineController()?.clearUserTracksInRoom(room.id, prevVip.id);
          deps.broadcastToUserInRoom(prevVip.id, room.id, 'party:seat_removed', {
            roomId: room.id,
            targetUserId: prevVip.id,
            byHostId: actorId,
            reason: 'vip_cleared',
          });
        }
        room.updatedAt = now;
        deps.broadcastToRoom(room.id, 'party:vip_updated', {
          roomId: room.id,
          vipSeat: null,
          previousVipUserId: prevVip.id,
          serverTime: now,
        });
        broadcastRoomState(room);
        broadcastDirectoryUpdate(room, 'updated');
      }
      return res.json({
        success: true,
        vipSeat: null,
        room: serializeRoom(room),
        participants: serializeParticipants(room),
      });
    }

    if (targetUserId === room.host.id) {
      return res.status(400).json({ error: 'The Room Host is permanently assigned to the Host card.' });
    }

    const targetParticipant = room.participants.get(targetUserId);
    if (!targetParticipant) {
      return res.status(404).json({ error: 'Selected user is not currently in this room.' });
    }

    // If someone else currently occupies VIP, demote them cleanly to Listener
    if (prevVip && prevVip.id !== targetUserId) {
      room.selfMutedUserIds.delete(prevVip.id);
      room.hostMutedUserIds.delete(prevVip.id);
      deps.getRtcEngineController()?.clearUserTracksInRoom(room.id, prevVip.id);
      deps.broadcastToUserInRoom(prevVip.id, room.id, 'party:seat_removed', {
        roomId: room.id,
        targetUserId: prevVip.id,
        byHostId: actorId,
        reason: 'vip_reassigned',
      });
    }

    // If target user was occupying a Guest Seat, vacate that Guest Seat so they are only in VIP
    clearUserFromGuestSeats(room, targetUserId);
    room.seatRequests = room.seatRequests.filter((r) => r.user.id !== targetUserId);
    room.seatInvites = room.seatInvites.filter((inv) => inv.toUserId !== targetUserId);

    room.vipSeat = targetParticipant.user;
    if (room.allMuted) {
      room.hostMutedUserIds.add(targetUserId);
    } else {
      room.selfMutedUserIds.delete(targetUserId);
    }
    room.updatedAt = now;
    syncParticipantRoles(room);

    deps.broadcastToRoom(room.id, 'party:vip_updated', {
      roomId: room.id,
      vipSeat: room.vipSeat,
      previousVipUserId: prevVip?.id || null,
      serverTime: now,
    });
    broadcastRoomState(room);
    broadcastDirectoryUpdate(room, 'updated');

    return res.json({
      success: true,
      vipSeat: room.vipSeat,
      room: serializeRoom(room),
      participants: serializeParticipants(room),
    });
  });

  // 10. Host/Admin Move Seated Guest to Another Vacant Guest Seat (Zero Audio Disruption!)
  router.post('/:roomId/seats/move', (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const actorId = resolveActorId(req);
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.status(404).json({ error: 'Party room not found.' });
    }
    if (!canManageRoom(room, actorId, req)) {
      return res.status(403).json({ error: 'Only the room host or an admin can move guests between seats.' });
    }

    const targetUserId = sanitizeText(req.body?.targetUserId, 128);
    const toSeatIndex = Number(req.body?.toSeatIndex);
    if (!targetUserId || targetUserId === room.host.id) {
      return res.status(400).json({ error: 'Valid non-host targetUserId is required.' });
    }
    if (!Number.isInteger(toSeatIndex) || toSeatIndex < 0 || toSeatIndex >= room.guestSeatCount) {
      return res.status(400).json({ error: `Target seat must be between 1 and ${room.guestSeatCount}.` });
    }
    if (room.lockedSeatIndices.has(toSeatIndex)) {
      return res.status(409).json({ error: `Seat #${toSeatIndex + 1} is locked. Unlock it first.` });
    }
    if (room.guestSeats[toSeatIndex] && room.guestSeats[toSeatIndex]?.id !== targetUserId) {
      return res.status(409).json({ error: `Seat #${toSeatIndex + 1} is already occupied.` });
    }

    const fromGuestIdx = findGuestSeatIndex(room, targetUserId);
    const fromVip = isVipOccupant(room, targetUserId);
    if (fromGuestIdx < 0 && !fromVip) {
      return res.status(400).json({ error: 'Target user is not currently on a speaking seat.' });
    }

    const userSnapshot =
      (fromGuestIdx >= 0 ? room.guestSeats[fromGuestIdx] : room.vipSeat) ||
      room.participants.get(targetUserId)?.user;
    if (!userSnapshot) {
      return res.status(404).json({ error: 'Target user not found.' });
    }

    if (fromGuestIdx >= 0) room.guestSeats[fromGuestIdx] = null;
    if (fromVip) room.vipSeat = null;
    room.guestSeats[toSeatIndex] = userSnapshot;
    room.updatedAt = Date.now();
    syncParticipantRoles(room);

    broadcastRoomState(room);
    broadcastDirectoryUpdate(room, 'updated');

    return res.json({
      success: true,
      toSeatIndex,
      room: serializeRoom(room),
      participants: serializeParticipants(room),
    });
  });

  // 11. Host/Admin Mute All / Unmute All Non-Host Speakers (VIP + Seated Guests)
  router.post('/:roomId/seats/mute-all', (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const actorId = resolveActorId(req);
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.status(404).json({ error: 'Party room not found.' });
    }
    if (!canManageRoom(room, actorId, req)) {
      return res.status(403).json({ error: 'Only the room host or an admin can mute all speakers.' });
    }

    const muted = Boolean(req.body?.muted);
    room.allMuted = muted;

    const speakerIds = getAllNonHostSpeakerIds(room);
    for (const uid of speakerIds) {
      if (muted) {
        room.hostMutedUserIds.add(uid);
      } else {
        room.hostMutedUserIds.delete(uid);
        room.selfMutedUserIds.delete(uid);
      }
      deps.broadcastToRoom(room.id, 'party:mic_updated', {
        roomId: room.id,
        userId: uid,
        isMuted: muted,
        hostMuted: muted,
        byHost: true,
      });
    }

    room.updatedAt = Date.now();
    broadcastRoomState(room);

    return res.json({
      success: true,
      allMuted: room.allMuted,
      affectedCount: speakerIds.length,
      room: serializeRoom(room),
      participants: serializeParticipants(room),
    });
  });

  // 12. Take a Guest Seat (0..guestSeatCount-1) -> Atomically seats user & returns publish-capable RTC credentials
  router.post('/:roomId/seats/take', async (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const actorId = resolveActorId(req);
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.status(404).json({ error: 'Party room not found.' });
    }
    if (!actorId) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (actorId === room.host.id) {
      return res.status(400).json({ error: 'Host is permanently seated on the Host card.' });
    }
    const isProtectedStaff = Boolean(deps.isProtectedPlatformStaff?.(actorId));
    if (!isProtectedStaff && isUserBlockedFromHostRooms(room.host.id, actorId)) {
      return res.status(403).json({ error: 'Access denied.' });
    }
    const takeKick = isProtectedStaff ? null : getActiveKick(room, actorId);
    if (takeKick) {
      return res.status(403).json({ error: 'You were kicked from this room.' });
    }

    pruneExpiredInvites(room);
    const rawSeatIdx = req.body?.seatIndex;
    const requestedSeatIndex =
      typeof rawSeatIdx === 'number' && Number.isInteger(rawSeatIdx) ? rawSeatIdx : null;

    const matchingInviteIdx = room.seatInvites.findIndex((inv) => inv.toUserId === actorId);
    const hasInvite = matchingInviteIdx >= 0;
    const alreadySpeaker = isSeatedSpeaker(room, actorId);
    const isModActor = isHostModerator(room.host.id, actorId);
    const isAdminActor = deps.isVerifiedAdmin(req);
    const isGhostActor = Boolean(deps.isGhostUser?.(actorId));

    // Regular audience members must use the seat request + Host approval process (or accept a Host invitation).
    // Ghost IDs, Authorized Moderators, and Admins may sit directly with zero invite and zero Host approval.
    if (!alreadySpeaker && !hasInvite && !isModActor && !isAdminActor && !isGhostActor) {
      return res.status(403).json({
        error: 'Tap an available seat to send a seat request and wait for Host approval.',
        requiresRequest: true,
      });
    }

    let targetSeatIndex = requestedSeatIndex;
    if (targetSeatIndex !== null) {
      if (targetSeatIndex < 0 || targetSeatIndex >= room.guestSeatCount) {
        return res.status(400).json({ error: `Guest seat must be between 1 and ${room.guestSeatCount}.` });
      }
      if (!isGhostActor && room.lockedSeatIndices.has(targetSeatIndex)) {
        return res.status(403).json({ error: `Seat #${targetSeatIndex + 1} is locked by the Host.` });
      }
      if (room.guestSeats[targetSeatIndex] && room.guestSeats[targetSeatIndex]?.id !== actorId) {
        return res.status(409).json({ error: `Seat #${targetSeatIndex + 1} is already occupied.` });
      }
    } else {
      const inviteSeat = hasInvite ? room.seatInvites[matchingInviteIdx].seatIndex : -1;
      if (
        inviteSeat >= 0 &&
        inviteSeat < room.guestSeatCount &&
        !room.guestSeats[inviteSeat] &&
        (isGhostActor || !room.lockedSeatIndices.has(inviteSeat))
      ) {
        targetSeatIndex = inviteSeat;
      } else {
        targetSeatIndex = findFirstOpenGuestSeatIndex(room);
        if (targetSeatIndex < 0 && isGhostActor) {
          targetSeatIndex = room.guestSeats.findIndex((s) => !s);
        }
      }
    }

    if (targetSeatIndex === null || targetSeatIndex < 0) {
      return res.status(409).json({ error: 'All guest seats are currently full or locked.' });
    }

    const participant = room.participants.get(actorId);
    const userSnapshot =
      participant?.user || sanitizeUserSnapshot(req.body?.user || req.firebaseUser || {}, actorId);

    clearUserFromGuestSeats(room, actorId);
    if (room.vipSeat?.id === actorId) {
      room.vipSeat = null;
    }

    const now = Date.now();
    if (hasInvite) {
      const acceptedInv = room.seatInvites[matchingInviteIdx];
      pushSeatInviteHistory(room, {
        ...acceptedInv,
        status: 'accepted',
        resolvedAt: now,
        assignedSeatIndex: targetSeatIndex,
      });
    }
    room.guestSeats[targetSeatIndex] = userSnapshot;
    room.seatRequests = room.seatRequests.filter((r) => r.user.id !== actorId);
    room.seatInvites = room.seatInvites.filter((inv) => inv.toUserId !== actorId);

    if (room.allMuted && !isGhostActor) {
      room.hostMutedUserIds.add(actorId);
    } else {
      room.selfMutedUserIds.delete(actorId);
    }

    room.participants.set(actorId, {
      user: userSnapshot,
      role: 'guest',
      seatIndex: targetSeatIndex,
      isVipSeat: false,
      isMuted: room.hostMutedUserIds.has(actorId),
      hostMuted: room.hostMutedUserIds.has(actorId),
      joinedAt: participant?.joinedAt || now,
      lastSeen: now,
      connectionState: participant?.connectionState || 'connected',
      isGhostHidden: Boolean(participant?.isGhostHidden || deps.isGhostSilentMode?.(actorId)),
    });
    room.updatedAt = now;

    const rtcCredentials = await issueCredentialsForUser(room, actorId);
    broadcastRoomState(room);
    broadcastDirectoryUpdate(room, 'updated');

    return res.json({
      success: true,
      seatIndex: targetSeatIndex,
      room: serializeRoom(room),
      participants: serializeParticipants(room),
      rtcCredentials,
      serverTime: now,
    });
  });

  // 13. Leave Seat (Guest or VIP steps down to Listener while staying in room & hearing all voices)
  router.post('/:roomId/seats/leave', async (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const actorId = resolveActorId(req);
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.status(404).json({ error: 'Party room not found.' });
    }
    if (!actorId) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (actorId === room.host.id) {
      return res.status(400).json({ error: 'Room Host remains on the Host card. Use Close Room to end the party.' });
    }

    clearUserFromGuestSeats(room, actorId);
    if (room.vipSeat?.id === actorId) {
      room.vipSeat = null;
    }
    room.selfMutedUserIds.delete(actorId);
    room.hostMutedUserIds.delete(actorId);
    room.updatedAt = Date.now();

    deps.getRtcEngineController()?.clearUserTracksInRoom(room.id, actorId);
    const rtcCredentials = await issueCredentialsForUser(room, actorId);
    broadcastRoomState(room);
    broadcastDirectoryUpdate(room, 'updated');

    return res.json({
      success: true,
      room: serializeRoom(room),
      participants: serializeParticipants(room),
      rtcCredentials,
      serverTime: Date.now(),
    });
  });

  // 14. Request a Guest Seat (Listener) or Cancel Seat Request
  router.post('/:roomId/seats/request', (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const actorId = resolveActorId(req);
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.status(404).json({ error: 'Party room not found.' });
    }
    if (!actorId) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (isUserBlockedFromHostRooms(room.host.id, actorId)) {
      return res.status(403).json({ error: 'Access denied.' });
    }
    if (getActiveKick(room, actorId)) {
      return res.status(403).json({ error: 'You were kicked from this room.' });
    }
    if (isSeatedSpeaker(room, actorId)) {
      return res.status(400).json({ error: 'You are already seated.' });
    }

    const now = Date.now();
    if (req.body?.cancel === true) {
      const existing = room.seatRequests.find((r) => r.user.id === actorId);
      if (existing) {
        pushSeatRequestHistory(room, {
          ...existing,
          status: 'cancelled',
          resolvedAt: now,
        });
      }
      room.seatRequests = room.seatRequests.filter((r) => r.user.id !== actorId);
      room.updatedAt = now;
      broadcastRoomState(room);
      return res.json({ success: true, cancelled: true, room: serializeRoom(room) });
    }

    const requestedSeat =
      typeof req.body?.seatIndex === 'number' &&
      Number.isInteger(req.body.seatIndex) &&
      req.body.seatIndex >= 0 &&
      req.body.seatIndex < room.guestSeatCount
        ? req.body.seatIndex
        : -1;

    if (requestedSeat >= 0) {
      if (room.lockedSeatIndices.has(requestedSeat)) {
        return res.status(403).json({ error: `Seat #${requestedSeat + 1} is locked by the Host.` });
      }
      if (room.guestSeats[requestedSeat]) {
        return res.status(409).json({ error: `Seat #${requestedSeat + 1} is already occupied.` });
      }
    } else if (findFirstOpenGuestSeatIndex(room) < 0) {
      return res.status(409).json({ error: 'All guest seats are currently full or locked.' });
    }

    const participant = room.participants.get(actorId);
    const userSnapshot =
      participant?.user || sanitizeUserSnapshot(req.body?.user || req.firebaseUser || {}, actorId);

    const existingIdx = room.seatRequests.findIndex((r) => r.user.id === actorId);
    const entry: PartySeatRequestRecord = {
      id: `req_${now.toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
      user: userSnapshot,
      seatIndex: requestedSeat,
      requestedAt: now,
      status: 'pending',
    };

    if (existingIdx >= 0) {
      room.seatRequests[existingIdx] = entry;
    } else {
      room.seatRequests.push(entry);
    }
    room.updatedAt = now;

    broadcastToManagers(room, 'party:seat_request', {
      roomId: room.id,
      request: entry,
    });
    broadcastRoomState(room);

    return res.json({
      success: true,
      request: entry,
      room: serializeRoom(room),
    });
  });

  // 15. Host/Moderator/Admin Invite Listener to Guest Seat (or Cancel Pending Invite)
  router.post('/:roomId/seats/invite', (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const actorId = resolveActorId(req);
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.status(404).json({ error: 'Party room not found.' });
    }
    if (!canManageRoom(room, actorId, req)) {
      return res.status(403).json({ error: 'Only the room host, a moderator, or an admin can invite guests to seats.' });
    }

    const targetUserId = sanitizeText(req.body?.targetUserId, 128);
    if (!targetUserId || targetUserId === room.host.id) {
      return res.status(400).json({ error: 'Valid targetUserId is required.' });
    }

    const now = Date.now();
    pruneExpiredInvites(room);

    if (req.body?.cancel === true) {
      const existingInv = room.seatInvites.find((i) => i.toUserId === targetUserId);
      if (existingInv) {
        pushSeatInviteHistory(room, {
          ...existingInv,
          status: 'cancelled',
          resolvedAt: now,
        });
      }
      room.seatInvites = room.seatInvites.filter((i) => i.toUserId !== targetUserId);
      room.updatedAt = now;
      broadcastRoomState(room);
      return res.json({ success: true, cancelled: true, room: serializeRoom(room) });
    }

    const targetParticipant = room.participants.get(targetUserId);
    if (!targetParticipant) {
      return res.status(404).json({ error: 'Selected user is no longer in this room.' });
    }
    if (isSeatedSpeaker(room, targetUserId)) {
      return res.status(400).json({ error: 'User is already seated.' });
    }

    let seatIndex =
      typeof req.body?.seatIndex === 'number' && Number.isInteger(req.body.seatIndex)
        ? req.body.seatIndex
        : -1;
    if (
      seatIndex < 0 ||
      seatIndex >= room.guestSeatCount ||
      room.guestSeats[seatIndex] ||
      room.lockedSeatIndices.has(seatIndex)
    ) {
      seatIndex = findFirstOpenGuestSeatIndex(room);
    }
    if (seatIndex < 0) {
      return res.status(409).json({ error: 'No open unlocked guest seats available for invitation.' });
    }

    const invite: PartySeatInviteRecord = {
      id: `inv_${now.toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
      seatIndex,
      toUserId: targetUserId,
      toUserName: targetParticipant.user.name,
      toUserAvatar: targetParticipant.user.avatar,
      fromHost: room.host,
      createdAt: now,
      expiresAt: now + INVITE_TTL_MS,
      status: 'pending',
    };
    room.seatInvites = room.seatInvites.filter((i) => i.toUserId !== targetUserId);
    room.seatInvites.push(invite);
    room.updatedAt = now;

    deps.broadcastToUserInRoom(targetUserId, room.id, 'party:seat_invite', {
      roomId: room.id,
      invite,
    });
    broadcastRoomState(room);

    return res.json({ success: true, invite, room: serializeRoom(room) });
  });

  // 16. Respond to Seat Request (Host/Moderator/Admin) OR Seat Invite (Invited Listener)
  router.post('/:roomId/seats/respond', async (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const actorId = resolveActorId(req);
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.status(404).json({ error: 'Party room not found.' });
    }
    if (!actorId) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    const action = sanitizeText(req.body?.action, 32);
    const now = Date.now();
    const actorName = room.participants.get(actorId)?.user.name || room.host.name;

    if (action === 'accept_request' || action === 'decline_request') {
      if (!canManageRoom(room, actorId, req)) {
        return res.status(403).json({ error: 'Only the room host, a moderator, or an admin can respond to seat requests.' });
      }
      const targetUserId = sanitizeText(req.body?.targetUserId, 128);
      const reqEntry = room.seatRequests.find((r) => r.user.id === targetUserId);
      if (!reqEntry) {
        return res.status(404).json({ error: 'Seat request no longer exists.' });
      }
      room.seatRequests = room.seatRequests.filter((r) => r.user.id !== targetUserId);

      if (action === 'decline_request') {
        pushSeatRequestHistory(room, {
          ...reqEntry,
          status: 'rejected',
          resolvedAt: now,
          resolvedByName: actorName,
        });
        room.updatedAt = now;
        deps.broadcastToUserInRoom(targetUserId, room.id, 'party:seat_request_result', {
          roomId: room.id,
          accepted: false,
        });
        broadcastRoomState(room);
        return res.json({ success: true, accepted: false, room: serializeRoom(room) });
      }

      // Ensure requesting user is still in the room & not already seated (prevents ghosts & duplicate seats)
      const existingP = room.participants.get(targetUserId);
      if (!existingP) {
        pushSeatRequestHistory(room, {
          ...reqEntry,
          status: 'cancelled',
          resolvedAt: now,
          resolvedByName: actorName,
        });
        room.updatedAt = now;
        broadcastRoomState(room);
        return res.status(409).json({ error: 'That user has already left the room.' });
      }
      if (isSeatedSpeaker(room, targetUserId)) {
        pushSeatRequestHistory(room, {
          ...reqEntry,
          status: 'accepted',
          resolvedAt: now,
          resolvedByName: actorName,
          assignedSeatIndex: findGuestSeatIndex(room, targetUserId),
        });
        room.updatedAt = now;
        broadcastRoomState(room);
        return res.status(409).json({ error: `${existingP.user.name} is already seated on stage.` });
      }

      const targetSeat =
        reqEntry.seatIndex >= 0 &&
        reqEntry.seatIndex < room.guestSeatCount &&
        !room.guestSeats[reqEntry.seatIndex] &&
        !room.lockedSeatIndices.has(reqEntry.seatIndex)
          ? reqEntry.seatIndex
          : findFirstOpenGuestSeatIndex(room);

      if (targetSeat < 0) {
        // Put back or mark clean conflict without overwriting occupied seats
        room.seatRequests.unshift(reqEntry);
        return res.status(409).json({ error: 'All guest seats are full or locked.' });
      }

      clearUserFromGuestSeats(room, targetUserId);
      room.guestSeats[targetSeat] = existingP.user;
      // Clear any pending outgoing invites to this user so they cannot be double-seated
      room.seatInvites = room.seatInvites.filter((inv) => inv.toUserId !== targetUserId);

      if (room.allMuted) {
        room.hostMutedUserIds.add(targetUserId);
      } else {
        room.selfMutedUserIds.delete(targetUserId);
      }

      room.participants.set(targetUserId, {
        user: existingP.user,
        role: 'guest',
        seatIndex: targetSeat,
        isVipSeat: false,
        isMuted: room.hostMutedUserIds.has(targetUserId),
        hostMuted: room.hostMutedUserIds.has(targetUserId),
        joinedAt: existingP.joinedAt || now,
        lastSeen: now,
        connectionState: existingP.connectionState || 'connected',
      });
      pushSeatRequestHistory(room, {
        ...reqEntry,
        user: existingP.user,
        status: 'accepted',
        resolvedAt: now,
        resolvedByName: actorName,
        assignedSeatIndex: targetSeat,
      });
      room.updatedAt = now;

      deps.broadcastToUserInRoom(targetUserId, room.id, 'party:seat_request_result', {
        roomId: room.id,
        accepted: true,
        seatIndex: targetSeat,
      });
      broadcastRoomState(room);
      broadcastDirectoryUpdate(room, 'updated');
      return res.json({
        success: true,
        accepted: true,
        seatIndex: targetSeat,
        room: serializeRoom(room),
      });
    }

    if (action === 'accept_invite' || action === 'decline_invite') {
      pruneExpiredInvites(room);
      const inv = room.seatInvites.find((i) => i.toUserId === actorId);
      if (!inv) {
        return res.status(404).json({ error: 'Invitation has expired or was cancelled.' });
      }
      room.seatInvites = room.seatInvites.filter((i) => i.toUserId !== actorId);

      const existingP = room.participants.get(actorId);
      const userSnapshot =
        existingP?.user || sanitizeUserSnapshot(req.body?.user || req.firebaseUser || {}, actorId);

      if (action === 'decline_invite') {
        pushSeatInviteHistory(room, {
          ...inv,
          toUserName: userSnapshot.name,
          toUserAvatar: userSnapshot.avatar,
          status: 'rejected',
          resolvedAt: now,
        });
        room.updatedAt = now;
        broadcastToManagers(room, 'party:seat_invite_result', {
          roomId: room.id,
          accepted: false,
          userId: actorId,
          userName: userSnapshot.name,
          seatIndex: inv.seatIndex,
        });
        broadcastRoomState(room);
        return res.json({ success: true, accepted: false, room: serializeRoom(room) });
      }

      if (isSeatedSpeaker(room, actorId)) {
        const currentSeatIdx = findGuestSeatIndex(room, actorId);
        pushSeatInviteHistory(room, {
          ...inv,
          toUserName: userSnapshot.name,
          toUserAvatar: userSnapshot.avatar,
          status: 'accepted',
          resolvedAt: now,
          assignedSeatIndex: currentSeatIdx >= 0 ? currentSeatIdx : inv.seatIndex,
        });
        room.updatedAt = now;
        broadcastRoomState(room);
        return res.status(409).json({ error: 'You are already seated on stage.' });
      }

      const targetSeat =
        inv.seatIndex >= 0 &&
        inv.seatIndex < room.guestSeatCount &&
        !room.guestSeats[inv.seatIndex] &&
        !room.lockedSeatIndices.has(inv.seatIndex)
          ? inv.seatIndex
          : findFirstOpenGuestSeatIndex(room);

      if (targetSeat < 0) {
        pushSeatInviteHistory(room, {
          ...inv,
          toUserName: userSnapshot.name,
          toUserAvatar: userSnapshot.avatar,
          status: 'expired',
          resolvedAt: now,
        });
        room.updatedAt = now;
        broadcastRoomState(room);
        return res.status(409).json({ error: 'No open seats available right now.' });
      }

      clearUserFromGuestSeats(room, actorId);
      room.guestSeats[targetSeat] = userSnapshot;
      // Clear any pending seat requests for this user so they cannot be double-seated
      room.seatRequests = room.seatRequests.filter((r) => r.user.id !== actorId);

      if (room.allMuted) {
        room.hostMutedUserIds.add(actorId);
      } else {
        room.selfMutedUserIds.delete(actorId);
      }

      room.participants.set(actorId, {
        user: userSnapshot,
        role: 'guest',
        seatIndex: targetSeat,
        isVipSeat: false,
        isMuted: room.hostMutedUserIds.has(actorId),
        hostMuted: room.hostMutedUserIds.has(actorId),
        joinedAt: existingP?.joinedAt || now,
        lastSeen: now,
        connectionState: existingP?.connectionState || 'connected',
      });
      pushSeatInviteHistory(room, {
        ...inv,
        toUserName: userSnapshot.name,
        toUserAvatar: userSnapshot.avatar,
        status: 'accepted',
        resolvedAt: now,
        assignedSeatIndex: targetSeat,
      });
      room.updatedAt = now;

      const rtcCredentials = await issueCredentialsForUser(room, actorId);
      broadcastToManagers(room, 'party:seat_invite_result', {
        roomId: room.id,
        accepted: true,
        userId: actorId,
        userName: userSnapshot.name,
        seatIndex: targetSeat,
      });
      broadcastRoomState(room);
      broadcastDirectoryUpdate(room, 'updated');

      return res.json({
        success: true,
        accepted: true,
        seatIndex: targetSeat,
        room: serializeRoom(room),
        rtcCredentials,
      });
    }

    return res.status(400).json({ error: 'Invalid response action.' });
  });

  // 17. Host/Admin Remove Guest or VIP from Speaking Slot (Demotes to Listener & cuts audio publish)
  router.post('/:roomId/seats/remove', (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const actorId = resolveActorId(req);
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.status(404).json({ error: 'Party room not found.' });
    }
    if (!canManageRoom(room, actorId, req)) {
      return res.status(403).json({ error: 'Only the room host or an admin can remove guests from seats.' });
    }

    const targetUserId = sanitizeText(req.body?.targetUserId, 128);
    const modCheck = canModerateTarget(room, actorId, targetUserId, req);
    if (!modCheck.allowed) {
      return res.status(403).json({ error: modCheck.error || 'Not allowed.' });
    }

    const clearedGuest = clearUserFromGuestSeats(room, targetUserId);
    let clearedVip = false;
    if (room.vipSeat?.id === targetUserId) {
      room.vipSeat = null;
      clearedVip = true;
    }

    if (!clearedGuest && !clearedVip) {
      return res.status(400).json({ error: 'User is not currently on a speaking seat.' });
    }

    room.selfMutedUserIds.delete(targetUserId);
    room.hostMutedUserIds.delete(targetUserId);
    room.updatedAt = Date.now();

    deps.getRtcEngineController()?.clearUserTracksInRoom(room.id, targetUserId);
    deps.broadcastToUserInRoom(targetUserId, room.id, 'party:seat_removed', {
      roomId: room.id,
      targetUserId,
      byHostId: actorId,
    });
    broadcastRoomState(room);
    broadcastDirectoryUpdate(room, 'updated');

    return res.json({
      success: true,
      room: serializeRoom(room),
      participants: serializeParticipants(room),
    });
  });

  // 18. Host/Admin Lock / Unlock Guest Seat (0..guestSeatCount-1)
  router.post('/:roomId/seats/lock', (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const actorId = resolveActorId(req);
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.status(404).json({ error: 'Party room not found.' });
    }
    if (!canManageRoom(room, actorId, req)) {
      return res.status(403).json({ error: 'Only the room host or an admin can lock or unlock seats.' });
    }

    const seatIndex = Number(req.body?.seatIndex);
    const locked = Boolean(req.body?.locked);
    if (!Number.isInteger(seatIndex) || seatIndex < 0 || seatIndex >= room.guestSeatCount) {
      return res.status(400).json({ error: `Valid guest seatIndex (0..${room.guestSeatCount - 1}) is required.` });
    }

    if (locked) {
      const occ = room.guestSeats[seatIndex];
      if (occ && occ.id !== room.host.id && deps.isProtectedPlatformStaff?.(occ.id)) {
        return res.status(403).json({
          error: 'This seat is occupied by a protected account and cannot be locked or cleared.',
        });
      }
      room.lockedSeatIndices.add(seatIndex);
      if (occ && occ.id !== room.host.id) {
        room.guestSeats[seatIndex] = null;
        room.selfMutedUserIds.delete(occ.id);
        room.hostMutedUserIds.delete(occ.id);
        deps.getRtcEngineController()?.clearUserTracksInRoom(room.id, occ.id);
        deps.broadcastToUserInRoom(occ.id, room.id, 'party:seat_removed', {
          roomId: room.id,
          targetUserId: occ.id,
          byHostId: actorId,
          reason: 'seat_locked',
        });
      }
    } else {
      room.lockedSeatIndices.delete(seatIndex);
    }

    room.updatedAt = Date.now();
    broadcastRoomState(room);
    broadcastDirectoryUpdate(room, 'updated');

    return res.json({ success: true, room: serializeRoom(room) });
  });

  // 19. Host/Admin Mute / Unmute Guest or VIP Mic
  router.post('/:roomId/seats/mute', (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const actorId = resolveActorId(req);
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.status(404).json({ error: 'Party room not found.' });
    }
    if (!canManageRoom(room, actorId, req)) {
      return res.status(403).json({ error: 'Only the room host or an admin can control guest microphones.' });
    }

    const targetUserId = sanitizeText(req.body?.targetUserId, 128);
    const muted = Boolean(req.body?.muted);
    const modCheck = canModerateTarget(room, actorId, targetUserId, req);
    if (!modCheck.allowed) {
      return res.status(403).json({ error: modCheck.error || 'Not allowed.' });
    }
    if (!isVipOccupant(room, targetUserId) && findGuestSeatIndex(room, targetUserId) < 0) {
      return res.status(400).json({ error: 'Target user is not currently on a speaking seat.' });
    }

    if (muted) {
      room.hostMutedUserIds.add(targetUserId);
    } else {
      room.hostMutedUserIds.delete(targetUserId);
      room.selfMutedUserIds.delete(targetUserId);
      room.allMuted = false;
    }
    room.updatedAt = Date.now();

    deps.broadcastToRoom(room.id, 'party:mic_updated', {
      roomId: room.id,
      userId: targetUserId,
      isMuted: muted,
      hostMuted: muted,
      byHost: true,
    });
    broadcastRoomState(room);

    return res.json({ success: true, room: serializeRoom(room) });
  });

  // 20. Self Mic Toggle (ONLY Host, VIP, or Seated Guest; respects Host-Mute lock!)
  router.post('/:roomId/mic', (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const actorId = resolveActorId(req);
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.status(404).json({ error: 'Party room not found.' });
    }
    if (!actorId) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    const role = computeAuthoritativeRole(room, actorId);
    if (role === 'listener') {
      return res.status(403).json({
        error: 'Listeners cannot enable a microphone. Take a speaking seat first.',
      });
    }

    const muted = Boolean(req.body?.muted);
    if (!muted && room.hostMutedUserIds.has(actorId)) {
      return res.status(403).json({
        error: 'Your microphone was muted by the Host.',
        hostMuted: true,
      });
    }

    if (muted) {
      room.selfMutedUserIds.add(actorId);
    } else {
      room.selfMutedUserIds.delete(actorId);
    }
    room.updatedAt = Date.now();

    deps.broadcastToRoom(room.id, 'party:mic_updated', {
      roomId: room.id,
      userId: actorId,
      isMuted: muted,
      hostMuted: room.hostMutedUserIds.has(actorId),
      byHost: false,
    });
    broadcastRoomState(room);

    return res.json({
      success: true,
      isMuted: muted,
      hostMuted: room.hostMutedUserIds.has(actorId),
      room: serializeRoom(room),
    });
  });

  // 21. Host/Admin Room Settings Update
  router.patch('/:roomId/settings', (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const actorId = resolveActorId(req);
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.status(404).json({ error: 'Party room not found.' });
    }
    if (!canManageRoom(room, actorId, req)) {
      return res.status(403).json({ error: 'Only the room host or an admin can update room settings.' });
    }

    const body = req.body || {};

    // Check seat layout change first so we never partially apply settings on conflict
    if (body.guestSeatCount !== undefined || body.maxSeats !== undefined) {
      const requested = Number(body.guestSeatCount ?? body.maxSeats);
      if (!isValidGuestSeatCount(requested)) {
        return res.status(400).json({ error: 'Seat layout must be 4, 8, 12, or 16 guest seats.' });
      }
      const hostLevel = typeof room.host.level === 'number' ? room.host.level : 0;
      const isAdmin = deps.isVerifiedAdmin(req);
      if (!isGuestSeatLayoutUnlocked(requested, hostLevel, isAdmin)) {
        const requiredLevel = getRequiredLevelForGuestSeats(requested);
        return res.status(403).json({
          error: `${requested} Guest Seats is locked until Host reaches Level ${requiredLevel} (Current: LV.${hostLevel}). It auto-unlocks at LV.${requiredLevel}.`,
          code: 'SEAT_LAYOUT_LEVEL_LOCKED',
          requiredLevel,
          hostLevel,
          requestedGuestSeatCount: requested,
        });
      }
      const layoutRes = applyGuestSeatLayoutChange(room, requested);
      if ('conflict' in layoutRes) {
        return res.status(409).json({
          error: `Cannot switch to ${requested} guest seats while ${layoutRes.conflict.occupiedCount} guests are seated. Remove or move ${layoutRes.conflict.excessCount} guest${layoutRes.conflict.excessCount === 1 ? '' : 's'} first.`,
          ...layoutRes.conflict,
          room: serializeRoom(room),
        });
      }
    }

    if (typeof body.title === 'string') {
      const cleanTitle = sanitizeText(body.title, 70);
      if (cleanTitle) room.title = cleanTitle;
    }
    if (typeof body.announcement === 'string') {
      room.announcement = sanitizeText(body.announcement, 240);
    }
    if (typeof body.category === 'string' && ALLOWED_CATEGORIES.has(body.category)) {
      room.category = body.category as InternalPartyRoom['category'];
    }
    if (typeof body.allowJoin === 'boolean') {
      room.allowJoin = body.allowJoin;
    }
    if (typeof body.isLocked === 'boolean') {
      room.isLocked = body.isLocked;
    }
    if (typeof body.themeId === 'string') {
      const cleanTheme = sanitizeText(body.themeId, 40).toLowerCase().replace(/[^a-z0-9_-]/g, '');
      if (cleanTheme) {
        room.themeId = cleanTheme;
        if (cleanTheme !== 'custom') {
          room.customBackgroundImage = '';
        }
      }
    }
    if (typeof body.customBackgroundImage === 'string') {
      const cleanCustomBg = sanitizeSafeUrl(body.customBackgroundImage, 360_000);
      room.customBackgroundImage = cleanCustomBg;
      if (cleanCustomBg) {
        room.themeId = 'custom';
      } else if (room.themeId === 'custom') {
        room.themeId = 'royal_violet';
      }
    }
    if (
      body.seatDesign === 'star' ||
      body.seatDesign === 'mic_square' ||
      body.seatDesign === 'mic_round' ||
      body.seatDesign === 'throne' ||
      body.seatDesign === 'crystal' ||
      body.seatDesign === 'cyber'
    ) {
      room.seatDesign = body.seatDesign;
    }

    room.updatedAt = Date.now();
    deps.broadcastToRoom(room.id, 'party:settings_updated', {
      roomId: room.id,
      room: serializeRoom(room),
    });
    broadcastRoomState(room);
    broadcastDirectoryUpdate(room, 'updated');

    return res.json({ success: true, room: serializeRoom(room) });
  });

  // 21b. Host/Admin Synchronized YouTube Music Control
  router.post('/:roomId/music', (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const actorId = resolveActorId(req);
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.status(404).json({ error: 'Party room not found.' });
    }
    if (!canManageRoom(room, actorId, req)) {
      return res.status(403).json({ error: 'Only the room host or an admin can control room music.' });
    }

    const body = req.body || {};
    const action = sanitizeText(body.action, 32).toLowerCase();
    const now = Date.now();
    const ms = room.musicState;
    const livePos = computeLiveMusicPosition(ms, now);

    switch (action) {
      case 'play_track': {
        const track = sanitizeMusicTrackMeta(body.track);
        if (!track) {
          return res.status(400).json({ error: 'Valid YouTube track or link is required.' });
        }
        const existingIdx = ms.queue.findIndex((t) => t.youtubeVideoId === track.youtubeVideoId);
        let targetIdx = existingIdx;
        if (existingIdx >= 0) {
          ms.queue[existingIdx] = { ...ms.queue[existingIdx], ...track };
        } else {
          if (ms.queue.length >= 50) ms.queue.shift();
          ms.queue.push(track);
          targetIdx = ms.queue.length - 1;
        }
        ms.activeTrack = ms.queue[targetIdx];
        ms.currentIndex = targetIdx;
        ms.status = 'playing';
        ms.positionSec = 0;
        ms.audioTransport = 'youtube_sync';
        ms.updatedAt = now;
        ms.updatedBy = actorId || room.host.id;
        break;
      }

      case 'enqueue': {
        const track = sanitizeMusicTrackMeta(body.track);
        if (!track) {
          return res.status(400).json({ error: 'Valid YouTube track is required.' });
        }
        if (ms.queue.length >= 50) {
          return res.status(400).json({ error: 'Music queue is full (max 50 tracks).' });
        }
        const alreadyIdx = ms.queue.findIndex((t) => t.youtubeVideoId === track.youtubeVideoId);
        if (alreadyIdx < 0) {
          ms.queue.push(track);
        }
        const shouldAutoStart =
          body.autoPlay !== false &&
          (!ms.activeTrack || ms.status === 'idle' || ms.status === 'stopped');
        if (shouldAutoStart) {
          const playIdx = alreadyIdx >= 0 ? alreadyIdx : ms.queue.length - 1;
          ms.activeTrack = ms.queue[playIdx];
          ms.currentIndex = playIdx;
          ms.status = 'playing';
          ms.positionSec = 0;
          ms.audioTransport = 'youtube_sync';
        }
        ms.updatedAt = now;
        ms.updatedBy = actorId || room.host.id;
        break;
      }

      case 'play_index': {
        const idx = Number(body.index);
        if (!Number.isInteger(idx) || idx < 0 || idx >= ms.queue.length) {
          return res.status(400).json({ error: 'Invalid queue index.' });
        }
        ms.currentIndex = idx;
        ms.activeTrack = ms.queue[idx];
        ms.status = 'playing';
        ms.positionSec = 0;
        ms.audioTransport = 'youtube_sync';
        ms.updatedAt = now;
        ms.updatedBy = actorId || room.host.id;
        break;
      }

      case 'remove_from_queue': {
        const idx =
          typeof body.index === 'number' && Number.isInteger(body.index)
            ? body.index
            : ms.queue.findIndex((t) => t.id === body.trackId || t.youtubeVideoId === body.videoId);
        if (idx < 0 || idx >= ms.queue.length) {
          return res.status(404).json({ error: 'Track not found in queue.' });
        }
        const wasActive = idx === ms.currentIndex;
        ms.queue.splice(idx, 1);
        if (ms.queue.length === 0) {
          ms.currentIndex = -1;
          ms.activeTrack = null;
          ms.status = 'idle';
          ms.positionSec = 0;
          ms.audioTransport = 'none';
        } else if (wasActive) {
          const nextIdx = Math.min(idx, ms.queue.length - 1);
          ms.currentIndex = nextIdx;
          ms.activeTrack = ms.queue[nextIdx];
          ms.positionSec = 0;
          ms.status = ms.status === 'playing' ? 'playing' : 'paused';
          ms.audioTransport = 'youtube_sync';
        } else if (idx < ms.currentIndex) {
          ms.currentIndex = Math.max(0, ms.currentIndex - 1);
        }
        ms.updatedAt = now;
        ms.updatedBy = actorId || room.host.id;
        break;
      }

      case 'play': {
        if (!ms.activeTrack) {
          if (ms.queue.length === 0) {
            return res.status(400).json({ error: 'No track selected. Search or paste a YouTube song first.' });
          }
          ms.currentIndex = 0;
          ms.activeTrack = ms.queue[0];
          ms.positionSec = 0;
        } else {
          ms.positionSec = livePos;
        }
        ms.status = 'playing';
        ms.audioTransport = 'youtube_sync';
        ms.updatedAt = now;
        ms.updatedBy = actorId || room.host.id;
        break;
      }

      case 'pause': {
        if (!ms.activeTrack) {
          return res.status(400).json({ error: 'No active track to pause.' });
        }
        ms.positionSec = livePos;
        ms.status = 'paused';
        ms.updatedAt = now;
        ms.updatedBy = actorId || room.host.id;
        break;
      }

      case 'seek': {
        if (!ms.activeTrack) {
          return res.status(400).json({ error: 'No active track to seek.' });
        }
        const rawPos = Number(body.positionSec);
        if (!Number.isFinite(rawPos) || rawPos < 0) {
          return res.status(400).json({ error: 'Invalid seek position.' });
        }
        const maxDur = ms.activeTrack.durationSec > 0 ? ms.activeTrack.durationSec : 86400;
        ms.positionSec = Math.max(0, Math.min(maxDur, Math.round(rawPos * 100) / 100));
        ms.updatedAt = now;
        ms.updatedBy = actorId || room.host.id;
        break;
      }

      case 'next': {
        if (ms.queue.length === 0) {
          ms.status = 'stopped';
          ms.activeTrack = null;
          ms.currentIndex = -1;
          ms.positionSec = 0;
          ms.audioTransport = 'none';
        } else if (ms.currentIndex + 1 < ms.queue.length) {
          ms.currentIndex += 1;
          ms.activeTrack = ms.queue[ms.currentIndex];
          ms.positionSec = 0;
          ms.status = 'playing';
          ms.audioTransport = 'youtube_sync';
        } else if (body.autoFromEnded) {
          // Reached end of queue naturally -> stop cleanly
          ms.status = 'stopped';
          ms.positionSec = 0;
        } else {
          // Manual Next wraps around to start of queue
          ms.currentIndex = 0;
          ms.activeTrack = ms.queue[0];
          ms.positionSec = 0;
          ms.status = 'playing';
          ms.audioTransport = 'youtube_sync';
        }
        ms.updatedAt = now;
        ms.updatedBy = actorId || room.host.id;
        break;
      }

      case 'previous': {
        if (ms.queue.length === 0) {
          return res.status(400).json({ error: 'Queue is empty.' });
        }
        if (livePos > 5 && ms.activeTrack) {
          ms.positionSec = 0;
          ms.status = 'playing';
        } else {
          const prevIdx = ms.currentIndex > 0 ? ms.currentIndex - 1 : ms.queue.length - 1;
          ms.currentIndex = prevIdx;
          ms.activeTrack = ms.queue[prevIdx];
          ms.positionSec = 0;
          ms.status = 'playing';
          ms.audioTransport = 'youtube_sync';
        }
        ms.updatedAt = now;
        ms.updatedBy = actorId || room.host.id;
        break;
      }

      case 'volume': {
        const rawVol = Number(body.volume);
        if (!Number.isFinite(rawVol)) {
          return res.status(400).json({ error: 'Invalid volume level.' });
        }
        ms.positionSec = livePos;
        ms.volume = Math.max(0, Math.min(100, Math.round(rawVol)));
        ms.updatedAt = now;
        ms.updatedBy = actorId || room.host.id;
        break;
      }

      case 'stop': {
        ms.status = 'stopped';
        ms.activeTrack = null;
        ms.positionSec = 0;
        ms.audioTransport = 'none';
        ms.updatedAt = now;
        ms.updatedBy = actorId || room.host.id;
        break;
      }

      case 'clear_queue': {
        ms.queue = [];
        ms.currentIndex = -1;
        ms.activeTrack = null;
        ms.status = 'idle';
        ms.positionSec = 0;
        ms.audioTransport = 'none';
        ms.updatedAt = now;
        ms.updatedBy = actorId || room.host.id;
        break;
      }

      default:
        return res.status(400).json({ error: `Unsupported music action: ${action}` });
    }

    room.updatedAt = now;
    broadcastMusicState(room);

    return res.json({
      success: true,
      musicState: serializePartyMusicState(room),
      room: serializeRoom(room),
    });
  });

  // 21c. Host Appoints Permanent Moderator (Max 10 per Host, Applies to Current & Future Streams)
  router.post('/:roomId/moderators/add', (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const actorId = resolveActorId(req);
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.status(404).json({ error: 'Party room not found.' });
    }
    if (!isHostOrAdmin(room, actorId, req)) {
      return res.status(403).json({ error: 'Only the room Host can appoint permanent moderators.' });
    }

    const rawTarget = req.body?.targetUser || {};
    const targetUserId = sanitizeText(req.body?.targetUserId || rawTarget.id, 128);
    if (!targetUserId || targetUserId === room.host.id) {
      return res.status(400).json({ error: 'Valid target user is required.' });
    }

    const map = getHostModeratorsMap(room.host.id);
    if (!map.has(targetUserId) && map.size >= MAX_HOST_MODERATORS) {
      return res.status(400).json({
        error: `Maximum ${MAX_HOST_MODERATORS} permanent moderators allowed. Remove a moderator first.`,
      });
    }

    const participantSnap = room.participants.get(targetUserId)?.user;
    const modRecord: ServerHostModeratorRecord = {
      id: `${room.host.id}_${targetUserId}`,
      hostId: room.host.id,
      moderatorUserId: targetUserId,
      moderatorName: sanitizeText(rawTarget.name || participantSnap?.name, 64) || 'Moderator',
      moderatorUsername: sanitizeText(rawTarget.username || participantSnap?.username, 64) || '',
      moderatorDisplayId: sanitizeText(rawTarget.displayId || participantSnap?.displayId, 32) || '',
      moderatorAvatar: sanitizeSafeUrl(rawTarget.avatar || participantSnap?.avatar || '', 2000),
      assignedByName: room.host.name,
      assignedAt: Date.now(),
    };
    map.set(targetUserId, modRecord);

    const now = Date.now();
    const sysMsg: PartyChatMessageRecord = {
      id: `sys_mod_${now.toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
      roomId: room.id,
      userId: 'system',
      userName: 'Lenzo Party',
      userAvatar: '',
      userLevel: 0,
      text: `🛡️ ${modRecord.moderatorName} is now a permanent Room Moderator!`,
      type: 'system',
      timestamp: now,
    };
    room.messages.push(sysMsg);
    if (room.messages.length > MAX_CHAT_HISTORY) {
      room.messages = room.messages.slice(-MAX_CHAT_HISTORY);
    }

    const list = getHostModeratorsList(room.host.id);
    deps.broadcastToRoom(room.id, 'party:chat', { roomId: room.id, message: sysMsg });
    deps.broadcastToRoom(room.id, 'party:moderators_updated', {
      roomId: room.id,
      hostId: room.host.id,
      moderatorIds: list.map((m) => m.moderatorUserId),
      moderators: list,
      serverTime: now,
    });
    broadcastRoomState(room);

    return res.json({ success: true, moderator: modRecord, moderators: list, room: serializeRoom(room) });
  });

  // 21d. Host Removes Permanent Moderator
  router.post('/:roomId/moderators/remove', (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const actorId = resolveActorId(req);
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.status(404).json({ error: 'Party room not found.' });
    }
    if (!isHostOrAdmin(room, actorId, req)) {
      return res.status(403).json({ error: 'Only the room Host can remove moderators.' });
    }

    const targetUserId = sanitizeText(req.body?.targetUserId || req.body?.moderatorUserId, 128);
    if (!targetUserId) {
      return res.status(400).json({ error: 'targetUserId is required.' });
    }

    const map = getHostModeratorsMap(room.host.id);
    const removed = map.get(targetUserId);
    map.delete(targetUserId);

    const now = Date.now();
    const list = getHostModeratorsList(room.host.id);
    if (removed) {
      const sysMsg: PartyChatMessageRecord = {
        id: `sys_unmod_${now.toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
        roomId: room.id,
        userId: 'system',
        userName: 'Lenzo Party',
        userAvatar: '',
        userLevel: 0,
        text: `${removed.moderatorName} was removed from Room Moderators.`,
        type: 'system',
        timestamp: now,
      };
      room.messages.push(sysMsg);
      deps.broadcastToRoom(room.id, 'party:chat', { roomId: room.id, message: sysMsg });
    }
    deps.broadcastToRoom(room.id, 'party:moderators_updated', {
      roomId: room.id,
      hostId: room.host.id,
      moderatorIds: list.map((m) => m.moderatorUserId),
      moderators: list,
      serverTime: now,
    });
    broadcastRoomState(room);

    return res.json({ success: true, moderators: list, room: serializeRoom(room) });
  });

  // 21e. Host / Moderator Kick User (This Stream / 24h / 7d / 15d)
  router.post('/:roomId/kick', (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const actorId = resolveActorId(req);
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.status(404).json({ error: 'Party room not found.' });
    }

    const rawTarget = req.body?.targetUser || {};
    const targetUserId = sanitizeText(req.body?.targetUserId || rawTarget.id, 128);
    const modCheck = canModerateTarget(room, actorId, targetUserId, req);
    if (!modCheck.allowed) {
      return res.status(403).json({ error: modCheck.error || 'Not allowed to kick this user.' });
    }

    const rawDuration = sanitizeText(req.body?.durationType, 16) as ServerKickDuration;
    const durationType: ServerKickDuration =
      rawDuration === '24h' || rawDuration === '7d' || rawDuration === '15d' ? rawDuration : 'session';
    const now = Date.now();
    const durationMs = KICK_DURATION_MS[durationType];
    const expiresAt = durationMs ? now + durationMs : null;

    const targetParticipant = room.participants.get(targetUserId)?.user;
    const actorName =
      room.participants.get(actorId)?.user?.name ||
      (actorId === room.host.id ? room.host.name : 'Moderator');

    const kickRecord: ServerRoomKickRecord = {
      id: `${room.id}_${targetUserId}`,
      roomId: room.id,
      roomTitle: room.title,
      hostId: room.host.id,
      targetUserId,
      targetUserName: sanitizeText(rawTarget.name || targetParticipant?.name, 64) || 'User',
      targetUserAvatar: sanitizeSafeUrl(rawTarget.avatar || targetParticipant?.avatar || '', 2000),
      durationType,
      kickedBy: actorId,
      kickedByName: actorName,
      kickedAt: now,
      expiresAt,
    };

    if (durationType === 'session') {
      sessionRoomKicks.set(`${room.id}:${targetUserId}`, kickRecord);
    } else {
      hostTimedKicks.set(`${room.host.id}:${targetUserId}`, kickRecord);
    }

    // Notify target user immediately before removing them so their client disconnects cleanly
    const kickReason = `You were kicked by ${actorName} (${KICK_DURATION_LABEL[durationType]}). ${formatRemainingServerKick(kickRecord, now)}`;
    deps.broadcastToUserInRoom(targetUserId, room.id, 'party:kicked', {
      roomId: room.id,
      reason: kickReason,
      kick: kickRecord,
      blocked: false,
      serverTime: now,
    });
    deps.broadcastToUser(targetUserId, 'party:kicked', {
      roomId: room.id,
      reason: kickReason,
      kick: kickRecord,
      blocked: false,
      serverTime: now,
    });

    const sysMsg: PartyChatMessageRecord = {
      id: `sys_kick_${now.toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
      roomId: room.id,
      userId: 'system',
      userName: 'Lenzo Party',
      userAvatar: '',
      userLevel: 0,
      text: `${kickRecord.targetUserName} was kicked (${KICK_DURATION_LABEL[durationType]}) by ${actorName}.`,
      type: 'system',
      timestamp: now,
    };
    room.messages.push(sysMsg);
    if (room.messages.length > MAX_CHAT_HISTORY) {
      room.messages = room.messages.slice(-MAX_CHAT_HISTORY);
    }
    deps.broadcastToRoom(room.id, 'party:chat', { roomId: room.id, message: sysMsg });

    removeParticipantFromRoom(room, targetUserId, 'kicked');

    return res.json({
      success: true,
      kick: kickRecord,
      room: serializeRoom(room),
      participants: serializeParticipants(room),
    });
  });

  // 21f. Host / Moderator Lift Kick Early
  router.post('/:roomId/unkick', (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const actorId = resolveActorId(req);
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.status(404).json({ error: 'Party room not found.' });
    }
    if (!canManageRoom(room, actorId, req)) {
      return res.status(403).json({ error: 'Only the Host or a Moderator can lift kicks.' });
    }
    const targetUserId = sanitizeText(req.body?.targetUserId, 128);
    if (!targetUserId) {
      return res.status(400).json({ error: 'targetUserId is required.' });
    }
    sessionRoomKicks.delete(`${room.id}:${targetUserId}`);
    hostTimedKicks.delete(`${room.host.id}:${targetUserId}`);
    broadcastRoomState(room);
    return res.json({ success: true, room: serializeRoom(room) });
  });

  // 21g. Host / Moderator Block User from Host's Party Rooms
  router.post('/:roomId/block', (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const actorId = resolveActorId(req);
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.status(404).json({ error: 'Party room not found.' });
    }
    const rawTarget = req.body?.targetUser || {};
    const targetUserId = sanitizeText(req.body?.targetUserId || rawTarget.id, 128);
    const modCheck = canModerateTarget(room, actorId, targetUserId, req);
    if (!modCheck.allowed) {
      return res.status(403).json({ error: modCheck.error || 'Not allowed to block this user.' });
    }

    let blockSet = hostRoomBlocks.get(room.host.id);
    if (!blockSet) {
      blockSet = new Set<string>();
      hostRoomBlocks.set(room.host.id, blockSet);
    }
    blockSet.add(targetUserId);

    const now = Date.now();
    const actorName =
      room.participants.get(actorId)?.user?.name ||
      (actorId === room.host.id ? room.host.name : 'Moderator');
    const targetName =
      sanitizeText(rawTarget.name || room.participants.get(targetUserId)?.user?.name, 64) || 'User';

    const reason = `You were blocked from ${room.host.name}'s Party Rooms by ${actorName}.`;
    deps.broadcastToUserInRoom(targetUserId, room.id, 'party:kicked', {
      roomId: room.id,
      reason,
      blocked: true,
      serverTime: now,
    });
    deps.broadcastToUser(targetUserId, 'party:kicked', {
      roomId: room.id,
      reason,
      blocked: true,
      serverTime: now,
    });

    const sysMsg: PartyChatMessageRecord = {
      id: `sys_blk_${now.toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
      roomId: room.id,
      userId: 'system',
      userName: 'Lenzo Party',
      userAvatar: '',
      userLevel: 0,
      text: `${targetName} was blocked from this room by ${actorName}.`,
      type: 'system',
      timestamp: now,
    };
    room.messages.push(sysMsg);
    deps.broadcastToRoom(room.id, 'party:chat', { roomId: room.id, message: sysMsg });

    removeParticipantFromRoom(room, targetUserId, 'blocked');

    return res.json({
      success: true,
      room: serializeRoom(room),
      participants: serializeParticipants(room),
    });
  });

  // 22. Room Chat Message (Rate-Limited, Sanitized, Supports Reply & @Mentions)
  router.post('/:roomId/chat', (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const actorId = resolveActorId(req);
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.status(404).json({ error: 'Party room not found.' });
    }
    if (!actorId) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (actorId !== room.host.id && isUserBlockedFromHostRooms(room.host.id, actorId)) {
      return res.status(403).json({ error: 'You are blocked from this room.' });
    }
    if (getActiveKick(room, actorId)) {
      return res.status(403).json({ error: 'You were kicked from this room.' });
    }

    const now = Date.now();
    const rateKey = `${roomId}:${actorId}`;
    const timestamps = (chatRateWindows.get(rateKey) || []).filter((t) => now - t < CHAT_RATE_WINDOW_MS);
    if (timestamps.length >= CHAT_RATE_MAX) {
      return res.status(429).json({ error: 'You are sending messages too fast. Please wait a second.' });
    }
    timestamps.push(now);
    chatRateWindows.set(rateKey, timestamps);

    const text = sanitizeText(req.body?.text, 300);
    if (!text) {
      return res.status(400).json({ error: 'Message text is required.' });
    }

    let replyTo: PartyChatReplyMeta | undefined;
    if (req.body?.replyTo && typeof req.body.replyTo === 'object') {
      const rId = sanitizeText(req.body.replyTo.messageId, 128);
      const rUid = sanitizeText(req.body.replyTo.userId, 128);
      const rName = sanitizeText(req.body.replyTo.userName, 64);
      const rText = sanitizeText(req.body.replyTo.text, 140);
      if (rId && rName) {
        replyTo = { messageId: rId, userId: rUid, userName: rName, text: rText };
      }
    }

    let mentions: PartyChatMentionMeta[] | undefined;
    if (Array.isArray(req.body?.mentions) && req.body.mentions.length > 0) {
      const cleanMentions = req.body.mentions
        .slice(0, 8)
        .map((m: any) => ({
          userId: sanitizeText(m?.userId, 128),
          userName: sanitizeText(m?.userName, 64),
        }))
        .filter((m: PartyChatMentionMeta) => Boolean(m.userName));
      if (cleanMentions.length > 0) mentions = cleanMentions;
    }

    const participant = room.participants.get(actorId);
    const sender =
      participant?.user || sanitizeUserSnapshot(req.body?.user || req.firebaseUser || {}, actorId);

    const msg: PartyChatMessageRecord = {
      id: `msg_${now.toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      roomId: room.id,
      userId: sender.id,
      userName: sender.name,
      userAvatar: sender.avatar,
      userLevel: sender.level,
      vipLevel: sender.vipLevel,
      isModerator: isHostModerator(room.host.id, sender.id),
      text,
      type: 'chat',
      timestamp: now,
      ...(replyTo ? { replyTo } : {}),
      ...(mentions ? { mentions } : {}),
    };

    room.messages.push(msg);
    if (room.messages.length > MAX_CHAT_HISTORY) {
      room.messages = room.messages.slice(-MAX_CHAT_HISTORY);
    }

    deps.broadcastToRoom(room.id, 'party:chat', {
      roomId: room.id,
      message: msg,
    });

    return res.json({ success: true, message: msg });
  });

  // 22b. Edit Own Comment (Author Only — Syncs Real-Time to All Participants)
  router.patch('/:roomId/chat/:messageId', (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const messageId = sanitizeText(req.params.messageId, 128);
    const actorId = resolveActorId(req);
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.status(404).json({ error: 'Party room not found.' });
    }
    if (!actorId) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const msg = room.messages.find((m) => m.id === messageId);
    if (!msg || msg.type !== 'chat') {
      return res.status(404).json({ error: 'Comment not found.' });
    }
    if (msg.userId !== actorId) {
      return res.status(403).json({ error: 'You can only edit your own comments.' });
    }
    const newText = sanitizeText(req.body?.text, 300);
    if (!newText) {
      return res.status(400).json({ error: 'Updated comment text cannot be empty.' });
    }
    msg.text = newText;
    msg.isEdited = true;
    msg.editedAt = Date.now();

    deps.broadcastToRoom(room.id, 'party:chat_updated', {
      roomId: room.id,
      message: msg,
    });
    return res.json({ success: true, message: msg });
  });

  // 22c. Delete Comment (Author, Host, Moderator, or Admin)
  router.delete('/:roomId/chat/:messageId', (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const messageId = sanitizeText(req.params.messageId, 128);
    const actorId = resolveActorId(req);
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.status(404).json({ error: 'Party room not found.' });
    }
    if (!actorId) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const idx = room.messages.findIndex((m) => m.id === messageId);
    if (idx < 0) {
      return res.status(404).json({ error: 'Comment not found.' });
    }
    const targetMsg = room.messages[idx];
    const isAuthor = targetMsg.userId === actorId;
    const isManager = canManageRoom(room, actorId, req);
    if (!isAuthor && !isManager) {
      return res.status(403).json({ error: 'You can only delete your own comments.' });
    }
    // Moderator cannot delete the Host's own comment
    if (!isAuthor && !isHostOrAdmin(room, actorId, req) && targetMsg.userId === room.host.id) {
      return res.status(403).json({ error: 'Moderators cannot delete the Host’s comment.' });
    }

    room.messages.splice(idx, 1);
    deps.broadcastToRoom(room.id, 'party:chat_deleted', {
      roomId: room.id,
      messageId,
      deletedBy: actorId,
    });
    return res.json({ success: true, messageId });
  });

  // 22d. Clear Entire Room Chat History (Host, Moderator, or Admin)
  router.post('/:roomId/chat/clear', (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const actorId = resolveActorId(req);
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.status(404).json({ error: 'Party room not found.' });
    }
    if (!canManageRoom(room, actorId, req)) {
      return res.status(403).json({ error: 'Only the Host or a Moderator can clear chat history.' });
    }
    const now = Date.now();
    const actorName =
      room.participants.get(actorId)?.user?.name ||
      (actorId === room.host.id ? room.host.name : 'Moderator');
    const systemMessage: PartyChatMessageRecord = {
      id: `sys_clear_${now.toString(36)}`,
      roomId: room.id,
      userId: 'system',
      userName: 'Lenzo Party',
      userAvatar: '',
      userLevel: 0,
      text: `Chat history was cleared by ${actorName}.`,
      type: 'system',
      timestamp: now,
    };
    room.messages = [systemMessage];

    deps.broadcastToRoom(room.id, 'party:chat_cleared', {
      roomId: room.id,
      clearedBy: actorId,
      systemMessage,
    });
    return res.json({ success: true, systemMessage });
  });

  // 23. Synchronized Gift Broadcast (Idempotent by eventId)
  router.post('/:roomId/gift', (req: PartyAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeText(req.params.roomId, 128);
    const actorId = resolveActorId(req);
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') {
      return res.status(404).json({ error: 'Party room not found.' });
    }
    if (!actorId) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    const body = req.body || {};
    const now = Date.now();
    for (const [k, ts] of Array.from(room.giftEventIds.entries())) {
      if (now - ts > GIFT_IDEMPOTENCY_TTL_MS) room.giftEventIds.delete(k);
    }

    const eventId =
      sanitizeText(body.eventId, 128) || `pgift_${now}_${crypto.randomBytes(3).toString('hex')}`;
    if (room.giftEventIds.has(eventId)) {
      return res.json({ success: true, duplicate: true, eventId });
    }
    room.giftEventIds.set(eventId, now);

    const gift = body.gift;
    if (!gift || !gift.id || !gift.name) {
      return res.status(400).json({ error: 'Valid gift payload is required.' });
    }

    const quantity = Math.max(1, Math.min(9999, Math.floor(Number(body.quantity || 1) || 1)));
    const unitCoins = Math.max(0, Math.floor(Number(gift.coins || 0) || 0));
    const recipients: Array<{ id: string; name: string; avatar?: string }> = Array.isArray(body.recipients)
      ? body.recipients
          .filter((r: any) => r && r.id)
          .slice(0, 18)
          .map((r: any) => ({
            id: sanitizeText(r.id, 128),
            name: sanitizeText(r.name, 60) || 'Guest',
            avatar: sanitizeSafeUrl(r.avatar),
          }))
      : [{ id: room.host.id, name: room.host.name, avatar: room.host.avatar }];

    const perRecipientCoins = unitCoins * quantity;
    const totalCoins = perRecipientCoins * Math.max(1, recipients.length);

    for (const rec of recipients) {
      if (rec.id) {
        room.seatCoinsReceived[rec.id] = (room.seatCoinsReceived[rec.id] || 0) + perRecipientCoins;
      }
    }

    const participant = room.participants.get(actorId);
    const sender =
      participant?.user || sanitizeUserSnapshot(body.sender || req.firebaseUser || {}, actorId);

    const recipientLabel =
      recipients.length > 1 ? `All Seated (${recipients.length})` : recipients[0]?.name || room.host.name;

    const chatEntry: PartyChatMessageRecord = {
      id: `gmsg_${now.toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
      roomId: room.id,
      userId: sender.id,
      userName: sender.name,
      userAvatar: sender.avatar,
      userLevel: sender.level,
      vipLevel: sender.vipLevel,
      text: `sent ${quantity}x ${sanitizeText(gift.name, 60)} to ${recipientLabel}`,
      type: 'gift',
      timestamp: now,
    };
    room.messages.push(chatEntry);
    if (room.messages.length > MAX_CHAT_HISTORY) {
      room.messages = room.messages.slice(-MAX_CHAT_HISTORY);
    }

    const comboCount = Math.max(1, Math.min(99999, Math.floor(Number(body.comboCount || 1) || 1)));
    const comboGroupId =
      sanitizeText(body.comboGroupId, 128) ||
      `cgrp_${sender.id.slice(0, 8)}_${(recipients[0]?.id || room.host.id).slice(0, 8)}_${sanitizeText(gift.id, 32)}_${now.toString(36)}`;
    const comboSequence = Math.max(1, Math.floor(Number(body.comboSequence || comboCount) || comboCount));

    const giftPayload = {
      eventId,
      roomId: room.id,
      sender,
      recipient: recipients[0] || room.host,
      recipients,
      gift,
      quantity,
      totalCoins,
      comboCount,
      comboGroupId,
      comboSequence,
      timestamp: now,
      chatMessage: chatEntry,
    };

    deps.recordGiftRankingMetric?.({
      roomId: room.id,
      host: room.host,
      totalCoins,
      senderId: sender.id,
    });

    deps.broadcastToRoom(room.id, 'party:gift', giftPayload);
    broadcastRoomState(room);

    return res.json({
      success: true,
      eventId,
      giftEvent: giftPayload,
      room: serializeRoom(room),
    });
  });

  // ============================================================================
  // WEBSOCKET MESSAGE & DISCONNECT HANDLERS
  // ============================================================================
  function handleWsMessage(ws: any, msg: any): boolean {
    if (!msg || typeof msg.type !== 'string') return false;

    if (msg.type === 'subscribe_party_room' && msg.roomId) {
      const roomId = sanitizeText(msg.roomId, 128);
      ws.subscribedStreamId = undefined;
      ws.subscribedRoomId = roomId;
      if (msg.userId) ws.userId = sanitizeText(msg.userId, 128);

      const room = rooms.get(roomId);
      if (room && room.status !== 'closed') {
        let recoveredFromReconnect = false;
        if (ws.userId) {
          clearUserDisconnectTimer(room, ws.userId);
          const p = room.participants.get(ws.userId);
          if (p) {
            if (p.connectionState !== 'connected') {
              recoveredFromReconnect = true;
            }
            p.lastSeen = Date.now();
            p.connectionState = 'connected';
          }
          if (ws.userId === room.host.id) {
            room.hostPresent = true;
            room.hostLastSeen = Date.now();
          }
        }
        if (recoveredFromReconnect) {
          broadcastRoomState(room);
        }
        if (ws.readyState === 1) {
          ws.send(
            JSON.stringify({
              event: 'party:sync_state',
              payload: {
                roomId: room.id,
                stateVersion: room.stateVersion || 1,
                room: serializeRoom(room),
                participants: serializeParticipants(room),
                messages: room.messages.slice(-60),
                serverTime: Date.now(),
              },
              timestamp: Date.now(),
            })
          );
        }
      }
      return true;
    }

    if (msg.type === 'unsubscribe_party_room') {
      ws.subscribedRoomId = undefined;
      return true;
    }

    if (msg.type === 'party:heartbeat' && msg.roomId) {
      const roomId = sanitizeText(msg.roomId, 128);
      const uid = sanitizeText(ws.userId || msg.userId, 128);
      const room = rooms.get(roomId);
      const now = Date.now();
      if (room && uid) {
        clearUserDisconnectTimer(room, uid);
        const p = room.participants.get(uid);
        if (p) {
          p.lastSeen = now;
          if (msg.connectionState === 'connected' || msg.connectionState === 'reconnecting') {
            p.connectionState = msg.connectionState;
          } else {
            p.connectionState = 'connected';
          }
        }
        if (uid === room.host.id) {
          room.hostPresent = true;
          room.hostLastSeen = now;
        }
      }
      if (ws.readyState === 1) {
        ws.send(
          JSON.stringify({
            event: 'party:heartbeat_ack',
            payload: {
              roomId,
              serverTime: now,
            },
            timestamp: now,
          })
        );
      }
      return true;
    }

    if (msg.type === 'party:speaking' && msg.roomId) {
      const roomId = sanitizeText(msg.roomId, 128);
      const uid = sanitizeText(ws.userId || msg.userId, 128);
      const room = rooms.get(roomId);
      if (!room || !uid) return true;
      const role = computeAuthoritativeRole(room, uid);
      if (role === 'listener') return true;
      const isMuted = room.hostMutedUserIds.has(uid) || room.selfMutedUserIds.has(uid);
      const level = isMuted ? 0 : Math.max(0, Math.min(100, Number(msg.level || 0) || 0));
      deps.broadcastToRoom(roomId, 'party:speaking', {
        roomId,
        userId: uid,
        speaking: !isMuted && level > 6,
        level,
        timestamp: Date.now(),
      });
      return true;
    }

    if (msg.type === 'party:sfu_track_published' && msg.roomId) {
      const roomId = sanitizeText(msg.roomId, 128);
      const uid = sanitizeText(ws.userId || msg.userId, 128);
      const room = rooms.get(roomId);
      if (!room || !uid || room.rtcEngine !== 'CLOUDFLARE_SFU') return true;
      const role = computeAuthoritativeRole(room, uid);
      if (role === 'listener') return true;
      deps.broadcastToRoom(roomId, 'party:sfu_track_published', {
        roomId,
        userId: uid,
        sessionId: sanitizeText(msg.sessionId, 160),
        trackName: sanitizeText(msg.trackName, 160),
        timestamp: Date.now(),
      });
      return true;
    }

    return false;
  }

  function handleWsClose(ws: any) {
    const uid = ws.userId;
    const roomId = ws.subscribedRoomId;
    if (!uid || !roomId) return;
    const room = rooms.get(roomId);
    if (!room || room.status === 'closed') return;
    if (deps.hasOtherSocketInRoom(uid, roomId, ws)) return;

    const p = room.participants.get(uid);
    if (p) {
      p.connectionState = 'reconnecting';
      broadcastRoomState(room);
    }

    clearUserDisconnectTimer(room, uid);
    const graceMs = uid === room.host.id ? HOST_DISCONNECT_GRACE_MS : PARTICIPANT_DISCONNECT_GRACE_MS;
    const timer = setTimeout(() => {
      room.disconnectTimers.delete(uid);
      if (rooms.get(roomId) !== room || room.status === 'closed') return;
      if (deps.hasOtherSocketInRoom(uid, roomId)) return;
      removeParticipantFromRoom(room, uid, 'disconnect_timeout');
    }, graceMs);
    room.disconnectTimers.set(uid, timer);
  }

  function getActiveRoomCounts() {
    return {
      rooms: Array.from(rooms.values())
        .filter((r) => r.status !== 'closed')
        .map((r) => ({
          id: r.id,
          hostId: r.host.id,
          participantCount: r.participants.size,
          guestSeatCount: r.guestSeatCount,
          rtcEngine: r.rtcEngine,
        })),
    };
  }

  function getRoomByChannelName(channelName: string): InternalPartyRoom | null {
    const roomId = channelToRoomId.get(channelName);
    if (!roomId) return null;
    const room = rooms.get(roomId);
    return room && room.status !== 'closed' ? room : null;
  }

  function forceCloseRoom(roomId: string, reason = 'Party Room closed by Lenzo Party Moderation.'): boolean {
    const cleanId = sanitizeText(roomId, 128);
    const room = rooms.get(cleanId);
    if (!room || room.status === 'closed') return false;
    closeRoomAuthoritatively(room, reason);
    return true;
  }

  return {
    router,
    handleWsMessage,
    handleWsClose,
    resolveAuthoritativeRtcRole,
    getActiveRoomCounts,
    getRoomByChannelName,
    forceCloseRoom,
    getActiveRoomCount: () => rooms.size,
  };
}
