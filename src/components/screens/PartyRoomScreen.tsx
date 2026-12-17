import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  AtSign,
  Ban,
  Check,
  ChevronDown,
  Clock,
  Copy,
  CornerUpLeft,
  Crown,
  Disc3,
  Flag,
  Gift,
  Hand,
  Lock,
  Mail,
  Mic,
  MicOff,
  Music2,
  Pause,
  Pencil,
  Play,
  Plus,
  Send,
  Settings,
  Share2,
  ShieldCheck,
  ShieldOff,
  SkipForward,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Trash2,
  Unlock,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  UserX,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  Conversation,
  GiftCelebrationEvent,
  GiftItem,
  HostModeratorRecord,
  PartySeatDesign,
  RoomKickDuration,
  SeatInviteEntry,
  SeatedGiftRecipient,
  SendGiftSettlementResult,
  PlatformStaffRecord,
  UserProfile,
} from '../../types';
import {
  PartyRoomSocketClient,
  partyRoomService,
  type PartyChatMentionMeta,
  type PartyChatMessage,
  type PartyChatReplyMeta,
  type PartyMusicControlPayload,
  type PartyParticipantRecord,
  type PartyParticipantRole,
  type PartyRoomJoinPayload,
  type PartyRoomState,
  type SeatLayoutConflict,
} from '../../services/partyRoomService';
import {
  partyRoomAudioEngine,
  type PartyAudioSnapshot,
} from '../../services/partyRoomAudioEngine';
import { subscribeUserDirectConversations } from '../../services/firestoreService';
import {
  assignHostModerator,
  formatKickDurationLabel,
  formatRemainingKickTime,
  getActiveKickForRoom,
  kickUserFromRoom,
  MAX_HOST_MODERATORS,
  removeHostModerator,
  subscribeHostModerators,
  subscribeMyActiveRoomKicks,
  unkickUserFromRoom,
} from '../../services/roomModerationService';
import { auth } from '../../firebase';
import {
  SELECTABLE_PARTY_SEAT_COUNTS,
  getRequiredLevelForGuestSeats,
  isGuestSeatLayoutUnlocked,
  normalizeGuestSeatCount,
  sanitizeUserLevel,
  type GuestSeatCount,
} from '../../utils/partySeatRules';
import { profileService } from '../../utils/profileService';
import { submitContentReport } from '../../services/reelService';
import { FullScreenGiftOverlay } from '../common/FullScreenGiftOverlay';
import { GiftShopModal, type SendGiftOptions } from './GiftShopModal';
import { PartyInboxDrawer } from '../party/PartyInboxDrawer';
import { PartyThemePicker } from '../party/PartyThemePicker';
import {
  PartyYouTubeAudioSync,
  PartyYouTubeMusicDrawer,
  formatMusicTime,
  type PartyYouTubeAudioSyncHandle,
} from '../party/PartyYouTubeMusicPlayer';
import {
  AnimatedMicSeatEmblem,
  SpeakingWaveBars,
  StarburstAvatarFrame,
  StarSeatEmblem,
} from '../party/PartySeatEmblems';
import {
  PartyJoinEntryBanner,
  type JoinEntryEvent,
} from '../party/PartyJoinEntryBanner';
import {
  ModBadge,
  PartyKickDurationModal,
  PartyReportUserModal,
  type KickTargetUser,
} from '../party/PartyModerationModals';
import { PartyChatFeed } from '../party/PartyChatFeed';
import {
  PartyConcurrentGiftBanners,
  type ActivePartyGiftComboBanner,
} from '../party/PartyConcurrentGiftBanners';
import {
  DEFAULT_PARTY_THEME_ID,
  resolvePartyRoomTheme,
  type PartyThemeId,
} from '../../config/partyRoomThemes';
import {
  acquirePartyScreenWakeLock,
  releasePartyScreenWakeLock,
} from '../../utils/screenWakeLock';
import { preloadAllGiftAssets } from '../../utils/giftMediaCache';
import { StaffRoleTag } from '../common/StaffRoleTag';
import { ModeratorActionPanel } from '../common/ModeratorActionPanel';
import {
  hasGhostSeatBypass,
  isGhostModeActive,
  isVisiblyProtectedStaff,
} from '../../services/platformModerationService';

interface PartyRoomScreenProps {
  initialRoom: PartyRoomState;
  initialJoinPayload?: PartyRoomJoinPayload | null;
  currentUser: UserProfile;
  isAdmin?: boolean;
  canModeratePlatform?: boolean;
  canBanId?: boolean;
  canDropBroadcast?: boolean;
  myPlatformStaff?: PlatformStaffRecord | null;
  isMinimized?: boolean;
  exitSignal?: number;
  onMinimize: () => void;
  onClose: () => void;
  onRoomUpdated?: (room: PartyRoomState) => void;
  onAudioStateChange?: (snap: PartyAudioSnapshot) => void;
  onSelectUser?: (user: UserProfile) => void;
  onToggleFollow?: (userId: string) => Promise<boolean | void> | void;
  onOpenWallet: () => void;
  onBlockUser?: (user: UserProfile) => Promise<{ success?: boolean; error?: string } | void> | void;
  onKickedOut?: (reason: string) => void;
  onSendGift: (
    gift: GiftItem,
    quantity: number,
    recipients: UserProfile[],
    options?: SendGiftOptions & { roomId?: string }
  ) => Promise<SendGiftSettlementResult | void> | void;
}

type ManageTab = 'layout' | 'themes' | 'seats' | 'vip' | 'moderation' | 'permissions';
type InviteDrawerTab = 'requests' | 'outgoing' | 'audience';

const QUICK_EMOJIS = [
  '🔥', '❤️', '😂', '👏', '🎉', '😍', '👑', '💎',
  '🎤', '🎶', '✨', '🙌', '💜', '🥳', '💯', '🚀',
  '🌹', '😎', '🫶', '⚡', '💫', '🥂', '🎵', '👍',
];

function getInitial(name?: string): string {
  const clean = (name || 'U').trim();
  return clean ? clean.charAt(0).toUpperCase() : 'U';
}

export const PartyRoomScreen: React.FC<PartyRoomScreenProps> = ({
  initialRoom,
  initialJoinPayload = null,
  currentUser,
  isAdmin = false,
  canModeratePlatform = false,
  canBanId = true,
  canDropBroadcast = true,
  myPlatformStaff = null,
  isMinimized = false,
  exitSignal = 0,
  onMinimize,
  onClose,
  onRoomUpdated,
  onAudioStateChange,
  onSelectUser,
  onToggleFollow,
  onOpenWallet,
  onBlockUser,
  onKickedOut,
  onSendGift,
}) => {
  const canGhostDirectSeat = hasGhostSeatBypass(myPlatformStaff);
  const isGhostSilentParty = isGhostModeActive(myPlatformStaff);
  const isGhostSilentPartyRef = useRef(isGhostSilentParty);
  isGhostSilentPartyRef.current = isGhostSilentParty;
  const [room, setRoom] = useState<PartyRoomState>(initialJoinPayload?.room || initialRoom);
  const [participants, setParticipants] = useState<PartyParticipantRecord[]>(
    initialJoinPayload?.participants || []
  );
  const [messages, setMessages] = useState<PartyChatMessage[]>(
    initialJoinPayload?.messages || []
  );
  const [audioSnap, setAudioSnap] = useState<PartyAudioSnapshot>(() =>
    partyRoomAudioEngine.getSnapshot()
  );
  const [remoteSpeakingMap, setRemoteSpeakingMap] = useState<Record<string, number>>({});
  const [chatInput, setChatInput] = useState('');
  const [isEmojiOpen, setIsEmojiOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [pendingInvite, setPendingInvite] = useState<SeatInviteEntry | null>(null);

  // Drawers & Modals
  const [isParticipantsOpen, setIsParticipantsOpen] = useState(false);
  const [isManageOpen, setIsManageOpen] = useState(false);
  const [manageTab, setManageTab] = useState<ManageTab>('layout');
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [inviteTab, setInviteTab] = useState<InviteDrawerTab>('requests');
  const [inviteSeatIndex, setInviteSeatIndex] = useState<number | null>(null);
  const [inviteClockNow, setInviteClockNow] = useState<number>(() => Date.now());
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isGiftShopOpen, setIsGiftShopOpen] = useState(false);
  const [giftTargetUser, setGiftTargetUser] = useState<UserProfile | null>(null);
  const [isInboxOpen, setIsInboxOpen] = useState(false);
  const [inboxTargetUser, setInboxTargetUser] = useState<UserProfile | null>(null);
  const [inboxConversations, setInboxConversations] = useState<Conversation[]>([]);
  const [isMusicOpen, setIsMusicOpen] = useState(false);
  const [isLocalMusicMuted, setIsLocalMusicMuted] = useState(false);
  const [localMusicVolume, setLocalMusicVolume] = useState(100);
  const [musicAutoplayBlocked, setMusicAutoplayBlocked] = useState(false);
  const [musicProgress, setMusicProgress] = useState<{ pos: number; dur: number }>({
    pos: 0,
    dur: 0,
  });
  const [selectedSeatModal, setSelectedSeatModal] = useState<
    { kind: 'host' } | { kind: 'vip' } | { kind: 'guest'; index: number } | null
  >(null);
  const [movingUserId, setMovingUserId] = useState<string | null>(null);
  const [isExitConfirmOpen, setIsExitConfirmOpen] = useState(false);

  // Dynamic Seat Layout Conflict State (NEVER auto-removes guests!)
  const [layoutConflict, setLayoutConflict] = useState<SeatLayoutConflict | null>(null);
  const [layoutBusy, setLayoutBusy] = useState(false);
  const [themeBusy, setThemeBusy] = useState(false);

  // Settings form state
  const [editTitle, setEditTitle] = useState(room.title);
  const [editAnnouncement, setEditAnnouncement] = useState(room.announcement || '');
  const [editAllowJoin, setEditAllowJoin] = useState<boolean>(room.allowJoin !== false);
  const [editIsLocked, setEditIsLocked] = useState<boolean>(Boolean(room.isLocked));
  const [savingSettings, setSavingSettings] = useState(false);

  // Real-time Join Entry Ribbon Queue ("جوائننگ کی پٹی")
  const [joinEntryQueue, setJoinEntryQueue] = useState<JoinEntryEvent[]>([]);

  // Interactive Chat: Reply, Edit, @Mention
  const [replyTarget, setReplyTarget] = useState<PartyChatReplyMeta | null>(null);
  const [editingMessage, setEditingMessage] = useState<PartyChatMessage | null>(null);
  const [activeMentions, setActiveMentions] = useState<PartyChatMentionMeta[]>([]);
  const [isMentionPickerOpen, setIsMentionPickerOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState('');

  // Permanent Moderators, Follow, Report & Kick/Block Modals
  const [firestoreModerators, setFirestoreModerators] = useState<HostModeratorRecord[]>([]);
  const [kickTarget, setKickTarget] = useState<KickTargetUser | null>(null);
  const [isKickSubmitting, setIsKickSubmitting] = useState(false);
  const [reportTarget, setReportTarget] = useState<KickTargetUser | null>(null);
  const [isReportSubmitting, setIsReportSubmitting] = useState(false);
  const [followingMap, setFollowingMap] = useState<Record<string, boolean>>({});
  const [selectedUserModal, setSelectedUserModal] = useState<UserProfile | null>(null);

  // Concurrent multi-sender gift banners & non-dropping full-screen celebration queue
  const [giftCelebrationQueue, setGiftCelebrationQueue] = useState<GiftCelebrationEvent[]>([]);
  const optimisticGiftEventIdsRef = useRef<Set<string>>(new Set());
  const [activeGiftBanners, setActiveGiftBanners] = useState<ActivePartyGiftComboBanner[]>([]);

  const socketRef = useRef<PartyRoomSocketClient | null>(null);
  const ytAudioRef = useRef<PartyYouTubeAudioSyncHandle | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const exitingRef = useRef(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const giftBannerTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const lastRoleRef = useRef<PartyParticipantRole>('listener');
  const lastExitSignalRef = useRef(exitSignal);
  const lastAppliedStateVersionRef = useRef<number>(0);
  const lastParentRoomSigRef = useRef<string>('');
  const wasSocketConnectedRef = useRef<boolean>(false);
  const roleSyncQueueRef = useRef<Promise<void>>(Promise.resolve());
  const onRoomUpdatedRef = useRef(onRoomUpdated);
  const onAudioStateChangeRef = useRef(onAudioStateChange);
  const onCloseRef = useRef(onClose);
  const onKickedOutRef = useRef(onKickedOut);

  useEffect(() => {
    onRoomUpdatedRef.current = onRoomUpdated;
  }, [onRoomUpdated]);

  useEffect(() => {
    onAudioStateChangeRef.current = onAudioStateChange;
  }, [onAudioStateChange]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    onKickedOutRef.current = onKickedOut;
  }, [onKickedOut]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(null), 2600);
  }, []);

  const roomId = room.id;
  const roomCode = room.roomCode || room.displayId || room.id.slice(-6).toUpperCase();
  const isHost = room.host?.id === currentUser.id;

  // Merge backend + Firestore permanent moderators (capped at MAX_HOST_MODERATORS = 10)
  const roomModerators = useMemo<HostModeratorRecord[]>(() => {
    const byId = new Map<string, HostModeratorRecord>();
    for (const m of room.moderators || []) {
      if (m?.moderatorUserId) byId.set(m.moderatorUserId, m);
    }
    for (const m of firestoreModerators) {
      if (m?.moderatorUserId && !byId.has(m.moderatorUserId)) {
        byId.set(m.moderatorUserId, m);
      }
    }
    return Array.from(byId.values()).slice(0, MAX_HOST_MODERATORS);
  }, [room.moderators, firestoreModerators]);

  const moderatorIdsSet = useMemo(() => {
    const ids = new Set<string>(room.moderatorIds || []);
    for (const m of roomModerators) {
      if (m.moderatorUserId) ids.add(m.moderatorUserId);
    }
    return ids;
  }, [room.moderatorIds, roomModerators]);

  const isLocalModerator = !isHost && moderatorIdsSet.has(currentUser.id);
  const canManage = isHost || isLocalModerator || Boolean(isAdmin);

  const canModerateUser = useCallback(
    (targetUserId?: string | null): boolean => {
      if (!canManage || !targetUserId) return false;
      if (targetUserId === room.host?.id || targetUserId === currentUser.id) return false;
      // Official Moderators and Official IDs can NEVER be kicked or blocked by anyone
      if (isVisiblyProtectedStaff(targetUserId)) {
        return false;
      }
      // Moderators can NEVER kick, mute, remove, or block other Moderators or the Host
      if (isLocalModerator && !isHost && !isAdmin && moderatorIdsSet.has(targetUserId)) {
        return false;
      }
      return true;
    },
    [canManage, room.host?.id, currentUser.id, isLocalModerator, isHost, isAdmin, moderatorIdsSet]
  );

  // Keep screen permanently awake during active Party Room participation (Host, VIP, Guest, Viewer & minimized)
  useEffect(() => {
    const wakeOwnerId = `party_room_${roomId}_${currentUser.id}`;
    void acquirePartyScreenWakeLock(wakeOwnerId);
    return () => {
      void releasePartyScreenWakeLock(wakeOwnerId);
    };
  }, [roomId, currentUser.id]);

  // Background-preload gift media after room & voice join complete (non-blocking)
  useEffect(() => {
    preloadAllGiftAssets(undefined, { delayMs: 800 });
  }, [roomId]);

  // Subscribe to permanent Firestore host moderators (deferred slightly so room entry & voice connect first)
  useEffect(() => {
    if (!room.host?.id) return;
    let unsub: (() => void) | null = null;
    const timer = setTimeout(() => {
      unsub = subscribeHostModerators(room.host.id, (mods) => {
        setFirestoreModerators(mods);
        if (room.host.id === currentUser.id && mods.length > 0) {
          void partyRoomService.syncHostModerators(room.host.id, mods).catch(() => {});
        }
      });
    }, 140);
    return () => {
      clearTimeout(timer);
      unsub?.();
    };
  }, [room.host?.id, currentUser.id]);

  // Subscribe to Firestore active room kicks targeting currentUser (deferred slightly for instant entry)
  useEffect(() => {
    if (isHost) return;
    let unsub: (() => void) | null = null;
    const timer = setTimeout(() => {
      unsub = subscribeMyActiveRoomKicks(currentUser.id, (kicks) => {
        if (exitingRef.current) return;
        const activeKick = getActiveKickForRoom(kicks, roomId, room.host?.id, Date.now(), currentUser.id);
        if (activeKick) {
          exitingRef.current = true;
          const msg = `You were removed from this room (${formatKickDurationLabel(activeKick.durationType)} · ${formatRemainingKickTime(activeKick)}).`;
          void releasePartyScreenWakeLock(`party_room_${roomId}_${currentUser.id}`);
          socketRef.current?.disconnect();
          socketRef.current = null;
          void partyRoomAudioEngine.disconnect().catch(() => {});
          onKickedOutRef.current?.(msg);
          showToast(msg);
          setTimeout(() => onCloseRef.current(), 350);
        }
      });
    }, 180);
    return () => {
      clearTimeout(timer);
      unsub?.();
    };
  }, [isHost, currentUser.id, roomId, room.host?.id, showToast]);

  const hostLevel = useMemo(
    () =>
      sanitizeUserLevel(
        isHost ? Math.max(room.host?.level || 0, currentUser.level || 0) : room.host?.level
      ),
    [isHost, room.host?.level, currentUser.level]
  );

  const guestSeatCount: GuestSeatCount = useMemo(
    () => normalizeGuestSeatCount(room.guestSeatCount ?? room.maxSeats ?? 8),
    [room.guestSeatCount, room.maxSeats]
  );

  const activeSeatDesign: 'star' | 'mic_square' | 'mic_round' = useMemo(() => {
    if (room.seatDesign === 'mic_square') return 'mic_square';
    if (room.seatDesign === 'mic_round') return 'mic_round';
    return 'star';
  }, [room.seatDesign]);

  const guestSeats = useMemo<(UserProfile | null)[]>(() => {
    const out: (UserProfile | null)[] = Array(guestSeatCount).fill(null);
    if (Array.isArray(room.guestSeats)) {
      for (let i = 0; i < Math.min(guestSeatCount, room.guestSeats.length); i++) {
        out[i] = room.guestSeats[i] || null;
      }
    }
    return out;
  }, [room.guestSeats, guestSeatCount]);

  const vipUser = room.vipSeat || null;

  const myGuestSeatIndex = useMemo(
    () => guestSeats.findIndex((s) => s?.id === currentUser.id),
    [guestSeats, currentUser.id]
  );
  const isLocalVip = Boolean(vipUser && vipUser.id === currentUser.id);

  const myRole: PartyParticipantRole = isHost
    ? 'host'
    : isLocalVip
    ? 'vip'
    : myGuestSeatIndex >= 0
    ? 'guest'
    : 'listener';

  const isLocalSpeaker = myRole === 'host' || myRole === 'vip' || myRole === 'guest';

  const isLocalHostMuted = Boolean(room.hostMutedUserIds?.includes(currentUser.id));

  const lockedSeatsSet = useMemo(
    () => new Set(room.lockedSeatIndices || []),
    [room.lockedSeatIndices]
  );

  const participantMuteMap = useMemo(() => {
    const map = new Map<string, { isMuted: boolean; hostMuted: boolean }>();
    for (const p of participants) {
      map.set(p.user.id, { isMuted: p.isMuted, hostMuted: p.hostMuted });
    }
    return map;
  }, [participants]);

  const myPendingSeatRequest = useMemo(
    () => room.seatRequests?.find((r) => r.user?.id === currentUser.id) || null,
    [room.seatRequests, currentUser.id]
  );

  const hasPendingSeatRequest = Boolean(myPendingSeatRequest);

  const activeOutgoingInvites = useMemo(
    () => (room.seatInvites || []).filter((inv) => inv.expiresAt > inviteClockNow),
    [room.seatInvites, inviteClockNow]
  );

  const activeIncomingInvite = useMemo<SeatInviteEntry | null>(() => {
    const fromRoom = (room.seatInvites || []).find(
      (inv) => inv.toUserId === currentUser.id && inv.expiresAt > inviteClockNow
    );
    if (fromRoom) return fromRoom;
    if (pendingInvite && pendingInvite.expiresAt > inviteClockNow) return pendingInvite;
    return null;
  }, [room.seatInvites, currentUser.id, pendingInvite, inviteClockNow]);

  // Clear stale transient pendingInvite once backend removes/resolves/expires it
  useEffect(() => {
    if (!pendingInvite) return;
    const stillInRoom = (room.seatInvites || []).some(
      (inv) => inv.toUserId === currentUser.id && inv.expiresAt > Date.now()
    );
    if (!stillInRoom || pendingInvite.expiresAt <= Date.now()) {
      setPendingInvite(null);
    }
  }, [room.seatInvites, currentUser.id, pendingInvite]);

  // Keep expiry countdown fresh while the Invite drawer or incoming invite banner is visible
  useEffect(() => {
    if (!isInviteOpen && !activeIncomingInvite) return;
    setInviteClockNow(Date.now());
    const id = setInterval(() => setInviteClockNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [isInviteOpen, Boolean(activeIncomingInvite)]);

  const pendingRequestsCount = room.seatRequests?.length || 0;
  const topInviteBadgeCount = canManage
    ? pendingRequestsCount
    : (activeIncomingInvite ? 1 : 0) + (hasPendingSeatRequest ? 1 : 0);

  const openInviteDrawer = useCallback(
    (tab?: InviteDrawerTab, seatIdx?: number | null) => {
      setInviteSeatIndex(typeof seatIdx === 'number' ? seatIdx : null);
      if (tab) {
        setInviteTab(tab);
      } else if (canManage) {
        setInviteTab(
          (room.seatRequests?.length || 0) > 0
            ? 'requests'
            : (room.seatInvites || []).some((inv) => inv.expiresAt > Date.now())
            ? 'outgoing'
            : 'audience'
        );
      }
      setIsInviteOpen(true);
    },
    [canManage, room.seatRequests, room.seatInvites]
  );

  const onlineCount = Math.max(participants.length, room.numericParticipants || 1);

  const listenersList = useMemo(
    () =>
      participants.filter(
        (p) =>
          p.user.id !== room.host.id &&
          p.user.id !== vipUser?.id &&
          !guestSeats.some((g) => g?.id === p.user.id)
      ),
    [participants, room.host.id, vipUser?.id, guestSeats]
  );

  const occupiedGuests = useMemo(() => {
    const out: Array<{ seatIndex: number; seatNumber: number; user: UserProfile }> = [];
    guestSeats.forEach((u, idx) => {
      if (u) out.push({ seatIndex: idx, seatNumber: idx + 1, user: u });
    });
    return out;
  }, [guestSeats]);

  // Seated gift recipients (Host + VIP + Seated Guests)
  const seatedRecipients = useMemo<SeatedGiftRecipient[]>(() => {
    const list: SeatedGiftRecipient[] = [];
    const seen = new Set<string>();
    if (room.host?.id) {
      seen.add(room.host.id);
      list.push({ seatIndex: 0, user: room.host, isHost: true });
    }
    if (vipUser?.id && !seen.has(vipUser.id)) {
      seen.add(vipUser.id);
      list.push({ seatIndex: 1, user: vipUser, isHost: false });
    }
    guestSeats.forEach((u, idx) => {
      if (u && !seen.has(u.id)) {
        seen.add(u.id);
        list.push({ seatIndex: idx + 2, user: u, isHost: false });
      }
    });
    return list;
  }, [room.host, vipUser, guestSeats]);

  // Keep parent room state synchronized only when room-level summary fields change
  // (prevents full App.tsx re-render cascades on minor ticks under 10+ user load)
  useEffect(() => {
    const seatsSig = (room.guestSeats || []).map((s) => s?.id || '').join(',');
    const sig = `${room.id}|${room.title}|${room.numericParticipants}|${room.status}|${room.guestSeatCount}|${room.vipSeat?.id || ''}|${seatsSig}|${room.musicState?.status || ''}|${room.themeId || ''}`;
    if (sig === lastParentRoomSigRef.current) return;
    lastParentRoomSigRef.current = sig;
    onRoomUpdatedRef.current?.(room);
  }, [room]);

  // Keep settings form synced when opening Settings drawer
  useEffect(() => {
    if (isSettingsOpen) {
      setEditTitle(room.title);
      setEditAnnouncement(room.announcement || '');
      setEditAllowJoin(room.allowJoin !== false);
      setEditIsLocked(Boolean(room.isLocked));
    }
  }, [isSettingsOpen, room.title, room.announcement, room.allowJoin, room.isLocked]);

  // Auto-update conflict state if occupied guests decrease while conflict banner is open
  useEffect(() => {
    if (!layoutConflict) return;
    const count = occupiedGuests.length;
    if (count <= layoutConflict.targetCapacity) {
      setLayoutConflict((prev) =>
        prev
          ? {
              ...prev,
              occupiedCount: count,
              excessCount: 0,
              occupiedGuests,
            }
          : null
      );
    } else {
      setLayoutConflict((prev) =>
        prev
          ? {
              ...prev,
              occupiedCount: count,
              excessCount: count - prev.targetCapacity,
              occupiedGuests,
            }
          : null
      );
    }
  }, [occupiedGuests, layoutConflict?.targetCapacity]);

  // Auto-scroll chat to latest message (including when capped at 120 messages)
  const latestMessageId = messages.length > 0 ? messages[messages.length - 1]?.id : '';
  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length, latestMessageId]);

  // Clean Exit Handler
  const handleCleanExit = useCallback(
    async (closeRoomForAll = false) => {
      if (exitingRef.current) return;
      exitingRef.current = true;
      setIsExitConfirmOpen(false);
      void releasePartyScreenWakeLock(`party_room_${roomId}_${currentUser.id}`);
      socketRef.current?.disconnect();
      socketRef.current = null;
      await partyRoomAudioEngine.disconnect().catch(() => {});
      void partyRoomService.leaveRoom(roomId, currentUser.id, closeRoomForAll);
      onCloseRef.current();
    },
    [roomId, currentUser.id]
  );

  useEffect(() => {
    if (exitSignal !== lastExitSignalRef.current) {
      lastExitSignalRef.current = exitSignal;
      void handleCleanExit(false);
    }
  }, [exitSignal, handleCleanExit]);

  // Subscribe to audio engine snapshots
  useEffect(() => {
    const unsub = partyRoomAudioEngine.subscribe((snap) => {
      setAudioSnap(snap);
      onAudioStateChangeRef.current?.(snap);
    });
    return unsub;
  }, []);

  // Subscribe to real Firestore direct Inbox conversations (deferred slightly so room entry stays instant)
  useEffect(() => {
    let unsub: (() => void) | null = null;
    const timer = setTimeout(() => {
      unsub = subscribeUserDirectConversations(currentUser.id, (convs) => {
        setInboxConversations(convs);
      });
    }, 220);
    return () => {
      clearTimeout(timer);
      unsub?.();
    };
  }, [currentUser.id]);

  const totalInboxUnread = useMemo(
    () => inboxConversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0),
    [inboxConversations]
  );

  const openInboxForUser = useCallback((user?: UserProfile | null) => {
    setIsEmojiOpen(false);
    setSelectedSeatModal(null);
    setIsParticipantsOpen(false);
    setInboxTargetUser(user && user.id !== currentUser.id ? user : null);
    setIsInboxOpen(true);
  }, [currentUser.id]);

  // Main Lifecycle: Join Room + Connect Audio Engine + Subscribe Real-Time WebSocket
  useEffect(() => {
    let cancelled = false;
    exitingRef.current = false;

    const boot = async () => {
      try {
        let payload =
          initialJoinPayload && initialJoinPayload.room.id === initialRoom.id
            ? initialJoinPayload
            : null;
        if (!payload) {
          payload = await partyRoomService.joinRoom(initialRoom.id, currentUser, {
            silentGhost: isGhostSilentPartyRef.current,
          });
        }
        if (cancelled) return;

        setRoom(payload.room);
        setParticipants(payload.participants || []);
        setMessages(payload.messages || []);
        const initialRole: PartyParticipantRole =
          payload.room.host.id === currentUser.id
            ? 'host'
            : payload.room.vipSeat?.id === currentUser.id
            ? 'vip'
            : (payload.room.guestSeats || []).some((s) => s?.id === currentUser.id)
            ? 'guest'
            : 'listener';
        lastRoleRef.current = initialRole;

        lastAppliedStateVersionRef.current = 0;
        wasSocketConnectedRef.current = false;

        const socket = new PartyRoomSocketClient(payload.room.id, currentUser.id, {
          onSocketStatus: (connected) => {
            if (cancelled) return;
            if (connected) {
              if (wasSocketConnectedRef.current) {
                const snap = partyRoomAudioEngine.getSnapshot();
                if (snap.connectionState !== 'connected' && snap.connectionState !== 'connecting') {
                  void partyRoomAudioEngine.forceReconnect().catch(() => {});
                }
              }
              wasSocketConnectedRef.current = true;
            }
          },
          onSyncState: ({ room: nextRoom, participants: nextParts, messages: nextMsgs, stateVersion }) => {
            if (cancelled) return;
            if (typeof stateVersion === 'number' && stateVersion > 0) {
              if (stateVersion < lastAppliedStateVersionRef.current) return;
              lastAppliedStateVersionRef.current = stateVersion;
            }
            setRoom(nextRoom);
            setParticipants(nextParts || []);
            if (Array.isArray(nextMsgs) && nextMsgs.length > 0) {
              setMessages(nextMsgs);
            }
          },
          onState: ({ room: nextRoom, participants: nextParts, stateVersion }) => {
            if (cancelled) return;
            if (typeof stateVersion === 'number' && stateVersion > 0) {
              if (stateVersion < lastAppliedStateVersionRef.current) return;
              lastAppliedStateVersionRef.current = stateVersion;
            }
            setRoom(nextRoom);
            if (Array.isArray(nextParts)) setParticipants(nextParts);
          },
          onParticipantJoined: ({ participant, isFreshJoin, isModerator, joinMessage }) => {
            if (cancelled || !participant?.user?.id) return;
            setParticipants((prev) => {
              const filtered = prev.filter((p) => p.user.id !== participant.user.id);
              return [...filtered, participant];
            });
            if (joinMessage) {
              setMessages((prev) => {
                if (prev.some((m) => m.id === joinMessage.id)) return prev;
                return [...prev.slice(-119), joinMessage];
              });
            }
            if (isFreshJoin !== false) {
              const entry: JoinEntryEvent = {
                id: `join_${participant.user.id}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                userId: participant.user.id,
                userName: participant.user.name,
                userAvatar: participant.user.avatar || '',
                userLevel: typeof participant.user.level === 'number' ? participant.user.level : 0,
                vipLevel: Number(participant.user.vipLevel || 0),
                isModerator: Boolean(isModerator || participant.isModerator),
                isHost: participant.role === 'host',
                timestamp: Date.now(),
              };
              setJoinEntryQueue((prev) => [...prev.slice(-10), entry]);
            }
          },
          onParticipantLeft: ({ userId, leaveMessage }) => {
            if (cancelled || !userId) return;
            setParticipants((prev) => prev.filter((p) => p.user.id !== userId));
            if (leaveMessage) {
              setMessages((prev) => {
                if (prev.some((m) => m.id === leaveMessage.id)) return prev;
                return [...prev.slice(-119), leaveMessage];
              });
            }
          },
          onChat: (msg) => {
            if (cancelled) return;
            setMessages((prev) => {
              if (prev.some((m) => m.id === msg.id)) return prev;
              return [...prev.slice(-119), msg];
            });
          },
          onChatUpdated: (updatedMsg) => {
            if (cancelled) return;
            setMessages((prev) =>
              prev.map((m) => (m.id === updatedMsg.id ? { ...m, ...updatedMsg } : m))
            );
          },
          onChatDeleted: ({ messageId }) => {
            if (cancelled) return;
            setMessages((prev) => prev.filter((m) => m.id !== messageId));
          },
          onChatCleared: ({ systemMessage }) => {
            if (cancelled) return;
            setMessages(systemMessage ? [systemMessage] : []);
          },
          onModeratorsUpdated: ({ moderatorIds, moderators }) => {
            if (cancelled) return;
            setRoom((prev) => ({
              ...prev,
              moderatorIds: moderatorIds || [],
              moderators: moderators || [],
            }));
            setParticipants((prev) =>
              prev.map((p) => ({
                ...p,
                isModerator: (moderatorIds || []).includes(p.user.id),
              }))
            );
          },
          onKicked: ({ reason }) => {
            if (cancelled || exitingRef.current) return;
            exitingRef.current = true;
            const msg = reason || 'You were removed from this Party Room.';
            void releasePartyScreenWakeLock(`party_room_${payload!.room.id}_${currentUser.id}`);
            socketRef.current?.disconnect();
            socketRef.current = null;
            void partyRoomAudioEngine.disconnect().catch(() => {});
            onKickedOutRef.current?.(msg);
            showToast(msg);
            setTimeout(() => onCloseRef.current(), 400);
          },
          onGift: (evt) => {
            if (cancelled) return;
            if (evt.chatMessage) {
              setMessages((prev) => {
                if (prev.some((m) => m.id === evt.chatMessage!.id)) return prev;
                return [...prev.slice(-119), evt.chatMessage!];
              });
            }

            const now = Date.now();
            const recipientKey =
              evt.recipients.length > 1 ? 'all_seated' : evt.recipient?.id || 'host';
            const recipientLabel =
              evt.recipients.length > 1
                ? `All Seated (${evt.recipients.length})`
                : evt.recipient?.name || 'Host';
            const comboGroupId =
              evt.comboGroupId || `cg_${evt.sender.id}_${recipientKey}_${evt.gift.id}`;
            const streamKey = `${evt.sender.id}:${recipientKey}:${evt.gift.id}:${comboGroupId}`;
            const qty = Math.max(1, Number(evt.quantity) || 1);
            const unitPrice = Number(evt.gift?.coins || 0);
            const eventCoins = unitPrice * qty * Math.max(1, evt.recipients.length);

            // If sender already played this exact eventId optimistically at 0ms, skip duplicate banner/overlay echo
            if (evt.eventId && optimisticGiftEventIdsRef.current.has(evt.eventId)) {
              optimisticGiftEventIdsRef.current.delete(evt.eventId);
              return;
            }

            // Upsert independent live combo stream (6+ simultaneous senders NEVER overwrite each other)
            setActiveGiftBanners((prev) => {
              const existingIdx = prev.findIndex((b) => b.streamKey === streamKey);
              if (existingIdx >= 0) {
                const existing = prev[existingIdx];
                const updated: ActivePartyGiftComboBanner = {
                  ...existing,
                  eventId: evt.eventId,
                  quantity: qty,
                  comboCount: Math.max(existing.comboCount + 1, Number(evt.comboCount) || 1),
                  totalGiftsInCombo: existing.totalGiftsInCombo + qty,
                  totalCoinsInCombo: existing.totalCoinsInCombo + eventCoins,
                  pulseKey: existing.pulseKey + 1,
                  updatedAt: now,
                  expiresAt: now + 4500,
                };
                const next = [...prev];
                next[existingIdx] = updated;
                return next;
              }
              const freshBanner: ActivePartyGiftComboBanner = {
                streamKey,
                eventId: evt.eventId,
                comboGroupId,
                senderId: evt.sender.id,
                senderName: evt.sender.name,
                senderAvatar: evt.sender.avatar,
                recipientLabel,
                giftId: evt.gift.id,
                giftName: evt.gift.name,
                giftIcon: evt.gift.icon,
                giftThumbnailUrl: evt.gift.thumbnailUrl,
                quantity: qty,
                comboCount: Math.max(1, Number(evt.comboCount) || 1),
                totalGiftsInCombo: qty,
                totalCoinsInCombo: eventCoins,
                pulseKey: 1,
                updatedAt: now,
                expiresAt: now + 4500,
              };
              return [freshBanner, ...prev].slice(0, 12);
            });

            // Independent expiry timer per sender+recipient+gift combo stream
            const prevTimer = giftBannerTimersRef.current.get(streamKey);
            if (prevTimer) clearTimeout(prevTimer);
            const expiryTimer = setTimeout(() => {
              giftBannerTimersRef.current.delete(streamKey);
              setActiveGiftBanners((prev) => prev.filter((b) => b.streamKey !== streamKey));
            }, 4500);
            giftBannerTimersRef.current.set(streamKey, expiryTimer);

            // Append into non-dropping celebration queue so simultaneous gifts in the same frame NEVER overwrite
            const resolvedRecipientNames = evt.recipients
              .map((r) => r?.name)
              .filter((n): n is string => Boolean(n && n.trim()));
            const totalRepeatPlays = qty * Math.max(1, evt.recipients.length);
            const celebrationEvent: GiftCelebrationEvent = {
              id: evt.eventId,
              gift: evt.gift,
              quantity: totalRepeatPlays,
              repeatCount: totalRepeatPlays,
              sender: evt.sender.name,
              senderId: evt.sender.id,
              senderAvatar: evt.sender.avatar,
              recipient: recipientLabel,
              recipientId: evt.recipient?.id,
              ...(resolvedRecipientNames.length > 0
                ? { recipientNames: resolvedRecipientNames }
                : {}),
              ...(evt.recipients.length > 1
                ? { recipientCount: evt.recipients.length, isSendToAll: true }
                : {}),
              comboCount: Math.max(1, Number(evt.comboCount) || 1),
              comboGroupId,
              timestamp: evt.timestamp || now,
            };
            setGiftCelebrationQueue((prev) => {
              if (prev.some((item) => item.id === celebrationEvent.id)) return prev;
              return [...prev.slice(-47), celebrationEvent];
            });
          },
          onSpeaking: ({ userId, level }) => {
            if (cancelled || userId === currentUser.id) return;
            setRemoteSpeakingMap((prev) => ({ ...prev, [userId]: level }));
          },
          onMicUpdated: ({ userId, isMuted, hostMuted, byHost }) => {
            if (cancelled) return;
            if (isMuted) {
              setRemoteSpeakingMap((prev) => {
                if (!prev[userId]) return prev;
                const next = { ...prev };
                delete next[userId];
                return next;
              });
            }
            if (userId !== currentUser.id) return;
            void partyRoomAudioEngine.setMicMuted(isMuted);
            if (byHost) {
              showToast(
                hostMuted
                  ? 'Host muted your microphone.'
                  : 'Host unmuted your microphone.'
              );
            }
          },
          onSeatInvite: (invite) => {
            if (cancelled) return;
            setPendingInvite(invite);
            showToast(
              `${invite.fromHost.name} invited you to Guest Seat #${invite.seatIndex + 1}.`
            );
          },
          onSeatInviteResult: ({ userName, accepted, seatIndex }) => {
            if (cancelled) return;
            if (accepted) {
              showToast(
                `${userName} accepted your invite and joined Seat #${(seatIndex ?? 0) + 1}.`
              );
            } else {
              showToast(`${userName} declined your seat invitation.`);
            }
          },
          onSeatRequest: (req) => {
            if (cancelled) return;
            showToast(
              req.seatIndex >= 0
                ? `${req.user.name} requested Guest Seat #${req.seatIndex + 1}.`
                : `${req.user.name} requested a guest seat.`
            );
          },
          onSeatRequestResult: ({ accepted, seatIndex }) => {
            if (cancelled) return;
            if (accepted) {
              showToast(
                `Seat request approved! You are on Seat #${(seatIndex ?? 0) + 1}.`
              );
            } else {
              showToast('Host declined your seat request.');
            }
          },
          onSeatRemoved: ({ targetUserId, reason }) => {
            if (cancelled || targetUserId !== currentUser.id) return;
            showToast(
              reason === 'seat_locked'
                ? 'That seat was locked. You are now listening.'
                : reason === 'vip_cleared' || reason === 'vip_reassigned'
                ? 'VIP seat updated. You are now listening.'
                : 'Host moved you to Listener.'
            );
          },
          onVipUpdated: ({ vipSeat }) => {
            if (cancelled) return;
            if (vipSeat?.id === currentUser.id) {
              showToast('You have been assigned to the VIP seat!');
            }
          },
          onLayoutUpdated: ({ guestSeatCount: nextCount }) => {
            if (cancelled) return;
            showToast(`Guest seat layout updated to ${nextCount} seats.`);
          },
          onMusicUpdated: (musicState) => {
            if (cancelled) return;
            setRoom((prev) => ({ ...prev, musicState }));
          },
          onSfuTrackPublished: () => {
            if (cancelled) return;
            partyRoomAudioEngine.notifyRemoteSfuTrackAvailable();
          },
          onClosed: (reason) => {
            if (cancelled || exitingRef.current) return;
            exitingRef.current = true;
            void releasePartyScreenWakeLock(`party_room_${payload!.room.id}_${currentUser.id}`);
            showToast(reason || 'Party room ended.');
            socketRef.current?.disconnect();
            void partyRoomAudioEngine.disconnect().catch(() => {});
            setTimeout(() => onCloseRef.current(), 600);
          },
        });
        socketRef.current = socket;

        await partyRoomAudioEngine.connect({
          roomId: payload.room.id,
          userId: currentUser.id,
          userName: currentUser.name,
          role: initialRole,
          credentials: payload.rtcCredentials,
          initialMuted: payload.room.hostMutedUserIds?.includes(currentUser.id) || false,
          onLocalSpeakingLevel: (level) => {
            socketRef.current?.sendSpeakingLevel(level);
          },
          onSfuTrackPublished: (sessionId, trackName) => {
            socketRef.current?.notifySfuTrackPublished(sessionId, trackName);
          },
        });
      } catch (err: any) {
        if (!cancelled) {
          showToast(err?.message || 'Could not connect to Party Room.');
        }
      }
    };

    void boot();

    return () => {
      cancelled = true;
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      for (const timer of giftBannerTimersRef.current.values()) {
        clearTimeout(timer);
      }
      giftBannerTimersRef.current.clear();
      socketRef.current?.disconnect();
      socketRef.current = null;
      if (!exitingRef.current) {
        void releasePartyScreenWakeLock(`party_room_${initialRoom.id}_${currentUser.id}`);
        void partyRoomAudioEngine.disconnect().catch(() => {});
        void partyRoomService.leaveRoom(initialRoom.id, currentUser.id, false);
      }
    };
  }, [initialRoom.id, currentUser.id, showToast]);

  // Serialized RTC speaker role synchronization (single source of truth for WS-driven promotions/demotions)
  // NEVER touches RTC when switching between Guest Seats or changing 4/8/12/16 layouts!
  useEffect(() => {
    const prevWasSpeaker =
      lastRoleRef.current === 'host' ||
      lastRoleRef.current === 'vip' ||
      lastRoleRef.current === 'guest';
    const nowIsSpeaker = isLocalSpeaker;
    lastRoleRef.current = myRole;

    if (prevWasSpeaker === nowIsSpeaker) return;

    const targetRole: PartyParticipantRole = nowIsSpeaker ? myRole : 'listener';
    const muted = nowIsSpeaker ? isLocalHostMuted : true;
    roleSyncQueueRef.current = roleSyncQueueRef.current
      .then(async () => {
        const creds = await partyRoomService.fetchRtcCredentials(roomId, currentUser.id);
        await partyRoomAudioEngine.updateRole(targetRole, creds, { muted });
      })
      .catch(() => {});
  }, [myRole, isLocalSpeaker, isLocalHostMuted, roomId, currentUser.id]);

  // Decay stale remote speaking animations cleanly
  useEffect(() => {
    const id = setInterval(() => {
      setRemoteSpeakingMap((prev) => {
        const keys = Object.keys(prev);
        if (keys.length === 0) return prev;
        let changed = false;
        const next: Record<string, number> = {};
        for (const k of keys) {
          const v = prev[k] || 0;
          if (v > 4) {
            next[k] = Math.floor(v * 0.55);
            changed = true;
          } else if (v > 0) {
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, 350);
    return () => clearInterval(id);
  }, []);

  // ============================================================================
  // USER ACTIONS
  // ============================================================================
  const handleCopyRoomId = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopiedId(true);
      showToast(`Room ID ${roomCode} copied!`);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      showToast(`Room ID: ${roomCode}`);
    }
  };

  const handleShareRoom = async () => {
    const shareUrl = `${window.location.origin}/?party=${encodeURIComponent(roomId)}`;
    const shareText = `Join "${room.title}" on Lenzo Party (Room ID: ${roomCode})`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `Lenzo Party — ${room.title}`, text: shareText, url: shareUrl });
        return;
      }
      await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
      showToast('Room invite link copied!');
    } catch {
      // User dismissed share sheet or clipboard unavailable
      showToast(`Share Room ID: ${roomCode}`);
    }
  };

  const handleToggleMic = async () => {
    if (!isLocalSpeaker) {
      showToast('Take an open seat to use your microphone.');
      return;
    }
    const nextMuted = !audioSnap.isMicMuted;
    if (!nextMuted && isLocalHostMuted) {
      showToast('Your microphone is muted by the Host.');
      return;
    }
    // Instant local mic toggle (zero network-wait lag), then sync authoritative server state
    try {
      await partyRoomAudioEngine.setMicMuted(nextMuted);
    } catch (err: any) {
      showToast(err?.message || 'Could not update microphone.');
      return;
    }
    try {
      await partyRoomService.setSelfMicMuted(roomId, currentUser.id, nextMuted);
    } catch (err: any) {
      // Roll back local mic only if backend rejects (e.g., host muted concurrently)
      await partyRoomAudioEngine.setMicMuted(!nextMuted).catch(() => {});
      showToast(err?.message || 'Could not update microphone.');
    }
  };

  const handleToggleSpeaker = () => {
    partyRoomAudioEngine.setSpeakerMuted(!audioSnap.isSpeakerMuted);
  };

  const handleTakeSeat = async (seatIndex?: number) => {
    try {
      const res = await partyRoomService.takeSeat(roomId, currentUser, seatIndex);
      lastRoleRef.current = 'guest';
      setRoom(res.room);
      setParticipants(res.participants);
      await partyRoomAudioEngine.updateRole('guest', res.rtcCredentials, {
        muted: Boolean(res.room.hostMutedUserIds?.includes(currentUser.id)),
      });
      showToast(`Joined Guest Seat #${res.seatIndex + 1}.`);
    } catch (err: any) {
      showToast(err?.message || 'Could not take seat.');
    }
  };

  const handleLeaveSeat = async () => {
    try {
      const res = await partyRoomService.leaveSeat(roomId, currentUser.id);
      lastRoleRef.current = 'listener';
      setRoom(res.room);
      setParticipants(res.participants);
      await partyRoomAudioEngine.updateRole('listener', res.rtcCredentials);
      showToast('You stepped down to Listener.');
    } catch (err: any) {
      showToast(err?.message || 'Could not leave seat.');
    }
  };

  const handleRequestSeat = async (seatIndex?: number, forceCancel = false) => {
    const shouldCancel =
      forceCancel ||
      (seatIndex === undefined && hasPendingSeatRequest) ||
      (typeof seatIndex === 'number' && myPendingSeatRequest?.seatIndex === seatIndex);
    try {
      const res = await partyRoomService.requestSeat(
        roomId,
        currentUser,
        seatIndex,
        shouldCancel
      );
      setRoom(res.room);
      showToast(
        shouldCancel
          ? 'Seat request cancelled.'
          : typeof seatIndex === 'number'
          ? `Requested Guest Seat #${seatIndex + 1}. Waiting for Host approval.`
          : 'Seat request sent to Host.'
      );
    } catch (err: any) {
      showToast(err?.message || 'Could not send seat request.');
    }
  };

  const handleRespondInvite = async (accept: boolean) => {
    if (!activeIncomingInvite) return;
    setPendingInvite(null);
    try {
      const res = await partyRoomService.respondSeat(
        roomId,
        currentUser,
        accept ? 'accept_invite' : 'decline_invite'
      );
      if (accept && res.rtcCredentials) {
        lastRoleRef.current = 'guest';
      }
      setRoom(res.room);
      if (accept && res.rtcCredentials) {
        await partyRoomAudioEngine.updateRole('guest', res.rtcCredentials, {
          muted: Boolean(res.room.hostMutedUserIds?.includes(currentUser.id)),
        });
        showToast(`Joined Guest Seat #${(res.seatIndex ?? 0) + 1}!`);
        setIsInviteOpen(false);
      } else if (!accept) {
        showToast('Seat invitation declined.');
      }
    } catch (err: any) {
      showToast(err?.message || 'Could not respond to invitation.');
    }
  };

  const handleCancelInvite = async (targetUserId: string) => {
    try {
      const res = await partyRoomService.inviteToSeat(
        roomId,
        currentUser.id,
        targetUserId,
        undefined,
        true
      );
      setRoom(res.room);
      showToast('Seat invitation cancelled.');
    } catch (err: any) {
      showToast(err?.message || 'Could not cancel invitation.');
    }
  };

  const handleRespondRequest = async (targetUserId: string, accept: boolean) => {
    try {
      const res = await partyRoomService.respondSeat(
        roomId,
        currentUser,
        accept ? 'accept_request' : 'decline_request',
        targetUserId
      );
      setRoom(res.room);
      showToast(accept ? 'Guest seated.' : 'Request declined.');
    } catch (err: any) {
      showToast(err?.message || 'Action failed.');
    }
  };

  const handleHostMuteAll = async () => {
    const nextMuted = !room.allMuted;
    try {
      const res = await partyRoomService.muteAllSpeakers(roomId, currentUser.id, nextMuted);
      setRoom(res.room);
      if (res.participants) setParticipants(res.participants);
      showToast(
        nextMuted
          ? `Muted all speakers (${res.affectedCount}).`
          : `Unmuted all speakers (${res.affectedCount}).`
      );
    } catch (err: any) {
      showToast(err?.message || 'Could not toggle Mute All.');
    }
  };

  const handleChangeSeatLayout = async (targetCount: GuestSeatCount) => {
    if (layoutBusy) return;
    if (!isGuestSeatLayoutUnlocked(targetCount, hostLevel, isAdmin)) {
      const reqLvl = getRequiredLevelForGuestSeats(targetCount);
      showToast(`${targetCount} Guest Seats auto-unlocks at Host Level ${reqLvl} (Current: LV.${hostLevel}).`);
      return;
    }
    if (targetCount === guestSeatCount && !layoutConflict) return;
    setLayoutBusy(true);
    try {
      const res = await partyRoomService.changeSeatLayout(roomId, currentUser.id, targetCount);
      if ('error' in res) {
        if (res.conflict) {
          setLayoutConflict(res.conflict);
          showToast(res.error);
        } else {
          showToast(res.error);
        }
        return;
      }
      setLayoutConflict(null);
      setRoom(res.room);
      if (res.participants) setParticipants(res.participants);
      showToast(
        res.relocatedCount > 0
          ? `Layout changed to ${targetCount} Guest Seats (${res.relocatedCount} guest${res.relocatedCount === 1 ? '' : 's'} preserved in open slots).`
          : `Layout updated to ${targetCount} Guest Seats.`
      );
    } finally {
      setLayoutBusy(false);
    }
  };

  const handleAssignVip = async (targetUserId: string | null) => {
    try {
      const res = await partyRoomService.assignVip(roomId, currentUser.id, targetUserId);
      setRoom(res.room);
      if (res.participants) setParticipants(res.participants);
      showToast(res.vipSeat ? `${res.vipSeat.name} assigned as VIP!` : 'VIP seat cleared.');
      setSelectedSeatModal(null);
    } catch (err: any) {
      showToast(err?.message || 'Could not update VIP seat.');
    }
  };

  const handleMoveGuest = async (targetUserId: string, toSeatIndex: number) => {
    try {
      const res = await partyRoomService.moveGuestSeat(roomId, currentUser.id, targetUserId, toSeatIndex);
      setRoom(res.room);
      if (res.participants) setParticipants(res.participants);
      setMovingUserId(null);
      setSelectedSeatModal(null);
      showToast(`Moved guest to Seat #${toSeatIndex + 1}.`);
    } catch (err: any) {
      showToast(err?.message || 'Could not move guest.');
    }
  };

  const handleHostMuteSpeaker = async (targetUserId: string, muted: boolean) => {
    try {
      const res = await partyRoomService.hostMuteGuest(roomId, currentUser.id, targetUserId, muted);
      setRoom(res.room);
      setSelectedSeatModal(null);
      showToast(muted ? 'Speaker muted.' : 'Speaker unmuted.');
    } catch (err: any) {
      showToast(err?.message || 'Could not update mic.');
    }
  };

  const handleHostRemoveSpeaker = async (targetUserId: string) => {
    try {
      const res = await partyRoomService.removeGuestFromSeat(roomId, currentUser.id, targetUserId);
      setRoom(res.room);
      setParticipants(res.participants);
      setSelectedSeatModal(null);
      showToast('Moved speaker to Listener.');
    } catch (err: any) {
      showToast(err?.message || 'Could not remove speaker.');
    }
  };

  const handleHostToggleLockSeat = async (seatIndex: number, locked: boolean) => {
    try {
      const res = await partyRoomService.lockSeat(roomId, currentUser.id, seatIndex, locked);
      setRoom(res.room);
      setSelectedSeatModal(null);
      showToast(locked ? `Seat #${seatIndex + 1} locked.` : `Seat #${seatIndex + 1} unlocked.`);
    } catch (err: any) {
      showToast(err?.message || 'Could not update seat lock.');
    }
  };

  const handleHostInvite = async (targetUserId: string, seatIndex?: number) => {
    const resolvedSeat = typeof seatIndex === 'number' ? seatIndex : inviteSeatIndex ?? undefined;
    try {
      const res = await partyRoomService.inviteToSeat(
        roomId,
        currentUser.id,
        targetUserId,
        resolvedSeat
      );
      setRoom(res.room);
      setInviteSeatIndex(null);
      showToast(
        res.invite
          ? `Invitation sent for Seat #${res.invite.seatIndex + 1}.`
          : 'Seat invitation sent.'
      );
    } catch (err: any) {
      showToast(err?.message || 'Could not send invitation.');
    }
  };

  const handleToggleAllowJoin = async (allow: boolean) => {
    try {
      const res = await partyRoomService.updateSettings(roomId, currentUser.id, { allowJoin: allow });
      setRoom(res.room);
      showToast(allow ? 'Open seating enabled.' : 'Host approval enabled.');
    } catch (err: any) {
      showToast(err?.message || 'Could not update permissions.');
    }
  };

  const handleToggleRoomLock = async (locked: boolean) => {
    try {
      const res = await partyRoomService.updateSettings(roomId, currentUser.id, { isLocked: locked });
      setRoom(res.room);
      showToast(locked ? 'Guest seating locked.' : 'Guest seating unlocked.');
    } catch (err: any) {
      showToast(err?.message || 'Could not update room lock.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingSettings) return;
    setSavingSettings(true);
    try {
      const res = await partyRoomService.updateSettings(roomId, currentUser.id, {
        title: editTitle.trim() || room.title,
        announcement: editAnnouncement.trim(),
        allowJoin: editAllowJoin,
        isLocked: editIsLocked,
      });
      setRoom(res.room);
      setIsSettingsOpen(false);
      showToast('Room settings saved.');
    } catch (err: any) {
      showToast(err?.message || 'Could not save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleUpdateRoomTheme = async (themeId: PartyThemeId, customImageUrl?: string) => {
    if (themeBusy) return;
    setThemeBusy(true);
    try {
      const res = await partyRoomService.updateSettings(roomId, currentUser.id, {
        themeId,
        customBackgroundImage: themeId === 'custom' ? customImageUrl || '' : '',
      });
      setRoom(res.room);
      showToast(
        themeId === 'custom'
          ? 'Custom room background applied!'
          : 'Room theme updated for everyone!'
      );
    } catch (err: any) {
      showToast(err?.message || 'Could not update room theme.');
    } finally {
      setThemeBusy(false);
    }
  };

  const handleUpdateSeatDesign = async (seatDesign: PartySeatDesign) => {
    if (themeBusy) return;
    setThemeBusy(true);
    try {
      const res = await partyRoomService.updateSettings(roomId, currentUser.id, { seatDesign });
      setRoom(res.room);
      showToast(
        seatDesign === 'mic_square'
          ? 'Tilted Mic (Square) seats applied!'
          : seatDesign === 'mic_round'
            ? 'Tilted Mic (Circle) seats applied!'
            : 'Classic Star seats applied!'
      );
    } catch (err: any) {
      showToast(err?.message || 'Could not update seat design.');
    } finally {
      setThemeBusy(false);
    }
  };

  const handleMusicControl = useCallback(
    async (payload: PartyMusicControlPayload) => {
      const res = await partyRoomService.controlMusic(roomId, currentUser.id, payload);
      setRoom(res.room);
    },
    [roomId, currentUser.id]
  );

  const handleMusicTrackEnded = useCallback(() => {
    if (!canManage) return;
    void handleMusicControl({ action: 'next', autoFromEnded: true }).catch(() => {});
  }, [canManage, handleMusicControl]);

  const handleMusicProgressUpdate = useCallback((pos: number, dur: number) => {
    setMusicProgress((prev) => {
      if (Math.abs(prev.pos - pos) < 0.4 && Math.abs(prev.dur - dur) < 0.5) return prev;
      return { pos, dur };
    });
  }, []);

  const handleDismissJoinEntry = useCallback((entryId: string) => {
    setJoinEntryQueue((prev) => prev.filter((item) => item.id !== entryId));
  }, []);

  const handleChatInputChange = (nextVal: string) => {
    setChatInput(nextVal);
    // Open @mention autocomplete whenever user types '@' followed by a partial name
    const atMatch = nextVal.match(/(?:^|\s)@([^\s@]{0,24})$/);
    if (atMatch) {
      setMentionQuery(atMatch[1].toLowerCase());
      setIsMentionPickerOpen(true);
    } else if (isMentionPickerOpen) {
      setIsMentionPickerOpen(false);
      setMentionQuery('');
    }
  };

  const handleInsertMention = (userId: string, userName: string) => {
    const cleanTag = userName.trim().replace(/\s+/g, '');
    setActiveMentions((prev) =>
      prev.some((m) => m.userId === userId) ? prev : [...prev, { userId, userName }]
    );
    setChatInput((prev) => {
      const replaced = prev.replace(/(^|\s)@([^\s@]{0,24})$/, `$1@${cleanTag} `);
      if (replaced !== prev) return replaced.slice(0, 300);
      const spacer = prev.length > 0 && !prev.endsWith(' ') ? ' ' : '';
      return `${prev}${spacer}@${cleanTag} `.slice(0, 300);
    });
    setIsMentionPickerOpen(false);
    setMentionQuery('');
    chatInputRef.current?.focus();
  };

  const handleStartReply = (msg: PartyChatMessage) => {
    setEditingMessage(null);
    setReplyTarget({
      messageId: msg.id,
      userId: msg.userId,
      userName: msg.userName,
      text: msg.text.slice(0, 120),
    });
    chatInputRef.current?.focus();
  };

  const handleStartEdit = (msg: PartyChatMessage) => {
    setReplyTarget(null);
    setEditingMessage(msg);
    setChatInput(msg.text);
    setIsEmojiOpen(false);
    chatInputRef.current?.focus();
  };

  const handleDeleteChatMessage = async (msg: PartyChatMessage) => {
    try {
      await partyRoomService.deleteChatMessage(roomId, currentUser.id, msg.id);
      setMessages((prev) => prev.filter((m) => m.id !== msg.id));
      if (editingMessage?.id === msg.id) {
        setEditingMessage(null);
        setChatInput('');
      }
    } catch (err: any) {
      showToast(err?.message || 'Could not delete comment.');
    }
  };

  const handleClearChatHistory = async () => {
    if (!canManage) return;
    try {
      const res = await partyRoomService.clearChatHistory(roomId, currentUser.id);
      setMessages(res.systemMessage ? [res.systemMessage] : []);
      showToast('Chat history cleared.');
    } catch (err: any) {
      showToast(err?.message || 'Could not clear chat history.');
    }
  };

  const handleToggleModerator = async (targetUser: UserProfile) => {
    if (!isHost) {
      showToast('Only the Room Host can appoint or remove Moderators.');
      return;
    }
    if (targetUser.id === room.host.id) return;
    const currentlyMod = moderatorIdsSet.has(targetUser.id);
    try {
      if (currentlyMod) {
        const res = await partyRoomService.removeRoomModerator(roomId, currentUser.id, targetUser.id);
        setRoom(res.room);
        if (auth.currentUser?.uid === room.host.id) {
          void removeHostModerator({ hostId: room.host.id, moderatorUserId: targetUser.id });
        }
        showToast(`${targetUser.name} removed from Moderators.`);
      } else {
        if (roomModerators.length >= MAX_HOST_MODERATORS) {
          showToast(`Maximum ${MAX_HOST_MODERATORS} permanent moderators reached.`);
          return;
        }
        const res = await partyRoomService.addRoomModerator(roomId, currentUser.id, targetUser);
        setRoom(res.room);
        if (auth.currentUser?.uid === room.host.id) {
          void assignHostModerator({
            hostId: room.host.id,
            hostName: room.host.name,
            targetUser,
          });
        }
        showToast(`${targetUser.name} is now a Permanent Moderator! 🛡️`);
      }
      setSelectedSeatModal(null);
      setSelectedUserModal(null);
    } catch (err: any) {
      showToast(err?.message || 'Could not update Moderator status.');
    }
  };

  const handleConfirmKick = async (duration: RoomKickDuration) => {
    if (!kickTarget || isKickSubmitting) return;
    setIsKickSubmitting(true);
    try {
      const res = await partyRoomService.kickParticipant(
        roomId,
        currentUser.id,
        kickTarget,
        duration
      );
      setRoom(res.room);
      if (res.participants) setParticipants(res.participants);
      if (auth.currentUser) {
        void kickUserFromRoom({
          roomId,
          roomTitle: room.title,
          hostId: room.host.id,
          targetUser: kickTarget,
          durationType: duration,
        });
      }
      showToast(`Kicked ${kickTarget.name} (${formatKickDurationLabel(duration)}).`);
      setKickTarget(null);
      setSelectedSeatModal(null);
      setSelectedUserModal(null);
    } catch (err: any) {
      showToast(err?.message || 'Could not kick user.');
    } finally {
      setIsKickSubmitting(false);
    }
  };

  const handleUnkickUser = async (targetUserId: string, targetName?: string) => {
    try {
      const res = await partyRoomService.unkickParticipant(roomId, currentUser.id, targetUserId);
      setRoom(res.room);
      if (auth.currentUser) {
        void unkickUserFromRoom(roomId, targetUserId);
      }
      showToast(`Lifted kick for ${targetName || 'user'}.`);
    } catch (err: any) {
      showToast(err?.message || 'Could not lift kick.');
    }
  };

  const handleBlockFromRoom = async (targetUser: UserProfile) => {
    if (isVisiblyProtectedStaff(targetUser.id)) {
      showToast('Official Moderators and Official IDs cannot be blocked.');
      return;
    }
    if (!canModerateUser(targetUser.id)) {
      showToast('You do not have permission to block this user.');
      return;
    }
    try {
      const res = await partyRoomService.blockParticipantFromRoom(roomId, currentUser.id, targetUser);
      setRoom(res.room);
      if (res.participants) setParticipants(res.participants);
      if (onBlockUser) {
        const blockRes = await onBlockUser(targetUser);
        if (blockRes && blockRes.success === false) {
          showToast(blockRes.error || 'This account is protected and cannot be blocked.');
          return;
        }
      }
      showToast(`${targetUser.name} blocked from your Party Room.`);
      setSelectedSeatModal(null);
      setSelectedUserModal(null);
    } catch (err: any) {
      showToast(err?.message || 'Could not block user.');
    }
  };

  const isFollowingTarget = useCallback(
    (target: UserProfile): boolean => {
      if (Object.prototype.hasOwnProperty.call(followingMap, target.id)) {
        return Boolean(followingMap[target.id]);
      }
      if (typeof target.isFollowing === 'boolean') return target.isFollowing;
      return profileService.isFollowingLocally(target.id);
    },
    [followingMap]
  );

  const handleFollowToggle = async (targetUser: UserProfile) => {
    if (!targetUser?.id || targetUser.id === currentUser.id) return;
    const prev = isFollowingTarget(targetUser);
    setFollowingMap((m) => ({ ...m, [targetUser.id]: !prev }));
    try {
      let nextFollowing: boolean | undefined;
      if (onToggleFollow) {
        const res = await onToggleFollow(targetUser.id);
        if (typeof res === 'boolean') nextFollowing = res;
      } else {
        const res = await profileService.toggleFollow(targetUser.id, currentUser.id);
        nextFollowing = res.isFollowing;
      }
      const resolved = typeof nextFollowing === 'boolean' ? nextFollowing : !prev;
      setFollowingMap((m) => ({ ...m, [targetUser.id]: resolved }));
      showToast(resolved ? `Following ${targetUser.name}` : `Unfollowed ${targetUser.name}`);
    } catch (err: any) {
      setFollowingMap((m) => ({ ...m, [targetUser.id]: prev }));
      showToast(err?.message || 'Could not update follow status.');
    }
  };

  const handlePersonalBlockUser = async (targetUser: UserProfile) => {
    if (!targetUser?.id || targetUser.id === currentUser.id) return;
    if (isVisiblyProtectedStaff(targetUser.id)) {
      showToast('Official Moderators and Official IDs cannot be blocked.');
      return;
    }
    try {
      if (onBlockUser) {
        const blockRes = await onBlockUser(targetUser);
        if (blockRes && blockRes.success === false) {
          showToast(blockRes.error || 'This account is protected and cannot be blocked.');
          return;
        }
      }
      showToast(`Blocked ${targetUser.name}.`);
      setSelectedSeatModal(null);
      setSelectedUserModal(null);
    } catch (err: any) {
      showToast(err?.message || 'Could not block user.');
    }
  };

  const handleSubmitReport = async (reason: string, details: string) => {
    if (!reportTarget || isReportSubmitting) return;
    setIsReportSubmitting(true);
    try {
      if (auth.currentUser) {
        await submitContentReport({
          targetType: 'user',
          targetId: reportTarget.id,
          targetOwnerUid: reportTarget.id,
          reason,
          details: `[Party Room ${room.roomCode || roomId}] ${details}`.trim(),
        });
      }
      showToast(`Report submitted for ${reportTarget.name}. Thank you for keeping Lenzo Party safe.`);
      setReportTarget(null);
      setSelectedSeatModal(null);
      setSelectedUserModal(null);
    } catch (err: any) {
      showToast(err?.message || 'Could not submit report right now.');
    } finally {
      setIsReportSubmitting(false);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatInput.trim();
    if (!clean) return;
    setChatInput('');
    setIsEmojiOpen(false);
    setIsMentionPickerOpen(false);
    setMentionQuery('');

    if (editingMessage) {
      const targetMsg = editingMessage;
      setEditingMessage(null);
      try {
        const res = await partyRoomService.editChatMessage(
          roomId,
          currentUser.id,
          targetMsg.id,
          clean
        );
        setMessages((prev) =>
          prev.map((m) => (m.id === targetMsg.id ? { ...m, ...res.message } : m))
        );
      } catch (err: any) {
        showToast(err?.message || 'Could not edit comment.');
      }
      return;
    }

    // Collect explicit + inline @mentions matching current participants
    const resolvedMentions: PartyChatMentionMeta[] = [...activeMentions];
    for (const p of participants) {
      const tag = `@${p.user.name.trim().replace(/\s+/g, '')}`.toLowerCase();
      if (
        clean.toLowerCase().includes(tag) &&
        !resolvedMentions.some((m) => m.userId === p.user.id)
      ) {
        resolvedMentions.push({ userId: p.user.id, userName: p.user.name });
      }
    }

    const currentReply = replyTarget;
    setReplyTarget(null);
    setActiveMentions([]);

    try {
      await partyRoomService.sendChat(roomId, currentUser, clean, {
        ...(currentReply ? { replyTo: currentReply } : {}),
        ...(resolvedMentions.length > 0 ? { mentions: resolvedMentions } : {}),
      });
    } catch (err: any) {
      showToast(err?.message || 'Could not send message.');
    }
  };

  const handleGiftCelebrationFinished = useCallback((finishedEventId: string) => {
    setGiftCelebrationQueue((prev) => prev.filter((item) => item.id !== finishedEventId));
  }, []);

  const handleSendRoomGift = async (
    gift: GiftItem,
    quantity: number,
    recipients: UserProfile[],
    options?: SendGiftOptions
  ): Promise<SendGiftSettlementResult | void> => {
    const recipientKey = recipients.length > 1 ? 'all_seated' : recipients[0]?.id || room.host.id;
    const recipientLabel =
      recipients.length > 1
        ? `All Seated (${recipients.length})`
        : recipients[0]?.name || room.host.name || 'Host';
    const resolvedComboGroupId =
      options?.comboGroupId || `cg_${currentUser.id}_${recipientKey}_${gift.id}_${Date.now()}`;

    const result = await onSendGift(gift, quantity, recipients, {
      ...options,
      comboGroupId: resolvedComboGroupId,
      roomId,
      onOptimisticStart: ({ eventId, actualRoundsSent, actualGiftsSent }) => {
        const now = Date.now();
        optimisticGiftEventIdsRef.current.add(eventId);
        if (optimisticGiftEventIdsRef.current.size > 200) {
          const oldest = optimisticGiftEventIdsRef.current.values().next().value;
          if (oldest) optimisticGiftEventIdsRef.current.delete(oldest);
        }

        const qty = Math.max(1, actualRoundsSent || quantity);
        const unitPrice = Number(gift?.coins || 0);
        const eventCoins = unitPrice * qty * Math.max(1, recipients.length);
        const streamKey = `${currentUser.id}:${recipientKey}:${gift.id}:${resolvedComboGroupId}`;

        // 0ms Instant Live Combo Banner for sender
        setActiveGiftBanners((prev) => {
          const existingIdx = prev.findIndex((b) => b.streamKey === streamKey);
          if (existingIdx >= 0) {
            const existing = prev[existingIdx];
            const updated: ActivePartyGiftComboBanner = {
              ...existing,
              eventId,
              quantity: qty,
              comboCount: Math.max(existing.comboCount + 1, Number(options?.comboCount) || 1),
              totalGiftsInCombo: existing.totalGiftsInCombo + qty,
              totalCoinsInCombo: existing.totalCoinsInCombo + eventCoins,
              pulseKey: existing.pulseKey + 1,
              updatedAt: now,
              expiresAt: now + 4500,
            };
            const next = [...prev];
            next[existingIdx] = updated;
            return next;
          }
          const freshBanner: ActivePartyGiftComboBanner = {
            streamKey,
            eventId,
            comboGroupId: resolvedComboGroupId,
            senderId: currentUser.id,
            senderName: currentUser.name,
            senderAvatar: currentUser.avatar,
            recipientLabel,
            giftId: gift.id,
            giftName: gift.name,
            giftIcon: gift.icon,
            giftThumbnailUrl: gift.thumbnailUrl,
            quantity: qty,
            comboCount: Math.max(1, Number(options?.comboCount) || 1),
            totalGiftsInCombo: qty,
            totalCoinsInCombo: eventCoins,
            pulseKey: 1,
            updatedAt: now,
            expiresAt: now + 4500,
          };
          return [freshBanner, ...prev].slice(0, 12);
        });

        const prevTimer = giftBannerTimersRef.current.get(streamKey);
        if (prevTimer) clearTimeout(prevTimer);
        const expiryTimer = setTimeout(() => {
          giftBannerTimersRef.current.delete(streamKey);
          setActiveGiftBanners((prev) => prev.filter((b) => b.streamKey !== streamKey));
        }, 4500);
        giftBannerTimersRef.current.set(streamKey, expiryTimer);

        // 0ms Instant Full-Screen Gift Animation (plays immediately from Device Cache / RAM)
        const resolvedRecipientNames = recipients
          .map((r) => r?.name)
          .filter((n): n is string => Boolean(n && n.trim()));
        const totalRepeatPlays = Math.max(1, actualGiftsSent || qty * Math.max(1, recipients.length));
        const celebrationEvent: GiftCelebrationEvent = {
          id: eventId,
          gift,
          quantity: totalRepeatPlays,
          repeatCount: totalRepeatPlays,
          sender: currentUser.name,
          senderId: currentUser.id,
          senderAvatar: currentUser.avatar,
          recipient: recipientLabel,
          recipientId: recipients[0]?.id,
          ...(resolvedRecipientNames.length > 0 ? { recipientNames: resolvedRecipientNames } : {}),
          ...(recipients.length > 1 ? { recipientCount: recipients.length, isSendToAll: true } : {}),
          comboCount: Math.max(1, Number(options?.comboCount) || 1),
          comboGroupId: resolvedComboGroupId,
          timestamp: now,
        };
        setGiftCelebrationQueue((prev) => {
          if (prev.some((item) => item.id === celebrationEvent.id)) return prev;
          return [...prev.slice(-47), celebrationEvent];
        });
      },
    });

    if (result && result.success) {
      const eventId =
        result.transactionId || `pgift_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      void partyRoomService
        .broadcastGift(roomId, {
          eventId,
          sender: currentUser,
          recipients,
          gift,
          quantity: Math.max(1, result.actualRoundsSent || quantity),
          comboCount: options?.comboCount || 1,
          comboGroupId: resolvedComboGroupId,
          comboSequence: options?.comboCount || 1,
        })
        .catch(() => {});
    }
    return result;
  };

  const getSpeakingLevel = (userId: string): number => {
    const engineLevel = audioSnap.speakingLevels?.[userId] || 0;
    if (userId === currentUser.id) {
      return audioSnap.isMicMuted ? 0 : engineLevel;
    }
    return Math.max(engineLevel, remoteSpeakingMap[userId] || 0);
  };

  const isUserMuted = (userId: string): boolean => {
    if (userId === currentUser.id) {
      return audioSnap.isMicMuted || isLocalHostMuted;
    }
    const rec = participantMuteMap.get(userId);
    if (rec) return rec.isMuted || rec.hostMuted;
    return Boolean(room.hostMutedUserIds?.includes(userId));
  };

  const isUserHostMuted = (userId: string): boolean =>
    Boolean(room.hostMutedUserIds?.includes(userId));

  // Responsive star-seat density based on 4 | 8 | 12 | 16 Guest Seats
  const seatDensity = useMemo(() => {
    if (guestSeatCount === 4) {
      return {
        gap: 'gap-x-3 gap-y-2.5',
        starSize: 'w-[66px] h-[66px] sm:w-[74px] sm:h-[74px]',
        avatarSize: 'w-[34px] h-[34px] sm:w-[38px] sm:h-[38px]',
        plusIcon: 'w-5 h-5',
        nameText: 'text-[11px]',
      };
    }
    if (guestSeatCount === 8) {
      return {
        gap: 'gap-x-2.5 gap-y-2',
        starSize: 'w-[58px] h-[58px] sm:w-[64px] sm:h-[64px]',
        avatarSize: 'w-[30px] h-[30px] sm:w-[34px] sm:h-[34px]',
        plusIcon: 'w-4 h-4',
        nameText: 'text-[10px]',
      };
    }
    if (guestSeatCount === 12) {
      return {
        gap: 'gap-x-2 gap-y-1.5',
        starSize: 'w-[50px] h-[50px] sm:w-[56px] sm:h-[56px]',
        avatarSize: 'w-[26px] h-[26px] sm:w-[30px] sm:h-[30px]',
        plusIcon: 'w-4 h-4',
        nameText: 'text-[10px]',
      };
    }
    // 16 Guest Seats (4 rows x 4 cols — sleek compact star emblems that keep chat visible)
    return {
      gap: 'gap-x-1.5 gap-y-1',
      starSize: 'w-[44px] h-[44px] sm:w-[48px] sm:h-[48px]',
      avatarSize: 'w-[22px] h-[22px] sm:w-[25px] sm:h-[25px]',
      plusIcon: 'w-3.5 h-3.5',
      nameText: 'text-[9px]',
    };
  }, [guestSeatCount]);

  const musicState = room.musicState || null;
  const activeMusicTrack =
    musicState && (musicState.status === 'playing' || musicState.status === 'paused')
      ? musicState.activeTrack
      : null;
  const isMusicPlaying = Boolean(activeMusicTrack && musicState?.status === 'playing');

  const youtubeAudioSyncNode = (
    <PartyYouTubeAudioSync
      ref={ytAudioRef}
      musicState={musicState}
      isSpeakerMuted={audioSnap.isSpeakerMuted}
      isLocalMusicMuted={isLocalMusicMuted}
      localVolumePercent={localMusicVolume}
      canManage={canManage}
      onAutoplayBlockedChange={setMusicAutoplayBlocked}
      onTrackEnded={handleMusicTrackEnded}
      onProgressUpdate={handleMusicProgressUpdate}
    />
  );

  if (isMinimized) {
    return youtubeAudioSyncNode;
  }

  const hostMuted = isUserMuted(room.host.id);
  const hostSpeakingLevel = hostMuted ? 0 : getSpeakingLevel(room.host.id);
  const hostSpeaking = !hostMuted && hostSpeakingLevel > 5;
  const hostCoins = room.seatCoinsReceived?.[room.host.id] || 0;
  const hostVipLevel = Number(room.host.vipLevel || 0);

  const vipMuted = vipUser ? isUserMuted(vipUser.id) : false;
  const vipHostMuted = vipUser ? isUserHostMuted(vipUser.id) : false;
  const vipSpeakingLevel = vipUser && !vipMuted ? getSpeakingLevel(vipUser.id) : 0;
  const vipSpeaking = Boolean(vipUser && !vipMuted && vipSpeakingLevel > 5);
  const vipCoins = vipUser ? room.seatCoinsReceived?.[vipUser.id] || 0 : 0;
  const vipUserLevel = typeof vipUser?.level === 'number' ? vipUser.level : 1;
  const vipUserTier = Number(vipUser?.vipLevel || 0);

  const occupiedStageCount = 1 + (vipUser ? 1 : 0) + occupiedGuests.length;
  const totalStageSeats = 2 + guestSeatCount;
  const activeLiveSpeakersCount =
    (!hostMuted ? 1 : 0) +
    (vipUser && !vipMuted ? 1 : 0) +
    occupiedGuests.filter((g) => !isUserMuted(g.user.id)).length;

  const activeThemeState = resolvePartyRoomTheme(room.themeId, room.customBackgroundImage);

  return (
    <div
      className="h-dvh-screen w-full overflow-hidden flex flex-col relative text-white select-none bg-[#0B0518]"
      style={{ background: activeThemeState.theme.backdropStyle }}
      data-testid="party-room-screen"
      data-theme-id={activeThemeState.isCustom ? 'custom' : activeThemeState.theme.id}
    >
      {/* Full-bleed Scenic or Custom Room Background Image with Measured Contrast Scrim */}
      {activeThemeState.backgroundImageUrl && (
        <img
          src={activeThemeState.backgroundImageUrl}
          alt={activeThemeState.isCustom ? 'Custom Party Room Background' : activeThemeState.theme.name}
          referrerPolicy="no-referrer"
          data-testid="party-room-bg-image"
          className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-300"
        />
      )}
      <div
        className={`pointer-events-none absolute inset-0 ${
          activeThemeState.isCustom
            ? 'bg-gradient-to-b from-black/28 via-black/14 to-black/24'
            : activeThemeState.theme.scrimClass
        }`}
      />

      {/* Subtle lightweight ambient glow accent */}
      <div
        className={`pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[520px] h-[220px] rounded-full ${activeThemeState.theme.accentGlowClass} blur-3xl`}
      />

      {/* Voice-Safe Synchronized YouTube Music Audio Engine */}
      {youtubeAudioSyncNode}

      {/* Voice-Safe Full-Screen Gift Overlay (non-dropping concurrent queue) */}
      <FullScreenGiftOverlay
        incomingEvents={giftCelebrationQueue}
        scopeId={roomId}
        isVisible={!isMinimized}
        isAppMuted={audioSnap.isSpeakerMuted}
        positionMode="absolute"
        voiceSafeAudio={true}
        onEventFinished={handleGiftCelebrationFinished}
      />

      {/* Lightweight Toast */}
      {toastMsg && (
        <div
          role="status"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-[70] max-w-[90vw] px-4 py-2 rounded-2xl bg-[#1C0F36]/95 border border-purple-300/30 text-xs font-semibold text-white shadow-xl backdrop-blur-md"
        >
          {toastMsg}
        </div>
      )}

      {/* ===================================================================== */}
      {/* 1. TOP ROOM HEADER                                                    */}
      {/* ===================================================================== */}
      <header className="relative z-30 shrink-0 px-2.5 sm:px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 bg-[#140829]/70 backdrop-blur-md border-b border-purple-300/15">
        <div className="max-w-3xl lg:max-w-4xl mx-auto flex items-center justify-between gap-1.5 sm:gap-2">
          {/* Owner Profile + Room Title + Host Level/VIP + Copyable Room ID */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 overflow-hidden bg-white/[0.06] border border-purple-300/20 rounded-full pl-1 pr-2.5 py-1">
            <button
              type="button"
              onClick={() => onSelectUser?.(room.host)}
              className="relative shrink-0 rounded-full focus:outline-none"
              aria-label="View Host Profile"
              title="View Host Profile"
            >
              {room.host.avatar ? (
                <img
                  src={room.host.avatar}
                  alt={room.host.name}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover ring-2 ring-amber-300/85"
                />
              ) : (
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gradient-to-br from-[#8B20FF] to-[#FA26A0] flex items-center justify-center text-xs sm:text-sm font-black ring-2 ring-amber-300/85">
                  {getInitial(room.host.name)}
                </div>
              )}
            </button>

            <div className="min-w-0 flex-1 overflow-hidden">
              <div className="flex items-center gap-1 min-w-0">
                <h1 className="text-[11px] sm:text-sm font-extrabold tracking-tight text-white truncate">
                  {room.title}
                </h1>
                <span className="text-[9px] sm:text-[10px] font-extrabold text-amber-300 shrink-0 tabular-nums">
                  LV.{hostLevel}
                </span>
                {hostVipLevel > 0 && (
                  <span className="text-[9px] sm:text-[10px] font-extrabold text-fuchsia-300 shrink-0 tabular-nums">
                    VIP{hostVipLevel}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1 text-[9.5px] sm:text-[10px] text-purple-200/80 min-w-0 max-w-full overflow-hidden">
                <span className="hidden sm:inline truncate font-medium max-w-[120px]">
                  {room.host.name}
                </span>
                <StaffRoleTag userId={room.host.id} badge={room.host.publicStaffBadge} size="xs" />
                <span className="hidden sm:inline text-purple-300/40">·</span>
                <button
                  type="button"
                  onClick={() => void handleCopyRoomId()}
                  data-testid="party-copy-room-id"
                  className="flex items-center gap-1 text-purple-100/90 hover:text-white transition-colors font-semibold tabular-nums min-w-0 max-w-full overflow-hidden"
                  title="Copy Room ID"
                >
                  <span className="truncate">ID:{roomCode}</span>
                  {copiedId ? (
                    <Check className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                  ) : (
                    <Copy className="w-2.5 h-2.5 text-purple-300/80 shrink-0" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Right Compact Controls: Viewers | Mod | Music | Share | Minimize | Leave/Close */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {canModeratePlatform && !isHost && (
              <button
                type="button"
                onClick={() => setSelectedUserModal(room.host)}
                className="h-8 sm:h-9 px-2 sm:px-2.5 rounded-full bg-emerald-600/80 hover:bg-emerald-500 border border-emerald-300/60 flex items-center gap-1 text-[11px] sm:text-xs font-black text-white shadow-md transition-colors"
                title="Moderator Controls (Drop Party / Ban 24h / Suspend / Block ID)"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Mod</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsParticipantsOpen(true)}
              data-testid="party-viewers-btn"
              className="h-8 sm:h-9 px-2 sm:px-2.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-purple-300/20 flex items-center gap-1 text-[11px] sm:text-xs font-bold tabular-nums transition-colors"
              aria-label="Online viewers"
            >
              <Users className="w-3.5 h-3.5 text-amber-200" />
              <span>{onlineCount}</span>
            </button>

            <button
              type="button"
              onClick={() => openInviteDrawer()}
              data-testid="party-top-invite-btn"
              className={`relative h-8 sm:h-9 px-2 sm:px-2.5 rounded-full border flex items-center gap-1 text-[11px] sm:text-xs font-bold transition-colors ${
                topInviteBadgeCount > 0
                  ? 'bg-gradient-to-r from-[#8B20FF]/85 to-[#FA26A0]/85 border-pink-300/60 text-white shadow-md shadow-fuchsia-600/30'
                  : 'bg-white/[0.08] hover:bg-white/[0.14] border-purple-300/20 text-purple-100'
              }`}
              aria-label={canManage ? 'Invitations and Seat Requests' : 'Seat Invites and Requests'}
              title={canManage ? 'Invitations & Seat Requests' : 'Seat Invites & Requests'}
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden xs:inline sm:inline">Invite</span>
              {topInviteBadgeCount > 0 && (
                <span
                  data-testid="party-top-invite-badge"
                  className="min-w-[16px] h-4 px-1 rounded-full bg-white text-[#6B12C9] text-[10px] font-black flex items-center justify-center tabular-nums leading-none"
                >
                  {topInviteBadgeCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsMusicOpen(true)}
              data-testid="party-music-btn"
              className={`h-8 w-8 sm:h-9 sm:w-9 rounded-full border flex items-center justify-center transition-all ${
                isMusicPlaying
                  ? 'bg-gradient-to-r from-rose-500/85 to-fuchsia-600/85 border-pink-300/55 text-white shadow-md shadow-fuchsia-600/35'
                  : 'bg-white/[0.08] hover:bg-white/[0.14] border-purple-300/20 text-purple-100'
              }`}
              aria-label="YouTube Party Music"
              title="YouTube Party Music"
            >
              {isMusicPlaying ? (
                <Disc3 className="w-4 h-4 animate-spin" />
              ) : (
                <Music2 className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleShareRoom()}
              data-testid="party-share-btn"
              className="h-8 w-8 sm:h-9 sm:w-9 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-purple-300/20 flex items-center justify-center text-purple-100 transition-colors"
              aria-label="Share Room"
              title="Share Room"
            >
              <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>

            <button
              type="button"
              onClick={onMinimize}
              data-testid="party-minimize-btn"
              className="h-8 w-8 sm:h-9 sm:w-9 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-purple-300/20 flex items-center justify-center text-purple-100 transition-colors"
              aria-label="Minimize Room"
              title="Minimize"
            >
              <ChevronDown className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (isHost) {
                  setIsExitConfirmOpen(true);
                } else {
                  void handleCleanExit(false);
                }
              }}
              data-testid="party-exit-btn"
              className="h-8 w-8 sm:h-9 sm:w-9 rounded-full bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/30 flex items-center justify-center text-rose-100 transition-colors"
              aria-label="Leave Room"
              title={isHost ? 'End or Minimize Room' : 'Leave Room'}
            >
              <X className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* ===================================================================== */}
      {/* MAIN CONTENT SHELL (Upper ~65% Stage + Lower ~30% Chat + Fixed Footer)*/}
      {/* ===================================================================== */}
      <main className="relative z-10 flex-1 min-h-0 w-full max-w-3xl lg:max-w-4xl mx-auto px-3 pt-2.5 pb-2 flex flex-col gap-2.5 overflow-hidden">
        {/* Real-Time Animated Join Entry Ribbon ("جوائننگ کی پٹی") */}
        <PartyJoinEntryBanner
          currentEntry={joinEntryQueue[0] || null}
          onComplete={handleDismissJoinEntry}
        />

        {/* Incoming Seat Invitation Banner */}
        {activeIncomingInvite && !isLocalSpeaker && (
          <div
            data-testid="party-incoming-invite-banner"
            className="shrink-0 flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-purple-600/35 border border-fuchsia-300/45 backdrop-blur-md shadow-lg"
          >
            <div className="min-w-0 text-xs">
              <p className="font-bold text-white truncate">
                {activeIncomingInvite.fromHost.name} invited you to Guest Seat #{activeIncomingInvite.seatIndex + 1}
              </p>
              <p className="text-[10px] text-purple-100/80">
                Tap Accept to join · Expires in {Math.max(0, Math.ceil((activeIncomingInvite.expiresAt - inviteClockNow) / 1000))}s
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                data-testid="party-banner-decline-invite"
                onClick={() => void handleRespondInvite(false)}
                className="px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold text-white"
              >
                Reject
              </button>
              <button
                type="button"
                data-testid="party-banner-accept-invite"
                onClick={() => void handleRespondInvite(true)}
                className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#8B20FF] to-[#FA26A0] text-xs font-bold text-white shadow"
              >
                Accept
              </button>
            </div>
          </div>
        )}

        {/* Tap to Unlock Audio (Browser Autoplay Gate Only) */}
        {audioSnap.autoplayBlocked && (
          <button
            type="button"
            onClick={() => partyRoomAudioEngine.unlockAudio()}
            className="shrink-0 w-full py-2 px-3 rounded-2xl bg-amber-500/20 border border-amber-300/40 text-amber-100 text-xs font-bold flex items-center justify-center gap-2 backdrop-blur-md"
          >
            <Volume2 className="w-4 h-4" />
            <span>Tap to Hear Live Room Audio</span>
          </button>
        )}

        {/* Actionable Microphone Permission Recovery Banner (Only when Speaker mic is blocked) */}
        {isLocalSpeaker && audioSnap.micPermissionDenied && (
          <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-rose-500/20 border border-rose-400/40 backdrop-blur-md text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <MicOff className="w-4 h-4 text-rose-300 shrink-0" />
              <span className="text-rose-100 font-semibold truncate">
                Microphone permission blocked — allow mic access to speak
              </span>
            </div>
            <button
              type="button"
              onClick={() => void partyRoomAudioEngine.retryMicrophone()}
              className="px-3 py-1 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-[11px] shrink-0 transition-colors"
            >
              Retry Mic
            </button>
          </div>
        )}

        {/* Actionable Voice Recovery Banner (Only when RTC failed after retries) */}
        {audioSnap.connectionState === 'error' && (
          <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-amber-500/20 border border-amber-400/40 backdrop-blur-md text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-amber-300 shrink-0" />
              <span className="text-amber-100 font-semibold truncate">
                {audioSnap.lastError || 'Voice connection interrupted — tap to reconnect'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void partyRoomAudioEngine.forceReconnect()}
              className="px-3 py-1 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-[11px] shrink-0 transition-colors"
            >
              Reconnect
            </button>
          </div>
        )}

        {/* Concurrent Multi-Sender Live Gift Combo Stack (supports 6+ simultaneous senders independently) */}
        <PartyConcurrentGiftBanners banners={activeGiftBanners} maxVisible={6} />

        {/* Compact Synced YouTube Now-Playing Mini-Bar */}
        {activeMusicTrack && (
          <div
            data-testid="party-music-mini-bar"
            className="shrink-0 flex items-center gap-2 px-2.5 py-1.5 rounded-2xl bg-[#180B32]/82 border border-fuchsia-300/30 backdrop-blur-md shadow-lg"
          >
            <button
              type="button"
              onClick={() => setIsMusicOpen(true)}
              className="flex items-center gap-2 min-w-0 flex-1 text-left focus:outline-none"
            >
              <div className="relative w-8 h-8 rounded-xl overflow-hidden bg-black/50 border border-fuchsia-300/30 shrink-0">
                <img
                  src={
                    activeMusicTrack.thumbnailUrl ||
                    `https://i.ytimg.com/vi/${activeMusicTrack.youtubeVideoId}/hqdefault.jpg`
                  }
                  alt={activeMusicTrack.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-extrabold text-white truncate">
                  {activeMusicTrack.title}
                </p>
                <p className="text-[10px] text-purple-200/75 truncate tabular-nums">
                  {activeMusicTrack.artist || 'YouTube'} ·{' '}
                  {isMusicPlaying ? formatMusicTime(musicProgress.pos) : 'Paused'}
                </p>
              </div>
            </button>

            <div className="flex items-center gap-1 shrink-0">
              {musicAutoplayBlocked && isMusicPlaying && (
                <button
                  type="button"
                  onClick={() => ytAudioRef.current?.unlockPlayback()}
                  className="px-2 py-1 rounded-xl bg-amber-500/25 border border-amber-300/45 text-[10px] font-extrabold text-amber-100"
                >
                  Hear
                </button>
              )}

              {canManage && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      void handleMusicControl({ action: isMusicPlaying ? 'pause' : 'play' }).catch(
                        () => {}
                      )
                    }
                    className="w-7 h-7 rounded-full bg-gradient-to-r from-[#8B20FF] to-[#FA26A0] flex items-center justify-center text-white"
                    aria-label={isMusicPlaying ? 'Pause music' : 'Play music'}
                  >
                    {isMusicPlaying ? (
                      <Pause className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    )}
                  </button>
                  {(musicState?.queue?.length || 0) > 1 && (
                    <button
                      type="button"
                      onClick={() => void handleMusicControl({ action: 'next' }).catch(() => {})}
                      className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
                      aria-label="Next song"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={() => setIsLocalMusicMuted((m) => !m)}
                className={`w-7 h-7 rounded-full flex items-center justify-center border transition-colors ${
                  isLocalMusicMuted
                    ? 'bg-rose-500/25 border-rose-400/40 text-rose-200'
                    : 'bg-white/10 border-purple-300/25 text-purple-100 hover:bg-white/20'
                }`}
                title={isLocalMusicMuted ? 'Unmute Music' : 'Mute Music'}
                aria-label={isLocalMusicMuted ? 'Unmute Music' : 'Mute Music'}
              >
                {isLocalMusicMuted ? (
                  <VolumeX className="w-3.5 h-3.5" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        )}

        {/* Compact Live Voice Stage Summary Line */}
        <div className="shrink-0 flex items-center justify-center gap-2 text-[11px] text-purple-100/80 font-semibold tabular-nums">
          <span>Lenzo Party · Live Voice Stage</span>
          <span className="text-purple-300/45">·</span>
          <span className="text-emerald-300">{activeLiveSpeakersCount} Live</span>
          <span className="text-purple-300/45">·</span>
          <span>
            {occupiedStageCount}/{totalStageSeats}
          </span>
        </div>

        {/* ================================================================= */}
        {/* 2. HOST AND VIP SECTION (Top Two Prominent Starburst Seats)       */}
        {/* ================================================================= */}
        <section
          aria-label="Host and VIP Stage"
          data-testid="party-host-vip-section"
          className="shrink-0 grid grid-cols-2 gap-3 max-w-md mx-auto w-full px-2"
        >
          {/* SEAT 1: HOST (Permanently Fixed First Position — Golden Starburst Frame) */}
          <button
            type="button"
            data-testid="party-host-card"
            onClick={() => setSelectedSeatModal({ kind: 'host' })}
            className="group flex flex-col items-center text-center focus:outline-none active:scale-[0.98] transition-transform"
          >
            <div className="relative">
              <StarburstAvatarFrame
                variant="host"
                speaking={hostSpeaking}
                speakingLevel={hostSpeakingLevel}
                sizeClass="w-[74px] h-[74px] sm:w-[82px] sm:h-[82px]"
              >
                {room.host.avatar ? (
                  <img
                    src={room.host.avatar}
                    alt={room.host.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#8B20FF] to-[#FA26A0] flex items-center justify-center text-lg font-black">
                    {getInitial(room.host.name)}
                  </div>
                )}
              </StarburstAvatarFrame>

              {/* Golden Crown Badge (bottom-right) */}
              <span className="absolute bottom-1 right-1 z-20 w-5 h-5 rounded-full bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950 border border-[#120726] flex items-center justify-center shadow">
                <Crown className="w-3 h-3 fill-current" />
              </span>

              {/* Live Mic Status Badge (bottom-left) */}
              <span
                className={`absolute bottom-1 left-1 z-20 w-5 h-5 rounded-full border border-[#120726] flex items-center justify-center shadow ${
                  hostMuted
                    ? 'bg-slate-800 text-rose-300'
                    : hostSpeaking
                    ? 'bg-emerald-400 text-slate-950 shadow-[0_0_10px_rgba(52,211,153,0.8)]'
                    : 'bg-[#8B20FF] text-white'
                }`}
              >
                {hostMuted ? <MicOff className="w-2.5 h-2.5" /> : <Mic className="w-2.5 h-2.5" />}
              </span>
            </div>

            <p
              className={`mt-1 inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-extrabold truncate max-w-[144px] drop-shadow transition-colors ${
                hostSpeaking ? 'text-emerald-200' : 'text-white'
              }`}
            >
              {hostSpeaking && <SpeakingWaveBars size="sm" colorClass="bg-emerald-300" />}
              <span className="truncate">{room.host.name}</span>
            </p>

            {/* Always-Visible Host Metadata: HOST · LV · VIP · Live Gifting Received */}
            <div
              data-testid="party-host-meta"
              className="mt-0.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-black/45 border border-amber-300/25 text-[10px] font-bold text-white/95 tabular-nums max-w-full"
            >
              <span className="text-amber-300">HOST</span>
              <span className="text-white/35">·</span>
              <span className="text-purple-100">LV.{hostLevel}</span>
              {hostVipLevel > 0 && (
                <>
                  <span className="text-white/35">·</span>
                  <span className="text-fuchsia-300">VIP{hostVipLevel}</span>
                </>
              )}
              <span className="text-white/35">·</span>
              <span className="inline-flex items-center gap-0.5 text-amber-200">
                <Gift className="w-2.5 h-2.5 text-amber-300 shrink-0" />
                <span>{hostCoins.toLocaleString()}</span>
              </span>
            </div>
          </button>

          {/* SEAT 2: VIP (Follows Assigned VIP User, Separate from Guest Count) */}
          <button
            type="button"
            data-testid="party-vip-card"
            onClick={() => {
              if (vipUser) {
                setSelectedSeatModal({ kind: 'vip' });
              } else if (canGhostDirectSeat && !isHost) {
                // Ghost IDs can directly take an open VIP seat without host approval or invite
                void handleAssignVip(currentUser.id);
              } else if (canManage) {
                setManageTab('vip');
                setIsManageOpen(true);
              } else {
                showToast('VIP seat is assigned by the Host.');
              }
            }}
            className="group flex flex-col items-center text-center focus:outline-none active:scale-[0.98] transition-transform"
          >
            <div className="relative">
              {vipUser ? (
                <StarburstAvatarFrame
                  variant="vip"
                  speaking={vipSpeaking}
                  speakingLevel={vipSpeakingLevel}
                  sizeClass="w-[74px] h-[74px] sm:w-[82px] sm:h-[82px]"
                >
                  {vipUser.avatar ? (
                    <img
                      src={vipUser.avatar}
                      alt={vipUser.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-amber-400 to-fuchsia-600 flex items-center justify-center text-lg font-black">
                      {getInitial(vipUser.name)}
                    </div>
                  )}
                </StarburstAvatarFrame>
              ) : activeSeatDesign === 'star' ? (
                <StarSeatEmblem
                  idKey="vip-open"
                  sizeClass="w-[74px] h-[74px] sm:w-[82px] sm:h-[82px]"
                  accent="vip"
                >
                  <Plus className="w-6 h-6 text-amber-200 group-hover:text-white transition-colors" />
                </StarSeatEmblem>
              ) : (
                <AnimatedMicSeatEmblem
                  idKey="vip-open"
                  shape={activeSeatDesign === 'mic_square' ? 'square' : 'round'}
                  sizeClass="w-[74px] h-[74px] sm:w-[82px] sm:h-[82px]"
                  accent="vip"
                />
              )}

              {/* VIP Sparkle Badge (bottom-right) */}
              <span className="absolute bottom-1 right-1 z-20 w-5 h-5 rounded-full bg-gradient-to-br from-fuchsia-400 to-purple-600 text-white border border-[#120726] flex items-center justify-center shadow">
                <Sparkles className="w-3 h-3" />
              </span>

              {/* VIP Mic Badge when occupied (bottom-left) */}
              {vipUser && (
                <span
                  className={`absolute bottom-1 left-1 z-20 w-5 h-5 rounded-full border border-[#120726] flex items-center justify-center shadow ${
                    vipHostMuted
                      ? 'bg-rose-600 text-white'
                      : vipMuted
                      ? 'bg-slate-800 text-white/80'
                      : vipSpeaking
                      ? 'bg-emerald-400 text-slate-950 shadow-[0_0_10px_rgba(52,211,153,0.8)]'
                      : 'bg-[#8B20FF] text-white'
                  }`}
                >
                  {vipMuted ? <MicOff className="w-2.5 h-2.5" /> : <Mic className="w-2.5 h-2.5" />}
                </span>
              )}
            </div>

            <p
              className={`mt-1 inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-extrabold truncate max-w-[144px] drop-shadow transition-colors ${
                vipSpeaking ? 'text-emerald-200' : 'text-white'
              }`}
            >
              {vipSpeaking && <SpeakingWaveBars size="sm" colorClass="bg-emerald-300" />}
              <span className="truncate">
                {vipUser ? vipUser.name : canManage ? 'Assign VIP' : 'VIP Seat'}
              </span>
            </p>

            {/* VIP Metadata Strip */}
            <div
              data-testid="party-vip-meta"
              className="mt-0.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-black/45 border border-fuchsia-300/25 text-[10px] font-bold text-white/95 tabular-nums max-w-full"
            >
              <span className="text-fuchsia-300">VIP</span>
              {vipUser && moderatorIdsSet.has(vipUser.id) && <ModBadge size="xs" />}
              {vipUser ? (
                <>
                  <span className="text-white/35">·</span>
                  <span className="text-purple-100">LV.{vipUserLevel}</span>
                  {vipUserTier > 0 && (
                    <>
                      <span className="text-white/35">·</span>
                      <span className="text-amber-300">V{vipUserTier}</span>
                    </>
                  )}
                  <span className="text-white/35">·</span>
                  <span className="inline-flex items-center gap-0.5 text-amber-200">
                    <Gift className="w-2.5 h-2.5 text-amber-300 shrink-0" />
                    <span>{vipCoins.toLocaleString()}</span>
                  </span>
                </>
              ) : (
                <>
                  <span className="text-white/35">·</span>
                  <span className="text-purple-200/75">{canManage ? 'Tap to set' : 'Reserved'}</span>
                </>
              )}
            </div>
          </button>
        </section>

        {/* ================================================================= */}
        {/* 3. DYNAMIC GUEST SEAT SYSTEM (4-Column STAR-TYPE Glass Seats)     */}
        {/*    Supports 4 / 8 / 12 / 16 Guest Seats inside Host → Manage      */}
        {/* ================================================================= */}
        <section
          aria-label="Guest Seats"
          data-testid="party-guest-seat-grid"
          data-seat-count={guestSeatCount}
          data-seat-shape={activeSeatDesign}
          className={`shrink-0 grid grid-cols-4 ${seatDensity.gap} px-1`}
        >
          {guestSeats.map((occupant, idx) => {
            const seatNumber = idx + 1;
            const isSeatLocked = lockedSeatsSet.has(idx);
            const muted = occupant ? isUserMuted(occupant.id) : false;
            const hostMuted = occupant ? isUserHostMuted(occupant.id) : false;
            const speakingLevel = occupant && !muted ? getSpeakingLevel(occupant.id) : 0;
            const speaking = Boolean(occupant && !muted && speakingLevel > 5);
            const seatCoins = occupant ? room.seatCoinsReceived?.[occupant.id] || 0 : 0;

            const isMyRequestedSeat =
              !occupant && myPendingSeatRequest?.seatIndex === idx;

            return (
              <button
                key={`guest-seat-${idx}`}
                type="button"
                data-testid={`party-guest-seat-${idx}`}
                onClick={() => {
                  if (occupant) {
                    setSelectedSeatModal({ kind: 'guest', index: idx });
                  } else if (canGhostDirectSeat && !isHost) {
                    // Ghost IDs sit directly on ANY open or locked guest seat with zero invite & zero approval
                    void handleTakeSeat(idx);
                  } else if (isSeatLocked) {
                    if (canManage) {
                      setSelectedSeatModal({ kind: 'guest', index: idx });
                    } else {
                      showToast(`Seat #${seatNumber} is locked by the Host.`);
                    }
                  } else if (isLocalModerator && !isHost) {
                    // Assigned Moderators can directly join any open unlocked seat without Host approval
                    if (!isLocalSpeaker) {
                      void handleTakeSeat(idx);
                    } else {
                      setSelectedSeatModal({ kind: 'guest', index: idx });
                    }
                  } else if (canManage) {
                    setSelectedSeatModal({ kind: 'guest', index: idx });
                  } else if (isLocalSpeaker) {
                    showToast('You are already on stage. Step down or ask the Host to move seats.');
                  } else {
                    // Regular audience ALWAYS sends a seat request (never auto-occupies)
                    void handleRequestSeat(idx);
                  }
                }}
                className="group relative flex flex-col items-center justify-center transition-transform duration-150 active:scale-[0.95] focus:outline-none"
              >
                {/* Dynamic Seat Emblem: Classic Stars OR Animated Tilted Mic (Square / Circle) */}
                <div className="relative">
                  {activeSeatDesign === 'star' ? (
                    <StarSeatEmblem
                      idKey={`guest-${idx}`}
                      sizeClass={seatDensity.starSize}
                      occupied={Boolean(occupant)}
                      speaking={speaking}
                      speakingLevel={speakingLevel}
                      locked={isSeatLocked}
                    >
                      {occupant ? (
                        <div
                          className={`${seatDensity.avatarSize} rounded-full overflow-hidden flex items-center justify-center ring-[1.5px] transition-shadow duration-200 ${
                            speaking
                              ? 'ring-emerald-300 shadow-[0_0_12px_rgba(52,211,153,0.85)]'
                              : 'ring-amber-200/90 shadow-md'
                          }`}
                        >
                          {occupant.avatar ? (
                            <img
                              src={occupant.avatar}
                              alt={occupant.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full bg-gradient-to-br from-[#8B20FF] to-[#FA26A0] flex items-center justify-center text-[11px] font-black">
                              {getInitial(occupant.name)}
                            </div>
                          )}
                        </div>
                      ) : isSeatLocked ? (
                        <Lock className={`${seatDensity.plusIcon} text-purple-200/60`} />
                      ) : !canManage ? (
                        <Hand
                          className={`${seatDensity.plusIcon} ${
                            isMyRequestedSeat
                              ? 'text-emerald-300 animate-pulse'
                              : 'text-amber-200/90 group-hover:text-white'
                          }`}
                        />
                      ) : (
                        <Plus className={`${seatDensity.plusIcon} text-amber-100 group-hover:text-white`} />
                      )}
                    </StarSeatEmblem>
                  ) : (
                    <AnimatedMicSeatEmblem
                      idKey={`guest-mic-${idx}`}
                      shape={activeSeatDesign === 'mic_square' ? 'square' : 'round'}
                      sizeClass={seatDensity.starSize}
                      occupied={Boolean(occupant)}
                      speaking={speaking}
                      speakingLevel={speakingLevel}
                      locked={isSeatLocked}
                      requested={isMyRequestedSeat}
                    >
                      {occupant ? (
                        <div
                          className={`w-full h-full overflow-hidden flex items-center justify-center ${
                            activeSeatDesign === 'mic_square' ? 'rounded-[15px]' : 'rounded-full'
                          }`}
                        >
                          {occupant.avatar ? (
                            <img
                              src={occupant.avatar}
                              alt={occupant.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full bg-gradient-to-br from-[#8B20FF] to-[#FA26A0] flex items-center justify-center text-[11px] font-black">
                              {getInitial(occupant.name)}
                            </div>
                          )}
                        </div>
                      ) : isSeatLocked ? (
                        <Lock className={`${seatDensity.plusIcon} text-purple-200/60`} />
                      ) : null}
                    </AnimatedMicSeatEmblem>
                  )}

                  {/* Live Mic Status Indicator when Occupied */}
                  {occupant && (
                    <span
                      className={`absolute bottom-0 right-0 z-20 w-4 h-4 rounded-full border border-[#120726] flex items-center justify-center shadow ${
                        hostMuted
                          ? 'bg-rose-600 text-white'
                          : muted
                          ? 'bg-slate-800 text-white/85'
                          : speaking
                          ? 'bg-emerald-400 text-slate-950 shadow-[0_0_8px_rgba(52,211,153,0.85)]'
                          : 'bg-[#8B20FF] text-white'
                      }`}
                    >
                      {muted ? <MicOff className="w-2.5 h-2.5" /> : <Mic className="w-2.5 h-2.5" />}
                    </span>
                  )}
                </div>

                {/* Seat Label / Username Capsule with Live Talking Wave Bars */}
                <span
                  className={`mt-0.5 px-2 py-0.5 rounded-full border transition-colors ${seatDensity.nameText} font-semibold truncate max-w-[92px] leading-tight inline-flex items-center gap-1 ${
                    speaking
                      ? 'bg-emerald-950/75 border-emerald-400/75 text-emerald-100 shadow-[0_0_10px_rgba(16,185,129,0.45)]'
                      : 'bg-black/45 border-white/10 text-white/95'
                  }`}
                >
                  {speaking && <SpeakingWaveBars size="xs" colorClass="bg-emerald-300" />}
                  {occupant && moderatorIdsSet.has(occupant.id) && (
                    <ShieldCheck className="w-2.5 h-2.5 text-cyan-300 shrink-0" />
                  )}
                  <span className="truncate">
                    {occupant ? occupant.name : isSeatLocked ? 'Locked' : `Seat ${seatNumber}`}
                  </span>
                </span>

                {/* Live Gift Coins Counter when > 0 */}
                {seatCoins > 0 && guestSeatCount < 16 && (
                  <span className="text-[9px] font-bold text-amber-300 tabular-nums leading-none mt-0.5 inline-flex items-center gap-0.5">
                    <Gift className="w-2.5 h-2.5" />
                    {seatCoins.toLocaleString()}
                  </span>
                )}
              </button>
            );
          })}
        </section>

        {/* ================================================================= */}
        {/* 4. HOST MANAGEMENT CONTROLS (Directly Below Guest Seats)          */}
        {/*    Visible ONLY to Host or Verified Admin                         */}
        {/* ================================================================= */}
        {canManage ? (
          <section
            aria-label="Host Controls"
            data-testid="party-host-controls"
            className="shrink-0 grid grid-cols-4 gap-2"
          >
            <button
              type="button"
              data-testid="host-ctrl-mute-all"
              onClick={() => void handleHostMuteAll()}
              className={`min-h-[42px] px-2 rounded-2xl backdrop-blur-md border flex items-center justify-center gap-1.5 text-[11px] font-bold transition-all active:scale-[0.97] ${
                room.allMuted
                  ? 'bg-rose-500/25 border-rose-400/50 text-rose-100'
                  : 'bg-white/[0.08] hover:bg-white/[0.13] border-purple-300/20 text-white/90'
              }`}
            >
              {room.allMuted ? <MicOff className="w-3.5 h-3.5 shrink-0" /> : <Mic className="w-3.5 h-3.5 shrink-0 text-purple-200" />}
              <span className="truncate">{room.allMuted ? 'Unmute All' : 'Mute All'}</span>
            </button>

            <button
              type="button"
              data-testid="host-ctrl-manage"
              onClick={() => {
                setManageTab('layout');
                setIsManageOpen(true);
              }}
              className="relative min-h-[42px] px-2 rounded-2xl bg-white/[0.08] hover:bg-white/[0.13] backdrop-blur-md border border-purple-300/20 flex items-center justify-center gap-1.5 text-[11px] font-bold text-white/90 transition-all active:scale-[0.97]"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0 text-purple-200" />
              <span className="truncate">Manage</span>
            </button>

            <button
              type="button"
              data-testid="host-ctrl-invite"
              onClick={() => openInviteDrawer()}
              className="relative min-h-[42px] px-2 rounded-2xl bg-white/[0.08] hover:bg-white/[0.13] backdrop-blur-md border border-purple-300/20 flex items-center justify-center gap-1.5 text-[11px] font-bold text-white/90 transition-all active:scale-[0.97]"
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0 text-purple-200" />
              <span className="truncate">Invite</span>
              {pendingRequestsCount > 0 && (
                <span className="min-w-[16px] h-4 px-1 rounded-full bg-[#FA26A0] text-white text-[10px] font-black flex items-center justify-center tabular-nums leading-none shrink-0">
                  {pendingRequestsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              data-testid="host-ctrl-settings"
              onClick={() => setIsSettingsOpen(true)}
              className="min-h-[42px] px-2 rounded-2xl bg-white/[0.08] hover:bg-white/[0.13] backdrop-blur-md border border-purple-300/20 flex items-center justify-center gap-1.5 text-[11px] font-bold text-white/90 transition-all active:scale-[0.97]"
            >
              <Settings className="w-3.5 h-3.5 shrink-0 text-purple-200" />
              <span className="truncate">Settings</span>
            </button>
          </section>
        ) : (
          /* Clean Compact Voice Action Bar for Guests, VIP & Listeners */
          <section
            aria-label="Voice Controls"
            data-testid="party-participant-controls"
            className="shrink-0 flex items-center gap-2"
          >
            {isLocalSpeaker ? (
              <>
                <button
                  type="button"
                  onClick={() => void handleToggleMic()}
                  className={`flex-1 min-h-[42px] px-3 rounded-2xl backdrop-blur-md border flex items-center justify-center gap-2 text-xs font-bold transition-all active:scale-[0.98] ${
                    isLocalHostMuted
                      ? 'bg-rose-500/25 border-rose-400/50 text-rose-100'
                      : audioSnap.isMicMuted
                      ? 'bg-white/[0.07] border-purple-300/20 text-white/80'
                      : 'bg-emerald-500/20 border-emerald-400/50 text-emerald-100'
                  }`}
                >
                  {audioSnap.isMicMuted || isLocalHostMuted ? (
                    <MicOff className="w-4 h-4" />
                  ) : (
                    <Mic className="w-4 h-4" />
                  )}
                  <span>
                    {isLocalHostMuted
                      ? 'Muted by Host'
                      : audioSnap.isMicMuted
                      ? 'Mic Muted'
                      : 'Mic Live'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleLeaveSeat()}
                  data-testid="party-step-down-btn"
                  className="min-h-[42px] px-3.5 rounded-2xl bg-white/[0.07] hover:bg-white/[0.12] backdrop-blur-md border border-purple-300/20 text-xs font-bold text-purple-100 transition-colors"
                >
                  Step Down
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (canGhostDirectSeat && !isHost) {
                      void handleTakeSeat();
                    } else {
                      void handleRequestSeat(undefined, hasPendingSeatRequest);
                    }
                  }}
                  data-testid="party-join-seat-btn"
                  className={`flex-1 min-h-[42px] px-3 rounded-2xl backdrop-blur-md border flex items-center justify-center gap-2 text-xs font-bold text-white transition-all active:scale-[0.98] ${
                    hasPendingSeatRequest && !canGhostDirectSeat
                      ? 'bg-amber-500/25 hover:bg-amber-500/35 border-amber-300/50'
                      : 'bg-purple-600/30 hover:bg-purple-600/45 border-purple-300/35'
                  }`}
                >
                  {canGhostDirectSeat && !isHost ? (
                    <>
                      <Mic className="w-4 h-4 text-fuchsia-300" />
                      <span>Take Seat Directly</span>
                    </>
                  ) : (
                    <>
                      <Hand className="w-4 h-4 text-amber-300" />
                      <span>
                        {hasPendingSeatRequest
                          ? myPendingSeatRequest && myPendingSeatRequest.seatIndex >= 0
                            ? `Requested Seat #${myPendingSeatRequest.seatIndex + 1} · Cancel`
                            : 'Seat Requested · Cancel'
                          : 'Request Seat'}
                      </span>
                    </>
                  )}
                </button>
                {activeIncomingInvite && (
                  <button
                    type="button"
                    onClick={() => openInviteDrawer()}
                    className="min-h-[42px] px-3 rounded-2xl bg-gradient-to-r from-[#8B20FF] to-[#FA26A0] text-xs font-extrabold text-white shadow-md shrink-0"
                  >
                    View Invite
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={handleToggleSpeaker}
              data-testid="party-speaker-toggle-btn"
              className={`min-h-[42px] min-w-[44px] px-3 rounded-2xl backdrop-blur-md border flex items-center justify-center transition-colors ${
                audioSnap.isSpeakerMuted
                  ? 'bg-rose-500/20 border-rose-400/40 text-rose-200'
                  : 'bg-white/[0.07] border-purple-300/20 text-purple-100'
              }`}
              aria-label={audioSnap.isSpeakerMuted ? 'Unmute room audio' : 'Mute room audio'}
            >
              {audioSnap.isSpeakerMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </section>
        )}

        {/* ================================================================= */}
        {/* 5. CHAT & COMMENT AREA (Interactive Swipe-to-Reply, Edit, Delete) */}
        {/* ================================================================= */}
        <PartyChatFeed
          messages={messages}
          announcement={room.announcement}
          hostId={room.host.id}
          vipUserId={vipUser?.id}
          currentUserId={currentUser.id}
          moderatorIds={moderatorIdsSet}
          participantLevels={(() => {
            const map = new Map<string, number>();
            if (typeof room.host.level === 'number') map.set(room.host.id, room.host.level);
            if (typeof currentUser.level === 'number') map.set(currentUser.id, currentUser.level);
            for (const p of participants) {
              if (p?.user?.id && typeof p.user.level === 'number') {
                map.set(p.user.id, p.user.level);
              }
            }
            return map;
          })()}
          canManage={canManage}
          isHost={isHost}
          scrollRef={chatScrollRef}
          onReply={handleStartReply}
          onMentionUser={handleInsertMention}
          onStartEdit={handleStartEdit}
          onDeleteMessage={(msg) => void handleDeleteChatMessage(msg)}
          onClearHistory={() => void handleClearChatHistory()}
          onSelectUserFromMessage={(msg) => {
            const matched = participants.find((p) => p.user.id === msg.userId)?.user;
            const target: UserProfile = matched || {
              id: msg.userId,
              displayId: msg.userId.slice(-6).toUpperCase(),
              name: msg.userName,
              username: `@${msg.userName.toLowerCase().replace(/\s+/g, '')}`,
              avatar: msg.userAvatar || '',
              bio: '',
              level: typeof msg.userLevel === 'number' ? msg.userLevel : 0,
              vipLevel: msg.vipLevel || 0,
              isVIP: (msg.vipLevel || 0) > 0,
              fansCount: '0',
              followingCount: 0,
              likesCount: '0',
              coins: 0,
              diamonds: 0,
              country: 'Global',
            };
            if (target.id === currentUser.id) {
              onSelectUser?.(target);
            } else {
              setSelectedUserModal(target);
            }
          }}
        />

        {/* ================================================================= */}
        {/* 6. FIXED BOTTOM ACTION BAR                                        */}
        {/*    [Mic] [Comment Input + @ + Emoji + Send ➤] [🎁 Gift] [✉️ Inbox] */}
        {/* ================================================================= */}
        <footer className="relative shrink-0 pb-[max(0.25rem,env(safe-area-inset-bottom))]">
          {/* Active Reply or Edit Context Banner */}
          {(replyTarget || editingMessage) && (
            <div
              data-testid={editingMessage ? 'party-chat-editing-bar' : 'party-chat-replying-bar'}
              className="mb-1.5 px-3 py-1.5 rounded-2xl bg-[#1C0D38]/95 border border-cyan-400/35 backdrop-blur-md flex items-center justify-between gap-2 text-[11px]"
            >
              <div className="min-w-0 flex items-center gap-1.5">
                {editingMessage ? (
                  <>
                    <Pencil className="w-3 h-3 text-amber-300 shrink-0" />
                    <span className="font-bold text-amber-200 shrink-0">Editing comment</span>
                    <span className="text-white/65 truncate">{editingMessage.text}</span>
                  </>
                ) : (
                  <>
                    <CornerUpLeft className="w-3 h-3 text-cyan-300 shrink-0" />
                    <span className="font-bold text-cyan-200 shrink-0">
                      Replying to @{replyTarget?.userName}
                    </span>
                    <span className="text-white/65 truncate">{replyTarget?.text}</span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  if (editingMessage) {
                    setEditingMessage(null);
                    setChatInput('');
                  }
                  setReplyTarget(null);
                }}
                className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
                aria-label="Cancel reply or edit"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          {/* @Mention Autocomplete Picker */}
          {isMentionPickerOpen && (
            <div
              data-testid="party-mention-popover"
              className="absolute bottom-full left-0 right-0 mb-2 p-2 rounded-2xl bg-[#180B30]/95 backdrop-blur-xl border border-cyan-400/35 shadow-2xl max-h-44 overflow-y-auto z-30 space-y-1"
            >
              <div className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cyan-200/80 flex items-center justify-between">
                <span>Tag someone in this room</span>
                <button
                  type="button"
                  onClick={() => setIsMentionPickerOpen(false)}
                  className="text-white/60 hover:text-white"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
              {participants
                .filter((p) => {
                  if (!mentionQuery) return true;
                  return (
                    p.user.name.toLowerCase().includes(mentionQuery) ||
                    (p.user.username || '').toLowerCase().includes(mentionQuery)
                  );
                })
                .slice(0, 12)
                .map((p) => (
                  <button
                    key={p.user.id}
                    type="button"
                    data-testid={`mention-option-${p.user.id}`}
                    onClick={() => handleInsertMention(p.user.id, p.user.name)}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-left transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <img
                        src={
                          p.user.avatar ||
                          `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(p.user.name)}`
                        }
                        alt={p.user.name}
                        className="w-6 h-6 rounded-full object-cover shrink-0"
                      />
                      <span className="text-xs font-bold text-white truncate">{p.user.name}</span>
                      {moderatorIdsSet.has(p.user.id) && <ModBadge size="xs" />}
                    </div>
                    <span className="text-[10px] text-purple-200/70 capitalize shrink-0">{p.role}</span>
                  </button>
                ))}
            </div>
          )}

          {/* Lightweight Glass Emoji Picker Popover */}
          {isEmojiOpen && (
            <div
              data-testid="party-emoji-popover"
              className="absolute bottom-full left-0 right-0 mb-2 p-2.5 rounded-2xl bg-[#180B30]/95 backdrop-blur-xl border border-purple-300/25 shadow-2xl grid grid-cols-8 gap-1 z-30"
            >
              {QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => setChatInput((prev) => `${prev}${emoji}`.slice(0, 300))}
                  className="h-9 rounded-xl hover:bg-white/10 active:scale-90 flex items-center justify-center text-lg transition-transform"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={handleSendChat} className="flex items-center gap-1.5">
            {/* 1-Tap Local Mic Button for Seated Speakers (Host / VIP / Guest) */}
            {isLocalSpeaker && (
              <button
                type="button"
                onClick={() => void handleToggleMic()}
                data-testid="party-mic-toggle-btn"
                aria-label={audioSnap.isMicMuted ? 'Unmute microphone' : 'Mute microphone'}
                className={`min-h-[44px] min-w-[44px] rounded-full backdrop-blur-md border flex items-center justify-center shrink-0 transition-all active:scale-95 ${
                  isLocalHostMuted
                    ? 'bg-rose-500/25 border-rose-400/50 text-rose-200'
                    : audioSnap.isMicMuted
                    ? 'bg-white/[0.08] border-purple-300/20 text-white/75'
                    : 'bg-emerald-500/25 border-emerald-400/55 text-emerald-200 shadow-[0_0_12px_rgba(52,211,153,0.28)]'
                }`}
              >
                {audioSnap.isMicMuted || isLocalHostMuted ? (
                  <MicOff className="w-4 h-4" />
                ) : (
                  <Mic className="w-4 h-4" />
                )}
              </button>
            )}

            {/* Unified Comment Box: Input + @Tag + Emoji + Attached Send Arrow ➤ */}
            <div
              data-testid="party-comment-box"
              className="flex-1 min-w-0 flex items-center rounded-full bg-white/[0.08] backdrop-blur-md border border-purple-300/25 focus-within:border-purple-300/60 transition-colors pl-3.5 pr-1 py-1 gap-0.5"
            >
              <input
                ref={chatInputRef}
                type="text"
                maxLength={300}
                value={chatInput}
                onChange={(e) => handleChatInputChange(e.target.value)}
                onFocus={() => setIsEmojiOpen(false)}
                placeholder={
                  editingMessage
                    ? 'Edit your comment...'
                    : replyTarget
                    ? `Reply to ${replyTarget.userName}...`
                    : 'Say something... (type @ to tag)'
                }
                data-testid="party-chat-input"
                className="flex-1 min-w-0 h-9 bg-transparent pr-1 text-xs sm:text-sm text-white placeholder:text-purple-200/55 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  setIsEmojiOpen(false);
                  setIsMentionPickerOpen((v) => !v);
                  setMentionQuery('');
                }}
                data-testid="party-mention-btn"
                aria-label="Mention user"
                title="Mention someone (@)"
                className={`min-h-[36px] min-w-[30px] flex items-center justify-center rounded-full transition-colors shrink-0 ${
                  isMentionPickerOpen ? 'text-cyan-300' : 'text-purple-200/80 hover:text-white'
                }`}
              >
                <AtSign className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsMentionPickerOpen(false);
                  setIsEmojiOpen((v) => !v);
                }}
                data-testid="party-emoji-btn"
                aria-label="Emoji picker"
                className={`min-h-[36px] min-w-[32px] flex items-center justify-center rounded-full transition-colors shrink-0 ${
                  isEmojiOpen ? 'text-amber-300' : 'text-purple-200/80 hover:text-white'
                }`}
              >
                <Smile className="w-4 h-4" />
              </button>
              <button
                type="submit"
                disabled={!chatInput.trim()}
                data-testid="party-chat-send-btn"
                aria-label={editingMessage ? 'Save Edit' : 'Send Comment'}
                title={editingMessage ? 'Save Edit' : 'Send Comment'}
                className={`min-h-[36px] min-w-[36px] rounded-full hover:brightness-110 disabled:opacity-35 text-white flex items-center justify-center shrink-0 transition-all active:scale-95 ${
                  editingMessage
                    ? 'bg-gradient-to-br from-amber-500 to-orange-600'
                    : 'bg-gradient-to-br from-[#3B82F6] to-[#8B20FF]'
                }`}
              >
                {editingMessage ? <Check className="w-3.5 h-3.5" /> : <Send className="w-3.5 h-3.5" />}
              </button>
            </div>

            {/* Gift Box Button (Separate from Comment Box) */}
            <button
              type="button"
              onClick={() => {
                setGiftTargetUser(room.host);
                setIsGiftShopOpen(true);
              }}
              data-testid="party-gift-btn"
              aria-label="Send Gift"
              title="Send Gift"
              className="min-h-[44px] min-w-[44px] rounded-full bg-gradient-to-br from-[#F59E0B] via-[#EC4899] to-[#9333EA] hover:brightness-110 active:scale-95 text-white flex items-center justify-center shadow-lg shadow-pink-600/30 shrink-0 transition-all"
            >
              <Gift className="w-4 h-4" />
            </button>

            {/* Private Inbox Button (Direct Messages — Never Posted to Room Chat) */}
            <button
              type="button"
              onClick={() => openInboxForUser(null)}
              data-testid="party-inbox-btn"
              aria-label="Private Inbox"
              title="Private Inbox"
              className="relative min-h-[44px] min-w-[44px] rounded-full bg-white/[0.10] hover:bg-white/[0.18] active:scale-95 border border-purple-300/25 text-purple-100 flex items-center justify-center shrink-0 transition-all"
            >
              <Mail className="w-4 h-4" />
              {totalInboxUnread > 0 && (
                <span
                  data-testid="party-inbox-unread-badge"
                  className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FA26A0] text-[9px] font-black text-white flex items-center justify-center shadow tabular-nums"
                >
                  {totalInboxUnread > 99 ? '99+' : totalInboxUnread}
                </span>
              )}
            </button>
          </form>
        </footer>
      </main>

      {/* ===================================================================== */}
      {/* HOST CONTROLS → MANAGE DRAWER (Seat Layout 4/8/12/16, Seats, VIP...)  */}
      {/* ===================================================================== */}
      {isManageOpen && canManage && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center"
          onClick={() => {
            setIsManageOpen(false);
            setMovingUserId(null);
          }}
        >
          <div
            data-testid="party-manage-drawer"
            className="w-full max-w-lg max-h-[84dvh] bg-[#160A2D]/95 backdrop-blur-xl border-t sm:border border-purple-300/25 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Grab Handle + Header */}
            <div className="pt-2.5 pb-1 flex justify-center sm:hidden">
              <div className="w-10 h-1 rounded-full bg-purple-200/25" />
            </div>
            <div className="px-4 py-3 border-b border-purple-300/15 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-extrabold text-white">Room Management</h2>
                <p className="text-[11px] text-purple-200/70">
                  Host + VIP + {guestSeatCount} Guest Seats ({occupiedGuests.length} seated)
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsManageOpen(false);
                  setMovingUserId(null);
                }}
                className="min-h-[40px] min-w-[40px] rounded-xl bg-white/[0.08] flex items-center justify-center text-white/80 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Management Tabs */}
            <div className="px-3 pt-2.5 pb-2 border-b border-purple-300/15 flex items-center gap-1.5 overflow-x-auto">
              {(
                [
                  { id: 'layout', label: 'Seat Layout' },
                  { id: 'themes', label: 'Themes' },
                  { id: 'seats', label: `Seats (${occupiedGuests.length}/${guestSeatCount})` },
                  { id: 'vip', label: 'VIP' },
                  { id: 'moderation', label: `Moderation (${roomModerators.length}/${MAX_HOST_MODERATORS})` },
                  { id: 'permissions', label: 'Permissions' },
                ] as Array<{ id: ManageTab; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`manage-tab-${tab.id}`}
                  onClick={() => {
                    setManageTab(tab.id);
                    setMovingUserId(null);
                  }}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                    manageTab === tab.id
                      ? 'bg-[#8B20FF] text-white shadow'
                      : 'bg-white/[0.06] text-purple-200/80 hover:bg-white/[0.11]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* TAB: ROOM THEMES & CUSTOM BACKGROUND */}
              {manageTab === 'themes' && (
                <PartyThemePicker
                  selectedThemeId={room.themeId || DEFAULT_PARTY_THEME_ID}
                  customBackgroundImage={room.customBackgroundImage || ''}
                  busy={themeBusy}
                  onSelectTheme={handleUpdateRoomTheme}
                />
              )}

              {/* TAB 1: SEAT LAYOUT (4 / 8 / 12 / 16 GUEST SEATS; 12 @ LV.10, 16 @ LV.15) */}
              {manageTab === 'layout' && (
                <div className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-bold text-white">Guest Seat Layout</h3>
                      <span className="px-2 py-0.5 rounded-full bg-purple-500/25 border border-purple-300/30 text-[10px] font-extrabold text-purple-100 tabular-nums">
                        Host LV.{hostLevel}
                      </span>
                    </div>
                    <p className="text-[11px] text-purple-200/70 mt-0.5">
                      Host and VIP stay fixed at top. 12 Seats auto-unlocks at <span className="text-amber-300 font-bold">LV.10</span> and 16 Seats at <span className="text-amber-300 font-bold">LV.15</span>.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    {SELECTABLE_PARTY_SEAT_COUNTS.map((count) => {
                      const active = guestSeatCount === count;
                      const requiredLevel = getRequiredLevelForGuestSeats(count);
                      const unlocked = isGuestSeatLayoutUnlocked(count, hostLevel, isAdmin);
                      const wouldConflict = unlocked && occupiedGuests.length > count;
                      return (
                        <button
                          key={count}
                          type="button"
                          disabled={layoutBusy}
                          data-testid={`manage-layout-${count}`}
                          onClick={() => void handleChangeSeatLayout(count)}
                          className={`relative min-h-[72px] p-3 rounded-2xl border text-left transition-all active:scale-[0.98] ${
                            !unlocked
                              ? 'bg-white/[0.03] border-white/10 text-white/50'
                              : active
                              ? 'bg-[#8B20FF]/35 border-[#C084FC] text-white shadow-[0_0_16px_rgba(192,132,252,0.28)]'
                              : wouldConflict
                              ? 'bg-amber-500/10 border-amber-400/35 text-amber-100 hover:bg-amber-500/15'
                              : 'bg-white/[0.06] border-purple-300/20 text-white/90 hover:bg-white/[0.11]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-sm font-black tabular-nums">{count} Seats</span>
                            {!unlocked ? (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/45 text-[9px] font-black text-amber-200">
                                <Lock className="w-2.5 h-2.5" />
                                LV.{requiredLevel}
                              </span>
                            ) : active ? (
                              <Check className="w-4 h-4 text-emerald-300" />
                            ) : requiredLevel > 0 ? (
                              <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-[9px] font-bold text-emerald-200">
                                Unlocked
                              </span>
                            ) : null}
                          </div>
                          <p className="text-[10px] text-purple-200/75 mt-1">
                            {!unlocked
                              ? `Auto-unlocks at Level ${requiredLevel}`
                              : `${count / 4} ${count === 4 ? 'row' : 'rows'} × 4 columns${
                                  wouldConflict ? ` · ${occupiedGuests.length - count} over capacity` : ''
                                }`}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {/* Seat Emblem Style Switcher: Classic Stars OR Animated Tilted Mic (Square / Circle) */}
                  <div className="pt-3 border-t border-white/10 space-y-2.5">
                    <div>
                      <p className="text-xs font-extrabold text-white">Seat Icon Design</p>
                      <p className="text-[11px] text-purple-200/70 mt-0.5">
                        Switch live between classic glowing Stars and Animated Tilted Mic seats for everyone in the room.
                      </p>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'star', label: 'Stars', sub: 'Classic' },
                          { id: 'mic_square', label: 'Tilted Mic', sub: 'Square' },
                          { id: 'mic_round', label: 'Tilted Mic', sub: 'Circle' },
                        ] as const
                      ).map((opt) => {
                        const selected = activeSeatDesign === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={themeBusy}
                            data-testid={`manage-seat-design-${opt.id}`}
                            onClick={() => void handleUpdateSeatDesign(opt.id)}
                            className={`flex flex-col items-center gap-1.5 p-2.5 rounded-2xl border transition-all active:scale-[0.97] disabled:opacity-50 ${
                              selected
                                ? 'bg-[#8B20FF]/35 border-[#C084FC] text-white shadow-[0_0_14px_rgba(192,132,252,0.3)]'
                                : 'bg-white/[0.05] border-purple-300/20 text-white/85 hover:bg-white/[0.1]'
                            }`}
                          >
                            {opt.id === 'star' ? (
                              <StarSeatEmblem idKey="preview-star" sizeClass="w-11 h-11">
                                <Plus className="w-3.5 h-3.5 text-amber-200" />
                              </StarSeatEmblem>
                            ) : (
                              <AnimatedMicSeatEmblem
                                idKey={`preview-${opt.id}`}
                                shape={opt.id === 'mic_square' ? 'square' : 'round'}
                                sizeClass="w-11 h-11"
                              />
                            )}
                            <div className="text-center leading-tight">
                              <p className="text-[11px] font-black">{opt.label}</p>
                              <p className="text-[9px] text-purple-200/75">{opt.sub}</p>
                            </div>
                            {selected && (
                              <span className="inline-flex items-center gap-0.5 text-[9px] font-black text-emerald-300">
                                <Check className="w-3 h-3" /> Active
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Conflict Resolution Workflow (NEVER auto-removes guests!) */}
                  {layoutConflict && (
                    <div
                      data-testid="seat-layout-conflict-panel"
                      className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-400/45 space-y-3"
                    >
                      <div className="flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-amber-100">
                            {layoutConflict.excessCount > 0
                              ? `Resolve ${layoutConflict.excessCount} extra seated guest${layoutConflict.excessCount === 1 ? '' : 's'} first`
                              : `Ready to apply ${layoutConflict.targetCapacity} Guest Seats!`}
                          </p>
                          <p className="text-[11px] text-amber-100/80 mt-0.5">
                            {layoutConflict.excessCount > 0
                              ? `Guests are never removed automatically. Move a guest to VIP or remove ${layoutConflict.excessCount} guest${layoutConflict.excessCount === 1 ? '' : 's'} before switching to ${layoutConflict.targetCapacity} seats.`
                              : `All currently seated guests now fit in ${layoutConflict.targetCapacity} guest seats.`}
                          </p>
                        </div>
                      </div>

                      {layoutConflict.excessCount > 0 && (
                        <div className="space-y-1.5 max-h-48 overflow-y-auto">
                          {layoutConflict.occupiedGuests.map((entry) => (
                            <div
                              key={entry.user.id}
                              className="flex items-center justify-between gap-2 p-2 rounded-xl bg-black/25 border border-white/10"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-[10px] font-bold text-purple-200/75 w-7 shrink-0">
                                  #{entry.seatNumber}
                                </span>
                                <span className="text-xs font-semibold text-white truncate">
                                  {entry.user.name}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {!vipUser && (
                                  <button
                                    type="button"
                                    onClick={() => void handleAssignVip(entry.user.id)}
                                    className="px-2 py-1 rounded-lg bg-amber-400/20 hover:bg-amber-400/35 text-[10px] font-bold text-amber-200"
                                  >
                                    Move to VIP
                                  </button>
                                )}
                                <button
                                  type="button"
                                  data-testid={`conflict-remove-${entry.user.id}`}
                                  onClick={() => void handleHostRemoveSpeaker(entry.user.id)}
                                  className="px-2 py-1 rounded-lg bg-rose-500/25 hover:bg-rose-500/40 text-[10px] font-bold text-rose-100"
                                >
                                  Remove
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setLayoutConflict(null)}
                          className="flex-1 h-9 rounded-xl bg-white/10 text-xs font-semibold text-white/80"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={layoutConflict.excessCount > 0 || layoutBusy}
                          data-testid="conflict-apply-layout-btn"
                          onClick={() => void handleChangeSeatLayout(layoutConflict.targetCapacity)}
                          className="flex-1 h-9 rounded-xl bg-gradient-to-r from-[#8B20FF] to-[#FA26A0] disabled:opacity-40 text-xs font-bold text-white"
                        >
                          Apply {layoutConflict.targetCapacity} Seats
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: GUEST SEATS (Move, Mute, Lock, Remove) */}
              {manageTab === 'seats' && (
                <div className="space-y-2">
                  {guestSeats.map((occ, idx) => {
                    const locked = lockedSeatsSet.has(idx);
                    const isMovingThis = Boolean(occ && movingUserId === occ.id);
                    const muted = occ ? isUserMuted(occ.id) : false;

                    return (
                      <div
                        key={`manage-seat-${idx}`}
                        className="p-2.5 rounded-2xl bg-white/[0.05] border border-purple-300/15 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-7 h-7 rounded-xl bg-purple-500/20 border border-purple-300/25 text-[11px] font-black text-purple-100 flex items-center justify-center shrink-0 tabular-nums">
                              {idx + 1}
                            </span>
                            {occ ? (
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-white truncate">{occ.name}</p>
                                <p className="text-[10px] text-purple-200/65">
                                  {muted ? 'Muted' : 'Speaking enabled'}
                                </p>
                              </div>
                            ) : (
                              <p className="text-xs font-semibold text-purple-200/60">
                                {locked ? 'Locked Seat' : 'Open Seat'}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {occ ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void handleHostMuteSpeaker(occ.id, !muted)}
                                  className="px-2.5 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-[11px] font-bold text-white"
                                >
                                  {muted ? 'Unmute' : 'Mute'}
                                </button>
                                <button
                                  type="button"
                                  data-testid={`manage-move-btn-${occ.id}`}
                                  onClick={() => setMovingUserId(isMovingThis ? null : occ.id)}
                                  className="px-2.5 py-1.5 rounded-xl bg-purple-500/25 hover:bg-purple-500/40 text-[11px] font-bold text-purple-100"
                                >
                                  Move
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleHostRemoveSpeaker(occ.id)}
                                  className="px-2.5 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 text-[11px] font-bold text-rose-200"
                                >
                                  Remove
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleHostToggleLockSeat(idx, !locked)}
                                className="px-3 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-[11px] font-bold text-white flex items-center gap-1"
                              >
                                {locked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                                <span>{locked ? 'Unlock' : 'Lock'}</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Inline Vacant Seat Picker when Moving a Guest */}
                        {isMovingThis && occ && (
                          <div className="pt-2 border-t border-white/10 space-y-1.5">
                            <p className="text-[10px] font-semibold text-purple-200/80">
                              Select open seat for {occ.name}:
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {guestSeats.map((slot, targetIdx) => {
                                if (slot || lockedSeatsSet.has(targetIdx)) return null;
                                return (
                                  <button
                                    key={`move-target-${targetIdx}`}
                                    type="button"
                                    data-testid={`move-to-seat-${targetIdx}`}
                                    onClick={() => void handleMoveGuest(occ.id, targetIdx)}
                                    className="px-2.5 py-1 rounded-lg bg-[#8B20FF]/40 hover:bg-[#8B20FF]/65 border border-purple-300/35 text-[11px] font-bold text-white tabular-nums"
                                  >
                                    Seat #{targetIdx + 1}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* TAB 3: VIP ASSIGNMENT */}
              {manageTab === 'vip' && (
                <div className="space-y-3">
                  <div className="p-3 rounded-2xl bg-amber-400/10 border border-amber-300/30 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-200">
                        Current VIP Seat
                      </p>
                      <p className="text-sm font-bold text-white truncate mt-0.5">
                        {vipUser ? vipUser.name : 'Vacant'}
                      </p>
                    </div>
                    {vipUser && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleHostMuteSpeaker(vipUser.id, !vipMuted)}
                          className="px-2.5 py-1.5 rounded-xl bg-white/10 text-[11px] font-bold text-white"
                        >
                          {vipMuted ? 'Unmute' : 'Mute'}
                        </button>
                        <button
                          type="button"
                          data-testid="manage-clear-vip-btn"
                          onClick={() => void handleAssignVip(null)}
                          className="px-2.5 py-1.5 rounded-xl bg-rose-500/25 text-[11px] font-bold text-rose-100"
                        >
                          Clear VIP
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-purple-200/70">
                      Assign Participant as VIP
                    </h4>
                    {participants.filter((p) => p.user.id !== room.host.id).length === 0 ? (
                      <p className="text-xs text-purple-200/60 py-4 text-center">
                        No other participants in the room yet.
                      </p>
                    ) : (
                      participants
                        .filter((p) => p.user.id !== room.host.id)
                        .map((p) => {
                          const isCurrentVip = vipUser?.id === p.user.id;
                          return (
                            <div
                              key={p.user.id}
                              className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-white/[0.05] border border-purple-300/15"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-8 h-8 rounded-full bg-purple-600/40 overflow-hidden flex items-center justify-center text-xs font-bold shrink-0">
                                  {p.user.avatar ? (
                                    <img src={p.user.avatar} alt={p.user.name} className="w-full h-full object-cover" />
                                  ) : (
                                    getInitial(p.user.name)
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-white truncate">{p.user.name}</p>
                                  <p className="text-[10px] text-purple-200/65 capitalize">
                                    {p.role === 'guest' && p.seatIndex !== null
                                      ? `Guest Seat #${p.seatIndex + 1}`
                                      : p.role}
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={isCurrentVip}
                                data-testid={`assign-vip-${p.user.id}`}
                                onClick={() => void handleAssignVip(p.user.id)}
                                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold shrink-0 ${
                                  isCurrentVip
                                    ? 'bg-amber-400/25 text-amber-200'
                                    : 'bg-[#8B20FF] hover:bg-[#9D40FF] text-white'
                                }`}
                              >
                                {isCurrentVip ? 'Active VIP' : 'Set VIP'}
                              </button>
                            </div>
                          );
                        })
                    )}
                  </div>
                </div>
              )}


              {/* TAB 5: MODERATION (Permanent Moderators max 10, Active Kicks, Clear Chat) */}
              {manageTab === 'moderation' && (
                <div className="space-y-4">
                  {/* Quick Chat Cleanup */}
                  <div className="p-3 rounded-2xl bg-white/[0.05] border border-purple-300/20 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-white">Room Comment History</p>
                      <p className="text-[10.5px] text-purple-200/70">
                        Clear all messages in this room for every participant
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleClearChatHistory()}
                      className="px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/35 text-[11px] font-bold text-rose-200 shrink-0 flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      Clear Chat
                    </button>
                  </div>

                  {/* Permanent Moderators (Max 10) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-[11px] font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Permanent Moderators ({roomModerators.length}/{MAX_HOST_MODERATORS})
                      </h4>
                    </div>
                    {roomModerators.length === 0 ? (
                      <p className="text-xs text-purple-200/65 py-2">
                        No permanent moderators assigned yet. {isHost ? 'Appoint up to 10 trusted users below or in Settings → Moderation.' : ''}
                      </p>
                    ) : (
                      roomModerators.map((mod) => (
                        <div
                          key={mod.moderatorUserId}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-cyan-500/10 border border-cyan-400/25"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <img
                              src={
                                mod.moderatorAvatar ||
                                `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(mod.moderatorName)}`
                              }
                              alt={mod.moderatorName}
                              className="w-8 h-8 rounded-full object-cover border border-cyan-300/60 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-white truncate">{mod.moderatorName}</span>
                                <ModBadge size="xs" />
                              </div>
                              <p className="text-[10px] text-cyan-200/75">Permanent across all your rooms</p>
                            </div>
                          </div>
                          {isHost && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleToggleModerator({
                                  id: mod.moderatorUserId,
                                  displayId: mod.moderatorDisplayId || '',
                                  name: mod.moderatorName,
                                  username: mod.moderatorUsername || '',
                                  avatar: mod.moderatorAvatar || '',
                                  bio: '',
                                  level: 1,
                                  vipLevel: 0,
                                  isVIP: false,
                                  fansCount: '0',
                                  followingCount: 0,
                                  likesCount: '0',
                                  coins: 0,
                                  diamonds: 0,
                                  country: 'Global',
                                })
                              }
                              className="px-2.5 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 text-[11px] font-bold text-rose-200 shrink-0"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      ))
                    )}

                    {/* Host quick-assign from online participants */}
                    {isHost && roomModerators.length < MAX_HOST_MODERATORS && (
                      <div className="pt-1 space-y-1.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-purple-200/65">
                          Appoint from Room Participants
                        </p>
                        {participants
                          .filter((p) => p.user.id !== room.host.id && !moderatorIdsSet.has(p.user.id))
                          .map((p) => (
                            <div
                              key={p.user.id}
                              className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white/[0.04] border border-white/10"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <img
                                  src={
                                    p.user.avatar ||
                                    `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(p.user.name)}`
                                  }
                                  alt={p.user.name}
                                  className="w-7 h-7 rounded-full object-cover shrink-0"
                                />
                                <span className="text-xs font-bold text-white truncate">{p.user.name}</span>
                              </div>
                              <button
                                type="button"
                                data-testid={`manage-make-mod-${p.user.id}`}
                                onClick={() => void handleToggleModerator(p.user)}
                                className="px-2.5 py-1 rounded-lg bg-cyan-500/25 hover:bg-cyan-500/40 border border-cyan-400/40 text-[10px] font-bold text-cyan-100 shrink-0"
                              >
                                + Make Mod
                              </button>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>

                  {/* Active Kicks */}
                  <div className="space-y-2">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
                      <Ban className="w-3.5 h-3.5" />
                      Active Kicked Users ({(room.activeKicks || []).length})
                    </h4>
                    {(room.activeKicks || []).length === 0 ? (
                      <p className="text-xs text-purple-200/60 py-1">No users are currently kicked.</p>
                    ) : (
                      (room.activeKicks || []).map((k) => (
                        <div
                          key={k.id}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-rose-500/10 border border-rose-400/25"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-white truncate">{k.targetUserName}</p>
                            <p className="text-[10px] text-rose-200/80">
                              {formatKickDurationLabel(k.durationType)} · {formatRemainingKickTime(k)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleUnkickUser(k.targetUserId, k.targetUserName)}
                            className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-bold text-white shrink-0"
                          >
                            Unkick
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* TAB 6: PERMISSIONS */}
              {manageTab === 'permissions' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/[0.06] border border-purple-300/20">
                    <div>
                      <p className="text-xs font-bold text-white">Open Guest Seating</p>
                      <p className="text-[11px] text-purple-200/70">
                        Listeners can tap any open + seat to speak immediately
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleToggleAllowJoin(!(room.allowJoin !== false))}
                      className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
                        room.allowJoin !== false ? 'bg-emerald-500' : 'bg-white/20'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white transition-transform ${
                          room.allowJoin !== false ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/[0.06] border border-purple-300/20">
                    <div>
                      <p className="text-xs font-bold text-white">Lock All New Seating</p>
                      <p className="text-[11px] text-purple-200/70">
                        Prevent new guests from taking seats without an invite
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleToggleRoomLock(!room.isLocked)}
                      className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
                        room.isLocked ? 'bg-rose-500' : 'bg-white/20'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white transition-transform ${
                          room.isLocked ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* UNIFIED INVITATIONS & SEAT REQUESTS DRAWER (Host/Mod & Audience)      */}
      {/* ===================================================================== */}
      {isInviteOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center"
          onClick={() => {
            setIsInviteOpen(false);
            setInviteSeatIndex(null);
          }}
        >
          <div
            data-testid="party-unified-invite-drawer"
            className="w-full max-w-md max-h-[80dvh] bg-[#160A2D]/95 backdrop-blur-xl border-t sm:border border-purple-300/25 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-4 py-3 border-b border-purple-300/15 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-white truncate">
                  {canManage ? 'Seat Requests & Invitations' : 'Seat Invitations & Requests'}
                </h3>
                <p className="text-[11px] text-purple-200/70 truncate">
                  {canManage
                    ? `${pendingRequestsCount} incoming request${pendingRequestsCount === 1 ? '' : 's'} · ${activeOutgoingInvites.length} pending invite${activeOutgoingInvites.length === 1 ? '' : 's'}`
                    : activeIncomingInvite
                    ? `You have an invitation for Seat #${activeIncomingInvite.seatIndex + 1}`
                    : hasPendingSeatRequest
                    ? 'Waiting for Host approval'
                    : 'Tap any open seat to request joining stage'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsInviteOpen(false);
                  setInviteSeatIndex(null);
                }}
                className="min-h-[38px] min-w-[38px] rounded-xl bg-white/[0.08] hover:bg-white/[0.15] flex items-center justify-center shrink-0"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {canManage ? (
              <>
                {/* Host / Moderator Tab Bar */}
                <div className="px-3 pt-2.5 pb-2 border-b border-purple-300/15 grid grid-cols-3 gap-1.5">
                  {(
                    [
                      {
                        id: 'requests' as InviteDrawerTab,
                        label: 'Requests',
                        count: pendingRequestsCount,
                      },
                      {
                        id: 'outgoing' as InviteDrawerTab,
                        label: 'Outgoing',
                        count: activeOutgoingInvites.length,
                      },
                      {
                        id: 'audience' as InviteDrawerTab,
                        label: 'Invite',
                        count: listenersList.length,
                      },
                    ]
                  ).map((tab) => {
                    const active = inviteTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        data-testid={`invite-drawer-tab-${tab.id}`}
                        onClick={() => setInviteTab(tab.id)}
                        className={`min-h-[36px] px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                          active
                            ? 'bg-gradient-to-r from-[#8B20FF] to-[#FA26A0] text-white shadow'
                            : 'bg-white/[0.06] text-purple-200/80 hover:bg-white/[0.12]'
                        }`}
                      >
                        <span>{tab.label}</span>
                        {tab.count > 0 && (
                          <span
                            className={`px-1.5 py-[1px] rounded-full text-[10px] font-black tabular-nums ${
                              active ? 'bg-white/25 text-white' : 'bg-white/10 text-purple-100'
                            }`}
                          >
                            {tab.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Host / Moderator Tab Body */}
                <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
                  {/* 1. INCOMING SEAT REQUESTS */}
                  {inviteTab === 'requests' && (
                    <div className="space-y-3">
                      <div className="space-y-2">
                        <p className="text-[10.5px] font-bold uppercase tracking-wider text-purple-200/75">
                          Pending Incoming Requests ({pendingRequestsCount})
                        </p>
                        {(room.seatRequests || []).length === 0 ? (
                          <p className="text-xs text-purple-200/60 text-center py-5 rounded-2xl bg-white/[0.03] border border-white/10">
                            No pending seat requests right now.
                          </p>
                        ) : (
                          (room.seatRequests || []).map((req) => (
                            <div
                              key={req.id}
                              data-testid={`incoming-request-row-${req.user.id}`}
                              className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-white/[0.07] border border-fuchsia-300/25"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-10 h-10 rounded-full bg-purple-600/40 overflow-hidden flex items-center justify-center text-xs font-bold shrink-0 ring-2 ring-fuchsia-400/50">
                                  {req.user.avatar ? (
                                    <img
                                      src={req.user.avatar}
                                      alt={req.user.name}
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    getInitial(req.user.name)
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <p className="text-xs font-bold text-white truncate">
                                      {req.user.name}
                                    </p>
                                    <span className="text-[10px] font-bold text-amber-300 shrink-0 tabular-nums">
                                      LV.{typeof req.user.level === 'number' ? req.user.level : 1}
                                    </span>
                                  </div>
                                  <p className="text-[10.5px] text-purple-200/75 truncate">
                                    {req.seatIndex >= 0
                                      ? `Requested Seat #${req.seatIndex + 1}`
                                      : 'Requested any open seat'}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  data-testid={`reject-request-${req.user.id}`}
                                  onClick={() => void handleRespondRequest(req.user.id, false)}
                                  className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-bold text-white/85"
                                >
                                  Reject
                                </button>
                                <button
                                  type="button"
                                  data-testid={`accept-request-${req.user.id}`}
                                  onClick={() => void handleRespondRequest(req.user.id, true)}
                                  className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold"
                                >
                                  Accept
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>

                      {/* Recent Resolved Requests */}
                      {(room.seatRequestHistory || []).length > 0 && (
                        <div className="space-y-1.5 pt-2 border-t border-white/10">
                          <p className="text-[10.5px] font-bold uppercase tracking-wider text-purple-200/65">
                            Recent Request Activity
                          </p>
                          {(room.seatRequestHistory || []).slice(0, 8).map((entry) => {
                            const status = entry.status || 'rejected';
                            const badgeClass =
                              status === 'accepted'
                                ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35'
                                : status === 'cancelled'
                                ? 'bg-slate-500/25 text-slate-200 border-slate-400/30'
                                : 'bg-rose-500/20 text-rose-200 border-rose-400/35';
                            return (
                              <div
                                key={`${entry.id}_${entry.resolvedAt || entry.requestedAt}`}
                                className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] border border-white/10"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <div className="w-7 h-7 rounded-full bg-purple-600/30 overflow-hidden flex items-center justify-center text-[10px] font-bold shrink-0">
                                    {entry.user.avatar ? (
                                      <img
                                        src={entry.user.avatar}
                                        alt={entry.user.name}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      getInitial(entry.user.name)
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-[11px] font-bold text-white truncate">
                                      {entry.user.name}
                                    </p>
                                    <p className="text-[10px] text-purple-200/65 truncate">
                                      {status === 'accepted' && typeof entry.assignedSeatIndex === 'number'
                                        ? `Seated at Seat #${entry.assignedSeatIndex + 1}`
                                        : entry.seatIndex >= 0
                                        ? `Seat #${entry.seatIndex + 1}`
                                        : 'Open seat'}
                                    </p>
                                  </div>
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded-full border text-[9.5px] font-extrabold uppercase tracking-wide shrink-0 ${badgeClass}`}
                                >
                                  {status}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* 2. OUTGOING INVITATIONS */}
                  {inviteTab === 'outgoing' && (
                    <div className="space-y-3">
                      <div className="space-y-2">
                        <p className="text-[10.5px] font-bold uppercase tracking-wider text-purple-200/75">
                          Pending Outgoing Invitations ({activeOutgoingInvites.length})
                        </p>
                        {activeOutgoingInvites.length === 0 ? (
                          <p className="text-xs text-purple-200/60 text-center py-5 rounded-2xl bg-white/[0.03] border border-white/10">
                            No pending invitations sent. Switch to Invite to invite audience members.
                          </p>
                        ) : (
                          activeOutgoingInvites.map((inv) => {
                            const secsLeft = Math.max(
                              0,
                              Math.ceil((inv.expiresAt - inviteClockNow) / 1000)
                            );
                            const matchedUser = participants.find(
                              (p) => p.user.id === inv.toUserId
                            )?.user;
                            const targetName = inv.toUserName || matchedUser?.name || 'Audience Member';
                            const targetAvatar = inv.toUserAvatar || matchedUser?.avatar || '';
                            return (
                              <div
                                key={`${inv.toUserId}_${inv.createdAt}`}
                                data-testid={`outgoing-invite-row-${inv.toUserId}`}
                                className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-white/[0.07] border border-purple-300/25"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-9 h-9 rounded-full bg-purple-600/40 overflow-hidden flex items-center justify-center text-xs font-bold shrink-0">
                                    {targetAvatar ? (
                                      <img
                                        src={targetAvatar}
                                        alt={targetName}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      getInitial(targetName)
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-white truncate">
                                      {targetName}
                                    </p>
                                    <p className="text-[10px] text-amber-200/90 flex items-center gap-1 tabular-nums">
                                      <Clock className="w-2.5 h-2.5 shrink-0" />
                                      <span>
                                        Seat #{inv.seatIndex + 1} · Pending ({secsLeft}s)
                                      </span>
                                    </p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  data-testid={`cancel-invite-${inv.toUserId}`}
                                  onClick={() => void handleCancelInvite(inv.toUserId)}
                                  className="px-2.5 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/35 text-[11px] font-bold text-rose-100 shrink-0"
                                >
                                  Cancel
                                </button>
                              </div>
                            );
                          })
                        )}
                      </div>

                      {/* Recent Outgoing Invite History */}
                      {(room.seatInviteHistory || []).length > 0 && (
                        <div className="space-y-1.5 pt-2 border-t border-white/10">
                          <p className="text-[10.5px] font-bold uppercase tracking-wider text-purple-200/65">
                            Recent Invitations
                          </p>
                          {(room.seatInviteHistory || []).slice(0, 8).map((entry) => {
                            const status = entry.status || 'expired';
                            const badgeClass =
                              status === 'accepted'
                                ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35'
                                : status === 'expired'
                                ? 'bg-amber-500/20 text-amber-200 border-amber-400/35'
                                : status === 'cancelled'
                                ? 'bg-slate-500/25 text-slate-200 border-slate-400/30'
                                : 'bg-rose-500/20 text-rose-200 border-rose-400/35';
                            const displayName = entry.toUserName || 'Audience Member';
                            return (
                              <div
                                key={`${entry.toUserId}_${entry.resolvedAt || entry.createdAt}`}
                                className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] border border-white/10"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <div className="w-7 h-7 rounded-full bg-purple-600/30 overflow-hidden flex items-center justify-center text-[10px] font-bold shrink-0">
                                    {entry.toUserAvatar ? (
                                      <img
                                        src={entry.toUserAvatar}
                                        alt={displayName}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      getInitial(displayName)
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-[11px] font-bold text-white truncate">
                                      {displayName}
                                    </p>
                                    <p className="text-[10px] text-purple-200/65">
                                      Seat #{(entry.assignedSeatIndex ?? entry.seatIndex) + 1}
                                    </p>
                                  </div>
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded-full border text-[9.5px] font-extrabold uppercase tracking-wide shrink-0 ${badgeClass}`}
                                >
                                  {status}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* 3. INVITE AUDIENCE MEMBERS */}
                  {inviteTab === 'audience' && (
                    <div className="space-y-2.5">
                      {typeof inviteSeatIndex === 'number' && (
                        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#8B20FF]/25 border border-purple-300/35 text-xs">
                          <span className="font-bold text-purple-100">
                            Inviting to Guest Seat #{inviteSeatIndex + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => setInviteSeatIndex(null)}
                            className="text-[11px] font-semibold text-purple-200 hover:text-white underline"
                          >
                            Any Seat
                          </button>
                        </div>
                      )}

                      {listenersList.length === 0 ? (
                        <p className="text-xs text-purple-200/65 text-center py-8">
                          All participants are already on stage or no audience members have joined yet.
                        </p>
                      ) : (
                        listenersList.map((p) => {
                          const existingInvite = activeOutgoingInvites.find(
                            (inv) => inv.toUserId === p.user.id
                          );
                          const existingRequest = (room.seatRequests || []).find(
                            (r) => r.user.id === p.user.id
                          );
                          return (
                            <div
                              key={p.user.id}
                              data-testid={`invite-audience-row-${p.user.id}`}
                              className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-white/[0.06] border border-purple-300/15"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-9 h-9 rounded-full bg-purple-600/40 overflow-hidden flex items-center justify-center text-xs font-bold shrink-0">
                                  {p.user.avatar ? (
                                    <img
                                      src={p.user.avatar}
                                      alt={p.user.name}
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    getInitial(p.user.name)
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <p className="text-xs font-bold text-white truncate">
                                      {p.user.name}
                                    </p>
                                    {moderatorIdsSet.has(p.user.id) && <ModBadge size="xs" />}
                                  </div>
                                  <p className="text-[10px] text-purple-200/70">
                                    LV.{typeof p.user.level === 'number' ? p.user.level : 1}
                                    {existingRequest
                                      ? ' · Requested Seat'
                                      : existingInvite
                                      ? ` · Invited (Seat #${existingInvite.seatIndex + 1})`
                                      : ' · Audience'}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {!vipUser && (
                                  <button
                                    type="button"
                                    onClick={() => void handleAssignVip(p.user.id)}
                                    className="px-2.5 py-1.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 text-amber-200 text-[11px] font-bold"
                                  >
                                    VIP
                                  </button>
                                )}
                                {existingRequest ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleRespondRequest(p.user.id, true)}
                                    className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold"
                                  >
                                    Approve
                                  </button>
                                ) : existingInvite ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleCancelInvite(p.user.id)}
                                    className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-purple-100 text-[11px] font-bold"
                                  >
                                    Invited · Cancel
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    data-testid={`send-invite-${p.user.id}`}
                                    onClick={() => void handleHostInvite(p.user.id)}
                                    className="px-3 py-1.5 rounded-xl bg-[#8B20FF] hover:bg-[#9D40FF] text-white text-[11px] font-bold"
                                  >
                                    {typeof inviteSeatIndex === 'number'
                                      ? `Seat #${inviteSeatIndex + 1}`
                                      : 'Invite'}
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              </>
            ) : (
              /* AUDIENCE VIEW: Incoming Host Invitations + My Seat Request + My Status History */
              <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
                {/* Incoming Host Invitations */}
                <div className="space-y-2">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-fuchsia-200/85">
                    Incoming Seat Invitations
                  </p>
                  {activeIncomingInvite ? (
                    <div
                      data-testid="audience-incoming-invite-card"
                      className="p-3 rounded-2xl bg-gradient-to-br from-purple-600/30 to-fuchsia-600/20 border border-fuchsia-300/45 space-y-2.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-10 h-10 rounded-full bg-purple-600/50 overflow-hidden flex items-center justify-center text-xs font-black shrink-0 ring-2 ring-amber-300/75">
                          {activeIncomingInvite.fromHost.avatar ? (
                            <img
                              src={activeIncomingInvite.fromHost.avatar}
                              alt={activeIncomingInvite.fromHost.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            getInitial(activeIncomingInvite.fromHost.name)
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-extrabold text-white truncate">
                            {activeIncomingInvite.fromHost.name} invited you to join stage
                          </p>
                          <p className="text-[11px] text-purple-100/85 flex items-center gap-1 tabular-nums">
                            <Clock className="w-3 h-3 text-amber-300 shrink-0" />
                            <span>
                              Guest Seat #{activeIncomingInvite.seatIndex + 1} ·{' '}
                              {Math.max(
                                0,
                                Math.ceil((activeIncomingInvite.expiresAt - inviteClockNow) / 1000)
                              )}
                              s remaining
                            </span>
                          </p>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          data-testid="drawer-decline-invite"
                          onClick={() => void handleRespondInvite(false)}
                          className="h-10 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          data-testid="drawer-accept-invite"
                          onClick={() => void handleRespondInvite(true)}
                          className="h-10 rounded-xl bg-gradient-to-r from-[#8B20FF] to-[#FA26A0] text-xs font-extrabold text-white shadow"
                        >
                          Accept &amp; Join
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-purple-200/60 text-center py-4 rounded-2xl bg-white/[0.03] border border-white/10">
                      No active invitations from the Host.
                    </p>
                  )}
                </div>

                {/* My Seat Request */}
                <div className="space-y-2">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-purple-200/75">
                    My Seat Request
                  </p>
                  {isLocalSpeaker ? (
                    <div className="p-3 rounded-2xl bg-emerald-500/15 border border-emerald-400/35 text-xs text-emerald-100 font-semibold">
                      You are currently seated on stage
                      {myGuestSeatIndex >= 0 ? ` (Guest Seat #${myGuestSeatIndex + 1})` : isLocalVip ? ' (VIP Seat)' : ''}.
                    </div>
                  ) : myPendingSeatRequest ? (
                    <div
                      data-testid="audience-pending-request-card"
                      className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-amber-500/15 border border-amber-300/40"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-amber-100">
                          {myPendingSeatRequest.seatIndex >= 0
                            ? `Pending request for Seat #${myPendingSeatRequest.seatIndex + 1}`
                            : 'Pending request for any open seat'}
                        </p>
                        <p className="text-[10.5px] text-amber-100/75">
                          Waiting for Host approval...
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleRequestSeat(undefined, true)}
                        className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold text-white shrink-0"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2">
                      <p className="text-xs text-purple-100/80">
                        Tap any open seat or request joining stage.
                      </p>
                      <button
                        type="button"
                        onClick={() => void handleRequestSeat(undefined, false)}
                        className="px-3 py-1.5 rounded-xl bg-[#8B20FF] hover:bg-[#9D40FF] text-xs font-bold text-white shrink-0"
                      >
                        Request Seat
                      </button>
                    </div>
                  )}
                </div>

                {/* User's Recent Invite / Request Status History */}
                {(() => {
                  const myHistory = [
                    ...(room.seatRequestHistory || [])
                      .filter((r) => r.user?.id === currentUser.id)
                      .map((r) => ({
                        id: `req_${r.id}_${r.resolvedAt || r.requestedAt}`,
                        label:
                          r.seatIndex >= 0
                            ? `Seat #${r.seatIndex + 1} request`
                            : 'Seat request',
                        status: r.status || 'rejected',
                        ts: r.resolvedAt || r.requestedAt,
                      })),
                    ...(room.seatInviteHistory || [])
                      .filter((i) => i.toUserId === currentUser.id)
                      .map((i) => ({
                        id: `inv_${i.toUserId}_${i.resolvedAt || i.createdAt}`,
                        label: `Host invite for Seat #${i.seatIndex + 1}`,
                        status: i.status || 'expired',
                        ts: i.resolvedAt || i.createdAt,
                      })),
                  ]
                    .sort((a, b) => b.ts - a.ts)
                    .slice(0, 8);

                  if (myHistory.length === 0) return null;
                  return (
                    <div className="space-y-1.5 pt-2 border-t border-white/10">
                      <p className="text-[10.5px] font-bold uppercase tracking-wider text-purple-200/65">
                        Recent Status
                      </p>
                      {myHistory.map((item) => {
                        const badgeClass =
                          item.status === 'accepted'
                            ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35'
                            : item.status === 'expired'
                            ? 'bg-amber-500/20 text-amber-200 border-amber-400/35'
                            : item.status === 'cancelled'
                            ? 'bg-slate-500/25 text-slate-200 border-slate-400/30'
                            : 'bg-rose-500/20 text-rose-200 border-rose-400/35';
                        return (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] border border-white/10"
                          >
                            <span className="text-[11px] font-semibold text-white/90 truncate">
                              {item.label}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full border text-[9.5px] font-extrabold uppercase tracking-wide shrink-0 ${badgeClass}`}
                            >
                              {item.status}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* ROOM SETTINGS DRAWER (Host / Admin Only)                              */}
      {/* ===================================================================== */}
      {isSettingsOpen && canManage && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center"
          onClick={() => setIsSettingsOpen(false)}
        >
          <form
            onSubmit={handleSaveSettings}
            className="w-full max-w-md bg-[#160A2D]/95 backdrop-blur-xl border-t sm:border border-purple-300/25 rounded-t-3xl sm:rounded-3xl p-4 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-white">Room Settings</h3>
              <button
                type="button"
                onClick={() => setIsSettingsOpen(false)}
                className="min-h-[38px] min-w-[38px] rounded-xl bg-white/[0.08] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-purple-200/75">Room Title</label>
              <input
                type="text"
                maxLength={70}
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-white/[0.07] border border-purple-300/20 text-sm text-white focus:outline-none focus:border-purple-400"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-purple-200/75">Announcement</label>
              <input
                type="text"
                maxLength={240}
                value={editAnnouncement}
                onChange={(e) => setEditAnnouncement(e.target.value)}
                placeholder="Welcome notice for participants..."
                className="w-full h-11 px-3.5 rounded-xl bg-white/[0.07] border border-purple-300/20 text-sm text-white focus:outline-none focus:border-purple-400"
              />
            </div>

            <div className="flex items-center justify-between p-3 rounded-2xl bg-white/[0.05] border border-purple-300/15">
              <div>
                <div className="text-xs font-bold text-white">Open Guest Seats</div>
                <div className="text-[11px] text-purple-200/65">Allow direct tap-to-join seating</div>
              </div>
              <button
                type="button"
                onClick={() => setEditAllowJoin((v) => !v)}
                className={`w-12 h-7 rounded-full p-1 transition-colors ${
                  editAllowJoin ? 'bg-emerald-500' : 'bg-white/20'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white transition-transform ${
                    editAllowJoin ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between p-3 rounded-2xl bg-white/[0.05] border border-purple-300/15">
              <div>
                <div className="text-xs font-bold text-white">Lock Room Seating</div>
                <div className="text-[11px] text-purple-200/65">Only invited users can join seats</div>
              </div>
              <button
                type="button"
                onClick={() => setEditIsLocked((v) => !v)}
                className={`w-12 h-7 rounded-full p-1 transition-colors ${
                  editIsLocked ? 'bg-rose-500' : 'bg-white/20'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white transition-transform ${
                    editIsLocked ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center gap-2 pt-1">
              {isHost && (
                <button
                  type="button"
                  onClick={() => void handleCleanExit(true)}
                  className="flex-1 h-11 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-rose-100 text-xs font-bold"
                >
                  End Room
                </button>
              )}
              <button
                type="submit"
                disabled={savingSettings}
                className="flex-1 h-11 rounded-xl bg-gradient-to-r from-[#8B20FF] to-[#FA26A0] text-white text-xs font-bold disabled:opacity-60"
              >
                {savingSettings ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SEAT / CARD ACTION SHEET                                              */}
      {/* ===================================================================== */}
      {selectedSeatModal && (() => {
        const isGuestSeat = selectedSeatModal.kind === 'guest';
        const seatIdx = isGuestSeat ? selectedSeatModal.index : -1;
        const targetUser =
          selectedSeatModal.kind === 'host'
            ? room.host
            : selectedSeatModal.kind === 'vip'
            ? vipUser
            : guestSeats[seatIdx] || null;
        const isLocked = isGuestSeat ? lockedSeatsSet.has(seatIdx) : false;
        const isSelf = Boolean(targetUser && targetUser.id === currentUser.id);
        const targetMuted = targetUser ? isUserMuted(targetUser.id) : false;

        return (
          <div
            className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center"
            onClick={() => setSelectedSeatModal(null)}
          >
            <div
              className="w-full max-w-sm bg-[#160A2D]/95 backdrop-blur-xl border-t sm:border border-purple-300/25 rounded-t-3xl sm:rounded-3xl p-4 space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  {targetUser && (
                    <div className="w-10 h-10 rounded-full overflow-hidden bg-gradient-to-br from-[#8B20FF] to-[#FA26A0] flex items-center justify-center text-xs font-black shrink-0 ring-2 ring-amber-300/70">
                      {targetUser.avatar ? (
                        <img
                          src={targetUser.avatar}
                          alt={targetUser.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        getInitial(targetUser.name)
                      )}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className="text-sm font-extrabold text-white truncate">
                        {targetUser
                          ? targetUser.name
                          : isGuestSeat
                          ? `Guest Seat #${seatIdx + 1}`
                          : 'VIP Seat'}
                      </h3>
                      {targetUser && (
                        <StaffRoleTag
                          userId={targetUser.id}
                          badge={targetUser.publicStaffBadge}
                          size="xs"
                        />
                      )}
                    </div>
                    {targetUser && (
                      <p className="text-[11px] text-purple-200/80 flex items-center gap-1.5 tabular-nums">
                        <span>
                          {selectedSeatModal.kind === 'host'
                            ? 'HOST'
                            : selectedSeatModal.kind === 'vip'
                            ? 'VIP'
                            : `Seat #${seatIdx + 1}`}
                        </span>
                        <span>·</span>
                        <span>LV.{typeof targetUser.level === 'number' ? targetUser.level : 0}</span>
                        {Number(targetUser.vipLevel || 0) > 0 && (
                          <>
                            <span>·</span>
                            <span className="text-fuchsia-300 font-bold">
                              VIP{Number(targetUser.vipLevel)}
                            </span>
                          </>
                        )}
                        <span>·</span>
                        <span className="text-amber-300 font-bold">
                          🎁 {(room.seatCoinsReceived?.[targetUser.id] || 0).toLocaleString()}
                        </span>
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSeatModal(null)}
                  className="min-h-[36px] min-w-[36px] rounded-xl bg-white/[0.08] flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {targetUser ? (
                <div className="space-y-2 max-h-[68dvh] overflow-y-auto pr-0.5">
                  {!isSelf && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        data-testid="seat-modal-follow-btn"
                        onClick={() => void handleFollowToggle(targetUser)}
                        className={`h-11 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                          isFollowingTarget(targetUser)
                            ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200 hover:bg-emerald-500/30'
                            : 'bg-[#8B20FF]/30 border-[#C084FC]/50 text-white hover:bg-[#8B20FF]/45'
                        }`}
                      >
                        {isFollowingTarget(targetUser) ? (
                          <>
                            <UserCheck className="w-4 h-4" />
                            <span>Following</span>
                          </>
                        ) : (
                          <>
                            <UserPlus className="w-4 h-4" />
                            <span>Follow</span>
                          </>
                        )}
                      </button>

                      {onSelectUser && (
                        <button
                          type="button"
                          data-testid="seat-modal-profile-btn"
                          onClick={() => {
                            setSelectedSeatModal(null);
                            onSelectUser(targetUser);
                          }}
                          className="h-11 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                        >
                          <Users className="w-3.5 h-3.5 text-purple-200" />
                          <span>Visit Profile</span>
                        </button>
                      )}
                    </div>
                  )}

                  {!isSelf && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSeatModal(null);
                          setGiftTargetUser(targetUser);
                          setIsGiftShopOpen(true);
                        }}
                        className="h-11 rounded-xl bg-gradient-to-r from-[#8B20FF] to-[#FA26A0] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        <Gift className="w-4 h-4" />
                        <span>Send Gift</span>
                      </button>

                      <button
                        type="button"
                        data-testid="seat-modal-inbox-btn"
                        onClick={() => openInboxForUser(targetUser)}
                        className="h-11 rounded-xl bg-purple-500/25 hover:bg-purple-500/40 border border-purple-300/30 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        <Mail className="w-4 h-4 text-purple-200" />
                        <span>DM / Inbox</span>
                      </button>
                    </div>
                  )}

                  {isSelf && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSeatModal(null);
                        void handleToggleMic();
                      }}
                      className="w-full h-11 rounded-xl bg-white/[0.10] hover:bg-white/[0.16] text-white text-xs font-bold flex items-center justify-center gap-2"
                    >
                      {audioSnap.isMicMuted ? <Mic className="w-4 h-4 text-emerald-300" /> : <MicOff className="w-4 h-4 text-rose-300" />}
                      <span>{audioSnap.isMicMuted ? 'Unmute My Microphone' : 'Mute My Microphone'}</span>
                    </button>
                  )}

                  {isSelf && onSelectUser && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSeatModal(null);
                        onSelectUser(targetUser);
                      }}
                      className="w-full h-11 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white text-xs font-bold"
                    >
                      View My Profile
                    </button>
                  )}

                  {isSelf && !isHost && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSeatModal(null);
                        void handleLeaveSeat();
                      }}
                      className="w-full h-11 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white text-xs font-bold"
                    >
                      Step Down to Listener
                    </button>
                  )}

                  {isHost && targetUser.id !== room.host.id && (
                    <button
                      type="button"
                      data-testid={`seat-modal-mod-btn-${targetUser.id}`}
                      onClick={() => void handleToggleModerator(targetUser)}
                      className={`w-full h-11 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 ${
                        moderatorIdsSet.has(targetUser.id)
                          ? 'bg-cyan-500/15 hover:bg-cyan-500/25 border-cyan-400/40 text-cyan-200'
                          : 'bg-cyan-500/20 hover:bg-cyan-500/35 border-cyan-400/50 text-cyan-100'
                      }`}
                    >
                      {moderatorIdsSet.has(targetUser.id) ? (
                        <>
                          <ShieldOff className="w-4 h-4" />
                          <span>Remove Permanent Moderator</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="w-4 h-4" />
                          <span>Make Permanent Moderator ({roomModerators.length}/{MAX_HOST_MODERATORS})</span>
                        </>
                      )}
                    </button>
                  )}

                  {canModerateUser(targetUser.id) && (
                    <>
                      <button
                        type="button"
                        data-testid={`seat-modal-remove-btn-${targetUser.id}`}
                        onClick={() => void handleHostRemoveSpeaker(targetUser.id)}
                        className="w-full h-11 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/35 text-amber-100 text-xs font-bold flex items-center justify-center gap-2"
                      >
                        <UserMinus className="w-4 h-4" />
                        <span>Remove from Seat</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleHostMuteSpeaker(targetUser.id, !targetMuted)}
                        className="w-full h-11 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white text-xs font-bold flex items-center justify-center gap-2"
                      >
                        {targetMuted ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                        <span>{targetMuted ? 'Unmute Microphone' : 'Mute Microphone'}</span>
                      </button>

                      {isGuestSeat && (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSeatModal(null);
                              setManageTab('seats');
                              setMovingUserId(targetUser.id);
                              setIsManageOpen(true);
                            }}
                            className="h-10 rounded-xl bg-purple-500/20 hover:bg-purple-500/35 text-purple-100 text-xs font-bold flex items-center justify-center gap-1.5"
                          >
                            <ArrowRightLeft className="w-3.5 h-3.5" />
                            <span>Move Seat</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleAssignVip(targetUser.id)}
                            className="h-10 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 text-amber-200 text-xs font-bold flex items-center justify-center gap-1.5"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Assign VIP</span>
                          </button>
                        </div>
                      )}

                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          data-testid={`seat-modal-kick-btn-${targetUser.id}`}
                          onClick={() => {
                            setSelectedSeatModal(null);
                            setKickTarget({
                              id: targetUser.id,
                              name: targetUser.name,
                              avatar: targetUser.avatar || '',
                              level: targetUser.level,
                              vipLevel: targetUser.vipLevel,
                            });
                          }}
                          className="h-10 rounded-xl bg-rose-500/25 hover:bg-rose-500/40 border border-rose-400/40 text-rose-100 text-xs font-bold flex items-center justify-center gap-1"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>Kick</span>
                        </button>

                        <button
                          type="button"
                          data-testid={`seat-modal-block-btn-${targetUser.id}`}
                          onClick={() => void handleBlockFromRoom(targetUser)}
                          className="h-10 rounded-xl bg-red-600/25 hover:bg-red-600/40 border border-red-400/40 text-red-100 text-xs font-bold flex items-center justify-center gap-1"
                        >
                          <UserX className="w-3.5 h-3.5" />
                          <span>Block</span>
                        </button>

                        <button
                          type="button"
                          data-testid="seat-modal-report-btn"
                          onClick={() => {
                            setSelectedSeatModal(null);
                            setReportTarget({
                              id: targetUser.id,
                              name: targetUser.name,
                              avatar: targetUser.avatar || '',
                              level: targetUser.level,
                              vipLevel: targetUser.vipLevel,
                            });
                          }}
                          className="h-10 rounded-xl bg-amber-500/15 hover:bg-amber-500/30 border border-amber-400/35 text-amber-200 text-xs font-bold flex items-center justify-center gap-1"
                        >
                          <Flag className="w-3.5 h-3.5" />
                          <span>Report</span>
                        </button>
                      </div>
                    </>
                  )}

                  {canModeratePlatform && (canBanId || canDropBroadcast) && !isSelf && (
                    <ModeratorActionPanel
                      targetUser={{
                        id: targetUser.id,
                        name: targetUser.name,
                        displayId: targetUser.displayId,
                      }}
                      currentUserId={currentUser.id}
                      partyContext={{
                        roomId,
                        roomTitle: room.title,
                        hostId: room.host.id,
                      }}
                      canBanId={canBanId}
                      canDropBroadcast={canDropBroadcast}
                      onBroadcastTerminated={() => {
                        setSelectedSeatModal(null);
                        onClose();
                      }}
                      onToast={showToast}
                      compact={true}
                    />
                  )}

                  {!isSelf && !canModerateUser(targetUser.id) && (
                    <div className={`grid ${isVisiblyProtectedStaff(targetUser.id) ? 'grid-cols-1' : 'grid-cols-2'} gap-2 pt-0.5`}>
                      <button
                        type="button"
                        data-testid="seat-modal-report-btn"
                        onClick={() => {
                          setSelectedSeatModal(null);
                          setReportTarget({
                            id: targetUser.id,
                            name: targetUser.name,
                            avatar: targetUser.avatar || '',
                            level: targetUser.level,
                            vipLevel: targetUser.vipLevel,
                          });
                        }}
                        className="h-10 rounded-xl bg-amber-500/15 hover:bg-amber-500/30 border border-amber-400/35 text-amber-200 text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        <Flag className="w-3.5 h-3.5" />
                        <span>Report</span>
                      </button>

                      {!isVisiblyProtectedStaff(targetUser.id) && (
                        <button
                          type="button"
                          data-testid={`seat-modal-personal-block-btn-${targetUser.id}`}
                          onClick={() => void handlePersonalBlockUser(targetUser)}
                          className="h-10 rounded-xl bg-red-600/20 hover:bg-red-600/35 border border-red-400/35 text-red-200 text-xs font-bold flex items-center justify-center gap-1.5"
                        >
                          <UserX className="w-3.5 h-3.5" />
                          <span>Block</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                isGuestSeat && canManage && (
                  <div className="space-y-2">
                    {isLocalModerator && !isHost && !isLocked && (
                      <button
                        type="button"
                        data-testid={`mod-direct-join-seat-${seatIdx}`}
                        onClick={() => {
                          setSelectedSeatModal(null);
                          void handleTakeSeat(seatIdx);
                        }}
                        className="w-full h-11 rounded-xl bg-gradient-to-r from-[#8B20FF] to-[#FA26A0] text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow"
                      >
                        <Mic className="w-4 h-4" />
                        <span>
                          {isLocalSpeaker ? `Move to Seat #${seatIdx + 1}` : `Join Seat #${seatIdx + 1}`}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleHostToggleLockSeat(seatIdx, !isLocked)}
                      className="w-full h-11 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white text-xs font-bold flex items-center justify-center gap-2"
                    >
                      {isLocked ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                      <span>{isLocked ? 'Unlock Seat' : 'Lock Seat'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSeatModal(null);
                        openInviteDrawer('audience', seatIdx);
                      }}
                      className="w-full h-11 rounded-xl bg-[#8B20FF] text-white text-xs font-bold flex items-center justify-center gap-2"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>Invite Listener to Seat #{seatIdx + 1}</span>
                    </button>
                  </div>
                )
              )}
            </div>
          </div>
        );
      })()}

      {/* ===================================================================== */}
      {/* ONLINE PARTICIPANTS SHEET                                             */}
      {/* ===================================================================== */}
      {isParticipantsOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center"
          onClick={() => setIsParticipantsOpen(false)}
        >
          <div
            className="w-full max-w-md max-h-[76dvh] bg-[#160A2D]/95 backdrop-blur-xl border-t sm:border border-purple-300/25 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-purple-300/15 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-white">
                Online Viewers ({onlineCount})
              </h3>
              <button
                type="button"
                onClick={() => setIsParticipantsOpen(false)}
                className="min-h-[38px] min-w-[38px] rounded-xl bg-white/[0.08] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3.5 space-y-2">
              {participants.map((p) => (
                <div
                  key={p.user.id}
                  data-testid={`viewer-row-${p.user.id}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setIsParticipantsOpen(false);
                    if (p.user.id === currentUser.id) {
                      onSelectUser?.(p.user);
                    } else {
                      setSelectedUserModal(p.user);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setIsParticipantsOpen(false);
                      if (p.user.id === currentUser.id) {
                        onSelectUser?.(p.user);
                      } else {
                        setSelectedUserModal(p.user);
                      }
                    }
                  }}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-white/[0.05] hover:bg-white/[0.11] border border-purple-300/15 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-purple-600/40 overflow-hidden flex items-center justify-center text-xs font-bold shrink-0">
                      {p.user.avatar ? (
                        <img src={p.user.avatar} alt={p.user.name} className="w-full h-full object-cover" />
                      ) : (
                        getInitial(p.user.name)
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="text-xs font-bold text-white truncate">{p.user.name}</p>
                        {moderatorIdsSet.has(p.user.id) && <ModBadge size="xs" />}
                        <StaffRoleTag userId={p.user.id} badge={p.user.publicStaffBadge} size="xs" />
                      </div>
                      <p className="text-[10px] text-purple-200/65 capitalize">
                        {p.role === 'host'
                          ? 'Host'
                          : p.role === 'vip'
                          ? 'VIP Speaker'
                          : p.role === 'guest' && p.seatIndex !== null
                          ? `Guest Seat #${p.seatIndex + 1}`
                          : 'Listener'}
                        {' · '}LV.{typeof p.user.level === 'number' ? p.user.level : 1}
                      </p>
                    </div>
                  </div>
                  <div
                    className="flex items-center gap-1 shrink-0 flex-wrap justify-end"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {p.user.id !== currentUser.id && (
                      <button
                        type="button"
                        onClick={() => openInboxForUser(p.user)}
                        className="px-2 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.16] text-[10px] font-bold text-purple-100 flex items-center gap-1"
                        title="Send Private Inbox Message"
                      >
                        <Mail className="w-3 h-3" />
                      </button>
                    )}
                    {canManage && p.role === 'listener' && (
                      <button
                        type="button"
                        onClick={() => void handleHostInvite(p.user.id)}
                        className="px-2 py-1.5 rounded-xl bg-[#8B20FF]/35 hover:bg-[#8B20FF]/55 text-[10px] font-bold text-purple-100"
                      >
                        Invite
                      </button>
                    )}
                    {isHost && p.user.id !== room.host.id && (
                      <button
                        type="button"
                        data-testid={`participant-mod-btn-${p.user.id}`}
                        onClick={() => void handleToggleModerator(p.user)}
                        className={`px-2 py-1.5 rounded-xl text-[10px] font-bold ${
                          moderatorIdsSet.has(p.user.id)
                            ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/40'
                            : 'bg-white/10 text-cyan-200 hover:bg-cyan-500/20'
                        }`}
                      >
                        {moderatorIdsSet.has(p.user.id) ? 'Unmod' : 'Mod'}
                      </button>
                    )}
                    {canModerateUser(p.user.id) && (
                      <button
                        type="button"
                        data-testid={`participant-kick-btn-${p.user.id}`}
                        onClick={() => {
                          setIsParticipantsOpen(false);
                          setKickTarget({
                            id: p.user.id,
                            name: p.user.name,
                            avatar: p.user.avatar || '',
                            level: p.user.level,
                            vipLevel: p.user.vipLevel,
                          });
                        }}
                        className="px-2 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 text-[10px] font-bold text-rose-200"
                      >
                        Kick
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* HOST EXIT CONFIRMATION SHEET                                          */}
      {/* ===================================================================== */}
      {isExitConfirmOpen && isHost && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center"
          onClick={() => setIsExitConfirmOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-[#160A2D]/95 backdrop-blur-xl border-t sm:border border-purple-300/25 rounded-t-3xl sm:rounded-3xl p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-extrabold text-white text-center">Leave Party Room?</h3>
            <p className="text-xs text-purple-200/70 text-center">
              Minimize to keep your live voice active, or end the party room for everyone.
            </p>
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setIsExitConfirmOpen(false);
                  onMinimize();
                }}
                className="w-full h-11 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold"
              >
                Minimize Room
              </button>
              <button
                type="button"
                onClick={() => void handleCleanExit(true)}
                data-testid="party-confirm-end-btn"
                className="w-full h-11 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold"
              >
                End Party Room
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* GIFT SHOP BOTTOM DRAWER (Host + VIP + All Seated Guests)              */}
      {/* ===================================================================== */}
      <GiftShopModal
        isOpen={isGiftShopOpen}
        onClose={() => setIsGiftShopOpen(false)}
        currentUser={currentUser}
        recipientUser={giftTargetUser || room.host}
        seatedRecipients={seatedRecipients}
        onSendGift={handleSendRoomGift}
        onOpenWallet={onOpenWallet}
      />

      {/* ===================================================================== */}
      {/* PRIVATE INBOX DRAWER (Real Firestore Direct Messages Inside Party)    */}
      {/* ===================================================================== */}
      <PartyInboxDrawer
        isOpen={isInboxOpen}
        onClose={() => {
          setIsInboxOpen(false);
          setInboxTargetUser(null);
        }}
        currentUser={currentUser}
        conversations={inboxConversations}
        participants={participants}
        initialTargetUser={inboxTargetUser}
      />

      {/* ===================================================================== */}
      {/* YOUTUBE PARTY MUSIC DRAWER (Search, Direct Link, Queue & Sync)        */}
      {/* ===================================================================== */}
      <PartyYouTubeMusicDrawer
        isOpen={isMusicOpen}
        onClose={() => setIsMusicOpen(false)}
        roomId={roomId}
        actorId={currentUser.id}
        canManage={canManage}
        musicState={musicState}
        livePositionSec={musicProgress.pos}
        liveDurationSec={musicProgress.dur}
        isLocalMusicMuted={isLocalMusicMuted}
        localVolumePercent={localMusicVolume}
        autoplayBlocked={musicAutoplayBlocked}
        onToggleLocalMusicMute={() => setIsLocalMusicMuted((m) => !m)}
        onChangeLocalVolume={(pct) => {
          setLocalMusicVolume(pct);
          if (pct > 0 && isLocalMusicMuted) setIsLocalMusicMuted(false);
        }}
        onUnlockAutoplay={() => ytAudioRef.current?.unlockPlayback()}
        onMusicControl={handleMusicControl}
        onToast={showToast}
      />

      {/* ===================================================================== */}
      {/* CHAT / VIEWER PARTICIPANT FULL ACTION & MODERATION SHEET              */}
      {/* ===================================================================== */}
      {selectedUserModal && (() => {
        const u = selectedUserModal;
        const isSelfModal = u.id === currentUser.id;
        const pRecord = participants.find((p) => p.user.id === u.id);
        const isTargetHost = u.id === room.host.id;
        const isTargetVip = vipUser?.id === u.id;
        const targetGuestSeatIdx = guestSeats.findIndex((s) => s?.id === u.id);
        const isTargetSeated = isTargetVip || targetGuestSeatIdx >= 0;
        const targetMuted = isUserMuted(u.id);
        const targetRoleLabel = isTargetHost
          ? 'HOST'
          : isTargetVip
          ? 'VIP Speaker'
          : targetGuestSeatIdx >= 0
          ? `Guest Seat #${targetGuestSeatIdx + 1}`
          : pRecord?.role === 'listener'
          ? 'Listener'
          : 'Viewer';

        return (
          <div
            className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center"
            onClick={() => setSelectedUserModal(null)}
          >
            <div
              data-testid="party-user-action-sheet"
              className="w-full max-w-sm bg-[#160A2D]/95 backdrop-blur-xl border-t sm:border border-purple-300/25 rounded-t-3xl sm:rounded-3xl p-4 space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={
                      u.avatar ||
                      `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(u.name)}`
                    }
                    alt={u.name}
                    className="w-10 h-10 rounded-full object-cover ring-2 ring-purple-300/60 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className="text-sm font-extrabold text-white truncate">{u.name}</h3>
                      {moderatorIdsSet.has(u.id) && <ModBadge size="xs" />}
                      <StaffRoleTag userId={u.id} badge={u.publicStaffBadge} size="xs" />
                    </div>
                    <p className="text-[11px] text-purple-200/75">
                      {targetRoleLabel} · LV.{typeof u.level === 'number' ? u.level : 1}
                      {(u.vipLevel || 0) > 0 ? ` · VIP ${u.vipLevel}` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedUserModal(null)}
                  className="min-h-[36px] min-w-[36px] rounded-xl bg-white/[0.08] flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2 max-h-[65dvh] overflow-y-auto pr-0.5">
                {!isSelfModal && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="user-modal-follow-btn"
                      onClick={() => void handleFollowToggle(u)}
                      className={`h-10 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                        isFollowingTarget(u)
                          ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200 hover:bg-emerald-500/30'
                          : 'bg-[#8B20FF]/30 border-[#C084FC]/50 text-white hover:bg-[#8B20FF]/45'
                      }`}
                    >
                      {isFollowingTarget(u) ? (
                        <>
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Following</span>
                        </>
                      ) : (
                        <>
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>Follow</span>
                        </>
                      )}
                    </button>

                    {onSelectUser && (
                      <button
                        type="button"
                        data-testid="user-modal-profile-btn"
                        onClick={() => {
                          setSelectedUserModal(null);
                          onSelectUser(u);
                        }}
                        className="h-10 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        <Users className="w-3.5 h-3.5 text-purple-200" />
                        <span>Visit Profile</span>
                      </button>
                    )}
                  </div>
                )}

                {!isSelfModal && (
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedUserModal(null);
                        setGiftTargetUser(u);
                        setIsGiftShopOpen(true);
                      }}
                      className="h-10 rounded-xl bg-gradient-to-r from-[#8B20FF] to-[#FA26A0] text-white text-xs font-bold flex items-center justify-center gap-1"
                    >
                      <Gift className="w-3.5 h-3.5" />
                      <span>Gift</span>
                    </button>

                    <button
                      type="button"
                      data-testid="user-modal-inbox-btn"
                      onClick={() => {
                        setSelectedUserModal(null);
                        openInboxForUser(u);
                      }}
                      className="h-10 rounded-xl bg-purple-500/25 hover:bg-purple-500/40 text-white text-xs font-bold flex items-center justify-center gap-1"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>DM</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedUserModal(null);
                        handleInsertMention(u.id, u.name);
                      }}
                      className="h-10 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-cyan-200 text-xs font-bold flex items-center justify-center gap-1"
                    >
                      <AtSign className="w-3.5 h-3.5" />
                      <span>Tag</span>
                    </button>
                  </div>
                )}

                {/* Host / Moderator Seat Actions for Viewers & Seated Guests */}
                {canManage && !isTargetHost && !isTargetSeated && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedUserModal(null);
                        void handleHostInvite(u.id);
                      }}
                      className="h-10 rounded-xl bg-[#8B20FF]/35 hover:bg-[#8B20FF]/55 border border-purple-300/30 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Invite to Seat</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedUserModal(null);
                        void handleAssignVip(u.id);
                      }}
                      className="h-10 rounded-xl bg-amber-400/20 hover:bg-amber-400/35 border border-amber-300/30 text-amber-200 text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Assign VIP</span>
                    </button>
                  </div>
                )}

                {canModerateUser(u.id) && isTargetSeated && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedUserModal(null);
                        void handleHostRemoveSpeaker(u.id);
                      }}
                      className="h-10 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/35 text-amber-100 text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <UserMinus className="w-3.5 h-3.5" />
                      <span>Remove Seat</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedUserModal(null);
                        void handleHostMuteSpeaker(u.id, !targetMuted);
                      }}
                      className="h-10 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      {targetMuted ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                      <span>{targetMuted ? 'Unmute' : 'Mute Mic'}</span>
                    </button>
                  </div>
                )}

                {isHost && u.id !== room.host.id && (
                  <button
                    type="button"
                    onClick={() => void handleToggleModerator(u)}
                    className="w-full h-10 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/40 text-cyan-100 text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    {moderatorIdsSet.has(u.id) ? (
                      <>
                        <ShieldOff className="w-4 h-4" />
                        Remove Permanent Moderator
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        Make Permanent Moderator ({roomModerators.length}/{MAX_HOST_MODERATORS})
                      </>
                    )}
                  </button>
                )}

                {canModeratePlatform && (canBanId || canDropBroadcast) && !isSelfModal && (
                  <ModeratorActionPanel
                    targetUser={{
                      id: u.id,
                      name: u.name,
                      displayId: u.displayId,
                    }}
                    currentUserId={currentUser.id}
                    partyContext={{
                      roomId,
                      roomTitle: room.title,
                      hostId: room.host.id,
                    }}
                    canBanId={canBanId}
                    canDropBroadcast={canDropBroadcast}
                    onBroadcastTerminated={() => {
                      setSelectedUserModal(null);
                      onClose();
                    }}
                    onToast={showToast}
                    compact={true}
                  />
                )}

                {canModerateUser(u.id) ? (
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      data-testid={`user-modal-kick-btn-${u.id}`}
                      onClick={() => {
                        setSelectedUserModal(null);
                        setKickTarget({
                          id: u.id,
                          name: u.name,
                          avatar: u.avatar || '',
                          level: u.level,
                          vipLevel: u.vipLevel,
                        });
                      }}
                      className="h-10 rounded-xl bg-rose-500/25 hover:bg-rose-500/40 border border-rose-400/40 text-rose-100 text-xs font-bold flex items-center justify-center gap-1"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>Kick</span>
                    </button>
                    <button
                      type="button"
                      data-testid={`user-modal-block-btn-${u.id}`}
                      onClick={() => void handleBlockFromRoom(u)}
                      className="h-10 rounded-xl bg-red-600/25 hover:bg-red-600/40 border border-red-400/40 text-red-100 text-xs font-bold flex items-center justify-center gap-1"
                    >
                      <UserX className="w-3.5 h-3.5" />
                      <span>Block</span>
                    </button>
                    <button
                      type="button"
                      data-testid="user-modal-report-btn"
                      onClick={() => {
                        setSelectedUserModal(null);
                        setReportTarget({
                          id: u.id,
                          name: u.name,
                          avatar: u.avatar || '',
                          level: u.level,
                          vipLevel: u.vipLevel,
                        });
                      }}
                      className="h-10 rounded-xl bg-amber-500/15 hover:bg-amber-500/30 border border-amber-400/35 text-amber-200 text-xs font-bold flex items-center justify-center gap-1"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>Report</span>
                    </button>
                  </div>
                ) : !isSelfModal ? (
                  <div className={`grid ${isVisiblyProtectedStaff(u.id) ? 'grid-cols-1' : 'grid-cols-2'} gap-2`}>
                    <button
                      type="button"
                      data-testid="user-modal-report-btn"
                      onClick={() => {
                        setSelectedUserModal(null);
                        setReportTarget({
                          id: u.id,
                          name: u.name,
                          avatar: u.avatar || '',
                          level: u.level,
                          vipLevel: u.vipLevel,
                        });
                      }}
                      className="h-10 rounded-xl bg-amber-500/15 hover:bg-amber-500/30 border border-amber-400/35 text-amber-200 text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>Report</span>
                    </button>
                    {!isVisiblyProtectedStaff(u.id) && (
                      <button
                        type="button"
                        data-testid={`user-modal-personal-block-btn-${u.id}`}
                        onClick={() => void handlePersonalBlockUser(u)}
                        className="h-10 rounded-xl bg-red-600/20 hover:bg-red-600/35 border border-red-400/35 text-red-200 text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        <UserX className="w-3.5 h-3.5" />
                        <span>Block</span>
                      </button>
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        );
      })()}

      {/* ===================================================================== */}
      {/* KICK DURATION PICKER MODAL (This Stream / 24h / 7d / 15d)             */}
      {/* ===================================================================== */}
      <PartyKickDurationModal
        target={kickTarget}
        isSubmitting={isKickSubmitting}
        onClose={() => setKickTarget(null)}
        onConfirmKick={(duration) => void handleConfirmKick(duration)}
      />

      {/* ===================================================================== */}
      {/* REPORT USER SAFETY MODAL (Firestore Reports Collection)               */}
      {/* ===================================================================== */}
      <PartyReportUserModal
        target={reportTarget}
        isSubmitting={isReportSubmitting}
        onClose={() => setReportTarget(null)}
        onSubmitReport={(reason, details) => void handleSubmitReport(reason, details)}
      />
    </div>
  );
};
