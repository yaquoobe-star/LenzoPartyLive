import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import {
  LatencyStatus,
  liveAndRoomService,
  PingMeasurement,
} from '../../services/liveAndRoomService';

export interface PingLatencyIndicatorProps {
  /** Periodic ping polling interval in milliseconds while mounted (default 8000ms). */
  intervalMs?: number;
  className?: string;
}

interface QualityPresentation {
  label: string;
  activeBars: 0 | 1 | 2 | 3;
  iconColorClass: string;
  buttonToneClass: string;
  labelToneClass: string;
}

function getQualityPresentation(
  ping: PingMeasurement | null
): QualityPresentation {
  if (!ping) {
    return {
      label: 'Checking',
      activeBars: 0,
      iconColorClass: 'text-white/65',
      buttonToneClass: 'text-white/80 border-white/15 bg-black/55 hover:bg-black/75',
      labelToneClass: 'text-white/75',
    };
  }

  const status: LatencyStatus = ping.status;
  switch (status) {
    case 'good':
      return {
        label: 'Good',
        activeBars: 3,
        iconColorClass: 'text-emerald-400',
        buttonToneClass: 'text-emerald-300 border-emerald-400/35 bg-black/60 hover:bg-black/75',
        labelToneClass: 'text-emerald-300',
      };
    case 'moderate':
      return {
        label: 'Fair',
        activeBars: 2,
        iconColorClass: 'text-amber-400',
        buttonToneClass: 'text-amber-300 border-amber-400/40 bg-amber-950/65 hover:bg-amber-950/80',
        labelToneClass: 'text-amber-300',
      };
    case 'high':
      return {
        label: 'Poor',
        activeBars: 1,
        iconColorClass: 'text-rose-400',
        buttonToneClass: 'text-rose-300 border-rose-400/45 bg-rose-950/75 hover:bg-rose-950/90',
        labelToneClass: 'text-rose-300',
      };
    case 'offline':
    default:
      return {
        label: 'Offline',
        activeBars: 0,
        iconColorClass: 'text-rose-400',
        buttonToneClass: 'text-rose-300 border-rose-500/50 bg-rose-950/80 hover:bg-rose-950/95',
        labelToneClass: 'text-rose-400',
      };
  }
}

const SignalBarsIcon: React.FC<{
  activeBars: 0 | 1 | 2 | 3;
  colorClass: string;
  isProbing?: boolean;
}> = ({ activeBars, colorClass, isProbing }) => (
  <svg
    viewBox="0 0 14 12"
    fill="none"
    aria-hidden="true"
    className={`w-3.5 h-3 shrink-0 transition-opacity duration-150 ${
      isProbing ? 'opacity-65' : 'opacity-100'
    }`}
  >
    <rect
      x="1"
      y="7.5"
      width="2.6"
      height="3.5"
      rx="0.9"
      className={activeBars >= 1 ? `fill-current ${colorClass}` : 'fill-white/25'}
    />
    <rect
      x="5.7"
      y="4.5"
      width="2.6"
      height="6.5"
      rx="0.9"
      className={activeBars >= 2 ? `fill-current ${colorClass}` : 'fill-white/25'}
    />
    <rect
      x="10.4"
      y="1"
      width="2.6"
      height="10"
      rx="0.9"
      className={activeBars >= 3 ? `fill-current ${colorClass}` : 'fill-white/25'}
    />
  </svg>
);

/**
 * Header connection quality & live RTT latency indicator powered by `liveAndRoomService`.
 * Displays a color-coded signal icon (green/yellow/red) and live ping in ms, with an
 * expandable diagnostics popover on tap.
 */
export const PingLatencyIndicator: React.FC<PingLatencyIndicatorProps> = ({
  intervalMs = 8000,
  className = '',
}) => {
  const [ping, setPing] = useState<PingMeasurement | null>(() =>
    liveAndRoomService.getLastPing()
  );
  const [isProbing, setIsProbing] = useState(false);
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const unsubscribe = liveAndRoomService.subscribeLatency((measurement) => {
      setPing(measurement);
    });
    const stopMonitor = liveAndRoomService.startPingMonitor(intervalMs);
    return () => {
      unsubscribe();
      stopMonitor();
    };
  }, [intervalMs]);

  useEffect(() => {
    if (!isPopoverOpen) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        event.target instanceof Node &&
        !containerRef.current.contains(event.target)
      ) {
        setIsPopoverOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsPopoverOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isPopoverOpen]);

  const runProbe = async () => {
    if (isProbing) return;
    setIsProbing(true);
    try {
      const latest = await liveAndRoomService.ping({ logToConsole: true });
      setPing(latest);
    } finally {
      setIsProbing(false);
    }
  };

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextOpen = !isPopoverOpen;
    setIsPopoverOpen(nextOpen);
    if (nextOpen) {
      void runProbe();
    }
  };

  const quality = getQualityPresentation(ping);
  const isOffline = ping?.status === 'offline';
  const rttDisplay =
    ping === null
      ? '--'
      : ping.rttMs !== null
        ? `${ping.rttMs}ms`
        : 'OFF';

  const ariaSummary = ping
    ? `Connection ${quality.label}: ${
        ping.rttMs !== null ? `${ping.rttMs}ms` : 'Offline'
      } via ${ping.transport.toUpperCase()}${
        ping.avgRttMs !== null ? `, average ${ping.avgRttMs}ms` : ''
      }${ping.jitterMs !== null ? `, jitter ${ping.jitterMs}ms` : ''}`
    : 'Checking connection quality';

  return (
    <div ref={containerRef} className={`relative shrink-0 ${className}`}>
      <button
        type="button"
        onClick={handleToggle}
        title={ariaSummary}
        aria-label={ariaSummary}
        aria-expanded={isPopoverOpen}
        className={`flex items-center gap-1.5 px-2 h-7 sm:h-8 rounded-full border backdrop-blur-md text-[10px] sm:text-[11px] font-mono font-bold tabular-nums whitespace-nowrap shrink-0 transition-colors duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 ${quality.buttonToneClass}`}
      >
        {isOffline ? (
          <WifiOff
            className={`w-3.5 h-3.5 shrink-0 ${quality.iconColorClass}`}
            aria-hidden="true"
          />
        ) : (
          <SignalBarsIcon
            activeBars={quality.activeBars}
            colorClass={quality.iconColorClass}
            isProbing={isProbing}
          />
        )}
        <span className="leading-none tracking-tight">{rttDisplay}</span>
      </button>

      {isPopoverOpen && (
        <div
          role="dialog"
          aria-label="Connection Quality Details"
          onClick={(e) => e.stopPropagation()}
          className="absolute right-0 top-full mt-1.5 z-50 w-56 p-3 rounded-2xl bg-[#120722]/95 backdrop-blur-xl border border-white/15 shadow-2xl text-left text-xs text-white"
        >
          <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-white/10">
            <div className="flex items-center gap-1.5 min-w-0">
              {isOffline ? (
                <WifiOff className={`w-3.5 h-3.5 shrink-0 ${quality.iconColorClass}`} />
              ) : (
                <SignalBarsIcon
                  activeBars={quality.activeBars}
                  colorClass={quality.iconColorClass}
                  isProbing={isProbing}
                />
              )}
              <span className={`font-bold truncate ${quality.labelToneClass}`}>
                {quality.label} Connection
              </span>
            </div>
            <span className="text-[10px] font-mono uppercase text-white/60 shrink-0">
              {ping?.transport?.toUpperCase() || 'WS'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5 font-mono tabular-nums text-center">
            <div className="bg-white/5 rounded-lg py-1.5 px-1">
              <span className="block text-[9px] text-white/60">RTT</span>
              <span className="font-bold text-[11px] text-white">{rttDisplay}</span>
            </div>
            <div className="bg-white/5 rounded-lg py-1.5 px-1">
              <span className="block text-[9px] text-white/60">AVG</span>
              <span className="font-bold text-[11px] text-white">
                {ping?.avgRttMs != null ? `${ping.avgRttMs}ms` : '--'}
              </span>
            </div>
            <div className="bg-white/5 rounded-lg py-1.5 px-1">
              <span className="block text-[9px] text-white/60">JITTER</span>
              <span className="font-bold text-[11px] text-white">
                {ping?.jitterMs != null ? `${ping.jitterMs}ms` : '--'}
              </span>
            </div>
          </div>

          {(ping?.status === 'high' || ping?.status === 'offline') && (
            <p className="mt-2 text-[11px] leading-snug text-rose-300 font-medium">
              {ping.status === 'offline'
                ? 'Server unreachable. Reconnecting automatically.'
                : 'High latency (>300ms) may slow gift delivery.'}
            </p>
          )}

          <div className="mt-2.5 pt-2 border-t border-white/10 flex items-center justify-between gap-2">
            <span className="text-[10px] text-white/55 font-mono">lenzoPing()</span>
            <button
              type="button"
              onClick={() => void runProbe()}
              disabled={isProbing}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-50 text-[11px] font-semibold text-white whitespace-nowrap transition-colors"
            >
              <RefreshCw className={`w-3 h-3 ${isProbing ? 'animate-spin' : ''}`} />
              <span>{isProbing ? 'Testing' : 'Test Ping'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
