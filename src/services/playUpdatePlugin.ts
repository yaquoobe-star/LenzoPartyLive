import { Capacitor, registerPlugin } from '@capacitor/core';
import { CENTRAL_RELEASE_CONFIG } from '../shared/versionConfig';

export interface PlayStoreUpdateCheckResult {
  updateAvailable: boolean;
  checkedViaPlayCore: boolean;
  updateAvailability?: number;
  availableVersionCode?: number;
  currentVersionCode?: number;
  currentVersionName?: string;
  immediateAllowed?: boolean;
  playStoreUrl?: string;
  error?: string;
}

export interface PlayUpdatePluginInterface {
  checkPlayStoreUpdate(): Promise<PlayStoreUpdateCheckResult>;
  openPlayStore(options?: { fallbackUrl?: string }): Promise<{ opened: boolean; target?: string }>;
}

export const PlayUpdate = registerPlugin<PlayUpdatePluginInterface>('PlayUpdate');

export async function checkLiveGooglePlayUpdate(): Promise<PlayStoreUpdateCheckResult | null> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return null;
  }
  try {
    return await PlayUpdate.checkPlayStoreUpdate();
  } catch {
    return null;
  }
}

export async function openPlayStoreForAppUpdate(fallbackUrl?: string): Promise<void> {
  const safeUrl =
    fallbackUrl && (fallbackUrl.startsWith('https://') || fallbackUrl.startsWith('market://'))
      ? fallbackUrl
      : CENTRAL_RELEASE_CONFIG.playStoreUrl ||
        'https://play.google.com/store/apps/details?id=com.lenzoparty.app';

  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    try {
      await PlayUpdate.openPlayStore({ fallbackUrl: safeUrl });
      return;
    } catch {
      // Fall through to standard navigation
    }
  }

  if (typeof window !== 'undefined') {
    window.location.href = safeUrl;
  }
}
