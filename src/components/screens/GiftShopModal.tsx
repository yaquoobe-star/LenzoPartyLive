import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Plus,
  Sparkles,
  AlertCircle,
  Check,
  Send,
  Search,
} from 'lucide-react';
import { GiftItem, UserProfile } from '../../types';
import { ALL_500_GIFTS, PREMIUM_ANIMATED_GIFTS } from '../../data/giftCatalog';
import {
  AdminGiftCatalogRecord,
  AdminGiftCategoryRecord,
  mergeEffectiveGiftCatalog,
  subscribeGiftCatalogOverrides,
  subscribeGiftCategories,
} from '../../services/superAdminService';
import { preloadAllGiftAssets, preloadGiftVideo } from '../../utils/giftMediaCache';

interface GiftShopModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserProfile;
  recipientUser?: UserProfile | null;
  gifts?: GiftItem[];
  onSendGift: (gift: GiftItem, quantity: number, recipient: UserProfile) => void;
  onOpenWallet: () => void;
}

export const GiftShopModal: React.FC<GiftShopModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  recipientUser,
  gifts: propGifts,
  onSendGift,
  onOpenWallet,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [catalogOverrides, setCatalogOverrides] = useState<AdminGiftCatalogRecord[]>([]);
  const [hasLoadedOverrides, setHasLoadedOverrides] = useState(false);
  const [giftCategories, setGiftCategories] = useState<AdminGiftCategoryRecord[]>([]);

  const effectiveGifts = useMemo(() => {
    if (hasLoadedOverrides) {
      return mergeEffectiveGiftCatalog(catalogOverrides);
    }
    if (propGifts && propGifts.length > 0) {
      return propGifts;
    }
    return ALL_500_GIFTS;
  }, [hasLoadedOverrides, catalogOverrides, propGifts]);

  const [selectedGiftId, setSelectedGiftId] = useState<string>(
    PREMIUM_ANIMATED_GIFTS[0]?.id || ALL_500_GIFTS[0].id
  );
  const [quantity, setQuantity] = useState<number>(1);
  const [insufficientBalance, setInsufficientBalance] = useState(false);

  // Subscribe to live Super Admin gift catalog & custom gift categories
  useEffect(() => {
    if (!isOpen) return;
    const unsubCatalog = subscribeGiftCatalogOverrides((items) => {
      setCatalogOverrides(items);
      setHasLoadedOverrides(true);
    });
    const unsubCategories = subscribeGiftCategories((cats) => {
      setGiftCategories(cats);
    });
    return () => {
      unsubCatalog();
      unsubCategories();
    };
  }, [isOpen]);

  // Build category tabs: Always 'All' first, followed by enabled Super Admin custom categories
  const categoryTabs = useMemo(() => {
    const tabs: Array<{ key: string; label: string; icon?: string }> = [
      { key: 'All', label: 'All' },
    ];
    const seen = new Set<string>(['all']);
    giftCategories
      .filter((c) => c.enabled && c.name.trim())
      .forEach((c) => {
        const lower = c.name.trim().toLowerCase();
        if (seen.has(lower)) return;
        seen.add(lower);
        tabs.push({ key: c.name.trim(), label: c.name.trim(), icon: c.icon });
      });
    return tabs;
  }, [giftCategories]);

  // Reset to 'All' if active category was deleted/disabled by Admin
  useEffect(() => {
    if (activeCategory === 'All') return;
    const exists = categoryTabs.some(
      (t) => t.key.toLowerCase() === activeCategory.toLowerCase()
    );
    if (!exists) setActiveCategory('All');
  }, [categoryTabs, activeCategory]);

  const filteredGifts = useMemo(() => {
    let list = effectiveGifts;
    if (activeCategory !== 'All') {
      const targetCat = activeCategory.toLowerCase();
      list = list.filter((g) => (g.category || '').trim().toLowerCase() === targetCat);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (g) =>
          g.name.toLowerCase().includes(q) ||
          g.coins.toString().includes(q) ||
          (g.category || '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [searchQuery, effectiveGifts, activeCategory]);

  const selectedGift = useMemo(() => {
    const inFiltered = filteredGifts.find((g) => g.id === selectedGiftId);
    if (inFiltered) return inFiltered;
    return filteredGifts[0] || effectiveGifts[0] || ALL_500_GIFTS[0];
  }, [filteredGifts, effectiveGifts, selectedGiftId]);

  // Warm thumbnails + WebM animations in RAM when Gift Drawer opens so Send Gift plays at 0ms
  useEffect(() => {
    if (!isOpen) return;
    preloadAllGiftAssets(effectiveGifts, { delayMs: 120 });
  }, [isOpen, effectiveGifts]);

  // Immediately prioritize downloading the currently highlighted gift's WebM/MP4/SVGA into RAM
  useEffect(() => {
    const targetMedia = selectedGift?.svgaUrl || selectedGift?.videoUrl;
    if (!isOpen || !targetMedia) return;
    void preloadGiftVideo(targetMedia, 'high');
  }, [isOpen, selectedGift?.videoUrl, selectedGift?.svgaUrl]);

  useEffect(() => {
    if (insufficientBalance) setInsufficientBalance(false);
  }, [selectedGiftId, quantity]);

  if (!isOpen) return null;

  const targetRecipient = recipientUser || currentUser;
  const totalCost = (selectedGift?.coins || 0) * quantity;
  const totalLevelExp =
    (typeof selectedGift?.levelValue === 'number' && selectedGift.levelValue >= 0
      ? selectedGift.levelValue
      : selectedGift?.coins || 0) * quantity;
  const canAfford = currentUser.coins >= totalCost;

  const handleSend = () => {
    if (!selectedGift) return;
    if (!canAfford) {
      setInsufficientBalance(true);
      return;
    }

    onSendGift(selectedGift, quantity, targetRecipient);
    onClose();
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in select-none"
    >
      <div
        className="w-full max-w-lg bg-[#160C25] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-3xl flex flex-col max-h-[90vh] shadow-2xl relative overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="w-12 h-1 bg-white/20 rounded-full mx-auto mt-2 sm:hidden" />

        {/* Insufficient Balance Dialog Overlay */}
        {insufficientBalance && (
          <div className="absolute inset-0 z-50 bg-black/85 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center animate-fade-in">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 mb-3 shadow-lg">
              <AlertCircle className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-white font-display mb-1">Insufficient Coins</h3>
            <p className="text-xs text-[#B9AECF] mb-4 max-w-xs">
              You need{' '}
              <span className="text-[#FFC84A] font-bold font-mono">{totalCost.toLocaleString()} coins</span> to send{' '}
              <span className="text-white font-bold">{selectedGift?.name}</span>, but your balance is{' '}
              <span className="text-white font-bold font-mono">{currentUser.coins.toLocaleString()}</span>.
            </p>
            <div className="flex gap-2.5 w-full max-w-xs">
              <button
                onClick={() => setInsufficientBalance(false)}
                className="flex-1 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setInsufficientBalance(false);
                  onClose();
                  onOpenWallet();
                }}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#FFC84A] to-[#F59E0B] text-[#090611] text-xs font-black shadow-lg shadow-amber-500/20"
              >
                Recharge Now
              </button>
            </div>
          </div>
        )}

        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#F328D5]/20 flex items-center justify-center text-[#F328D5]">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white font-display leading-tight">
                Gift Shop
                <span className="ml-1.5 text-[10px] text-[#FFC84A] font-mono font-semibold">
                  ({effectiveGifts.length} Gifts)
                </span>
              </h3>
              <span className="text-[10px] text-[#B9AECF]">
                To: <span className="text-white font-bold">{targetRecipient.name}</span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Live Coin Balance with '+' */}
            <div
              onClick={() => {
                onClose();
                onOpenWallet();
              }}
              className="flex items-center gap-1.5 bg-[#211333] hover:bg-[#2c1745] border border-[#FFC84A]/30 rounded-full px-3 py-1 cursor-pointer transition-colors"
            >
              <span>🪙</span>
              <span className="text-xs font-bold text-[#FFC84A] font-mono tabular-nums">
                {currentUser.coins.toLocaleString()}
              </span>
              <Plus className="w-3.5 h-3.5 text-[#FFC84A] stroke-[3]" />
            </div>

            <button
              onClick={onClose}
              className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Dynamic Category Bar: All + Admin-Created Categories */}
        <div className="flex items-center gap-1.5 px-3 py-2 border-b border-white/[0.06] bg-[#090611]/40 overflow-x-auto no-scrollbar">
          {categoryTabs.map((cat) => {
            const isActive = activeCategory.toLowerCase() === cat.key.toLowerCase();
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => setActiveCategory(cat.key)}
                className={`px-3.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 transition-all ${
                  isActive
                    ? 'bg-gradient-to-r from-[#8B20FF] to-[#F328D5] text-white shadow-md shadow-[#F328D5]/30'
                    : 'bg-white/[0.06] text-[#B9AECF] hover:bg-white/10 hover:text-white'
                }`}
              >
                {cat.icon ? `${cat.icon} ${cat.label}` : cat.label}
              </button>
            );
          })}
        </div>

        {/* Search input */}
        <div className="px-3 py-1.5 bg-[#160C25] border-b border-white/[0.04]">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#B9AECF] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search animated gifts..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-black/40 border border-white/10 rounded-full pl-8 pr-3 py-1 text-xs text-white placeholder-[#B9AECF]/50 outline-none focus:border-[#F328D5]"
            />
          </div>
        </div>

        {/* Animated Gift Cards Grid */}
        <div className="p-3 overflow-y-auto no-scrollbar flex-1 grid grid-cols-3 sm:grid-cols-4 gap-2.5">
          {filteredGifts.length === 0 ? (
            <div className="col-span-3 sm:col-span-4 py-10 text-center text-xs text-[#B9AECF]">
              No gifts found in this category yet.
            </div>
          ) : (
            filteredGifts.map((gift) => {
              const isSelected = selectedGift?.id === gift.id;

              return (
                <div
                  key={gift.id}
                  onClick={() => setSelectedGiftId(gift.id)}
                  className={`flex flex-col items-center justify-between p-2 rounded-2xl cursor-pointer transition-all active:scale-95 text-center relative overflow-hidden ${
                    isSelected
                      ? 'bg-gradient-to-b from-[#2d1747] to-[#3a1b5d] border-2 border-[#F328D5] shadow-lg shadow-[#F328D5]/25'
                      : 'bg-gradient-to-b from-[#24133a] to-[#1a0d2b] hover:from-[#2c1747] border border-[#F328D5]/25'
                  }`}
                >
                  {/* Gift PNG / WebP Thumbnail */}
                  {gift.thumbnailUrl ? (
                    <div className="relative w-full h-24 rounded-xl overflow-hidden mb-1.5 bg-[#0c0618] border border-white/15 shrink-0">
                      <img
                        src={gift.thumbnailUrl}
                        alt={gift.name}
                        loading="eager"
                        className={`w-full h-full object-cover object-top origin-top transition-transform duration-300 ${
                          isSelected ? 'scale-[1.18]' : 'scale-[1.12]'
                        }`}
                      />
                      <div className="absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-[#120820] via-[#120820]/60 to-transparent" />
                    </div>
                  ) : (
                    <div className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl my-1">
                      {gift.icon}
                    </div>
                  )}

                  <span className="text-[11px] font-bold text-white leading-tight line-clamp-1 w-full mb-0.5">
                    {gift.name}
                  </span>

                  <div className="flex items-center gap-1 text-[10px] font-bold text-[#FFC84A] font-mono tabular-nums">
                    <span>🪙</span>
                    <span>{gift.coins.toLocaleString()}</span>
                  </div>

                  {isSelected && (
                    <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#F328D5] text-white flex items-center justify-center shadow">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Bottom Bar: Quantity Selector, Cost & Send Gift Action */}
        <div className="p-3 bg-[#0c0717] border-t border-white/[0.08] flex items-center justify-between gap-2.5">
          {/* Quantity multipliers */}
          <div className="flex items-center gap-1">
            {[1, 5, 10, 66, 99].map((q) => (
              <button
                key={q}
                onClick={() => setQuantity(q)}
                className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold transition-all ${
                  quantity === q
                    ? 'bg-[#F328D5] text-white'
                    : 'bg-white/5 text-[#B9AECF] hover:bg-white/10'
                }`}
              >
                {q}x
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="text-right">
              <span
                className={`block text-xs font-black font-mono tabular-nums ${
                  canAfford ? 'text-[#FFC84A]' : 'text-rose-400'
                }`}
              >
                🪙 {totalCost.toLocaleString()}
              </span>
              <span className="block text-[9px] text-[#B9AECF] font-mono tabular-nums">
                {canAfford
                  ? `LV +${totalLevelExp.toLocaleString()} · Bal ${currentUser.coins.toLocaleString()}`
                  : 'Insufficient Coins'}
              </span>
            </div>

            <button
              onClick={handleSend}
              disabled={!selectedGift}
              className={`px-4 py-2 rounded-xl text-xs font-black shadow-lg active:scale-95 transition-all flex items-center gap-1.5 disabled:opacity-50 ${
                canAfford
                  ? 'bg-gradient-to-r from-[#8B20FF] via-[#F328D5] to-[#FFC84A] text-white shadow-[#F328D5]/30'
                  : 'bg-white/10 text-white/60 border border-rose-500/40'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send Gift</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
