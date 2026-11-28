import { 
  UserProfile, 
  LiveStream, 
  PartyRoom, 
  GiftItem, 
  Conversation, 
  RankingEntry, 
  RechargePackage, 
  Transaction,
  NotificationItem,
  ChatMessage
} from '../types';
import { PREMIUM_ANIMATED_GIFTS } from './giftCatalog';

export const CURRENT_USER: UserProfile = {
  id: 'guest',
  displayId: '',
  name: 'Guest User',
  username: '',
  avatar: '',
  coverImage: '',
  bio: '',
  level: 1,
  currentExp: 0,
  nextLevelExp: 500,
  totalGiftsReceived: 0,
  totalGiftsValue: 0,
  vipLevel: 0,
  isVIP: false,
  fansCount: '0',
  followersCount: 0,
  followingCount: 0,
  likesCount: '0',
  totalLikes: 0,
  coins: 0,
  diamonds: 0,
  gender: 'unspecified',
  country: '',
  birthday: '',
  isFollowing: false,
};

export const MOCK_USERS: Record<string, UserProfile> = {};

export const MOCK_LIVE_STREAMS: LiveStream[] = [];

export const MOCK_PARTY_ROOMS: PartyRoom[] = [];

export const MOCK_GIFTS: GiftItem[] = [...PREMIUM_ANIMATED_GIFTS];

export const MOCK_CONVERSATIONS: Conversation[] = [];

export const MOCK_STAR_RANKINGS: RankingEntry[] = [];

export const MOCK_CONTRIBUTION_RANKINGS: RankingEntry[] = [];

export const MOCK_WEALTH_RANKINGS: RankingEntry[] = [];

export const MOCK_RECHARGE_PACKAGES: RechargePackage[] = [
  { id: 'pack_1', coins: 100, price: '$0.99' },
  { id: 'pack_2', coins: 550, bonusCoins: 50, price: '$4.99', isPopular: true, discountBadge: '+10% Bonus' },
  { id: 'pack_3', coins: 1200, bonusCoins: 150, price: '$9.99', discountBadge: '+15% Bonus' },
  { id: 'pack_4', coins: 3800, bonusCoins: 600, price: '$29.99', discountBadge: '+20% Bonus' },
  { id: 'pack_5', coins: 13000, bonusCoins: 2500, price: '$99.99', discountBadge: '+25% Extra' },
  { id: 'pack_6', coins: 70000, bonusCoins: 18000, price: '$499.99', discountBadge: 'VIP Elite' }
];

export const MOCK_TRANSACTIONS: Transaction[] = [];

export const MOCK_NOTIFICATIONS: NotificationItem[] = [];

export const INITIAL_CHAT_MESSAGES: ChatMessage[] = [];
