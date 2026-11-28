import React, { useMemo, useState } from 'react';
import {
  Coins,
  Edit3,
  Eye,
  Film,
  Gift,
  History,
  Plus,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ALL_500_GIFTS, PREMIUM_ANIMATED_GIFTS } from '../../data/giftCatalog';
import {
  AdminGiftCatalogRecord,
  adminDeleteGiftCatalogItem,
  adminSaveGiftCatalogItem,
} from '../../services/superAdminService';
import { GiftBlendMode, GiftCelebrationEvent, GiftItem, GiftTransactionRecord } from '../../types';
import { AdminFinanceTab } from '../screens/AdminFinanceTab';
import { FullScreenGiftOverlay } from '../common/FullScreenGiftOverlay';

interface AdminGiftsAndCoinsSectionProps {
  giftOverrides: AdminGiftCatalogRecord[];
  giftTxs: GiftTransactionRecord[];
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

type CoinsGiftsSubTab = 'catalog' | 'gift_history' | 'finance_economy';

const GIFT_CATEGORY_OPTIONS = ['Animated', 'Popular', 'Love', 'Luxury', 'Special', 'Exclusive'];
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
  icon: string;
  thumbnailUrl: string;
  imageColor: string;
  animationType: 'pop' | 'glow' | 'float' | 'blast';
  videoUrl: string;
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

export const AdminGiftsAndCoinsSection: React.FC<AdminGiftsAndCoinsSectionProps> = ({
  giftOverrides,
  giftTxs,
  onNotify,
  onError,
}) => {
  const [subTab, setSubTab] = useState<CoinsGiftsSubTab>('catalog');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogFilter, setCatalogFilter] = useState<'premium_video' | 'all' | 'custom_or_edited' | 'disabled'>(
    'premium_video'
  );
  const [historySearch, setHistorySearch] = useState('');

  // Editor state
  const [editingGift, setEditingGift] = useState<EditableGiftState | null>(null);
  const [savingGift, setSavingGift] = useState(false);

  // Live Full-Screen Preview Modal state
  const [previewGift, setPreviewGift] = useState<EditableGiftState | null>(null);
  const [savingPreview, setSavingPreview] = useState(false);

  const overrideMap = useMemo(() => {
    const map = new Map<string, AdminGiftCatalogRecord>();
    giftOverrides.forEach((g) => map.set(g.id, g));
    return map;
  }, [giftOverrides]);

  const combinedCatalog = useMemo(() => {
    const baseIds = new Set(ALL_500_GIFTS.map((g) => g.id));
    const list: Array<{
      id: string;
      name: string;
      category: string;
      coins: number;
      icon: string;
      thumbnailUrl: string;
      imageColor: string;
      animationType: 'pop' | 'glow' | 'float' | 'blast';
      videoUrl: string;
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
        const videoUrl = ov.videoUrl || ov.animationUrl || '';
        list.push({
          id: ov.id,
          name: ov.name,
          category: ov.category,
          coins: ov.coins,
          icon: ov.icon,
          thumbnailUrl: ov.thumbnailUrl || ov.iconUrl || '',
          imageColor: ov.imageColor,
          animationType: ov.animationType,
          videoUrl,
          isFullScreenVideo: Boolean(ov.isFullScreenVideo || videoUrl),
          opacity: ov.opacity ?? 0.84,
          blendMode: ov.blendMode ?? 'normal',
          featherEdges: ov.featherEdges ?? true,
          soundEnabled: ov.soundEnabled ?? true,
          volume: ov.volume ?? 0.85,
          hasNativeAlpha: ov.hasNativeAlpha ?? false,
          hasNativeAudio: ov.hasNativeAudio ?? false,
          enabled: ov.enabled,
          sortOrder: ov.sortOrder,
          isCustom: true,
          isOverridden: true,
        });
      });

    // Base catalog items (starting with the 7 Premium Animated Gifts) merged with Firestore overrides
    ALL_500_GIFTS.forEach((base, idx) => {
      const ov = overrideMap.get(base.id);
      const videoUrl = ov?.videoUrl || ov?.animationUrl || base.videoUrl || '';
      const thumbnailUrl = ov?.thumbnailUrl || ov?.iconUrl || base.thumbnailUrl || '';
      list.push({
        id: base.id,
        name: ov?.name ?? base.name,
        category: ov?.category ?? base.category,
        coins: ov?.coins ?? base.coins,
        icon: ov?.icon ?? base.icon,
        thumbnailUrl,
        imageColor: ov?.imageColor ?? base.imageColor,
        animationType: ov?.animationType ?? base.animationType,
        videoUrl,
        isFullScreenVideo: Boolean(ov?.isFullScreenVideo ?? base.isFullScreenVideo ?? videoUrl),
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
      if (catalogFilter === 'premium_video' && !item.videoUrl) return false;
      if (catalogFilter === 'custom_or_edited' && !item.isOverridden) return false;
      if (catalogFilter === 'disabled' && item.enabled) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        String(item.coins).includes(q)
      );
    });
  }, [giftOverrides, overrideMap, catalogSearch, catalogFilter]);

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
    icon: item.icon,
    thumbnailUrl: item.thumbnailUrl,
    imageColor: item.imageColor,
    animationType: item.animationType,
    videoUrl: item.videoUrl,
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
    setEditingGift({
      id: `custom_${Date.now().toString(36)}`,
      name: '',
      category: 'Animated',
      coins: '500',
      icon: '👑',
      thumbnailUrl: '',
      imageColor: GRADIENT_PRESETS[1].value,
      animationType: 'blast',
      videoUrl: '',
      isFullScreenVideo: false,
      opacity: 0.84,
      blendMode: 'normal',
      featherEdges: true,
      soundEnabled: true,
      volume: 0.85,
      hasNativeAlpha: false,
      hasNativeAudio: false,
      enabled: true,
      sortOrder: '1',
      isCustom: true,
    });
  };

  const persistGiftState = async (state: EditableGiftState) => {
    const cleanVideo = state.videoUrl.trim();
    const cleanThumb = state.thumbnailUrl.trim();
    return adminSaveGiftCatalogItem({
      id: state.id,
      name: state.name,
      category: state.category,
      coins: Math.max(1, Math.floor(Number(state.coins || 1))),
      icon: state.icon || '🎁',
      iconUrl: cleanThumb || undefined,
      thumbnailUrl: cleanThumb || undefined,
      imageColor: state.imageColor,
      animationType: state.animationType,
      animationUrl: cleanVideo || undefined,
      videoUrl: cleanVideo || undefined,
      isFullScreenVideo: Boolean(cleanVideo || state.isFullScreenVideo),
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
    setSavingGift(true);
    const res = await persistGiftState(editingGift);
    setSavingGift(false);
    if (res.success) {
      onNotify(`Gift "${editingGift.name}" saved and synced live to all rooms & streams.`);
      setEditingGift(null);
    } else {
      onError(res.error || 'Failed to save gift.');
    }
  };

  const handleSaveFromPreview = async () => {
    if (!previewGift) return;
    setSavingPreview(true);
    const res = await persistGiftState(previewGift);
    setSavingPreview(false);
    if (res.success) {
      onNotify(`Updated "${previewGift.name}" (${Number(previewGift.coins).toLocaleString()} coins, ${Math.round(previewGift.opacity * 100)}% opacity, ${previewGift.blendMode}).`);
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
      onNotify(`Gift "${item.name}" is now ${!item.enabled ? 'available' : 'disabled'}.`);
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
    const giftObj: GiftItem = {
      id: previewGift.id,
      name: previewGift.name || 'Preview Gift',
      category: previewGift.category as GiftItem['category'],
      coins: Math.max(1, Math.floor(Number(previewGift.coins || 1))),
      icon: previewGift.icon || '🎁',
      imageColor: previewGift.imageColor,
      animationType: previewGift.animationType,
      thumbnailUrl: previewGift.thumbnailUrl || undefined,
      videoUrl: previewGift.videoUrl || undefined,
      isFullScreenVideo: Boolean(previewGift.videoUrl),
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

  return (
    <div className="space-y-5">
      {/* Live Interactive Full-Screen Gift Preview & Tuning Modal */}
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
              {/* Layer 1 & 2: Simulated Party Room Header + Seats so Admin verifies visibility underneath */}
              <div className="relative z-10 p-3 flex items-center justify-between border-b border-white/10 bg-black/25">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#8B20FF] to-[#F328D5]" />
                  <div>
                    <div className="text-[11px] font-bold text-white">VIP Party Room Stage</div>
                    <div className="text-[9px] text-[#B9AECF]">24 online · Live Audio</div>
                  </div>
                </div>
                <span className="text-[9px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  PREVIEW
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

              {/* Layer 4 & 5: Actual Production FullScreenGiftOverlay */}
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

                {/* Price & Availability */}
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

                {/* Opacity Slider */}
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
                  <div className="flex justify-between text-[10px] text-[#7E73A3]">
                    <span>35% (Subtle)</span>
                    <span>80-88% (Recommended)</span>
                    <span>100% (Full)</span>
                  </div>
                </div>

                {/* Volume Slider */}
                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="font-semibold text-[#A59BC4] flex items-center gap-1.5">
                      {previewGift.soundEnabled ? (
                        <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                      )}
                      <span>Original Video Audio Volume</span>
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
                  {!previewGift.hasNativeAudio && (
                    <p className="text-[10px] text-[#988DB9] mt-1">
                      Asset note: this WebM file contains video only (no embedded audio track). Original audio will play automatically if a WebM with an audio track is linked.
                    </p>
                  )}
                </div>

                {/* Toggles */}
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
                    <span>Original Audio Enabled</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-white">
                    <input
                      type="checkbox"
                      checked={previewGift.enabled}
                      onChange={(e) => setPreviewGift({ ...previewGift, enabled: e.target.checked })}
                      className="rounded border-white/20 bg-[#0B0716]"
                    />
                    <span>Active in Store</span>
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

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg bg-[#0B0716] border border-[#261E40] p-0.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => setSubTab('catalog')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              subTab === 'catalog' ? 'bg-[#FFC84A] text-[#0B0716]' : 'text-[#A59BC4] hover:text-white'
            }`}
          >
            <Gift className="w-3.5 h-3.5" />
            <span>Gift Catalog ({combinedCatalog.length})</span>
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
            <span>Coins, Ledger &amp; Economy</span>
          </button>
        </div>

        {subTab === 'catalog' && (
          <button
            type="button"
            onClick={openNewGiftModal}
            className="px-3.5 py-2 rounded-lg bg-[#FFC84A] hover:bg-[#f5bc38] text-[#0B0716] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add New Gift</span>
          </button>
        )}
      </div>

      {/* SUB-TAB 1: GIFT CATALOG MANAGER */}
      {subTab === 'catalog' && (
        <div className="space-y-4">
          {/* Create / Edit Gift Form */}
          {editingGift && (
            <form
              onSubmit={handleSaveGift}
              className="p-4 sm:p-5 rounded-xl bg-[#16102A] border border-[#FFC84A]/40 space-y-4"
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#271F42]">
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#FFC84A]" />
                  <span>{editingGift.isCustom ? 'Create / Edit Custom Gift' : `Edit Gift (${editingGift.id})`}</span>
                </h4>
                <button
                  type="button"
                  onClick={() => setEditingGift(null)}
                  className="p-1.5 rounded-lg text-[#988DB9] hover:text-white hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#A59BC4] mb-1">Gift Name</label>
                  <input
                    type="text"
                    required
                    value={editingGift.name}
                    onChange={(e) => setEditingGift({ ...editingGift, name: e.target.value })}
                    placeholder="e.g. Emerald Cobra"
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white focus:outline-none focus:border-[#FFC84A]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#A59BC4] mb-1">Price (Coins)</label>
                  <input
                    type="number"
                    min={1}
                    max={100000000}
                    required
                    value={editingGift.coins}
                    onChange={(e) => setEditingGift({ ...editingGift, coins: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs font-mono text-white focus:outline-none focus:border-[#FFC84A]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#A59BC4] mb-1">Icon (Emoji)</label>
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
                  <label className="block text-[11px] font-semibold text-[#A59BC4] mb-1">Category</label>
                  <select
                    value={editingGift.category}
                    onChange={(e) => setEditingGift({ ...editingGift, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white focus:outline-none focus:border-[#FFC84A]"
                  >
                    {GIFT_CATEGORY_OPTIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#A59BC4] mb-1">
                    Thumbnail URL (PNG)
                  </label>
                  <input
                    type="text"
                    value={editingGift.thumbnailUrl}
                    onChange={(e) => setEditingGift({ ...editingGift, thumbnailUrl: e.target.value })}
                    placeholder="/assets/aistudio/..._thumb.png"
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white focus:outline-none focus:border-[#FFC84A]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#A59BC4] mb-1">
                    Full-Screen Video URL (WebM)
                  </label>
                  <input
                    type="text"
                    value={editingGift.videoUrl}
                    onChange={(e) =>
                      setEditingGift({
                        ...editingGift,
                        videoUrl: e.target.value,
                        isFullScreenVideo: Boolean(e.target.value.trim()),
                      })
                    }
                    placeholder="/assets/aistudio/....webm"
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white focus:outline-none focus:border-[#FFC84A]"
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
                    onChange={(e) => setEditingGift({ ...editingGift, opacity: Number(e.target.value) })}
                    className="w-full accent-[#FFC84A] mt-2"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#A59BC4] mb-1">Animation Effect</label>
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
                  <label className="block text-[11px] font-semibold text-[#A59BC4] mb-1">Accent Color</label>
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
                    Audio Volume ({Math.round(editingGift.volume * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={editingGift.volume}
                    onChange={(e) => setEditingGift({ ...editingGift, volume: Number(e.target.value) })}
                    className="w-full accent-[#F328D5] mt-2"
                  />
                </div>
                <div className="flex flex-col justify-end gap-1.5 pb-1">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-white font-medium">
                    <input
                      type="checkbox"
                      checked={editingGift.featherEdges}
                      onChange={(e) => setEditingGift({ ...editingGift, featherEdges: e.target.checked })}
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
                    <span>Available in Gift Shop</span>
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                {editingGift.videoUrl && (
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
                  disabled={savingGift}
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
                placeholder="Search gift by name, ID, category, or coin price..."
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#130E24] border border-[#261E40] text-xs text-white placeholder-[#7C719D] focus:outline-none focus:border-[#FFC84A]"
              />
            </div>

            <div className="inline-flex rounded-lg bg-[#0B0716] border border-[#261E40] p-0.5 self-start sm:self-auto overflow-x-auto max-w-full">
              {(
                [
                  { id: 'premium_video', label: `Full-Screen WebM (${PREMIUM_ANIMATED_GIFTS.length})` },
                  { id: 'all', label: 'All Gifts' },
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
                    <th className="py-2.5 px-4 font-semibold">Presentation</th>
                    <th className="py-2.5 px-4 font-semibold">Status</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#211A36] text-xs">
                  {combinedCatalog.slice(0, 80).map((item) => (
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
                              {item.videoUrl && (
                                <span className="px-1.5 py-0.5 rounded bg-[#8B20FF]/25 border border-[#8B20FF]/40 text-[9px] font-mono text-[#E2C2FF]">
                                  WEBM
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] font-mono text-[#8E83B0]">
                              {item.id} {item.isCustom ? '· Custom' : item.isOverridden ? '· Edited' : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-[#C5B9DE]">{item.category}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#FFC84A]">
                        {item.coins.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 text-[11px] font-mono text-[#A59BC4]">
                        {item.videoUrl ? (
                          <span>
                            {Math.round(item.opacity * 100)}% · {item.blendMode}
                            {item.featherEdges ? ' · soft' : ''}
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
                          {item.videoUrl && (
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
                            className="p-1.5 rounded-md bg-white/5 hover:bg-white/15 text-[#D6CFE9]"
                            title="Edit Gift"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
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
                  ))}
                </tbody>
              </table>
            </div>
            {combinedCatalog.length > 80 && (
              <div className="px-4 py-2.5 border-t border-[#241C3C] text-[11px] text-[#8E83B0]">
                Showing first 80 of {combinedCatalog.length} matching gifts. Refine your search to locate any specific item.
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 2: GIFT HISTORY LEDGER */}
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

      {/* SUB-TAB 3: FULL FINANCIAL & ECONOMY SUITE */}
      {subTab === 'finance_economy' && (
        <AdminFinanceTab onNotify={onNotify} onError={onError} />
      )}
    </div>
  );
};
