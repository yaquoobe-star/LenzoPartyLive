import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  X,
  Plus,
  Sparkles,
  AlertCircle,
  Check,
  Send,
  Search,
  Users,
  Crown,
  Flame,
} from 'lucide-react';
import { GiftItem, SeatedGiftRecipient, SendGiftSettlementResult, UserProfile } from '../../types';
import { ALL_500_GIFTS, PREMIUM_ANIMATED_GIFTS } from '../../data/giftCatalog';
import {
  AdminGiftCatalogRecord,
  AdminGiftCategoryRecord,
  mergeEffectiveGiftCatalog,
  subscribeGiftCatalogOverrides,
  subscribeGiftCategories,
} from '../../services/superAdminService';
import {
  preloadAllGiftAssets,
  preloadGiftVideo,
} from '../../utils/giftMediaCache';
import { getCachedGiftThumbnailUrl } from '../../services/giftCacheService';
import {
  INSUFFICIENT_COINS_COMBO_STOPPED_MESSAGE,
  calculateComboPurchasePlan,
} from '../../shared/financialEngine';

const COMBO_WINDOW_MS = 3500;

export interface OptimisticGiftStartInfo {
  eventId: string;
  actualRoundsSent: number;
  actualGiftsSent: number;
  totalDeduction: number;
  remainingBalance: number;
  comboCount?: number;
  comboGroupId?: string;
}

export interface SendGiftOptions {
  isSendToAll?: boolean;
  comboCount?: number;
  comboGroupId?: string;
  onOptimisticStart?: (info: OptimisticGiftStartInfo) => void;
}

interface GiftShopModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserProfile;
  recipientUser?: UserProfile | null;
  seatedRecipients?: SeatedGiftRecipient[];
  gifts?: GiftItem[];
  onSendGift: (
    gift: GiftItem,
    quantity: number,
    recipients: UserProfile[],
    options?: SendGiftOptions
  ) => Promise<SendGiftSettlementResult | void> | void;
  onOpenWallet: () => void;
}

export const GiftShopModal: React.FC<GiftShopModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  recipientUser,
  seatedRecipients = [],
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

  // Party Room seated recipient selection state (Send to All OR 1-by-1 / multi-select)
  const [selectedRecipientIds, setSelectedRecipientIds] = useState<string[]>([]);
  const [isAllSelected, setIsAllSelected] = useState<boolean>(false);

  // Multifunction Send / Rapid-Tap Combo state
  const [comboCount, setComboCount] = useState<number>(0);
  const [comboProgress, setComboProgress] = useState<number>(0); // 0..100
  const [comboPulseKey, setComboPulseKey] = useState<number>(0);
  const [isSendingGift, setIsSendingGift] = useState<boolean>(false);
  const [comboStoppedMessage, setComboStoppedMessage] = useState<string>('');
  const [isComboDocked, setIsComboDocked] = useState<boolean>(false);

  const comboCountRef = useRef<number>(0);
  const comboGroupIdRef = useRef<string>('');
  const comboExpiresAtRef = useRef<number>(0);
  const comboTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const comboRafRef = useRef<number | null>(null);
  const liveCoinsRef = useRef<number>(currentUser.coins);
  const activeSettlementCountRef = useRef<number>(0);
  const lastTapAtRef = useRef<number>(0);

  // Keep synchronous coin mirror aligned with authoritative balance when no local optimistic tap is pending
  useEffect(() => {
    if (activeSettlementCountRef.current === 0) {
      liveCoinsRef.current = Math.max(0, Math.floor(currentUser.coins || 0));
    }
  }, [currentUser.coins]);

  const hasSeatedStrip = seatedRecipients.length > 0;

  // Eligible targets for "All": all seated users except self (or everyone if only self is seated)
  const allEligibleSeats = useMemo(() => {
    const others = seatedRecipients.filter((s) => s.user.id !== currentUser.id);
    return others.length > 0 ? others : seatedRecipients;
  }, [seatedRecipients, currentUser.id]);

  const resetCombo = useCallback(() => {
    if (comboTimeoutRef.current) {
      clearTimeout(comboTimeoutRef.current);
      comboTimeoutRef.current = null;
    }
    if (comboRafRef.current !== null) {
      cancelAnimationFrame(comboRafRef.current);
      comboRafRef.current = null;
    }
    comboCountRef.current = 0;
    comboGroupIdRef.current = '';
    comboExpiresAtRef.current = 0;
    setComboCount(0);
    setComboProgress(0);
    setIsComboDocked(false);
  }, []);

  // Initialize recipient selection whenever modal opens
  useEffect(() => {
    if (!isOpen) {
      resetCombo();
      return;
    }
    if (seatedRecipients.length > 0) {
      const requestedInSeats =
        recipientUser?.id && seatedRecipients.some((s) => s.user.id === recipientUser.id)
          ? recipientUser.id
          : null;
      const defaultId =
        requestedInSeats ||
        allEligibleSeats[0]?.user.id ||
        seatedRecipients[0]?.user.id;
      setIsAllSelected(false);
      setSelectedRecipientIds(defaultId ? [defaultId] : []);
    } else {
      setIsAllSelected(false);
      setSelectedRecipientIds([]);
    }
    // Only re-initialize when opening or switching explicitly passed recipient
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, recipientUser?.id]);

  // Keep selected recipients cleanly synced if guests join/leave seats while drawer stays open
  useEffect(() => {
    if (!isOpen || seatedRecipients.length === 0) return;
    const activeIdSet = new Set(seatedRecipients.map((s) => s.user.id));

    if (isAllSelected) {
      const nextAllIds = allEligibleSeats.map((s) => s.user.id);
      setSelectedRecipientIds((prev) => {
        if (prev.length === nextAllIds.length && prev.every((id, i) => id === nextAllIds[i])) {
          return prev;
        }
        return nextAllIds;
      });
      return;
    }

    setSelectedRecipientIds((prev) => {
      const kept = prev.filter((id) => activeIdSet.has(id));
      if (kept.length > 0) {
        return kept.length === prev.length ? prev : kept;
      }
      const fallback = allEligibleSeats[0]?.user.id || seatedRecipients[0]?.user.id;
      return fallback ? [fallback] : [];
    });
  }, [isOpen, seatedRecipients, isAllSelected, allEligibleSeats]);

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

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      resetCombo();
    };
  }, [resetCombo]);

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

  // Resolved list of UserProfile targets to receive the gift
  const targetRecipients: UserProfile[] = useMemo(() => {
    if (hasSeatedStrip) {
      if (isAllSelected) {
        return allEligibleSeats.map((s) => s.user);
      }
      const idSet = new Set(selectedRecipientIds);
      const picked = seatedRecipients.filter((s) => idSet.has(s.user.id)).map((s) => s.user);
      if (picked.length > 0) return picked;
      return [allEligibleSeats[0]?.user || seatedRecipients[0].user];
    }
    return [recipientUser || currentUser];
  }, [hasSeatedStrip, isAllSelected, allEligibleSeats, selectedRecipientIds, seatedRecipients, recipientUser, currentUser]);

  const selectedIdsKey = useMemo(
    () => `${isAllSelected ? 'ALL:' : ''}${targetRecipients.map((r) => r.id).join(',')}`,
    [isAllSelected, targetRecipients]
  );

  // Reset active combo streak when user switches gift, quantity, or recipients
  useEffect(() => {
    if (insufficientBalance) setInsufficientBalance(false);
    if (comboStoppedMessage) setComboStoppedMessage('');
    resetCombo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedGiftId, quantity, selectedIdsKey]);

  // Hard-stop active combo immediately if live wallet coins drop below 1 round cost
  useEffect(() => {
    const minRoundCost = Math.max(1, Math.floor(selectedGift?.coins || 0)) * Math.max(1, targetRecipients.length);
    if (comboCount > 0 && Math.max(0, Math.floor(currentUser.coins || 0)) < minRoundCost) {
      resetCombo();
      setComboStoppedMessage(INSUFFICIENT_COINS_COMBO_STOPPED_MESSAGE);
    }
  }, [currentUser.coins, selectedGift?.coins, targetRecipients.length, comboCount, resetCombo]);

  if (!isOpen) return null;

  const recipientCount = Math.max(1, targetRecipients.length);
  const unitPriceCoins = Math.max(0, Math.floor(selectedGift?.coins || 0));
  const availableWalletCoins = Math.max(0, Math.floor(currentUser.coins || 0));
  const comboPlan = calculateComboPurchasePlan({
    availableCoins: availableWalletCoins,
    unitPriceCoins,
    requestedQuantity: quantity,
    recipientCount,
  });
  const costPerRound = unitPriceCoins * recipientCount;
  const totalCost = costPerRound * quantity;
  const expectedDeduction = comboPlan.allowed ? comboPlan.totalDeduction : totalCost;
  const maxAffordableRounds = comboPlan.maxAffordableRounds;
  const canAffordAtLeastOne = comboPlan.allowed && comboPlan.actualRoundsSent > 0;
  const canAffordFullCombo = availableWalletCoins >= totalCost && totalCost > 0;
  const totalLevelExp = expectedDeduction;
  const canAfford = canAffordAtLeastOne;

  const recipientSummaryLabel = (() => {
    if (hasSeatedStrip && isAllSelected && recipientCount > 1) {
      return `All Seated (${recipientCount})`;
    }
    if (recipientCount === 1) {
      return targetRecipients[0]?.name || 'Host';
    }
    const first = targetRecipients[0]?.name || 'Guest';
    return `${first} +${recipientCount - 1} more`;
  })();

  const handleToggleAll = () => {
    if (!hasSeatedStrip) return;
    if (isAllSelected) {
      const singleFallback = allEligibleSeats[0]?.user.id || seatedRecipients[0]?.user.id;
      setIsAllSelected(false);
      setSelectedRecipientIds(singleFallback ? [singleFallback] : []);
    } else {
      setIsAllSelected(true);
      setSelectedRecipientIds(allEligibleSeats.map((s) => s.user.id));
    }
  };

  const handleToggleSeatRecipient = (seat: SeatedGiftRecipient) => {
    const uid = seat.user.id;
    // Clicking any individual DP while "All" is active switches straight to just that 1 person
    if (isAllSelected) {
      setIsAllSelected(false);
      setSelectedRecipientIds([uid]);
      return;
    }

    setSelectedRecipientIds((prev) => {
      const exists = prev.includes(uid);
      let next: string[];
      if (exists) {
        // Always keep at least 1 selected recipient
        if (prev.length <= 1) return prev;
        next = prev.filter((id) => id !== uid);
      } else {
        next = [...prev, uid];
      }
      // If user manually checked every eligible seated member (when >= 2), light up "All"
      if (
        allEligibleSeats.length > 1 &&
        allEligibleSeats.every((s) => next.includes(s.user.id)) &&
        next.length === allEligibleSeats.length
      ) {
        setIsAllSelected(true);
      }
      return next;
    });
  };

  const startComboTimer = () => {
    if (comboTimeoutRef.current) {
      clearTimeout(comboTimeoutRef.current);
      comboTimeoutRef.current = null;
    }
    if (comboRafRef.current !== null) {
      cancelAnimationFrame(comboRafRef.current);
      comboRafRef.current = null;
    }

    const expiresAt = Date.now() + COMBO_WINDOW_MS;
    comboExpiresAtRef.current = expiresAt;
    setComboProgress(100);

    const tick = () => {
      const remaining = comboExpiresAtRef.current - Date.now();
      if (remaining <= 0) {
        setComboProgress(0);
        comboRafRef.current = null;
        return;
      }
      setComboProgress((remaining / COMBO_WINDOW_MS) * 100);
      comboRafRef.current = requestAnimationFrame(tick);
    };
    comboRafRef.current = requestAnimationFrame(tick);

    comboTimeoutRef.current = setTimeout(() => {
      resetCombo();
    }, COMBO_WINDOW_MS);
  };

  const handleSendOrCombo = () => {
    if (!selectedGift || targetRecipients.length === 0) return;

    // Minimal 85ms touch-bounce guard while permitting instant TikTok-style rapid-tap combos
    const nowMs = Date.now();
    if (nowMs - lastTapAtRef.current < 85) return;
    lastTapAtRef.current = nowMs;

    const liveAvailable = Math.max(0, Math.floor(liveCoinsRef.current));
    const preCheck = calculateComboPurchasePlan({
      availableCoins: liveAvailable,
      unitPriceCoins: selectedGift.coins,
      requestedQuantity: quantity,
      recipientCount: targetRecipients.length,
    });

    if (!preCheck.allowed || preCheck.actualRoundsSent <= 0) {
      resetCombo();
      setComboStoppedMessage(INSUFFICIENT_COINS_COMBO_STOPPED_MESSAGE);
      setInsufficientBalance(true);
      return;
    }

    const isContinuingCombo =
      comboCountRef.current > 0 && comboExpiresAtRef.current > nowMs && Boolean(comboGroupIdRef.current);

    const proposedComboCount = isContinuingCombo ? comboCountRef.current + 1 : 1;
    const activeGroupId = isContinuingCombo
      ? comboGroupIdRef.current
      : `cgrp_${currentUser.id.slice(0, 6)}_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;

    // 0ms Instant Optimistic Deduction + Immediate Combo Advance (reconciled atomically against Firestore)
    const optimisticRemaining = Math.max(0, liveAvailable - preCheck.totalDeduction);
    liveCoinsRef.current = optimisticRemaining;
    setComboStoppedMessage('');
    setInsufficientBalance(false);

    if (preCheck.comboStopped || optimisticRemaining < costPerRound) {
      resetCombo();
      setComboStoppedMessage(
        preCheck.actualRoundsSent < quantity
          ? `Delivered ${preCheck.actualGiftsSent}× · ${INSUFFICIENT_COINS_COMBO_STOPPED_MESSAGE}`
          : INSUFFICIENT_COINS_COMBO_STOPPED_MESSAGE
      );
    } else {
      comboCountRef.current = proposedComboCount;
      comboGroupIdRef.current = activeGroupId;
      setComboCount(proposedComboCount);
      setComboPulseKey((k) => k + 1);
      setIsComboDocked(true);
      startComboTimer();
    }

    activeSettlementCountRef.current += 1;
    setIsSendingGift(false);

    const giftSnapshot = selectedGift;
    const qtySnapshot = quantity;
    const recipientsSnapshot = targetRecipients;
    const sendToAllSnapshot = Boolean(hasSeatedStrip && isAllSelected && targetRecipients.length > 1);

    void Promise.resolve(
      onSendGift(giftSnapshot, qtySnapshot, recipientsSnapshot, {
        isSendToAll: sendToAllSnapshot,
        comboCount: proposedComboCount,
        comboGroupId: activeGroupId,
      })
    )
      .then((settlement) => {
        activeSettlementCountRef.current = Math.max(0, activeSettlementCountRef.current - 1);
        if (settlement && typeof settlement === 'object') {
          if (activeSettlementCountRef.current === 0) {
            liveCoinsRef.current = Math.max(0, Math.floor(settlement.remainingBalance));
          }
          if (!settlement.success || settlement.actualGiftsSent <= 0) {
            liveCoinsRef.current = Math.max(0, Math.floor(settlement.remainingBalance));
            resetCombo();
            setComboStoppedMessage(settlement.stopReason || INSUFFICIENT_COINS_COMBO_STOPPED_MESSAGE);
            setInsufficientBalance(true);
          } else if (settlement.comboStopped || settlement.remainingBalance < costPerRound) {
            resetCombo();
            setComboStoppedMessage(
              settlement.actualRoundsSent < qtySnapshot
                ? `Delivered ${settlement.actualGiftsSent}× · ${INSUFFICIENT_COINS_COMBO_STOPPED_MESSAGE}`
                : INSUFFICIENT_COINS_COMBO_STOPPED_MESSAGE
            );
          }
        }
      })
      .catch(() => {
        activeSettlementCountRef.current = Math.max(0, activeSettlementCountRef.current - 1);
      });
  };

  const isComboActive = comboCount > 0;

  // Docked Bottom-Edge Combo Bar: collapses the drawer while gift animations play so the live stage
  // and full-screen animations remain 100% unobstructed!
  if (isComboDocked && isComboActive && selectedGift && !insufficientBalance) {
    return (
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center px-3 pb-[max(12px,env(safe-area-inset-bottom))] select-none">
        <div
          className="pointer-events-auto w-full max-w-lg rounded-2xl bg-[#120820]/92 backdrop-blur-xl border border-white/15 shadow-[0_8px_36px_rgba(0,0,0,0.72)] px-3 py-2 flex items-center justify-between gap-2.5 animate-fade-in"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Selected gift summary & live wallet balance */}
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0 overflow-hidden">
              {selectedGift.thumbnailUrl ? (
                <img
                  src={getCachedGiftThumbnailUrl(selectedGift.thumbnailUrl) || selectedGift.thumbnailUrl}
                  alt={selectedGift.name}
                  className="w-8 h-8 object-contain"
                />
              ) : (
                <span className="text-xl leading-none">{selectedGift.icon}</span>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-white truncate">{selectedGift.name}</span>
                <span className="text-[10px] font-mono font-bold text-[#FFC84A] shrink-0">
                  🪙 {expectedDeduction.toLocaleString()}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[10px] text-[#B9AECF]">
                <span className="truncate max-w-[115px]">→ {recipientSummaryLabel}</span>
                <span className="text-white/30">·</span>
                <span className="font-mono tabular-nums text-[#FFE87C] shrink-0">
                  Bal {currentUser.coins.toLocaleString()}
                </span>
              </div>
            </div>
          </div>

          {/* Expand full gift drawer button */}
          <button
            type="button"
            onClick={() => setIsComboDocked(false)}
            className="px-2.5 h-10 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-bold text-white shrink-0 transition-colors"
          >
            Gifts
          </button>

          {/* Compact Rapid-Tap Combo Button docked cleanly at bottom edge */}
          <button
            type="button"
            onClick={handleSendOrCombo}
            disabled={!canAfford || isSendingGift}
            className={`relative overflow-hidden min-w-[112px] h-11 px-3.5 rounded-xl text-xs font-black shadow-lg active:scale-95 transition-transform flex flex-col items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed shrink-0 ${
              !canAfford
                ? 'bg-white/10 text-white/60 border border-rose-500/40'
                : 'bg-gradient-to-r from-[#FFC84A] via-[#FF3D9A] to-[#8B20FF] text-white shadow-[0_0_20px_rgba(243,40,213,0.55)] ring-1 ring-[#FFE87C]/80'
            }`}
          >
            {isSendingGift ? (
              <span className="text-[11px] font-black tracking-wide">Sending...</span>
            ) : (
              <>
                <div
                  key={`dock-pop-${comboPulseKey}`}
                  className="flex items-center gap-1 leading-none"
                >
                  <Flame className="w-3.5 h-3.5 text-[#FFE87C] fill-[#FFE87C] shrink-0" />
                  <span className="font-mono tabular-nums tracking-tight text-[13px] font-black">
                    COMBO ×{comboCount}
                  </span>
                </div>
                <span className="text-[8px] font-bold text-white/90 leading-tight mt-0.5">
                  Tap fast!
                </span>
                <div className="absolute inset-x-0 bottom-0 h-1 bg-black/35">
                  <div
                    className="h-full bg-[#FFE87C] transition-none"
                    style={{ width: `${Math.max(0, Math.min(100, comboProgress))}%` }}
                  />
                </div>
              </>
            )}
          </button>

          {/* Close Combo Bar */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close gift combo bar"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex flex-col items-center justify-end sm:justify-center p-0 sm:p-4 bg-black/30 animate-fade-in select-none overscroll-none"
    >
      <div
        className="w-full max-w-lg bg-[#160C25]/95 backdrop-blur-xl border-t sm:border border-white/15 rounded-t-3xl sm:rounded-3xl flex flex-col h-[66dvh] max-h-[66dvh] sm:h-[76dvh] sm:max-h-[76dvh] shadow-[0_-12px_48px_rgba(0,0,0,0.65)] relative overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="w-10 h-1 bg-white/20 rounded-full mx-auto mt-2 shrink-0 sm:hidden" />

        {/* Insufficient Balance Dialog Overlay */}
        {insufficientBalance && (
          <div className="absolute inset-0 z-50 bg-black/85 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center animate-fade-in">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 mb-3 shadow-lg">
              <AlertCircle className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-white font-display mb-1">Insufficient Coins</h3>
            <p className="text-xs text-[#B9AECF] mb-4 max-w-xs">
              You need{' '}
              <span className="text-[#FFC84A] font-bold font-mono tabular-nums">{totalCost.toLocaleString()} coins</span>{' '}
              to send <span className="text-white font-bold">{selectedGift?.name}</span> to{' '}
              <span className="text-white font-bold">{recipientSummaryLabel}</span>, but your balance is{' '}
              <span className="text-white font-bold font-mono tabular-nums">{currentUser.coins.toLocaleString()}</span>.
            </p>
            <div className="flex gap-2.5 w-full max-w-xs">
              <button
                type="button"
                onClick={() => setInsufficientBalance(false)}
                className="flex-1 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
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
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/[0.08] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-xl bg-[#F328D5]/20 flex items-center justify-center text-[#F328D5] shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs sm:text-sm font-bold text-white font-display leading-tight flex items-center gap-1.5">
                <span className="whitespace-nowrap">Gift Shop</span>
                <span className="text-[10px] text-[#FFC84A] font-mono font-semibold tabular-nums">
                  {effectiveGifts.length}
                </span>
              </h3>
              <p className="text-[10px] text-[#B9AECF] truncate">
                To:{' '}
                <span className={isAllSelected && recipientCount > 1 ? 'text-[#FFC84A] font-extrabold' : 'text-white font-bold'}>
                  {recipientSummaryLabel}
                </span>
                {recipientCount > 1 && (
                  <span className="ml-1 text-[#F328D5] font-mono font-bold tabular-nums">
                    ({recipientCount}×)
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Live Coin Balance with '+' */}
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenWallet();
              }}
              className="flex items-center gap-1.5 bg-[#211333] hover:bg-[#2c1745] border border-[#FFC84A]/30 rounded-full px-2.5 py-1 cursor-pointer transition-colors"
            >
              <span className="text-xs">🪙</span>
              <span className="text-xs font-bold text-[#FFC84A] font-mono tabular-nums">
                {currentUser.coins.toLocaleString()}
              </span>
              <Plus className="w-3.5 h-3.5 text-[#FFC84A] stroke-[3]" />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Gift Drawer"
              className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Party Room Seated Recipients Bar: "All" + Small Circular DPs of Every Seated Guest/Host */}
        {hasSeatedStrip && (
          <div className="px-3 py-2 border-b border-white/[0.08] bg-[#10071D]/90 shrink-0">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              {/* Send to All Toggle Button */}
              <button
                type="button"
                onClick={handleToggleAll}
                className="flex flex-col items-center gap-0.5 shrink-0 min-w-[46px] group focus-visible:outline-none"
                title={`Send gift to all ${allEligibleSeats.length} seated participants`}
              >
                <div
                  className={`relative w-10 h-10 rounded-full flex items-center justify-center transition-all active:scale-90 ${
                    isAllSelected
                      ? 'bg-gradient-to-tr from-[#8B20FF] via-[#F328D5] to-[#FFC84A] text-white ring-2 ring-[#FFC84A] shadow-[0_0_16px_rgba(243,40,213,0.7)]'
                      : 'bg-white/[0.08] text-[#D8CCF0] border border-white/15 hover:bg-white/15'
                  }`}
                >
                  <Users className="w-4 h-4" />
                  <span
                    className={`absolute -bottom-1 px-1.5 py-[1px] rounded-full text-[8px] font-black font-mono tabular-nums leading-none ${
                      isAllSelected
                        ? 'bg-[#FFC84A] text-[#090611]'
                        : 'bg-[#261442] text-white border border-white/20'
                    }`}
                  >
                    {allEligibleSeats.length}
                  </span>
                  {isAllSelected && (
                    <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-400 text-[#051B14] flex items-center justify-center shadow">
                      <Check className="w-2.5 h-2.5 stroke-[3.5]" />
                    </span>
                  )}
                </div>
                <span
                  className={`text-[9px] font-bold leading-tight whitespace-nowrap ${
                    isAllSelected ? 'text-[#FFC84A]' : 'text-[#B9AECF]'
                  }`}
                >
                  All
                </span>
              </button>

              {/* Hairline vertical divider */}
              <div className="w-px h-8 bg-white/10 shrink-0" />

              {/* Individual Seated Participant Small DPs */}
              {seatedRecipients.map((seat) => {
                const isSelected = isAllSelected
                  ? allEligibleSeats.some((e) => e.user.id === seat.user.id)
                  : selectedRecipientIds.includes(seat.user.id);
                const isSelf = seat.user.id === currentUser.id;
                const initials = (seat.user.name || 'U').trim().charAt(0).toUpperCase();

                return (
                  <button
                    key={`gift-seat-${seat.seatIndex}-${seat.user.id}`}
                    type="button"
                    onClick={() => handleToggleSeatRecipient(seat)}
                    className="flex flex-col items-center gap-0.5 shrink-0 min-w-[46px] max-w-[52px] focus-visible:outline-none"
                    title={`${seat.user.name} (${seat.isHost ? 'Host' : `Seat #${seat.seatIndex + 1}`})`}
                  >
                    <div
                      className={`relative w-10 h-10 rounded-full p-[2px] transition-all active:scale-90 ${
                        isSelected
                          ? 'bg-gradient-to-tr from-[#F328D5] via-[#FFC84A] to-[#00F0FF] shadow-[0_0_14px_rgba(243,40,213,0.65)] scale-[1.03]'
                          : 'bg-white/15 opacity-60 hover:opacity-95'
                      }`}
                    >
                      <div className="w-full h-full rounded-full overflow-hidden bg-[#211138] flex items-center justify-center">
                        {seat.user.avatar ? (
                          <img
                            src={seat.user.avatar}
                            alt={seat.user.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-xs font-black text-white">{initials}</span>
                        )}
                      </div>

                      {/* Seat Index / Host Crown Indicator */}
                      <span
                        className={`absolute -bottom-1 left-1/2 -translate-x-1/2 px-1.5 py-[1px] rounded-full text-[8px] font-black leading-none flex items-center justify-center shadow ${
                          seat.isHost
                            ? 'bg-gradient-to-r from-[#FFC84A] to-[#FF9500] text-[#090611]'
                            : 'bg-[#1D0E36] text-white border border-white/25 font-mono tabular-nums'
                        }`}
                      >
                        {seat.isHost ? <Crown className="w-2.5 h-2.5 stroke-[2.5]" /> : seat.seatIndex + 1}
                      </span>

                      {/* Selected Checkmark */}
                      {isSelected && (
                        <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#F328D5] text-white flex items-center justify-center ring-1 ring-[#10071D] shadow">
                          <Check className="w-2.5 h-2.5 stroke-[3.5]" />
                        </span>
                      )}
                    </div>

                    <span
                      className={`text-[9px] font-semibold truncate w-full text-center leading-tight mt-0.5 ${
                        isSelected ? 'text-white font-bold' : 'text-[#A89CC2]'
                      }`}
                    >
                      {isSelf ? 'You' : seat.user.name.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Dynamic Category Bar + Compact Search */}
        <div className="flex items-center gap-1.5 px-3 py-1.5 border-b border-white/[0.06] bg-[#090611]/40 overflow-x-auto no-scrollbar shrink-0">
          {categoryTabs.map((cat) => {
            const isActive = activeCategory.toLowerCase() === cat.key.toLowerCase();
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => setActiveCategory(cat.key)}
                className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 transition-all ${
                  isActive
                    ? 'bg-gradient-to-r from-[#8B20FF] to-[#F328D5] text-white shadow-md shadow-[#F328D5]/30'
                    : 'bg-white/[0.06] text-[#B9AECF] hover:bg-white/10 hover:text-white'
                }`}
              >
                {cat.icon ? `${cat.icon} ${cat.label}` : cat.label}
              </button>
            );
          })}
          <div className="relative ml-auto shrink-0 w-28 sm:w-36">
            <Search className="w-3 h-3 text-[#B9AECF] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-black/40 border border-white/10 rounded-full pl-7 pr-2.5 py-1 text-[11px] text-white placeholder-[#B9AECF]/50 outline-none focus:border-[#F328D5]"
            />
          </div>
        </div>

        {/* Scrollable Animated Gift Cards Box (ONLY this gift list scrolls; header, DPs, tabs & send bar stay pinned) */}
        <div
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-2.5 py-2.5"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          <div className="grid grid-cols-4 gap-2 pb-2">
          {filteredGifts.length === 0 ? (
            <div className="col-span-4 py-8 text-center text-xs text-[#B9AECF]">
              No gifts found in this category yet.
            </div>
          ) : (
            filteredGifts.map((gift) => {
              const isSelected = selectedGift?.id === gift.id;
              const minGiftCost = Math.max(1, gift.coins) * recipientCount;
              const isAffordable = availableWalletCoins >= minGiftCost;

              return (
                <button
                  key={gift.id}
                  type="button"
                  onClick={() => setSelectedGiftId(gift.id)}
                  aria-disabled={!isAffordable}
                  className={`flex flex-col items-center justify-between p-1.5 rounded-2xl transition-all text-center relative overflow-hidden ${
                    !isAffordable
                      ? isSelected
                        ? 'bg-[#1b1029]/90 border-2 border-rose-500/70 opacity-65 grayscale-[45%] cursor-not-allowed'
                        : 'bg-[#150c22]/80 border border-white/10 opacity-50 grayscale-[55%] cursor-not-allowed'
                      : isSelected
                        ? 'bg-gradient-to-b from-[#2d1747] to-[#3a1b5d] border-2 border-[#F328D5] shadow-lg shadow-[#F328D5]/25 cursor-pointer active:scale-95'
                        : 'bg-gradient-to-b from-[#24133a] to-[#1a0d2b] hover:from-[#2c1747] border border-[#F328D5]/20 cursor-pointer active:scale-95'
                  }`}
                >
                  {/* Gift PNG / WebP Thumbnail */}
                  {gift.thumbnailUrl ? (
                    <div className="relative w-full h-16 sm:h-20 rounded-xl overflow-hidden mb-1 bg-[#0c0618] border border-white/15 shrink-0">
                      <img
                        src={getCachedGiftThumbnailUrl(gift.thumbnailUrl) || gift.thumbnailUrl}
                        alt={gift.name}
                        loading="eager"
                        referrerPolicy="no-referrer"
                        className={`w-full h-full object-cover object-top origin-top transition-transform duration-300 ${
                          isSelected && isAffordable ? 'scale-[1.16]' : 'scale-[1.08]'
                        }`}
                      />
                      <div className="absolute inset-x-0 bottom-0 h-4 bg-gradient-to-t from-[#120820] via-[#120820]/60 to-transparent" />
                      {!isAffordable && (
                        <span className="absolute top-1 left-1 px-1.5 py-[1px] rounded-md bg-rose-950/90 border border-rose-500/50 text-[8px] font-bold text-rose-200">
                          Low Coins
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center text-2xl my-1">
                      {gift.icon}
                    </div>
                  )}

                  <span className="text-[10px] font-bold text-white leading-tight line-clamp-1 w-full mb-0.5">
                    {gift.name}
                  </span>

                  <div
                    className={`flex items-center gap-0.5 text-[9px] font-bold font-mono tabular-nums ${
                      isAffordable ? 'text-[#FFC84A]' : 'text-rose-300'
                    }`}
                  >
                    <span>🪙</span>
                    <span>{gift.coins.toLocaleString()}</span>
                  </div>

                  {isSelected && (
                    <span
                      className={`absolute top-1 right-1 w-3.5 h-3.5 rounded-full text-white flex items-center justify-center shadow ${
                        isAffordable ? 'bg-[#F328D5]' : 'bg-rose-500'
                      }`}
                    >
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  )}
                </button>
              );
            })
          )}
          </div>
        </div>

        {/* Live Combo Stop / Wallet Deduction Telemetry Bar */}
        <div className="px-3 py-1.5 bg-[#110820] border-t border-white/[0.08] flex items-center justify-between gap-2 text-[10px] shrink-0">
          {comboStoppedMessage ? (
            <div className="flex items-center justify-between gap-2 w-full">
              <span className="text-rose-300 font-bold flex items-center gap-1 truncate">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-400" />
                <span className="truncate">{comboStoppedMessage}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenWallet();
                }}
                className="px-2 py-0.5 rounded-md bg-[#FFC84A] text-[#090611] font-black text-[9px] shrink-0"
              >
                Recharge
              </button>
            </div>
          ) : (
            <>
              <div className="text-[#B9AECF] font-mono tabular-nums truncate">
                {selectedGift ? (
                  <>
                    Price <strong className="text-white">{unitPriceCoins.toLocaleString()}</strong>
                    {' · '}
                    {comboPlan.wasClamped ? (
                      <span className="text-amber-300 font-bold">
                        Clamped: {comboPlan.actualRoundsSent}× ({expectedDeduction.toLocaleString()} 🪙)
                      </span>
                    ) : (
                      <span>
                        Deduct <strong className={canAfford ? 'text-[#FFC84A]' : 'text-rose-400'}>{expectedDeduction.toLocaleString()}</strong> 🪙
                      </span>
                    )}
                  </>
                ) : null}
              </div>
              <div className="font-mono tabular-nums shrink-0 text-right">
                {maxAffordableRounds > 0 ? (
                  <span className="text-emerald-300 font-bold">
                    Max Combo ×{maxAffordableRounds.toLocaleString()}
                  </span>
                ) : (
                  <span className="text-rose-400 font-bold">Insufficient Coins</span>
                )}
              </div>
            </>
          )}
        </div>

        {/* Bottom Bar: Quantity Selector, Live Total Cost & Multifunction Send / Combo Button */}
        <div className="px-3 py-2.5 bg-[#0c0717] border-t border-white/[0.08] flex items-center justify-between gap-2 shrink-0 safe-pb-2">
          {/* Quantity multipliers */}
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {[1, 5, 10, 66, 99].map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setQuantity(q)}
                className={`px-2 py-1.5 rounded-lg text-[10px] font-mono font-bold transition-all shrink-0 ${
                  quantity === q
                    ? 'bg-[#F328D5] text-white shadow-sm shadow-[#F328D5]/40'
                    : 'bg-white/5 text-[#B9AECF] hover:bg-white/10'
                }`}
              >
                {q}x
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="text-right">
              <span
                className={`block text-[11px] font-black font-mono tabular-nums ${
                  canAfford ? 'text-[#FFC84A]' : 'text-rose-400'
                }`}
              >
                🪙 {expectedDeduction.toLocaleString()}
              </span>
              <span className="block text-[9px] text-[#B9AECF] font-mono tabular-nums whitespace-nowrap">
                {canAfford
                  ? comboPlan.wasClamped
                    ? `Sends ${comboPlan.actualGiftsSent}× · ${comboPlan.remainingBalance.toLocaleString()} left`
                    : recipientCount > 1
                      ? `${recipientCount} seats · +${totalLevelExp.toLocaleString()} LV`
                      : `LV +${totalLevelExp.toLocaleString()}`
                  : !canAffordFullCombo
                    ? 'Low Coins'
                    : 'Low Coins'}
              </span>
            </div>

            {/* Multifunction Send / Continuous Rapid-Tap Combo Button */}
            <button
              type="button"
              onClick={handleSendOrCombo}
              disabled={!selectedGift || !canAfford || isSendingGift}
              className={`relative overflow-hidden min-w-[108px] h-11 px-4 rounded-2xl text-xs font-black shadow-lg active:scale-90 transition-transform flex flex-col items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed select-none ${
                !canAfford
                  ? 'bg-white/10 text-white/60 border border-rose-500/40'
                  : isComboActive
                    ? 'bg-gradient-to-r from-[#FFC84A] via-[#FF3D9A] to-[#8B20FF] text-white shadow-[0_0_24px_rgba(255,200,74,0.65)] ring-2 ring-[#FFC84A]/90'
                    : 'bg-gradient-to-r from-[#8B20FF] via-[#F328D5] to-[#FFC84A] text-white shadow-[#F328D5]/35'
              }`}
            >
              {isSendingGift ? (
                <span className="text-[11px] font-black tracking-wide">Sending...</span>
              ) : isComboActive ? (
                <>
                  <div
                    key={`btn-pop-${comboPulseKey}`}
                    className="flex items-center gap-1 leading-none animate-pulse"
                  >
                    <Flame className="w-3.5 h-3.5 text-[#FFE87C] fill-[#FFE87C] shrink-0" />
                    <span className="font-mono tabular-nums tracking-tight text-[13px] font-black">
                      COMBO ×{comboCount}
                    </span>
                  </div>
                  <span className="text-[8px] font-bold text-white/90 leading-tight mt-0.5">
                    Tap fast!
                  </span>
                  {/* Smooth 60fps combo countdown bar */}
                  <div className="absolute inset-x-0 bottom-0 h-1 bg-black/30">
                    <div
                      className="h-full bg-[#FFE87C] transition-none"
                      style={{ width: `${Math.max(0, Math.min(100, comboProgress))}%` }}
                    />
                  </div>
                </>
              ) : (
                <div className="flex items-center gap-1.5 whitespace-nowrap">
                  <Send className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {!canAfford
                      ? 'Low Coins'
                      : comboPlan.wasClamped
                        ? `Send ${comboPlan.actualRoundsSent}×`
                        : hasSeatedStrip && isAllSelected && recipientCount > 1
                          ? `Send All`
                          : recipientCount > 1
                            ? `Send (${recipientCount})`
                            : 'Send'}
                  </span>
                </div>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
