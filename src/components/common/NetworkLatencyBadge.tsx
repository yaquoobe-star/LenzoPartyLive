import React, { useEffect, useState } from 'react';
import { Wifi, WifiOff } from 'lucide-react';
import { liveAndRoomService, PingMeasurement } from '../../services/liveAndRoomService';

interface NetworkLatencyBadgeProps {
  /** Polling interval in milliseconds while mounted (default 8000ms) */
  intervalMs?: number;
  className?: string;
}

/**
 * Compact live backend round-trip latency (RTT) indicator powered by `liveAndRoomService.ping()`.
 * Tap to run an immediate latency probe and print diagnostics to the developer console.
 */
export const NetworkLatencyBadge: React.FC<NetworkLatencyBadgeProps> = ({
  intervalMs = 8000,
  className = '',
}) => {
  const [ping, setPing] = useState<PingMeasurement | null>(() => liveAndRoomService.getLastPing());
  const [isProbing, setIsProbing] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  useEffect(() => {
    const unsub = liveAndRoomService.subscribeLatency((measurement) => {
      setPing(measurement);
    });
    const stopMonitor = liveAndRoomService.startPingMonitor(intervalMs);
    return () => {
      unsub();
      stopMonitor();
    };
  }, [intervalMs]);

  const handleManualPing = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setShowDetails((prev) => !prev);
    if (isProbing) return;
    setIsProbing(true);
    try {
      const latest = await liveAndRoomService.ping({ logToConsole: true });
      setPing(latest);
    } finally {
      setIsProbing(false);
    }
  };

  const status = ping?.status ?? 'good';
  const rttText =
    ping === null ? '--' : ping.rttMs !== null ? `${ping.rttMs}ms` : 'ERR';

  const statusStyle =
    status === 'offline'
      ? 'text-rose-400 border-rose-500/40 bg-rose-950/75'
      : status === 'high'
        ? 'text-rose-300 border-rose-400/40 bg-rose-950/70'
        : status === 'moderate'
          ? 'text-amber-300 border-amber-400/35 bg-amber-950/65'
          : 'text-emerald-300 border-emerald-400/30 bg-[#140B26]/85';

  const dotStyle =
    status === 'offline' || status === 'high'
      ? 'bg-rose-400'
      : status === 'moderate'
        ? 'bg-amber-400'
        : 'bg-emerald-400';

  const tooltipText = ping
    ? `Backend RTT: ${ping.rttMs !== null ? `${ping.rttMs}ms` : 'Offline'} (${ping.transport.toUpperCase()})${
        ping.avgRttMs !== null ? ` • Avg: ${ping.avgRttMs}ms` : ''
      }${ping.jitterMs !== null ? ` • Jitter: ${ping.jitterMs}ms` : ''}${
        status === 'high' || status === 'offline' ? ' — High latency may delay gifts' : ''
      }`
    : 'Measuring backend round-trip latency...';

  return (
    <div className={`relative shrink-0 ${className}`}>
      <button
        type="button"
        onClick={handleManualPing}
        title={tooltipText}
        aria-label={tooltipText}
        className={`flex items-center gap-1 px-1.5 sm:px-2 h-7 sm:h-8 rounded-full border backdrop-blur-md text-[10px] font-mono font-bold transition-all active:scale-95 ${statusStyle}`}
      >
        {status === 'offline' ? (
          <WifiOff className="w-3 h-3 shrink-0" />
        ) : (
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotStyle} ${isProbing ? 'animate-ping' : ''}`} />
        )}
        <span className="leading-none tracking-tight">{rttText}</span>
      </button>

      {showDetails && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setShowDetails(false);
          }}
          className="absolute right-0 top-full mt-1.5 z-50 w-52 p-2.5 rounded-2xl bg-[#120722]/95 backdrop-blur-xl border border-white/15 shadow-2xl text-left text-[11px] text-white"
        >
          <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-white/10">
            <span className="flex items-center gap-1.5 font-bold text-white">
              <Wifi className="w-3.5 h-3.5 text-cyan-300" />
              Server Latency
            </span>
            <span className="text-[10px] font-mono uppercase text-[#B9AECF]">
              {ping?.transport?.toUpperCase() || 'WS'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5 font-mono text-center">
            <div className="bg-white/5 rounded-lg py-1 px-1">
              <span className="block text-[9px] text-[#B9AECF]">RTT</span>
              <span className="font-bold text-white">{rttText}</span>
            </div>
            <div className="bg-white/5 rounded-lg py-1 px-1">
              <span className="block text-[9px] text-[#B9AECF]">AVG</span>
              <span className="font-bold text-white">
                {ping?.avgRttMs != null ? `${ping.avgRttMs}ms` : '--'}
              </span>
            </div>
            <div className="bg-white/5 rounded-lg py-1 px-1">
              <span className="block text-[9px] text-[#B9AECF]">JITTER</span>
              <span className="font-bold text-white">
                {ping?.jitterMs != null ? `${ping.jitterMs}ms` : '--'}
              </span>
            </div>
          </div>

          {(status === 'high' || status === 'offline') && (
            <p className="mt-2 text-[10px] leading-snug text-rose-300 font-semibold">
              {status === 'offline'
                ? 'Backend unreachable — gifts will sync once reconnected.'
                : 'High latency (>300ms) may cause gift delivery delays.'}
            </p>
          )}
          <p className="mt-1.5 text-[9px] text-[#B9AECF]/80">
            Tap to re-ping • Console: <span className="font-mono text-cyan-300">lenzoPing()</span>
          </p>
        </div>
      )}
    </div>
  );
};
