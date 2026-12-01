import releaseVersionRaw from '../../release-version.json';

export type ClientPlatform = 'android' | 'web';

export type VersionCompatibilityStatus =
  | 'up_to_date'
  | 'update_available'
  | 'mandatory_update'
  | 'forward_compatible'
  | 'unavailable';

export interface ReleaseHistoryEntry {
  releaseId: string;
  previousVersionName: string;
  previousVersionCode: number;
  versionName: string;
  versionCode: number;
  releaseDate: string;
  releaseChannel: string;
  apiCompatibilityVersion: string;
  changes: string[];
  buildStatus: string;
  backendCompatibilityStatus: string;
}

export interface CentralizedReleaseConfig {
  appId: string;
  appName: string;
  versionName: string;
  versionCode: number;
  minSupportedVersion: string;
  minSupportedVersionCode: number;
  latestSupportedVersion: string;
  latestSupportedVersionCode: number;
  webVersion: string;
  minSupportedWebVersion: string;
  latestSupportedWebVersion: string;
  releaseChannel: string;
  releaseDate: string;
  apiCompatibilityVersion: string;
  roomSchemaVersion: number;
  playStoreUrl: string;
  updateMessage: string;
  mandatoryUpdateMessage: string;
  lastPreparedReleaseId: string;
  releaseHistory: ReleaseHistoryEntry[];
}

export interface VersionPolicySnapshot {
  latestVersionName: string;
  latestVersionCode: number;
  minSupportedVersionName: string;
  minSupportedVersionCode: number;
  latestWebVersion: string;
  minSupportedWebVersion: string;
  releaseChannel: string;
  apiCompatibilityVersion: string;
  roomSchemaVersion: number;
  releaseDate: string;
  playStoreUrl: string;
  updateMessage: string;
  mandatoryUpdateMessage: string;
  updatedAt?: string;
  updatedBy?: string;
  source?: 'release_file' | 'env' | 'runtime_override' | 'firestore';
}

export interface VersionCheckEvaluation {
  platform: ClientPlatform;
  status: VersionCompatibilityStatus;
  compatible: boolean;
  updateRecommended: boolean;
  updateMandatory: boolean;
  message: string;
  clientVersionName: string;
  clientVersionCode: number | null;
  latestVersionName: string;
  latestVersionCode: number;
  minSupportedVersionName: string;
  minSupportedVersionCode: number;
  latestWebVersion: string;
  minSupportedWebVersion: string;
  releaseChannel: string;
  apiCompatibilityVersion: string;
  roomSchemaVersion: number;
  playStoreUrl: string;
  releaseDate: string;
}

export const VERSION_MESSAGES = {
  UP_TO_DATE: 'Your Lenzo Party app is up to date.',
  FORWARD_COMPATIBLE: 'Your Lenzo Party build is newer than the current backend release and is allowed to continue.',
  UPDATE_AVAILABLE: 'A new version of Lenzo Party is available. Please update for the latest features.',
  MANDATORY_UPDATE: 'Your app version is no longer supported. Please update Lenzo Party to continue.',
  UNAVAILABLE: 'Unable to verify app compatibility. Please try again.',
} as const;

export const CENTRAL_RELEASE_CONFIG: CentralizedReleaseConfig = releaseVersionRaw as CentralizedReleaseConfig;

export function getDefaultVersionPolicy(): VersionPolicySnapshot {
  return {
    latestVersionName: CENTRAL_RELEASE_CONFIG.latestSupportedVersion || CENTRAL_RELEASE_CONFIG.versionName,
    latestVersionCode: Math.max(1, Math.floor(Number(CENTRAL_RELEASE_CONFIG.latestSupportedVersionCode || CENTRAL_RELEASE_CONFIG.versionCode || 1))),
    minSupportedVersionName: CENTRAL_RELEASE_CONFIG.minSupportedVersion || '1.0.0',
    minSupportedVersionCode: Math.max(1, Math.floor(Number(CENTRAL_RELEASE_CONFIG.minSupportedVersionCode || 1))),
    latestWebVersion: CENTRAL_RELEASE_CONFIG.latestSupportedWebVersion || CENTRAL_RELEASE_CONFIG.webVersion || CENTRAL_RELEASE_CONFIG.versionName,
    minSupportedWebVersion: CENTRAL_RELEASE_CONFIG.minSupportedWebVersion || '1.0.0',
    releaseChannel: CENTRAL_RELEASE_CONFIG.releaseChannel || 'production',
    apiCompatibilityVersion: String(CENTRAL_RELEASE_CONFIG.apiCompatibilityVersion || '2'),
    roomSchemaVersion: Math.max(1, Math.floor(Number(CENTRAL_RELEASE_CONFIG.roomSchemaVersion || 2))),
    releaseDate: CENTRAL_RELEASE_CONFIG.releaseDate || '',
    playStoreUrl:
      CENTRAL_RELEASE_CONFIG.playStoreUrl ||
      `https://play.google.com/store/apps/details?id=${CENTRAL_RELEASE_CONFIG.appId || 'com.lenzoparty.app'}`,
    updateMessage: CENTRAL_RELEASE_CONFIG.updateMessage || VERSION_MESSAGES.UPDATE_AVAILABLE,
    mandatoryUpdateMessage: CENTRAL_RELEASE_CONFIG.mandatoryUpdateMessage || VERSION_MESSAGES.MANDATORY_UPDATE,
    source: 'release_file',
  };
}

/**
 * Parse a semantic version string (e.g., "1.1.1", "v1.10.2-beta") into numeric [major, minor, patch].
 * Never uses lexicographical string comparison.
 */
export function parseSemverTuple(raw: string | null | undefined): [number, number, number] | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/^v/i, '').split(/[-+]/)[0];
  if (!cleaned) return null;
  const parts = cleaned.split('.');
  if (parts.length < 2 || parts.length > 4) return null;
  const nums = parts.slice(0, 3).map((part) => {
    if (!/^\d+$/.test(part)) return NaN;
    return Number.parseInt(part, 10);
  });
  while (nums.length < 3) nums.push(0);
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) return null;
  return [nums[0], nums[1], nums[2]];
}

/**
 * Compare two semver strings numerically:
 * returns -1 if a < b, 0 if equal, 1 if a > b, or null if either string is invalid.
 */
export function compareSemver(a: string | null | undefined, b: string | null | undefined): -1 | 0 | 1 | null {
  const ta = parseSemverTuple(a);
  const tb = parseSemverTuple(b);
  if (!ta || !tb) return null;
  for (let i = 0; i < 3; i++) {
    if (ta[i] < tb[i]) return -1;
    if (ta[i] > tb[i]) return 1;
  }
  return 0;
}

/**
 * Compute next release versionName following the existing major.minor.patch convention.
 */
export function incrementSemverPatch(versionName: string): string {
  const tuple = parseSemverTuple(versionName);
  if (!tuple) {
    throw new Error(`Invalid semantic versionName "${versionName}". Expected format like "1.1.0".`);
  }
  const [major, minor, patch] = tuple;
  return `${major}.${minor}.${patch + 1}`;
}

/**
 * Evaluate compatibility for a client on a specific platform ('android' or 'web').
 *
 * Rules:
 * - Android ALWAYS compares numeric versionCode first (never lexicographical strings).
 * - Web ALWAYS compares numeric semver tuples separately from Android versionCode.
 * - Newer versions (forward compatibility) are NEVER blocked.
 * - Older versions >= minimum supported are allowed with optional update notification.
 * - Only versions strictly below minimum supported trigger mandatory update.
 */
export function evaluateVersionCompatibility(params: {
  platform: ClientPlatform;
  clientVersionName?: string | null;
  clientVersionCode?: number | string | null;
  policy: VersionPolicySnapshot;
}): VersionCheckEvaluation {
  const { platform, policy } = params;
  const normalizedPolicy: VersionPolicySnapshot = {
    ...getDefaultVersionPolicy(),
    ...policy,
  };

  // Safety guard: never allow misconfigured minSupportedVersionCode > latestVersionCode to lock everyone out
  const safeLatestCode = Math.max(1, Math.floor(Number(normalizedPolicy.latestVersionCode || 1)));
  const safeMinCode = Math.min(
    safeLatestCode,
    Math.max(1, Math.floor(Number(normalizedPolicy.minSupportedVersionCode || 1)))
  );

  const clientVersionName =
    typeof params.clientVersionName === 'string' && params.clientVersionName.trim()
      ? params.clientVersionName.trim()
      : platform === 'web'
      ? normalizedPolicy.latestWebVersion
      : normalizedPolicy.latestVersionName;

  const rawCode =
    params.clientVersionCode !== undefined && params.clientVersionCode !== null && params.clientVersionCode !== ''
      ? Number(params.clientVersionCode)
      : NaN;
  const clientVersionCode = Number.isInteger(rawCode) && rawCode > 0 ? rawCode : null;

  const baseResult = {
    platform,
    clientVersionName,
    clientVersionCode,
    latestVersionName: normalizedPolicy.latestVersionName,
    latestVersionCode: safeLatestCode,
    minSupportedVersionName: normalizedPolicy.minSupportedVersionName,
    minSupportedVersionCode: safeMinCode,
    latestWebVersion: normalizedPolicy.latestWebVersion,
    minSupportedWebVersion: normalizedPolicy.minSupportedWebVersion,
    releaseChannel: normalizedPolicy.releaseChannel,
    apiCompatibilityVersion: normalizedPolicy.apiCompatibilityVersion,
    roomSchemaVersion: normalizedPolicy.roomSchemaVersion,
    playStoreUrl: normalizedPolicy.playStoreUrl,
    releaseDate: normalizedPolicy.releaseDate,
  };

  if (platform === 'android') {
    if (clientVersionCode !== null) {
      if (clientVersionCode < safeMinCode) {
        return {
          ...baseResult,
          status: 'mandatory_update',
          compatible: false,
          updateRecommended: true,
          updateMandatory: true,
          message: normalizedPolicy.mandatoryUpdateMessage || VERSION_MESSAGES.MANDATORY_UPDATE,
        };
      }
      if (clientVersionCode < safeLatestCode) {
        return {
          ...baseResult,
          status: 'update_available',
          compatible: true,
          updateRecommended: true,
          updateMandatory: false,
          message: normalizedPolicy.updateMessage || VERSION_MESSAGES.UPDATE_AVAILABLE,
        };
      }
      if (clientVersionCode > safeLatestCode) {
        return {
          ...baseResult,
          status: 'forward_compatible',
          compatible: true,
          updateRecommended: false,
          updateMandatory: false,
          message: VERSION_MESSAGES.FORWARD_COMPATIBLE,
        };
      }
      return {
        ...baseResult,
        status: 'up_to_date',
        compatible: true,
        updateRecommended: false,
        updateMandatory: false,
        message: VERSION_MESSAGES.UP_TO_DATE,
      };
    }

    // Fallback if an older Android client omitted numeric versionCode: compare numeric semver safely
    const cmpMin = compareSemver(clientVersionName, normalizedPolicy.minSupportedVersionName);
    const cmpLatest = compareSemver(clientVersionName, normalizedPolicy.latestVersionName);
    if (cmpMin === -1) {
      return {
        ...baseResult,
        status: 'mandatory_update',
        compatible: false,
        updateRecommended: true,
        updateMandatory: true,
        message: normalizedPolicy.mandatoryUpdateMessage || VERSION_MESSAGES.MANDATORY_UPDATE,
      };
    }
    if (cmpLatest === -1) {
      return {
        ...baseResult,
        status: 'update_available',
        compatible: true,
        updateRecommended: true,
        updateMandatory: false,
        message: normalizedPolicy.updateMessage || VERSION_MESSAGES.UPDATE_AVAILABLE,
      };
    }
    if (cmpLatest === 1) {
      return {
        ...baseResult,
        status: 'forward_compatible',
        compatible: true,
        updateRecommended: false,
        updateMandatory: false,
        message: VERSION_MESSAGES.FORWARD_COMPATIBLE,
      };
    }
    return {
      ...baseResult,
      status: 'up_to_date',
      compatible: true,
      updateRecommended: false,
      updateMandatory: false,
      message: VERSION_MESSAGES.UP_TO_DATE,
    };
  }

  // Platform === 'web': compare strictly against web semver policy (never Android versionCode!)
  const cmpWebMin = compareSemver(clientVersionName, normalizedPolicy.minSupportedWebVersion);
  const cmpWebLatest = compareSemver(clientVersionName, normalizedPolicy.latestWebVersion);

  if (cmpWebMin === -1) {
    return {
      ...baseResult,
      status: 'mandatory_update',
      compatible: false,
      updateRecommended: true,
      updateMandatory: true,
      message: normalizedPolicy.mandatoryUpdateMessage || VERSION_MESSAGES.MANDATORY_UPDATE,
    };
  }
  if (cmpWebLatest === -1) {
    return {
      ...baseResult,
      status: 'update_available',
      compatible: true,
      updateRecommended: true,
      updateMandatory: false,
      message: normalizedPolicy.updateMessage || VERSION_MESSAGES.UPDATE_AVAILABLE,
    };
  }
  if (cmpWebLatest === 1) {
    return {
      ...baseResult,
      status: 'forward_compatible',
      compatible: true,
      updateRecommended: false,
      updateMandatory: false,
      message: VERSION_MESSAGES.FORWARD_COMPATIBLE,
    };
  }
  return {
    ...baseResult,
    status: 'up_to_date',
    compatible: true,
    updateRecommended: false,
    updateMandatory: false,
    message: VERSION_MESSAGES.UP_TO_DATE,
  };
}
