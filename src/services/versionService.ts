import { Capacitor } from '@capacitor/core';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { apiFetch } from '../utils/apiConfig';
import { NativeGoogleAuth } from './nativeGoogleAuthPlugin';
import { checkLiveGooglePlayUpdate } from './playUpdatePlugin';
import {
  CENTRAL_RELEASE_CONFIG,
  ClientPlatform,
  ReleaseHistoryEntry,
  VERSION_MESSAGES,
  VersionCheckEvaluation,
  VersionPolicySnapshot,
  evaluateVersionCompatibility,
  getDefaultVersionPolicy,
} from '../shared/versionConfig';

export interface RuntimeClientVersionInfo {
  platform: ClientPlatform;
  versionName: string;
  versionCode: number | null;
  apiCompatibilityVersion: string;
  roomSchemaVersion: number;
  source: 'native_package_info' | 'central_release_config';
}

export interface BackendVersionCheckResult {
  evaluation: VersionCheckEvaluation;
  backendReachable: boolean;
  policySource: string;
  releaseHistory: ReleaseHistoryEntry[];
  errorMessage?: string;
}

let cachedRuntimeInfo: RuntimeClientVersionInfo | null = null;

/**
 * Detect the authoritative installed version of the running app:
 * - On Capacitor Android: queries native PackageManager (versionName + versionCode), falling back to central config.
 * - On Web: uses centralized webVersion (checked strictly separately from Android versionCode).
 */
export async function getRuntimeClientVersion(): Promise<RuntimeClientVersionInfo> {
  if (cachedRuntimeInfo) return cachedRuntimeInfo;

  const isNative = Capacitor.isNativePlatform();
  if (isNative) {
    try {
      if (typeof NativeGoogleAuth?.getSigningDiagnostics === 'function') {
        const diag = await NativeGoogleAuth.getSigningDiagnostics();
        const nativeCode = Number(diag?.versionCode);
        const nativeName = typeof diag?.versionName === 'string' ? diag.versionName.trim() : '';
        if (nativeName && Number.isInteger(nativeCode) && nativeCode > 0) {
          cachedRuntimeInfo = {
            platform: 'android',
            versionName: nativeName,
            versionCode: nativeCode,
            apiCompatibilityVersion: CENTRAL_RELEASE_CONFIG.apiCompatibilityVersion,
            roomSchemaVersion: CENTRAL_RELEASE_CONFIG.roomSchemaVersion,
            source: 'native_package_info',
          };
          return cachedRuntimeInfo;
        }
      }
    } catch {
      // Fallback safely to centralized release config
    }

    cachedRuntimeInfo = {
      platform: 'android',
      versionName: CENTRAL_RELEASE_CONFIG.versionName,
      versionCode: CENTRAL_RELEASE_CONFIG.versionCode,
      apiCompatibilityVersion: CENTRAL_RELEASE_CONFIG.apiCompatibilityVersion,
      roomSchemaVersion: CENTRAL_RELEASE_CONFIG.roomSchemaVersion,
      source: 'central_release_config',
    };
    return cachedRuntimeInfo;
  }

  cachedRuntimeInfo = {
    platform: 'web',
    versionName: CENTRAL_RELEASE_CONFIG.webVersion,
    versionCode: null,
    apiCompatibilityVersion: CENTRAL_RELEASE_CONFIG.apiCompatibilityVersion,
    roomSchemaVersion: CENTRAL_RELEASE_CONFIG.roomSchemaVersion,
    source: 'central_release_config',
  };
  return cachedRuntimeInfo;
}

/**
 * Synchronous label helper for UI displays (e.g., Settings -> About).
 */
export function getDisplayVersionLabel(runtimeInfo?: RuntimeClientVersionInfo | null): string {
  const isNative = runtimeInfo ? runtimeInfo.platform === 'android' : Capacitor.isNativePlatform();
  if (isNative) {
    const vn = runtimeInfo?.versionName || CENTRAL_RELEASE_CONFIG.versionName;
    const vc = runtimeInfo?.versionCode || CENTRAL_RELEASE_CONFIG.versionCode;
    return `v${vn} (Build ${vc})`;
  }
  const webVer = runtimeInfo?.versionName || CENTRAL_RELEASE_CONFIG.webVersion;
  return `v${webVer} (Web · Build ${CENTRAL_RELEASE_CONFIG.versionCode})`;
}

/**
 * Query the authoritative backend `/api/version` endpoint (with Firestore fallback if backend is temporarily unreachable).
 *
 * CRITICAL SAFETY GUARANTEES:
 * - Never displays a false version mismatch if the backend is temporarily unavailable.
 * - Never creates an endless update loop.
 * - Never blocks forward-compatible (newer) APK or Web builds.
 */
export async function checkBackendVersionCompatibility(): Promise<BackendVersionCheckResult> {
  const client = await getRuntimeClientVersion();
  const params = new URLSearchParams({
    platform: client.platform,
    versionName: client.versionName,
  });
  if (client.platform === 'android' && client.versionCode !== null) {
    params.set('versionCode', String(client.versionCode));
  }

  // On Android, query Google Play Store directly (AppUpdateManager) in parallel with /api/version.
  // The exact moment a new release goes live on Google Play Store, Play Core reports UPDATE_AVAILABLE
  // with availableVersionCode > installedVersionCode, automatically activating the blocking Update App gate.
  const playCheckPromise =
    client.platform === 'android' ? checkLiveGooglePlayUpdate() : Promise.resolve(null);

  let backendResult: BackendVersionCheckResult | null = null;
  try {
    const resp = await apiFetch(`/api/version?${params.toString()}`, {
      method: 'GET',
      cache: 'no-store',
      skipAuth: true,
      timeoutMs: 6500,
    });

    if (resp.ok) {
      const data = await resp.json();
      if (data && typeof data === 'object' && typeof data.status === 'string') {
        const evaluation: VersionCheckEvaluation = {
          platform: data.platform === 'android' ? 'android' : 'web',
          status: data.status,
          compatible: Boolean(data.compatible),
          updateRecommended: Boolean(data.updateRecommended),
          updateMandatory: Boolean(data.updateMandatory),
          message: String(data.message || VERSION_MESSAGES.UP_TO_DATE),
          clientVersionName: client.versionName,
          clientVersionCode: client.versionCode,
          latestVersionName: String(data.latestVersionName || CENTRAL_RELEASE_CONFIG.versionName),
          latestVersionCode: Number(data.latestVersionCode || CENTRAL_RELEASE_CONFIG.versionCode),
          minSupportedVersionName: String(data.minSupportedVersionName || CENTRAL_RELEASE_CONFIG.minSupportedVersion),
          minSupportedVersionCode: Number(data.minSupportedVersionCode || CENTRAL_RELEASE_CONFIG.minSupportedVersionCode),
          latestWebVersion: String(data.latestWebVersion || CENTRAL_RELEASE_CONFIG.webVersion),
          minSupportedWebVersion: String(data.minSupportedWebVersion || CENTRAL_RELEASE_CONFIG.minSupportedWebVersion),
          releaseChannel: String(data.releaseChannel || CENTRAL_RELEASE_CONFIG.releaseChannel),
          apiCompatibilityVersion: String(data.apiCompatibilityVersion || CENTRAL_RELEASE_CONFIG.apiCompatibilityVersion),
          roomSchemaVersion: Number(data.roomSchemaVersion || CENTRAL_RELEASE_CONFIG.roomSchemaVersion),
          playStoreUrl: String(data.playStoreUrl || CENTRAL_RELEASE_CONFIG.playStoreUrl),
          releaseDate: String(data.releaseDate || CENTRAL_RELEASE_CONFIG.releaseDate),
        };
        backendResult = {
          evaluation,
          backendReachable: true,
          policySource: String(data.policySource || 'backend'),
          releaseHistory: Array.isArray(data.releaseHistory)
            ? data.releaseHistory
            : CENTRAL_RELEASE_CONFIG.releaseHistory,
        };
      }
    }
  } catch {
    // Fall through to live Play Core / Firestore fallback
  }

  const playCheck = await playCheckPromise;
  const installedCode =
    (typeof playCheck?.currentVersionCode === 'number' && playCheck.currentVersionCode > 0
      ? playCheck.currentVersionCode
      : client.versionCode) || CENTRAL_RELEASE_CONFIG.versionCode;
  const installedName =
    (playCheck?.currentVersionName && playCheck.currentVersionName.trim()) || client.versionName;

  // Authoritative Live Google Play Store detection: if Google Play has a newer live build,
  // immediately block app usage with the "Update App" screen until the user updates from Google Play.
  if (
    client.platform === 'android' &&
    playCheck?.checkedViaPlayCore &&
    playCheck.updateAvailable &&
    typeof playCheck.availableVersionCode === 'number' &&
    playCheck.availableVersionCode > installedCode
  ) {
    const baseEval = backendResult?.evaluation;
    const basePolicy = getDefaultVersionPolicy();
    const latestCode = Math.max(
      playCheck.availableVersionCode,
      baseEval?.latestVersionCode || 0
    );
    const latestName =
      baseEval && baseEval.latestVersionCode >= playCheck.availableVersionCode
        ? baseEval.latestVersionName
        : basePolicy.latestVersionName;
    return {
      evaluation: {
        platform: 'android',
        status: 'mandatory_update',
        compatible: false,
        updateRecommended: true,
        updateMandatory: true,
        message:
          'A new update of Lenzo Party is now live on Google Play Store. Please update the app to continue.',
        clientVersionName: installedName,
        clientVersionCode: installedCode,
        latestVersionName: latestName,
        latestVersionCode: latestCode,
        minSupportedVersionName: latestName,
        minSupportedVersionCode: latestCode,
        latestWebVersion: baseEval?.latestWebVersion || basePolicy.latestWebVersion,
        minSupportedWebVersion: baseEval?.minSupportedWebVersion || basePolicy.minSupportedWebVersion,
        releaseChannel: baseEval?.releaseChannel || basePolicy.releaseChannel,
        apiCompatibilityVersion: baseEval?.apiCompatibilityVersion || basePolicy.apiCompatibilityVersion,
        roomSchemaVersion: baseEval?.roomSchemaVersion || basePolicy.roomSchemaVersion,
        playStoreUrl:
          playCheck.playStoreUrl || baseEval?.playStoreUrl || basePolicy.playStoreUrl,
        releaseDate: baseEval?.releaseDate || basePolicy.releaseDate,
      },
      backendReachable: Boolean(backendResult?.backendReachable),
      policySource: 'google_play_live',
      releaseHistory: backendResult?.releaseHistory || CENTRAL_RELEASE_CONFIG.releaseHistory,
    };
  }

  if (backendResult) {
    return backendResult;
  }

  // Fallback: check Firestore /app_settings/global if signed in (never blocks on network errors)
  try {
    const snap = await getDoc(doc(db, 'app_settings', 'global'));
    if (snap.exists()) {
      const data = snap.data() as Record<string, any>;
      const base = getDefaultVersionPolicy();
      const fsPolicy: VersionPolicySnapshot = {
        ...base,
        latestVersionName:
          typeof data.latestAndroidVersionName === 'string' && data.latestAndroidVersionName.trim()
            ? data.latestAndroidVersionName.trim()
            : base.latestVersionName,
        latestVersionCode:
          typeof data.latestAndroidVersionCode === 'number' && data.latestAndroidVersionCode > 0
            ? Math.floor(data.latestAndroidVersionCode)
            : base.latestVersionCode,
        minSupportedVersionName:
          typeof data.minSupportedAndroidVersionName === 'string' && data.minSupportedAndroidVersionName.trim()
            ? data.minSupportedAndroidVersionName.trim()
            : typeof data.minAppVersion === 'string' && data.minAppVersion.trim()
            ? data.minAppVersion.trim()
            : base.minSupportedVersionName,
        minSupportedVersionCode:
          typeof data.minSupportedAndroidVersionCode === 'number' && data.minSupportedAndroidVersionCode > 0
            ? Math.floor(data.minSupportedAndroidVersionCode)
            : base.minSupportedVersionCode,
        latestWebVersion:
          typeof data.latestWebVersion === 'string' && data.latestWebVersion.trim()
            ? data.latestWebVersion.trim()
            : base.latestWebVersion,
        minSupportedWebVersion:
          typeof data.minSupportedWebVersion === 'string' && data.minSupportedWebVersion.trim()
            ? data.minSupportedWebVersion.trim()
            : base.minSupportedWebVersion,
        releaseChannel:
          typeof data.releaseChannel === 'string' && data.releaseChannel.trim()
            ? data.releaseChannel.trim()
            : base.releaseChannel,
        apiCompatibilityVersion:
          typeof data.apiCompatibilityVersion === 'string' && data.apiCompatibilityVersion.trim()
            ? data.apiCompatibilityVersion.trim()
            : base.apiCompatibilityVersion,
        updateMessage:
          typeof data.updateMessage === 'string' && data.updateMessage.trim()
            ? data.updateMessage.trim()
            : base.updateMessage,
        mandatoryUpdateMessage:
          typeof data.mandatoryUpdateMessage === 'string' && data.mandatoryUpdateMessage.trim()
            ? data.mandatoryUpdateMessage.trim()
            : base.mandatoryUpdateMessage,
        playStoreUrl:
          typeof data.playStoreUrl === 'string' && data.playStoreUrl.trim()
            ? data.playStoreUrl.trim()
            : base.playStoreUrl,
        source: 'firestore',
      };
      const evaluation = evaluateVersionCompatibility({
        platform: client.platform,
        clientVersionName: client.versionName,
        clientVersionCode: client.versionCode,
        policy: fsPolicy,
      });
      return {
        evaluation,
        backendReachable: false,
        policySource: 'firestore_fallback',
        releaseHistory: CENTRAL_RELEASE_CONFIG.releaseHistory,
      };
    }
  } catch {
    // Offline or unauthenticated before login
  }

  // Backend temporarily unreachable: NEVER display a false version mismatch!
  const fallback = getDefaultVersionPolicy();
  return {
    evaluation: {
      platform: client.platform,
      status: 'unavailable',
      compatible: true,
      updateRecommended: false,
      updateMandatory: false,
      message: VERSION_MESSAGES.UNAVAILABLE,
      clientVersionName: client.versionName,
      clientVersionCode: client.versionCode,
      latestVersionName: fallback.latestVersionName,
      latestVersionCode: fallback.latestVersionCode,
      minSupportedVersionName: fallback.minSupportedVersionName,
      minSupportedVersionCode: fallback.minSupportedVersionCode,
      latestWebVersion: fallback.latestWebVersion,
      minSupportedWebVersion: fallback.minSupportedWebVersion,
      releaseChannel: fallback.releaseChannel,
      apiCompatibilityVersion: fallback.apiCompatibilityVersion,
      roomSchemaVersion: fallback.roomSchemaVersion,
      playStoreUrl: fallback.playStoreUrl,
      releaseDate: fallback.releaseDate,
    },
    backendReachable: false,
    policySource: 'unavailable',
    releaseHistory: CENTRAL_RELEASE_CONFIG.releaseHistory,
    errorMessage: VERSION_MESSAGES.UNAVAILABLE,
  };
}

/**
 * Super Admin helper to fetch live backend version policy & release history.
 */
export async function fetchAdminBackendVersionConfig(): Promise<{
  ok: boolean;
  policy?: VersionPolicySnapshot;
  releaseHistory?: ReleaseHistoryEntry[];
  error?: string;
}> {
  try {
    const resp = await apiFetch('/api/admin/version-config', {
      method: 'GET',
      cache: 'no-store',
      timeoutMs: 8000,
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return { ok: false, error: data?.error || `HTTP ${resp.status}` };
    }
    return {
      ok: true,
      policy: data.policy as VersionPolicySnapshot,
      releaseHistory: Array.isArray(data.releaseHistory)
        ? data.releaseHistory
        : CENTRAL_RELEASE_CONFIG.releaseHistory,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || VERSION_MESSAGES.UNAVAILABLE };
  }
}

/**
 * Super Admin helper to push updated production version requirements to the backend API.
 */
export async function updateAdminBackendVersionConfig(
  payload: Partial<VersionPolicySnapshot>
): Promise<{ ok: boolean; policy?: VersionPolicySnapshot; error?: string }> {
  try {
    const resp = await apiFetch('/api/admin/version-config', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 10000,
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return { ok: false, error: data?.error || `HTTP ${resp.status}` };
    }
    return { ok: true, policy: data.policy as VersionPolicySnapshot };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Unable to update backend version policy.' };
  }
}
