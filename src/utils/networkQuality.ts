/**
 * Lenzo Party — Adaptive Network Quality & Low-Internet Detector
 *
 * Inspects Navigator Network Information API (supported on Android WebView / Chrome)
 * to automatically adapt voice encoding, asset preloading, WebSocket telemetry cadence,
 * and API timeouts so the app works smoothly and conserves data on 2G/3G/weak mobile networks.
 */

export type EffectiveNetworkTier = 'fast' | 'medium' | 'low' | 'very-low';

interface NetworkInformationLike {
  effectiveType?: string;
  saveData?: boolean;
  downlink?: number;
  rtt?: number;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

function getConnectionInfo(): NetworkInformationLike | null {
  if (typeof navigator === 'undefined') return null;
  const navAny = navigator as Navigator & {
    connection?: NetworkInformationLike;
    mozConnection?: NetworkInformationLike;
    webkitConnection?: NetworkInformationLike;
  };
  return navAny.connection || navAny.mozConnection || navAny.webkitConnection || null;
}

export function getEffectiveNetworkTier(): EffectiveNetworkTier {
  const conn = getConnectionInfo();
  if (!conn) return 'fast';

  const effectiveType = String(conn.effectiveType || '').toLowerCase();
  const downlink = typeof conn.downlink === 'number' && conn.downlink > 0 ? conn.downlink : null;
  const rtt = typeof conn.rtt === 'number' && conn.rtt > 0 ? conn.rtt : null;

  if (
    conn.saveData === true ||
    effectiveType === 'slow-2g' ||
    effectiveType === '2g' ||
    (downlink !== null && downlink < 0.45) ||
    (rtt !== null && rtt >= 650)
  ) {
    return 'very-low';
  }

  if (
    effectiveType === '3g' ||
    (downlink !== null && downlink < 1.5) ||
    (rtt !== null && rtt >= 320)
  ) {
    return 'low';
  }

  if ((downlink !== null && downlink < 4) || (rtt !== null && rtt >= 180)) {
    return 'medium';
  }

  return 'fast';
}

export function isLowBandwidthNetwork(): boolean {
  const tier = getEffectiveNetworkTier();
  return tier === 'low' || tier === 'very-low';
}

export function isVeryLowBandwidthNetwork(): boolean {
  return getEffectiveNetworkTier() === 'very-low';
}

/**
 * Scales HTTP request timeouts gracefully on slower mobile networks so users on
 * 2G/3G do not encounter premature abort errors while joining rooms or sending actions.
 */
export function getAdaptiveHttpTimeoutMs(baseTimeoutMs: number): number {
  const tier = getEffectiveNetworkTier();
  if (tier === 'very-low') return Math.min(35_000, Math.round(baseTimeoutMs * 2.1));
  if (tier === 'low') return Math.min(28_000, Math.round(baseTimeoutMs * 1.55));
  return baseTimeoutMs;
}

export function subscribeNetworkProfileChange(callback: (tier: EffectiveNetworkTier) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const conn = getConnectionInfo();
  const handler = () => callback(getEffectiveNetworkTier());

  window.addEventListener('online', handler);
  conn?.addEventListener?.('change', handler);

  return () => {
    window.removeEventListener('online', handler);
    conn?.removeEventListener?.('change', handler);
  };
}
