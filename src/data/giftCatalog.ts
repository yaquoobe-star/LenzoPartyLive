import { GiftItem } from '../types';

export const GIFT_CATEGORIES = ['All'] as const;

export type GiftCategoryType = typeof GIFT_CATEGORIES[number];

/**
 * Exclusive Production Full-Screen Animated Gift Catalog (7 matched WebM + PNG thumbnail assets).
 * All legacy small/emoji gifts and extra categories have been removed per user request.
 */
export const PREMIUM_ANIMATED_GIFTS: GiftItem[] = [
  {
    id: 'gift_enchanted_butterfly',
    name: 'Enchanted Butterfly',
    category: 'Animated',
    coins: 800,
    icon: '🦋',
    imageColor: 'from-violet-500 via-fuchsia-400 to-cyan-400',
    animationType: 'glow',
    thumbnailUrl: '/assets/aistudio/Enchanted_Butterfly_thumb_b8149656.png',
    videoUrl: '/assets/aistudio/Enchanted_Butterfly_23644a06.webm',
    isFullScreenVideo: true,
    opacity: 0.8,
    blendMode: 'normal',
    featherEdges: true,
    soundEnabled: true,
    volume: 0.85,
    hasNativeAlpha: false,
    hasNativeAudio: false,
  },
  {
    id: 'gift_party_dancer',
    name: 'Party Dancer',
    category: 'Animated',
    coins: 1500,
    icon: '🕺',
    imageColor: 'from-fuchsia-500 via-purple-500 to-cyan-400',
    animationType: 'blast',
    thumbnailUrl: '/assets/aistudio/Party_Dancer_thumb_10cc0246.png',
    videoUrl: '/assets/aistudio/Party_Dancer_6351e78f.webm',
    isFullScreenVideo: true,
    opacity: 0.82,
    blendMode: 'normal',
    featherEdges: true,
    soundEnabled: true,
    volume: 0.85,
    hasNativeAlpha: false,
    hasNativeAudio: false,
  },
  {
    id: 'gift_heart_of_love',
    name: 'Heart of Love',
    category: 'Animated',
    coins: 3000,
    icon: '💖',
    imageColor: 'from-pink-500 via-rose-400 to-fuchsia-500',
    animationType: 'glow',
    thumbnailUrl: '/assets/aistudio/Heart_of_Love_thumb_645f0a2a.png',
    videoUrl: '/assets/aistudio/Heart_of_Love_9f7ce8b3.webm',
    isFullScreenVideo: true,
    opacity: 0.82,
    blendMode: 'normal',
    featherEdges: true,
    soundEnabled: true,
    volume: 0.85,
    hasNativeAlpha: false,
    hasNativeAudio: false,
  },
  {
    id: 'gift_neon_supercar',
    name: 'Neon Supercar',
    category: 'Animated',
    coins: 5000,
    icon: '🏎️',
    imageColor: 'from-cyan-400 via-blue-500 to-indigo-600',
    animationType: 'blast',
    thumbnailUrl: '/assets/aistudio/Neon_Supercar_thumb_5911c22a.png',
    videoUrl: '/assets/aistudio/Neon_Supercar_877a0024.webm',
    isFullScreenVideo: true,
    opacity: 0.88,
    blendMode: 'screen',
    featherEdges: true,
    soundEnabled: true,
    volume: 0.85,
    hasNativeAlpha: false,
    hasNativeAudio: false,
  },
  {
    id: 'gift_royal_proposal',
    name: 'Royal Proposal',
    category: 'Animated',
    coins: 10000,
    icon: '💍',
    imageColor: 'from-amber-400 via-rose-500 to-red-600',
    animationType: 'blast',
    thumbnailUrl: '/assets/aistudio/Royal_Proposal_thumb_70cf14b6.png',
    videoUrl: '/assets/aistudio/Royal_Proposal_e6cb04c2.webm',
    isFullScreenVideo: true,
    opacity: 0.82,
    blendMode: 'normal',
    featherEdges: true,
    soundEnabled: true,
    volume: 0.85,
    hasNativeAlpha: false,
    hasNativeAudio: false,
  },
  {
    id: 'gift_thunder_lion',
    name: 'Thunder Lion',
    category: 'Animated',
    coins: 15000,
    icon: '🦁',
    imageColor: 'from-amber-400 via-orange-500 to-indigo-600',
    animationType: 'blast',
    thumbnailUrl: '/assets/aistudio/Thunder_Lion_thumb_b40b959f.png',
    videoUrl: '/assets/aistudio/Thunder_Lion_31aeca96.webm',
    isFullScreenVideo: true,
    opacity: 0.88,
    blendMode: 'screen',
    featherEdges: true,
    soundEnabled: true,
    volume: 0.85,
    hasNativeAlpha: false,
    hasNativeAudio: false,
  },
  {
    id: 'gift_emerald_cobra',
    name: 'Emerald Cobra',
    category: 'Animated',
    coins: 24000,
    icon: '🐍',
    imageColor: 'from-emerald-400 via-teal-500 to-amber-500',
    animationType: 'blast',
    thumbnailUrl: '/assets/aistudio/Emerald_Cobra_thumb_d3545c93.png',
    videoUrl: '/assets/aistudio/Emerald_Cobra_c0e729db.webm',
    isFullScreenVideo: true,
    opacity: 0.88,
    blendMode: 'screen',
    featherEdges: true,
    soundEnabled: true,
    volume: 0.85,
    hasNativeAlpha: false,
    hasNativeAudio: false,
  },
];

export function generate500GiftCatalog(): GiftItem[] {
  return [...PREMIUM_ANIMATED_GIFTS];
}

// Active catalog containing exclusively the 7 Full-Screen Animated Gifts
export const ALL_500_GIFTS: GiftItem[] = [...PREMIUM_ANIMATED_GIFTS];

const GIFT_LOOKUP_BY_ID = new Map<string, GiftItem>();
const GIFT_LOOKUP_BY_NAME = new Map<string, GiftItem>();
ALL_500_GIFTS.forEach((g) => {
  GIFT_LOOKUP_BY_ID.set(g.id, g);
  GIFT_LOOKUP_BY_NAME.set(g.name.toLowerCase(), g);
});

/**
 * Hydrates a partial gift payload (e.g. from a WebSocket broadcast) with full catalog metadata
 * such as local WebM videoUrl, PNG thumbnailUrl, opacity, blendMode, and audio defaults.
 */
export function hydrateGiftMetadata(partial: Partial<GiftItem> | null | undefined): GiftItem {
  const byId = partial?.id ? GIFT_LOOKUP_BY_ID.get(partial.id) : undefined;
  const byName = !byId && partial?.name ? GIFT_LOOKUP_BY_NAME.get(partial.name.toLowerCase()) : undefined;
  const base = byId || byName;

  const videoUrl = partial?.videoUrl || base?.videoUrl;
  const thumbnailUrl = partial?.thumbnailUrl || base?.thumbnailUrl;

  return {
    id: partial?.id || base?.id || `gift_${Date.now()}`,
    name: partial?.name || base?.name || 'Gift',
    category: (partial?.category || base?.category || 'Animated') as GiftItem['category'],
    coins: typeof partial?.coins === 'number' && partial.coins > 0 ? partial.coins : base?.coins || 1,
    icon: partial?.icon || base?.icon || '🎁',
    imageColor: partial?.imageColor || base?.imageColor || 'from-[#8B20FF] to-[#F328D5]',
    animationType: partial?.animationType || base?.animationType || 'glow',
    thumbnailUrl,
    videoUrl,
    isFullScreenVideo: Boolean(partial?.isFullScreenVideo ?? base?.isFullScreenVideo ?? videoUrl),
    opacity: typeof partial?.opacity === 'number' ? partial.opacity : base?.opacity ?? 0.84,
    blendMode: partial?.blendMode || base?.blendMode || 'normal',
    featherEdges: partial?.featherEdges ?? base?.featherEdges ?? true,
    soundEnabled: partial?.soundEnabled ?? base?.soundEnabled ?? true,
    volume: typeof partial?.volume === 'number' ? partial.volume : base?.volume ?? 0.85,
    hasNativeAlpha: partial?.hasNativeAlpha ?? base?.hasNativeAlpha ?? false,
    hasNativeAudio: partial?.hasNativeAudio ?? base?.hasNativeAudio ?? false,
  };
}
