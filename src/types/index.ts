export type ScreenType = 
  | 'splash'          // 01 Splash Screen
  | 'login'           // 02 Login Screen
  | 'signup'          // 03 Sign Up Screen
  | 'home'            // 04 Home Screen
  | 'store'           // 05 Store Screen (NEW)
  | 'live_active'     // 06 Live Screen
  | 'host_profile'    // 07 Live Host Profile
  | 'party_8'         // 08 Party Room (8 Seats)
  | 'party_16'        // 09 Party Room (16 Seats)
  | 'audio_room'      // Party Room alias
  | 'rooms'           // 10 Rooms Discovery
  | 'party'           // Rooms Discovery alias
  | 'create_room'     // 11 Create Room
  | 'room_settings'   // 12 Room Settings
  | 'profile'         // 13 User Profile
  | 'edit_profile'    // 14 Edit Profile
  | 'match_request'   // 15 Match Request
  | 'battle'          // 16 Battle Screen
  | 'inbox'           // 17 Inbox
  | 'messages'        // Inbox alias (NEW WhatsApp-style Chat)
  | 'chat'            // Chat alias
  | 'notifications'   // 18 Notifications
  | 'wallet'          // 19 Wallet
  | 'gift_collection' // 20 Gift Collection
  | 'rankings'        // 21 Ranking
  | 'live_rooms'      // 22 Live Rooms
  | 'my_rooms'        // 23 My Rooms
  | 'settings'        // 24 Settings
  | 'help_support'    // 25 Help and Support
  | 'about'           // 26 About App
  | 'create_live'
  | 'auth'
  | 'search'
  | 'videos'
  | 'upload_video';

export type PlatformViewMode = 'responsive' | 'mobile_ios' | 'mobile_android' | 'desktop';

export type LevelTier =
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'platinum'
  | 'diamond'
  | 'sapphire'
  | 'emerald'
  | 'ruby'
  | 'royal'
  | 'legend';

export type VerificationTier = 'none' | 'blue' | 'gold';

export type KycStatus = 'none' | 'pending' | 'approved' | 'rejected';

export interface KycRequestRecord {
  uid: string;
  displayId: string;
  userName: string;
  username: string;
  userEmail?: string;
  userAvatar: string;
  fullName: string;
  phoneNumber: string;
  accountNumber: string;
  idCardFrontUrl: string;
  idCardBackUrl: string;
  status: Exclude<KycStatus, 'none'>;
  submittedAt: string;
  submittedAtMillis: number;
  reviewedAt?: string;
  reviewedBy?: string;
  rejectionReason?: string;
}

export interface UserProfile {
  id: string;
  displayId: string;
  name: string;
  username?: string; // e.g. @username
  email?: string;
  avatar: string;
  coverImage?: string;
  bio: string;
  level: number;
  currentExp?: number;
  nextLevelExp?: number;
  totalQualifyingCoinsSpent?: number;
  totalGiftsReceived?: number;
  totalGiftsValue?: number; // in coins
  giftsSentCount?: number;
  vipLevel: number; // 0..12
  isVIP: boolean;
  superVipLevel?: number; // 0..6
  isSuperVIP?: boolean;
  activeFrameType?: 'none' | 'vip' | 'super_vip';
  equippedVipFrame?: number; // 0..12
  equippedSuperVipFrame?: number; // 0..6
  unlockedVipTiers?: number[];
  unlockedSuperVipTiers?: number[];
  fansCount: string;
  followersCount?: number;
  followingCount: number;
  likesCount: string;
  totalLikes?: number;
  coins: number;
  diamonds: number;
  gender?: 'female' | 'male' | 'other' | 'unspecified';
  country?: string;
  birthday?: string;
  isOnline?: boolean;
  showGender?: boolean;
  showAge?: boolean;
  showOnlineStatus?: boolean;
  isFollowing?: boolean;
  isVerified?: boolean;
  verificationTier?: VerificationTier;
  verifiedTag?: string;
  kycVerified?: boolean;
  kycStatus?: KycStatus;
  kycVerifiedAt?: string;
  equippedBadges?: string[]; // max 3 achievement badge IDs
  earnedAchievements?: Array<{ badgeId: string; earnedAt: string; source?: string }>;
  agencyId?: string;
  agencyName?: string;
  agencyCode?: string;
  agencyLogo?: string;
  agencyRole?: 'member' | 'host' | 'manager' | 'founder';
  agencyStatus?: 'none' | 'pending' | 'active';
  crewName?: string;
  crewBadge?: string;
  savedVideoIds?: string[];
  likedVideoIds?: string[];
  liveSessionsHosted?: number;
  loginStreakDays?: number;
  pkWinsCount?: number;
  eventsWonCount?: number;
  isAdmin?: boolean;
  publicStaffBadge?: PublicStaffBadge;
  liveBannedUntil?: number;
  liveBanReason?: string;
  partyBannedUntil?: number;
  partyBanReason?: string;
  accountStatus?: 'active' | 'suspended' | 'pending' | 'blocked';
  isBlocked?: boolean;
  blockReason?: string;
  suspendedUntil?: number;
  suspendReason?: string;
  isDeviceBanned?: boolean;
  lastDeviceId?: string;
  lastDeviceInfo?: string;
  providerIds?: string[];
  passwordRegistered?: boolean;
  passwordLinkedAt?: string;
  createdAt?: string;
}

export type PlatformStaffRole =
  | 'none'
  | 'official_moderator'
  | 'private_moderator'
  | 'official_id'
  | 'ghost_id';

export type PublicStaffBadge = 'none' | 'official_moderator' | 'official_id';

export interface PlatformStaffPermissions {
  /** Can enable Private / Ghost Mode in Settings, enter silently, enter locked/private rooms, and take seats without approval */
  canPrivateMode: boolean;
  /** Can shut down Live Streams, drop Party Rooms, and apply/lift 24-hour Live & Party bans */
  canDropBroadcast: boolean;
  /** Can Suspend/Unsuspend from App and Block/Unblock user IDs globally */
  canBanId: boolean;
}

export interface PlatformStaffRecord {
  uid: string;
  displayId: string;
  name: string;
  username: string;
  avatar: string;
  role: Exclude<PlatformStaffRole, 'none'>;
  showTag: boolean;
  tagLabel: string;
  active: boolean;
  permissions: PlatformStaffPermissions;
  /** User-controlled Settings toggle (active only when permissions.canPrivateMode === true) */
  ghostPrivateEnabled?: boolean;
  appointedBy: string;
  appointedAt: string;
}

export type ModerationActionType =
  | 'suspend_app'
  | 'unsuspend_app'
  | 'block_id'
  | 'unblock_id'
  | 'end_live'
  | 'ban_live_24h'
  | 'unban_live'
  | 'drop_party'
  | 'ban_party_24h'
  | 'unban_party';

export interface ModerationActionRecord {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole: 'admin' | Exclude<PlatformStaffRole, 'none'>;
  targetUid: string;
  targetName: string;
  targetDisplayId: string;
  actionType: ModerationActionType;
  roomId?: string;
  streamId?: string;
  reason: string;
  expiresAt?: number;
  createdAt: string;
  createdAtMillis: number;
}

export interface AgencyInfo {
  id: string;
  name: string;
  code: string;
  logo: string;
  description: string;
  crewName: string;
  crewBadge: string;
  founderId: string;
  founderName: string;
  commissionRate: number;
  region: string;
  isVerified: boolean;
  membersCount: number;
  members: Array<{
    id: string;
    name: string;
    username: string;
    avatar: string;
    role: 'member' | 'host' | 'manager' | 'founder';
    level: number;
    joinedAt: string;
  }>;
  createdAt: string;
}

export interface ProfileBadgeDefinition {
  id: string;
  name: string;
  category: 'creator' | 'gifting' | 'social' | 'agency' | 'milestone';
  tier: 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond';
  description: string;
  requirementText: string;
  iconKey: 'award' | 'gem' | 'flame' | 'zap' | 'crown' | 'heart' | 'shield' | 'sparkles';
  accentFrom: string;
  accentTo: string;
  isEarned: boolean;
  isEquipped: boolean;
  progressCurrent: number;
  progressTarget: number;
}

export interface AchievementItem {
  id: string;
  title: string;
  category: 'creator' | 'social' | 'wealth' | 'live' | 'community';
  description: string;
  rewardLabel: string;
  progressCurrent: number;
  progressTarget: number;
  progressPercent: number;
  isUnlocked: boolean;
  tier: 'starter' | 'rising' | 'elite' | 'legend';
}



export interface LiveStream {
  id: string;
  title: string;
  category: string;
  host: UserProfile;
  coverImage: string;
  viewerCount: string;
  numericViewers: number;
  isLive: boolean;
  tags: string[];
  guests: UserProfile[];
  likesCount: number;
  commentsCount?: number;
  streamUrl?: string;
  startTime?: number;
  announcement?: string;
  allowGuests?: boolean;
  isPrivate?: boolean;
  status?: 'active' | 'empty' | 'closed';
  hostPresent?: boolean;
  hostLastSeen?: number;
  updatedAt?: number;
  emptySince?: number | null;
  closesAt?: number | null;
  streamType?: 'solo' | 'live' | 'pk';
  rtcEngine?: 'AGORA' | 'CLOUDFLARE_SFU';
  rtcProvider?: 'agora' | 'cloudflare_sfu';
  rtcStatus?: 'active' | 'reconnecting' | 'ended';
  isTestRoom?: boolean;
}

export type PartySofaTheme = 'default' | 'gold' | 'green';
export type PartySeatDesign = 'star' | 'mic_square' | 'mic_round' | 'throne' | 'crystal' | 'cyber';

export type RoomKickDuration = 'session' | '24h' | '7d' | '15d' | '30d';

export interface RoomKickRecord {
  id: string; // deterministic: `${roomId}_${targetUserId}`
  roomId: string;
  roomTitle?: string;
  hostId: string;
  targetUserId: string;
  targetUserName: string;
  targetUserAvatar?: string;
  durationType: RoomKickDuration;
  kickedAt: number;
  expiresAt: number | null; // null = current stream/session only
}

export interface HostModeratorRecord {
  id: string; // deterministic: `${hostId}_${moderatorUserId}`
  hostId: string;
  moderatorUserId: string;
  moderatorName: string;
  moderatorUsername?: string;
  moderatorDisplayId?: string;
  moderatorAvatar?: string;
  assignedByName?: string;
  assignedAt: number;
}

export type PartyMusicSourceType = 'gallery_audio' | 'gallery_video' | 'youtube';

export interface PartyMusicTrackMeta {
  id: string;
  title: string;
  artist?: string;
  sourceType: PartyMusicSourceType;
  durationSec: number;
  youtubeVideoId?: string;
  thumbnailUrl?: string;
  mimeType?: string;
}

export interface PartyMusicState {
  roomId: string;
  hostId: string;
  status: 'idle' | 'playing' | 'paused' | 'stopped';
  activeTrack: PartyMusicTrackMeta | null;
  queue: PartyMusicTrackMeta[];
  currentIndex: number;
  positionSec: number;
  volume: number;
  updatedAt: number;
  serverTime?: number;
  updatedBy: string;
  audioTransport: 'agora' | 'webrtc' | 'youtube_sync' | 'none';
}

export type SeatFlowStatus = 'pending' | 'accepted' | 'rejected' | 'expired' | 'cancelled';

export interface SeatInviteEntry {
  id: string;
  seatIndex: number;
  toUserId: string;
  toUserName?: string;
  toUserAvatar?: string;
  fromHost: UserProfile;
  createdAt: number;
  expiresAt: number;
  status?: SeatFlowStatus;
  resolvedAt?: number;
  assignedSeatIndex?: number;
}

export interface PartySeatMeta {
  seatId: string;
  seatPosition: number;
  occupiedByUserId: string | null;
  joinedAt: number | null;
  audioStatus: 'idle' | 'connecting' | 'connected' | 'reconnecting';
  isMicMuted: boolean;
  isHostSeat: boolean;
}

export interface PartyRoom {
  id: string;
  title: string;
  category: 'Party' | 'Music' | 'Game' | 'Chat' | 'Friendship' | 'Trending' | 'Love' | 'Dance';
  host: UserProfile;
  coverImage: string;
  iconType: 'mic' | 'game' | 'heart' | 'chat' | 'lips' | 'music' | 'dance';
  participantCount: string;
  numericParticipants: number;
  isAudioRoom: boolean;
  maxSeats: number;
  guestSeatCount?: 4 | 8 | 12 | 16;
  roomType: 'public' | 'private' | 'secret';
  announcement?: string;
  seats: (UserProfile | null)[];
  guestSeats?: (UserProfile | null)[];
  vipSeat?: UserProfile | null;
  allMuted?: boolean;
  roomCode?: string;
  seatMeta?: Record<string, PartySeatMeta>;
  mutedSeatIndices?: number[];
  displayId?: string;
  password?: string;
  isLocked?: boolean;
  allowJoin?: boolean;
  seatRequests?: SeatRequest[];
  seatInvites?: SeatInviteEntry[];
  seatRequestHistory?: SeatRequest[];
  seatInviteHistory?: SeatInviteEntry[];
  isOwnerPresent?: boolean;
  startTime?: number;
  likesCount?: number;
  chatClearedAt?: number;
  backgroundType?: 'preset' | 'host_dp' | 'custom';
  backgroundId?: string;
  backgroundImage?: string;
  seatTheme?: PartySofaTheme;
  seatDesign?: PartySeatDesign;
  seatCoinsReceived?: Record<string, number>;
  status?: 'active' | 'empty' | 'closed';
  hostPresent?: boolean;
  hostLastSeen?: number;
  updatedAt?: number;
  emptySince?: number | null;
  closesAt?: number | null;
  musicState?: PartyMusicState;
  roomSchemaVersion?: number;
  rtcEngine?: 'AGORA' | 'CLOUDFLARE_SFU';
  rtcProvider?: 'agora' | 'cloudflare_sfu';
  rtcStatus?: 'active' | 'reconnecting' | 'ended';
  isTestRoom?: boolean;
}

export interface LiveViewerInfo {
  userId: string;
  name: string;
  username?: string;
  avatar: string;
  level: number;
  vipLevel: number;
  superVipLevel?: number;
  isVIP: boolean;
  isSuperVIP?: boolean;
  joinedAt: number;
  lastSeen: number;
  isHost?: boolean;
}

export interface RankingConfig {
  giftValueWeight: number;
  uniqueViewerWeight: number;
  engagementWeight: number;
  activeLiveBoost: number;
  updatedAt?: string;
  updatedBy?: string;
}

export interface BroadcasterRankingEntry {
  rank: number;
  user: UserProfile;
  score: number;
  formattedScore: string;
  liveStreamId?: string;
  isCurrentlyLive: boolean;
  breakdown: {
    giftsCoinValue: number;
    uniqueViewers: number;
    totalLikes: number;
    totalComments: number;
  };
}

export interface SeatRequest {
  id: string;
  user: UserProfile;
  seatIndex: number;
  requestedAt: number;
  status?: SeatFlowStatus;
  resolvedAt?: number;
  resolvedByName?: string;
  assignedSeatIndex?: number;
}

export interface SeatInvitation {
  id: string;
  fromHost: UserProfile;
  toUser: UserProfile;
  seatIndex: number;
  sentAt: number;
}

export type GiftBlendMode = 'normal' | 'screen' | 'lighten';
export type GiftAnimationFormat = 'webm' | 'mp4' | 'svga' | 'emoji';

export interface GiftItem {
  id: string;
  name: string;
  category: string;
  coins: number;
  /** Level / EXP contribution value awarded when sent (defaults to coins if omitted). */
  levelValue?: number;
  icon: string;
  imageColor: string;
  animationType: 'pop' | 'glow' | 'float' | 'blast';
  thumbnailUrl?: string;
  videoUrl?: string;
  svgaUrl?: string;
  animationFormat?: GiftAnimationFormat;
  isFullScreenVideo?: boolean;
  opacity?: number;
  blendMode?: GiftBlendMode;
  featherEdges?: boolean;
  soundEnabled?: boolean;
  volume?: number;
  hasNativeAlpha?: boolean;
  hasNativeAudio?: boolean;
}

export interface SeatedGiftRecipient {
  user: UserProfile;
  seatIndex: number;
  isHost: boolean;
}

export interface GiftCelebrationEvent {
  id: string;
  gift: GiftItem;
  sender: string;
  senderId?: string;
  senderAvatar?: string;
  recipient: string;
  recipientId?: string;
  recipientCount?: number;
  recipientNames?: string[];
  isSendToAll?: boolean;
  comboCount?: number;
  comboGroupId?: string;
  quantity: number;
  /** Exact total number of back-to-back animation replays (e.g. combo rounds × recipients) */
  repeatCount?: number;
  timestamp?: number;
  roomId?: string;
  streamId?: string;
  screenScope?: 'party_room' | 'live_stream' | 'videos' | 'global';
}

export interface MessageReaction {
  emoji: string;
  userId: string;
  userName: string;
}

export interface MessageReplyPreview {
  id: string;
  senderId?: string;
  senderName: string;
  text: string;
  type?: 'text' | 'voice' | 'image' | 'video' | 'file' | 'room_invite' | 'profile_share' | 'post_share' | 'coin_request';
}


export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  senderLevel?: number;
  senderVip?: number;
  senderSuperVip?: number;
  senderIsVip?: boolean;
  isHost?: boolean;
  isPinned?: boolean;
  text: string;
  timestamp: string;
  createdAtMillis?: number;
  status?: 'sending' | 'sent' | 'delivered' | 'read';
  type?: 'text' | 'voice' | 'image' | 'video' | 'file' | 'room_invite' | 'profile_share' | 'post_share' | 'coin_request';
  mediaUrl?: string;
  mediaName?: string;
  mediaSize?: string;
  voiceDuration?: number; // in seconds
  voiceWaveform?: number[];
  replyTo?: MessageReplyPreview;
  reactions?: MessageReaction[];
  mentions?: string[];
  isEdited?: boolean;
  isStarred?: boolean;
  isForwarded?: boolean;
  deletedForEveryone?: boolean;
  deletedForUsers?: string[];
  isSystem?: boolean;
  roomInvite?: {
    roomId: string;
    title: string;
    category: string;
    hostName: string;
    hostAvatar: string;
  };
  coinRequest?: {
    coins: number;
    agencyId: string;
    agencyName: string;
    agencyCode: string;
    buyerDisplayId: string;
    note?: string;
  };
  gift?: {
    id?: string;
    eventId?: string;
    name: string;
    icon: string;
    coins?: number;
    levelValue?: number;
    quantity: number;
    recipientId?: string;
    recipientIds?: string[];
    recipientName?: string;
    recipientCount?: number;
    isSendToAll?: boolean;
    comboCount?: number;
    comboGroupId?: string;
    thumbnailUrl?: string;
    videoUrl?: string;
    svgaUrl?: string;
    animationFormat?: GiftAnimationFormat;
  };
}

export interface ChatGroup {
  id: string;
  name: string;
  avatar: string;
  description: string;
  creatorId: string;
  adminIds: string[];
  moderatorIds: string[];
  memberIds: string[];
  membersCount: number;
  privacy: 'public' | 'private';
  onlyAdminsCanMessage: boolean;
  createdAt: string;
  updatedAt: string;
  lastMessage?: string;
  lastMessageTime?: string;
  unreadCount?: number;
}

export interface Conversation {
  id: string;
  type?: 'direct' | 'group';
  user: UserProfile;
  group?: ChatGroup;
  lastMessage: string;
  lastMessageType?: 'text' | 'voice' | 'image' | 'video' | 'file' | 'room_invite';
  lastMessageStatus?: 'sending' | 'sent' | 'delivered' | 'read';
  lastMessageSenderId?: string;
  timestamp: string;
  unreadCount: number;
  isOnline: boolean;
  isPinned?: boolean;
  isArchived?: boolean;
  isMuted?: boolean;
  isRequest?: boolean; // Message request from non-friend
  isBlocked?: boolean;
  clearedAtMillis?: number;
}

export interface StoreProduct {
  id: string;
  name: string;
  category: 'coins' | 'vip' | 'entrance' | 'gifts' | 'frames' | 'gear';
  price: number;
  currency: 'coins' | 'diamonds' | 'usd';
  priceDisplay: string;
  image: string;
  badge?: string;
  rarity?: 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';
  description: string;
  benefits: string[];
  isPopular?: boolean;
  previewEffect?: string;
}

export interface CartItem {
  product: StoreProduct;
  quantity: number;
}

export type RankingScope = 'global' | 'solo' | 'party';
export type RankingCategory = 'all' | 'host' | 'gifter' | 'viewer';
export type RankingPeriod = 'hourly' | 'daily' | 'weekly' | 'monthly' | 'all_time';

export interface RankingEntryMetrics {
  giftsCoins: number;
  giftsCount: number;
  uniqueViewers: number;
  likesCount: number;
  commentsCount: number;
  watchMinutes: number;
  sessionsCount: number;
}

export interface RankingEntry {
  rank: number;
  user: UserProfile;
  score: string;
  numericScore: number;
  badge?: 'gold' | 'silver' | 'bronze';
  trend?: 'up' | 'down' | 'same';
  roleLabel?: string;
  isLive?: boolean;
  liveContextId?: string;
  liveContextType?: 'solo' | 'party';
  metrics?: RankingEntryMetrics;
}

export interface RankingResponse {
  rankings: RankingEntry[];
  myRank: number | null;
  myEntry?: RankingEntry | null;
  totalCount: number;
  scope: RankingScope;
  category: RankingCategory;
  period: RankingPeriod;
  contextId?: string | null;
  resetAt?: number | null;
  config?: RankingConfig;
}

export interface RechargePackage {
  id: string;
  coins: number;
  bonusCoins?: number;
  price: string;
  isPopular?: boolean;
  discountBadge?: string;
}

export interface Transaction {
  id: string;
  type: 'recharge' | 'gift_sent' | 'gift_received' | 'vip_upgrade';
  description: string;
  amount: number;
  date: string;
  status: 'completed' | 'pending';
}

export type NotificationCategory =
  | 'messages'
  | 'gifts'
  | 'followers'
  | 'rooms'
  | 'pk'
  | 'wallet'
  | 'agency'
  | 'progression'
  | 'system';

export type NotificationActionType =
  | 'open_chat'
  | 'open_live'
  | 'open_room'
  | 'open_wallet'
  | 'open_agency'
  | 'open_profile'
  | 'open_reels'
  | 'open_pk'
  | 'open_store'
  | 'open_admin'
  | 'open_notifications';

export interface NotificationPreferences {
  messages: boolean;
  gifts: boolean;
  followers: boolean;
  rooms: boolean;
  pk: boolean;
  wallet: boolean;
  agency: boolean;
  progression: boolean;
  system: boolean;
  soundEnabled: boolean;
  vibrateEnabled: boolean;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  messages: true,
  gifts: true,
  followers: true,
  rooms: true,
  pk: true,
  wallet: true,
  agency: true,
  progression: true,
  system: true,
  soundEnabled: true,
  vibrateEnabled: true,
};

export interface NotificationItem {
  id: string;
  type: 'all' | NotificationCategory | 'like' | 'follow' | 'gift';
  title: string;
  message: string;
  avatar?: string;
  senderId?: string;
  senderName?: string;
  actionType?: NotificationActionType;
  targetId?: string;
  actionUrl?: string;
  priority?: 'normal' | 'high' | 'urgent';
  timestamp: string;
  createdAtMs?: number;
  isRead: boolean;
}

export * from './pk';
export * from './videoAndRoom';
export * from './wallet';
export * from './levelAndVip';
export * from './store';



