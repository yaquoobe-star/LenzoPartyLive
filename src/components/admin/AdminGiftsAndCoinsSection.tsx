import React, { useMemo, useRef, useState } from 'react';
import {
  Coins,
  Edit3,
  Eye,
  Film,
  FolderPlus,
  Gift,
  History,
  Image as ImageIcon,
  Layers,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ALL_500_GIFTS,
  detectGiftAnimationFormat,
  isSvgaAssetUrl,
} from '../../data/giftCatalog';
import {
  AdminGiftCatalogRecord,
  AdminGiftCategoryRecord,
  adminDeleteGiftCatalogItem,
  adminDeleteGiftCategory,
  adminSaveGiftCatalogItem,
  adminSaveGiftCategory,
  adminUploadGiftAsset,
} from '../../services/superAdminService';
import {
  GiftAnimationFormat,
  GiftBlendMode,
  GiftCelebrationEvent,
  GiftItem,
  GiftTransactionRecord,
} from '../../types';
import { AdminFinanceTab } from '../screens/AdminFinanceTab';
import { FullScreenGiftOverlay } from '../common/FullScreenGiftOverlay';

interface AdminGiftsAndCoinsSectionProps {
  giftOverrides: AdminGiftCatalogRecord[];
  giftCategories: AdminGiftCategoryRecord[];
  giftTxs: GiftTransactionRecord[];
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

type CoinsGiftsSubTab = 'catalog' | 'categories' | 'gift_history' | 'finance_economy';

const ANIMATION_OPTIONS: Array<'pop' | 'glow' | 'float' | 'blast'> = ['pop', 'glow', 'float', 'blast'];
const BLEND_MODE_OPTIONS: Array<{ value: GiftBlendMode; label: string }> = [
  { value: 'normal', label: 'Normal (Semi-Transparent)' },
  { value: 'screen', label: 'Screen (Dark BG Transparent)' },
  { value: 'lighten', label: 'Lighten (Bright Glow Blend)' },
];
const GRADIENT_PRESETS = [
  { label: 'Violet Pink', value: 'from-[#8B20FF] to-[#F328D5]' },
  { label: 'Royal Gold', value: 'from-amber-400 to-yellow-600' },
  { label: 'Crimson Rose', value: 'from-rose-500 to-red-600' },
  { label: 'Ocean Cyan', value: 'from-cyan-400 to-blue-600' },
  { label: 'Emerald Mint', value: 'from-emerald-400 to-teal-600' },
];

interface EditableGiftState {
  id: string;
  name: string;
  category: string;
  coins: string;
  levelValue: string;
  levelValueTouched: boolean;
  icon: string;
  thumbnailUrl: string;
  imageColor: string;
  animationType: 'pop' | 'glow' | 'float' | 'blast';
  animationFormat: GiftAnimationFormat;
  videoUrl: string;
  svgaUrl: string;
  isFullScreenVideo: boolean;
  opacity: number;
  blendMode: GiftBlendMode;
  featherEdges: boolean;
  soundEnabled: boolean;
  volume: number;
  hasNativeAlpha: boolean;
  hasNativeAudio: boolean;
  enabled: boolean;
  sortOrder: string;
  isCustom: boolean;
}

interface EditableCategoryState {
  id?: string;
  name: string;
  icon: string;
  sortOrder: string;
  enabled: boolean;
}

export const AdminGiftsAndCoinsSection: React.FC<AdminGiftsAndCoinsSectionProps> = ({
  giftOverrides,
  giftCategories,
  giftTxs,
  onNotify,
  onError,
}) => {
  const [subTab, setSubTab] = useState<CoinsGiftsSubTab>('catalog');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogFilter, setCatalogFilter] = useState<'all' | 'animated' | 'custom_or_edited' | 'disabled'>(
    'all'
  );
  const [historySearch, setHistorySearch] = useState('');

  // Gift Editor state
  const [editingGift, setEditingGift] = useState<EditableGiftState | null>(null);
  const [savingGift, setSavingGift] = useState(false);
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [thumbUploadPct, setThumbUploadPct] = useState(0);
  const [uploadingAnim, setUploadingAnim] = useState(false);
  const [animUploadPct, setAnimUploadPct] = useState(0);
  const thumbFileInputRef = useRef<HTMLInputElement | null>(null);
  const animFileInputRef = useRef<HTMLInputElement | null>(null);

  // Category Editor modal state
  const [editingCategory, setEditingCategory] = useState<EditableCategoryState | null>(null);
  const [savingCategory, setSavingCategory] = useState(false);

  // Live Full-Screen Preview Modal state
  const [previewGift, setPreviewGift] = useState<EditableGiftState | null>(null);
  const [savingPreview, setSavingPreview] = useState(false);

  const overrideMap = useMemo(() => {
    const map = new Map<string, AdminGiftCatalogRecord>();
    giftOverrides.forEach((g) => map.set(g.id, g));
    return map;
  }, [giftOverrides]);

  // Dynamic category dropdown options: default 'Animated' + all Admin-created categories
  const categorySelectOptions = useMemo(() => {
    const names = new Set<string>(['Animated']);
    giftCategories.forEach((c) => {
      if (c.name.trim()) names.add(c.name.trim());
    });
    if (editingGift?.category?.trim()) {
      names.add(editingGift.category.trim());
    }
    return Array.from(names);
  }, [giftCategories, editingGift?.category]);

  const combinedCatalog = useMemo(() => {
    const baseIds = new Set(ALL_500_GIFTS.map((g) => g.id));
    const list: Array<{
      id: string;
      name: string;
      category: string;
      coins: number;
      levelValue: number;
      icon: string;
      thumbnailUrl: string;
      imageColor: string;
      animationType: 'pop' | 'glow' | 'float' | 'blast';
      animationFormat: GiftAnimationFormat;
      videoUrl: string;
      svgaUrl: string;
      isFullScreenVideo: boolean;
      opacity: number;
      blendMode: GiftBlendMode;
      featherEdges: boolean;
      soundEnabled: boolean;
      volume: number;
      hasNativeAlpha: boolean;
      hasNativeAudio: boolean;
      enabled: boolean;
      sortOrder: number;
      isCustom: boolean;
      isOverridden: boolean;
    }> = [];

    // Custom admin gifts first
    giftOverrides
      .filter((ov) => !baseIds.has(ov.id))
      .forEach((ov) => {
        const rawSvga = ov.svgaUrl || (isSvgaAssetUrl(ov.videoUrl || ov.animationUrl) ? (ov.videoUrl || ov.animationUrl || '') : '');
        const rawVideo = rawSvga ? '' : ov.videoUrl || ov.animationUrl || '';
        const format = detectGiftAnimationFormat(rawVideo, rawSvga, ov.animationFormat);
        list.push({
          id: ov.id,
          name: ov.name,
          category: ov.category || 'Animated',
          coins: ov.coins,
          levelValue: typeof ov.levelValue === 'number' ? ov.levelValue : ov.coins,
          icon: ov.icon,
          thumbnailUrl: ov.thumbnailUrl || ov.iconUrl || '',
          imageColor: ov.imageColor,
          animationType: ov.animationType,
          animationFormat: format,
          videoUrl: rawVideo,
          svgaUrl: rawSvga,
          isFullScreenVideo: Boolean(ov.isFullScreenVideo || rawVideo || rawSvga),
          opacity: ov.opacity ?? 0.84,
          blendMode: ov.blendMode ?? 'normal',
          featherEdges: ov.featherEdges ?? true,
          soundEnabled: ov.soundEnabled ?? true,
          volume: ov.volume ?? 0.85,
          hasNativeAlpha: ov.hasNativeAlpha ?? false,
          hasNativeAudio: ov.hasNativeAudio ?? Boolean(rawVideo && !rawSvga),
          enabled: ov.enabled,
          sortOrder: ov.sortOrder,
          isCustom: true,
          isOverridden: true,
        });
      });

    // Base catalog items (the 7 built-in Full-Screen Animated Gifts) merged with Firestore overrides
    ALL_500_GIFTS.forEach((base, idx) => {
      const ov = overrideMap.get(base.id);
      const rawSvga = ov?.svgaUrl || (isSvgaAssetUrl(ov?.videoUrl || ov?.animationUrl) ? (ov?.videoUrl || ov?.animationUrl || '') : '');
      const rawVideo = rawSvga ? '' : ov?.videoUrl || ov?.animationUrl || base.videoUrl || '';
      const thumbnailUrl = ov?.thumbnailUrl || ov?.iconUrl || base.thumbnailUrl || '';
      const coins = ov?.coins ?? base.coins;
      const format = detectGiftAnimationFormat(rawVideo, rawSvga, ov?.animationFormat || base.animationFormat);
      list.push({
        id: base.id,
        name: ov?.name ?? base.name,
        category: ov?.category ?? base.category,
        coins,
        levelValue: typeof ov?.levelValue === 'number' ? ov.levelValue : base.levelValue ?? coins,
        icon: ov?.icon ?? base.icon,
        thumbnailUrl,
        imageColor: ov?.imageColor ?? base.imageColor,
        animationType: ov?.animationType ?? base.animationType,
        animationFormat: format,
        videoUrl: rawVideo,
        svgaUrl: rawSvga,
        isFullScreenVideo: Boolean(ov?.isFullScreenVideo ?? base.isFullScreenVideo ?? (rawVideo || rawSvga)),
        opacity: ov?.opacity ?? base.opacity ?? 0.84,
        blendMode: ov?.blendMode ?? base.blendMode ?? 'normal',
        featherEdges: ov?.featherEdges ?? base.featherEdges ?? true,
        soundEnabled: ov?.soundEnabled ?? base.soundEnabled ?? true,
        volume: ov?.volume ?? base.volume ?? 0.85,
        hasNativeAlpha: ov?.hasNativeAlpha ?? base.hasNativeAlpha ?? false,
        hasNativeAudio: ov?.hasNativeAudio ?? base.hasNativeAudio ?? false,
        enabled: ov ? ov.enabled : true,
        sortOrder: ov?.sortOrder ?? idx + 1,
        isCustom: false,
        isOverridden: Boolean(ov),
      });
    });

    const q = catalogSearch.trim().toLowerCase();
    return list.filter((item) => {
      if (catalogFilter === 'animated' && !item.videoUrl && !item.svgaUrl) return false;
      if (catalogFilter === 'custom_or_edited' && !item.isOverridden) return false;
      if (catalogFilter === 'disabled' && item.enabled) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        String(item.coins).includes(q) ||
        item.animationFormat.toLowerCase().includes(q)
      );
    });
  }, [giftOverrides, overrideMap, catalogSearch, catalogFilter]);

  const totalAnimatedCount = useMemo(() => {
    const baseIds = new Set(ALL_500_GIFTS.map((g) => g.id));
    const customAnimated = giftOverrides.filter(
      (g) => !baseIds.has(g.id) && Boolean(g.videoUrl || g.svgaUrl || g.animationUrl)
    ).length;
    return ALL_500_GIFTS.length + customAnimated;
  }, [giftOverrides]);

  const filteredGiftHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return giftTxs.slice(0, 120);
    return giftTxs
      .filter(
        (tx) =>
          (tx.giftName || '').toLowerCase().includes(q) ||
          (tx.senderId || '').toLowerCase().includes(q) ||
          (tx.receiverId || '').toLowerCase().includes(q) ||
          (tx.id || '').toLowerCase().includes(q)
      )
      .slice(0, 120);
  }, [giftTxs, historySearch]);

  const toEditableState = (item: (typeof combinedCatalog)[number]): EditableGiftState => ({
    id: item.id,
    name: item.name,
    category: item.category,
    coins: String(item.coins),
    levelValue: String(item.levelValue),
    levelValueTouched: true,
    icon: item.icon,
    thumbnailUrl: item.thumbnailUrl,
    imageColor: item.imageColor,
    animationType: item.animationType,
    animationFormat: item.animationFormat,
    videoUrl: item.videoUrl,
    svgaUrl: item.svgaUrl,
    isFullScreenVideo: item.isFullScreenVideo,
    opacity: item.opacity,
    blendMode: item.blendMode,
    featherEdges: item.featherEdges,
    soundEnabled: item.soundEnabled,
    volume: item.volume,
    hasNativeAlpha: item.hasNativeAlpha,
    hasNativeAudio: item.hasNativeAudio,
    enabled: item.enabled,
    sortOrder: String(item.sortOrder),
    isCustom: item.isCustom,
  });

  const openNewGiftModal = () => {
    const defaultCat = giftCategories.find((c) => c.enabled)?.name || 'Animated';
    setSubTab('catalog');
    setEditingGift({
      id: `custom_${Date.now().toString(36)}`,
      name: '',
      category: defaultCat,
      coins: '1000',
      levelValue: '1000',
      levelValueTouched: false,
      icon: '👑',
      thumbnailUrl: '',
      imageColor: GRADIENT_PRESETS[1].value,
      animationType: 'blast',
      animationFormat: 'webm',
      videoUrl: '',
      svgaUrl: '',
      isFullScreenVideo: true,
      opacity: 0.85,
      blendMode: 'normal',
      featherEdges: true,
      soundEnabled: true,
      volume: 0.85,
      hasNativeAlpha: false,
      hasNativeAudio: true,
      enabled: true,
      sortOrder: '1',
      isCustom: true,
    });
  };

  const openNewCategoryModal = () => {
    setEditingCategory({
      name: '',
      icon: '✨',
      sortOrder: String((giftCategories.length + 1) * 10),
      enabled: true,
    });
  };

  const handleUploadThumbnailFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editingGift) return;
    setUploadingThumb(true);
    setThumbUploadPct(10);
    const res = await adminUploadGiftAsset(file, 'thumbnail', (pct) => setThumbUploadPct(pct));
    setUploadingThumb(false);
    if (res.success && res.url) {
      setEditingGift((prev) => (prev ? { ...prev, thumbnailUrl: res.url! } : prev));
      onNotify(`Thumbnail "${file.name}" uploaded & optimized (WebP/PNG). Click Save Gift to publish.`);
    } else {
      onError(res.error || 'Failed to upload thumbnail image.');
    }
  };

  const handleUploadAnimationFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editingGift) return;
    setUploadingAnim(true);
    setAnimUploadPct(5);
    const res = await adminUploadGiftAsset(file, 'animation', (pct) => setAnimUploadPct(pct));
    setUploadingAnim(false);
    if (res.success && res.url) {
      const fmt = res.format || detectGiftAnimationFormat(res.url, undefined);
      setEditingGift((prev) =>
        prev
          ? {
              ...prev,
              animationFormat: fmt,
              svgaUrl: fmt === 'svga' ? res.url! : '',
              videoUrl: fmt === 'svga' ? '' : res.url!,
              isFullScreenVideo: true,
              hasNativeAudio: fmt === 'webm' || fmt === 'mp4',
            }
          : prev
      );
      onNotify(
        `Animation "${file.name}" (${fmt.toUpperCase()}) uploaded permanently. Click Save Gift to publish.`
      );
    } else {
      onError(res.error || 'Failed to upload animation file.');
    }
  };

  const persistGiftState = async (state: EditableGiftState) => {
    const cleanThumb = state.thumbnailUrl.trim();
    const rawSvga = state.svgaUrl.trim() || (isSvgaAssetUrl(state.videoUrl) ? state.videoUrl.trim() : '');
    const cleanVideo = rawSvga ? '' : state.videoUrl.trim();
    const format = detectGiftAnimationFormat(cleanVideo, rawSvga, state.animationFormat);
    const parsedCoins = Math.max(1, Math.floor(Number(state.coins || 1)));
    const parsedLevelValue =
      state.levelValue.trim() !== '' && Number.isFinite(Number(state.levelValue))
        ? Math.max(0, Math.floor(Number(state.levelValue)))
        : parsedCoins;

    return adminSaveGiftCatalogItem({
      id: state.id,
      name: state.name,
      category: state.category || 'Animated',
      coins: parsedCoins,
      levelValue: parsedLevelValue,
      icon: state.icon || '🎁',
      iconUrl: cleanThumb || undefined,
      thumbnailUrl: cleanThumb || undefined,
      imageColor: state.imageColor,
      animationType: state.animationType,
      animationFormat: format,
      animationUrl: rawSvga || cleanVideo || undefined,
      videoUrl: cleanVideo || undefined,
      svgaUrl: rawSvga || undefined,
      isFullScreenVideo: Boolean(cleanVideo || rawSvga || state.isFullScreenVideo),
      opacity: state.opacity,
      blendMode: state.blendMode,
      featherEdges: state.featherEdges,
      soundEnabled: state.soundEnabled,
      volume: state.volume,
      hasNativeAlpha: state.hasNativeAlpha,
      hasNativeAudio: state.hasNativeAudio,
      enabled: state.enabled,
      sortOrder: Math.max(0, Math.floor(Number(state.sortOrder || 10))),
      isCustom: state.isCustom,
    });
  };

  const handleSaveGift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGift) return;
    if (uploadingThumb || uploadingAnim) {
      onError('Please wait for the file upload to finish before saving.');
      return;
    }
    setSavingGift(true);
    const res = await persistGiftState(editingGift);
    setSavingGift(false);
    if (res.success) {
      onNotify(
        `Gift "${editingGift.name}" saved permanently and is now live in the Gift Drawer across all rooms & streams.`
      );
      setEditingGift(null);
    } else {
      onError(res.error || 'Failed to save gift.');
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;
    setSavingCategory(true);
    const res = await adminSaveGiftCategory({
      id: editingCategory.id,
      name: editingCategory.name,
      icon: editingCategory.icon,
      sortOrder: Math.max(0, Math.floor(Number(editingCategory.sortOrder || 10))),
      enabled: editingCategory.enabled,
    });
    setSavingCategory(false);
    if (res.success) {
      const savedName = editingCategory.name.trim();
      if (editingGift && savedName) {
        setEditingGift((prev) => (prev ? { ...prev, category: savedName } : prev));
      }
      onNotify(`Gift Category "${savedName}" saved and synced live to the Gift Drawer.`);
      setEditingCategory(null);
    } else {
      onError(res.error || 'Failed to save gift category.');
    }
  };

  const handleDeleteCategory = async (cat: AdminGiftCategoryRecord) => {
    const res = await adminDeleteGiftCategory(cat.id, cat.name);
    if (res.success) {
      onNotify(`Gift Category "${cat.name}" deleted.`);
    } else {
      onError(res.error || 'Failed to delete gift category.');
    }
  };

  const handleToggleCategory = async (cat: AdminGiftCategoryRecord) => {
    const res = await adminSaveGiftCategory({
      id: cat.id,
      name: cat.name,
      icon: cat.icon || '✨',
      sortOrder: cat.sortOrder,
      enabled: !cat.enabled,
    });
    if (res.success) {
      onNotify(`Category "${cat.name}" is now ${!cat.enabled ? 'visible' : 'hidden'} in Gift Drawer.`);
    } else {
      onError(res.error || 'Failed to update category status.');
    }
  };

  const handleSaveFromPreview = async () => {
    if (!previewGift) return;
    setSavingPreview(true);
    const res = await persistGiftState(previewGift);
    setSavingPreview(false);
    if (res.success) {
      onNotify(
        `Updated "${previewGift.name}" (${Number(previewGift.coins).toLocaleString()} coins, ${Math.round(
          previewGift.opacity * 100
        )}% opacity, ${previewGift.blendMode}).`
      );
      setPreviewGift(null);
    } else {
      onError(res.error || 'Failed to save gift animation settings.');
    }
  };

  const handleToggleAvailability = async (item: (typeof combinedCatalog)[number]) => {
    const nextState = toEditableState(item);
    nextState.enabled = !item.enabled;
    const res = await persistGiftState(nextState);
    if (res.success) {
      onNotify(`Gift "${item.name}" is now ${!item.enabled ? 'active in Gift Drawer' : 'disabled'}.`);
    } else {
      onError(res.error || 'Failed to update gift availability.');
    }
  };

  const handleRemoveOverride = async (id: string, name: string, isCustom: boolean) => {
    const res = await adminDeleteGiftCatalogItem(id, name);
    if (res.success) {
      onNotify(
        isCustom
          ? `Custom gift "${name}" deleted.`
          : `Gift "${name}" restored to default catalog values.`
      );
    } else {
      onError(res.error || 'Failed to delete gift override.');
    }
  };

  const previewOverlayEvent: GiftCelebrationEvent | null = useMemo(() => {
    if (!previewGift) return null;
    const rawSvga = previewGift.svgaUrl.trim() || (isSvgaAssetUrl(previewGift.videoUrl) ? previewGift.videoUrl.trim() : '');
    const cleanVideo = rawSvga ? undefined : previewGift.videoUrl.trim() || undefined;
    const giftObj: GiftItem = {
      id: previewGift.id,
      name: previewGift.name || 'Preview Gift',
      category: previewGift.category || 'Animated',
      coins: Math.max(1, Math.floor(Number(previewGift.coins || 1))),
      levelValue: Math.max(0, Math.floor(Number(previewGift.levelValue || previewGift.coins || 1))),
      icon: previewGift.icon || '🎁',
      imageColor: previewGift.imageColor,
      animationType: previewGift.animationType,
      animationFormat: detectGiftAnimationFormat(cleanVideo, rawSvga || undefined, previewGift.animationFormat),
      thumbnailUrl: previewGift.thumbnailUrl || undefined,
      videoUrl: cleanVideo,
      svgaUrl: rawSvga || undefined,
      isFullScreenVideo: Boolean(cleanVideo || rawSvga),
      opacity: previewGift.opacity,
      blendMode: previewGift.blendMode,
      featherEdges: previewGift.featherEdges,
      soundEnabled: previewGift.soundEnabled,
      volume: previewGift.volume,
      hasNativeAlpha: previewGift.hasNativeAlpha,
      hasNativeAudio: previewGift.hasNativeAudio,
    };
    return {
      id: `admin_preview_${previewGift.id}`,
      gift: giftObj,
      sender: 'Super Admin',
      recipient: 'Room Host',
      quantity: 1,
    };
  }, [previewGift]);

  const activeAnimUrl = editingGift
    ? editingGift.svgaUrl || editingGift.videoUrl
    : '';
  const activeAnimFormat = editingGift
    ? detectGiftAnimationFormat(editingGift.videoUrl, editingGift.svgaUrl, editingGift.animationFormat)
    : 'webm';

  return (
    <div className="space-y-5">
      {/* Create / Edit Gift Category Modal */}
      {editingCategory && (
        <div
          onClick={() => setEditingCategory(null)}
          className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveCategory}
            className="w-full max-w-md rounded-2xl bg-[#16102A] border border-[#FFC84A]/40 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#271F42]">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <FolderPlus className="w-4 h-4 text-[#FFC84A]" />
                <span>{editingCategory.id ? 'Edit Gift Category' : 'Create Gift Category'}</span>
              </h4>
              <button
                type="button"
                onClick={() => setEditingCategory(null)}
                className="p-1.5 rounded-lg text-[#988DB9] hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#A59BC4] mb-1">
                  Category Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={editingCategory.name}
                  onChange={(e) =>
                    setEditingCategory({ ...editingCategory, name: e.target.value })
                  }
                  placeholder="e.g. Royal VIP, Luxury Cars, Event"
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white focus:outline-none focus:border-[#FFC84A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#A59BC4] mb-1">
                    Tab Icon (Emoji)
                  </label>
                  <input
                    type="text"
                    maxLength={8}
                    value={editingCategory.icon}
                    onChange={(e) =>
                      setEditingCategory({ ...editingCategory, icon: e.target.value })
                    }
                    placeholder="👑"
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-sm text-white focus:outline-none focus:border-[#FFC84A]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#A59BC4] mb-1">
                    Sort Order
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    value={editingCategory.sortOrder}
                    onChange={(e) =>
                      setEditingCategory({ ...editingCategory, sortOrder: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs font-mono text-white focus:outline-none focus:border-[#FFC84A]"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-white pt-1">
                <input
                  type="checkbox"
                  checked={editingCategory.enabled}
                  onChange={(e) =>
                    setEditingCategory({ ...editingCategory, enabled: e.target.checked })
                  }
                  className="rounded border-white/20 bg-[#0B0716]"
                />
                <span>Show this category tab in the Gift Drawer</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#271F42]">
              <button
                type="button"
                onClick={() => setEditingCategory(null)}
                className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCategory}
                className="px-4 py-2 rounded-lg bg-[#FFC84A] hover:bg-[#f5bc38] text-[#0B0716] text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingCategory ? 'Saving...' : 'Save Category'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Live Interactive Full-Screen Gift Preview & Tuning Modal (Supports WebM & SVGA) */}
      {previewGift && previewOverlayEvent && (
        <div
          onClick={() => setPreviewGift(null)}
          className="fixed inset-0 z-[90] bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl bg-[#140E26] border border-[#322656] rounded-2xl overflow-hidden shadow-2xl grid grid-cols-1 md:grid-cols-[320px_1fr]"
          >
            {/* Left: Simulated Mobile Party Room Stage with Live FullScreenGiftOverlay */}
            <div className="relative h-[540px] sm:h-[580px] bg-gradient-to-b from-[#1A0836] via-[#0E0521] to-[#060212] overflow-hidden border-b md:border-b-0 md:border-r border-[#2A2049]">
              <div className="relative z-10 p-3 flex items-center justify-between border-b border-white/10 bg-black/25">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#8B20FF] to-[#F328D5]" />
                  <div>
                    <div className="text-[11px] font-bold text-white">VIP Party Room Stage</div>
                    <div className="text-[9px] text-[#B9AECF]">24 online · Live Audio</div>
                  </div>
                </div>
                <span className="text-[9px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  {previewOverlayEvent.gift.animationFormat?.toUpperCase() || 'PREVIEW'}
                </span>
              </div>

              <div className="relative z-10 grid grid-cols-4 gap-3 px-4 pt-28">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="flex flex-col items-center gap-1">
                    <div className="w-12 h-12 rounded-full bg-[#241242]/90 border border-white/20 flex items-center justify-center text-xs font-bold text-white/80">
                      {i === 0 ? '👑' : `S${i + 1}`}
                    </div>
                    <span className="text-[9px] text-white/70">Seat {i + 1}</span>
                  </div>
                ))}
              </div>

              <div className="absolute bottom-3 inset-x-3 z-10 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-black/50 border border-white/10">
                <span className="text-[10px] text-white/70">Say something...</span>
                <div className="flex items-center gap-1.5 text-xs">
                  <span>🎙️</span>
                  <span>🎁</span>
                  <span>💖</span>
                </div>
              </div>

              <FullScreenGiftOverlay
                previewEvent={previewOverlayEvent}
                loopPreview
                positionMode="absolute"
              />
            </div>

            {/* Right: Live Controls for Opacity, Blend Mode, Feathering, Price & Audio */}
            <div className="p-5 flex flex-col justify-between gap-4">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#271F42]">
                  <div>
                    <h4 className="text-base font-bold text-white flex items-center gap-2">
                      <Film className="w-4 h-4 text-[#FFC84A]" />
                      <span>{previewGift.name}</span>
                    </h4>
                    <p className="text-[11px] text-[#988DB9] mt-0.5">
                      Live Party Room overlay preview — adjust transparency, edge blending, and price.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewGift(null)}
                    className="p-1.5 rounded-lg text-[#988DB9] hover:text-white hover:bg-white/10"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#A59BC4] mb-1">
                      Coin Price
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100000000}
                      value={previewGift.coins}
                      onChange={(e) => setPreviewGift({ ...previewGift, coins: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs font-mono text-[#FFC84A] focus:outline-none focus:border-[#FFC84A]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#A59BC4] mb-1">
                      Blend Mode
                    </label>
                    <select
                      value={previewGift.blendMode}
                      onChange={(e) =>
                        setPreviewGift({ ...previewGift, blendMode: e.target.value as GiftBlendMode })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white focus:outline-none focus:border-[#FFC84A]"
                    >
                      {BLEND_MODE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="font-semibold text-[#A59BC4]">Semi-Transparent Opacity</span>
                    <span className="font-mono font-bold text-[#FFC84A]">
                      {Math.round(previewGift.opacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.35}
                    max={1}
                    step={0.02}
                    value={previewGift.opacity}
                    onChange={(e) => setPreviewGift({ ...previewGift, opacity: Number(e.target.value) })}
                    className="w-full accent-[#FFC84A]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="font-semibold text-[#A59BC4] flex items-center gap-1.5">
                      {previewGift.soundEnabled ? (
                        <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                      )}
                      <span>Gift Audio Volume</span>
                    </span>
                    <span className="font-mono font-bold text-white">
                      {Math.round(previewGift.volume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={previewGift.volume}
                    onChange={(e) => setPreviewGift({ ...previewGift, volume: Number(e.target.value) })}
                    className="w-full accent-[#F328D5]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-white">
                    <input
                      type="checkbox"
                      checked={previewGift.featherEdges}
                      onChange={(e) => setPreviewGift({ ...previewGift, featherEdges: e.target.checked })}
                      className="rounded border-white/20 bg-[#0B0716]"
                    />
                    <span>Soft Feathered Edges</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-white">
                    <input
                      type="checkbox"
                      checked={previewGift.soundEnabled}
                      onChange={(e) => setPreviewGift({ ...previewGift, soundEnabled: e.target.checked })}
                      className="rounded border-white/20 bg-[#0B0716]"
                    />
                    <span>Audio Enabled</span>
                  </label>
                  {previewGift.videoUrl && !previewGift.svgaUrl && (
                    <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-white">
                      <input
                        type="checkbox"
                        checked={previewGift.hasNativeAudio}
                        onChange={(e) => setPreviewGift({ ...previewGift, hasNativeAudio: e.target.checked })}
                        className="rounded border-white/20 bg-[#0B0716]"
                      />
                      <span>Video Native Sound</span>
                    </label>
                  )}
                  <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-white">
                    <input
                      type="checkbox"
                      checked={previewGift.enabled}
                      onChange={(e) => setPreviewGift({ ...previewGift, enabled: e.target.checked })}
                      className="rounded border-white/20 bg-[#0B0716]"
                    />
                    <span>Active in Gift Drawer</span>
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#271F42]">
                <button
                  type="button"
                  onClick={() => setPreviewGift(null)}
                  className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white"
                >
                  Close Preview
                </button>
                <button
                  type="button"
                  disabled={savingPreview}
                  onClick={handleSaveFromPreview}
                  className="px-4 py-2 rounded-lg bg-[#FFC84A] hover:bg-[#f5bc38] text-[#0B0716] text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingPreview ? 'Saving...' : 'Save Live Settings'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sub-navigation & Primary Gift Management Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg bg-[#0B0716] border border-[#261E40] p-0.5 overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setSubTab('catalog')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              subTab === 'catalog' ? 'bg-[#FFC84A] text-[#0B0716]' : 'text-[#A59BC4] hover:text-white'
            }`}
          >
            <Gift className="w-3.5 h-3.5" />
            <span>Gift Management ({combinedCatalog.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('categories')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              subTab === 'categories' ? 'bg-[#FFC84A] text-[#0B0716]' : 'text-[#A59BC4] hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Categories ({giftCategories.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('gift_history')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              subTab === 'gift_history'
                ? 'bg-[#FFC84A] text-[#0B0716]'
                : 'text-[#A59BC4] hover:text-white'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Gift History ({giftTxs.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('finance_economy')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              subTab === 'finance_economy'
                ? 'bg-[#FFC84A] text-[#0B0716]'
                : 'text-[#A59BC4] hover:text-white'
            }`}
          >
            <Coins className="w-3.5 h-3.5" />
            <span>Coins &amp; Economy</span>
          </button>
        </div>

        {(subTab === 'catalog' || subTab === 'categories') && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openNewCategoryModal}
              className="px-3 py-2 rounded-lg bg-[#1B1333] hover:bg-[#271B4A] border border-[#3B2C66] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <FolderPlus className="w-3.5 h-3.5 text-[#FFC84A]" />
              <span>Create Gift Category</span>
            </button>
            <button
              type="button"
              onClick={openNewGiftModal}
              className="px-3.5 py-2 rounded-lg bg-[#FFC84A] hover:bg-[#f5bc38] text-[#0B0716] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create New Gift</span>
            </button>
          </div>
        )}
      </div>

      {/* SUB-TAB 1: GIFT MANAGEMENT (7 DEFAULT + CUSTOM GIFTS) */}
      {subTab === 'catalog' && (
        <div className="space-y-4">
          {/* Create / Edit Gift Form */}
          {editingGift && (
            <form
              onSubmit={handleSaveGift}
              className="p-4 sm:p-5 rounded-xl bg-[#16102A] border border-[#FFC84A]/45 space-y-4 shadow-xl"
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#271F42]">
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#FFC84A]" />
                  <span>
                    {editingGift.isCustom
                      ? 'Create / Edit Custom Gift'
                      : `Edit Gift — ${editingGift.name || editingGift.id}`}
                  </span>
                </h4>
                <button
                  type="button"
                  onClick={() => setEditingGift(null)}
                  className="p-1.5 rounded-lg text-[#988DB9] hover:text-white hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Hidden file inputs for Thumbnail (WebP/PNG/JPG) & Animation (WebM/SVGA/MP4) */}
              <input
                ref={thumbFileInputRef}
                type="file"
                accept="image/webp,image/png,image/jpeg,.webp,.png,.jpg,.jpeg"
                className="hidden"
                onChange={handleUploadThumbnailFile}
              />
              <input
                ref={animFileInputRef}
                type="file"
                accept=".webm,.svga,.mp4,.webp,.gif,video/webm,video/mp4,image/webp,image/gif,application/octet-stream"
                className="hidden"
                onChange={handleUploadAnimationFile}
              />

              {/* Core Gift Fields: Name, Coins Price, Level Value, Category */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#A59BC4] mb-1">
                    Gift Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={editingGift.name}
                    onChange={(e) => setEditingGift({ ...editingGift, name: e.target.value })}
                    placeholder="e.g. Golden Dragon"
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white focus:outline-none focus:border-[#FFC84A]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#A59BC4] mb-1">
                    Price (Coins) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100000000}
                    required
                    value={editingGift.coins}
                    onChange={(e) => {
                      const nextCoins = e.target.value;
                      setEditingGift((prev) =>
                        prev
                          ? {
                              ...prev,
                              coins: nextCoins,
                              levelValue: prev.levelValueTouched ? prev.levelValue : nextCoins,
                            }
                          : prev
                      );
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs font-mono tabular-nums text-[#FFC84A] focus:outline-none focus:border-[#FFC84A]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#A59BC4] mb-1">
                    Gift Level Value (EXP) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100000000}
                    required
                    value={editingGift.levelValue}
                    onChange={(e) =>
                      setEditingGift({
                        ...editingGift,
                        levelValue: e.target.value,
                        levelValueTouched: true,
                      })
                    }
                    placeholder="EXP value for Level/VIP"
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs font-mono tabular-nums text-emerald-300 focus:outline-none focus:border-[#FFC84A]"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-semibold text-[#A59BC4]">Category</label>
                    <button
                      type="button"
                      onClick={openNewCategoryModal}
                      className="text-[10px] font-semibold text-[#FFC84A] hover:underline"
                    >
                      + New Category
                    </button>
                  </div>
                  <select
                    value={editingGift.category}
                    onChange={(e) => setEditingGift({ ...editingGift, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white focus:outline-none focus:border-[#FFC84A]"
                  >
                    {categorySelectOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Media Uploads Section: Thumbnail (WebP / PNG) + Animation (WebM / SVGA) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                {/* Thumbnail Uploader */}
                <div className="p-3.5 rounded-xl bg-[#0D081B] border border-[#281F45] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-[#FFC84A]" />
                      <span>Gift Thumbnail (WebP / PNG)</span>
                    </span>
                    <button
                      type="button"
                      disabled={uploadingThumb}
                      onClick={() => thumbFileInputRef.current?.click()}
                      className="px-2.5 py-1.5 rounded-lg bg-[#8B20FF]/25 hover:bg-[#8B20FF]/40 border border-[#8B20FF]/50 text-[11px] font-semibold text-white flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {uploadingThumb ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>{uploadingThumb ? `Optimizing ${thumbUploadPct}%` : 'Upload WebP / PNG'}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-3">
                    <div
                      className={`w-16 h-16 rounded-xl bg-gradient-to-br ${editingGift.imageColor} border border-white/15 flex items-center justify-center overflow-hidden shrink-0`}
                    >
                      {editingGift.thumbnailUrl ? (
                        <img
                          src={editingGift.thumbnailUrl}
                          alt={editingGift.name || 'Gift thumbnail'}
                          className="w-full h-full object-cover object-top"
                        />
                      ) : (
                        <span className="text-2xl">{editingGift.icon || '🎁'}</span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <input
                        type="text"
                        value={
                          editingGift.thumbnailUrl.startsWith('data:image/')
                            ? '[Uploaded WebP/PNG saved inside Firestore]'
                            : editingGift.thumbnailUrl
                        }
                        readOnly={editingGift.thumbnailUrl.startsWith('data:image/')}
                        onChange={(e) =>
                          setEditingGift({ ...editingGift, thumbnailUrl: e.target.value })
                        }
                        placeholder="Upload WebP/PNG or paste image URL..."
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[#150E2A] border border-[#2B2248] text-[11px] text-white focus:outline-none focus:border-[#FFC84A]"
                      />
                      {editingGift.thumbnailUrl && (
                        <button
                          type="button"
                          onClick={() => setEditingGift({ ...editingGift, thumbnailUrl: '' })}
                          className="text-[10px] text-rose-300 hover:underline"
                        >
                          Remove thumbnail
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Animation Uploader (WebM / SVGA / MP4) */}
                <div className="p-3.5 rounded-xl bg-[#0D081B] border border-[#281F45] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Film className="w-3.5 h-3.5 text-[#F328D5]" />
                      <span>Gift Animation (WebM / SVGA)</span>
                    </span>
                    <button
                      type="button"
                      disabled={uploadingAnim}
                      onClick={() => animFileInputRef.current?.click()}
                      className="px-2.5 py-1.5 rounded-lg bg-[#F328D5]/25 hover:bg-[#F328D5]/40 border border-[#F328D5]/50 text-[11px] font-semibold text-white flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {uploadingAnim ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {uploadingAnim ? `Uploading ${animUploadPct}%` : 'Upload WebM / SVGA'}
                      </span>
                    </button>
                  </div>

                  {uploadingAnim && (
                    <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#8B20FF] to-[#F328D5] transition-all duration-150"
                        style={{ width: `${animUploadPct}%` }}
                      />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-1 rounded bg-white/10 text-[10px] font-mono font-bold text-[#FFC84A] uppercase shrink-0">
                        {activeAnimUrl ? activeAnimFormat : 'NONE'}
                      </span>
                      <input
                        type="text"
                        value={
                          activeAnimUrl.startsWith('firestore_gift_media://')
                            ? `[Uploaded ${activeAnimFormat.toUpperCase()} saved permanently in Cloud]`
                            : activeAnimUrl
                        }
                        readOnly={activeAnimUrl.startsWith('firestore_gift_media://')}
                        onChange={(e) => {
                          const val = e.target.value;
                          const isSvga = isSvgaAssetUrl(val);
                          const nextFmt = detectGiftAnimationFormat(
                            isSvga ? '' : val,
                            isSvga ? val : ''
                          );
                          setEditingGift({
                            ...editingGift,
                            videoUrl: isSvga ? '' : val,
                            svgaUrl: isSvga ? val : '',
                            animationFormat: nextFmt,
                            isFullScreenVideo: Boolean(val.trim()),
                          });
                        }}
                        placeholder="Upload .webm or .svga file (or paste URL)"
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[#150E2A] border border-[#2B2248] text-[11px] text-white focus:outline-none focus:border-[#FFC84A]"
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-[#8E83B0]">
                      <span>Supports .webm, .svga, and .mp4 up to 35MB</span>
                      {activeAnimUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setEditingGift({
                              ...editingGift,
                              videoUrl: '',
                              svgaUrl: '',
                              animationFormat: 'emoji',
                              isFullScreenVideo: false,
                            })
                          }
                          className="text-rose-300 hover:underline"
                        >
                          Clear animation
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Secondary Presentation & Audio Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#A59BC4] mb-1">
                    Fallback Icon (Emoji)
                  </label>
                  <input
                    type="text"
                    required
                    value={editingGift.icon}
                    onChange={(e) => setEditingGift({ ...editingGift, icon: e.target.value })}
                    placeholder="👑"
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-sm text-white focus:outline-none focus:border-[#FFC84A]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#A59BC4] mb-1">
                    Blend Mode
                  </label>
                  <select
                    value={editingGift.blendMode}
                    onChange={(e) =>
                      setEditingGift({ ...editingGift, blendMode: e.target.value as GiftBlendMode })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white focus:outline-none focus:border-[#FFC84A]"
                  >
                    {BLEND_MODE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#A59BC4] mb-1">
                    Opacity ({Math.round(editingGift.opacity * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={0.35}
                    max={1}
                    step={0.02}
                    value={editingGift.opacity}
                    onChange={(e) =>
                      setEditingGift({ ...editingGift, opacity: Number(e.target.value) })
                    }
                    className="w-full accent-[#FFC84A] mt-2"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#A59BC4] mb-1">
                    Audio Volume ({Math.round(editingGift.volume * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={editingGift.volume}
                    onChange={(e) =>
                      setEditingGift({ ...editingGift, volume: Number(e.target.value) })
                    }
                    className="w-full accent-[#F328D5] mt-2"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#A59BC4] mb-1">
                    Animation Effect
                  </label>
                  <select
                    value={editingGift.animationType}
                    onChange={(e) =>
                      setEditingGift({
                        ...editingGift,
                        animationType: e.target.value as 'pop' | 'glow' | 'float' | 'blast',
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white focus:outline-none focus:border-[#FFC84A]"
                  >
                    {ANIMATION_OPTIONS.map((a) => (
                      <option key={a} value={a}>
                        {a.toUpperCase()}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#A59BC4] mb-1">
                    Accent Color
                  </label>
                  <select
                    value={editingGift.imageColor}
                    onChange={(e) => setEditingGift({ ...editingGift, imageColor: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white focus:outline-none focus:border-[#FFC84A]"
                  >
                    {GRADIENT_PRESETS.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#A59BC4] mb-1">
                    Sort Order
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    value={editingGift.sortOrder}
                    onChange={(e) => setEditingGift({ ...editingGift, sortOrder: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs font-mono text-white focus:outline-none focus:border-[#FFC84A]"
                  />
                </div>
                <div className="flex flex-col justify-end gap-1.5 pb-1">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-white font-medium">
                    <input
                      type="checkbox"
                      checked={editingGift.featherEdges}
                      onChange={(e) =>
                        setEditingGift({ ...editingGift, featherEdges: e.target.checked })
                      }
                      className="rounded border-white/20 bg-[#0B0716]"
                    />
                    <span>Soft Feathered Edges</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-white font-medium">
                    <input
                      type="checkbox"
                      checked={editingGift.enabled}
                      onChange={(e) => setEditingGift({ ...editingGift, enabled: e.target.checked })}
                      className="rounded border-white/20 bg-[#0B0716]"
                    />
                    <span>Show in Gift Drawer</span>
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#271F42]">
                {activeAnimUrl && (
                  <button
                    type="button"
                    onClick={() => setPreviewGift(editingGift)}
                    className="px-3.5 py-2 rounded-lg bg-[#8B20FF]/25 hover:bg-[#8B20FF]/40 border border-[#8B20FF]/50 text-xs font-semibold text-white flex items-center gap-1.5"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Preview Full-Screen</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEditingGift(null)}
                  className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingGift || uploadingThumb || uploadingAnim}
                  className="px-4 py-2 rounded-lg bg-[#FFC84A] hover:bg-[#f5bc38] text-[#0B0716] text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingGift ? 'Saving...' : 'Save Gift'}</span>
                </button>
              </div>
            </form>
          )}

          {/* Filter & Search Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#8E83B0] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="Search gift by name, category, format (WebM/SVGA), or price..."
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#130E24] border border-[#261E40] text-xs text-white placeholder-[#7C719D] focus:outline-none focus:border-[#FFC84A]"
              />
            </div>

            <div className="inline-flex rounded-lg bg-[#0B0716] border border-[#261E40] p-0.5 self-start sm:self-auto overflow-x-auto max-w-full">
              {(
                [
                  { id: 'all', label: `All Gifts (${combinedCatalog.length})` },
                  { id: 'animated', label: `WebM / SVGA (${totalAnimatedCount})` },
                  { id: 'custom_or_edited', label: `Edited / Custom (${giftOverrides.length})` },
                  { id: 'disabled', label: 'Disabled' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setCatalogFilter(f.id)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap ${
                    catalogFilter === f.id
                      ? 'bg-[#FFC84A] text-[#0B0716]'
                      : 'text-[#A59BC4] hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Gift Catalog Table */}
          <div className="rounded-xl bg-[#130E24] border border-[#261E40] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#241C3C] text-[11px] text-[#8E83B0] uppercase">
                    <th className="py-2.5 px-4 font-semibold">Gift</th>
                    <th className="py-2.5 px-4 font-semibold">Category</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Price (Coins)</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Level Value</th>
                    <th className="py-2.5 px-4 font-semibold">Animation</th>
                    <th className="py-2.5 px-4 font-semibold">Status</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#211A36] text-xs">
                  {combinedCatalog.map((item) => {
                    const hasFullAnim = Boolean(item.videoUrl || item.svgaUrl);
                    return (
                      <tr key={item.id} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <div
                              className={`w-10 h-10 rounded-lg bg-gradient-to-br ${item.imageColor} flex items-center justify-center text-base shrink-0 overflow-hidden border border-white/10`}
                            >
                              {item.thumbnailUrl ? (
                                <img
                                  src={item.thumbnailUrl}
                                  alt={item.name}
                                  className="w-full h-[115%] object-cover object-top"
                                />
                              ) : (
                                item.icon
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-white truncate flex items-center gap-1.5">
                                <span>{item.name}</span>
                                {hasFullAnim && (
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[9px] font-mono uppercase ${
                                      item.animationFormat === 'svga'
                                        ? 'bg-cyan-500/20 border border-cyan-400/40 text-cyan-200'
                                        : 'bg-[#8B20FF]/25 border border-[#8B20FF]/40 text-[#E2C2FF]'
                                    }`}
                                  >
                                    {item.animationFormat}
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] font-mono text-[#8E83B0]">
                                {item.id} {item.isCustom ? '· Custom' : item.isOverridden ? '· Edited' : '· Default'}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-[#C5B9DE]">{item.category}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#FFC84A]">
                          {item.coins.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-300">
                          +{item.levelValue.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 text-[11px] font-mono text-[#A59BC4]">
                          {hasFullAnim ? (
                            <span>
                              {Math.round(item.opacity * 100)}% · {item.blendMode}
                            </span>
                          ) : (
                            <span className="uppercase">{item.animationType}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4">
                          <button
                            type="button"
                            onClick={() => handleToggleAvailability(item)}
                            className={`text-xs font-semibold ${
                              item.enabled ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {item.enabled ? 'Active' : 'Disabled'}
                          </button>
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {hasFullAnim && (
                              <button
                                type="button"
                                onClick={() => setPreviewGift(toEditableState(item))}
                                className="px-2 py-1.5 rounded-md bg-[#8B20FF]/20 hover:bg-[#8B20FF]/35 border border-[#8B20FF]/40 text-[#E2C2FF] text-[11px] font-semibold inline-flex items-center gap-1"
                                title="Preview & Tune Full-Screen Animation"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Preview</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setEditingGift(toEditableState(item))}
                              className="px-2 py-1.5 rounded-md bg-white/5 hover:bg-white/15 text-[#D6CFE9] text-[11px] font-semibold inline-flex items-center gap-1"
                              title="Edit Name, Price, Thumbnail & Animation"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            {item.isOverridden && (
                              <button
                                type="button"
                                onClick={() => handleRemoveOverride(item.id, item.name, item.isCustom)}
                                className="p-1.5 rounded-md bg-rose-500/15 hover:bg-rose-500/30 text-rose-300"
                                title={item.isCustom ? 'Delete Custom Gift' : 'Reset to Default'}
                              >
                                {item.isCustom ? (
                                  <Trash2 className="w-3.5 h-3.5" />
                                ) : (
                                  <RotateCcw className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: GIFT CATEGORIES MANAGER */}
      {subTab === 'categories' && (
        <div className="space-y-4">
          <div className="rounded-xl bg-[#130E24] border border-[#261E40] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#241C3C] flex items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-[#FFC84A]" />
                  <span>Gift Drawer Categories</span>
                </h4>
                <p className="text-[11px] text-[#8E83B0] mt-0.5">
                  &ldquo;All&rdquo; is always displayed first. Every enabled category below appears live as a filter tab in the Gift Drawer.
                </p>
              </div>
              <button
                type="button"
                onClick={openNewCategoryModal}
                className="px-3 py-1.5 rounded-lg bg-[#FFC84A] hover:bg-[#f5bc38] text-[#0B0716] text-xs font-bold flex items-center gap-1.5 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Category</span>
              </button>
            </div>

            {giftCategories.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <p className="text-xs text-[#C5B9DE]">
                  No custom categories created yet — Gift Drawer currently shows only the &ldquo;All&rdquo; tab.
                </p>
                <button
                  type="button"
                  onClick={openNewCategoryModal}
                  className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                >
                  <FolderPlus className="w-3.5 h-3.5 text-[#FFC84A]" />
                  <span>Create Your First Gift Category</span>
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#241C3C] text-[11px] text-[#8E83B0] uppercase">
                      <th className="py-2.5 px-4 font-semibold">Category</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Order</th>
                      <th className="py-2.5 px-4 font-semibold">Status</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#211A36] text-xs">
                    {giftCategories.map((cat) => (
                      <tr key={cat.id} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2">
                            <span className="text-base">{cat.icon || '✨'}</span>
                            <div>
                              <div className="font-semibold text-white">{cat.name}</div>
                              <div className="text-[10px] font-mono text-[#8E83B0]">{cat.id}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#C5B9DE]">
                          {cat.sortOrder}
                        </td>
                        <td className="py-2.5 px-4">
                          <button
                            type="button"
                            onClick={() => handleToggleCategory(cat)}
                            className={`text-xs font-semibold ${
                              cat.enabled ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {cat.enabled ? 'Visible' : 'Hidden'}
                          </button>
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setEditingCategory({
                                  id: cat.id,
                                  name: cat.name,
                                  icon: cat.icon || '✨',
                                  sortOrder: String(cat.sortOrder),
                                  enabled: cat.enabled,
                                })
                              }
                              className="p-1.5 rounded-md bg-white/5 hover:bg-white/15 text-[#D6CFE9]"
                              title="Edit Category"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCategory(cat)}
                              className="p-1.5 rounded-md bg-rose-500/15 hover:bg-rose-500/30 text-rose-300"
                              title="Delete Category"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: GIFT HISTORY LEDGER */}
      {subTab === 'gift_history' && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-[#8E83B0] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Search gift history by gift name, sender UID, receiver UID, or TX ID..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#130E24] border border-[#261E40] text-xs text-white placeholder-[#7C719D] focus:outline-none focus:border-[#FFC84A]"
            />
          </div>

          <div className="rounded-xl bg-[#130E24] border border-[#261E40] overflow-hidden">
            {filteredGiftHistory.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#8E83B0]">
                No gift transactions found matching your query.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#241C3C] text-[11px] text-[#8E83B0] uppercase">
                      <th className="py-2.5 px-4 font-semibold">Gift</th>
                      <th className="py-2.5 px-4 font-semibold">Sender UID</th>
                      <th className="py-2.5 px-4 font-semibold">Receiver UID</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Coins</th>
                      <th className="py-2.5 px-4 font-semibold text-right">App Beans</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Host Diamonds</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#211A36] text-xs">
                    {filteredGiftHistory.map((tx) => (
                      <tr key={tx.id} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 px-4">
                          <div className="font-semibold text-white">{tx.giftName || tx.giftId}</div>
                          <div className="text-[10px] font-mono text-[#8E83B0] truncate max-w-[140px]">
                            {tx.id}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-[#C5B9DE] truncate max-w-[130px]">
                          {tx.senderId}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-[#C5B9DE] truncate max-w-[130px]">
                          {tx.receiverId}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#FFC84A]">
                          {Number(tx.coinAmount || 0).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-400">
                          {Number(tx.appBeansAmount || 0).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-sky-400">
                          {Number(tx.hostDiamondsAmount || 0).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[11px] text-[#8E83B0] whitespace-nowrap">
                          {tx.createdAt
                            ? new Date(tx.createdAt).toLocaleString([], {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 4: FULL FINANCIAL & ECONOMY SUITE */}
      {subTab === 'finance_economy' && (
        <AdminFinanceTab onNotify={onNotify} onError={onError} />
      )}
    </div>
  );
};
