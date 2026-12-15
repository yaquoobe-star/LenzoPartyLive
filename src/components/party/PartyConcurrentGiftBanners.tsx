import React from 'react';
import { Flame, Sparkles } from 'lucide-react';

export interface ActivePartyGiftComboBanner {
  /** Independent stream key: senderId:recipientKey:giftId:comboGroupId */
  streamKey: string;
  eventId: string;
  comboGroupId: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  recipientLabel: string;
  giftId: string;
  giftName: string;
  giftIcon?: string;
  giftThumbnailUrl?: string;
  quantity: number;
  comboCount: number;
  totalGiftsInCombo: number;
  totalCoinsInCombo: number;
  pulseKey: number;
  updatedAt: number;
  expiresAt: number;
}

interface PartyConcurrentGiftBannersProps {
  banners: ActivePartyGiftComboBanner[];
  maxVisible?: number;
}

function getInitial(name?: string): string {
  return (name || 'U').trim().charAt(0).toUpperCase() || 'U';
}

/**
 * Concurrent Multi-Sender Gift Combo Stack
 *
 * Renders up to 6+ simultaneous independent gift combo banners side-by-side in a
 * lightweight vertical stack so 6 different senders gifting 6 different recipients
 * NEVER overwrite or drop one another. Each sender+recipient+gift+comboGroupId stream
 * owns its own independent live combo counter and expiration lifecycle.
 */
export const PartyConcurrentGiftBanners: React.FC<PartyConcurrentGiftBannersProps> = React.memo(
  ({ banners, maxVisible = 6 }) => {
    if (!banners || banners.length === 0) return null;

    const visible = banners.slice(0, maxVisible);
    const overflowCount = Math.max(0, banners.length - visible.length);

    return (
      <div
        data-testid="party-concurrent-gift-stack"
        className="pointer-events-none shrink-0 flex flex-col gap-1.5 w-full"
        aria-live="polite"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 w-full">
          {visible.map((item) => {
            const isHighValue = item.totalCoinsInCombo >= 1000;
            return (
              <div
                key={item.streamKey}
                data-testid="party-gift-combo-banner"
                data-combo-stream={item.streamKey}
                data-combo-count={item.comboCount}
                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-2xl border backdrop-blur-md shadow-lg transition-transform duration-150 ${
                  isHighValue
                    ? 'bg-gradient-to-r from-[#2D0E52]/88 via-[#5A1268]/84 to-[#8A1B61]/80 border-amber-300/50 shadow-fuchsia-900/40'
                    : 'bg-gradient-to-r from-[#1D0B3A]/86 via-[#3A125C]/80 to-[#63185A]/76 border-pink-300/35 shadow-black/40'
                }`}
              >
                {/* Sender Avatar */}
                <div className="relative w-7 h-7 rounded-full overflow-hidden shrink-0 ring-1 ring-amber-300/75 bg-gradient-to-br from-[#8B20FF] to-[#FA26A0] flex items-center justify-center">
                  {item.senderAvatar ? (
                    <img
                      src={item.senderAvatar}
                      alt={item.senderName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-[11px] font-black text-white">
                      {getInitial(item.senderName)}
                    </span>
                  )}
                </div>

                {/* Sender -> Recipient + Gift Name */}
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="flex items-center gap-1 min-w-0 text-[11px]">
                    <span className="font-extrabold text-white truncate max-w-[46%]">
                      {item.senderName}
                    </span>
                    <span className="text-pink-200/75 shrink-0">→</span>
                    <span className="font-bold text-amber-200 truncate">
                      {item.recipientLabel}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 text-[10px] text-purple-100/90 truncate">
                    <Sparkles className="w-2.5 h-2.5 text-amber-300 shrink-0" />
                    <span className="truncate font-semibold">
                      {item.quantity > 1 ? `${item.quantity}× ` : ''}
                      {item.giftName}
                    </span>
                  </div>
                </div>

                {/* Gift Thumbnail / Icon */}
                <div className="w-7 h-7 rounded-xl bg-black/30 border border-white/15 flex items-center justify-center shrink-0 overflow-hidden">
                  {item.giftThumbnailUrl ? (
                    <img
                      src={item.giftThumbnailUrl}
                      alt={item.giftName}
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 object-contain"
                    />
                  ) : (
                    <span className="text-sm leading-none">{item.giftIcon || '🎁'}</span>
                  )}
                </div>

                {/* Independent Live Combo Counter */}
                <div
                  key={`${item.streamKey}-p-${item.pulseKey}`}
                  className="shrink-0 flex items-center gap-0.5 px-2 py-0.5 rounded-xl bg-gradient-to-r from-amber-400 via-pink-500 to-fuchsia-600 text-white shadow-md shadow-pink-500/35 animate-bounce-once"
                >
                  <Flame className="w-3 h-3 text-[#FFE87C] fill-[#FFE87C] shrink-0" />
                  <span className="text-[11px] font-black font-mono tabular-nums tracking-tight leading-none">
                    ×{item.comboCount}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {overflowCount > 0 && (
          <div className="self-end px-2 py-0.5 rounded-full bg-black/50 border border-white/15 text-[10px] font-bold text-amber-200">
            +{overflowCount} more live gift{overflowCount === 1 ? '' : 's'}
          </div>
        )}
      </div>
    );
  }
);

PartyConcurrentGiftBanners.displayName = 'PartyConcurrentGiftBanners';
