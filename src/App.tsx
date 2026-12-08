import React, { useState, useEffect, useRef, useCallback, useMemo, lazy, Suspense } from 'react';
import { Mic, MicOff, Maximize2, X, Radio, Download, RefreshCw, AlertTriangle } from 'lucide-react';
import { 
  ScreenType, 
  UserProfile, 
  LiveStream, 
  PartyRoom, 
  GiftItem,
  GiftCelebrationEvent,
  SeatedGiftRecipient,
  Conversation,
  PlatformViewMode,
  PKMatchSession,
  PKMatchInvitation,
  VideoItem,
  BroadcasterRankingEntry,
  RoomKickRecord,
  HostModeratorRecord,
  NotificationItem,
  NotificationCategory,
  NotificationActionType,
  NotificationPreferences,
  DEFAULT_NOTIFICATION_PREFERENCES,
} from './types';
import { CURRENT_USER } from './data/mockData';
import { ALL_500_GIFTS } from './data/giftCatalog';
import { FullScreenGiftOverlay } from './components/common/FullScreenGiftOverlay';
import { getInitialUserProfile, saveStoredUserProfile } from './utils/storage';
import { pkService } from './utils/pkService';
import { profileService } from './utils/profileService';
import { auth, db } from './firebase';
import {
  doc,
  getDoc,
  getDocFromServer,
  updateDoc,
  onSnapshot,
  QueryDocumentSnapshot,
  DocumentData,
} from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import {
  logoutUser,
  signInWithGoogle,
  fetchCurrentFirestoreProfile,
  mapFirestoreUserToProfile,
  needsGooglePasswordRegistration,
  FirestoreUserData,
} from './services/authService';
import {
  SavedDeviceAccount,
  rememberAuthenticatedAccount,
  subscribeUserSettings,
} from './services/accountSwitcherService';
import {
  REELS_PAGE_SIZE,
  subscribeReelsFeed,
  fetchMoreReels,
  deleteOwnReel,
} from './services/reelService';
import { androidBridge } from './utils/androidBridge';
import {
  isNativeAndroidApp,
  requestOneTimeInstallMediaPermissions,
} from './utils/mediaDeviceHelper';
import { agoraRtcService } from './utils/agoraRtcService';
import { buildPartyAgoraChannelName } from './utils/agoraChannel';
import { 
  subscribeFirestoreLiveStreams, 
  subscribeFirestorePartyRooms, 
  subscribeFirestoreVideos,
  createFirestoreLiveStream,
  createFirestorePartyRoom,
  endFirestoreLiveStream,
  deleteFirestorePartyRoom,
  cleanupStaleOwnFirestoreSessions,
  syncFirestoreFollow
} from './services/firestoreService';
import {
  sendFirestoreLiveGiftEvent,
  sendFirestoreRoomGiftEvent,
} from './services/firestoreRealtimeService';
import { liveAndRoomService } from './services/liveAndRoomService';
import { EMPTY_ROOM_CLEANUP_MS, PARTY_EMPTY_ROOM_CLEANUP_MS } from './shared/roomLifecycleConfig';
import {
  processBatchGiftTransaction,
  processGiftTransaction,
  subscribeUserWallet,
  subscribeUserEarnings,
  subscribeWalletSettings,
  DEFAULT_WALLET_SETTINGS,
} from './services/walletService';
import { INSUFFICIENT_COINS_COMBO_STOPPED_MESSAGE } from './shared/financialEngine';
import type { SendGiftSettlementResult } from './types';
import {
  BlockedUserRecord,
  blockUser,
  unblockUser,
  subscribeBlockedByMe,
  subscribeBlockedMe,
} from './services/blockService';
import {
  subscribeMyActiveRoomKicks,
  getActiveKickForRoom,
  formatRemainingKickTime,
  subscribeHostModerators,
  removeHostModerator,
} from './services/roomModerationService';
import {
  clampPartyMaxSeatsForHostLevel,
  enforcePartyRoomSeatPolicy,
  isSeatLockedByHostLevel,
} from './utils/partySeatRules';
import { getFirebaseUserEmail, getOrCreateDeviceId, isAuthorizedAdminEmail } from './utils/adminAuth';
import { BannedDeviceRecord, subscribeDeviceBanStatus } from './services/adminService';
import {
  mergeEffectiveGiftCatalog,
  subscribeGiftCatalogOverrides,
} from './services/superAdminService';
import {
  BackendVersionCheckResult,
  checkBackendVersionCompatibility,
} from './services/versionService';

// Common Components
import { BottomNav } from './components/common/BottomNav';
import { DesktopSidebar } from './components/common/DesktopSidebar';
import { UserProfileModal } from './components/common/UserProfileModal';
import { MicSelectionModal } from './components/common/MicSelectionModal';
import { VideoUploadSourceModal } from './components/common/VideoUploadSourceModal';
import { CameraRecorderModal } from './components/common/CameraRecorderModal';
import { PushNotificationBanner } from './components/common/PushNotificationBanner';
import { Capacitor } from '@capacitor/core';
import {
  PushNotificationPayload,
  bindNotificationClickListener,
  deliverOsDeviceNotification,
  isCategoryEnabledForUser,
  markAllNotificationsAsRead,
  normalizeNotificationCategory,
  notifyFollowersOfLiveOrRoom,
  registerDeviceForPushNotifications,
  sendPushNotification,
  subscribeGlobalPushAnnouncements,
  subscribeRealTimeNotifications,
} from './services/pushNotificationService';

// Screens
import { SplashScreen } from './components/screens/SplashScreen';
import { AuthScreen } from './components/screens/AuthScreen';
import { HomeScreen } from './components/screens/HomeScreen';
import { RoomsScreen } from './components/screens/RoomsScreen';
import { PullToRefresh, PullToRefreshResult } from './components/common/PullToRefresh';

// Resilient lazy loader with automatic retry backoff to survive transient network drops or dev reloads
function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  retries = 3
): React.LazyExoticComponent<T> {
  return lazy(async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await factory();
      } catch (err) {
        lastError = err;
        if (attempt < retries) {
          await new Promise((resolve) => setTimeout(resolve, 450 * (attempt + 1)));
        }
      }
    }
    throw lastError;
  });
}

// Lazy-loaded secondary screens & heavy modals to reduce initial Web/Android WebView parse time
const ActiveLiveScreen = lazyWithRetry(() =>
  import('./components/screens/ActiveLiveScreen').then((m) => ({ default: m.ActiveLiveScreen }))
);
const AudioRoomScreen = lazyWithRetry(() =>
  import('./components/screens/AudioRoomScreen').then((m) => ({ default: m.AudioRoomScreen }))
);
const MessagesScreen = lazyWithRetry(() =>
  import('./components/screens/MessagesScreen').then((m) => ({ default: m.MessagesScreen }))
);
const ProfileScreen = lazyWithRetry(() =>
  import('./components/screens/ProfileScreen').then((m) => ({ default: m.ProfileScreen }))
);
const VideoFeedScreen = lazyWithRetry(() =>
  import('./components/screens/VideoFeedScreen').then((m) => ({ default: m.VideoFeedScreen }))
);
const CreateLiveScreen = lazyWithRetry(() =>
  import('./components/screens/CreateLiveScreen').then((m) => ({ default: m.CreateLiveScreen }))
);
const CreateRoomScreen = lazyWithRetry(() =>
  import('./components/screens/CreateRoomScreen').then((m) => ({ default: m.CreateRoomScreen }))
);
const RankingsScreen = lazyWithRetry(() =>
  import('./components/screens/RankingsScreen').then((m) => ({ default: m.RankingsScreen }))
);
const StoreScreen = lazyWithRetry(() =>
  import('./components/screens/StoreScreen').then((m) => ({ default: m.StoreScreen }))
);
const SettingsScreen = lazyWithRetry(() =>
  import('./components/screens/SettingsScreen').then((m) => ({ default: m.SettingsScreen }))
);
const UploadVideoScreen = lazyWithRetry(() =>
  import('./components/screens/UploadVideoScreen').then((m) => ({ default: m.UploadVideoScreen }))
);
const WalletModal = lazyWithRetry(() =>
  import('./components/screens/WalletModal').then((m) => ({ default: m.WalletModal }))
);
const LevelAndVIPModal = lazyWithRetry(() =>
  import('./components/screens/LevelAndVIPModal').then((m) => ({ default: m.LevelAndVIPModal }))
);
const AdminProgressionModal = lazyWithRetry(() =>
  import('./components/screens/AdminProgressionModal').then((m) => ({ default: m.AdminProgressionModal }))
);

// Modals
import { GiftShopModal } from './components/screens/GiftShopModal';
import { PKBattleModal } from './components/screens/PKBattleModal';
import { PKHostInviteModal } from './components/screens/PKHostInviteModal';
import { PKIncomingChallengeModal } from './components/screens/PKIncomingChallengeModal';
import { PKWinnerAnnouncementModal } from './components/screens/PKWinnerAnnouncementModal';
import { VIPModal } from './components/screens/VIPModal';
import type { ProgressionModalTab } from './components/screens/LevelAndVIPModal';
import { LevelUpCelebrationModal } from './components/screens/LevelUpCelebrationModal';
import {
  equipSuperVipFrame,
  equipVipFrame,
  mirrorProgressionSpendToServer,
  subscribeUserLevelProgression,
  syncPublicProfileLevelBestEffort,
} from './services/levelAndVipService';
import {
  AchievementBadgeDefinition,
  SuperVipTierDefinition,
  VipTierDefinition,
} from './types/levelAndVip';
import { SearchModal } from './components/screens/SearchModal';
import { NotificationsModal } from './components/screens/NotificationsModal';
import { AccountSwitcherModal } from './components/profile/AccountSwitcherModal';
import { SecureAccountPasswordCard } from './components/auth/SecureAccountPasswordCard';

/**
 * Monitors `partyRooms` and `liveStreams` and automatically removes any record
 * that has remained in `'empty'` status for more than 5 seconds (`PARTY_EMPTY_ROOM_CLEANUP_MS`).
 */
function useAutoRemoveEmptySessions({
  partyRooms,
  liveStreams,
  setPartyRooms,
  setLiveStreams,
  onRoomPruned,
  onLivePruned,
  emptyTimeoutMs = PARTY_EMPTY_ROOM_CLEANUP_MS,
}: {
  partyRooms: PartyRoom[];
  liveStreams: LiveStream[];
  setPartyRooms: React.Dispatch<React.SetStateAction<PartyRoom[]>>;
  setLiveStreams: React.Dispatch<React.SetStateAction<LiveStream[]>>;
  onRoomPruned?: (roomId: string) => void;
  onLivePruned?: (streamId: string) => void;
  emptyTimeoutMs?: number;
}) {
  const emptyRoomSinceRef = useRef<Map<string, number>>(new Map());
  const emptyLiveSinceRef = useRef<Map<string, number>>(new Map());
  const onRoomPrunedRef = useRef(onRoomPruned);
  const onLivePrunedRef = useRef(onLivePruned);
  onRoomPrunedRef.current = onRoomPruned;
  onLivePrunedRef.current = onLivePruned;

  useEffect(() => {
    const now = Date.now();
    const roomTracker = emptyRoomSinceRef.current;
    const liveTracker = emptyLiveSinceRef.current;

    const getExpiryAt = (
      item: { id: string; status?: string; emptySince?: number | null; closesAt?: number | null },
      tracker: Map<string, number>
    ): number | null => {
      if (item.status !== 'empty') {
        tracker.delete(item.id);
        return null;
      }
      const recordedStart =
        typeof item.emptySince === 'number' && item.emptySince > 0
          ? item.emptySince
          : tracker.get(item.id) ?? now;
      tracker.set(item.id, recordedStart);
      const emptyDeadline = recordedStart + emptyTimeoutMs;
      if (typeof item.closesAt === 'number' && item.closesAt > 0) {
        return Math.min(emptyDeadline, item.closesAt);
      }
      return emptyDeadline;
    };

    const currentRoomIds = new Set(partyRooms.map((r) => r.id));
    for (const id of roomTracker.keys()) {
      if (!currentRoomIds.has(id)) roomTracker.delete(id);
    }

    const currentLiveIds = new Set(liveStreams.map((s) => s.id));
    for (const id of liveTracker.keys()) {
      if (!currentLiveIds.has(id)) liveTracker.delete(id);
    }

    let earliestExpiryAt = Infinity;
    let hasImmediateExpiry = false;

    for (const room of partyRooms) {
      const expiryAt = getExpiryAt(room, roomTracker);
      if (expiryAt !== null) {
        if (expiryAt <= now) {
          hasImmediateExpiry = true;
        } else if (expiryAt < earliestExpiryAt) {
          earliestExpiryAt = expiryAt;
        }
      }
    }

    for (const stream of liveStreams) {
      const expiryAt = getExpiryAt(stream, liveTracker);
      if (expiryAt !== null) {
        if (expiryAt <= now) {
          hasImmediateExpiry = true;
        } else if (expiryAt < earliestExpiryAt) {
          earliestExpiryAt = expiryAt;
        }
      }
    }

    const pruneExpired = (checkNow: number) => {
      const expiredRoomIds = new Set<string>();
      for (const r of partyRooms) {
        if (r.status !== 'empty') continue;
        const startedAt =
          typeof r.emptySince === 'number' && r.emptySince > 0
            ? r.emptySince
            : roomTracker.get(r.id) ?? checkNow;
        const deadline =
          typeof r.closesAt === 'number' && r.closesAt > 0
            ? Math.min(startedAt + emptyTimeoutMs, r.closesAt)
            : startedAt + emptyTimeoutMs;
        if (deadline <= checkNow) {
          expiredRoomIds.add(r.id);
        }
      }

      if (expiredRoomIds.size > 0) {
        expiredRoomIds.forEach((id) => {
          roomTracker.delete(id);
          onRoomPrunedRef.current?.(id);
        });
        setPartyRooms((prev) => {
          const next = prev.filter((r) => !(expiredRoomIds.has(r.id) && r.status === 'empty'));
          return next.length === prev.length ? prev : next;
        });
      }

      const expiredLiveIds = new Set<string>();
      for (const s of liveStreams) {
        if (s.status !== 'empty') continue;
        const startedAt =
          typeof s.emptySince === 'number' && s.emptySince > 0
            ? s.emptySince
            : liveTracker.get(s.id) ?? checkNow;
        const deadline =
          typeof s.closesAt === 'number' && s.closesAt > 0
            ? Math.min(startedAt + emptyTimeoutMs, s.closesAt)
            : startedAt + emptyTimeoutMs;
        if (deadline <= checkNow) {
          expiredLiveIds.add(s.id);
        }
      }

      if (expiredLiveIds.size > 0) {
        expiredLiveIds.forEach((id) => {
          liveTracker.delete(id);
          onLivePrunedRef.current?.(id);
        });
        setLiveStreams((prev) => {
          const next = prev.filter((s) => !(expiredLiveIds.has(s.id) && s.status === 'empty'));
          return next.length === prev.length ? prev : next;
        });
      }
    };

    if (hasImmediateExpiry) {
      pruneExpired(now);
      return;
    }

    if (!Number.isFinite(earliestExpiryAt)) {
      return;
    }

    const delayMs = Math.max(50, earliestExpiryAt - now);
    const timer = setTimeout(() => {
      pruneExpired(Date.now());
    }, delayMs);

    return () => {
      clearTimeout(timer);
    };
  }, [partyRooms, liveStreams, setPartyRooms, setLiveStreams, emptyTimeoutMs]);
}

export default function App() {
  // Navigation & Screen State
  const [currentScreen, setCurrentScreen] = useState<ScreenType>('splash');
  const [viewMode, setViewMode] = useState<PlatformViewMode>('responsive');
  const [refreshTick, setRefreshTick] = useState<number>(0);

  // Reset root scroll cleanly whenever navigating between screens
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    if (document.scrollingElement) {
      document.scrollingElement.scrollTop = 0;
    }
  }, [currentScreen]);

  // Application Data States (live backend + Cloud Firestore)
  const [currentUser, setCurrentUser] = useState<UserProfile>(getInitialUserProfile);
  const [liveStreams, setLiveStreams] = useState<LiveStream[]>([]);
  const [partyRooms, setPartyRooms] = useState<PartyRoom[]>([]);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [topBroadcasters, setTopBroadcasters] = useState<BroadcasterRankingEntry[]>([]);
  const endedLiveIdsRef = useRef<Set<string>>(new Set());
  const endedRoomIdsRef = useRef<Set<string>>(new Set());
  const backendLiveIdsRef = useRef<Set<string>>(new Set());
  const backendRoomIdsRef = useRef<Set<string>>(new Set());
  const hostLeftRoomCleanupTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const hostLeftLiveCleanupTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  // Automatically remove any partyRoom or liveStream that stays in 'empty' status for > 5 seconds
  useAutoRemoveEmptySessions({
    partyRooms,
    liveStreams,
    setPartyRooms,
    setLiveStreams,
    emptyTimeoutMs: PARTY_EMPTY_ROOM_CLEANUP_MS,
    onRoomPruned: (roomId) => {
      endedRoomIdsRef.current.add(roomId);
      backendRoomIdsRef.current.delete(roomId);
    },
    onLivePruned: (streamId) => {
      endedLiveIdsRef.current.add(streamId);
      backendLiveIdsRef.current.delete(streamId);
    },
  });

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [gifts, setGifts] = useState<GiftItem[]>(ALL_500_GIFTS);

  // Active Broadcast State
  const [activeLiveStream, setActiveLiveStream] = useState<LiveStream | null>(null);
  const [activeAudioRoom, setActiveAudioRoom] = useState<PartyRoom | null>(null);
  const activeLiveStreamRef = useRef<LiveStream | null>(null);
  const activeAudioRoomRef = useRef<PartyRoom | null>(null);
  const currentScreenRef = useRef<ScreenType>(currentScreen);
  activeLiveStreamRef.current = activeLiveStream;
  activeAudioRoomRef.current = activeAudioRoom;
  currentScreenRef.current = currentScreen;

  // Modals & Sheets Visibility
  const [isMicSelectionOpen, setIsMicSelectionOpen] = useState(false);
  const [isVideoSourceModalOpen, setIsVideoSourceModalOpen] = useState(false);
  const [isCameraRecorderOpen, setIsCameraRecorderOpen] = useState(false);
  const [stagedVideoData, setStagedVideoData] = useState<{
    url: string;
    file: File | Blob | null;
  } | null>(null);
  const [isGiftShopOpen, setIsGiftShopOpen] = useState(false);
  const [giftRecipient, setGiftRecipient] = useState<UserProfile | null>(null);
  const [isPKModalOpen, setIsPKModalOpen] = useState(false);
  const [isWalletOpen, setIsWalletOpen] = useState(false);
  const [isVIPOpen, setIsVIPOpen] = useState(false);
  const [isLevelVIPOpen, setIsLevelVIPOpen] = useState(false);
  const [levelVIPInitialTab, setLevelVIPInitialTab] = useState<ProgressionModalTab>('roadmap');
  const [isAdminProgressionOpen, setIsAdminProgressionOpen] = useState(false);
  const [levelUpData, setLevelUpData] = useState<{
    oldLevel: number;
    newLevel: number;
    coinsSpent: number;
    unlockedVipFrames?: VipTierDefinition[];
    unlockedSuperVipFrames?: SuperVipTierDefinition[];
    newlyEarnedAchievements?: AchievementBadgeDefinition[];
  } | null>(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isAccountSwitcherOpen, setIsAccountSwitcherOpen] = useState(false);
  const [showSecurePasswordModal, setShowSecurePasswordModal] = useState(false);
  const dismissedPasswordPromptUidsRef = useRef<Set<string>>(new Set());
  const [authScreenMode, setAuthScreenMode] = useState<'login' | 'add_account'>('login');
  const [authPrefillEmail, setAuthPrefillEmail] = useState<string | undefined>(undefined);
  const [viewingProfileUser, setViewingProfileUser] = useState<UserProfile | null>(null);
  const [navigatingProfileUser, setNavigatingProfileUser] = useState<UserProfile | null>(null);
  const [activeChatUser, setActiveChatUser] = useState<UserProfile | null>(null);

  // Live & Party Room Minimize State (keeps room mounted & connected while navigating other screens)
  const [isAudioRoomMinimized, setIsAudioRoomMinimized] = useState(false);
  const [isLiveStreamMinimized, setIsLiveStreamMinimized] = useState(false);
  const [audioRoomMiniMeta, setAudioRoomMiniMeta] = useState({
    isSeated: false,
    isMicMuted: false,
    participantCount: 1,
    seatedCount: 1,
  });
  const [audioRoomExitSignal, setAudioRoomExitSignal] = useState(0);
  const [audioRoomToggleMicSignal, setAudioRoomToggleMicSignal] = useState(0);
  const [liveStreamExitSignal, setLiveStreamExitSignal] = useState(0);
  const handleAudioMiniStateChange = useCallback(
    (next: { isSeated: boolean; isMicMuted: boolean; participantCount: number; seatedCount: number }) => {
      setAudioRoomMiniMeta((prev) =>
        prev.isSeated === next.isSeated &&
        prev.isMicMuted === next.isMicMuted &&
        prev.participantCount === next.participantCount &&
        prev.seatedCount === next.seatedCount
          ? prev
          : next
      );
    },
    []
  );

  // Reels Pagination & Merged Feed State
  const [firestoreReels, setFirestoreReels] = useState<VideoItem[]>([]);
  const [legacyPostVideos, setLegacyPostVideos] = useState<VideoItem[]>([]);
  const [extraPagedReels, setExtraPagedReels] = useState<VideoItem[]>([]);
  const [reelsLastDoc, setReelsLastDoc] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMoreReels, setHasMoreReels] = useState(false);
  const [isLoadingMoreReels, setIsLoadingMoreReels] = useState(false);
  const previousAuthUidRef = useRef<string | null>(auth.currentUser?.uid || null);

  // User Blocking & Party Room Kick Moderation State (Real-time Firestore + Backend Sync)
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserRecord[]>([]);
  const [blockedByUserIds, setBlockedByUserIds] = useState<string[]>([]);
  const [activeRoomKicks, setActiveRoomKicks] = useState<RoomKickRecord[]>([]);
  const [appToast, setAppToast] = useState<string | null>(null);
  const appToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const walletSettingsRef = useRef(DEFAULT_WALLET_SETTINGS);

  // Universal Push Notifications State (Web Push VAPID + Android Local + WebSocket + Firestore)
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [activePushBanner, setActivePushBanner] = useState<PushNotificationPayload | null>(null);
  const notifSettingsRef = useRef<{
    masterEnabled: boolean;
    prefs: NotificationPreferences;
  }>({
    masterEnabled: true,
    prefs: DEFAULT_NOTIFICATION_PREFERENCES,
  });
  const seenPushBannerIdsRef = useRef<Set<string>>(new Set());
  const liveStreamsRef = useRef<LiveStream[]>([]);
  const partyRoomsRef = useRef<PartyRoom[]>([]);
  liveStreamsRef.current = liveStreams;
  partyRoomsRef.current = partyRooms;

  const showAppToast = (msg: string) => {
    setAppToast(msg);
    if (appToastTimerRef.current) clearTimeout(appToastTimerRef.current);
    appToastTimerRef.current = setTimeout(() => setAppToast(null), 3200);
  };

  const blockedUserIds = blockedUsers.map((b) => b.blockedUserId);
  const isBlockedByMe = (userId?: string | null) =>
    Boolean(userId && blockedUserIds.includes(userId));
  const isBlockedByTarget = (userId?: string | null) =>
    Boolean(userId && blockedByUserIds.includes(userId));
  const isBlockedRelationship = (userId?: string | null) =>
    isBlockedByMe(userId) || isBlockedByTarget(userId);

  const [myModerators, setMyModerators] = useState<HostModeratorRecord[]>([]);
  const [activeDeviceBan, setActiveDeviceBan] = useState<BannedDeviceRecord | null>(null);
  const [versionCheckResult, setVersionCheckResult] = useState<BackendVersionCheckResult | null>(null);
  const [isRecheckingVersion, setIsRecheckingVersion] = useState(false);
  const [dismissedOptionalVersionKey, setDismissedOptionalVersionKey] = useState<string>(() => {
    try {
      return sessionStorage.getItem('lenzo_dismissed_update_version') || '';
    } catch {
      return '';
    }
  });
  const lastVersionCheckAtRef = useRef<number>(0);
  const currentDeviceId = getOrCreateDeviceId();
  const [authenticatedUid, setAuthenticatedUid] = useState<string | null>(auth.currentUser?.uid || null);
  const [authenticatedEmail, setAuthenticatedEmail] = useState<string>(
    getFirebaseUserEmail(auth.currentUser)
  );
  const liveAuthEmail =
    getFirebaseUserEmail(auth.currentUser) ||
    authenticatedEmail ||
    currentUser.email ||
    '';
  const isAuthorizedAdmin = Boolean(
    (authenticatedUid || auth.currentUser?.uid) &&
    isAuthorizedAdminEmail(liveAuthEmail)
  );

  // Strict /admin URL route guard: ONLY the verified Super Admin may open /admin;
  // all other users are denied and redirected back to the normal app.
  useEffect(() => {
    if (!isAuthorizedAdmin && isAdminProgressionOpen) {
      setIsAdminProgressionOpen(false);
    }
    if (currentScreen === 'splash') return;

    const evaluateAdminRoute = () => {
      const path = (window.location.pathname || '').toLowerCase();
      const hash = (window.location.hash || '').toLowerCase();
      const wantsAdminRoute =
        path === '/admin' || path.startsWith('/admin/') || hash === '#/admin' || hash.startsWith('#/admin/');

      if (!wantsAdminRoute) return;

      if (isAuthorizedAdmin) {
        setIsAdminProgressionOpen(true);
      } else {
        setIsAdminProgressionOpen(false);
        try {
          window.history.replaceState({}, '', '/');
        } catch {
          // ignore history restrictions
        }
        showAppToast('Access denied: Super Admin authorization required.');
      }
    };

    evaluateAdminRoute();
    window.addEventListener('popstate', evaluateAdminRoute);
    return () => window.removeEventListener('popstate', evaluateAdminRoute);
  }, [currentScreen, isAuthorizedAdmin, isAdminProgressionOpen]);

  // Platform-aware version compatibility check (Android versionCode / Web semver separately).
  // Never blocks forward-compatible builds or temporarily unreachable backend states.
  const runVersionCompatibilityCheck = useCallback(async (force = false) => {
    const now = Date.now();
    if (!force && now - lastVersionCheckAtRef.current < 30_000) return;
    lastVersionCheckAtRef.current = now;
    if (force) setIsRecheckingVersion(true);
    try {
      const result = await checkBackendVersionCompatibility();
      setVersionCheckResult(result);
    } catch {
      // Transient backend unavailability must never cause an unhandled rejection
    } finally {
      if (force) setIsRecheckingVersion(false);
    }
  }, []);

  useEffect(() => {
    void runVersionCompatibilityCheck(true);
    const onResume = () => {
      if (document.visibilityState === 'visible') {
        void runVersionCompatibilityCheck(false);
      }
    };
    const onOnline = () => {
      void runVersionCompatibilityCheck(false);
    };
    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('online', onOnline);
    return () => {
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('online', onOnline);
    };
  }, [runVersionCompatibilityCheck]);

  // Subscribe to current user's blocked list, users who blocked current user, active party room kicks & lifetime moderators
  useEffect(() => {
    const uid = authenticatedUid;
    if (!uid) {
      setBlockedUsers([]);
      setBlockedByUserIds([]);
      setActiveRoomKicks([]);
      setMyModerators([]);
      return;
    }

    const unsubByMe = subscribeBlockedByMe(uid, (records) => {
      setBlockedUsers(records);
    });
    const unsubBlockedMe = subscribeBlockedMe(uid, (ids) => {
      setBlockedByUserIds(ids);
    });
    const unsubRoomKicks = subscribeMyActiveRoomKicks(uid, (kicks) => {
      setActiveRoomKicks(kicks);
    });
    const unsubMyMods = subscribeHostModerators(uid, (mods) => {
      setMyModerators(mods);
    });

    // Also react immediately to real-time WebSocket block/unblock push events
    const unsubWsBlocks = liveAndRoomService.addEventListener((event, payload) => {
      if (event === 'user:blocked_by' && payload?.blockerId) {
        setBlockedByUserIds((prev) =>
          prev.includes(payload.blockerId) ? prev : [...prev, payload.blockerId]
        );
      } else if (event === 'user:unblocked_by' && payload?.blockerId) {
        setBlockedByUserIds((prev) => prev.filter((id) => id !== payload.blockerId));
      }
    });

    return () => {
      unsubByMe();
      unsubBlockedMe();
      unsubRoomKicks();
      unsubMyMods();
      unsubWsBlocks();
    };
  }, [authenticatedUid]);

  // Universal Deep-Link Action Handler when user taps a Push Banner, Notification Center item, or OS Push
  const handleNotificationDeepAction = useCallback(
    (payload: {
      actionType?: NotificationActionType;
      targetId?: string;
      senderId?: string;
      type?: NotificationCategory;
    }) => {
      setIsNotificationsOpen(false);
      setActivePushBanner(null);

      const action = payload.actionType;
      const targetId = payload.targetId || '';
      const senderId = payload.senderId || '';

      if (action === 'open_chat' || (!action && payload.type === 'messages')) {
        setActiveLiveStream(null);
        setActiveAudioRoom(null);
        setCurrentScreen('messages');
        if (senderId && senderId !== currentUser.id) {
          profileService.getUserProfile(senderId).then((u) => {
            if (u) setActiveChatUser(u);
          }).catch(() => {});
        }
        return;
      }

      if (action === 'open_live') {
        const match = liveStreamsRef.current.find(
          (s) => s.id === targetId || (senderId && s.host.id === senderId)
        );
        if (match) {
          setActiveAudioRoom(null);
          setActiveLiveStream(match);
          setCurrentScreen('live_active');
        } else {
          setCurrentScreen('home');
        }
        return;
      }

      if (action === 'open_room') {
        const match = partyRoomsRef.current.find(
          (r) => r.id === targetId || (senderId && r.host.id === senderId)
        );
        if (match) {
          setActiveLiveStream(null);
          setActiveAudioRoom(match);
          setCurrentScreen('audio_room');
        } else {
          setCurrentScreen('rooms');
        }
        return;
      }

      if (action === 'open_wallet' || (!action && payload.type === 'wallet')) {
        setIsWalletOpen(true);
        return;
      }

      if (action === 'open_store') {
        setActiveLiveStream(null);
        setActiveAudioRoom(null);
        setCurrentScreen('store');
        return;
      }

      if (action === 'open_reels') {
        setActiveLiveStream(null);
        setActiveAudioRoom(null);
        setCurrentScreen('videos');
        return;
      }

      if (action === 'open_agency') {
        setActiveLiveStream(null);
        setActiveAudioRoom(null);
        setNavigatingProfileUser(null);
        setCurrentScreen('profile');
        return;
      }

      if (action === 'open_pk' || (!action && payload.type === 'pk')) {
        setIsPKModalOpen(true);
        return;
      }

      if (action === 'open_admin') {
        if (isAuthorizedAdmin) {
          setIsAdminProgressionOpen(true);
        } else {
          setIsNotificationsOpen(true);
        }
        return;
      }

      if (action === 'open_profile') {
        const lookupId = targetId || senderId;
        if (lookupId && lookupId !== currentUser.id) {
          profileService.getUserProfile(lookupId).then((u) => {
            if (u) {
              setActiveLiveStream(null);
              setActiveAudioRoom(null);
              setNavigatingProfileUser(u);
              setCurrentScreen('profile');
            }
          }).catch(() => {});
        } else {
          setActiveLiveStream(null);
          setActiveAudioRoom(null);
          setNavigatingProfileUser(null);
          setCurrentScreen('profile');
        }
        return;
      }

      if (action === 'open_notifications') {
        setIsNotificationsOpen(true);
        return;
      }

      setIsNotificationsOpen(true);
    },
    [currentUser.id, isAuthorizedAdmin]
  );

  // Unified Incoming Push Presenter (deduplicates Firestore + WebSocket + Broadcast + triggers OS alert & banner)
  const presentIncomingPush = useCallback((payload: PushNotificationPayload) => {
    if (!payload?.id || !payload.title) return;
    if (seenPushBannerIdsRef.current.has(payload.id)) return;
    seenPushBannerIdsRef.current.add(payload.id);
    if (seenPushBannerIdsRef.current.size > 200) {
      const oldest = seenPushBannerIdsRef.current.values().next().value;
      if (oldest) seenPushBannerIdsRef.current.delete(oldest);
    }

    const { masterEnabled, prefs } = notifSettingsRef.current;
    if (!isCategoryEnabledForUser(payload.type, masterEnabled, prefs)) {
      return;
    }

    // Suppress duplicate generic top gift banner while user is inside an active full-screen Party Room or Live Stream
    // because the room's own Gift Animation + Layer 5 Banner already displays it cleanly once.
    if (payload.type === 'gifts' && isInActiveBroadcastRef.current) {
      return;
    }

    setActivePushBanner(payload);
    void deliverOsDeviceNotification(payload, prefs);
  }, []);

  // Real-Time Push Notification Subscriptions (Firestore + Settings + WebSocket + Global Broadcasts + Device Push)
  useEffect(() => {
    const uid = authenticatedUid;
    if (!uid) {
      setNotifications([]);
      return;
    }

    // Keep user's push notification category preferences synced in real time
    const unsubSettings = subscribeUserSettings(uid, (settings) => {
      notifSettingsRef.current = {
        masterEnabled: settings.notificationsEnabled !== false,
        prefs: settings.notificationPreferences || DEFAULT_NOTIFICATION_PREFERENCES,
      };
    });

    // On Native Android 13+ / iOS Play Store builds, prompt for OS notification permission automatically
    // on launch/sign-in so heads-up banners & FCM background push work immediately like other apps.
    // On Web browsers, keep silent registration until user taps Enable.
    const shouldPromptNativePush = Capacitor.isNativePlatform();
    void registerDeviceForPushNotifications({ requestPermission: shouldPromptNativePush }).catch(() => {});

    // 1. Live Firestore Notification Center subscription
    const unsubNotifs = subscribeRealTimeNotifications(uid, (items, newlyAdded) => {
      setNotifications(items);
      if (newlyAdded.length > 0) {
        const newest = newlyAdded[0];
        presentIncomingPush({
          id: newest.id,
          type: normalizeNotificationCategory(newest.type),
          title: newest.title,
          message: newest.message,
          avatar: newest.avatar,
          senderId: newest.senderId,
          senderName: newest.senderName,
          actionType: newest.actionType,
          targetId: newest.targetId,
          actionUrl: newest.actionUrl,
          priority: newest.priority || 'normal',
          createdAtMs: newest.createdAtMs || Date.now(),
        });
      }
    });

    // 2. Live Admin Global Push Announcements (Firestore)
    const unsubGlobal = subscribeGlobalPushAnnouncements((announcement) => {
      presentIncomingPush(announcement);
    });

    // 3. Real-Time Backend WebSocket Push Events
    const unsubWsPush = liveAndRoomService.addEventListener((event, payload) => {
      if ((event === 'push:notification' || event === 'push:broadcast') && payload) {
        presentIncomingPush({
          id: String(payload.id || `ws_${Date.now()}`),
          type: normalizeNotificationCategory(payload.type || payload.category || 'system'),
          title: String(payload.title || 'Lenzo Party Live'),
          message: String(payload.message || ''),
          avatar: typeof payload.avatar === 'string' ? payload.avatar : undefined,
          senderId: typeof payload.senderId === 'string' ? payload.senderId : undefined,
          senderName: typeof payload.senderName === 'string' ? payload.senderName : undefined,
          actionType: payload.actionType as NotificationActionType | undefined,
          targetId: typeof payload.targetId === 'string' ? payload.targetId : undefined,
          actionUrl: typeof payload.actionUrl === 'string' ? payload.actionUrl : undefined,
          priority:
            payload.priority === 'urgent' || payload.priority === 'high'
              ? payload.priority
              : 'normal',
          createdAtMs: Number(payload.createdAtMs || Date.now()),
        });
      }
    });

    return () => {
      unsubSettings();
      unsubNotifs();
      unsubGlobal();
      unsubWsPush();
    };
  }, [authenticatedUid, presentIncomingPush]);

  // Listen for OS Push Notification Taps (Service Worker postMessage + Native Android LocalNotifications + URL params)
  useEffect(() => {
    const unbind = bindNotificationClickListener((payload) => {
      handleNotificationDeepAction(payload);
    });

    if (typeof window !== 'undefined' && window.location.search) {
      try {
        const params = new URLSearchParams(window.location.search);
        const pushAction = params.get('pushAction') as NotificationActionType | null;
        if (pushAction) {
          handleNotificationDeepAction({
            actionType: pushAction,
            targetId: params.get('targetId') || undefined,
            senderId: params.get('senderId') || undefined,
          });
          params.delete('pushAction');
          params.delete('targetId');
          params.delete('senderId');
          const cleanSearch = params.toString();
          window.history.replaceState(
            {},
            '',
            `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}`
          );
        }
      } catch {
        // ignore URL parse error
      }
    }

    return () => unbind();
  }, [handleNotificationDeepAction]);

  // Real-time ejection if the host of an active live stream or party room blocks the current user
  useEffect(() => {
    if (
      activeLiveStream &&
      activeLiveStream.host.id !== currentUser.id &&
      blockedByUserIds.includes(activeLiveStream.host.id)
    ) {
      setActiveLiveStream(null);
      setActivePKSession(null);
      setCurrentScreen('home');
      showAppToast('You can no longer view or interact with this live stream.');
    }
  }, [activeLiveStream, blockedByUserIds, currentUser.id]);

  useEffect(() => {
    if (
      activeAudioRoom &&
      activeAudioRoom.host.id !== currentUser.id &&
      blockedByUserIds.includes(activeAudioRoom.host.id)
    ) {
      setActiveAudioRoom(null);
      setCurrentScreen('rooms');
      showAppToast('You have been blocked by this host and cannot access their party room.');
    }
  }, [activeAudioRoom, blockedByUserIds, currentUser.id]);

  // Real-time ejection if the host kicks the current user from an active party room
  useEffect(() => {
    if (!activeAudioRoom || activeAudioRoom.host.id === currentUser.id) return;
    const activeKick = getActiveKickForRoom(
      activeRoomKicks,
      activeAudioRoom.id,
      activeAudioRoom.host.id
    );
    if (activeKick) {
      setActiveAudioRoom(null);
      setCurrentScreen('rooms');
      showAppToast(
        activeKick.durationType === 'session'
          ? 'You were kicked from this party stream and cannot re-enter this session.'
          : `You were kicked from this party room (${formatRemainingKickTime(activeKick)}).`
      );
    }
  }, [activeAudioRoom, activeRoomKicks, currentUser.id]);

  const handleBlockUser = async (target: UserProfile) => {
    if (!target?.id || target.id === currentUser.id) return;
    const res = await blockUser({
      blockerId: currentUser.id,
      targetUser: target,
    });
    if (res.record) {
      const record = res.record;
      setBlockedUsers((prev) => [
        record,
        ...prev.filter((item) => item.blockedUserId !== target.id),
      ]);
    }
    // Clear follow flags locally when blocking
    setViewingProfileUser((prev) =>
      prev && prev.id === target.id ? { ...prev, isFollowing: false } : prev
    );
    setNavigatingProfileUser((prev) =>
      prev && prev.id === target.id ? { ...prev, isFollowing: false } : prev
    );
    setLiveStreams((prev) =>
      prev.map((s) =>
        s.host.id === target.id ? { ...s, host: { ...s.host, isFollowing: false } } : s
      )
    );
    showAppToast(`Blocked ${target.name}. They can no longer interact with your streams, rooms, or messages.`);
  };

  const handleUnblockUser = async (targetUserId: string, targetName?: string) => {
    if (!targetUserId) return;
    await unblockUser({
      blockerId: currentUser.id,
      targetUserId,
    });
    setBlockedUsers((prev) => prev.filter((item) => item.blockedUserId !== targetUserId));
    showAppToast(`Unblocked ${targetName || 'user'}.`);
  };

  const handleRemoveModerator = async (moderatorUserId: string, moderatorName?: string) => {
    if (!moderatorUserId || !currentUser?.id) return;
    const res = await removeHostModerator({
      hostId: currentUser.id,
      moderatorUserId,
    });
    if (res.success) {
      setMyModerators((prev) => prev.filter((m) => m.moderatorUserId !== moderatorUserId));
      showAppToast(`Removed ${moderatorName || 'user'} from your Moderators.`);
    }
  };

  // PK Battle Real-Time States
  const [isPKInviteModalOpen, setIsPKInviteModalOpen] = useState(false);
  const [activePKSession, setActivePKSession] = useState<PKMatchSession | null>(null);
  const [incomingPKInvite, setIncomingPKInvite] = useState<PKMatchInvitation | null>(null);
  const [pkWinnerSession, setPkWinnerSession] = useState<PKMatchSession | null>(null);

  // Active Live Gift Animation Event (strictly room/stream scoped & cleared immediately on finish/exit)
  const [activeGiftCelebration, setActiveGiftCelebration] = useState<GiftCelebrationEvent | null>(null);
  const isInActiveBroadcastRef = useRef<boolean>(false);

  const handleGiftCelebrationFinished = useCallback((eventId: string) => {
    setActiveGiftCelebration((curr) => (curr?.id === eventId ? null : curr));
  }, []);

  const handleDismissPushBanner = useCallback(() => {
    setActivePushBanner(null);
  }, []);

  // Deep-linking URL parameter & Android App Link listener (/u/:username, ?u=, ?user=)
  useEffect(() => {
    const handleDeepLinkUrl = (rawUrl: string) => {
      try {
        const parsed = new URL(rawUrl, 'https://lenzoparty.com');
        const pathMatch = parsed.pathname.match(/^\/u\/([^/?#]+)/i);
        const usernameParam = parsed.searchParams.get('u') || (pathMatch ? decodeURIComponent(pathMatch[1]) : null);
        const userParam = parsed.searchParams.get('profile') || parsed.searchParams.get('user');

        if (usernameParam || userParam) {
          const cleanUsername = usernameParam ? `@${usernameParam.replace(/^@/, '')}`.toLowerCase() : null;
          const isSelf =
            (cleanUsername && currentUser.username?.toLowerCase() === cleanUsername) ||
            (userParam && (currentUser.id === userParam || currentUser.displayId === userParam));

          if (isSelf) {
            setNavigatingProfileUser(null);
            setCurrentScreen('profile');
          } else {
            profileService.getUserProfile(userParam || usernameParam!).then((p) => {
              if (p) {
                setNavigatingProfileUser(p);
                setCurrentScreen('profile');
              }
            });
          }
        }
      } catch (e) {
        console.warn('Deep link error:', e);
      }
    };

    if (typeof window !== 'undefined' && (window.location.search || window.location.pathname.startsWith('/u/'))) {
      handleDeepLinkUrl(window.location.href);
    }

    const unregisterUrl = androidBridge.registerUrlOpenHandler(handleDeepLinkUrl);
    return () => unregisterUrl();
  }, []);

  // Real-time PK Event Subscriptions & Sync
  useEffect(() => {
    pkService.setCurrentUser(currentUser.id);

    const unsubscribe = pkService.addEventListener((event, payload) => {
      if (event === 'pk:invite_received' && payload) {
        setIncomingPKInvite(payload);
      } else if (event === 'pk:match_started' && payload?.session) {
        const sess = payload.session as PKMatchSession;
        const h1Id = sess.host1?.user?.id;
        const h2Id = sess.host2?.user?.id;
        const isParticipatingHost = Boolean(
          currentUser.id && (currentUser.id === h1Id || currentUser.id === h2Id)
        );
        const curLive = activeLiveStreamRef.current;
        const isWatchingPKHostLive = Boolean(
          curLive &&
            currentScreenRef.current === 'live_active' &&
            (curLive.host?.id === h1Id || curLive.host?.id === h2Id)
        );
        // CRITICAL: NEVER hijack users seated inside a Party Room or browsing other screens into a Live Broadcast!
        if (isParticipatingHost || isWatchingPKHostLive) {
          setActivePKSession(sess);
          setIsPKInviteModalOpen(false);
          setIsPKModalOpen(false);
          setIncomingPKInvite(null);
          if (isParticipatingHost && !activeAudioRoomRef.current) {
            setCurrentScreen('live_active');
          }
        }
      } else if (event === 'pk:match_ended' && payload?.session) {
        setPkWinnerSession(payload.session);
        setActivePKSession(null);
        if (payload.session.winnerId) {
          const isWinner = payload.session.winnerId === currentUser.id;
          const isDraw = payload.session.winnerId === 'draw';
          const opponent = payload.session.host1.user.id === currentUser.id ? payload.session.host2.user : payload.session.host1.user;
          const myHost = payload.session.host1.user.id === currentUser.id ? payload.session.host1 : payload.session.host2;
          const opponentHost = payload.session.host1.user.id === currentUser.id ? payload.session.host2 : payload.session.host1;

          pkService.saveMatchHistoryLocally(currentUser.id, {
            id: `hist_${Date.now()}`,
            matchId: payload.session.id,
            date: 'Just now',
            durationSeconds: 300,
            opponent: {
              id: opponent.id,
              name: opponent.name,
              username: opponent.username || '@' + opponent.name.toLowerCase().replace(/\s+/g, ''),
              avatar: opponent.avatar,
              level: typeof opponent.level === 'number' ? opponent.level : 0
            },
            myScore: myHost.score,
            opponentScore: opponentHost.score,
            result: isWinner ? 'win' : isDraw ? 'draw' : 'loss',
            giftsReceived: myHost.giftsReceivedCount,
            likesReceived: myHost.likes,
            coinsEarned: myHost.giftsCoinValue
          });
        }
      } else if (event === 'pk:match_cancelled' && payload?.session) {
        setPkWinnerSession(payload.session);
        setActivePKSession(null);
      } else if (event === 'pk:sync_state' && payload?.session) {
        setActivePKSession(payload.session);
      }
    });

    return () => unsubscribe();
  }, [currentUser.id]);

  const handleAcceptPKInvite = async (invite: PKMatchInvitation) => {
    try {
      const res = await pkService.respondPKInvite(invite.id, true, currentUser.id);
      if (res.session) {
        setActivePKSession(res.session);
        setIncomingPKInvite(null);
        setCurrentScreen('live_active');
      }
    } catch (e) {
      console.error('Error accepting PK invite:', e);
    }
  };

  const handleDeclinePKInvite = async (invite: PKMatchInvitation) => {
    try {
      await pkService.respondPKInvite(invite.id, false, currentUser.id);
      setIncomingPKInvite(null);
    } catch (e) {
      setIncomingPKInvite(null);
    }
  };

  const handleForfeitPK = async () => {
    if (!activePKSession) return;
    try {
      await pkService.forfeitMatch(activePKSession.id, currentUser.id);
    } catch (e) {
      console.error('Error forfeiting PK match:', e);
    }
  };

  const handleOpenPKFromNav = () => {
    if (activeLiveStream) {
      // Only the actual host who started this live stream can initiate a PK invitation
      if (currentUser.id === activeLiveStream.host.id) {
        setIsPKInviteModalOpen(true);
        setCurrentScreen('live_active');
      } else {
        // Ordinary viewer cannot send PK invitations on behalf of host
        console.warn('Only the live broadcast host can initiate a PK battle.');
      }
    } else {
      // If user has their own live stream, open it; otherwise navigate to Create Live
      const myStream = liveStreams.find((s) => s.host.id === currentUser.id);
      if (myStream) {
        setActiveLiveStream(myStream);
        setIsPKInviteModalOpen(true);
        setCurrentScreen('live_active');
      } else {
        setCurrentScreen('create_live');
      }
    }
  };

  // Android Native Lifecycle & Hardware Back Button Integration
  useEffect(() => {
    androidBridge.initAndroidIntegration(() => {
      console.log('[Android] Application exit requested');
    });

    const unregisterBack = androidBridge.registerBackHandler(() => {
      // 1. Close open sheets & modals first
      if (showSecurePasswordModal) {
        if (authenticatedUid) dismissedPasswordPromptUidsRef.current.add(authenticatedUid);
        setShowSecurePasswordModal(false);
        return true;
      }
      if (levelUpData) { setLevelUpData(null); return true; }
      if (pkWinnerSession) { setPkWinnerSession(null); return true; }
      if (isGiftShopOpen) { setIsGiftShopOpen(false); return true; }
      if (isWalletOpen) { setIsWalletOpen(false); return true; }
      if (isLevelVIPOpen) { setIsLevelVIPOpen(false); return true; }
      if (isVIPOpen) { setIsVIPOpen(false); return true; }
      if (isSearchOpen) { setIsSearchOpen(false); return true; }
      if (isNotificationsOpen) { setIsNotificationsOpen(false); return true; }
      if (isPKModalOpen) { setIsPKModalOpen(false); return true; }
      if (isPKInviteModalOpen) { setIsPKInviteModalOpen(false); return true; }
      if (isMicSelectionOpen) { setIsMicSelectionOpen(false); return true; }
      if (isVideoSourceModalOpen) { setIsVideoSourceModalOpen(false); return true; }
      if (isCameraRecorderOpen) { setIsCameraRecorderOpen(false); return true; }
      if (viewingProfileUser) { setViewingProfileUser(null); return true; }
      if (activeChatUser) { setActiveChatUser(null); return true; }

      // 2. Return from active broadcast to list
      if (currentScreen === 'live_active') {
        setActiveLiveStream(null);
        setCurrentScreen('home');
        return true;
      }
      if (currentScreen === 'audio_room') {
        setActiveAudioRoom(null);
        setCurrentScreen('rooms');
        return true;
      }

      // 3. Navigate back to Home from child screens
      if ([
        'profile',
        'settings',
        'upload_video',
        'create_live',
        'create_room',
        'rankings',
        'messages',
        'chat',
        'inbox',
        'videos',
        'rooms',
        'party',
        'store',
      ].includes(currentScreen)) {
        setCurrentScreen('home');
        return true;
      }

      return false;
    });

    return () => unregisterBack();
  }, [
    showSecurePasswordModal, authenticatedUid, levelUpData, pkWinnerSession, isGiftShopOpen, isWalletOpen, isLevelVIPOpen, isVIPOpen,
    isSearchOpen, isNotificationsOpen, isPKModalOpen, isPKInviteModalOpen, isMicSelectionOpen,
    isVideoSourceModalOpen, isCameraRecorderOpen, viewingProfileUser, activeChatUser, currentScreen
  ]);

  const maybePromptGooglePasswordLink = useCallback(
    (firebaseUser: typeof auth.currentUser, profile?: UserProfile | null) => {
      if (
        firebaseUser &&
        !dismissedPasswordPromptUidsRef.current.has(firebaseUser.uid) &&
        needsGooglePasswordRegistration(firebaseUser, profile)
      ) {
        setShowSecurePasswordModal(true);
      } else {
        setShowSecurePasswordModal(false);
      }
    },
    []
  );

  // Firebase Persistent Authentication Session Listener & Strict Multi-Account State Isolation
  const resetUserScopedTransientState = () => {
    setShowSecurePasswordModal(false);
    setBlockedUsers([]);
    setBlockedByUserIds([]);
    setConversations([]);
    setActiveLiveStream(null);
    setActiveAudioRoom(null);
    setActivePKSession(null);
    setIncomingPKInvite(null);
    setPkWinnerSession(null);
    setViewingProfileUser(null);
    setNavigatingProfileUser(null);
    setActiveChatUser(null);
    setLevelUpData(null);
    setExtraPagedReels([]);
    setReelsLastDoc(null);
    setHasMoreReels(false);
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      const nextUid = firebaseUser ? firebaseUser.uid : null;
      if (previousAuthUidRef.current !== nextUid) {
        // Strict isolation: clear all transient state from the previous UID before attaching the next UID
        resetUserScopedTransientState();
        previousAuthUidRef.current = nextUid;
      }

      setAuthenticatedUid(nextUid);
      setAuthenticatedEmail(getFirebaseUserEmail(firebaseUser));
      if (firebaseUser) {
        liveAndRoomService.setCurrentUser(firebaseUser.uid);
        setAuthScreenMode('login');
        setAuthPrefillEmail(undefined);
        setCurrentScreen((prev) => (prev === 'auth' ? 'home' : prev));
        try {
          const profile = await fetchCurrentFirestoreProfile(firebaseUser.uid);
          if (profile) {
            setCurrentUser(profile);
            saveStoredUserProfile(profile);
            const isGoogleProvider = firebaseUser.providerData.some((p) => p.providerId === 'google.com');
            rememberAuthenticatedAccount(profile, isGoogleProvider ? 'google' : 'password');
            liveAndRoomService.syncUser(profile);
            maybePromptGooglePasswordLink(firebaseUser, profile);
          } else {
            maybePromptGooglePasswordLink(firebaseUser, null);
          }
        } catch (e) {
          console.warn('[Firebase Auth] Profile sync notice:', e);
        }
      } else {
        setShowSecurePasswordModal(false);
        liveAndRoomService.setCurrentUser(null);
      }
    });

    return () => unsubscribe();
  }, [maybePromptGooglePasswordLink]);

  // Real-Time Backend Discovery & WebSocket Broadcast Sync
  useEffect(() => {
    let active = true;
    const dedupeLiveStreamsByHost = (items: LiveStream[]): LiveStream[] => {
      const sorted = [...items]
        .filter((s) => s?.id && !endedLiveIdsRef.current.has(s.id) && s.isLive !== false)
        .sort((a, b) => (b.startTime || 0) - (a.startTime || 0));
      const byHost = new Map<string, LiveStream>();
      for (const s of sorted) {
        const hostKey = s.host?.id || s.id;
        if (!byHost.has(hostKey)) {
          byHost.set(hostKey, s);
        }
      }
      return Array.from(byHost.values()).sort(
        (a, b) => (b.numericViewers || 0) - (a.numericViewers || 0) || (b.startTime || 0) - (a.startTime || 0)
      );
    };

    const isStreamActivelyLive = (s?: LiveStream | null): boolean =>
      Boolean(
        s &&
          s.id &&
          s.isLive === true &&
          s.status !== 'closed' &&
          s.status !== 'empty' &&
          s.hostPresent !== false
      );

    const upsertStream = (incoming: LiveStream) => {
      if (!incoming?.id || endedLiveIdsRef.current.has(incoming.id)) return;
      if (!isStreamActivelyLive(incoming)) {
        backendLiveIdsRef.current.delete(incoming.id);
        setLiveStreams((prev) => prev.filter((s) => s.id !== incoming.id));
        return;
      }
      backendLiveIdsRef.current.add(incoming.id);
      setLiveStreams((prev) => {
        const merged = prev.some((s) => s.id === incoming.id)
          ? prev.map((s) => (s.id === incoming.id ? { ...s, ...incoming } : s))
          : [incoming, ...prev];
        return dedupeLiveStreamsByHost(merged.filter(isStreamActivelyLive));
      });
      setActiveLiveStream((prev) => (prev && prev.id === incoming.id ? { ...prev, ...incoming } : prev));
    };

    const dedupePartyRoomsByHost = (items: PartyRoom[]): PartyRoom[] => {
      const now = Date.now();
      const sorted = [...items]
        .filter((r) => {
          if (!r?.id || endedRoomIdsRef.current.has(r.id) || r.status === 'closed') return false;
          if (r.status === 'empty' && typeof r.closesAt === 'number' && r.closesAt <= now) return false;
          const lastBeat = r.hostLastSeen || r.updatedAt || r.startTime || 0;
          if (lastBeat > 0 && now - lastBeat >= EMPTY_ROOM_CLEANUP_MS) return false;
          return true;
        })
        .sort(
          (a, b) =>
            (b.hostLastSeen || b.updatedAt || b.startTime || 0) -
              (a.hostLastSeen || a.updatedAt || a.startTime || 0) ||
            (b.startTime || 0) - (a.startTime || 0)
        );
      const byHost = new Map<string, PartyRoom>();
      for (const r of sorted) {
        const hostKey = r.host?.id || r.id;
        if (!byHost.has(hostKey)) {
          byHost.set(hostKey, enforcePartyRoomSeatPolicy(r));
        }
      }
      return Array.from(byHost.values()).sort((a, b) => (b.startTime || 0) - (a.startTime || 0));
    };

    const upsertRoom = (rawIncoming: PartyRoom) => {
      if (!rawIncoming?.id || endedRoomIdsRef.current.has(rawIncoming.id)) return;
      const incoming = enforcePartyRoomSeatPolicy(rawIncoming);
      if (incoming.status === 'closed') {
        backendRoomIdsRef.current.delete(incoming.id);
        setPartyRooms((prev) => prev.filter((r) => r.id !== incoming.id));
        return;
      }
      backendRoomIdsRef.current.add(incoming.id);
      setPartyRooms((prev) => {
        const exists = prev.some((r) => r.id === incoming.id);
        const updated = exists
          ? prev.map((r) => (r.id === incoming.id ? enforcePartyRoomSeatPolicy({ ...r, ...incoming }) : r))
          : [incoming, ...prev];
        return dedupePartyRoomsByHost(updated);
      });
      setActiveAudioRoom((prev) => {
        if (!prev || prev.id !== incoming.id) return prev;
        // CRITICAL: Never let a stale/empty Express directory snapshot overwrite seated occupants in activeAudioRoom!
        const prevSeats = Array.isArray(prev.seats) ? prev.seats : [];
        const incSeats = Array.isArray(incoming.seats) ? incoming.seats : [];
        const prevOccupied = prevSeats.filter(Boolean).length;
        const incOccupied = incSeats.filter(Boolean).length;
        const preservedSeats =
          prevOccupied > incOccupied && prevOccupied > 0 ? prevSeats : incoming.seats;
        return enforcePartyRoomSeatPolicy({
          ...prev,
          ...incoming,
          seats: preservedSeats,
        });
      });
    };

    const loadRealtimeBackendState = async () => {
      try {
        const [streams, rooms, rankings] = await Promise.all([
          liveAndRoomService.fetchActiveStreams(),
          liveAndRoomService.fetchActiveRooms(),
          liveAndRoomService.fetchTopBroadcasters(),
        ]);
        if (!active) return;

        backendLiveIdsRef.current = new Set(streams.map((s) => s.id));
        backendRoomIdsRef.current = new Set(rooms.map((r) => r.id));

        setLiveStreams((prev) => {
          const mergedMap = new Map<string, LiveStream>();
          prev.forEach((s) => {
            if (!endedLiveIdsRef.current.has(s.id)) mergedMap.set(s.id, s);
          });
          streams.forEach((s) => {
            if (!endedLiveIdsRef.current.has(s.id)) mergedMap.set(s.id, s);
          });
          return dedupeLiveStreamsByHost(Array.from(mergedMap.values()));
        });

        setPartyRooms((prev) => {
          const mergedMap = new Map<string, PartyRoom>();
          prev.forEach((r) => {
            if (!endedRoomIdsRef.current.has(r.id)) mergedMap.set(r.id, enforcePartyRoomSeatPolicy(r));
          });
          rooms.forEach((r) => {
            if (!endedRoomIdsRef.current.has(r.id)) mergedMap.set(r.id, enforcePartyRoomSeatPolicy(r));
          });
          return dedupePartyRoomsByHost(Array.from(mergedMap.values()));
        });

        setTopBroadcasters(rankings.broadcasters);
      } catch {
        // Recover gracefully on next WebSocket sync or manual refresh
      }
    };

    void loadRealtimeBackendState();
    const directorySyncInterval = setInterval(() => {
      if (active) {
        void loadRealtimeBackendState();
      }
    }, 20000);
    const handleDirectoryOnline = () => {
      if (active) {
        void loadRealtimeBackendState();
      }
    };
    window.addEventListener('online', handleDirectoryOnline);

    const unsubRealtime = liveAndRoomService.addEventListener((event, payload) => {
      if (event === 'live:directory_updated' && payload) {
        if (payload.action === 'ended' && payload.streamId) {
          endedLiveIdsRef.current.add(payload.streamId);
          backendLiveIdsRef.current.delete(payload.streamId);
          setLiveStreams((prev) => prev.filter((s) => s.id !== payload.streamId));
          if (activeLiveStreamRef.current?.id === payload.streamId) {
            setActiveLiveStream(null);
            setActivePKSession(null);
            if (currentScreenRef.current === 'live_active') {
              setCurrentScreen('home');
            }
          }
          liveAndRoomService.fetchTopBroadcasters().then((res) => {
            if (active) setTopBroadcasters(res.broadcasters);
          }).catch(() => {});
        } else if (payload.stream) {
          endedLiveIdsRef.current.delete(payload.stream.id);
          upsertStream(payload.stream as LiveStream);
          if (payload.action === 'started') {
            liveAndRoomService.fetchTopBroadcasters().then((res) => {
              if (active) setTopBroadcasters(res.broadcasters);
            }).catch(() => {});
          }
        }
      } else if (event === 'live:ended' && payload?.streamId) {
        endedLiveIdsRef.current.add(payload.streamId);
        backendLiveIdsRef.current.delete(payload.streamId);
        setLiveStreams((prev) => prev.filter((s) => s.id !== payload.streamId));
        if (activeLiveStreamRef.current?.id === payload.streamId) {
          setActiveLiveStream(null);
          setActivePKSession(null);
          if (currentScreenRef.current === 'live_active') {
            setCurrentScreen('home');
          }
        }
        liveAndRoomService.fetchTopBroadcasters().then((res) => {
          if (active) setTopBroadcasters(res.broadcasters);
        }).catch(() => {});
      } else if (
        (event === 'live:empty_countdown_started' || event === 'live:reactivated' || event === 'live:host_left') &&
        payload?.stream
      ) {
        upsertStream(payload.stream as LiveStream);
      } else if (
        (event === 'live:viewer_count_updated' || event === 'live:viewer_joined' || event === 'live:viewer_left') &&
        payload?.streamId
      ) {
        if (payload.stream) {
          upsertStream(payload.stream as LiveStream);
        } else {
          setLiveStreams((prev) =>
            prev.map((s) =>
              s.id === payload.streamId
                ? {
                    ...s,
                    numericViewers: payload.numericViewers ?? s.numericViewers,
                    viewerCount: payload.viewerCount ?? String(payload.numericViewers ?? s.numericViewers),
                  }
                : s
            )
          );
        }
      } else if ((event === 'live:like' || event === 'live:heart') && payload?.streamId) {
        setLiveStreams((prev) =>
          prev.map((s) =>
            s.id === payload.streamId && typeof payload.likesCount === 'number'
              ? { ...s, likesCount: payload.likesCount }
              : s
          )
        );
      } else if (event === 'room:directory_updated' && payload) {
        if (payload.action === 'ended' && payload.roomId) {
          endedRoomIdsRef.current.add(payload.roomId);
          backendRoomIdsRef.current.delete(payload.roomId);
          setPartyRooms((prev) => prev.filter((r) => r.id !== payload.roomId));
          if (activeAudioRoomRef.current?.id === payload.roomId) {
            setActiveAudioRoom(null);
            if (currentScreenRef.current === 'audio_room') {
              setCurrentScreen('rooms');
            }
          }
        } else if (payload.room) {
          endedRoomIdsRef.current.delete(payload.room.id);
          upsertRoom(payload.room as PartyRoom);
        }
      } else if (event === 'room:closed' && payload?.roomId) {
        endedRoomIdsRef.current.add(payload.roomId);
        backendRoomIdsRef.current.delete(payload.roomId);
        setPartyRooms((prev) => prev.filter((r) => r.id !== payload.roomId));
        if (activeAudioRoomRef.current?.id === payload.roomId) {
          setActiveAudioRoom(null);
          if (currentScreenRef.current === 'audio_room') {
            setCurrentScreen('rooms');
          }
        }
      } else if (
        (event === 'room:updated' ||
          event === 'room:state_updated' ||
          event === 'room:participant_joined' ||
          event === 'room:participant_left' ||
          event === 'room:seat_occupied' ||
          event === 'room:seat_vacated' ||
          event === 'room:empty_countdown_started' ||
          event === 'room:reactivated') &&
        payload?.room
      ) {
        upsertRoom(payload.room as PartyRoom);
      } else if (event === 'room:seat_muted' && payload?.roomId && Array.isArray(payload.mutedSeatIndices)) {
        setPartyRooms((prev) =>
          prev.map((r) =>
            r.id === payload.roomId ? { ...r, mutedSeatIndices: payload.mutedSeatIndices } : r
          )
        );
        setActiveAudioRoom((prev) =>
          prev && prev.id === payload.roomId
            ? { ...prev, mutedSeatIndices: payload.mutedSeatIndices }
            : prev
        );
      } else if (event === 'room:room_invited' && payload?.roomId) {
        setActivePushBanner({
          id: payload.id || `room_inv_${Date.now()}`,
          type: 'rooms',
          title: 'Party Room Invitation',
          message: `${payload.fromHost?.name || 'Host'} invited you to join "${payload.roomTitle || 'Party Room'}"`,
          avatar: payload.fromHost?.avatar || '',
          senderId: payload.fromHost?.id,
          senderName: payload.fromHost?.name,
          actionType: 'open_room',
          targetId: payload.roomId,
          priority: 'high',
          createdAtMs: Date.now(),
        });
      }
    });

    // Lightweight client safety sweep: hide explicitly closed rooms or truly abandoned orphaned Firestore docs
    // CRITICAL: Never drop active rooms confirmed by the backend (backendRoomIdsRef) and never permanently
    // blacklist a room into endedRoomIdsRef from a stale timestamp guess!
    const ORPHAN_FIRESTORE_STALE_MS = 15 * 60 * 1000;
    const expirySweep = setInterval(() => {
      const now = Date.now();
      setPartyRooms((prev) => {
        const filtered = prev.filter((r) => {
          if (r.status === 'closed') {
            endedRoomIdsRef.current.add(r.id);
            backendRoomIdsRef.current.delete(r.id);
            return false;
          }
          if (backendRoomIdsRef.current.has(r.id)) {
            return true;
          }
          const lastBeat = r.hostLastSeen || r.updatedAt || r.startTime || 0;
          if (lastBeat > 0 && now - lastBeat >= ORPHAN_FIRESTORE_STALE_MS) {
            return false;
          }
          return true;
        });
        return filtered.length === prev.length ? prev : filtered;
      });
      setLiveStreams((prev) => {
        const filtered = prev.filter((s) => {
          if (s.status === 'empty') {
            return true;
          }
          if (s.status === 'closed' || s.isLive !== true || s.hostPresent === false) {
            endedLiveIdsRef.current.add(s.id);
            backendLiveIdsRef.current.delete(s.id);
            return false;
          }
          if (backendLiveIdsRef.current.has(s.id)) {
            return true;
          }
          const lastBeat = s.hostLastSeen || s.updatedAt || s.startTime || 0;
          if (lastBeat > 0 && now - lastBeat >= ORPHAN_FIRESTORE_STALE_MS) {
            return false;
          }
          return true;
        });
        return filtered.length === prev.length ? prev : filtered;
      });
    }, 3000);

    return () => {
      active = false;
      clearInterval(directorySyncInterval);
      window.removeEventListener('online', handleDirectoryOnline);
      clearInterval(expirySweep);
      unsubRealtime();
    };
  }, [refreshTick]);

  // Real-time Cloud Firestore Subscriptions for User Profile, Wallet, Earnings, Level, Live Streams, Rooms & Videos
  // Attached only when user is authenticated (conforming to Firebase security guidelines)
  useEffect(() => {
    if (!authenticatedUid) return;

    let walletAuthoritativeLoaded = false;
    let levelAuthoritativeLoaded = false;

    const unsubUserDoc = onSnapshot(
      doc(db, 'users', authenticatedUid),
      (snap) => {
        if (snap.exists()) {
          const mapped = mapFirestoreUserToProfile(snap.data() as FirestoreUserData, auth.currentUser);
          const resolvedEmail = getFirebaseUserEmail(auth.currentUser) || mapped.email || '';
          if (resolvedEmail) {
            setAuthenticatedEmail((prev) => (prev === resolvedEmail ? prev : resolvedEmail));
          }
          setCurrentUser((prev) => {
            const merged = {
              ...prev,
              ...mapped,
              // Never allow a lagging users/{uid} snapshot to clobber authoritative wallets/{uid} or user_levels/{uid}
              ...(walletAuthoritativeLoaded ? { coins: prev.coins } : {}),
              ...(levelAuthoritativeLoaded
                ? {
                    level: prev.level,
                    totalQualifyingCoinsSpent: prev.totalQualifyingCoinsSpent,
                  }
                : {}),
              email: resolvedEmail || prev.email,
              isAdmin: isAuthorizedAdminEmail(resolvedEmail),
            };
            saveStoredUserProfile(merged);
            return merged;
          });
        }
      },
      (err) => {
        console.warn('[Firestore] User profile listener notice:', err);
      }
    );

    const unsubDeviceBan = subscribeDeviceBanStatus(currentDeviceId, (banRecord) => {
      setActiveDeviceBan(banRecord);
    });

    const unsubWallet = subscribeUserWallet(authenticatedUid, (wallet) => {
      walletAuthoritativeLoaded = true;
      setCurrentUser((prev) => {
        if (prev.coins === wallet.walletPurchasedCoins) return prev;
        const next = { ...prev, coins: wallet.walletPurchasedCoins };
        liveCoinsGuardRef.current = next.coins;
        saveStoredUserProfile(next);
        return next;
      });
    });

    const unsubEarnings = subscribeUserEarnings(authenticatedUid, (earnings) => {
      setCurrentUser((prev) => {
        if (prev.diamonds === earnings.availableEarningsCoins) return prev;
        const next = { ...prev, diamonds: earnings.availableEarningsCoins };
        saveStoredUserProfile(next);
        return next;
      });
    });

    const unsubWalletSettings = subscribeWalletSettings((s) => {
      walletSettingsRef.current = s;
    });

    const unsubGiftCatalog = subscribeGiftCatalogOverrides((overrides) => {
      setGifts(mergeEffectiveGiftCatalog(overrides));
    });

    const unsubLevels = subscribeUserLevelProgression(authenticatedUid, 0, (prog) => {
      levelAuthoritativeLoaded = true;
      setCurrentUser((prev) => {
        const next = {
          ...prev,
          level: prog.currentLevel,
          totalQualifyingCoinsSpent: prog.totalQualifyingCoinsSpent,
          vipLevel: Math.max(prog.highestUnlockedVipTier, prog.equippedVipFrame),
          equippedVipFrame: prog.equippedVipFrame,
          isVIP: prog.highestUnlockedVipTier > 0 || prog.equippedVipFrame > 0,
          superVipLevel: Math.max(prog.highestUnlockedSuperVipTier, prog.equippedSuperVipFrame),
          equippedSuperVipFrame: prog.equippedSuperVipFrame,
          isSuperVIP: prog.highestUnlockedSuperVipTier > 0 || prog.equippedSuperVipFrame > 0,
          activeFrameType: prog.activeFrameType,
          unlockedVipTiers: prog.unlockedVipTiers,
          unlockedSuperVipTiers: prog.unlockedSuperVipTiers,
          earnedAchievements: prog.earnedAchievements,
          equippedBadges:
            prog.equippedAchievementBadges.length > 0
              ? prog.equippedAchievementBadges
              : prev.equippedBadges,
        };
        saveStoredUserProfile(next);
        return next;
      });
    });

    const unsubStreams = subscribeFirestoreLiveStreams((remoteStreams) => {
      // Merge Firestore streams non-destructively while strictly enforcing ONE card per host.id
      setLiveStreams((prev) => {
        const merged = new Map<string, LiveStream>();
        remoteStreams.forEach((s) => {
          if (
            !endedLiveIdsRef.current.has(s.id) &&
            s.isLive === true &&
            s.status !== 'closed' &&
            s.status !== 'empty' &&
            s.hostPresent !== false
          ) {
            merged.set(s.id, s);
          }
        });
        prev.forEach((existing) => {
          if (endedLiveIdsRef.current.has(existing.id)) return;
          if (
            existing.isLive !== true ||
            existing.status === 'closed' ||
            existing.status === 'empty' ||
            existing.hostPresent === false
          ) {
            return;
          }
          if (backendLiveIdsRef.current.has(existing.id)) {
            const fsItem = merged.get(existing.id);
            if (fsItem) {
              const exactViewers =
                typeof existing.numericViewers === 'number'
                  ? existing.numericViewers
                  : fsItem.numericViewers || 0;
              merged.set(existing.id, {
                ...fsItem,
                ...existing,
                numericViewers: exactViewers,
                viewerCount: String(exactViewers),
                likesCount: Math.max(fsItem.likesCount || 0, existing.likesCount || 0),
              });
            } else {
              merged.set(existing.id, existing);
            }
          }
        });
        // Strictly collapse to the newest active stream per host.id so 2 cards never appear for one broadcaster
        const byHost = new Map<string, LiveStream>();
        Array.from(merged.values())
          .filter(
            (s) =>
              s.status !== 'closed' &&
              s.status !== 'empty' &&
              s.isLive === true &&
              s.hostPresent !== false
          )
          .sort((a, b) => (b.startTime || 0) - (a.startTime || 0))
          .forEach((s) => {
            const hostKey = s.host?.id || s.id;
            if (!byHost.has(hostKey)) {
              byHost.set(hostKey, s);
            }
          });
        return Array.from(byHost.values()).sort(
          (a, b) => (b.numericViewers || 0) - (a.numericViewers || 0) || (b.startTime || 0) - (a.startTime || 0)
        );
      });
    });

    // Clean up ONLY genuinely stale/abandoned room or live cards left behind from a prior closed session
    // (never deletes active or recently started broadcasts)
    void cleanupStaleOwnFirestoreSessions(activeAudioRoom?.id || null, activeLiveStream?.id || null);

    const unsubRooms = subscribeFirestorePartyRooms((remoteRooms) => {
      // Merge Firestore party rooms with authoritative backend lifecycle state & enforce strictly 1 card per host.id
      const now = Date.now();
      const ORPHAN_FIRESTORE_STALE_MS = 15 * 60 * 1000;
      setPartyRooms((prev) => {
        const merged = new Map<string, PartyRoom>();
        remoteRooms.forEach((r) => {
          const isBackendLive = backendRoomIdsRef.current.has(r.id);
          const lastBeat = r.hostLastSeen || r.updatedAt || r.startTime || 0;
          if (
            !endedRoomIdsRef.current.has(r.id) &&
            r.status !== 'closed' &&
            !(r.status === 'empty' && typeof r.closesAt === 'number' && r.closesAt <= now) &&
            (isBackendLive || !(lastBeat > 0 && now - lastBeat >= ORPHAN_FIRESTORE_STALE_MS))
          ) {
            merged.set(r.id, enforcePartyRoomSeatPolicy(r));
          }
        });
        prev.forEach((existing) => {
          if (endedRoomIdsRef.current.has(existing.id) || existing.status === 'closed') return;
          if (existing.status === 'empty' && typeof existing.closesAt === 'number' && existing.closesAt <= now) return;
          const isBackendLive = backendRoomIdsRef.current.has(existing.id);
          const lastBeat = existing.hostLastSeen || existing.updatedAt || existing.startTime || 0;
          if (!isBackendLive && lastBeat > 0 && now - lastBeat >= ORPHAN_FIRESTORE_STALE_MS) return;
          if (isBackendLive) {
            const fsItem = merged.get(existing.id);
            if (fsItem) {
              const fsSeats = Array.isArray(fsItem.seats) ? fsItem.seats : [];
              const exSeats = Array.isArray(existing.seats) ? existing.seats : [];
              const fsSeatedCount = fsSeats.filter(Boolean).length;
              const exSeatedCount = exSeats.filter(Boolean).length;
              const bestSeats = fsSeatedCount >= exSeatedCount ? fsSeats : exSeats;
              const bestMaxSeats =
                typeof fsItem.maxSeats === 'number' && fsItem.maxSeats >= bestSeats.length
                  ? fsItem.maxSeats
                  : existing.maxSeats;
              const bestParticipants = Math.max(
                typeof existing.numericParticipants === 'number' ? existing.numericParticipants : 0,
                typeof fsItem.numericParticipants === 'number' ? fsItem.numericParticipants : 0,
                bestSeats.filter(Boolean).length
              );
              merged.set(
                existing.id,
                enforcePartyRoomSeatPolicy({
                  ...fsItem,
                  ...existing,
                  maxSeats: bestMaxSeats,
                  seats: bestSeats,
                  hostLastSeen: Math.max(fsItem.hostLastSeen || 0, existing.hostLastSeen || 0, now),
                  updatedAt: Math.max(fsItem.updatedAt || 0, existing.updatedAt || 0, now),
                  numericParticipants: bestParticipants,
                  participantCount: String(bestParticipants),
                })
              );
            } else {
              merged.set(existing.id, enforcePartyRoomSeatPolicy(existing));
            }
          }
        });
        // Strictly collapse to ONE newest card per host.id
        const byHost = new Map<string, PartyRoom>();
        Array.from(merged.values())
          .sort(
            (a, b) =>
              (b.hostLastSeen || b.updatedAt || b.startTime || 0) -
                (a.hostLastSeen || a.updatedAt || a.startTime || 0) ||
              (b.startTime || 0) - (a.startTime || 0)
          )
          .forEach((r) => {
            const hostKey = r.host?.id || r.id;
            if (!byHost.has(hostKey)) {
              byHost.set(hostKey, r);
            }
          });
        return Array.from(byHost.values()).sort((a, b) => (b.startTime || 0) - (a.startTime || 0));
      });
    });

    const unsubReels = subscribeReelsFeed(authenticatedUid, REELS_PAGE_SIZE, (snapshot) => {
      setFirestoreReels(snapshot.reels);
      setReelsLastDoc(snapshot.lastDoc);
      setHasMoreReels(snapshot.hasMore);
    });

    const unsubVideos = subscribeFirestoreVideos((remoteVideos) => {
      setLegacyPostVideos(
        remoteVideos.map((v) => ({
          ...v,
          sourceCollection: 'posts',
        }))
      );
    });

    return () => {
      unsubUserDoc();
      unsubDeviceBan();
      unsubWallet();
      unsubEarnings();
      unsubWalletSettings();
      unsubGiftCatalog();
      unsubLevels();
      unsubStreams();
      unsubRooms();
      unsubReels();
      unsubVideos();
    };
  }, [authenticatedUid, currentDeviceId]);

  // Global Pull-to-Refresh handler: refreshes Solo Live, Party Rooms,
  // Rankings, User Profile/Wallet/Levels, and notifies the active screen to re-fetch fresh data
  // without tearing down active Firestore onSnapshot streams.
  const handleGlobalAppRefresh = useCallback(async (): Promise<PullToRefreshResult> => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { offline: true, message: 'No internet connection' };
    }

    try {
      // 1. Refresh real-time backend live streams, party rooms & rankings in parallel
      const [streams, rooms, rankings] = await Promise.all([
        liveAndRoomService.fetchActiveStreams().catch(() => null),
        liveAndRoomService.fetchActiveRooms().catch(() => null),
        liveAndRoomService.fetchTopBroadcasters().catch(() => null),
      ]);

      if (Array.isArray(streams)) {
        backendLiveIdsRef.current = new Set(streams.map((s) => s.id));
        setLiveStreams((prev) => {
          const mergedMap = new Map<string, LiveStream>();
          prev.forEach((s) => {
            if (!endedLiveIdsRef.current.has(s.id) && s.isLive !== false) mergedMap.set(s.id, s);
          });
          streams.forEach((s) => {
            if (!endedLiveIdsRef.current.has(s.id) && s.isLive !== false) mergedMap.set(s.id, s);
          });
          const byHost = new Map<string, LiveStream>();
          Array.from(mergedMap.values())
            .sort((a, b) => (b.startTime || 0) - (a.startTime || 0))
            .forEach((s) => {
              const hostKey = s.host?.id || s.id;
              if (!byHost.has(hostKey)) byHost.set(hostKey, s);
            });
          return Array.from(byHost.values()).sort(
            (a, b) => (b.numericViewers || 0) - (a.numericViewers || 0) || (b.startTime || 0) - (a.startTime || 0)
          );
        });
      }

      if (Array.isArray(rooms)) {
        backendRoomIdsRef.current = new Set(rooms.map((r) => r.id));
        setPartyRooms((prev) => {
          const mergedMap = new Map<string, PartyRoom>();
          prev.forEach((r) => {
            if (!endedRoomIdsRef.current.has(r.id) && r.status !== 'closed') mergedMap.set(r.id, r);
          });
          rooms.forEach((r) => {
            if (!endedRoomIdsRef.current.has(r.id) && r.status !== 'closed') mergedMap.set(r.id, r);
          });
          const byHost = new Map<string, PartyRoom>();
          Array.from(mergedMap.values())
            .sort((a, b) => (b.startTime || 0) - (a.startTime || 0))
            .forEach((r) => {
              const hostKey = r.host?.id || r.id;
              if (!byHost.has(hostKey)) byHost.set(hostKey, r);
            });
          return Array.from(byHost.values()).sort((a, b) => (b.startTime || 0) - (a.startTime || 0));
        });
      }

      if (rankings && Array.isArray(rankings.broadcasters)) {
        setTopBroadcasters(rankings.broadcasters);
      }

      // 3. Force-refresh authenticated user profile from Firestore server
      if (authenticatedUid) {
        try {
          const userDocRef = doc(db, 'users', authenticatedUid);
          const snap = await getDocFromServer(userDocRef).catch(() => getDoc(userDocRef));
          if (snap.exists()) {
            const mapped = mapFirestoreUserToProfile(snap.data() as FirestoreUserData, auth.currentUser);
            setCurrentUser((prev) => {
              const merged = { ...prev, ...mapped };
              saveStoredUserProfile(merged);
              return merged;
            });
          }
        } catch {
          // ignore transient profile fetch errors
        }
      }

      // 4. If user is inside an active Solo Live or Party Room, refresh its snapshot cleanly without disconnecting Agora
      if (activeLiveStream?.id) {
        try {
          const liveRef = doc(db, 'live_streams', activeLiveStream.id);
          const liveSnap = await getDocFromServer(liveRef).catch(() => getDoc(liveRef));
          if (liveSnap.exists()) {
            const data = liveSnap.data() as Partial<LiveStream>;
            setActiveLiveStream((prev) => (prev && prev.id === activeLiveStream.id ? { ...prev, ...data } : prev));
          }
        } catch {
          // keep active stream intact
        }
      }

      if (activeAudioRoom?.id) {
        try {
          const roomRef = doc(db, 'party_rooms', activeAudioRoom.id);
          const roomSnap = await getDocFromServer(roomRef).catch(() => getDoc(roomRef));
          if (roomSnap.exists()) {
            const data = roomSnap.data() as Partial<PartyRoom>;
            setActiveAudioRoom((prev) => (prev && prev.id === activeAudioRoom.id ? { ...prev, ...data } : prev));
          }
        } catch {
          // keep active room intact
        }
      }

      // 5. Re-bind real-time Firestore listeners & notify individual screens (Profile, Rankings, etc.)
      setRefreshTick((n) => n + 1);
      window.dispatchEvent(
        new CustomEvent('lenzo:app-refresh', {
          detail: { screen: currentScreen, timestamp: Date.now() },
        })
      );

      return { message: 'Refreshed' };
    } catch {
      return {
        offline: typeof navigator !== 'undefined' && navigator.onLine === false,
        message: typeof navigator !== 'undefined' && navigator.onLine === false ? 'No internet connection' : 'Refreshed',
      };
    }
  }, [authenticatedUid, activeLiveStream?.id, activeAudioRoom?.id, currentScreen]);

  // One-time install Camera & Microphone permission onboarding:
  // Asks ONCE after app install/first login (both Android APK & installed Web App/PWA),
  // so entering any Party Room or Live Broadcast afterward connects immediately without re-prompting!
  useEffect(() => {
    if (!authenticatedUid) return;
    let cancelled = false;
    let gestureCleanup: (() => void) | null = null;

    if (isNativeAndroidApp()) {
      void requestOneTimeInstallMediaPermissions().catch(() => {});
    } else {
      void requestOneTimeInstallMediaPermissions({ silentCheckOnly: true })
        .then((status) => {
          if (cancelled || !status.needsUserGesture) return;
          const triggerOnceOnTap = () => {
            gestureCleanup = null;
            void requestOneTimeInstallMediaPermissions().catch(() => {});
          };
          window.addEventListener('pointerdown', triggerOnceOnTap, { once: true, capture: true });
          gestureCleanup = () => {
            window.removeEventListener('pointerdown', triggerOnceOnTap, { capture: true });
          };
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
      if (gestureCleanup) gestureCleanup();
    };
  }, [authenticatedUid]);

  // Merge primary `reels` collection + paginated pages + legacy `posts` without duplicates
  useEffect(() => {
    const byId = new Map<string, VideoItem>();
    [...firestoreReels, ...extraPagedReels, ...legacyPostVideos].forEach((item) => {
      if (!item?.id) return;
      if (!byId.has(item.id)) {
        byId.set(item.id, item);
      }
    });
    const merged = Array.from(byId.values()).sort(
      (a, b) => (b.createdAtMillis || Date.parse(b.createdAt) || 0) - (a.createdAtMillis || Date.parse(a.createdAt) || 0)
    );
    setVideos(merged);
  }, [firestoreReels, extraPagedReels, legacyPostVideos]);

  const handleLoadMoreReels = async () => {
    if (!reelsLastDoc || isLoadingMoreReels || !hasMoreReels) return;
    setIsLoadingMoreReels(true);
    try {
      const nextPage = await fetchMoreReels(reelsLastDoc, authenticatedUid, REELS_PAGE_SIZE);
      if (nextPage.reels.length > 0) {
        setExtraPagedReels((prev) => {
          const existingIds = new Set(prev.map((r) => r.id));
          return [...prev, ...nextPage.reels.filter((r) => !existingIds.has(r.id))];
        });
      }
      setReelsLastDoc(nextPage.lastDoc);
      setHasMoreReels(nextPage.hasMore);
    } finally {
      setIsLoadingMoreReels(false);
    }
  };

  // Handler: Splash Completion
  const handleSplashComplete = () => {
    if (auth.currentUser || authenticatedUid) {
      setCurrentScreen('home');
    } else {
      setCurrentScreen('auth');
    }
  };

  // Handler: Auth Success
  const handleAuthSuccess = (profile: UserProfile) => {
    const uid = auth.currentUser?.uid || profile.id || null;
    const email = getFirebaseUserEmail(auth.currentUser) || (profile.email || '').trim().toLowerCase();
    if (uid) setAuthenticatedUid(uid);
    if (email) setAuthenticatedEmail(email);
    setAuthScreenMode('login');
    setAuthPrefillEmail(undefined);
    const enrichedProfile: UserProfile = {
      ...profile,
      email: email || profile.email,
      isAdmin: isAuthorizedAdminEmail(email || profile.email),
    };
    setCurrentUser(enrichedProfile);
    saveStoredUserProfile(enrichedProfile);
    liveAndRoomService.setCurrentUser(enrichedProfile.id);
    liveAndRoomService.syncUser(enrichedProfile);
    setCurrentScreen('home');
    maybePromptGooglePasswordLink(auth.currentUser, enrichedProfile);
  };

  // Handler: Logout (preserves device saved accounts for Welcome Back & Account Switcher; clears active session state)
  const handleLogout = async () => {
    try {
      await logoutUser();
    } catch (e) {
      console.warn('Logout notice:', e);
    }
    resetUserScopedTransientState();
    dismissedPasswordPromptUidsRef.current.clear();
    setAuthenticatedUid(null);
    setAuthenticatedEmail('');
    liveAndRoomService.setCurrentUser(null);
    setCurrentUser(CURRENT_USER);
    try {
      localStorage.removeItem('lenzo_party_user_profile_v3');
    } catch (_) {}
    setAuthScreenMode('login');
    setAuthPrefillEmail(undefined);
    setCurrentScreen('auth');
  };

  // Handler: Switch Account from AccountSwitcherModal (cleanly tears down previous session & verifies target via Firebase Auth)
  const handleSwitchAccount = async (targetAccount: SavedDeviceAccount) => {
    setIsAccountSwitcherOpen(false);
    try {
      await logoutUser();
    } catch (e) {
      console.warn('Account switch sign-out notice:', e);
    }
    resetUserScopedTransientState();
    setAuthenticatedUid(null);
    liveAndRoomService.setCurrentUser(null);
    try {
      localStorage.removeItem('lenzo_party_user_profile_v3');
    } catch (_) {}

    if (targetAccount.authProvider === 'google') {
      try {
        const result = await signInWithGoogle({
          loginHint: targetAccount.email,
          forceAccountPicker: true,
        });
        if (result?.profile) {
          handleAuthSuccess(result.profile);
          showAppToast(`Switched to ${result.profile.name}`);
        }
      } catch (err: any) {
        setAuthScreenMode('login');
        setAuthPrefillEmail(undefined);
        setCurrentScreen('auth');
        showAppToast(err?.message || 'Select your Google account to complete switching.');
      }
    } else {
      setAuthScreenMode('login');
      setAuthPrefillEmail(targetAccount.email);
      setCurrentScreen('auth');
      showAppToast(`Enter password for ${targetAccount.email} to switch account.`);
    }
  };

  // Handler: Add Account from AccountSwitcherModal
  const handleAddAccount = () => {
    setIsAccountSwitcherOpen(false);
    setAuthScreenMode('add_account');
    setAuthPrefillEmail(undefined);
    setCurrentScreen('auth');
  };

  // Handler: Select & Open a Live Stream
  const handleSelectLive = (stream: LiveStream) => {
    if (stream.host.id !== currentUser.id && isBlockedRelationship(stream.host.id)) {
      showAppToast(
        isBlockedByMe(stream.host.id)
          ? `Unblock ${stream.host.name} to view their live stream.`
          : 'You cannot join or interact with this live stream.'
      );
      return;
    }
    // If tapping the currently minimized live stream, simply restore full screen without reconnecting
    if (activeLiveStream && activeLiveStream.id === stream.id) {
      setIsLiveStreamMinimized(false);
      setCurrentScreen('live_active');
      return;
    }
    // Close any active minimized audio room before joining a video live stream
    if (activeAudioRoom) {
      setActiveAudioRoom(null);
      setIsAudioRoomMinimized(false);
    }
    setActiveLiveStream(stream);
    setIsLiveStreamMinimized(false);
    setCurrentScreen('live_active');
  };

  // Handler: Select & Open an Audio Party Room
  const handleSelectRoom = (room: PartyRoom) => {
    if (room.host.id !== currentUser.id && isBlockedRelationship(room.host.id)) {
      showAppToast(
        isBlockedByMe(room.host.id)
          ? `Unblock ${room.host.name} to join their party room.`
          : 'You cannot join or interact with this party room.'
      );
      return;
    }
    if (room.host.id !== currentUser.id) {
      const activeKick = getActiveKickForRoom(activeRoomKicks, room.id, room.host.id, Date.now(), currentUser.id);
      if (activeKick) {
        showAppToast(
          activeKick.durationType === 'session'
            ? 'You were kicked from this party stream and cannot re-enter this session.'
            : `You are kicked from this room (${formatRemainingKickTime(activeKick)}).`
        );
        return;
      }
    }
    // If tapping the currently minimized party room, restore full screen seamlessly with zero reconnect!
    if (activeAudioRoom && activeAudioRoom.id === room.id) {
      setIsAudioRoomMinimized(false);
      setCurrentScreen('audio_room');
      return;
    }
    // Close any active minimized live stream before entering a party room
    if (activeLiveStream) {
      setActiveLiveStream(null);
      setIsLiveStreamMinimized(false);
    }
    // Cancel any pending 5-second host-left cleanup timer if Host re-enters their room in time
    const pendingHostCleanup = hostLeftRoomCleanupTimersRef.current.get(room.id);
    if (pendingHostCleanup) {
      clearTimeout(pendingHostCleanup);
      hostLeftRoomCleanupTimersRef.current.delete(room.id);
    }
    // Prefetch Agora broadcaster token immediately on room tap so voice connects in ~1s!
    agoraRtcService.prefetchRtcToken(buildPartyAgoraChannelName(room.id), currentUser.id, 'broadcaster');
    setActiveAudioRoom(room);
    setIsAudioRoomMinimized(false);
    setCurrentScreen('audio_room');
  };

  // Handler: Start Newly Created Live (Canonical single ID per host — refreshes same card, zero duplicates!)
  const handleStartLive = async (newStream: LiveStream) => {
    const activeUid = auth.currentUser?.uid || newStream.host.id;
    const canonicalStreamId = `live_${activeUid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 96) || Date.now()}`;
    const pendingLiveCleanup = hostLeftLiveCleanupTimersRef.current.get(canonicalStreamId);
    if (pendingLiveCleanup) {
      clearTimeout(pendingLiveCleanup);
      hostLeftLiveCleanupTimersRef.current.delete(canonicalStreamId);
    }
    const now = Date.now();
    const normalizedStream: LiveStream = {
      ...newStream,
      id: canonicalStreamId,
      isLive: true,
      status: 'active',
      hostPresent: true,
      emptySince: null,
      closesAt: null,
      startTime: now,
      updatedAt: now,
      hostLastSeen: now,
      host: {
        ...newStream.host,
        id: activeUid,
      },
    };

    endedLiveIdsRef.current.delete(normalizedStream.id);
    backendLiveIdsRef.current.add(normalizedStream.id);

    const withTimeout = <T,>(promise: Promise<T>, ms: number, fallback: T): Promise<T> =>
      new Promise<T>((resolve) => {
        let settled = false;
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            resolve(fallback);
          }
        }, ms);
        promise
          .then((val) => {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              resolve(val);
            }
          })
          .catch(() => {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              resolve(fallback);
            }
          });
      });

    // Write to Cloud Firestore first/in parallel so BOTH Web and Android receive the live card immediately
    const firestorePromise = createFirestoreLiveStream(normalizedStream).catch((err) => {
      console.error('[Firestore] Live stream card creation failed:', err);
      return null;
    });

    const [confirmedStream] = await Promise.all([
      withTimeout(liveAndRoomService.startLiveStream(normalizedStream), 3000, normalizedStream),
      withTimeout(firestorePromise, 4000, null),
    ]);

    const finalStream: LiveStream = {
      ...normalizedStream,
      ...confirmedStream,
      id: normalizedStream.id,
      host: {
        ...(confirmedStream.host || normalizedStream.host),
        id: activeUid,
      },
      isLive: true,
    };

    // Replace any older card for the same host.id so strictly 1 Solo Live card appears
    setLiveStreams((prev) => {
      prev.forEach((old) => {
        if (old.id !== finalStream.id && old.host?.id === activeUid) {
          endedLiveIdsRef.current.add(old.id);
          backendLiveIdsRef.current.delete(old.id);
          void endFirestoreLiveStream(old.id).catch(() => {});
        }
      });
      return [
        finalStream,
        ...prev.filter((s) => s.id !== finalStream.id && s.host?.id !== activeUid),
      ];
    });
    setActiveAudioRoom(null);
    setIsAudioRoomMinimized(false);
    setActiveLiveStream(finalStream);
    setCurrentScreen('live_active');

    // Notify all followers that this host went LIVE
    void notifyFollowersOfLiveOrRoom({
      hostId: activeUid,
      hostName: finalStream.host.name,
      hostAvatar: finalStream.host.avatar,
      mode: 'live',
      targetId: finalStream.id,
      sessionTitle: finalStream.title,
    }).catch(() => {});

    liveAndRoomService
      .fetchTopBroadcasters()
      .then(({ broadcasters }) => setTopBroadcasters(broadcasters))
      .catch(() => {});
  };

  // Handler: End Live Stream permanently (removes from feed, Firestore, refreshes rankings)
  const handleEndLive = async (streamId: string) => {
    endedLiveIdsRef.current.add(streamId);
    backendLiveIdsRef.current.delete(streamId);
    setLiveStreams((prev) => prev.filter((s) => s.id !== streamId));
    setActiveLiveStream(null);
    setActivePKSession(null);
    setCurrentScreen('home');
    endFirestoreLiveStream(streamId).catch((err) => {
      console.warn('[Firestore] Live stream delete notice:', err);
    });
    liveAndRoomService
      .fetchTopBroadcasters()
      .then(({ broadcasters }) => setTopBroadcasters(broadcasters))
      .catch(() => {});
  };

  // Handler: Create / Refresh Party Room (Canonical single ID per host — refreshes same card, zero duplicates!)
  const handleCreateRoom = async (newRoom: PartyRoom) => {
    const activeUid = auth.currentUser?.uid || newRoom.host.id;
    const canonicalRoomId = `party_${activeUid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 96) || Date.now()}`;
    const pendingRoomCleanup = hostLeftRoomCleanupTimersRef.current.get(canonicalRoomId);
    if (pendingRoomCleanup) {
      clearTimeout(pendingRoomCleanup);
      hostLeftRoomCleanupTimersRef.current.delete(canonicalRoomId);
    }
    const normalizedHost: UserProfile = {
      ...newRoom.host,
      id: activeUid,
    };
    const safeMaxSeats = clampPartyMaxSeatsForHostLevel(newRoom.maxSeats, normalizedHost.level);
    const normalizedSeats: (UserProfile | null)[] = Array(safeMaxSeats).fill(null);
    if (Array.isArray(newRoom.seats)) {
      for (let idx = 0; idx < Math.min(safeMaxSeats, newRoom.seats.length); idx++) {
        const seat = newRoom.seats[idx];
        if (seat && !isSeatLockedByHostLevel(idx, normalizedHost.level)) {
          normalizedSeats[idx] = idx === 0 || seat.id === newRoom.host.id ? normalizedHost : seat;
        }
      }
    }
    if (!normalizedSeats[0]) {
      normalizedSeats[0] = normalizedHost;
    }

    const now = Date.now();
    const normalizedRoom: PartyRoom = {
      ...newRoom,
      id: canonicalRoomId,
      maxSeats: safeMaxSeats,
      host: normalizedHost,
      seats: normalizedSeats,
      status: 'active',
      hostPresent: true,
      isOwnerPresent: true,
      emptySince: null,
      closesAt: null,
      startTime: now,
      updatedAt: now,
      hostLastSeen: now,
    };

    endedRoomIdsRef.current.delete(normalizedRoom.id);
    backendRoomIdsRef.current.add(normalizedRoom.id);

    const withTimeout = <T,>(promise: Promise<T>, ms: number, fallback: T): Promise<T> =>
      new Promise<T>((resolve) => {
        let settled = false;
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            resolve(fallback);
          }
        }, ms);
        promise
          .then((res) => {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              resolve(res);
            }
          })
          .catch(() => {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              resolve(fallback);
            }
          });
      });

    const firestoreRoomPromise = createFirestorePartyRoom(normalizedRoom).catch((err) => {
      console.error('[Firestore] Party room card creation failed:', err);
      return null;
    });

    const [confirmedRoom] = await Promise.all([
      withTimeout(liveAndRoomService.createPartyRoom(normalizedRoom), 3000, normalizedRoom),
      withTimeout(firestoreRoomPromise, 4000, null),
    ]);

    const finalRoom: PartyRoom = enforcePartyRoomSeatPolicy({
      ...normalizedRoom,
      ...confirmedRoom,
      id: normalizedRoom.id,
      maxSeats: safeMaxSeats,
      status: 'active',
      hostPresent: true,
      isOwnerPresent: true,
      emptySince: null,
      closesAt: null,
      hostLastSeen: now,
      updatedAt: now,
      host: {
        ...(confirmedRoom.host || normalizedHost),
        id: activeUid,
        level: normalizedHost.level,
      },
      seats: normalizedRoom.seats,
    });

    // Replace any older card for the same host.id so strictly 1 Party Room card exists per host
    setPartyRooms((prev) => {
      prev.forEach((old) => {
        if (old.id !== finalRoom.id && old.host?.id === activeUid) {
          endedRoomIdsRef.current.add(old.id);
          backendRoomIdsRef.current.delete(old.id);
          void deleteFirestorePartyRoom(old.id).catch(() => {});
        }
      });
      return [
        finalRoom,
        ...prev.filter((r) => r.id !== finalRoom.id && r.host?.id !== activeUid),
      ];
    });
    agoraRtcService.prefetchRtcToken(buildPartyAgoraChannelName(finalRoom.id), activeUid, 'broadcaster');
    setActiveLiveStream(null);
    setIsLiveStreamMinimized(false);
    setActivePKSession(null);
    setActiveAudioRoom(finalRoom);
    setCurrentScreen('audio_room');

    // Notify all followers that this host opened a Party Room
    void notifyFollowersOfLiveOrRoom({
      hostId: activeUid,
      hostName: finalRoom.host.name,
      hostAvatar: finalRoom.host.avatar,
      mode: 'room',
      targetId: finalRoom.id,
      sessionTitle: finalRoom.title,
    }).catch(() => {});
  };

  // Handlers for Mic Button & Plus Button workflows
  const handleCameraRecordingComplete = (blob: Blob, url: string) => {
    setStagedVideoData({ url, file: blob });
    setCurrentScreen('upload_video');
  };

  const handleGalleryFileSelected = (file: File) => {
    setStagedVideoData((prev) => {
      if (prev?.url && prev.url.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(prev.url);
        } catch {
          // ignore
        }
      }
      return { url: URL.createObjectURL(file), file };
    });
    setCurrentScreen('upload_video');
  };

  const handleOpenMicMenu = () => {
    setIsMicSelectionOpen(true);
  };

  const handleOpenPlusUpload = () => {
    setIsVideoSourceModalOpen(true);
  };

  // Handler: Update User Profile (Immediate UI update + permanent Firestore & Account Switcher persistence)
  const handleUpdateProfile = async (updated: UserProfile) => {
    setCurrentUser(updated);
    saveStoredUserProfile(updated);
    liveAndRoomService.syncUser(updated);

    if (auth.currentUser) {
      const isGoogleProvider = auth.currentUser.providerData.some((p) => p.providerId === 'google.com');
      rememberAuthenticatedAccount(updated, isGoogleProvider ? 'google' : 'password');

      try {
        const userRef = doc(db, 'users', auth.currentUser.uid);
        const payload: Record<string, any> = {
          fullName: updated.name.slice(0, 60),
          username: (updated.username || '').slice(0, 40),
          bio: (updated.bio || '').slice(0, 300),
          gender: updated.gender || 'unspecified',
          country: (updated.country || 'Global').slice(0, 64),
          birthday: (updated.birthday || '').slice(0, 32),
          showGender: updated.showGender ?? true,
          showAge: updated.showAge ?? true,
          showOnlineStatus: updated.showOnlineStatus ?? true,
          equippedBadges: Array.isArray(updated.equippedBadges) ? updated.equippedBadges.slice(0, 3) : [],
          agencyId: updated.agencyId || '',
          agencyName: updated.agencyName || '',
          agencyCode: updated.agencyCode || '',
          agencyLogo: updated.agencyLogo || '',
          agencyRole: updated.agencyRole || '',
          agencyStatus: updated.agencyStatus || 'none',
          crewName: updated.crewName || '',
          crewBadge: updated.crewBadge || '',
        };
        const safeAvatar = updated.avatar?.trim() || '';
        const isPersistableMediaUrl = (u: string) =>
          u.length > 0 &&
          u.length <= 180000 &&
          !/^(blob:|file:|javascript:|vbscript:)/i.test(u);
        if (isPersistableMediaUrl(safeAvatar)) {
          payload.profileImage = safeAvatar;
        }
        const safeCover = typeof updated.coverImage === 'string' ? updated.coverImage.trim() : '';
        if (safeCover === '' || isPersistableMediaUrl(safeCover)) {
          payload.coverImage = safeCover;
        }
        await updateDoc(userRef, payload);
      } catch (err) {
        console.warn('[Firestore] Profile update notice:', err);
      }
    }
  };

  // Synchronous balance ref so rapid continuous combo taps never read a stale closure balance
  const liveCoinsGuardRef = useRef<number>(currentUser.coins);
  liveCoinsGuardRef.current = currentUser.coins;

  // Live seated participants in the active Party Room for the Gift Drawer DP selector (Send to All / 1-by-1)
  const partySeatedRecipients: SeatedGiftRecipient[] = useMemo(() => {
    const inParty = Boolean(activeAudioRoom && !isAudioRoomMinimized && currentScreen === 'audio_room');
    if (!inParty || !activeAudioRoom) return [];
    const seen = new Set<string>();
    const list: SeatedGiftRecipient[] = [];
    const rawSeats = Array.isArray(activeAudioRoom.seats) ? activeAudioRoom.seats : [];
    rawSeats.forEach((occupant, idx) => {
      if (!occupant || !occupant.id || seen.has(occupant.id)) return;
      seen.add(occupant.id);
      list.push({
        user: occupant,
        seatIndex: idx,
        isHost: idx === 0 || occupant.id === activeAudioRoom.host?.id,
      });
    });
    if (list.length === 0 && activeAudioRoom.host?.id) {
      list.push({
        user: activeAudioRoom.host,
        seatIndex: 0,
        isHost: true,
      });
    }
    return list;
  }, [activeAudioRoom, isAudioRoomMinimized, currentScreen]);

  // Handler: Send Gift (Strict atomic wallet settlement FIRST; zero free gifts; exact combo clamping; VIP decoupled)
  const handleSendGift = async (
    gift: GiftItem,
    quantity: number,
    recipientOrList: UserProfile | UserProfile[],
    options?: {
      isSendToAll?: boolean;
      comboCount?: number;
      comboGroupId?: string;
    }
  ): Promise<SendGiftSettlementResult> => {
    const rawRecipients = Array.isArray(recipientOrList) ? recipientOrList : [recipientOrList];
    const dedupedRecipients: UserProfile[] = [];
    const seenIds = new Set<string>();
    for (const r of rawRecipients) {
      if (!r?.id || seenIds.has(r.id)) continue;
      seenIds.add(r.id);
      dedupedRecipients.push(r);
    }
    const requestedQuantity = Math.max(1, Math.floor(Number(quantity) || 1));
    const currentKnownBalance = Math.max(0, Math.floor(Number(currentUser.coins) || 0));

    if (dedupedRecipients.length === 0) {
      return {
        success: false,
        actualRoundsSent: 0,
        actualGiftsSent: 0,
        actualCoinsDeducted: 0,
        previousBalance: currentKnownBalance,
        remainingBalance: currentKnownBalance,
        comboStopped: true,
        stopReason: 'Please select at least one recipient.',
        error: 'Please select at least one recipient.',
      };
    }

    const allowedRecipients = dedupedRecipients.filter(
      (r) => r.id === currentUser.id || !isBlockedRelationship(r.id)
    );
    if (allowedRecipients.length === 0) {
      const firstBlocked = dedupedRecipients[0];
      setIsGiftShopOpen(false);
      const blockedMsg = isBlockedByMe(firstBlocked.id)
        ? `Unblock ${firstBlocked.name} to send gifts.`
        : 'You cannot send gifts to this user.';
      showAppToast(blockedMsg);
      return {
        success: false,
        actualRoundsSent: 0,
        actualGiftsSent: 0,
        actualCoinsDeducted: 0,
        previousBalance: currentKnownBalance,
        remainingBalance: currentKnownBalance,
        comboStopped: true,
        stopReason: blockedMsg,
        error: blockedMsg,
      };
    }

    const recipientCount = allowedRecipients.length;
    const primaryRecipient = allowedRecipients[0];
    const isSendToAll = Boolean(options?.isSendToAll && recipientCount > 1);
    const recipientDisplayLabel =
      isSendToAll
        ? `All (${recipientCount} Seated)`
        : recipientCount > 1
          ? `${primaryRecipient.name} +${recipientCount - 1} more`
          : primaryRecipient.name;
    const comboCount = typeof options?.comboCount === 'number' && options.comboCount > 0 ? options.comboCount : undefined;
    const comboGroupId = options?.comboGroupId || undefined;
    const isComboSend = Boolean(comboCount || comboGroupId || requestedQuantity > 1);

    // Unique idempotency key for this gift / combo step
    const giftEventId = `gift_${currentUser.id.slice(0, 8)}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const senderSnapshot = currentUser;
    const inActiveLive = Boolean(activeLiveStream && !isLiveStreamMinimized && currentScreen === 'live_active');
    const inActivePartyRoom = Boolean(activeAudioRoom && !isAudioRoomMinimized && currentScreen === 'audio_room');
    const inVideosScreen = currentScreen === 'videos';
    const targetRoomId = inActivePartyRoom && activeAudioRoom ? activeAudioRoom.id : undefined;
    const targetStreamId = inActiveLive && activeLiveStream ? activeLiveStream.id : undefined;
    const targetRoomHostId = inActivePartyRoom && activeAudioRoom ? activeAudioRoom.host.id : undefined;
    const targetStreamHostId = inActiveLive && activeLiveStream ? activeLiveStream.host.id : undefined;

    // 1. MANDATORY FIRST STEP: Authoritative Atomic Wallet Deduction & Multi-Recipient / Combo Clamping
    //    No animation, no room broadcast, no PK score, and no level gain may happen until this succeeds.
    const settlement = await processBatchGiftTransaction(
      senderSnapshot,
      allowedRecipients,
      gift,
      requestedQuantity,
      walletSettingsRef.current,
      {
        context: targetRoomId ? 'party_room' : targetStreamId ? 'live_stream' : 'direct',
        roomId: targetRoomId || targetStreamId || '',
        idempotencyKey: giftEventId,
        isCombo: isComboSend,
        comboCount,
        comboGroupId,
      }
    );

    // Always synchronize local wallet balance to the authoritative Firestore balance returned by settlement
    const authoritativeRemainingCoins = Math.max(0, Math.floor(Number(settlement.remainingBalance) || 0));
    const selfNetDiamonds = Math.max(0, Math.floor(Number(settlement.selfNetDiamonds) || 0));
    setCurrentUser((prev) => {
      const next = {
        ...prev,
        coins: authoritativeRemainingCoins,
        ...(selfNetDiamonds > 0 ? { diamonds: (prev.diamonds || 0) + selfNetDiamonds } : {}),
      };
      liveCoinsGuardRef.current = next.coins;
      saveStoredUserProfile(next);
      return next;
    });

    // Hard stop if wallet deduction failed or 0 gifts were deliverable
    if (!settlement.success || settlement.actualGiftsSent <= 0 || settlement.actualCoinsDeducted <= 0) {
      showAppToast(settlement.error || settlement.stopReason || INSUFFICIENT_COINS_COMBO_STOPPED_MESSAGE);
      return settlement;
    }

    const confirmedRounds = settlement.actualRoundsSent;
    const confirmedTotalGifts = settlement.actualGiftsSent;
    const confirmedCoinsDeducted = settlement.actualCoinsDeducted;
    const confirmedTxId = settlement.transactionId || giftEventId;

    // Notify user immediately if combo was clamped or remaining balance cannot afford another gift
    if (settlement.comboStopped) {
      if (confirmedRounds < requestedQuantity) {
        showAppToast(
          `Delivered ${confirmedRounds}/${requestedQuantity}× (${confirmedCoinsDeducted.toLocaleString()} Coins) — ${INSUFFICIENT_COINS_COMBO_STOPPED_MESSAGE}`
        );
      } else if (isComboSend) {
        showAppToast(INSUFFICIENT_COINS_COMBO_STOPPED_MESSAGE);
      }
    }

    // 2. Full-Screen Gift Animation (Triggered ONLY AFTER confirmed atomic Coin deduction)
    setActiveGiftCelebration({
      id: confirmedTxId,
      gift,
      sender: senderSnapshot.name,
      senderId: senderSnapshot.id,
      senderAvatar: senderSnapshot.avatar,
      recipient: recipientDisplayLabel,
      recipientId: primaryRecipient.id,
      ...(recipientCount > 1 ? { recipientCount } : {}),
      ...(isSendToAll ? { isSendToAll: true } : {}),
      ...(comboCount ? { comboCount } : {}),
      ...(comboGroupId ? { comboGroupId } : {}),
      quantity: confirmedTotalGifts,
      timestamp: Date.now(),
      ...(targetRoomId
        ? { roomId: targetRoomId, screenScope: 'party_room' as const }
        : targetStreamId
          ? { streamId: targetStreamId, screenScope: 'live_stream' as const }
          : inVideosScreen
            ? { screenScope: 'videos' as const }
            : { screenScope: 'global' as const }),
    });

    // 3. Real-Time Broadcast to Host, Seated Guests, and Audience Viewers (Confirmed Quantity Only)
    const displayRecipientProfile: UserProfile =
      recipientCount > 1
        ? { ...primaryRecipient, name: recipientDisplayLabel }
        : primaryRecipient;

    if (targetStreamId) {
      liveAndRoomService.emitLiveGiftRealtime(
        targetStreamId,
        senderSnapshot,
        displayRecipientProfile,
        gift,
        confirmedTotalGifts,
        confirmedTxId
      );
      void sendFirestoreLiveGiftEvent(
        targetStreamId,
        senderSnapshot,
        displayRecipientProfile,
        gift,
        confirmedTotalGifts,
        confirmedTxId,
        senderSnapshot.id === targetStreamHostId
      );
      liveAndRoomService
        .recordLiveGift(targetStreamId, senderSnapshot, displayRecipientProfile, gift, confirmedTotalGifts, confirmedTxId)
        .then(() => liveAndRoomService.fetchTopBroadcasters())
        .then(({ broadcasters }) => setTopBroadcasters(broadcasters))
        .catch(() => {});
    } else if (targetRoomId) {
      liveAndRoomService.emitRoomGiftRealtime(
        targetRoomId,
        senderSnapshot,
        displayRecipientProfile,
        gift,
        confirmedTotalGifts,
        confirmedTxId
      );
      void sendFirestoreRoomGiftEvent(
        targetRoomId,
        senderSnapshot,
        primaryRecipient,
        gift,
        confirmedTotalGifts,
        confirmedTxId,
        senderSnapshot.id === targetRoomHostId,
        {
          allRecipientIds: allowedRecipients.map((r) => r.id),
          recipientDisplayLabel,
          recipientCount,
          isSendToAll,
          comboCount,
          comboGroupId,
          perRecipientQuantity: confirmedRounds,
        }
      );
      liveAndRoomService
        .recordRoomGift(targetRoomId, senderSnapshot, displayRecipientProfile, gift, confirmedTotalGifts, confirmedTxId)
        .catch(() => {});
    }

    // 4. PK Battle Score Update (Confirmed Delivered Quantity Only)
    if (activePKSession) {
      pkService
        .sendPKGift(activePKSession.id, senderSnapshot, primaryRecipient.id, gift, confirmedTotalGifts)
        .then((res) => {
          if (res?.host1Score !== undefined && res?.host2Score !== undefined) {
            setActivePKSession((prev) => {
              if (!prev) return null;
              return {
                ...prev,
                host1: { ...prev.host1, score: res.host1Score },
                host2: { ...prev.host2, score: res.host2Score },
              };
            });
          }
        })
        .catch((err) => {
          console.warn('PK gift error:', err);
        });
    }

    // 5. Authoritative Level Progression (Already settled atomically inside processBatchGiftTransaction 1:1 with deducted Coins!)
    if (confirmedCoinsDeducted > 0 && !settlement.duplicate) {
      const settledProg = settlement.progression;
      if (settledProg) {
        setCurrentUser((prev) => {
          // Update ONLY spend-backed level/spend/achievements — NEVER auto-grant or mutate VIP status from gifting
          const next = {
            ...prev,
            level: settledProg.currentLevel,
            totalQualifyingCoinsSpent: settledProg.totalQualifyingCoinsSpent,
            earnedAchievements: settledProg.earnedAchievements,
            giftsSentCount: (prev.giftsSentCount || 0) + confirmedTotalGifts,
          };
          saveStoredUserProfile(next);
          return next;
        });

        void syncPublicProfileLevelBestEffort(senderSnapshot.id, settledProg.currentLevel);
      }

      if (settlement.levelUpEvent && settlement.levelUpEvent.newLevel > settlement.levelUpEvent.oldLevel) {
        const event = settlement.levelUpEvent;
        setLevelUpData({
          oldLevel: event.oldLevel,
          newLevel: event.newLevel,
          coinsSpent: confirmedCoinsDeducted,
          unlockedVipFrames: [],
          unlockedSuperVipFrames: [],
          newlyEarnedAchievements: event.newlyEarnedAchievements,
        });
        void sendPushNotification({
          targetUserId: senderSnapshot.id,
          type: 'progression',
          title: `🏆 Level ${event.newLevel} Unlocked!`,
          message: `Congratulations! You reached Level ${event.newLevel} on Lenzo Party Live!`,
          actionType: 'open_profile',
          priority: 'high',
          allowSelf: true,
          eventKey: `level_up_${event.newLevel}`,
        }).catch(() => {});
      }

      // Non-blocking idempotent server mirror for global rankings & admin audit logs (does NOT re-write Firestore)
      void mirrorProgressionSpendToServer(senderSnapshot.id, confirmedCoinsDeducted, {
        transactionId: confirmedTxId,
        reason: `gift:${gift.name}x${confirmedTotalGifts}`,
        userSnapshot: {
          name: senderSnapshot.name,
          avatar: senderSnapshot.avatar,
          email: senderSnapshot.email,
          metrics: {
            diamondsEarned: senderSnapshot.diamonds || 0,
            followersCount: senderSnapshot.followersCount || 0,
            followingCount: senderSnapshot.followingCount || 0,
            totalLikesCount: senderSnapshot.totalLikes || 0,
            liveSessionsHosted: senderSnapshot.liveSessionsHosted || 0,
            loginStreakDays: senderSnapshot.loginStreakDays || 1,
            hasAgency: Boolean(senderSnapshot.agencyId && senderSnapshot.agencyStatus === 'active'),
          },
        },
      });
    }

    return settlement;
  };


  // Handler: Recharge Coins
  const handleRechargeSuccess = (addedCoins: number) => {
    setCurrentUser((prev) => {
      const next = {
        ...prev,
        coins: prev.coins + addedCoins,
      };
      saveStoredUserProfile(next);
      return next;
    });
  };

  // Handler: Upgrade VIP Level
  const handleUpgradeVIP = (newLevel: number) => {
    setCurrentUser((prev) => {
      const next = {
        ...prev,
        vipLevel: newLevel,
        isVIP: true,
      };
      saveStoredUserProfile(next);
      return next;
    });
  };


  // Handler: Toggle Follow User
  const handleToggleFollow = async (userId: string) => {
    if (userId !== currentUser.id && isBlockedRelationship(userId)) {
      showAppToast('Cannot follow a blocked user.');
      return;
    }
    try {
      const result = await profileService.toggleFollow(userId, currentUser.id);
      syncFirestoreFollow(currentUser.id, userId, result.isFollowing).catch(() => {});
      setLiveStreams((prev) =>
        prev.map((s) => (s.host.id === userId ? { ...s, host: { ...s.host, isFollowing: result.isFollowing } } : s))
      );
      setActiveLiveStream((prev) =>
        prev && prev.host.id === userId ? { ...prev, host: { ...prev.host, isFollowing: result.isFollowing } } : prev
      );
      if (viewingProfileUser && viewingProfileUser.id === userId) {
        setViewingProfileUser((prev) =>
          prev
            ? {
                ...prev,
                isFollowing: result.isFollowing,
                followersCount: result.targetFollowersCount,
                fansCount: result.targetFollowersCount.toLocaleString(),
              }
            : null
        );
      }
      setCurrentUser((prev) => {
        const next = { ...prev, followingCount: result.myFollowingCount };
        saveStoredUserProfile(next);
        return next;
      });
      if (result.isFollowing && userId !== currentUser.id) {
        void sendPushNotification({
          targetUserId: userId,
          type: 'followers',
          title: '✨ New Follower!',
          message: `${currentUser.name} started following you on Lenzo Party Live!`,
          avatar: currentUser.avatar,
          senderId: currentUser.id,
          senderName: currentUser.name,
          actionType: 'open_profile',
          targetId: currentUser.id,
          priority: 'normal',
          eventKey: 'new_follower',
        }).catch(() => {});
      }
    } catch (err) {
      console.warn('Toggle follow notice:', err);
    }
  };

  // Handler: Jump to Direct Message with a User
  const handleSendMessageToUser = (user: UserProfile) => {
    if (user.id !== currentUser.id && isBlockedRelationship(user.id)) {
      showAppToast(
        isBlockedByMe(user.id)
          ? `Unblock ${user.name} to send messages.`
          : 'You cannot send messages to this user.'
      );
      return;
    }
    setViewingProfileUser(null);
    if (activeAudioRoom && !isAudioRoomMinimized) {
      setIsAudioRoomMinimized(true);
    }
    if (activeLiveStream && !isLiveStreamMinimized) {
      setIsLiveStreamMinimized(true);
    }
    setActiveChatUser(user);
    setCurrentScreen('messages');
  };

  // Filter out streams, party rooms, videos, and hosts belonging to users who permanently blocked the current user
  // Also enforce strict active-broadcast check on Live cards so no offline/stale/empty cards appear
  const visibleLiveStreams = liveStreams.filter(
    (s) =>
      s.isLive === true &&
      s.status !== 'closed' &&
      s.status !== 'empty' &&
      s.hostPresent !== false &&
      (s.host.id === currentUser.id || !blockedByUserIds.includes(s.host.id))
  );
  const visiblePartyRooms = partyRooms.filter(
    (r) => r.host.id === currentUser.id || !blockedByUserIds.includes(r.host.id)
  );
  const visibleVideos = videos.filter((v) => {
    const ownerId = v.creatorUid || v.creator?.id;
    if (!ownerId || ownerId === currentUser.id) return true;
    return !blockedByUserIds.includes(ownerId) && !blockedByUserIds.includes(v.creator?.id || '');
  });

  // Derived unread counts and top hosts (excluding users who blocked current user)
  const unreadMessagesCount = conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0);
  const unreadNotificationsCount = notifications.reduce((sum, n) => sum + (n.isRead ? 0 : 1), 0);
  const topHostsList = topBroadcasters
    .map((b) => b.user)
    .filter((u) => u.id === currentUser.id || !blockedByUserIds.includes(u.id));

  // Full Screen Overlays (Splash & Auth)
  if (currentScreen === 'splash') {
    return <SplashScreen onComplete={handleSplashComplete} />;
  }

  if (currentScreen === 'auth') {
    return (
      <AuthScreen
        onSuccess={handleAuthSuccess}
        onSkip={() => {
          setAuthScreenMode('login');
          setAuthPrefillEmail(undefined);
          setCurrentScreen('home');
        }}
        mode={authScreenMode}
        prefillEmail={authPrefillEmail}
        onCancelAddAccount={() => {
          setAuthScreenMode('login');
          setAuthPrefillEmail(undefined);
          setCurrentScreen('profile');
        }}
      />
    );
  }

  // Real-time Admin Enforcement Lockout (Device Ban, Permanent Account Block, or Active ID Suspension)
  const isAccountBlocked = Boolean(currentUser.isBlocked || currentUser.accountStatus === 'blocked');
  const isAccountSuspended = Boolean(
    currentUser.accountStatus === 'suspended' &&
      (!currentUser.suspendedUntil || currentUser.suspendedUntil > Date.now())
  );
  const isDeviceLocked = Boolean(activeDeviceBan || currentUser.isDeviceBanned);

  if (!isAuthorizedAdmin && authenticatedUid && (isDeviceLocked || isAccountBlocked || isAccountSuspended)) {
    const title = isDeviceLocked
      ? 'Device Permanently Banned'
      : isAccountBlocked
        ? 'Account Permanently Blocked'
        : 'Account Suspended';
    const detailReason = isDeviceLocked
      ? activeDeviceBan?.reason || 'This device has been permanently restricted by Lenzo Party Administration.'
      : isAccountBlocked
        ? currentUser.blockReason || 'Your account has been permanently blocked by Lenzo Party Administration.'
        : currentUser.suspendReason || 'Your account ID has been suspended by Lenzo Party Administration.';
    const expiryLabel =
      isAccountSuspended && currentUser.suspendedUntil && currentUser.suspendedUntil > Date.now()
        ? `Suspension ends: ${new Date(currentUser.suspendedUntil).toLocaleString()}`
        : isAccountSuspended
          ? 'Duration: Permanent until reviewed by Administration'
          : null;

    return (
      <div className="min-h-dvh-screen w-full bg-[#090611] text-white flex items-center justify-center p-5">
        <div className="w-full max-w-md rounded-3xl bg-[#160B2B] border border-rose-500/40 p-6 text-center space-y-4 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center mx-auto text-rose-300 text-2xl font-black">
            !
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-black text-white">{title}</h1>
            <p className="text-xs text-rose-200 leading-relaxed">{detailReason}</p>
            {expiryLabel && <p className="text-[11px] font-mono text-amber-300 pt-1">{expiryLabel}</p>}
          </div>
          <div className="p-3 rounded-xl bg-black/40 border border-white/10 text-[11px] font-mono text-[#B9AECF] space-y-1">
            <div>ID: {currentUser.displayId || currentUser.id}</div>
            <div>Device: {currentDeviceId}</div>
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-black transition-all"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const isShowingFullLive = Boolean(activeLiveStream && !isLiveStreamMinimized && currentScreen === 'live_active');
  const isShowingFullAudioRoom = Boolean(activeAudioRoom && !isAudioRoomMinimized && currentScreen === 'audio_room');
  isInActiveBroadcastRef.current = isShowingFullLive || isShowingFullAudioRoom;

  return (
    <div className="min-h-dvh-screen w-full bg-[#090611] text-white flex flex-col md:flex-row antialiased selection:bg-[#F328D5]/30">
      {/* Persistent Live Broadcast Overlay (stays mounted when minimized so audio/video/stream stay connected) */}
      {activeLiveStream && (
        <div className={isShowingFullLive ? 'fixed inset-0 z-50 w-full h-dvh-screen bg-black' : 'hidden'}>
          <Suspense fallback={null}>
            <ActiveLiveScreen
            key={activeLiveStream.id}
            stream={activeLiveStream}
            currentUser={currentUser}
            isMinimized={!isShowingFullLive}
            onMinimize={() => {
              setActiveGiftCelebration(null);
              setIsLiveStreamMinimized(true);
              setCurrentScreen('home');
            }}
            exitSignal={liveStreamExitSignal}
            onClose={() => {
              setActiveGiftCelebration(null);
              setActiveLiveStream(null);
              setIsLiveStreamMinimized(false);
              setActivePKSession(null);
              setCurrentScreen((prev) => (prev === 'live_active' ? 'home' : prev));
            }}
            onUpdateStream={(updatedStream) => {
              setActiveLiveStream(updatedStream);
              setLiveStreams((prev) =>
                updatedStream.status === 'closed' || updatedStream.hostPresent === false
                  ? prev.filter((s) => s.id !== updatedStream.id)
                  : prev.map((s) => (s.id === updatedStream.id ? updatedStream : s))
              );
              // When the Host leaves their own Live Stream, guarantee 5-second automatic Firestore closure
              if (updatedStream.host?.id === currentUser.id) {
                const existingTimer = hostLeftLiveCleanupTimersRef.current.get(updatedStream.id);
                if (updatedStream.status === 'empty' && updatedStream.hostPresent === false) {
                  if (!existingTimer) {
                    const delayMs =
                      typeof updatedStream.closesAt === 'number' && updatedStream.closesAt > 0
                        ? Math.max(0, Math.min(updatedStream.closesAt - Date.now(), PARTY_EMPTY_ROOM_CLEANUP_MS))
                        : PARTY_EMPTY_ROOM_CLEANUP_MS;
                    const timer = setTimeout(() => {
                      hostLeftLiveCleanupTimersRef.current.delete(updatedStream.id);
                      endedLiveIdsRef.current.add(updatedStream.id);
                      backendLiveIdsRef.current.delete(updatedStream.id);
                      setLiveStreams((prev) => prev.filter((s) => s.id !== updatedStream.id));
                      endFirestoreLiveStream(updatedStream.id).catch((err) => {
                        console.warn('[Firestore] Auto-close empty live stream notice:', err);
                      });
                      liveAndRoomService.endLiveStream(updatedStream.id, currentUser.id).catch(() => {});
                    }, delayMs);
                    hostLeftLiveCleanupTimersRef.current.set(updatedStream.id, timer);
                  }
                } else if (updatedStream.status === 'active' && updatedStream.hostPresent === true && existingTimer) {
                  clearTimeout(existingTimer);
                  hostLeftLiveCleanupTimersRef.current.delete(updatedStream.id);
                }
              }
            }}
            onEndLive={(streamId) => {
              const pendingTimer = hostLeftLiveCleanupTimersRef.current.get(streamId);
              if (pendingTimer) {
                clearTimeout(pendingTimer);
                hostLeftLiveCleanupTimersRef.current.delete(streamId);
              }
              setActiveGiftCelebration(null);
              setIsLiveStreamMinimized(false);
              handleEndLive(streamId);
            }}
            onToggleFollow={handleToggleFollow}
            onOpenGiftShop={(recipient) => {
              setGiftRecipient(recipient);
              setIsGiftShopOpen(true);
            }}
            onOpenPK={() => setIsPKInviteModalOpen(true)}
            onSelectUser={(u) => setViewingProfileUser(u)}
            activeGiftCelebration={
              activeGiftCelebration?.streamId === activeLiveStream.id ? activeGiftCelebration : null
            }
            onGiftCelebrationFinished={handleGiftCelebrationFinished}
            activePKSession={activePKSession}
            onForfeitPK={handleForfeitPK}
            onRematchPK={() => setIsPKInviteModalOpen(true)}
            blockedUserIds={blockedUserIds}
            blockedByUserIds={blockedByUserIds}
          />
          </Suspense>
        </div>
      )}

      {/* Persistent Audio Party Room Overlay (stays mounted when minimized so seat, Agora/WebRTC audio & WS stay connected) */}
      {activeAudioRoom && (
        <div className={isShowingFullAudioRoom ? 'fixed inset-0 z-50 w-full h-dvh-screen bg-[#060212]' : 'hidden'}>
          <Suspense fallback={null}>
            <AudioRoomScreen
            key={activeAudioRoom.id}
            room={activeAudioRoom}
            currentUser={currentUser}
            isMinimized={!isShowingFullAudioRoom}
            onMinimize={() => {
              setActiveGiftCelebration(null);
              setIsAudioRoomMinimized(true);
              setCurrentScreen('home');
            }}
            onMiniStateChange={handleAudioMiniStateChange}
            exitSignal={audioRoomExitSignal}
            toggleMicSignal={audioRoomToggleMicSignal}
            onClose={() => {
              setActiveGiftCelebration(null);
              setActiveAudioRoom(null);
              setIsAudioRoomMinimized(false);
              setCurrentScreen((prev) => (prev === 'audio_room' ? 'rooms' : prev));
            }}
            onUpdateRoom={(updatedRoom) => {
              const enforced = enforcePartyRoomSeatPolicy(updatedRoom);
              setActiveAudioRoom(enforced);
              setPartyRooms((prev) =>
                enforced.status === 'closed'
                  ? prev.filter((r) => r.id !== enforced.id)
                  : prev.map((r) => (r.id === enforced.id ? enforced : r))
              );
              // When the Host leaves their own Party Room, guarantee 5-second automatic Firestore room closure
              if (enforced.host?.id === currentUser.id) {
                const existingTimer = hostLeftRoomCleanupTimersRef.current.get(enforced.id);
                if (enforced.status === 'empty' && enforced.hostPresent === false) {
                  if (!existingTimer) {
                    const delayMs =
                      typeof enforced.closesAt === 'number' && enforced.closesAt > 0
                        ? Math.max(0, Math.min(enforced.closesAt - Date.now(), PARTY_EMPTY_ROOM_CLEANUP_MS))
                        : PARTY_EMPTY_ROOM_CLEANUP_MS;
                    const timer = setTimeout(() => {
                      hostLeftRoomCleanupTimersRef.current.delete(enforced.id);
                      endedRoomIdsRef.current.add(enforced.id);
                      backendRoomIdsRef.current.delete(enforced.id);
                      setPartyRooms((prev) => prev.filter((r) => r.id !== enforced.id));
                      deleteFirestorePartyRoom(enforced.id).catch((err) => {
                        console.warn('[Firestore] Auto-close empty party room notice:', err);
                      });
                      liveAndRoomService.endPartyRoom(enforced.id, currentUser.id).catch(() => {});
                    }, delayMs);
                    hostLeftRoomCleanupTimersRef.current.set(enforced.id, timer);
                  }
                } else if (enforced.status === 'active' && enforced.hostPresent === true && existingTimer) {
                  clearTimeout(existingTimer);
                  hostLeftRoomCleanupTimersRef.current.delete(enforced.id);
                }
              }
            }}
            onCloseRoom={(roomId) => {
              const pendingTimer = hostLeftRoomCleanupTimersRef.current.get(roomId);
              if (pendingTimer) {
                clearTimeout(pendingTimer);
                hostLeftRoomCleanupTimersRef.current.delete(roomId);
              }
              setActiveGiftCelebration(null);
              endedRoomIdsRef.current.add(roomId);
              backendRoomIdsRef.current.delete(roomId);
              setPartyRooms((prev) => prev.filter((r) => r.id !== roomId));
              setActiveAudioRoom(null);
              setIsAudioRoomMinimized(false);
              setCurrentScreen((prev) => (prev === 'audio_room' ? 'rooms' : prev));
              deleteFirestorePartyRoom(roomId).catch((err) => {
                console.warn('[Firestore] Party room delete notice:', err);
              });
            }}
            onOpenGiftShop={(recipient) => {
              setGiftRecipient(recipient);
              setIsGiftShopOpen(true);
            }}
            onOpenWallet={() => setIsWalletOpen(true)}
            onSelectUser={(u) => setViewingProfileUser(u)}
            onOpenPK={handleOpenPKFromNav}
            activeGiftCelebration={
              activeGiftCelebration?.roomId === activeAudioRoom.id ? activeGiftCelebration : null
            }
            onGiftCelebrationFinished={handleGiftCelebrationFinished}
            blockedUserIds={blockedUserIds}
            blockedByUserIds={blockedByUserIds}
            blockedUsers={blockedUsers}
            activeRoomKicks={activeRoomKicks}
            onBlockUser={handleBlockUser}
            onUnblockUser={handleUnblockUser}
            conversations={conversations}
            unreadMessagesCount={unreadMessagesCount}
          />
          </Suspense>
        </div>
      )}

      {/* Compact Blue Neon Floating Mini-Player Bar (Party Room Minimized) */}
      {activeAudioRoom && !isShowingFullAudioRoom && (
        <div className="fixed bottom-[76px] md:bottom-5 right-3 left-3 sm:left-auto sm:w-80 z-[48] animate-fade-in">
          <div className="flex items-center gap-2.5 p-2 pr-2.5 rounded-2xl bg-[#07152F]/95 backdrop-blur-xl border border-[#00D4FF]/60 shadow-[0_8px_28px_rgba(0,168,255,0.4)]">
            <button
              type="button"
              onClick={() => {
                setIsAudioRoomMinimized(false);
                setCurrentScreen('audio_room');
              }}
              className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
              title="Tap to return to Party Room"
            >
              <div className="relative shrink-0">
                {activeAudioRoom.host?.avatar ? (
                  <img
                    src={activeAudioRoom.host.avatar}
                    alt={activeAudioRoom.title}
                    className="w-10 h-10 rounded-full object-cover ring-2 ring-[#00D4FF] shadow-[0_0_12px_rgba(0,212,255,0.65)]"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#00A8FF] to-[#2563EB] ring-2 ring-[#00D4FF] flex items-center justify-center text-xs font-black">
                    {(activeAudioRoom.title || 'P').charAt(0).toUpperCase()}
                  </div>
                )}
                <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#07152F] animate-pulse" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-black text-white truncate leading-tight">
                  {activeAudioRoom.title}
                </p>
                <p className="text-[10px] font-bold text-cyan-300 truncate flex items-center gap-1 mt-0.5">
                  <Radio className="w-3 h-3 text-[#00D4FF] shrink-0 animate-pulse" />
                  <span>
                    {audioRoomMiniMeta.isSeated
                      ? audioRoomMiniMeta.isMicMuted
                        ? 'On Seat • Mic Muted'
                        : 'On Seat • Mic Live'
                      : `Party Live • ${audioRoomMiniMeta.participantCount} online`}
                  </span>
                </p>
              </div>
            </button>

            {audioRoomMiniMeta.isSeated && (
              <button
                type="button"
                onClick={() => setAudioRoomToggleMicSignal((n) => n + 1)}
                className={`w-8 h-8 rounded-full border flex items-center justify-center shrink-0 transition-all active:scale-95 ${
                  audioRoomMiniMeta.isMicMuted
                    ? 'bg-rose-950/90 border-rose-500/60 text-rose-300'
                    : 'bg-[#0C2A57] border-[#00D4FF]/60 text-cyan-200'
                }`}
                title={audioRoomMiniMeta.isMicMuted ? 'Unmute Mic' : 'Mute Mic'}
              >
                {audioRoomMiniMeta.isMicMuted ? (
                  <MicOff className="w-3.5 h-3.5" />
                ) : (
                  <Mic className="w-3.5 h-3.5" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setIsAudioRoomMinimized(false);
                setCurrentScreen('audio_room');
              }}
              className="w-8 h-8 rounded-full bg-[#0C2A57] hover:bg-[#133C7A] border border-[#00D4FF]/55 text-cyan-200 flex items-center justify-center shrink-0 transition-all active:scale-95"
              title="Restore Full Screen"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setAudioRoomExitSignal((n) => n + 1)}
              className="w-8 h-8 rounded-full bg-rose-600/80 hover:bg-rose-600 border border-rose-400/45 text-white flex items-center justify-center shrink-0 transition-all active:scale-95"
              title="Exit Party Room"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Compact Blue Neon Floating Mini-Player Bar (Solo Live Minimized) */}
      {activeLiveStream && !isShowingFullLive && (
        <div className="fixed bottom-[76px] md:bottom-5 right-3 left-3 sm:left-auto sm:w-80 z-[48] animate-fade-in">
          <div className="flex items-center gap-2.5 p-2 pr-2.5 rounded-2xl bg-[#07152F]/95 backdrop-blur-xl border border-[#00D4FF]/60 shadow-[0_8px_28px_rgba(0,168,255,0.4)]">
            <button
              type="button"
              onClick={() => {
                setIsLiveStreamMinimized(false);
                setCurrentScreen('live_active');
              }}
              className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
              title="Tap to return to Live Broadcast"
            >
              <div className="relative shrink-0">
                {activeLiveStream.host?.avatar ? (
                  <img
                    src={activeLiveStream.host.avatar}
                    alt={activeLiveStream.title}
                    className="w-10 h-10 rounded-full object-cover ring-2 ring-[#00D4FF] shadow-[0_0_12px_rgba(0,212,255,0.65)]"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#00A8FF] to-[#2563EB] ring-2 ring-[#00D4FF] flex items-center justify-center text-xs font-black">
                    {(activeLiveStream.host?.name || 'L').charAt(0).toUpperCase()}
                  </div>
                )}
                <span className="absolute -bottom-0.5 -right-0.5 px-1 rounded-full bg-rose-600 text-[7px] font-black text-white border border-[#07152F]">
                  LIVE
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-black text-white truncate leading-tight">
                  {activeLiveStream.title}
                </p>
                <p className="text-[10px] font-bold text-cyan-300 truncate flex items-center gap-1 mt-0.5">
                  <Radio className="w-3 h-3 text-[#00D4FF] shrink-0 animate-pulse" />
                  <span>{activeLiveStream.host?.name} • Connected</span>
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsLiveStreamMinimized(false);
                setCurrentScreen('live_active');
              }}
              className="w-8 h-8 rounded-full bg-[#0C2A57] hover:bg-[#133C7A] border border-[#00D4FF]/55 text-cyan-200 flex items-center justify-center shrink-0 transition-all active:scale-95"
              title="Restore Live Screen"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setLiveStreamExitSignal((n) => n + 1)}
              className="w-8 h-8 rounded-full bg-rose-600/80 hover:bg-rose-600 border border-rose-400/45 text-white flex items-center justify-center shrink-0 transition-all active:scale-95"
              title={activeLiveStream.host.id === currentUser.id ? 'End Live Broadcast' : 'Leave Live'}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
      
      {/* Desktop Persistent Left Sidebar (Visible on md: and up) */}
      <DesktopSidebar
        currentScreen={currentScreen}
        currentUser={currentUser}
        onNavigate={(screen) => {
          if (screen === 'profile') {
            setNavigatingProfileUser(null);
          }
          setCurrentScreen(screen);
        }}
        onOpenCreateLive={() => {
          setCurrentScreen('create_live');
        }}
        onOpenCreateRoom={() => {
          setCurrentScreen('create_room');
        }}
        onOpenWallet={() => setIsWalletOpen(true)}
        onOpenGiftShop={() => {
          setGiftRecipient(null);
          setIsGiftShopOpen(true);
        }}
        onOpenPKModal={handleOpenPKFromNav}
        onOpenVIP={() => setIsVIPOpen(true)}
        onLogout={handleLogout}
        isAdmin={isAuthorizedAdmin}
        onOpenAdminPanel={() => setIsAdminProgressionOpen(true)}
        unreadMessagesCount={unreadMessagesCount}
      />

      {/* Main Responsive Application Area */}
      <div className="flex-1 flex flex-col min-h-dvh-screen min-w-0 bg-[#090611] relative">
        {/* Primary Screen Render Router wrapped with Universal Pull-to-Refresh */}
        <PullToRefresh onRefresh={handleGlobalAppRefresh}>
          <main className="flex-1 w-full min-w-0">
          {currentScreen === 'home' && (
            <HomeScreen
              currentUser={currentUser}
              liveStreams={visibleLiveStreams}
              partyRooms={visiblePartyRooms}
              topHosts={topHostsList}
              topBroadcasters={topBroadcasters}
              onSelectLive={handleSelectLive}
              onSelectRoom={handleSelectRoom}
              onSelectUser={(u) => setViewingProfileUser(u)}
              onNavigate={(s) => setCurrentScreen(s)}
              onOpenPK={handleOpenPKFromNav}
              onOpenGiftShop={() => {
                setGiftRecipient(null);
                setIsGiftShopOpen(true);
              }}
              onOpenMicMenu={handleOpenMicMenu}
              onToggleFollow={handleToggleFollow}
              onSendMessage={handleSendMessageToUser}
              isAdmin={isAuthorizedAdmin}
              onOpenAdminPanel={() => setIsAdminProgressionOpen(true)}
              onOpenNotifications={() => setIsNotificationsOpen(true)}
              unreadNotificationsCount={unreadNotificationsCount}
            />
          )}

          {(currentScreen === 'party' || currentScreen === 'rooms') && (
            <RoomsScreen
              partyRooms={visiblePartyRooms}
              onSelectRoom={handleSelectRoom}
              onNavigate={(s) => setCurrentScreen(s)}
              onOpenCreateRoom={() => setCurrentScreen('create_room')}
              onOpenSearch={() => setIsSearchOpen(true)}
              onOpenMicMenu={handleOpenMicMenu}
              onOpenNotifications={() => setIsNotificationsOpen(true)}
              unreadNotificationsCount={unreadNotificationsCount}
            />
          )}

          {currentScreen === 'create_live' && (
            <Suspense fallback={null}>
              <CreateLiveScreen
                currentUser={currentUser}
                onClose={() => setCurrentScreen('home')}
                onStartLive={handleStartLive}
              />
            </Suspense>
          )}

          {currentScreen === 'create_room' && (
            <Suspense fallback={null}>
              <CreateRoomScreen
                currentUser={currentUser}
                onClose={() => setCurrentScreen('rooms')}
                onCreateRoom={handleCreateRoom}
              />
            </Suspense>
          )}

          {currentScreen === 'rankings' && (
            <Suspense fallback={null}>
              <RankingsScreen
                currentUser={currentUser}
                onNavigate={(s) => setCurrentScreen(s)}
                onSelectUser={(u) => setViewingProfileUser(u)}
              />
            </Suspense>
          )}

          {currentScreen === 'store' && (
            <Suspense fallback={null}>
              <StoreScreen
                currentUser={currentUser}
                onNavigate={(s) => setCurrentScreen(s)}
                onOpenWallet={() => setIsWalletOpen(true)}
                onOpenVIP={() => setIsVIPOpen(true)}
                onUpdateUserBalance={(newCoins, newDiamonds) => {
                  setCurrentUser((prev) => ({
                    ...prev,
                    coins: newCoins,
                    diamonds: newDiamonds,
                  }));
                }}
                onCoinsSpent={(coinsSpent, reason) => {
                  // Wallet deduction + 1:1 spend-backed level progression already committed atomically inside purchaseStoreProduct.
                  // Only mirror idempotently to Express analytics without mutating VIP or running a second Firestore write.
                  if (!currentUser.id || coinsSpent <= 0) return;
                  const txId = `store_prog_${currentUser.id}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
                  void mirrorProgressionSpendToServer(currentUser.id, coinsSpent, {
                    transactionId: txId,
                    reason,
                    userSnapshot: {
                      name: currentUser.name,
                      avatar: currentUser.avatar,
                      email: currentUser.email,
                    },
                  });
                }}
              />
            </Suspense>
          )}

          {(currentScreen === 'messages' || currentScreen === 'chat' || currentScreen === 'inbox') && (
            <Suspense fallback={null}>
              <MessagesScreen
                currentUser={currentUser}
                conversations={conversations}
                onNavigate={(s) => setCurrentScreen(s)}
                onSelectUser={(u) => setViewingProfileUser(u)}
                onOpenGiftShop={(u) => {
                  setGiftRecipient(u);
                  setIsGiftShopOpen(true);
                }}
                activeChatUser={activeChatUser}
                onCloseChat={() => setActiveChatUser(null)}
                blockedUsers={blockedUsers}
                blockedByUserIds={blockedByUserIds}
                onBlockUser={handleBlockUser}
                onUnblockUser={handleUnblockUser}
              />
            </Suspense>
          )}

          {currentScreen === 'videos' && (
            <Suspense fallback={null}>
              <VideoFeedScreen
                videos={visibleVideos}
                currentUser={currentUser}
                onOpenGiftShop={(recipient) => {
                  setGiftRecipient(recipient);
                  setIsGiftShopOpen(true);
                }}
                onSelectUser={(u) => setViewingProfileUser(u)}
                onUploadClick={handleOpenPlusUpload}
                onUpdateVideo={(updated) => {
                  setVideos((prev) => prev.map((v) => (v.id === updated.id ? updated : v)));
                }}
                onDeleteVideo={(deletedId) => {
                  setFirestoreReels((prev) => prev.filter((v) => v.id !== deletedId));
                  setExtraPagedReels((prev) => prev.filter((v) => v.id !== deletedId));
                  setLegacyPostVideos((prev) => prev.filter((v) => v.id !== deletedId));
                  setVideos((prev) => prev.filter((v) => v.id !== deletedId));
                }}
                hasMoreVideos={hasMoreReels}
                isLoadingMore={isLoadingMoreReels}
                onLoadMoreVideos={handleLoadMoreReels}
                activeGiftCelebration={
                  activeGiftCelebration?.screenScope === 'videos' ? activeGiftCelebration : null
                }
                onGiftCelebrationFinished={handleGiftCelebrationFinished}
              />
            </Suspense>
          )}

          {currentScreen === 'upload_video' && (
            <Suspense fallback={null}>
              <UploadVideoScreen
                currentUser={currentUser}
                initialVideoUrl={stagedVideoData?.url}
                initialFile={stagedVideoData?.file}
                onClose={() => {
                  if (stagedVideoData?.url?.startsWith('blob:')) {
                    URL.revokeObjectURL(stagedVideoData.url);
                  }
                  setStagedVideoData(null);
                  setCurrentScreen('videos');
                }}
                onUploadSuccess={(newVideo) => {
                  if (stagedVideoData?.url?.startsWith('blob:')) {
                    URL.revokeObjectURL(stagedVideoData.url);
                  }
                  const existingStored = profileService.getStoredVideos().filter((v) => v.id !== newVideo.id);
                  profileService.saveStoredVideos([newVideo, ...existingStored]);
                  setFirestoreReels((prev) => [newVideo, ...prev.filter((v) => v.id !== newVideo.id)]);
                  setVideos((prev) => [newVideo, ...prev.filter((v) => v.id !== newVideo.id)]);
                  setStagedVideoData(null);
                  setCurrentScreen('videos');
                }}
              />
            </Suspense>
          )}

          {currentScreen === 'profile' && (
            <Suspense fallback={null}>
              <ProfileScreen
                currentUser={currentUser}
                viewingUser={navigatingProfileUser}
                conversations={conversations}
                onBack={() => {
                  setNavigatingProfileUser(null);
                  setCurrentScreen('home');
                }}
                onSelectUser={(u) => {
                  setNavigatingProfileUser(u);
                }}
                onSendMessage={handleSendMessageToUser}
                onSendGift={(u) => {
                  setGiftRecipient(u);
                  setIsGiftShopOpen(true);
                }}
                onUpdateProfile={handleUpdateProfile}
                onNavigate={(s) => {
                  if (s !== 'profile') {
                    setNavigatingProfileUser(null);
                  }
                  setCurrentScreen(s);
                }}
                onOpenWallet={() => setIsWalletOpen(true)}
                onOpenVIP={() => {
                  setLevelVIPInitialTab('vip');
                  setIsLevelVIPOpen(true);
                }}
                onOpenLevelVIP={(tab) => {
                  setLevelVIPInitialTab(tab || 'roadmap');
                  setIsLevelVIPOpen(true);
                }}
                isAdmin={isAuthorizedAdmin}
                onOpenAdminPanel={() => setIsAdminProgressionOpen(true)}
                userVideos={visibleVideos}
                onSelectVideo={(_v) => setCurrentScreen('videos')}
                onOpenUploadVideo={handleOpenPlusUpload}
                onDeleteVideo={async (id) => {
                  const target = videos.find((v) => v.id === id);
                  if (target && (target.creatorUid === currentUser.id || target.creator.id === currentUser.id)) {
                    await deleteOwnReel(target).catch(() => {});
                  }
                  setFirestoreReels((prev) => prev.filter((v) => v.id !== id));
                  setExtraPagedReels((prev) => prev.filter((v) => v.id !== id));
                  setLegacyPostVideos((prev) => prev.filter((v) => v.id !== id));
                  setVideos((prev) => prev.filter((v) => v.id !== id));
                }}
                onOpenAccountSwitcher={() => setIsAccountSwitcherOpen(true)}
                blockedUsers={blockedUsers}
                blockedByUserIds={blockedByUserIds}
                onBlockUser={handleBlockUser}
                onUnblockUser={handleUnblockUser}
              />
            </Suspense>
          )}

          {currentScreen === 'settings' && (
            <Suspense fallback={null}>
              <SettingsScreen
                currentUser={currentUser}
                onNavigate={(s) => setCurrentScreen(s)}
                onLogout={handleLogout}
                onOpenWallet={() => setIsWalletOpen(true)}
                onOpenAccountSwitcher={() => setIsAccountSwitcherOpen(true)}
                isAdmin={isAuthorizedAdmin}
                onOpenAdminProgression={() => setIsAdminProgressionOpen(true)}
                blockedUsers={blockedUsers}
                onUnblockUser={handleUnblockUser}
                moderators={myModerators}
                onRemoveModerator={handleRemoveModerator}
                onUpdateProfile={(updated) => {
                  setCurrentUser(updated);
                  saveStoredUserProfile(updated);
                }}
              />
            </Suspense>
          )}

          </main>
        </PullToRefresh>

        {/* Mobile Fixed Bottom Navigation Bar (7 Buttons: Home, Rooms, Store, +, Videos, Chat, Profile) */}
        <BottomNav
          currentScreen={currentScreen}
          onNavigate={(screen) => {
            if (screen === 'profile') {
              setNavigatingProfileUser(null);
            }
            setCurrentScreen(screen);
          }}
          onOpenCreate={handleOpenPlusUpload}
          unreadMessagesCount={unreadMessagesCount}
          storeNotificationCount={0}
        />
      </div>

      {/* Global Modals & Interactive Sheets */}
      
      {/* 1. Microphone Button Selection Modal: Exactly 2 options (1. GO LIVE, 2. CREATE ROOM) */}
      <MicSelectionModal
        isOpen={isMicSelectionOpen}
        onClose={() => setIsMicSelectionOpen(false)}
        onSelectGoLive={() => {
          setCurrentScreen('create_live');
        }}
        onSelectCreateRoom={() => {
          setCurrentScreen('create_room');
        }}
      />

      {/* 2. Plus (+) Button Selection Modal: Dedicated to Video Upload only (1. CAMERA, 2. GALLERY) */}
      <VideoUploadSourceModal
        isOpen={isVideoSourceModalOpen}
        onClose={() => setIsVideoSourceModalOpen(false)}
        onSelectCamera={() => setIsCameraRecorderOpen(true)}
        onSelectGalleryFile={handleGalleryFileSelected}
      />

      {/* 3. In-App Device Camera Video Recorder with review, retake, and continue */}
      <CameraRecorderModal
        isOpen={isCameraRecorderOpen}
        onClose={() => setIsCameraRecorderOpen(false)}
        onRecordingComplete={handleCameraRecordingComplete}
      />

      {/* 2. Gift Shop & Sending Panel */}
      <GiftShopModal
        isOpen={isGiftShopOpen}
        onClose={() => setIsGiftShopOpen(false)}
        currentUser={currentUser}
        recipientUser={giftRecipient}
        seatedRecipients={partySeatedRecipients}
        gifts={gifts}
        onSendGift={handleSendGift}
        onOpenWallet={() => setIsWalletOpen(true)}
      />

      {/* Fallback Full-Screen Gift Overlay ONLY for gifts sent outside Party Room / Live / Reels */}
      {!isShowingFullAudioRoom && !isShowingFullLive && currentScreen !== 'videos' && (
        <FullScreenGiftOverlay
          latestEvent={activeGiftCelebration?.screenScope === 'global' ? activeGiftCelebration : null}
          positionMode="fixed"
          scopeId="global"
          onEventFinished={handleGiftCelebrationFinished}
        />
      )}

      {/* 3. PK Battle Arena Modal */}
      <PKBattleModal
        isOpen={isPKModalOpen}
        onClose={() => setIsPKModalOpen(false)}
        currentUser={currentUser}
        onOpenGiftShop={(r) => {
          setGiftRecipient(r);
          setIsGiftShopOpen(true);
        }}
      />

      {/* 4. Wallet & Coins Recharge Modal (only fetch & mount when opened) */}
      {isWalletOpen && (
        <Suspense fallback={null}>
          <WalletModal
            isOpen={isWalletOpen}
            onClose={() => setIsWalletOpen(false)}
            currentUser={currentUser}
            onRechargeSuccess={handleRechargeSuccess}
            onSendMessage={handleSendMessageToUser}
          />
        </Suspense>
      )}

      {/* 5. 100-LEVEL, 12-VIP, 6-SUPER-VIP & ACHIEVEMENT VAULT MODAL (only fetch & mount when opened) */}
      {isLevelVIPOpen && (
        <Suspense fallback={null}>
          <LevelAndVIPModal
            isOpen={isLevelVIPOpen}
            onClose={() => setIsLevelVIPOpen(false)}
            currentUser={currentUser}
            initialTab={levelVIPInitialTab}
            onOpenAdminPanel={() => setIsAdminProgressionOpen(true)}
            onUpdateUser={(updated) => {
              setCurrentUser((prev) => {
                const next = { ...prev, ...updated };
                saveStoredUserProfile(next);
                return next;
              });
            }}
          />
        </Suspense>
      )}

      {/* 5b. Multi-Milestone Level Up Celebration Modal */}
      <LevelUpCelebrationModal
        isOpen={!!levelUpData}
        onClose={() => setLevelUpData(null)}
        oldLevel={levelUpData?.oldLevel || 1}
        newLevel={levelUpData?.newLevel || 2}
        coinsSpent={levelUpData?.coinsSpent || 0}
        userAvatar={currentUser.avatar}
        userName={currentUser.name}
        unlockedVipFrames={levelUpData?.unlockedVipFrames}
        unlockedSuperVipFrames={levelUpData?.unlockedSuperVipFrames}
        newlyEarnedAchievements={levelUpData?.newlyEarnedAchievements}
        onOpenRoadmap={() => {
          setLevelVIPInitialTab('roadmap');
          setIsLevelVIPOpen(true);
        }}
        onEquipVipFrame={async (tier) => {
          const res = await equipVipFrame(currentUser.id, tier);
          if (res.success) {
            setCurrentUser((prev) => {
              const next = {
                ...prev,
                activeFrameType: 'vip' as const,
                equippedVipFrame: tier,
                equippedSuperVipFrame: 0,
                vipLevel: Math.max(prev.vipLevel || 0, tier),
                isVIP: true,
              };
              saveStoredUserProfile(next);
              return next;
            });
          }
        }}
        onEquipSuperVipFrame={async (tier) => {
          const res = await equipSuperVipFrame(currentUser.id, tier);
          if (res.success) {
            setCurrentUser((prev) => {
              const next = {
                ...prev,
                activeFrameType: 'super_vip' as const,
                equippedSuperVipFrame: tier,
                equippedVipFrame: 0,
                superVipLevel: Math.max(prev.superVipLevel || 0, tier),
                isSuperVIP: true,
              };
              saveStoredUserProfile(next);
              return next;
            });
          }
        }}
      />

      {/* 5c. Super Admin Panel (Strictly locked to verified malikyaqobniazgudara@gmail.com; only fetch when opened) */}
      {isAuthorizedAdmin && isAdminProgressionOpen && (
        <Suspense fallback={null}>
          <AdminProgressionModal
            isOpen={isAdminProgressionOpen}
            onClose={() => {
              setIsAdminProgressionOpen(false);
              try {
                if ((window.location.pathname || '').toLowerCase().startsWith('/admin')) {
                  window.history.replaceState({}, '', '/');
                }
              } catch {
                // ignore
              }
            }}
            currentUserEmail={liveAuthEmail || currentUser.email}
          />
        </Suspense>
      )}

      {/* VIP Membership Privileges Modal */}
      <VIPModal
        isOpen={isVIPOpen}
        onClose={() => setIsVIPOpen(false)}
        currentUser={currentUser}
        onUpgradeVIP={handleUpgradeVIP}
      />

      {/* 6. Search & Discovery Modal */}
      <SearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        liveStreams={visibleLiveStreams}
        partyRooms={visiblePartyRooms}
        users={topHostsList}
        onSelectLive={handleSelectLive}
        onSelectRoom={handleSelectRoom}
        onSelectUser={(u) => setViewingProfileUser(u)}
      />

      {/* 7. Notifications Center Modal */}
      <NotificationsModal
        isOpen={isNotificationsOpen}
        onClose={() => setIsNotificationsOpen(false)}
        notifications={notifications}
        onNotificationAction={handleNotificationDeepAction}
        onMarkAllRead={() => {
          const uid = auth.currentUser?.uid;
          if (!uid) return;
          const unreadIds = notifications.filter((n) => !n.isRead).map((n) => n.id);
          if (unreadIds.length > 0) {
            void markAllNotificationsAsRead(uid, unreadIds);
          }
        }}
      />

      {/* 8. User / Host Profile Detail Modal */}
      <UserProfileModal
        user={viewingProfileUser}
        currentUserId={currentUser.id}
        isOpen={!!viewingProfileUser}
        onClose={() => setViewingProfileUser(null)}
        onToggleFollow={handleToggleFollow}
        onSendMessage={handleSendMessageToUser}
        onSendGift={(u) => {
          setGiftRecipient(u);
          setIsGiftShopOpen(true);
        }}
        isBlocked={isBlockedByMe(viewingProfileUser?.id)}
        isBlockedByTarget={isBlockedByTarget(viewingProfileUser?.id)}
        onBlockUser={handleBlockUser}
        onUnblockUser={handleUnblockUser}
        onViewFullProfile={(u) => {
          if (isBlockedByTarget(u.id)) {
            setViewingProfileUser(null);
            showAppToast('You cannot view this user\'s profile or videos.');
            return;
          }
          setViewingProfileUser(null);
          if (activeAudioRoom && !isAudioRoomMinimized) {
            setIsAudioRoomMinimized(true);
          }
          if (activeLiveStream && !isLiveStreamMinimized) {
            setIsLiveStreamMinimized(true);
          }
          setNavigatingProfileUser(u);
          setCurrentScreen('profile');
        }}
      />

      {/* 8b. PK Host Invite Modal (for Live / Party PK battles) */}
      <PKHostInviteModal
        isOpen={isPKInviteModalOpen}
        onClose={() => setIsPKInviteModalOpen(false)}
        currentUser={currentUser}
        activeHost={activeLiveStream?.host || activeAudioRoom?.host || currentUser}
        onMatchStarted={(session) => {
          setActivePKSession(session);
          setIsPKInviteModalOpen(false);
        }}
      />

      {/* 9. Global Real-Time PK Challenge Invitation Popup */}
      <PKIncomingChallengeModal
        invitation={incomingPKInvite}
        onAccept={handleAcceptPKInvite}
        onDecline={handleDeclinePKInvite}
      />

      {/* 10. Global PK Battle Winner Announcement Modal */}
      <PKWinnerAnnouncementModal
        session={pkWinnerSession}
        currentUser={currentUser}
        isOpen={!!pkWinnerSession}
        onClose={() => setPkWinnerSession(null)}
        onRematch={() => {
          setPkWinnerSession(null);
          handleOpenPKFromNav();
        }}
        onViewHistory={() => {
          setPkWinnerSession(null);
          setCurrentScreen('profile');
        }}
      />

      {/* 11. Multi-Account Switcher Modal (Max 5 Saved Accounts) */}
      <AccountSwitcherModal
        isOpen={isAccountSwitcherOpen}
        currentUser={currentUser}
        onClose={() => setIsAccountSwitcherOpen(false)}
        onSwitchAccount={handleSwitchAccount}
        onAddAccount={handleAddAccount}
      />

      {/* 12. One-Time "Secure Your Account" Email/Password Linking Card for Google Users */}
      {showSecurePasswordModal && authenticatedUid && auth.currentUser?.email && (
        <SecureAccountPasswordCard
          email={auth.currentUser.email}
          userName={currentUser.name}
          onSuccess={({ providerIds, profile }) => {
            setCurrentUser((prev) => {
              const next: UserProfile = {
                ...prev,
                ...(profile || {}),
                providerIds,
                passwordRegistered: true,
              };
              saveStoredUserProfile(next);
              return next;
            });
            setShowSecurePasswordModal(false);
            showAppToast('Password registered! You can now log in with Email & Password or Google.');
          }}
          onLater={() => {
            if (authenticatedUid) {
              dismissedPasswordPromptUidsRef.current.add(authenticatedUid);
            }
            setShowSecurePasswordModal(false);
          }}
        />
      )}

      {/* Optional Non-Blocking App Update Banner (for older supported versions only) */}
      {(() => {
        const evalRes = versionCheckResult?.evaluation;
        if (!evalRes || evalRes.status !== 'update_available') return null;
        const versionKey =
          evalRes.platform === 'android'
            ? `android:${evalRes.latestVersionCode}`
            : `web:${evalRes.latestWebVersion}`;
        if (dismissedOptionalVersionKey === versionKey) return null;
        return (
          <div className="fixed bottom-[76px] sm:bottom-5 left-1/2 -translate-x-1/2 z-[140] w-[92vw] max-w-md px-3.5 py-2.5 rounded-2xl bg-[#160b29]/95 border border-amber-400/45 shadow-[0_12px_36px_rgba(0,0,0,0.75)] backdrop-blur-md flex items-center justify-between gap-2.5">
            <div className="min-w-0 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-400/20 text-amber-300 flex items-center justify-center shrink-0">
                <Download className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">
                  Update Available (v
                  {evalRes.platform === 'android' ? evalRes.latestVersionName : evalRes.latestWebVersion})
                </div>
                <div className="text-[11px] text-[#C5B9DE] truncate">{evalRes.message}</div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {evalRes.platform === 'android' ? (
                <a
                  href={evalRes.playStoreUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1.5 rounded-lg bg-[#FFC84A] hover:bg-[#f5bc38] text-[#0B0716] text-[11px] font-bold"
                >
                  Update
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="px-2.5 py-1.5 rounded-lg bg-[#FFC84A] hover:bg-[#f5bc38] text-[#0B0716] text-[11px] font-bold"
                >
                  Refresh
                </button>
              )}
              <button
                type="button"
                aria-label="Dismiss update notice"
                onClick={() => {
                  setDismissedOptionalVersionKey(versionKey);
                  try {
                    sessionStorage.setItem('lenzo_dismissed_update_version', versionKey);
                  } catch {
                    // ignore storage errors
                  }
                }}
                className="p-1 rounded-lg text-[#B9AECF] hover:text-white hover:bg-white/10"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );
      })()}

      {/* Mandatory App Update Modal (ONLY when below minSupportedVersionCode / minSupportedWebVersion) */}
      {versionCheckResult?.evaluation.status === 'mandatory_update' && (
        <div className="fixed inset-0 z-[220] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-[#160C25] border border-amber-400/40 p-6 text-center space-y-4 shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-400/40 text-amber-300 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-black text-white">Update Required</h2>
              <p className="text-xs text-[#C5B9DE] leading-relaxed">
                {versionCheckResult.evaluation.message}
              </p>
            </div>
            <div className="rounded-xl bg-[#0B0716] border border-white/10 p-3 text-[11px] font-mono text-[#B4A9D1] space-y-1">
              <div>
                Installed: v{versionCheckResult.evaluation.clientVersionName}
                {versionCheckResult.evaluation.clientVersionCode
                  ? ` (Build ${versionCheckResult.evaluation.clientVersionCode})`
                  : ''}
              </div>
              <div className="text-[#FFC84A]">
                Required: v
                {versionCheckResult.evaluation.platform === 'android'
                  ? `${versionCheckResult.evaluation.minSupportedVersionName} (Build ${versionCheckResult.evaluation.minSupportedVersionCode}+)`
                  : `${versionCheckResult.evaluation.minSupportedWebVersion}+`}
              </div>
            </div>
            <div className="flex flex-col gap-2 pt-1">
              {versionCheckResult.evaluation.platform === 'android' ? (
                <a
                  href={versionCheckResult.evaluation.playStoreUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 rounded-xl bg-[#FFC84A] hover:bg-[#f5bc38] text-[#0B0716] text-xs font-black flex items-center justify-center gap-1.5"
                >
                  <Download className="w-4 h-4" />
                  <span>Update on Google Play</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="w-full py-2.5 rounded-xl bg-[#FFC84A] hover:bg-[#f5bc38] text-[#0B0716] text-xs font-black flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Reload Latest Web App</span>
                </button>
              )}
              <button
                type="button"
                disabled={isRecheckingVersion}
                onClick={() => void runVersionCompatibilityCheck(true)}
                className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRecheckingVersion ? 'animate-spin' : ''}`} />
                <span>{isRecheckingVersion ? 'Checking...' : 'Retry Compatibility Check'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Toast Feedback Banner */}
      {appToast && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-[150] px-4 py-2.5 rounded-2xl bg-[#160b29]/95 border border-rose-500/40 text-white text-xs font-bold shadow-[0_12px_32px_rgba(0,0,0,0.65)] backdrop-blur-md text-center max-w-[90vw]">
          {appToast}
        </div>
      )}

      {/* Universal Heads-Up Push Notification Banner */}
      <PushNotificationBanner
        notification={activePushBanner}
        onDismiss={handleDismissPushBanner}
        onOpen={(notif) => handleNotificationDeepAction(notif)}
      />
    </div>
  );
}
