import React, { useEffect } from 'react';
import { Crown, ShieldCheck, Sparkles } from 'lucide-react';

export interface JoinEntryEvent {
  id: string;
  userId: string;
  userName: string;
  userAvatar: string;
  userLevel: number;
  vipLevel?: number;
  isModerator?: boolean;
  isHost?: boolean;
  timestamp: number;
}

interface PartyJoinEntryBannerProps {
  currentEntry: JoinEntryEvent | null;
  onComplete: (id: string) => void;
}

export const PartyJoinEntryBanner: React.FC<PartyJoinEntryBannerProps> = ({
  currentEntry,
  onComplete,
}) => {
  useEffect(() => {
    if (!currentEntry) return;
    const timer = window.setTimeout(() => {
      onComplete(currentEntry.id);
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [currentEntry, onComplete]);

  if (!currentEntry) return null;

  const isVip = (currentEntry.vipLevel || 0) > 0;
  const isMod = Boolean(currentEntry.isModerator);
  const isHost = Boolean(currentEntry.isHost);

  const ribbonStyle = isHost
    ? 'from-amber-500/85 via-yellow-500/75 to-orange-500/55 border-amber-300/60 shadow-[0_6px_24px_rgba(245,158,11,0.45)]'
    : isVip
    ? 'from-fuchsia-600/85 via-amber-500/80 to-pink-500/55 border-amber-300/65 shadow-[0_6px_26px_rgba(236,72,153,0.48)]'
    : isMod
    ? 'from-cyan-600/85 via-sky-500/75 to-indigo-500/55 border-cyan-300/60 shadow-[0_6px_24px_rgba(6,182,212,0.45)]'
    : 'from-violet-600/80 via-fuchsia-600/65 to-indigo-600/45 border-white/30 shadow-[0_6px_20px_rgba(139,92,246,0.35)]';

  return (
    <div
      key={currentEntry.id}
      data-testid="party-join-entry-banner"
      className="pointer-events-none px-3 pt-1 pb-0.5 z-30 flex justify-start"
    >
      <div
        className={`inline-flex items-center gap-2 max-w-[92%] pl-1.5 pr-3.5 py-1 rounded-full bg-gradient-to-r ${ribbonStyle} border backdrop-blur-md animate-[slideInLeft_0.35s_cubic-bezier(0.22,1,0.36,1)_forwards]`}
      >
        <div className="relative shrink-0">
          <img
            src={currentEntry.userAvatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(currentEntry.userName)}`}
            alt={currentEntry.userName}
            className="w-7 h-7 rounded-full object-cover border border-white/70 bg-black/30"
          />
          {isVip && (
            <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-amber-400 text-black flex items-center justify-center shadow">
              <Crown className="w-2 h-2 fill-current" />
            </span>
          )}
        </div>

        <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
          <span className="px-1.5 py-0.5 rounded-full bg-black/45 border border-white/20 text-[9px] font-black text-cyan-200 leading-none shrink-0">
            LV.{currentEntry.userLevel || 1}
          </span>

          {isVip && (
            <span className="px-1.5 py-0.5 rounded-full bg-gradient-to-r from-amber-300 to-yellow-400 text-black text-[9px] font-black leading-none shrink-0 flex items-center gap-0.5">
              <Crown className="w-2.5 h-2.5 fill-current" />
              VIP {currentEntry.vipLevel}
            </span>
          )}

          {isMod && (
            <span className="px-1.5 py-0.5 rounded-full bg-cyan-400/95 text-slate-950 text-[9px] font-black leading-none shrink-0 flex items-center gap-0.5">
              <ShieldCheck className="w-2.5 h-2.5" />
              MOD
            </span>
          )}

          <span className="text-[11px] font-black text-white truncate max-w-[130px] drop-shadow">
            {currentEntry.userName}
          </span>

          <span className="text-[10px] font-semibold text-white/90 whitespace-nowrap flex items-center gap-1">
            joined the room.
            <Sparkles className="w-3 h-3 text-amber-200 shrink-0" />
          </span>
        </div>
      </div>

      <style>{`
        @keyframes slideInLeft {
          0% { opacity: 0; transform: translateX(-28px) scale(0.95); }
          100% { opacity: 1; transform: translateX(0) scale(1); }
        }
      `}</style>
    </div>
  );
};
