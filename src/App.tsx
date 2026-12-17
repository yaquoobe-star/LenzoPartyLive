import React, { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react';
import { Maximize2, X, Radio, Download, RefreshCw, Mic, MicOff } from 'lucide-react';
import { 
  ScreenType, 
  UserProfile, 
  LiveStream, 
  PartyRoom, 
  GiftItem,
  GiftCelebrationEvent,
  Conversation,
  PKMatchSession,
  PKMatchInvitation,
  VideoItem,
  BroadcasterRankingEntry,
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
  syncUserInFirestore,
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
import { 
  subscribeFirestoreLiveStreams, 
  subscribeFirestoreVideos,
  createFirestoreLiveStream,
  endFirestoreLiveStream,
  cleanupStaleOwnFirestoreSessions,
  syncFirestoreFollow
} from './services/firestoreService';
import {
  sendFirestoreLiveGiftEvent,
} from './services/firestoreRealtimeService';
import { liveAndRoomService } from './services/liveAndRoomService';
import { PARTY_EMPTY_ROOM_CLEANUP_MS } from './shared/roomLifecycleConfig';
import {
  processBatchGiftTransaction,
  subscribeUserWallet,
  subscribeUserEarnings,
  subscribeWalletSettings,
  DEFAULT_WALLET_SETTINGS,
} from './services/walletService';
import {
  INSUFFICIENT_COINS_COMBO_STOPPED_MESSAGE,
  calculateComboPurchasePlan,
} from './shared/financialEngine';
import {
  hydrateGiftCacheFromDeviceStorage,
  installAllGiftsToDeviceCache,
  warmAppFeatureModules,
} from './services/giftCacheService';
import type { SendGiftSettlementResult } from './types';
import {
  BlockedUserRecord,
  blockUser,
  unblockUser,
  subscribeBlockedByMe,
  subscribeBlockedMe,
} from './services/blockService';
import {
  assignHostModerator,
  MAX_HOST_MODERATORS,
  subscribeHostModerators,
  removeHostModerator,
} from './services/roomModerationService';
import { getFirebaseUserEmail, getOrCreateDeviceId, isAuthorizedAdminEmail } from './utils/adminAuth';
import { BannedDeviceRecord, subscribeDeviceBanStatus } from './services/adminService';
import {
  mergeEffectiveGiftCatalog,
  subscribeGiftCatalogOverrides,
} from './services/superAdminService';
import { App as CapacitorApp } from '@capacitor/app';
import {
  BackendVersionCheckResult,
  checkBackendVersionCompatibility,
} from './services/versionService';
import { openPlayStoreForAppUpdate } from './services/playUpdatePlugin';
import type { PlatformStaffRecord } from './types';
import {
  formatBanCountdown,
  getEffectiveStaffPermissions,
  hasPlatformModerationPower,
  isGhostModeActive,
  startVisiblePlatformStaffSync,
  subscribeMyPlatformStaffRole,
} from './services/platformModerationService';

// Common Components
import { BottomNav } from './components/common/BottomNav';
import { DesktopSidebar } from './components/common/DesktopSidebar';
import { UserProfileModal } from './components/common/UserProfileModal';
import { ModeratorHubModal } from './components/common/ModeratorActionPanel';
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
const CreatePartyRoomScreen = lazyWithRetry(() =>
  import('./components/screens/CreatePartyRoomScreen').then((m) => ({ default: m.CreatePartyRoomScreen }))
);
const PartyRoomScreen = lazyWithRetry(() =>
  import('./components/screens/PartyRoomScreen').then((m) => ({ default: m.PartyRoomScreen }))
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
import {
  partyRoomService,
  subscribePartyDirectorySocket,
  type PartyRoomJoinPayload,
  type PartyRoomState,
} from './services/partyRoomService';
import {
  partyRoomAudioEngine,
  type PartyAudioSnapshot,
} from './services/partyRoomAudioEngine';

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
 * Monitors `liveStreams` and automatically removes any record
 * that has remained in `'empty'` status for more than 5 seconds (`PARTY_EMPTY_ROOM_CLEANUP_MS`).
 */
function useAutoRemoveEmptySessions({
  liveStreams,
  setLiveStreams,
  onLivePruned,
  emptyTimeoutMs = PARTY_EMPTY_ROOM_CLEANUP_MS,
}: {
  liveStreams: LiveStream[];
  setLiveStreams: React.Dispatch<React.SetStateAction<LiveStream[]>>;
  onLivePruned?: (streamId: string) => void;
  emptyTimeoutMs?: number;
}) {
  const emptyLiveSinceRef = useRef<Map<string, number>>(new Map());
  const onLivePrunedRef = useRef(onLivePruned);
  onLivePrunedRef.current = onLivePruned;

  useEffect(() => {
    const now = Date.now();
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

    const currentLiveIds = new Set(liveStreams.map((s) => s.id));
    for (const id of liveTracker.keys()) {
      if (!currentLiveIds.has(id)) liveTracker.delete(id);
    }

    let earliestExpiryAt = Infinity;
    let hasImmediateExpiry = false;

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
  }, [liveStreams, setLiveStreams, emptyTimeoutMs]);
}

const DISABLED_BROADCAST_SCREENS: ReadonlySet<ScreenType> = new Set<ScreenType>([]);

export default function App() {
  // Navigation & Screen State
  const [currentScreen, setCurrentScreen] = useState<ScreenType>('splash');
  const [refreshTick, setRefreshTick] = useState<number>(0);

  const navigateSafely = useCallback((screen: ScreenType) => {
    if (DISABLED_BROADCAST_SCREENS.has(screen)) {
      return;
    }
    setCurrentScreen(screen);
  }, []);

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
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [topBroadcasters, setTopBroadcasters] = useState<BroadcasterRankingEntry[]>([]);
  const endedLiveIdsRef = useRef<Set<string>>(new Set());
  const backendLiveIdsRef = useRef<Set<string>>(new Set());
  const hostLeftLiveCleanupTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  // Automatically remove any liveStream that stays in 'empty' status for > 5 seconds
  useAutoRemoveEmptySessions({
    liveStreams,
    setLiveStreams,
    emptyTimeoutMs: PARTY_EMPTY_ROOM_CLEANUP_MS,
    onLivePruned: (streamId) => {
      endedLiveIdsRef.current.add(streamId);
      backendLiveIdsRef.current.delete(streamId);
    },
  });

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [gifts, setGifts] = useState<GiftItem[]>(ALL_500_GIFTS);

  // Active Broadcast & Party Room State
  const [partyRooms, setPartyRooms] = useState<PartyRoomState[]>([]);
  const [activePartyRoom, setActivePartyRoom] = useState<PartyRoomState | null>(null);
  const [activePartyJoinPayload, setActivePartyJoinPayload] = useState<PartyRoomJoinPayload | null>(null);
  const [isPartyRoomMinimized, setIsPartyRoomMinimized] = useState(false);
  const [partyRoomExitSignal, setPartyRoomExitSignal] = useState(0);
  const [partyAudioSnap, setPartyAudioSnap] = useState<PartyAudioSnapshot | null>(null);
  const activePartyRoomRef = useRef<PartyRoomState | null>(null);
  activePartyRoomRef.current = activePartyRoom;

  const [activeLiveStream, setActiveLiveStream] = useState<LiveStream | null>(null);
  const activeLiveStreamRef = useRef<LiveStream | null>(null);
  const currentScreenRef = useRef<ScreenType>(currentScreen);
  activeLiveStreamRef.current = activeLiveStream;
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

  // Solo Live Minimize State
  const [isLiveStreamMinimized, setIsLiveStreamMinimized] = useState(false);
  const [liveStreamExitSignal, setLiveStreamExitSignal] = useState(0);

  // Reels Pagination & Merged Feed State
  const [firestoreReels, setFirestoreReels] = useState<VideoItem[]>([]);
  const [legacyPostVideos, setLegacyPostVideos] = useState<VideoItem[]>([]);
  const [extraPagedReels, setExtraPagedReels] = useState<VideoItem[]>([]);
  const [reelsLastDoc, setReelsLastDoc] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMoreReels, setHasMoreReels] = useState(false);
  const [isLoadingMoreReels, setIsLoadingMoreReels] = useState(false);
  const previousAuthUidRef = useRef<string | null>(auth.currentUser?.uid || null);

  // User Blocking & Moderation State (Real-time Firestore + Backend Sync)
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserRecord[]>([]);
  const [blockedByUserIds, setBlockedByUserIds] = useState<string[]>([]);
  const [myPlatformStaff, setMyPlatformStaff] = useState<PlatformStaffRecord | null>(null);
  const [isModeratorHubOpen, setIsModeratorHubOpen] = useState(false);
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
  liveStreamsRef.current = liveStreams;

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
        void runVersionCompatibilityCheck(true);
      }
    };
    const onOnline = () => {
      void runVersionCompatibilityCheck(true);
    };
    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('online', onOnline);

    let removeAppStateListener: (() => Promise<void>) | null = null;
    if (Capacitor.isNativePlatform()) {
      CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          void runVersionCompatibilityCheck(true);
        }
      })
        .then((handle) => {
          removeAppStateListener = () => handle.remove();
        })
        .catch(() => {});
    }

    return () => {
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('online', onOnline);
      if (removeAppStateListener) {
        void removeAppStateListener().catch(() => {});
      }
    };
  }, [runVersionCompatibilityCheck]);

  // Subscribe to current user's blocked list, users who blocked current user, staff roles & visible staff tags
  useEffect(() => {
    const uid = authenticatedUid;
    if (!uid) {
      setBlockedUsers([]);
      setBlockedByUserIds([]);
      setMyModerators([]);
      setMyPlatformStaff(null);
      return;
    }

    const unsubByMe = subscribeBlockedByMe(uid, (records) => {
      setBlockedUsers(records);
    });
    const unsubBlockedMe = subscribeBlockedMe(uid, (ids) => {
      setBlockedByUserIds(ids);
    });
    const unsubMyMods = subscribeHostModerators(uid, (mods) => {
      setMyModerators(mods);
      void partyRoomService.syncHostModerators(uid, mods).catch(() => {});
    });
    const unsubVisibleBadges = startVisiblePlatformStaffSync();
    const unsubMyStaff = subscribeMyPlatformStaffRole(uid, (rec) => {
      setMyPlatformStaff(rec);
    });

    // Also react immediately to real-time WebSocket block/unblock & moderation shutdown events
    const unsubWsBlocks = liveAndRoomService.addEventListener((event, payload) => {
      if (event === 'user:blocked_by' && payload?.blockerId) {
        setBlockedByUserIds((prev) =>
          prev.includes(payload.blockerId) ? prev : [...prev, payload.blockerId]
        );
      } else if (event === 'user:unblocked_by' && payload?.blockerId) {
        setBlockedByUserIds((prev) => prev.filter((id) => id !== payload.blockerId));
      } else if (event === 'stream:ended' && payload?.streamId) {
        setLiveStreams((prev) => prev.filter((s) => s.id !== payload.streamId));
        setActiveLiveStream((prev) => {
          if (prev && prev.id === payload.streamId) {
            setIsLiveStreamMinimized(false);
            setActivePKSession(null);
            setCurrentScreen((scr) => (scr === 'live_active' ? 'home' : scr));
            if (payload?.reason) {
              showAppToast(String(payload.reason));
            }
            return null;
          }
          return prev;
        });
      }
    });

    return () => {
      unsubByMe();
      unsubBlockedMe();
      unsubMyMods();
      unsubVisibleBadges();
      unsubMyStaff();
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
          setActiveLiveStream(match);
          setCurrentScreen('live_active');
        } else {
          setCurrentScreen('home');
        }
        return;
      }

      if (action === 'open_room') {
        setCurrentScreen('rooms');
        return;
      }

      if (action === 'open_wallet' || (!action && payload.type === 'wallet')) {
        setIsWalletOpen(true);
        return;
      }

      if (action === 'open_store') {
        setActiveLiveStream(null);
        setCurrentScreen('store');
        return;
      }

      if (action === 'open_reels') {
        setActiveLiveStream(null);
        setCurrentScreen('videos');
        return;
      }

      if (action === 'open_agency') {
        setActiveLiveStream(null);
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
              setNavigatingProfileUser(u);
              setCurrentScreen('profile');
            }
          }).catch(() => {});
        } else {
          setActiveLiveStream(null);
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

  // Real-time ejection if the host of an active live stream blocks the current user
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

  // Real-time host ejection if a Moderator/Official bans the host's Live Stream or Party Room for 24h
  useEffect(() => {
    const now = Date.now();
    if (
      activeLiveStream &&
      activeLiveStream.host?.id === currentUser.id &&
      currentUser.liveBannedUntil &&
      currentUser.liveBannedUntil > now
    ) {
      const streamId = activeLiveStream.id;
      setActiveLiveStream(null);
      setIsLiveStreamMinimized(false);
      setActivePKSession(null);
      setLiveStreams((prev) => prev.filter((s) => s.id !== streamId));
      setCurrentScreen((prev) => (prev === 'live_active' ? 'home' : prev));
      showAppToast(
        `Your Live Stream has been turned off & banned (${formatBanCountdown(currentUser.liveBannedUntil)}).`
      );
    }
  }, [activeLiveStream, currentUser.id, currentUser.liveBannedUntil]);

  useEffect(() => {
    const now = Date.now();
    if (
      activePartyRoom &&
      activePartyRoom.host?.id === currentUser.id &&
      currentUser.partyBannedUntil &&
      currentUser.partyBannedUntil > now
    ) {
      const roomId = activePartyRoom.id;
      setActivePartyRoom(null);
      setActivePartyJoinPayload(null);
      setIsPartyRoomMinimized(false);
      setPartyAudioSnap(null);
      setPartyRooms((prev) => prev.filter((r) => r.id !== roomId));
      setCurrentScreen((prev) => (prev === 'audio_room' ? 'rooms' : prev));
      showAppToast(
        `Your Party Room has been dropped & banned (${formatBanCountdown(currentUser.partyBannedUntil)}).`
      );
    }
  }, [activePartyRoom, currentUser.id, currentUser.partyBannedUntil]);

  const handleBlockUser = async (
    target: UserProfile
  ): Promise<{ success: boolean; error?: string }> => {
    if (!target?.id || target.id === currentUser.id) {
      return { success: false, error: 'Invalid user.' };
    }
    const res = await blockUser({
      blockerId: currentUser.id,
      targetUser: target,
    });
    if (!res.success) {
      const errText = res.error || 'This account is protected and cannot be blocked.';
      showAppToast(errText);
      return { success: false, error: errText };
    }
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
    return { success: true };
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

  const handleAddModerator = async (
    targetUser: UserProfile
  ): Promise<{ success: boolean; error?: string }> => {
    if (!targetUser?.id || !currentUser?.id || targetUser.id === currentUser.id) {
      return { success: false, error: 'Invalid user selected.' };
    }
    if (myModerators.some((m) => m.moderatorUserId === targetUser.id)) {
      return { success: false, error: `${targetUser.name} is already one of your Moderators.` };
    }
    if (myModerators.length >= MAX_HOST_MODERATORS) {
      const err = `Maximum ${MAX_HOST_MODERATORS} permanent moderators reached. Remove one first.`;
      showAppToast(err);
      return { success: false, error: err };
    }

    let record: HostModeratorRecord = {
      id: `${currentUser.id}_${targetUser.id}`,
      hostId: currentUser.id,
      moderatorUserId: targetUser.id,
      moderatorName: targetUser.name || 'Moderator',
      moderatorUsername: targetUser.username || '',
      moderatorDisplayId: targetUser.displayId || '',
      moderatorAvatar: targetUser.avatar || '',
      assignedByName: currentUser.name || 'Host',
      assignedAt: Date.now(),
    };

    if (auth.currentUser?.uid === currentUser.id) {
      const res = await assignHostModerator({
        hostId: currentUser.id,
        hostName: currentUser.name,
        targetUser,
      });
      if (!res.success) {
        if (res.error) showAppToast(res.error);
        return { success: false, error: res.error };
      }
      if (res.record) record = res.record;
    }

    const updatedList = [
      record,
      ...myModerators.filter((m) => m.moderatorUserId !== targetUser.id),
    ].slice(0, MAX_HOST_MODERATORS);
    setMyModerators(updatedList);
    void partyRoomService.syncHostModerators(currentUser.id, updatedList).catch(() => {});
    showAppToast(`Added ${targetUser.name} as a Permanent Moderator! 🛡️`);
    return { success: true };
  };

  const handleRemoveModerator = async (moderatorUserId: string, moderatorName?: string) => {
    if (!moderatorUserId || !currentUser?.id) return;
    if (auth.currentUser?.uid === currentUser.id) {
      await removeHostModerator({
        hostId: currentUser.id,
        moderatorUserId,
      });
    }
    const updatedList = myModerators.filter((m) => m.moderatorUserId !== moderatorUserId);
    setMyModerators(updatedList);
    void partyRoomService.syncHostModerators(currentUser.id, updatedList).catch(() => {});
    showAppToast(`Removed ${moderatorName || 'user'} from your Moderators.`);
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
        if (isParticipatingHost || isWatchingPKHostLive) {
          setActivePKSession(sess);
          setIsPKInviteModalOpen(false);
          setIsPKModalOpen(false);
          setIncomingPKInvite(null);
          if (isParticipatingHost) {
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
      if (currentUser.id === activeLiveStream.host.id) {
        setIsPKInviteModalOpen(true);
        setCurrentScreen('live_active');
      } else {
        console.warn('Only the live broadcast host can initiate a PK battle.');
      }
    } else {
      setIsPKModalOpen(true);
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

      // 3. Navigate back to Home from child screens
      if ([
        'profile',
        'settings',
        'upload_video',
        'create_live',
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
    setActivePartyRoom(null);
    setActivePartyJoinPayload(null);
    setIsPartyRoomMinimized(false);
    setPartyAudioSnap(null);
    void partyRoomAudioEngine.disconnect().catch(() => {});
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

  // Real-Time Party Room Directory Sync (Backend REST + Live WebSocket + Firestore Card Mirror)
  useEffect(() => {
    let active = true;
    const backendRoomsMap = new Map<string, PartyRoomState>();
    const firestoreRoomsMap = new Map<string, PartyRoomState>();

    const publishMergedRooms = () => {
      if (!active) return;
      const merged = new Map<string, PartyRoomState>();
      firestoreRoomsMap.forEach((room, id) => {
        if (room && room.status !== 'closed' && room.status !== 'empty') {
          merged.set(id, room);
        }
      });
      // Backend engine state is authoritative when present
      backendRoomsMap.forEach((room, id) => {
        if (room && room.status !== 'closed' && room.status !== 'empty') {
          merged.set(id, room);
        } else {
          merged.delete(id);
        }
      });
      const list = Array.from(merged.values()).sort(
        (a, b) => (b.numericParticipants || 0) - (a.numericParticipants || 0) || (b.startTime || 0) - (a.startTime || 0)
      );
      setPartyRooms(list);
    };

    partyRoomService
      .listRooms()
      .then((rooms) => {
        if (!active) return;
        backendRoomsMap.clear();
        rooms.forEach((r) => {
          if (r?.id && r.status !== 'closed') backendRoomsMap.set(r.id, r);
        });
        publishMergedRooms();
      })
      .catch(() => {});

    const unsubWs = subscribePartyDirectorySocket((evt) => {
      if (!evt?.roomId) return;
      if (evt.action === 'closed' || !evt.room || evt.room.status === 'closed' || evt.room.status === 'empty') {
        backendRoomsMap.delete(evt.roomId);
        firestoreRoomsMap.delete(evt.roomId);
      } else {
        backendRoomsMap.set(evt.roomId, evt.room);
      }
      publishMergedRooms();
    });

    const unsubFs = partyRoomService.subscribeFirestorePartyRooms((rooms) => {
      firestoreRoomsMap.clear();
      rooms.forEach((r) => {
        if (r?.id && r.status !== 'closed' && r.status !== 'empty') {
          firestoreRoomsMap.set(r.id, r);
        }
      });
      publishMergedRooms();
    });

    return () => {
      active = false;
      unsubWs();
      unsubFs();
    };
  }, []);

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

    const loadRealtimeBackendState = async () => {
      try {
        const [streams, rankings] = await Promise.all([
          liveAndRoomService.fetchActiveStreams(),
          liveAndRoomService.fetchTopBroadcasters(),
        ]);
        if (!active) return;

        backendLiveIdsRef.current = new Set(streams.map((s) => s.id));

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
      }
    });

    const ORPHAN_FIRESTORE_STALE_MS = 15 * 60 * 1000;
    const expirySweep = setInterval(() => {
      const now = Date.now();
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
    let earningsAuthoritativeLoaded = false;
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
              // Never allow a lagging users/{uid} snapshot to clobber authoritative wallets/{uid}, earnings/{uid}, or user_levels/{uid}
              ...(walletAuthoritativeLoaded ? { coins: prev.coins } : {}),
              ...(earningsAuthoritativeLoaded ? { diamonds: prev.diamonds } : {}),
              ...(levelAuthoritativeLoaded
                ? {
                    level: prev.level,
                    totalQualifyingCoinsSpent: prev.totalQualifyingCoinsSpent,
                  }
                : {}),
              email: resolvedEmail || prev.email,
              isAdmin: isAuthorizedAdminEmail(resolvedEmail),
            };
            if (!walletAuthoritativeLoaded && pendingOptimisticCoinsRef.current === 0) {
              authoritativeCoinsRef.current = Math.max(0, Math.floor(Number(merged.coins) || 0));
              liveCoinsGuardRef.current = authoritativeCoinsRef.current;
            }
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
      authoritativeCoinsRef.current = Math.max(0, Math.floor(Number(wallet.walletPurchasedCoins) || 0));
      const visibleCoins = Math.max(0, authoritativeCoinsRef.current - pendingOptimisticCoinsRef.current);
      setCurrentUser((prev) => {
        if (prev.coins === visibleCoins) return prev;
        const next = { ...prev, coins: visibleCoins };
        liveCoinsGuardRef.current = next.coins;
        saveStoredUserProfile(next);
        return next;
      });
    });

    const unsubEarnings = subscribeUserEarnings(authenticatedUid, (earnings) => {
      earningsAuthoritativeLoaded = true;
      const availableDiamonds = Math.max(0, Math.floor(Number(earnings.availableEarningsCoins) || 0));
      setCurrentUser((prev) => {
        if (prev.diamonds === availableDiamonds) return prev;
        const next = { ...prev, diamonds: availableDiamonds };
        saveStoredUserProfile(next);
        return next;
      });
    });

    const unsubWalletSettings = subscribeWalletSettings((s) => {
      walletSettingsRef.current = s;
    });

    const unsubGiftCatalog = subscribeGiftCatalogOverrides((overrides) => {
      const effectiveCatalog = mergeEffectiveGiftCatalog(overrides);
      setGifts(effectiveCatalog);
      // Automatically install all built-in + custom Admin gifts into persistent Device Storage
      installAllGiftsToDeviceCache(effectiveCatalog, { delayMs: 350 });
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

    // Clean up ONLY genuinely stale/abandoned live cards left behind from a prior closed session
    void cleanupStaleOwnFirestoreSessions(null, activeLiveStream?.id || null);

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
      unsubReels();
      unsubVideos();
    };
  }, [authenticatedUid, currentDeviceId]);

  // Global Pull-to-Refresh handler: refreshes Solo Live, Rankings, User Profile/Wallet/Levels,
  // and notifies the active screen to re-fetch fresh data without tearing down active Firestore streams.
  const handleGlobalAppRefresh = useCallback(async (): Promise<PullToRefreshResult> => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { offline: true, message: 'No internet connection' };
    }

    try {
      // 1. Refresh real-time backend live streams, party rooms & rankings in parallel
      const [streams, rooms, rankings] = await Promise.all([
        liveAndRoomService.fetchActiveStreams().catch(() => null),
        partyRoomService.listRooms().catch(() => null),
        liveAndRoomService.fetchTopBroadcasters().catch(() => null),
      ]);

      if (Array.isArray(rooms)) {
        setPartyRooms(
          rooms
            .filter((r) => r && r.status !== 'closed' && r.status !== 'empty')
            .sort((a, b) => (b.numericParticipants || 0) - (a.numericParticipants || 0) || (b.startTime || 0) - (a.startTime || 0))
        );
      }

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

      // 4. If user is inside an active Solo Live, refresh its snapshot cleanly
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
  }, [authenticatedUid, activeLiveStream?.id, currentScreen]);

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
    const isProtectedStaffSelf = Boolean(myPlatformStaff?.active || isAuthorizedAdmin);
    if (
      stream.host.id !== currentUser.id &&
      !isProtectedStaffSelf &&
      isBlockedRelationship(stream.host.id)
    ) {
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
    if (activePartyRoomRef.current) {
      setPartyRoomExitSignal((n) => n + 1);
      setActivePartyRoom(null);
      setActivePartyJoinPayload(null);
      setIsPartyRoomMinimized(false);
    }
    setActiveLiveStream(stream);
    setIsLiveStreamMinimized(false);
    setCurrentScreen('live_active');
  };

  // Instant Party Room Join (with prefetch cache + audio collision guard)
  const handleSelectRoom = (room: PartyRoom) => {
    if (!room?.id) return;
    // Already in this Party Room (minimized or active) -> restore instantaneously
    if (activePartyRoomRef.current && activePartyRoomRef.current.id === room.id) {
      setIsPartyRoomMinimized(false);
      setCurrentScreen('audio_room');
      return;
    }
    // Close any active Solo Live before entering a Party Room so audio channels never collide
    if (activeLiveStreamRef.current) {
      setLiveStreamExitSignal((n) => n + 1);
      setActiveLiveStream(null);
      setIsLiveStreamMinimized(false);
    }
    // Start immediate prefetch so join + RTC credentials resolve in parallel with screen mount
    partyRoomService.prefetchJoinRoom(room.id, currentUser, {
      silentGhost: isGhostModeActive(myPlatformStaff),
    });
    setActivePartyJoinPayload(null);
    setActivePartyRoom(room as PartyRoomState);
    setIsPartyRoomMinimized(false);
    setCurrentScreen('audio_room');
  };

  // Handler: Start Newly Created Live (Canonical single ID per host — refreshes same card, zero duplicates!)
  const handleStartLive = async (newStream: LiveStream) => {
    if (currentUser.liveBannedUntil && currentUser.liveBannedUntil > Date.now()) {
      showAppToast(
        `Your Live Stream is banned (${formatBanCountdown(currentUser.liveBannedUntil)}).`
      );
      return;
    }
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

  // Handlers for Plus Button (Video Upload) workflow — Broadcast / Room launch menu disabled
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
  const handleUpdateProfile = async (
    updated: UserProfile,
    options?: { skipFirestoreWrite?: boolean }
  ) => {
    setCurrentUser(updated);
    saveStoredUserProfile(updated);
    liveAndRoomService.syncUser(updated);

    if (auth.currentUser) {
      const isGoogleProvider = auth.currentUser.providerData.some((p) => p.providerId === 'google.com');
      rememberAuthenticatedAccount(updated, isGoogleProvider ? 'google' : 'password');

      if (options?.skipFirestoreWrite) {
        return;
      }

      try {
        const userRef = doc(db, 'users', auth.currentUser.uid);
        const payload: Record<string, any> = {
          fullName: (updated.name || 'Lenzo User').trim().slice(0, 60),
          username: (updated.username || '').trim().slice(0, 40),
          bio: (updated.bio || '').trim().slice(0, 300),
          gender: (updated.gender || 'unspecified').slice(0, 24),
          country: (updated.country || 'Global').slice(0, 64),
          birthday: (updated.birthday || '').slice(0, 32),
          showGender: updated.showGender ?? true,
          showAge: updated.showAge ?? true,
          showOnlineStatus: updated.showOnlineStatus ?? true,
          equippedBadges: Array.isArray(updated.equippedBadges) ? updated.equippedBadges.slice(0, 3) : [],
          agencyId: (updated.agencyId || '').slice(0, 128),
          agencyName: (updated.agencyName || '').slice(0, 120),
          agencyCode: (updated.agencyCode || '').slice(0, 64),
          agencyLogo: (updated.agencyLogo || '').slice(0, 512),
          agencyRole: (updated.agencyRole || '').slice(0, 40),
          agencyStatus: (updated.agencyStatus || 'none').slice(0, 40),
          crewName: (updated.crewName || '').slice(0, 80),
          crewBadge: (updated.crewBadge || '').slice(0, 40),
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
        try {
          await updateDoc(userRef, payload);
        } catch (writeErr: any) {
          const code = String(writeErr?.code || '').toLowerCase();
          if (code.includes('not-found')) {
            await syncUserInFirestore(auth.currentUser, isGoogleProvider ? 'google' : 'password', {
              fullName: payload.fullName,
              profileImage: payload.profileImage,
            });
            await updateDoc(userRef, payload);
          } else {
            throw writeErr;
          }
        }
      } catch (err) {
        console.warn('[Firestore] Profile update notice:', err);
      }
    }
  };

  // TikTok-style automatic background installer: hydrate cached gifts from Device Storage on boot,
  // install all gift animations/thumbnails into persistent device storage, and pre-warm heavy feature modules
  useEffect(() => {
    void hydrateGiftCacheFromDeviceStorage();
    installAllGiftsToDeviceCache(ALL_500_GIFTS, { delayMs: 500 });
    warmAppFeatureModules();
  }, []);

  // Authoritative + optimistic balance refs so rapid continuous combo taps count immediately at 0ms
  // and reconcile seamlessly against Firestore without jumping or flickering
  const liveCoinsGuardRef = useRef<number>(currentUser.coins);
  const authoritativeCoinsRef = useRef<number>(currentUser.coins);
  const pendingOptimisticCoinsRef = useRef<number>(0);
  if (pendingOptimisticCoinsRef.current === 0) {
    liveCoinsGuardRef.current = currentUser.coins;
    authoritativeCoinsRef.current = currentUser.coins;
  }

  // Handler: Send Gift (0ms instant cached animation + optimistic coin countdown, backed by strict atomic Firestore settlement)
  const handleSendGift = async (
    gift: GiftItem,
    quantity: number,
    recipientOrList: UserProfile | UserProfile[],
    options?: {
      isSendToAll?: boolean;
      comboCount?: number;
      comboGroupId?: string;
      roomId?: string;
      onOptimisticStart?: (info: {
        eventId: string;
        actualRoundsSent: number;
        actualGiftsSent: number;
        totalDeduction: number;
        remainingBalance: number;
        comboCount?: number;
        comboGroupId?: string;
      }) => void;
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
    const currentKnownBalance = Math.max(0, Math.floor(Number(liveCoinsGuardRef.current) || 0));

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

    // Synchronous pre-check against live balance so insufficient coins never play an animation
    const preCheck = calculateComboPurchasePlan({
      availableCoins: currentKnownBalance,
      unitPriceCoins: Math.max(0, Math.floor(Number(gift.coins) || 0)),
      requestedQuantity,
      recipientCount,
    });
    if (!preCheck.allowed || preCheck.actualRoundsSent <= 0 || preCheck.totalDeduction <= 0) {
      showAppToast(INSUFFICIENT_COINS_COMBO_STOPPED_MESSAGE);
      return {
        success: false,
        actualRoundsSent: 0,
        actualGiftsSent: 0,
        actualCoinsDeducted: 0,
        previousBalance: currentKnownBalance,
        remainingBalance: currentKnownBalance,
        comboStopped: true,
        stopReason: INSUFFICIENT_COINS_COMBO_STOPPED_MESSAGE,
        error: INSUFFICIENT_COINS_COMBO_STOPPED_MESSAGE,
      };
    }

    // Unique idempotency key for this gift / combo step
    const giftEventId = `gift_${currentUser.id.slice(0, 8)}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const senderSnapshot = currentUser;
    const targetPartyRoomId = options?.roomId || undefined;
    const inActiveLive = !targetPartyRoomId && Boolean(activeLiveStream && !isLiveStreamMinimized && currentScreen === 'live_active');
    const inVideosScreen = !targetPartyRoomId && currentScreen === 'videos';
    const targetStreamId = inActiveLive && activeLiveStream ? activeLiveStream.id : undefined;
    const targetStreamHostId = inActiveLive && activeLiveStream ? activeLiveStream.host.id : undefined;

    // 0ms INSTANT UX: Deduct balance optimistically & start cached gift animation immediately on Send press
    const optimisticDeduction = preCheck.totalDeduction;
    pendingOptimisticCoinsRef.current += optimisticDeduction;
    const optimisticRemaining = Math.max(0, authoritativeCoinsRef.current - pendingOptimisticCoinsRef.current);
    liveCoinsGuardRef.current = optimisticRemaining;
    setCurrentUser((prev) => {
      const next = { ...prev, coins: optimisticRemaining };
      saveStoredUserProfile(next);
      return next;
    });

    if (targetPartyRoomId) {
      options?.onOptimisticStart?.({
        eventId: giftEventId,
        actualRoundsSent: preCheck.actualRoundsSent,
        actualGiftsSent: preCheck.actualGiftsSent,
        totalDeduction: optimisticDeduction,
        remainingBalance: optimisticRemaining,
        comboCount,
        comboGroupId,
      });
    } else {
      setActiveGiftCelebration({
        id: giftEventId,
        gift,
        sender: senderSnapshot.name,
        senderId: senderSnapshot.id,
        senderAvatar: senderSnapshot.avatar,
        recipient: recipientDisplayLabel,
        recipientId: primaryRecipient.id,
        recipientNames: allowedRecipients.map((r) => r.name),
        ...(recipientCount > 1 ? { recipientCount } : {}),
        ...(isSendToAll ? { isSendToAll: true } : {}),
        ...(comboCount ? { comboCount } : {}),
        ...(comboGroupId ? { comboGroupId } : {}),
        quantity: preCheck.actualGiftsSent,
        repeatCount: preCheck.actualGiftsSent,
        timestamp: Date.now(),
        ...(targetStreamId
          ? { streamId: targetStreamId, screenScope: 'live_stream' as const }
          : inVideosScreen
            ? { screenScope: 'videos' as const }
            : { screenScope: 'global' as const }),
      });
    }

    // 1. Authoritative Atomic Firestore Wallet Deduction & 60/40 Settlement (serialized per sender for zero retries)
    let settlement: Awaited<ReturnType<typeof processBatchGiftTransaction>>;
    try {
      settlement = await processBatchGiftTransaction(
        senderSnapshot,
        allowedRecipients,
        gift,
        requestedQuantity,
        walletSettingsRef.current,
        {
          context: targetPartyRoomId ? 'party_room' : targetStreamId ? 'live_stream' : 'direct',
          roomId: targetPartyRoomId || targetStreamId || '',
          idempotencyKey: giftEventId,
          isCombo: isComboSend,
          comboCount,
          comboGroupId,
        }
      );
    } catch (err: any) {
      pendingOptimisticCoinsRef.current = Math.max(0, pendingOptimisticCoinsRef.current - optimisticDeduction);
      const revertedVisible = Math.max(0, authoritativeCoinsRef.current - pendingOptimisticCoinsRef.current);
      liveCoinsGuardRef.current = revertedVisible;
      setCurrentUser((prev) => {
        const next = { ...prev, coins: revertedVisible };
        saveStoredUserProfile(next);
        return next;
      });
      const fallbackMsg = err?.message || 'Gift transaction failed. Your coins were not deducted.';
      showAppToast(fallbackMsg);
      return {
        success: false,
        actualRoundsSent: 0,
        actualGiftsSent: 0,
        actualCoinsDeducted: 0,
        previousBalance: currentKnownBalance,
        remainingBalance: revertedVisible,
        comboStopped: true,
        stopReason: fallbackMsg,
        error: fallbackMsg,
      };
    }

    // Release this optimistic hold and reconcile to exact authoritative Firestore balance
    pendingOptimisticCoinsRef.current = Math.max(0, pendingOptimisticCoinsRef.current - optimisticDeduction);
    const authoritativeRemainingCoins = Math.max(0, Math.floor(Number(settlement.remainingBalance) || 0));
    authoritativeCoinsRef.current = authoritativeRemainingCoins;
    const reconciledVisibleCoins = Math.max(0, authoritativeCoinsRef.current - pendingOptimisticCoinsRef.current);
    const selfNetDiamonds = Math.max(0, Math.floor(Number(settlement.selfNetDiamonds) || 0));
    liveCoinsGuardRef.current = reconciledVisibleCoins;

    setCurrentUser((prev) => {
      const next = {
        ...prev,
        coins: reconciledVisibleCoins,
        ...(selfNetDiamonds > 0 ? { diamonds: (prev.diamonds || 0) + selfNetDiamonds } : {}),
      };
      saveStoredUserProfile(next);
      return next;
    });

    // Hard stop if wallet deduction failed or 0 gifts were deliverable (optimistic coins already reverted above!)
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

    // 3. Real-Time Broadcast to Host and Audience Viewers (Confirmed Quantity Only)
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
      return result.isFollowing;
    } catch (err) {
      console.warn('Toggle follow notice:', err);
      return undefined;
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
    if (activeLiveStream && !isLiveStreamMinimized) {
      setIsLiveStreamMinimized(true);
    }
    if (activePartyRoom && !isPartyRoomMinimized) {
      setIsPartyRoomMinimized(true);
    }
    setActiveChatUser(user);
    setCurrentScreen('messages');
  };

  // Filter out streams, rooms, videos, and hosts belonging to users who permanently blocked the current user
  // Also enforce strict active-broadcast check on Live cards so no offline/stale/empty cards appear
  const visibleLiveStreams = liveStreams.filter(
    (s) =>
      s.isLive === true &&
      s.status !== 'closed' &&
      s.status !== 'empty' &&
      s.hostPresent !== false &&
      (s.host.id === currentUser.id || !blockedByUserIds.includes(s.host.id))
  );
  const visiblePartyRooms: PartyRoom[] = partyRooms.filter(
    (r) =>
      r.status !== 'closed' &&
      r.status !== 'empty' &&
      (r.host?.id === currentUser.id || !blockedByUserIds.includes(r.host?.id || ''))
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

  const effectiveStaffPerms = getEffectiveStaffPermissions(myPlatformStaff, currentUser.email);
  const canModeratePlatform = hasPlatformModerationPower(myPlatformStaff, currentUser.email);
  const staffRoleLabel =
    myPlatformStaff?.role === 'ghost_id'
      ? 'Ghost ID'
      : myPlatformStaff?.role === 'official_id'
        ? 'Lenzo Party Official'
        : myPlatformStaff?.role === 'private_moderator'
          ? 'Private Moderator (Hidden Tag)'
          : myPlatformStaff?.role === 'official_moderator'
            ? 'Official Moderator'
            : isAuthorizedAdmin
              ? 'Super Admin'
              : 'Moderator';

  const isShowingFullLive = Boolean(activeLiveStream && !isLiveStreamMinimized && currentScreen === 'live_active');
  const isShowingFullParty = Boolean(activePartyRoom && !isPartyRoomMinimized && currentScreen === 'audio_room');
  isInActiveBroadcastRef.current = isShowingFullLive || isShowingFullParty;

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
            canModeratePlatform={canModeratePlatform}
            myPlatformStaff={myPlatformStaff}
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

      {/* Persistent Party Room Overlay (stays mounted when minimized so real-time voice remains connected) */}
      {activePartyRoom && (
        <div className={isShowingFullParty ? 'fixed inset-0 z-50 w-full h-dvh-screen bg-[#090611]' : 'hidden'}>
          <Suspense fallback={null}>
            <PartyRoomScreen
              key={activePartyRoom.id}
              initialRoom={activePartyRoom}
              initialJoinPayload={
                activePartyJoinPayload?.room.id === activePartyRoom.id ? activePartyJoinPayload : null
              }
              currentUser={currentUser}
              isAdmin={isAuthorizedAdmin}
              canModeratePlatform={canModeratePlatform}
              canBanId={effectiveStaffPerms.canBanId}
              canDropBroadcast={effectiveStaffPerms.canDropBroadcast}
              myPlatformStaff={myPlatformStaff}
              isMinimized={!isShowingFullParty}
              exitSignal={partyRoomExitSignal}
              onMinimize={() => {
                setIsPartyRoomMinimized(true);
                setCurrentScreen('rooms');
              }}
              onClose={() => {
                setActivePartyRoom(null);
                setActivePartyJoinPayload(null);
                setIsPartyRoomMinimized(false);
                setPartyAudioSnap(null);
                setCurrentScreen((prev) => (prev === 'audio_room' ? 'rooms' : prev));
              }}
              onRoomUpdated={(updatedRoom) => {
                setActivePartyRoom((prev) => (prev && prev.id === updatedRoom.id ? updatedRoom : prev));
                setPartyRooms((prev) => {
                  if (updatedRoom.status === 'closed' || updatedRoom.status === 'empty') {
                    return prev.filter((r) => r.id !== updatedRoom.id);
                  }
                  const exists = prev.some((r) => r.id === updatedRoom.id);
                  return exists
                    ? prev.map((r) => (r.id === updatedRoom.id ? updatedRoom : r))
                    : [updatedRoom, ...prev];
                });
              }}
              onAudioStateChange={(snap) => setPartyAudioSnap(snap)}
              onSelectUser={(u) => setViewingProfileUser(u)}
              onToggleFollow={handleToggleFollow}
              onOpenWallet={() => setIsWalletOpen(true)}
              onBlockUser={handleBlockUser}
              onKickedOut={(reason) => showAppToast(reason)}
              onSendGift={handleSendGift}
            />
          </Suspense>
        </div>
      )}

      {/* Compact Minimized Party Room Floating Mini-Bar */}
      {activePartyRoom && !isShowingFullParty && (
        <div className="fixed bottom-[76px] md:bottom-5 right-3 left-3 sm:left-auto sm:w-80 z-[48] animate-fade-in">
          <div className="flex items-center gap-2.5 p-2 pr-2.5 rounded-2xl bg-[#140A29]/95 backdrop-blur-xl border border-[#F328D5]/55 shadow-[0_8px_28px_rgba(243,40,213,0.32)]">
            <button
              type="button"
              onClick={() => {
                setIsPartyRoomMinimized(false);
                setCurrentScreen('audio_room');
              }}
              className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
              title="Tap to return to Party Room"
            >
              <div className="relative shrink-0">
                {activePartyRoom.host?.avatar ? (
                  <img
                    src={activePartyRoom.host.avatar}
                    alt={activePartyRoom.title}
                    className="w-10 h-10 rounded-full object-cover ring-2 ring-[#F328D5]"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#F328D5] to-[#7C3AED] ring-2 ring-[#F328D5] flex items-center justify-center text-xs font-black">
                    {(activePartyRoom.host?.name || 'P').charAt(0).toUpperCase()}
                  </div>
                )}
                <span className="absolute -bottom-0.5 -right-0.5 px-1 rounded-full bg-emerald-500 text-[7px] font-black text-white border border-[#140A29]">
                  VOICE
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-black text-white truncate leading-tight">
                  {activePartyRoom.title}
                </p>
                <p className="text-[10px] font-bold text-fuchsia-300 truncate flex items-center gap-1 mt-0.5">
                  <Radio className="w-3 h-3 text-[#F328D5] shrink-0" />
                  <span>
                    {partyAudioSnap?.connectionState === 'connected'
                      ? `${activePartyRoom.numericParticipants || 1} in room • Live`
                      : partyAudioSnap?.connectionState === 'reconnecting'
                        ? 'Reconnecting voice…'
                        : 'Connecting voice…'}
                  </span>
                </p>
              </div>
            </button>

            {(partyAudioSnap?.role === 'host' || partyAudioSnap?.role === 'guest') && (
              <button
                type="button"
                onClick={() => {
                  const nextMuted = !partyAudioSnap.isMicMuted;
                  void partyRoomAudioEngine.setMicMuted(nextMuted).catch(() => {});
                  void partyRoomService.setSelfMicMuted(activePartyRoom.id, currentUser.id, nextMuted).catch(() => {});
                }}
                className={`w-8 h-8 rounded-full border flex items-center justify-center shrink-0 transition-all active:scale-95 ${
                  partyAudioSnap.isMicMuted
                    ? 'bg-rose-600/30 border-rose-400/50 text-rose-200'
                    : 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200'
                }`}
                title={partyAudioSnap.isMicMuted ? 'Unmute Mic' : 'Mute Mic'}
              >
                {partyAudioSnap.isMicMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setIsPartyRoomMinimized(false);
                setCurrentScreen('audio_room');
              }}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white flex items-center justify-center shrink-0 transition-all active:scale-95"
              title="Restore Party Room"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setPartyRoomExitSignal((n) => n + 1)}
              className="w-8 h-8 rounded-full bg-rose-600/80 hover:bg-rose-600 border border-rose-400/45 text-white flex items-center justify-center shrink-0 transition-all active:scale-95"
              title={activePartyRoom.host?.id === currentUser.id ? 'End Party Room' : 'Leave Party Room'}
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
          navigateSafely(screen);
        }}
        onOpenCreateLive={() => setCurrentScreen('create_live')}
        onOpenCreateRoom={() => setCurrentScreen('create_room')}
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
              onNavigate={navigateSafely}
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
              onNavigate={navigateSafely}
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
              <CreatePartyRoomScreen
                currentUser={currentUser}
                isAdmin={isAuthorizedAdmin}
                onClose={() => setCurrentScreen('rooms')}
                onRoomCreated={(payload) => {
                  if (activeLiveStreamRef.current) {
                    setLiveStreamExitSignal((n) => n + 1);
                    setActiveLiveStream(null);
                    setIsLiveStreamMinimized(false);
                  }
                  setPartyRooms((prev) => [
                    payload.room,
                    ...prev.filter((r) => r.id !== payload.room.id),
                  ]);
                  setActivePartyJoinPayload(payload);
                  setActivePartyRoom(payload.room);
                  setIsPartyRoomMinimized(false);
                  setCurrentScreen('audio_room');
                  // Notify followers that host started a Party Room
                  void notifyFollowersOfLiveOrRoom({
                    hostId: currentUser.id,
                    hostName: currentUser.name,
                    hostAvatar: currentUser.avatar,
                    mode: 'room',
                    targetId: payload.room.id,
                    sessionTitle: payload.room.title,
                  }).catch(() => {});
                }}
              />
            </Suspense>
          )}

          {currentScreen === 'rankings' && (
            <Suspense fallback={null}>
              <RankingsScreen
                currentUser={currentUser}
                onNavigate={navigateSafely}
                onSelectUser={(u) => setViewingProfileUser(u)}
              />
            </Suspense>
          )}

          {currentScreen === 'store' && (
            <Suspense fallback={null}>
              <StoreScreen
                currentUser={currentUser}
                onNavigate={navigateSafely}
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
                onNavigate={navigateSafely}
                onSelectUser={(u) => setViewingProfileUser(u)}
                onOpenGiftShop={(u) => {
                  setGiftRecipient(u);
                  setIsGiftShopOpen(true);
                }}
                activeChatUser={activeChatUser}
                onCloseChat={() => setActiveChatUser(null)}
                blockedUsers={blockedUsers}
                blockedByUserIds={blockedByUserIds}
                onBlockUser={async (u) => {
                  await handleBlockUser(u);
                }}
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
                  navigateSafely(s);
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
                canModeratePlatform={canModeratePlatform}
                canBanId={effectiveStaffPerms.canBanId}
                canDropBroadcast={effectiveStaffPerms.canDropBroadcast}
                staffRoleLabel={staffRoleLabel}
                onOpenModeratorHub={() => setIsModeratorHubOpen(true)}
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
                onNavigate={navigateSafely}
                onLogout={handleLogout}
                onOpenWallet={() => setIsWalletOpen(true)}
                onOpenAccountSwitcher={() => setIsAccountSwitcherOpen(true)}
                isAdmin={isAuthorizedAdmin}
                onOpenAdminProgression={() => setIsAdminProgressionOpen(true)}
                blockedUsers={blockedUsers}
                onUnblockUser={handleUnblockUser}
                moderators={myModerators}
                onAddModerator={handleAddModerator}
                onRemoveModerator={handleRemoveModerator}
                onUpdateProfile={(updated) => {
                  setCurrentUser(updated);
                  saveStoredUserProfile(updated);
                }}
                myPlatformStaff={myPlatformStaff}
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
            navigateSafely(screen);
          }}
          onOpenCreate={handleOpenPlusUpload}
          unreadMessagesCount={unreadMessagesCount}
          storeNotificationCount={0}
        />
      </div>

      {/* Global Modals & Interactive Sheets */}
      
      {/* 1. Microphone Button Selection Modal (Go Live & Create Party Room) */}
      <MicSelectionModal
        isOpen={isMicSelectionOpen}
        onClose={() => setIsMicSelectionOpen(false)}
        onSelectGoLive={() => setCurrentScreen('create_live')}
        onSelectCreateRoom={() => setCurrentScreen('create_room')}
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
        seatedRecipients={[]}
        gifts={gifts}
        onSendGift={handleSendGift}
        onOpenWallet={() => setIsWalletOpen(true)}
      />

      {/* Fallback Full-Screen Gift Overlay ONLY for gifts sent outside Live / Reels */}
      {!isShowingFullLive && currentScreen !== 'videos' && (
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
            onBalancesSynced={(nextCoins, nextDiamonds) => {
              authoritativeCoinsRef.current = nextCoins;
              const visibleCoins = Math.max(0, nextCoins - pendingOptimisticCoinsRef.current);
              liveCoinsGuardRef.current = visibleCoins;
              setCurrentUser((prev) => {
                const next = {
                  ...prev,
                  coins: visibleCoins,
                  diamonds: nextDiamonds,
                };
                saveStoredUserProfile(next);
                return next;
              });
            }}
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
        canModeratePlatform={canModeratePlatform}
        canBanId={effectiveStaffPerms.canBanId}
        canDropBroadcast={effectiveStaffPerms.canDropBroadcast}
        activeLiveContext={
          activeLiveStream
            ? {
                streamId: activeLiveStream.id,
                streamTitle: activeLiveStream.title,
                hostId: activeLiveStream.host.id,
              }
            : null
        }
        activePartyContext={
          activePartyRoom
            ? {
                roomId: activePartyRoom.id,
                roomTitle: activePartyRoom.title,
                hostId: activePartyRoom.host.id,
              }
            : null
        }
        onBroadcastTerminated={(kind) => {
          if (kind === 'live' && activeLiveStream) {
            const endedId = activeLiveStream.id;
            setActiveLiveStream(null);
            setIsLiveStreamMinimized(false);
            setActivePKSession(null);
            setLiveStreams((prev) => prev.filter((s) => s.id !== endedId));
            setCurrentScreen((prev) => (prev === 'live_active' ? 'home' : prev));
          } else if (kind === 'party' && activePartyRoom) {
            const endedId = activePartyRoom.id;
            setActivePartyRoom(null);
            setActivePartyJoinPayload(null);
            setIsPartyRoomMinimized(false);
            setPartyAudioSnap(null);
            setPartyRooms((prev) => prev.filter((r) => r.id !== endedId));
            setCurrentScreen((prev) => (prev === 'audio_room' ? 'rooms' : prev));
          }
        }}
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
          if (activeLiveStream && !isLiveStreamMinimized) {
            setIsLiveStreamMinimized(true);
          }
          if (activePartyRoom && !isPartyRoomMinimized) {
            setIsPartyRoomMinimized(true);
          }
          setNavigatingProfileUser(u);
          setCurrentScreen('profile');
        }}
      />

      {/* 8a. Moderator / Official ID Control Hub Modal */}
      {canModeratePlatform && (
        <ModeratorHubModal
          isOpen={isModeratorHubOpen}
          onClose={() => setIsModeratorHubOpen(false)}
          roleLabel={staffRoleLabel}
          canBanId={effectiveStaffPerms.canBanId}
          canDropBroadcast={effectiveStaffPerms.canDropBroadcast}
          onToast={showAppToast}
        />
      )}

      {/* 8b. PK Host Invite Modal */}
      <PKHostInviteModal
        isOpen={isPKInviteModalOpen}
        onClose={() => setIsPKInviteModalOpen(false)}
        currentUser={currentUser}
        activeHost={activeLiveStream?.host || currentUser}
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

      {/* Optional Non-Blocking App Update Banner (for older supported web/fallback versions) */}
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
                <button
                  type="button"
                  onClick={() => void openPlayStoreForAppUpdate(evalRes.playStoreUrl)}
                  className="px-3 py-1.5 rounded-lg bg-[#FFC84A] hover:bg-[#f5bc38] text-[#0B0716] text-[11px] font-extrabold"
                >
                  Update App
                </button>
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

      {/* Blocking Main-Screen "Update App" Gate (Auto-triggers the moment a new Google Play release is live) */}
      {versionCheckResult?.evaluation.status === 'mandatory_update' && (
        <div
          data-testid="mandatory-update-gate"
          className="fixed inset-0 z-[260] bg-[#070214]/92 backdrop-blur-lg flex items-center justify-center p-5"
        >
          <div className="w-full max-w-sm rounded-3xl bg-gradient-to-b from-[#1C0F36] to-[#120826] border border-amber-400/45 p-6 text-center space-y-4 shadow-[0_24px_64px_rgba(0,0,0,0.9)]">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400/25 to-fuchsia-500/25 border border-amber-300/45 text-amber-300 flex items-center justify-center mx-auto shadow-lg shadow-amber-500/15">
              <Download className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-xl font-black text-white tracking-tight">Update App</h2>
              <p className="text-xs text-[#D5CBEB] leading-relaxed">
                {versionCheckResult.evaluation.message}
              </p>
            </div>
            <div className="rounded-xl bg-[#0B0518]/90 border border-white/10 p-3 text-[11px] font-mono text-[#B4A9D1] space-y-1">
              <div>
                Installed: v{versionCheckResult.evaluation.clientVersionName}
                {versionCheckResult.evaluation.clientVersionCode
                  ? ` (Build ${versionCheckResult.evaluation.clientVersionCode})`
                  : ''}
              </div>
              <div className="text-[#FFC84A] font-semibold">
                {versionCheckResult.evaluation.platform === 'android'
                  ? `Latest on Google Play: Build ${Math.max(
                      versionCheckResult.evaluation.latestVersionCode || 0,
                      versionCheckResult.evaluation.minSupportedVersionCode || 0
                    )}`
                  : `Required: v${versionCheckResult.evaluation.minSupportedWebVersion}+`}
              </div>
            </div>
            <div className="flex flex-col gap-2.5 pt-1">
              {versionCheckResult.evaluation.platform === 'android' ? (
                <button
                  type="button"
                  data-testid="mandatory-update-play-btn"
                  onClick={() =>
                    void openPlayStoreForAppUpdate(versionCheckResult.evaluation.playStoreUrl)
                  }
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#FFC84A] to-[#FF9F1C] hover:brightness-105 active:scale-[0.98] text-[#0B0716] text-sm font-black flex items-center justify-center gap-2 shadow-lg shadow-amber-500/25 transition-all"
                >
                  <Download className="w-4 h-4 stroke-[2.5]" />
                  <span>Update App</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#FFC84A] to-[#FF9F1C] text-[#0B0716] text-sm font-black flex items-center justify-center gap-2"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Reload Latest Web App</span>
                </button>
              )}
              <button
                type="button"
                disabled={isRecheckingVersion}
                onClick={() => void runVersionCompatibilityCheck(true)}
                className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRecheckingVersion ? 'animate-spin' : ''}`} />
                <span>{isRecheckingVersion ? 'Checking Google Play...' : 'Check Again'}</span>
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
