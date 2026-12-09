/**
 * Dual RTC Engine Manager & Cloudflare Realtime SFU Backend Controller
 *
 * - Keeps Agora RTC as the permanent default production engine.
 * - Provides independent Cloudflare Realtime SFU HTTP API proxying so
 *   Cloudflare API tokens & App Secrets NEVER leave the backend server.
 * - Enforces sticky room-level engine persistence (existing rooms never
 *   migrate silently; default changes apply strictly to new rooms).
 * - Protects all admin endpoints with verified Super Admin auth,
 *   rate limiting, SSRF allowlisting, and immutable audit logging.
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express, { Request, Response, NextFunction } from 'express';
import {
  CloudflarePublishedTrackRecord,
  DEFAULT_RTC_ENGINE_CONFIG,
  DEFAULT_RTC_FAILOVER_THRESHOLDS,
  RtcAnalyticsResponse,
  RtcAuditLogEntry,
  RtcEngineConfig,
  RtcEngineHealthSnapshot,
  RtcEngineId,
  RtcEngineRuntimeMetrics,
  RtcFailoverThresholds,
  RtcQuotaVisibility,
  RtcRoomBinding,
  RtcRoomKind,
  RtcStatusResponse,
  RtcSwitchingMode,
  engineIdToProviderSlug,
  normalizeRtcEngineId,
  normalizeRtcSwitchingMode,
} from '../src/shared/rtcEngineTypes';

export interface RtcAuthenticatedRequest extends Request {
  firebaseUser?: {
    uid: string;
    email?: string;
    name?: string;
    picture?: string;
    emailVerified?: boolean;
    signInProvider?: string;
    linkedProviders?: string[];
  } | null;
}

export interface RtcRouterDependencies {
  isVerifiedAdmin: (req: any) => boolean;
  isUserBlockedBy: (hostId: string, userId: string) => boolean;
  mintAgoraRtcToken: (
    channelName: string,
    uid: string,
    role: 'broadcaster' | 'audience',
    expireSeconds?: number
  ) => {
    configured: boolean;
    tokenRequired: boolean;
    token: string | null;
    appId: string;
    channelName: string;
    uid: string;
    role: 'broadcaster' | 'audience';
    expiresAt: number | null;
    serverTime: number;
    reason?: string;
  };
  getActivePartyRoomCounts: () => {
    rooms: Array<{ id: string; hostId: string; participantCount: number; rtcEngine?: RtcEngineId }>;
  };
  getActiveLiveStreamCounts: () => {
    streams: Array<{ id: string; hostId: string; participantCount: number; rtcEngine?: RtcEngineId }>;
  };
  /**
   * Optional server-authoritative role resolver for Party Rooms.
   * When returning a non-null role, strictly overrides client-supplied `req.body.role`
   * so unseated listeners can NEVER mint broadcaster/speaker publish grants.
   */
  resolveAuthoritativeRoomRole?: (
    roomId: string,
    userId: string
  ) => 'host' | 'speaker' | 'audience' | null;
  stateFilePath?: string;
}

interface CloudflareSessionOwnership {
  sessionId: string;
  roomId: string;
  userId: string;
  userName?: string;
  role: 'host' | 'speaker' | 'audience';
  createdAt: number;
  lastActivityAt: number;
}

interface PersistedRtcState {
  config: RtcEngineConfig;
  auditLogs: RtcAuditLogEntry[];
  trackedMinutesByMonth: {
    monthKey: string;
    AGORA: number;
    CLOUDFLARE_SFU: number;
  };
  totals: {
    AGORA: {
      totalRoomsCreated: number;
      totalJoins: number;
      connectionFailures: number;
      reconnectCount: number;
    };
    CLOUDFLARE_SFU: {
      totalRoomsCreated: number;
      totalJoins: number;
      connectionFailures: number;
      reconnectCount: number;
    };
  };
}

const DEFAULT_CLOUDFLARE_SFU_ENDPOINT = 'https://rtc.live.cloudflare.com/v1';
const ALLOWED_CLOUDFLARE_HOST_SUFFIXES = ['.cloudflare.com', '.cloudflarestream.com'];
const MAX_AUDIT_LOGS = 250;
const RTC_TOKEN_TTL_SEC = 15 * 60; // 15 minutes
const ADMIN_RATE_LIMIT_WINDOW_MS = 60_000;
const ADMIN_RATE_LIMIT_MAX_REQUESTS = 60;

function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
}

function sanitizeShortText(raw: unknown, maxLen = 128): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function isPrivateOrUnsafeHost(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase();
  if (!lower) return true;
  if (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower.endsWith('.localhost')
  ) {
    return true;
  }
  // Block raw IPv4 / IPv6 literals entirely (Cloudflare SFU always uses HTTPS DNS hostnames)
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(lower) || lower.includes(':')) {
    return true;
  }
  return false;
}

function stripWrappingQuotes(raw?: string): string {
  const trimmed = String(raw || '').trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function stripBearerPrefix(raw?: string): string {
  return stripWrappingQuotes(raw).replace(/^bearer\s+/i, '').trim();
}

/**
 * SSRF-hardened validator & normalizer for CLOUDFLARE_SFU_ENDPOINT.
 * Ensures HTTPS only, blocks private/loopback/IP literals, enforces Cloudflare domain allowlist,
 * and gracefully normalizes dashboard-copied URLs such as:
 *   - https://rtc.live.cloudflare.com
 *   - https://rtc.live.cloudflare.com/v1
 *   - https://rtc.live.cloudflare.com/v1/apps/<appId>
 *   - https://rtc.live.cloudflare.com/v1/apps/<appId>/sessions/new
 */
export function validateCloudflareSfuEndpoint(rawEndpoint?: string): {
  valid: boolean;
  normalizedUrl: string;
  host: string;
  extractedAppId?: string;
  error?: string;
} {
  const candidate = stripWrappingQuotes(rawEndpoint || DEFAULT_CLOUDFLARE_SFU_ENDPOINT).replace(/\/+$/, '');
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      valid: false,
      normalizedUrl: '',
      host: '',
      error: 'CLOUDFLARE_SFU_ENDPOINT is not a valid URL.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      normalizedUrl: '',
      host: parsed.hostname,
      error: 'CLOUDFLARE_SFU_ENDPOINT must use HTTPS.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      normalizedUrl: '',
      host: parsed.hostname,
      error: 'CLOUDFLARE_SFU_ENDPOINT must not include embedded credentials.',
    };
  }

  if (isPrivateOrUnsafeHost(parsed.hostname)) {
    return {
      valid: false,
      normalizedUrl: '',
      host: parsed.hostname,
      error: 'CLOUDFLARE_SFU_ENDPOINT cannot target private, loopback, or raw IP hosts.',
    };
  }

  const hostLower = parsed.hostname.toLowerCase();
  const isAllowedCloudflareDomain =
    hostLower === 'rtc.live.cloudflare.com' ||
    ALLOWED_CLOUDFLARE_HOST_SUFFIXES.some((suffix) => hostLower.endsWith(suffix));

  if (!isAllowedCloudflareDomain) {
    return {
      valid: false,
      normalizedUrl: '',
      host: hostLower,
      error: `CLOUDFLARE_SFU_ENDPOINT host "${hostLower}" is not in the allowlisted Cloudflare SFU domains.`,
    };
  }

  let cleanPath = parsed.pathname.replace(/\/+$/, '');
  let extractedAppId: string | undefined;

  // If operator pasted full dashboard endpoint like /v1/apps/<appId> or /v1/apps/<appId>/sessions/new,
  // extract appId and normalize base path back to /v1 so we NEVER double-append /apps/<appId>.
  const appPathMatch = cleanPath.match(/^(.*)\/apps\/([^/]+)(?:\/.*)?$/i);
  if (appPathMatch) {
    cleanPath = (appPathMatch[1] || '').replace(/\/+$/, '');
    extractedAppId = decodeURIComponent(appPathMatch[2]).trim();
  } else if (/\/apps$/i.test(cleanPath)) {
    cleanPath = cleanPath.replace(/\/apps$/i, '').replace(/\/+$/, '');
  }

  if (!cleanPath && hostLower === 'rtc.live.cloudflare.com') {
    cleanPath = '/v1';
  }

  return {
    valid: true,
    normalizedUrl: `${parsed.origin}${cleanPath}`,
    host: hostLower,
    extractedAppId,
  };
}

export function getCloudflareEnvStatus() {
  const accountId = stripWrappingQuotes(process.env.CLOUDFLARE_ACCOUNT_ID);
  const rawEndpoint =
    stripWrappingQuotes(
      process.env.CLOUDFLARE_SFU_ENDPOINT ||
        process.env.CLOUDFLARE_CALLS_ENDPOINT ||
        process.env.CLOUDFLARE_REALTIME_ENDPOINT
    ) || DEFAULT_CLOUDFLARE_SFU_ENDPOINT;
  const endpointCheck = validateCloudflareSfuEndpoint(rawEndpoint);

  const appId =
    stripWrappingQuotes(
      process.env.CLOUDFLARE_APP_ID ||
        process.env.CLOUDFLARE_SFU_APP_ID ||
        process.env.CLOUDFLARE_CALLS_APP_ID ||
        process.env.CLOUDFLARE_REALTIME_APP_ID
    ) ||
    endpointCheck.extractedAppId ||
    '';

  // Build ordered, deduplicated secret candidates because Cloudflare Dashboard labels
  // the SFU App Secret as "API Token" / "App Token" / "App Secret".
  const secretEntries: Array<{ envName: string; value: string }> = [
    { envName: 'CLOUDFLARE_CLIENT_SECRET', value: stripBearerPrefix(process.env.CLOUDFLARE_CLIENT_SECRET) },
    { envName: 'CLOUDFLARE_APP_SECRET', value: stripBearerPrefix(process.env.CLOUDFLARE_APP_SECRET) },
    { envName: 'CLOUDFLARE_SFU_APP_SECRET', value: stripBearerPrefix(process.env.CLOUDFLARE_SFU_APP_SECRET) },
    { envName: 'CLOUDFLARE_CALLS_APP_SECRET', value: stripBearerPrefix(process.env.CLOUDFLARE_CALLS_APP_SECRET) },
    { envName: 'CLOUDFLARE_REALTIME_APP_SECRET', value: stripBearerPrefix(process.env.CLOUDFLARE_REALTIME_APP_SECRET) },
    { envName: 'CLOUDFLARE_SFU_TOKEN', value: stripBearerPrefix(process.env.CLOUDFLARE_SFU_TOKEN) },
    { envName: 'CLOUDFLARE_APP_TOKEN', value: stripBearerPrefix(process.env.CLOUDFLARE_APP_TOKEN) },
    { envName: 'CLOUDFLARE_API_TOKEN', value: stripBearerPrefix(process.env.CLOUDFLARE_API_TOKEN) },
    { envName: 'CLOUDFLARE_REALTIME_API_TOKEN', value: stripBearerPrefix(process.env.CLOUDFLARE_REALTIME_API_TOKEN) },
  ];

  const seenSecrets = new Set<string>();
  const bearerCandidates: Array<{ envName: string; value: string }> = [];
  for (const entry of secretEntries) {
    if (entry.value && !seenSecrets.has(entry.value)) {
      seenSecrets.add(entry.value);
      bearerCandidates.push(entry);
    }
  }

  const bearerSecret = bearerCandidates[0]?.value || '';

  // Note: CLOUDFLARE_ACCOUNT_ID is optional for Cloudflare Realtime SFU (rtc.live.cloudflare.com)
  // because SFU API authenticates strictly with App ID + SFU App Token/Secret.
  const missingEnvVars: string[] = [];
  if (!appId) missingEnvVars.push('CLOUDFLARE_APP_ID');
  if (!bearerSecret) missingEnvVars.push('CLOUDFLARE_CLIENT_SECRET (or CLOUDFLARE_API_TOKEN)');

  const configured = Boolean(appId && bearerSecret && endpointCheck.valid);

  return {
    configured,
    accountId,
    appId,
    bearerSecret,
    bearerCandidates,
    endpointCheck,
    missingEnvVars,
  };
}

function buildInitialConfigFromEnv(): RtcEngineConfig {
  // Permanent production default: Agora RTC (`AGORA`, `AGORA_ONLY`) whenever AGORA_APP_ID is configured.
  // Having Cloudflare credentials in env keeps Cloudflare available as an admin-controlled secondary engine,
  // but NEVER silently overrides Agora into CLOUDFLARE_ONLY unless explicitly requested via RTC_SWITCHING_MODE
  // or RTC_DEFAULT_ENGINE / RTC_ACTIVE_ENGINE.
  const cfEnvConfigured = getCloudflareEnvStatus().configured;
  const agoraConfigured = Boolean((process.env.AGORA_APP_ID || '').trim());
  const rawSwitchingMode = (process.env.RTC_SWITCHING_MODE || '').trim();
  const explicitSwitchingMode = rawSwitchingMode
    ? normalizeRtcSwitchingMode(rawSwitchingMode, 'AGORA_ONLY')
    : null;
  const rawDefaultEngine = (process.env.RTC_DEFAULT_ENGINE || '').trim();
  const rawActiveEngine = (process.env.RTC_ACTIVE_ENGINE || '').trim();
  const fallbackEngine: RtcEngineId = !agoraConfigured && cfEnvConfigured ? 'CLOUDFLARE_SFU' : 'AGORA';
  const defaultEngine = normalizeRtcEngineId(rawDefaultEngine, fallbackEngine);
  const activeEngine = normalizeRtcEngineId(rawActiveEngine, fallbackEngine);
  const rawCfEnabled = (process.env.RTC_CLOUDFLARE_ENABLED || '').trim().toLowerCase();
  const explicitlyLockedToAgora =
    rawCfEnabled === 'false' ||
    explicitSwitchingMode === 'AGORA_ONLY';

  const explicitlyRequestedCloudflare =
    rawCfEnabled === 'true' ||
    explicitSwitchingMode === 'CLOUDFLARE_ONLY' ||
    explicitSwitchingMode === 'AUTOMATIC' ||
    rawDefaultEngine.toUpperCase() === 'CLOUDFLARE_SFU' ||
    rawActiveEngine.toUpperCase() === 'CLOUDFLARE_SFU';

  const cloudflareEnabled =
    !explicitlyLockedToAgora &&
    cfEnvConfigured &&
    (explicitlyRequestedCloudflare || !agoraConfigured);

  const inferredSwitchingMode: RtcSwitchingMode =
    explicitSwitchingMode ||
    (cloudflareEnabled && (activeEngine === 'CLOUDFLARE_SFU' || defaultEngine === 'CLOUDFLARE_SFU')
      ? 'CLOUDFLARE_ONLY'
      : 'AGORA_ONLY');

  const resolvedActiveEngine: RtcEngineId = !cloudflareEnabled
    ? 'AGORA'
    : inferredSwitchingMode === 'CLOUDFLARE_ONLY'
    ? 'CLOUDFLARE_SFU'
    : activeEngine;

  const resolvedDefaultEngine: RtcEngineId = !cloudflareEnabled
    ? 'AGORA'
    : inferredSwitchingMode === 'CLOUDFLARE_ONLY'
    ? 'CLOUDFLARE_SFU'
    : defaultEngine;

  return {
    ...DEFAULT_RTC_ENGINE_CONFIG,
    activeEngine: resolvedActiveEngine,
    defaultEngine: resolvedDefaultEngine,
    cloudflareEnabled,
    switchingMode: cloudflareEnabled ? inferredSwitchingMode : 'AGORA_ONLY',
    updatedAt: new Date().toISOString(),
    updatedBy: 'env-defaults',
  };
}

export function createRtcEngineController(deps: RtcRouterDependencies) {
  const statePath =
    deps.stateFilePath || path.join(process.cwd(), '.lenzo_rtc_state.json');

  // Ephemeral HMAC signing key if operator hasn't provided RTC_TOKEN_SIGNING_SECRET
  const signingSecret =
    (process.env.RTC_TOKEN_SIGNING_SECRET || '').trim() ||
    crypto.randomBytes(32).toString('hex');

  let config: RtcEngineConfig = buildInitialConfigFromEnv();
  let auditLogs: RtcAuditLogEntry[] = [];
  let trackedMinutesByMonth = {
    monthKey: getCurrentMonthKey(),
    AGORA: 0,
    CLOUDFLARE_SFU: 0,
  };
  let totals = {
    AGORA: {
      totalRoomsCreated: 0,
      totalJoins: 0,
      connectionFailures: 0,
      reconnectCount: 0,
    },
    CLOUDFLARE_SFU: {
      totalRoomsCreated: 0,
      totalJoins: 0,
      connectionFailures: 0,
      reconnectCount: 0,
    },
  };

  // Sticky room-level bindings (roomId -> RtcRoomBinding)
  const roomBindings = new Map<string, RtcRoomBinding>();
  // Active participant join timestamps per roomId:userId for honest minute tracking
  const participantJoinedAt = new Map<string, { engine: RtcEngineId; joinedAt: number }>();
  // Rolling telemetry samples (last 200 per engine)
  const qualitySamples: Record<RtcEngineId, Array<{ score: number; latencyMs: number | null; ts: number }>> = {
    AGORA: [],
    CLOUDFLARE_SFU: [],
  };
  // Cloudflare Realtime SFU session ownership & room published tracks directory
  const cloudflareSessions = new Map<string, CloudflareSessionOwnership>();
  const cloudflareRoomTracks = new Map<string, Map<string, CloudflarePublishedTrackRecord>>();
  // Admin sliding-window rate limiter
  const adminRateWindows = new Map<string, number[]>();

  let lastHealthSnapshots: Record<RtcEngineId, RtcEngineHealthSnapshot> = {
    AGORA: {
      engine: 'AGORA',
      provider: 'agora',
      status: Boolean((process.env.AGORA_APP_ID || '').trim()) ? 'healthy' : 'unconfigured',
      configured: Boolean((process.env.AGORA_APP_ID || '').trim()),
      serverAvailable: true,
      apiReachable: Boolean((process.env.AGORA_APP_ID || '').trim()),
      latencyMs: null,
      checkedAt: null,
      details: Boolean((process.env.AGORA_APP_ID || '').trim())
        ? 'Agora App ID configured on server; ready for production RTC tokens.'
        : 'AGORA_APP_ID is not set in server environment.',
      missingEnvVars: Boolean((process.env.AGORA_APP_ID || '').trim()) ? [] : ['AGORA_APP_ID'],
    },
    CLOUDFLARE_SFU: (() => {
      const cf = getCloudflareEnvStatus();
      return {
        engine: 'CLOUDFLARE_SFU',
        provider: 'cloudflare_sfu',
        status: cf.configured ? 'degraded' : 'unconfigured',
        configured: cf.configured,
        serverAvailable: false,
        apiReachable: false,
        latencyMs: null,
        checkedAt: null,
        details: cf.configured
          ? 'Credentials detected. Run a Cloudflare Health Check to verify live SFU API connectivity.'
          : !cf.endpointCheck.valid
          ? cf.endpointCheck.error || 'Invalid CLOUDFLARE_SFU_ENDPOINT.'
          : `Cloudflare SFU not configured. Missing: ${cf.missingEnvVars.join(', ')}.`,
        missingEnvVars: cf.missingEnvVars,
        endpointHost: cf.endpointCheck.host || undefined,
      };
    })(),
  };

  function loadPersistedState() {
    try {
      if (!fs.existsSync(statePath)) return;
      const raw = fs.readFileSync(statePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedRtcState>;
      if (parsed.config && parsed.config.updatedBy !== 'env-defaults') {
        const cfEnabled = Boolean(parsed.config.cloudflareEnabled);
        config = {
          ...DEFAULT_RTC_ENGINE_CONFIG,
          ...parsed.config,
          activeEngine: cfEnabled
            ? normalizeRtcEngineId(parsed.config.activeEngine, 'AGORA')
            : 'AGORA',
          defaultEngine: cfEnabled
            ? normalizeRtcEngineId(parsed.config.defaultEngine, 'AGORA')
            : 'AGORA',
          cloudflareEnabled: cfEnabled,
          switchingMode: cfEnabled
            ? normalizeRtcSwitchingMode(parsed.config.switchingMode, 'AGORA_ONLY')
            : 'AGORA_ONLY',
          failoverThresholds: {
            ...DEFAULT_RTC_FAILOVER_THRESHOLDS,
            ...(parsed.config.failoverThresholds || {}),
          },
        };
      }
      if (Array.isArray(parsed.auditLogs)) {
        auditLogs = parsed.auditLogs.slice(0, MAX_AUDIT_LOGS);
      }
      if (parsed.trackedMinutesByMonth?.monthKey === getCurrentMonthKey()) {
        trackedMinutesByMonth = {
          monthKey: parsed.trackedMinutesByMonth.monthKey,
          AGORA: Math.max(0, Number(parsed.trackedMinutesByMonth.AGORA) || 0),
          CLOUDFLARE_SFU: Math.max(0, Number(parsed.trackedMinutesByMonth.CLOUDFLARE_SFU) || 0),
        };
      }
      if (parsed.totals?.AGORA && parsed.totals?.CLOUDFLARE_SFU) {
        totals = {
          AGORA: {
            totalRoomsCreated: Number(parsed.totals.AGORA.totalRoomsCreated) || 0,
            totalJoins: Number(parsed.totals.AGORA.totalJoins) || 0,
            connectionFailures: Number(parsed.totals.AGORA.connectionFailures) || 0,
            reconnectCount: Number(parsed.totals.AGORA.reconnectCount) || 0,
          },
          CLOUDFLARE_SFU: {
            totalRoomsCreated: Number(parsed.totals.CLOUDFLARE_SFU.totalRoomsCreated) || 0,
            totalJoins: Number(parsed.totals.CLOUDFLARE_SFU.totalJoins) || 0,
            connectionFailures: Number(parsed.totals.CLOUDFLARE_SFU.connectionFailures) || 0,
            reconnectCount: Number(parsed.totals.CLOUDFLARE_SFU.reconnectCount) || 0,
          },
        };
      }
    } catch (err) {
      console.warn('[RTC Engine] Could not load persisted state, using safe Agora defaults:', err);
    }
  }

  function persistState() {
    try {
      const payload: PersistedRtcState = {
        config,
        auditLogs: auditLogs.slice(0, MAX_AUDIT_LOGS),
        trackedMinutesByMonth,
        totals,
      };
      const tmpPath = `${statePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf8');
      fs.renameSync(tmpPath, statePath);
    } catch {
      // Non-fatal on read-only filesystems; in-memory state remains authoritative
    }
  }

  loadPersistedState();

  function ensureMonthWindow() {
    const currentKey = getCurrentMonthKey();
    if (trackedMinutesByMonth.monthKey !== currentKey) {
      trackedMinutesByMonth = {
        monthKey: currentKey,
        AGORA: 0,
        CLOUDFLARE_SFU: 0,
      };
    }
  }

  function appendAuditLog(entry: Omit<RtcAuditLogEntry, 'id' | 'timestamp'>) {
    const record: RtcAuditLogEntry = {
      id: `rtc_audit_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    auditLogs.unshift(record);
    if (auditLogs.length > MAX_AUDIT_LOGS) {
      auditLogs.length = MAX_AUDIT_LOGS;
    }
    persistState();
    return record;
  }

  function computeActiveCountsByEngine() {
    const counts: Record<
      RtcEngineId,
      { activeRooms: number; activeTestRooms: number; connectedParticipants: number }
    > = {
      AGORA: { activeRooms: 0, activeTestRooms: 0, connectedParticipants: 0 },
      CLOUDFLARE_SFU: { activeRooms: 0, activeTestRooms: 0, connectedParticipants: 0 },
    };

    const countedIds = new Set<string>();

    for (const r of deps.getActivePartyRoomCounts().rooms) {
      const binding = roomBindings.get(r.id);
      const eng: RtcEngineId = binding?.rtcEngine || r.rtcEngine || 'AGORA';
      counts[eng].activeRooms += 1;
      counts[eng].connectedParticipants += Math.max(0, r.participantCount);
      countedIds.add(r.id);
    }

    for (const s of deps.getActiveLiveStreamCounts().streams) {
      const binding = roomBindings.get(s.id);
      const eng: RtcEngineId = binding?.rtcEngine || s.rtcEngine || 'AGORA';
      counts[eng].activeRooms += 1;
      counts[eng].connectedParticipants += Math.max(0, s.participantCount);
      countedIds.add(s.id);
    }

    // Include isolated admin test rooms or standalone RTC rooms not in partyRoomsMap/liveStreamsMap
    for (const binding of roomBindings.values()) {
      if (binding.rtcStatus === 'ended' || countedIds.has(binding.roomId)) continue;
      if (binding.isTestRoom) {
        counts[binding.rtcEngine].activeTestRooms += 1;
      } else {
        counts[binding.rtcEngine].activeRooms += 1;
      }
      counts[binding.rtcEngine].connectedParticipants += binding.participantIds.length;
    }

    return counts;
  }

  function computeAverageTelemetry(engine: RtcEngineId) {
    const samples = qualitySamples[engine];
    if (!samples.length) {
      return { averageQualityScore: null, averageLatencyMs: null };
    }
    const scoreSum = samples.reduce((acc, s) => acc + s.score, 0);
    const latSamples = samples.filter((s) => typeof s.latencyMs === 'number' && Number.isFinite(s.latencyMs));
    const latAvg =
      latSamples.length > 0
        ? Math.round(
            latSamples.reduce((acc, s) => acc + (s.latencyMs as number), 0) / latSamples.length
          )
        : null;
    return {
      averageQualityScore: Number((scoreSum / samples.length).toFixed(2)),
      averageLatencyMs: latAvg,
    };
  }

  function buildQuotaVisibility(): RtcQuotaVisibility {
    ensureMonthWindow();
    const limit = Math.max(100, config.failoverThresholds.agoraMonthlyMinutesLimit);
    const used = Number(trackedMinutesByMonth.AGORA.toFixed(1));
    const usagePercent = Number(Math.min(999, (used / limit) * 100).toFixed(1));
    const warningPct = Math.min(99, Math.max(10, config.failoverThresholds.warningPercent));
    return {
      source: 'server_tracked_local',
      externalProviderBillingApiAvailable: false,
      externalProviderNote:
        'Agora external Console billing/free-tier quota is not exposed via the RTC App ID/Certificate SDK. Usage below reflects authoritative server-tracked participant-minutes and concurrency.',
      trackedAgoraMinutesThisMonth: used,
      configuredAgoraMinutesLimit: limit,
      usagePercent,
      thresholdReached: used >= limit,
      warningReached: usagePercent >= warningPct,
    };
  }

  function computeRolloutStage(): { stage: number; label: string } {
    const cfHealth = lastHealthSnapshots.CLOUDFLARE_SFU;
    if (!cfHealth.configured) {
      return {
        stage: 2,
        label: 'Stage 2 — Backend & Admin Ready (Awaiting Cloudflare SFU Credentials)',
      };
    }
    if (cfHealth.status !== 'healthy') {
      return {
        stage: 3,
        label: 'Stage 3 — Credentials Configured (Run Health Check to Verify SFU)',
      };
    }
    if (!config.cloudflareEnabled) {
      return {
        stage: 4,
        label: 'Stage 4 — Cloudflare SFU Healthy & Ready for Isolated Admin Testing',
      };
    }
    if (config.switchingMode === 'AGORA_ONLY') {
      return {
        stage: 5,
        label: 'Stage 5 — Cloudflare Enabled for Testing (Production Locked on Agora)',
      };
    }
    if (config.switchingMode === 'AUTOMATIC') {
      return {
        stage: 6,
        label: 'Stage 6 — Automatic Failover Active (Agora Primary, Cloudflare Standby)',
      };
    }
    return {
      stage: 7,
      label: 'Stage 7 — Cloudflare SFU Primary for New Rooms (Agora Standby)',
    };
  }

  /**
   * Determines which RTC engine a NEW room should use.
   * Existing rooms NEVER call this to migrate; they always keep their sticky room binding.
   */
  function resolveEngineForNewRoom(options?: {
    isTestRoom?: boolean;
    requestedEngine?: RtcEngineId;
    isAdmin?: boolean;
  }): { engine: RtcEngineId; reason: string; autoFailoverTriggered: boolean } {
    // Isolated Admin Testing Mode: allow admin to spin up a Cloudflare SFU test room
    // without touching global production Agora routing.
    if (options?.isTestRoom && options?.isAdmin && options.requestedEngine === 'CLOUDFLARE_SFU') {
      const cf = getCloudflareEnvStatus();
      if (!cf.configured) {
        return {
          engine: 'AGORA',
          reason: `Cannot create Cloudflare SFU test room: missing ${cf.missingEnvVars.join(', ')}`,
          autoFailoverTriggered: false,
        };
      }
      return {
        engine: 'CLOUDFLARE_SFU',
        reason: 'Isolated Admin Cloudflare SFU Test Room',
        autoFailoverTriggered: false,
      };
    }

    const cfEnv = getCloudflareEnvStatus();
    const cfHealthy =
      config.cloudflareEnabled &&
      cfEnv.configured &&
      lastHealthSnapshots.CLOUDFLARE_SFU.status === 'healthy';

    if (config.switchingMode === 'AGORA_ONLY' || !config.cloudflareEnabled) {
      return {
        engine: 'AGORA',
        reason: 'Production policy is AGORA_ONLY (Agora default active).',
        autoFailoverTriggered: false,
      };
    }

    if (config.switchingMode === 'CLOUDFLARE_ONLY') {
      if (cfHealthy) {
        return {
          engine: 'CLOUDFLARE_SFU',
          reason: 'Admin selected CLOUDFLARE_ONLY and Cloudflare SFU is healthy.',
          autoFailoverTriggered: false,
        };
      }
      return {
        engine: 'AGORA',
        reason:
          'Cloudflare SFU is not verified healthy/configured — safely keeping new room on Agora.',
        autoFailoverTriggered: false,
      };
    }

    // AUTOMATIC switching mode
    const counts = computeActiveCountsByEngine();
    const quota = buildQuotaVisibility();
    const agoraConfigured = Boolean((process.env.AGORA_APP_ID || '').trim());
    const agoraUnavailable = !agoraConfigured || lastHealthSnapshots.AGORA.status === 'offline';
    const roomThresholdHit =
      counts.AGORA.activeRooms >= config.failoverThresholds.agoraConcurrentRoomsLimit;
    const participantThresholdHit =
      counts.AGORA.connectedParticipants >=
      config.failoverThresholds.agoraConcurrentParticipantsLimit;
    const minuteThresholdHit = quota.thresholdReached;

    if (
      cfHealthy &&
      (agoraUnavailable || roomThresholdHit || participantThresholdHit || minuteThresholdHit)
    ) {
      const reason = agoraUnavailable
        ? 'Automatic failover: Agora unavailable — routed new room to Cloudflare SFU.'
        : minuteThresholdHit
        ? `Automatic failover: Agora tracked monthly minutes (${quota.trackedAgoraMinutesThisMonth}) reached threshold (${quota.configuredAgoraMinutesLimit}).`
        : roomThresholdHit
        ? `Automatic failover: Agora concurrent rooms (${counts.AGORA.activeRooms}) reached threshold (${config.failoverThresholds.agoraConcurrentRoomsLimit}).`
        : `Automatic failover: Agora participants (${counts.AGORA.connectedParticipants}) reached threshold (${config.failoverThresholds.agoraConcurrentParticipantsLimit}).`;

      return {
        engine: 'CLOUDFLARE_SFU',
        reason,
        autoFailoverTriggered: true,
      };
    }

    return {
      engine: 'AGORA',
      reason: cfHealthy
        ? 'Automatic mode: Agora within configured thresholds — serving new room on Agora.'
        : 'Automatic mode: Cloudflare SFU standby not verified healthy — serving new room on Agora.',
      autoFailoverTriggered: false,
    };
  }

  /**
   * Assigns or returns the sticky RTC engine binding for a room.
   * Existing non-ended rooms ALWAYS keep their original engine!
   */
  function ensureRoomBinding(params: {
    roomId: string;
    roomKind: RtcRoomKind;
    hostId: string;
    isTestRoom?: boolean;
    requestedEngine?: RtcEngineId;
    isAdmin?: boolean;
  }): RtcRoomBinding {
    const existing = roomBindings.get(params.roomId);
    if (existing && existing.rtcStatus !== 'ended') {
      existing.updatedAt = new Date().toISOString();
      return existing;
    }

    const decision = resolveEngineForNewRoom({
      isTestRoom: params.isTestRoom,
      requestedEngine: params.requestedEngine,
      isAdmin: params.isAdmin,
    });

    const nowIso = new Date().toISOString();
    const binding: RtcRoomBinding = {
      roomId: params.roomId,
      roomKind: params.roomKind,
      rtcEngine: decision.engine,
      rtcProvider: engineIdToProviderSlug(decision.engine),
      rtcStatus: 'active',
      isTestRoom: Boolean(params.isTestRoom),
      hostId: params.hostId,
      createdAt: nowIso,
      updatedAt: nowIso,
      participantIds: params.hostId ? [params.hostId] : [],
      lastFailoverReason: decision.autoFailoverTriggered ? decision.reason : undefined,
    };

    roomBindings.set(params.roomId, binding);
    totals[decision.engine].totalRoomsCreated += 1;

    if (decision.autoFailoverTriggered) {
      appendAuditLog({
        adminUid: 'system-auto-failover',
        adminEmail: 'system-auto-failover',
        action: 'AUTO_FAILOVER_ROUTED',
        previousEngine: 'AGORA',
        newEngine: 'CLOUDFLARE_SFU',
        previousMode: config.switchingMode,
        newMode: config.switchingMode,
        success: true,
        details: `${params.roomId}: ${decision.reason}`,
      });
    } else {
      persistState();
    }

    return binding;
  }

  function recordParticipantJoin(roomId: string, userId: string, engineFallback: RtcEngineId = 'AGORA') {
    const binding = roomBindings.get(roomId);
    const engine = binding?.rtcEngine || engineFallback;
    if (binding && userId && !binding.participantIds.includes(userId)) {
      binding.participantIds.push(userId);
      binding.updatedAt = new Date().toISOString();
    }
    const key = `${roomId}:${userId}`;
    if (!participantJoinedAt.has(key)) {
      participantJoinedAt.set(key, { engine, joinedAt: Date.now() });
      totals[engine].totalJoins += 1;
    }
    return binding || null;
  }

  function recordParticipantLeave(roomId: string, userId: string) {
    const binding = roomBindings.get(roomId);
    if (binding) {
      binding.participantIds = binding.participantIds.filter((id) => id !== userId);
      binding.updatedAt = new Date().toISOString();
    }
    const key = `${roomId}:${userId}`;
    const joined = participantJoinedAt.get(key);
    if (joined) {
      ensureMonthWindow();
      const durationMin = Math.max(0.05, (Date.now() - joined.joinedAt) / 60_000);
      trackedMinutesByMonth[joined.engine] = Number(
        (trackedMinutesByMonth[joined.engine] + durationMin).toFixed(2)
      );
      participantJoinedAt.delete(key);
      persistState();
    }
    // Remove published Cloudflare tracks for leaving participant
    const roomTracks = cloudflareRoomTracks.get(roomId);
    if (roomTracks) {
      for (const [trackKey, track] of Array.from(roomTracks.entries())) {
        if (track.userId === userId) {
          roomTracks.delete(trackKey);
        }
      }
      if (roomTracks.size === 0) {
        cloudflareRoomTracks.delete(roomId);
      }
    }
  }

  function markRoomEnded(roomId: string) {
    const binding = roomBindings.get(roomId);
    if (binding) {
      for (const uid of [...binding.participantIds]) {
        recordParticipantLeave(roomId, uid);
      }
      binding.rtcStatus = 'ended';
      binding.updatedAt = new Date().toISOString();
    }
    cloudflareRoomTracks.delete(roomId);
    for (const [sid, session] of Array.from(cloudflareSessions.entries())) {
      if (session.roomId === roomId) {
        cloudflareSessions.delete(sid);
      }
    }
  }

  function signRoomRtcToken(payload: {
    roomId: string;
    userId: string;
    role: 'host' | 'speaker' | 'audience';
    engine: RtcEngineId;
    isTestRoom: boolean;
  }): { token: string; expiresAt: number } {
    const nowSec = Math.floor(Date.now() / 1000);
    const expiresAt = nowSec + RTC_TOKEN_TTL_SEC;
    const body = Buffer.from(
      JSON.stringify({
        ...payload,
        iat: nowSec,
        exp: expiresAt,
      })
    ).toString('base64url');
    const sig = crypto.createHmac('sha256', signingSecret).update(body).digest('base64url');
    return { token: `${body}.${sig}`, expiresAt: expiresAt * 1000 };
  }

  function verifyRoomRtcToken(token: string): {
    valid: boolean;
    payload?: {
      roomId: string;
      userId: string;
      role: 'host' | 'speaker' | 'audience';
      engine: RtcEngineId;
      isTestRoom: boolean;
      exp: number;
    };
    error?: string;
  } {
    if (!token || typeof token !== 'string' || !token.includes('.')) {
      return { valid: false, error: 'Missing or malformed RTC session token.' };
    }
    const [body, sig] = token.split('.');
    if (!body || !sig) return { valid: false, error: 'Malformed RTC session token.' };
    const expectedSig = crypto
      .createHmac('sha256', signingSecret)
      .update(body)
      .digest('base64url');

    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return { valid: false, error: 'Invalid RTC session token signature.' };
    }

    try {
      const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
      const nowSec = Math.floor(Date.now() / 1000);
      if (!parsed.exp || parsed.exp < nowSec) {
        return { valid: false, error: 'RTC session token has expired.' };
      }
      return { valid: true, payload: parsed };
    } catch {
      return { valid: false, error: 'Corrupted RTC session token payload.' };
    }
  }

  let preferredCloudflareSecretEnvName: string | null = null;

  async function callCloudflareSfuApi(
    method: 'POST' | 'PUT' | 'GET',
    subPath: string,
    body?: unknown,
    timeoutMs = 8000
  ): Promise<{
    ok: boolean;
    status: number;
    latencyMs: number;
    data: any;
    error?: string;
    matchedSecretEnv?: string;
  }> {
    const cf = getCloudflareEnvStatus();
    if (!cf.endpointCheck.valid) {
      return {
        ok: false,
        status: 400,
        latencyMs: 0,
        data: null,
        error: cf.endpointCheck.error || 'Invalid CLOUDFLARE_SFU_ENDPOINT.',
      };
    }
    if (!cf.configured || cf.bearerCandidates.length === 0) {
      return {
        ok: false,
        status: 503,
        latencyMs: 0,
        data: null,
        error: `Cloudflare Realtime SFU credentials missing: ${cf.missingEnvVars.join(', ')}`,
      };
    }

    // Order candidates so previously verified secret is tried first; fall back automatically on 401/403
    const orderedCandidates = [...cf.bearerCandidates].sort((a, b) => {
      if (a.envName === preferredCloudflareSecretEnvName) return -1;
      if (b.envName === preferredCloudflareSecretEnvName) return 1;
      return 0;
    });

    const url = `${cf.endpointCheck.normalizedUrl}/apps/${encodeURIComponent(cf.appId)}${subPath}`;
    let lastResult: {
      ok: boolean;
      status: number;
      latencyMs: number;
      data: any;
      error?: string;
      matchedSecretEnv?: string;
    } = {
      ok: false,
      status: 503,
      latencyMs: 0,
      data: null,
      error: 'Cloudflare SFU request could not be completed.',
    };

    for (const candidate of orderedCandidates) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const start = Date.now();
      try {
        const headers: Record<string, string> = {
          Authorization: `Bearer ${candidate.value}`,
        };
        const hasBody = body !== undefined;
        if (hasBody) {
          headers['Content-Type'] = 'application/json';
        }
        const resp = await fetch(url, {
          method,
          headers,
          body: hasBody ? JSON.stringify(body) : undefined,
          signal: controller.signal,
        });
        const latencyMs = Date.now() - start;
        const text = await resp.text();
        let data: any = null;
        try {
          data = text ? JSON.parse(text) : null;
        } catch {
          data = { raw: text.slice(0, 500) };
        }
        if (resp.ok) {
          preferredCloudflareSecretEnvName = candidate.envName;
          return {
            ok: true,
            status: resp.status,
            latencyMs,
            data,
            matchedSecretEnv: candidate.envName,
          };
        }
        lastResult = {
          ok: false,
          status: resp.status,
          latencyMs,
          data,
          error:
            data?.errorDescription ||
            data?.errors?.[0]?.message ||
            data?.error ||
            `Cloudflare SFU HTTP ${resp.status}`,
        };
        // Only retry with another candidate secret on auth rejection (401/403)
        if (resp.status !== 401 && resp.status !== 403) {
          return lastResult;
        }
      } catch (err: any) {
        const latencyMs = Date.now() - start;
        return {
          ok: false,
          status: 0,
          latencyMs,
          data: null,
          error:
            err?.name === 'AbortError'
              ? `Cloudflare SFU request timed out after ${timeoutMs}ms`
              : err?.message || 'Network failure contacting Cloudflare Realtime SFU',
        };
      } finally {
        clearTimeout(timer);
      }
    }

    return lastResult;
  }

  async function runAgoraHealthCheck(): Promise<RtcEngineHealthSnapshot> {
    const start = Date.now();
    const appId = (process.env.AGORA_APP_ID || '').trim();
    const hasCert = Boolean((process.env.AGORA_APP_CERTIFICATE || '').trim());
    const checkedAt = new Date().toISOString();

    if (!appId) {
      const snap: RtcEngineHealthSnapshot = {
        engine: 'AGORA',
        provider: 'agora',
        status: 'unconfigured',
        configured: false,
        serverAvailable: true,
        apiReachable: false,
        latencyMs: Date.now() - start,
        checkedAt,
        details: 'AGORA_APP_ID is missing on backend server.',
        missingEnvVars: ['AGORA_APP_ID'],
      };
      lastHealthSnapshots.AGORA = snap;
      return snap;
    }

    try {
      const probe = deps.mintAgoraRtcToken('lenzo_health_probe', 'health_probe', 'audience', 60);
      const latencyMs = Date.now() - start;
      const snap: RtcEngineHealthSnapshot = {
        engine: 'AGORA',
        provider: 'agora',
        status: probe.configured ? 'healthy' : 'offline',
        configured: probe.configured,
        serverAvailable: true,
        apiReachable: probe.configured,
        latencyMs,
        checkedAt,
        details: hasCert
          ? 'Agora App ID + App Certificate verified; token generation operational.'
          : 'Agora App ID verified (App ID-only mode; add AGORA_APP_CERTIFICATE for strict token signing).',
        missingEnvVars: hasCert ? [] : ['AGORA_APP_CERTIFICATE (recommended)'],
      };
      lastHealthSnapshots.AGORA = snap;
      return snap;
    } catch (err: any) {
      const snap: RtcEngineHealthSnapshot = {
        engine: 'AGORA',
        provider: 'agora',
        status: 'offline',
        configured: true,
        serverAvailable: true,
        apiReachable: false,
        latencyMs: Date.now() - start,
        checkedAt,
        details: `Agora token mint failed: ${err?.message || 'Unknown error'}`,
        missingEnvVars: [],
      };
      lastHealthSnapshots.AGORA = snap;
      return snap;
    }
  }

  async function runCloudflareHealthCheck(): Promise<RtcEngineHealthSnapshot> {
    const cf = getCloudflareEnvStatus();
    const checkedAt = new Date().toISOString();

    if (!cf.endpointCheck.valid) {
      const snap: RtcEngineHealthSnapshot = {
        engine: 'CLOUDFLARE_SFU',
        provider: 'cloudflare_sfu',
        status: 'offline',
        configured: false,
        serverAvailable: false,
        apiReachable: false,
        latencyMs: null,
        checkedAt,
        details: cf.endpointCheck.error || 'Invalid CLOUDFLARE_SFU_ENDPOINT.',
        missingEnvVars: cf.missingEnvVars,
        endpointHost: cf.endpointCheck.host || undefined,
      };
      lastHealthSnapshots.CLOUDFLARE_SFU = snap;
      return snap;
    }

    if (!cf.configured) {
      const snap: RtcEngineHealthSnapshot = {
        engine: 'CLOUDFLARE_SFU',
        provider: 'cloudflare_sfu',
        status: 'unconfigured',
        configured: false,
        serverAvailable: false,
        apiReachable: false,
        latencyMs: null,
        checkedAt,
        details: `Cloudflare Realtime SFU credentials are not configured. Set ${cf.missingEnvVars.join(', ')} on the backend server.`,
        missingEnvVars: cf.missingEnvVars,
        endpointHost: cf.endpointCheck.host,
      };
      lastHealthSnapshots.CLOUDFLARE_SFU = snap;
      return snap;
    }

    // Real probe against Cloudflare Realtime SFU API (POST /v1/apps/{appId}/sessions/new with no body)
    const probe = await callCloudflareSfuApi('POST', '/sessions/new', undefined, 7500);
    if (probe.ok && probe.data?.sessionId) {
      const snap: RtcEngineHealthSnapshot = {
        engine: 'CLOUDFLARE_SFU',
        provider: 'cloudflare_sfu',
        status: 'healthy',
        configured: true,
        serverAvailable: true,
        apiReachable: true,
        latencyMs: probe.latencyMs,
        checkedAt,
        details: `Cloudflare Realtime SFU healthy (session handshake verified in ${probe.latencyMs}ms${probe.matchedSecretEnv ? ` via ${probe.matchedSecretEnv}` : ''}).`,
        missingEnvVars: [],
        endpointHost: cf.endpointCheck.host,
      };
      lastHealthSnapshots.CLOUDFLARE_SFU = snap;
      return snap;
    }

    const isAuthError = probe.status === 401 || probe.status === 403;
    const isNotFound = probe.status === 404;
    const snap: RtcEngineHealthSnapshot = {
      engine: 'CLOUDFLARE_SFU',
      provider: 'cloudflare_sfu',
      status: 'offline',
      configured: true,
      serverAvailable: probe.status > 0,
      apiReachable: probe.status > 0,
      latencyMs: probe.latencyMs || null,
      checkedAt,
      details: isAuthError
        ? `Cloudflare Realtime SFU rejected token (HTTP ${probe.status}). Use the SFU App API Token from Cloudflare Dashboard -> Realtime -> SFU in CLOUDFLARE_CLIENT_SECRET (or CLOUDFLARE_API_TOKEN).`
        : isNotFound
        ? `Cloudflare SFU App ID not found (HTTP 404: ${probe.error || 'not_found'}). Verify CLOUDFLARE_APP_ID matches your Realtime SFU App ID (and CLOUDFLARE_SFU_ENDPOINT=https://rtc.live.cloudflare.com/v1).`
        : probe.error || `Cloudflare SFU unavailable (HTTP ${probe.status}).`,
      missingEnvVars: [],
      endpointHost: cf.endpointCheck.host,
    };
    lastHealthSnapshots.CLOUDFLARE_SFU = snap;
    return snap;
  }

  // Non-blocking startup health probe when Cloudflare credentials exist so persisted/env CLOUDFLARE_ONLY
  // routing activates automatically on server reboot without requiring a manual health-check click.
  if (getCloudflareEnvStatus().configured) {
    void runCloudflareHealthCheck().catch(() => {});
  }

  function buildStatusResponse(): RtcStatusResponse {
    ensureMonthWindow();
    const counts = computeActiveCountsByEngine();
    const agoraTel = computeAverageTelemetry('AGORA');
    const cfTel = computeAverageTelemetry('CLOUDFLARE_SFU');
    const effective = resolveEngineForNewRoom();
    const stageInfo = computeRolloutStage();
    const quota = buildQuotaVisibility();

    // Refresh live Agora configured status if env changed
    const agoraAppId = (process.env.AGORA_APP_ID || '').trim();
    if (!lastHealthSnapshots.AGORA.checkedAt) {
      lastHealthSnapshots.AGORA.configured = Boolean(agoraAppId);
      lastHealthSnapshots.AGORA.apiReachable = Boolean(agoraAppId);
      lastHealthSnapshots.AGORA.status = agoraAppId ? 'healthy' : 'unconfigured';
    }

    const cfEnv = getCloudflareEnvStatus();
    if (!lastHealthSnapshots.CLOUDFLARE_SFU.checkedAt) {
      lastHealthSnapshots.CLOUDFLARE_SFU.configured = cfEnv.configured;
      lastHealthSnapshots.CLOUDFLARE_SFU.missingEnvVars = cfEnv.missingEnvVars;
      lastHealthSnapshots.CLOUDFLARE_SFU.endpointHost = cfEnv.endpointCheck.host || undefined;
      if (!cfEnv.configured) {
        lastHealthSnapshots.CLOUDFLARE_SFU.status = 'unconfigured';
      }
    }

    const buildMetrics = (engine: RtcEngineId, tel: { averageQualityScore: number | null; averageLatencyMs: number | null }): RtcEngineRuntimeMetrics => ({
      activeRooms: counts[engine].activeRooms,
      activeTestRooms: counts[engine].activeTestRooms,
      connectedParticipants: counts[engine].connectedParticipants,
      totalRoomsCreated: totals[engine].totalRoomsCreated,
      totalJoins: totals[engine].totalJoins,
      connectionFailures: totals[engine].connectionFailures,
      reconnectCount: totals[engine].reconnectCount,
      averageQualityScore: tel.averageQualityScore,
      averageLatencyMs: tel.averageLatencyMs,
      trackedParticipantMinutesMonth: trackedMinutesByMonth[engine],
      monthKey: trackedMinutesByMonth.monthKey,
    });

    return {
      config: { ...config, failoverThresholds: { ...config.failoverThresholds } },
      effectiveNewRoomEngine: effective.engine,
      effectiveRoutingReason: effective.reason,
      rolloutStage: stageInfo.stage,
      rolloutStageLabel: stageInfo.label,
      engines: {
        AGORA: {
          health: { ...lastHealthSnapshots.AGORA },
          metrics: buildMetrics('AGORA', agoraTel),
        },
        CLOUDFLARE_SFU: {
          health: { ...lastHealthSnapshots.CLOUDFLARE_SFU },
          metrics: buildMetrics('CLOUDFLARE_SFU', cfTel),
        },
      },
      quotaVisibility: quota,
      serverTime: new Date().toISOString(),
    };
  }

  function buildAnalyticsResponse(): RtcAnalyticsResponse {
    const status = buildStatusResponse();
    const agoraActive = status.engines.AGORA.metrics.activeRooms;
    const cfActive = status.engines.CLOUDFLARE_SFU.metrics.activeRooms;
    const totalActiveRooms = agoraActive + cfActive;
    const totalConnectedParticipants =
      status.engines.AGORA.metrics.connectedParticipants +
      status.engines.CLOUDFLARE_SFU.metrics.connectedParticipants;

    return {
      config: status.config,
      summary: {
        totalActiveRooms,
        totalConnectedParticipants,
        agoraSharePercent:
          totalActiveRooms > 0 ? Math.round((agoraActive / totalActiveRooms) * 100) : 100,
        cloudflareSharePercent:
          totalActiveRooms > 0 ? Math.round((cfActive / totalActiveRooms) * 100) : 0,
        totalConnectionFailures:
          status.engines.AGORA.metrics.connectionFailures +
          status.engines.CLOUDFLARE_SFU.metrics.connectionFailures,
        totalReconnects:
          status.engines.AGORA.metrics.reconnectCount +
          status.engines.CLOUDFLARE_SFU.metrics.reconnectCount,
      },
      byEngine: {
        AGORA: status.engines.AGORA.metrics,
        CLOUDFLARE_SFU: status.engines.CLOUDFLARE_SFU.metrics,
      },
      activeRoomBindings: Array.from(roomBindings.values())
        .filter((b) => b.rtcStatus !== 'ended')
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
        .slice(0, 100),
      recentAuditLogs: auditLogs.slice(0, 60),
      quotaVisibility: status.quotaVisibility,
      generatedAt: new Date().toISOString(),
    };
  }

  // ============================================================================
  // ADMIN MIDDLEWARE (Verified Super Admin + Sliding Window Rate Limit)
  // ============================================================================
  function requireAdminMiddleware(
    req: RtcAuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) {
    if (!deps.isVerifiedAdmin(req)) {
      return res.status(403).json({
        error: 'Forbidden: Verified Super Admin authentication is required for RTC Engine Management.',
      });
    }
    const adminKey = req.firebaseUser?.uid || req.ip || 'admin';
    const now = Date.now();
    const timestamps = (adminRateWindows.get(adminKey) || []).filter(
      (t) => now - t < ADMIN_RATE_LIMIT_WINDOW_MS
    );
    if (timestamps.length >= ADMIN_RATE_LIMIT_MAX_REQUESTS) {
      return res.status(429).json({
        error: 'Too many RTC admin requests. Please wait a moment and try again.',
      });
    }
    timestamps.push(now);
    adminRateWindows.set(adminKey, timestamps);
    return next();
  }

  // ============================================================================
  // ADMIN ROUTER (Mounted at BOTH /api/admin/rtc AND /admin/rtc)
  // ============================================================================
  const adminRouter = express.Router();
  adminRouter.use(requireAdminMiddleware);

  adminRouter.get('/config', (_req: RtcAuthenticatedRequest, res: Response) => {
    res.json({
      success: true,
      config: { ...config, failoverThresholds: { ...config.failoverThresholds } },
      cloudflareConfigured: getCloudflareEnvStatus().configured,
      agoraConfigured: Boolean((process.env.AGORA_APP_ID || '').trim()),
    });
  });

  adminRouter.put('/config', async (req: RtcAuthenticatedRequest, res: Response) => {
    const body = req.body || {};
    const adminUid = req.firebaseUser?.uid || 'admin';
    const adminEmail = req.firebaseUser?.email || 'admin';
    const prevEngine = config.activeEngine;
    const prevMode = config.switchingMode;

    const nextCloudflareEnabled =
      typeof body.cloudflareEnabled === 'boolean'
        ? body.cloudflareEnabled
        : config.cloudflareEnabled;
    const nextDefaultEngine =
      body.defaultEngine !== undefined
        ? normalizeRtcEngineId(body.defaultEngine, config.defaultEngine)
        : config.defaultEngine;
    const nextActiveEngine =
      body.activeEngine !== undefined
        ? normalizeRtcEngineId(body.activeEngine, config.activeEngine)
        : config.activeEngine;
    const nextSwitchingMode =
      body.switchingMode !== undefined
        ? normalizeRtcSwitchingMode(body.switchingMode, config.switchingMode)
        : config.switchingMode;

    // Guardrail: Refuse enabling/switching to Cloudflare if credentials are missing or SFU is unhealthy
    const requiresCloudflareHealth =
      nextCloudflareEnabled &&
      (nextSwitchingMode === 'CLOUDFLARE_ONLY' ||
        nextActiveEngine === 'CLOUDFLARE_SFU' ||
        nextDefaultEngine === 'CLOUDFLARE_SFU');

    if (requiresCloudflareHealth) {
      const cfHealth = await runCloudflareHealthCheck();
      if (cfHealth.status !== 'healthy') {
        appendAuditLog({
          adminUid,
          adminEmail,
          action: 'CONFIG_UPDATED',
          previousEngine: prevEngine,
          newEngine: prevEngine,
          previousMode: prevMode,
          newMode: prevMode,
          success: false,
          details: `Blocked Cloudflare activation: ${cfHealth.details}`,
        });
        return res.status(412).json({
          error: `Cloudflare SFU cannot be activated for production until health check passes: ${cfHealth.details}`,
          cloudflareHealth: cfHealth,
        });
      }
    }

    const rawThresholds: Partial<RtcFailoverThresholds> = body.failoverThresholds || {};
    const nextThresholds: RtcFailoverThresholds = {
      agoraConcurrentRoomsWarning: Math.max(
        1,
        Math.min(100000, Number(rawThresholds.agoraConcurrentRoomsWarning ?? config.failoverThresholds.agoraConcurrentRoomsWarning) || 40)
      ),
      agoraConcurrentRoomsLimit: Math.max(
        1,
        Math.min(100000, Number(rawThresholds.agoraConcurrentRoomsLimit ?? config.failoverThresholds.agoraConcurrentRoomsLimit) || 50)
      ),
      agoraConcurrentParticipantsLimit: Math.max(
        2,
        Math.min(1000000, Number(rawThresholds.agoraConcurrentParticipantsLimit ?? config.failoverThresholds.agoraConcurrentParticipantsLimit) || 250)
      ),
      agoraMonthlyMinutesLimit: Math.max(
        100,
        Math.min(10000000, Number(rawThresholds.agoraMonthlyMinutesLimit ?? config.failoverThresholds.agoraMonthlyMinutesLimit) || 9500)
      ),
      warningPercent: Math.max(
        10,
        Math.min(99, Number(rawThresholds.warningPercent ?? config.failoverThresholds.warningPercent) || 80)
      ),
    };

    config = {
      activeEngine: nextCloudflareEnabled ? nextActiveEngine : 'AGORA',
      defaultEngine: nextCloudflareEnabled ? nextDefaultEngine : 'AGORA',
      cloudflareEnabled: nextCloudflareEnabled,
      switchingMode: nextCloudflareEnabled ? nextSwitchingMode : 'AGORA_ONLY',
      maintenanceMode:
        typeof body.maintenanceMode === 'boolean' ? body.maintenanceMode : config.maintenanceMode,
      maintenanceMessage:
        typeof body.maintenanceMessage === 'string'
          ? sanitizeShortText(body.maintenanceMessage, 240)
          : config.maintenanceMessage,
      failoverThresholds: nextThresholds,
      updatedAt: new Date().toISOString(),
      updatedBy: adminEmail,
      version: config.version + 1,
    };

    appendAuditLog({
      adminUid,
      adminEmail,
      action: 'CONFIG_UPDATED',
      previousEngine: prevEngine,
      newEngine: config.activeEngine,
      previousMode: prevMode,
      newMode: config.switchingMode,
      success: true,
      details: `Updated RTC config (mode=${config.switchingMode}, default=${config.defaultEngine}, cfEnabled=${config.cloudflareEnabled}, maintenance=${config.maintenanceMode}). Existing rooms remain on their original engine.`,
    });

    res.json({
      success: true,
      status: buildStatusResponse(),
    });
  });

  adminRouter.get('/status', (_req: RtcAuthenticatedRequest, res: Response) => {
    res.json({
      success: true,
      ...buildStatusResponse(),
    });
  });

  adminRouter.post('/health-check', async (req: RtcAuthenticatedRequest, res: Response) => {
    const target = req.body?.engine ? normalizeRtcEngineId(req.body.engine) : null;
    const adminUid = req.firebaseUser?.uid || 'admin';
    const adminEmail = req.firebaseUser?.email || 'admin';

    const results: Partial<Record<RtcEngineId, RtcEngineHealthSnapshot>> = {};
    if (!target || target === 'AGORA') {
      results.AGORA = await runAgoraHealthCheck();
    }
    if (!target || target === 'CLOUDFLARE_SFU') {
      results.CLOUDFLARE_SFU = await runCloudflareHealthCheck();
    }

    appendAuditLog({
      adminUid,
      adminEmail,
      action: 'HEALTH_CHECK',
      previousEngine: config.activeEngine,
      newEngine: config.activeEngine,
      success: Boolean(
        (!results.AGORA || results.AGORA.status === 'healthy') &&
          (!results.CLOUDFLARE_SFU || results.CLOUDFLARE_SFU.status === 'healthy')
      ),
      details: [
        results.AGORA ? `Agora=${results.AGORA.status}` : null,
        results.CLOUDFLARE_SFU ? `CloudflareSFU=${results.CLOUDFLARE_SFU.status} (${results.CLOUDFLARE_SFU.details})` : null,
      ]
        .filter(Boolean)
        .join(' | '),
    });

    res.json({
      success: true,
      results,
      status: buildStatusResponse(),
    });
  });

  adminRouter.post('/test-connection', async (req: RtcAuthenticatedRequest, res: Response) => {
    const engine = normalizeRtcEngineId(req.body?.engine, 'CLOUDFLARE_SFU');
    const adminUid = req.firebaseUser?.uid || 'admin';
    const adminEmail = req.firebaseUser?.email || 'admin';

    if (engine === 'AGORA') {
      const health = await runAgoraHealthCheck();
      const testToken = deps.mintAgoraRtcToken(`lenzo_admin_test_${Date.now()}`, adminUid, 'broadcaster', 300);
      appendAuditLog({
        adminUid,
        adminEmail,
        action: 'TEST_CONNECTION',
        newEngine: 'AGORA',
        success: health.status === 'healthy',
        details: `Agora connection test: ${health.details}`,
      });
      return res.json({
        success: health.status === 'healthy',
        engine: 'AGORA',
        health,
        credentialsGenerated: Boolean(testToken.configured),
        latencyMs: health.latencyMs,
        message: health.details,
      });
    }

    // Real Cloudflare Realtime SFU session handshake test
    const health = await runCloudflareHealthCheck();
    let testSessionId: string | null = null;
    if (health.status === 'healthy') {
      const sessionResp = await callCloudflareSfuApi('POST', '/sessions/new', undefined, 7500);
      if (sessionResp.ok && sessionResp.data?.sessionId) {
        testSessionId = String(sessionResp.data.sessionId);
      }
    }

    appendAuditLog({
      adminUid,
      adminEmail,
      action: 'TEST_CONNECTION',
      newEngine: 'CLOUDFLARE_SFU',
      success: health.status === 'healthy' && Boolean(testSessionId),
      details:
        health.status === 'healthy' && testSessionId
          ? `Cloudflare Realtime SFU session created successfully (${health.latencyMs}ms).`
          : `Cloudflare connection test failed: ${health.details}`,
    });

    return res.json({
      success: health.status === 'healthy' && Boolean(testSessionId),
      engine: 'CLOUDFLARE_SFU',
      health,
      credentialsGenerated: Boolean(testSessionId),
      sessionPreview: testSessionId ? `${testSessionId.slice(0, 10)}...` : null,
      latencyMs: health.latencyMs,
      message: health.details,
    });
  });

  adminRouter.post('/activate-engine', async (req: RtcAuthenticatedRequest, res: Response) => {
    const engine = normalizeRtcEngineId(req.body?.engine, 'AGORA');
    const requestedMode: RtcSwitchingMode | undefined = req.body?.switchingMode
      ? normalizeRtcSwitchingMode(req.body.switchingMode)
      : undefined;
    const setAsDefault = req.body?.setAsDefault !== false;
    const adminUid = req.firebaseUser?.uid || 'admin';
    const adminEmail = req.firebaseUser?.email || 'admin';
    const prevEngine = config.activeEngine;
    const prevMode = config.switchingMode;

    if (engine === 'CLOUDFLARE_SFU') {
      const cfHealth = await runCloudflareHealthCheck();
      if (cfHealth.status !== 'healthy') {
        appendAuditLog({
          adminUid,
          adminEmail,
          action: 'ACTIVATE_ENGINE',
          previousEngine: prevEngine,
          newEngine: prevEngine,
          success: false,
          details: `Refused activating Cloudflare SFU: ${cfHealth.details}`,
        });
        return res.status(412).json({
          error: `Cannot activate Cloudflare WebRTC SFU until server health check is healthy: ${cfHealth.details}`,
          health: cfHealth,
        });
      }

      const nextMode: RtcSwitchingMode =
        requestedMode || (setAsDefault ? 'CLOUDFLARE_ONLY' : config.switchingMode);

      config = {
        ...config,
        cloudflareEnabled: true,
        activeEngine: nextMode === 'CLOUDFLARE_ONLY' ? 'CLOUDFLARE_SFU' : config.activeEngine,
        defaultEngine: setAsDefault ? 'CLOUDFLARE_SFU' : config.defaultEngine,
        switchingMode: nextMode,
        updatedAt: new Date().toISOString(),
        updatedBy: adminEmail,
        version: config.version + 1,
      };

      appendAuditLog({
        adminUid,
        adminEmail,
        action:
          nextMode === 'AUTOMATIC' ? 'ACTIVATE_AUTOMATIC_SWITCHING' : 'ACTIVATE_ENGINE',
        previousEngine: prevEngine,
        newEngine: config.activeEngine,
        previousMode: prevMode,
        newMode: config.switchingMode,
        success: true,
        details: `Activated Cloudflare SFU (mode=${config.switchingMode}, default=${config.defaultEngine}). Active Agora rooms continue uninterrupted.`,
      });

      return res.json({ success: true, status: buildStatusResponse() });
    }

    // Activate / Return to Agora (Instant Safe Rollback)
    const nextMode: RtcSwitchingMode =
      requestedMode === 'AUTOMATIC' && config.cloudflareEnabled ? 'AUTOMATIC' : 'AGORA_ONLY';

    config = {
      ...config,
      activeEngine: 'AGORA',
      defaultEngine: 'AGORA',
      switchingMode: nextMode,
      updatedAt: new Date().toISOString(),
      updatedBy: adminEmail,
      version: config.version + 1,
    };

    appendAuditLog({
      adminUid,
      adminEmail,
      action: 'RETURN_TO_AGORA',
      previousEngine: prevEngine,
      newEngine: 'AGORA',
      previousMode: prevMode,
      newMode: config.switchingMode,
      success: true,
      details: `Returned production default engine to AGORA (mode=${config.switchingMode}). Existing Cloudflare rooms finish cleanly on their original engine.`,
    });

    return res.json({ success: true, status: buildStatusResponse() });
  });

  adminRouter.post('/disable-engine', (req: RtcAuthenticatedRequest, res: Response) => {
    const engine = normalizeRtcEngineId(req.body?.engine, 'CLOUDFLARE_SFU');
    const adminUid = req.firebaseUser?.uid || 'admin';
    const adminEmail = req.firebaseUser?.email || 'admin';
    const prevEngine = config.activeEngine;
    const prevMode = config.switchingMode;

    if (engine === 'AGORA') {
      return res.status(400).json({
        error: 'Agora is the protected permanent fallback engine and cannot be disabled.',
      });
    }

    config = {
      ...config,
      cloudflareEnabled: false,
      activeEngine: 'AGORA',
      defaultEngine: 'AGORA',
      switchingMode: 'AGORA_ONLY',
      updatedAt: new Date().toISOString(),
      updatedBy: adminEmail,
      version: config.version + 1,
    };

    appendAuditLog({
      adminUid,
      adminEmail,
      action: 'DISABLE_ENGINE',
      previousEngine: prevEngine,
      newEngine: 'AGORA',
      previousMode: prevMode,
      newMode: 'AGORA_ONLY',
      success: true,
      details: 'Disabled Cloudflare SFU and locked all new rooms to AGORA_ONLY.',
    });

    return res.json({ success: true, status: buildStatusResponse() });
  });

  adminRouter.get('/analytics', (_req: RtcAuthenticatedRequest, res: Response) => {
    res.json({
      success: true,
      ...buildAnalyticsResponse(),
    });
  });

  // Admin-only Isolated Cloudflare SFU Test Room creation (never visible in public home feed)
  adminRouter.post('/test-rooms', async (req: RtcAuthenticatedRequest, res: Response) => {
    const adminUid = req.firebaseUser?.uid || 'admin';
    const adminEmail = req.firebaseUser?.email || 'admin';
    const requestedEngine = normalizeRtcEngineId(req.body?.engine, 'CLOUDFLARE_SFU');

    if (requestedEngine === 'CLOUDFLARE_SFU') {
      const cfHealth = await runCloudflareHealthCheck();
      if (cfHealth.status !== 'healthy') {
        return res.status(412).json({
          error: `Cloudflare SFU test room requires healthy Cloudflare Realtime SFU credentials: ${cfHealth.details}`,
          health: cfHealth,
        });
      }
    }

    const customId = sanitizeShortText(req.body?.roomId, 64).replace(/[^a-zA-Z0-9_-]/g, '');
    const roomId = customId
      ? `cf_test_${customId}`
      : `cf_test_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;

    const binding = ensureRoomBinding({
      roomId,
      roomKind: 'test',
      hostId: adminUid,
      isTestRoom: true,
      requestedEngine,
      isAdmin: true,
    });

    appendAuditLog({
      adminUid,
      adminEmail,
      action: 'TEST_ROOM_CREATED',
      newEngine: binding.rtcEngine,
      success: true,
      details: `Created isolated ${binding.rtcEngine} test room "${roomId}" (hidden from production users).`,
    });

    return res.json({
      success: true,
      room: binding,
    });
  });

  adminRouter.delete('/test-rooms/:roomId', (req: RtcAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeShortText(req.params.roomId, 128);
    const binding = roomBindings.get(roomId);
    if (!binding || !binding.isTestRoom) {
      return res.status(404).json({ error: 'Isolated test room not found.' });
    }
    markRoomEnded(roomId);
    return res.json({ success: true, roomId });
  });

  // ============================================================================
  // ROOM-LEVEL RTC API ROUTER (/api/rtc/*)
  // ============================================================================
  const rtcRouter = express.Router();

  // Create RTC room binding (server-authoritative engine assignment)
  rtcRouter.post('/rooms', (req: RtcAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeShortText(req.body?.roomId, 128);
    const roomKind: RtcRoomKind =
      req.body?.roomKind === 'live'
        ? 'live'
        : req.body?.roomKind === 'test'
        ? 'test'
        : 'party';
    const hostId = req.firebaseUser?.uid || sanitizeShortText(req.body?.hostId, 128);
    if (!roomId || !hostId) {
      return res.status(400).json({ error: 'roomId and authenticated hostId are required.' });
    }
    if (config.maintenanceMode && !deps.isVerifiedAdmin(req)) {
      return res.status(503).json({
        error: config.maintenanceMessage || 'RTC rooms are temporarily in maintenance mode.',
      });
    }

    const isAdmin = deps.isVerifiedAdmin(req);
    const isTestRoom = Boolean(req.body?.isTestRoom && isAdmin);
    const requestedEngine =
      isTestRoom && req.body?.engine ? normalizeRtcEngineId(req.body.engine) : undefined;

    const binding = ensureRoomBinding({
      roomId,
      roomKind,
      hostId,
      isTestRoom,
      requestedEngine,
      isAdmin,
    });

    res.json({ success: true, room: binding });
  });

  const roomClientDiagnostics = new Map<
    string,
    {
      roomId: string;
      iceConnectionState: string;
      connectionState: string;
      iceTransportPolicy: string;
      audioBitrateKbps: number;
      bytesSentAudio: number;
      bytesRecvAudio: number;
      hasLocalAudio: boolean;
      remoteCount: number;
      ts: number;
    }
  >();

  // Get sticky engine info for an existing room
  rtcRouter.get('/rooms/:roomId/engine', (req: RtcAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeShortText(req.params.roomId, 128);
    const binding = roomBindings.get(roomId);
    const liveTracks = pruneStaleCloudflareTracks(roomId);
    const diagCutoff = Date.now() - 120_000;
    const recentDiagnostics: Array<{
      iceConnectionState: string;
      connectionState: string;
      iceTransportPolicy: string;
      audioBitrateKbps: number;
      bytesSentAudio: number;
      bytesRecvAudio: number;
      hasLocalAudio: boolean;
      remoteCount: number;
      ts: number;
    }> = [];
    for (const [key, entry] of Array.from(roomClientDiagnostics.entries())) {
      if (entry.ts < diagCutoff) {
        roomClientDiagnostics.delete(key);
        continue;
      }
      if (entry.roomId === roomId) {
        recentDiagnostics.push({
          iceConnectionState: entry.iceConnectionState,
          connectionState: entry.connectionState,
          iceTransportPolicy: entry.iceTransportPolicy,
          audioBitrateKbps: entry.audioBitrateKbps,
          bytesSentAudio: entry.bytesSentAudio,
          bytesRecvAudio: entry.bytesRecvAudio,
          hasLocalAudio: entry.hasLocalAudio,
          remoteCount: entry.remoteCount,
          ts: entry.ts,
        });
      }
    }
    if (binding) {
      return res.json({
        success: true,
        found: true,
        roomId: binding.roomId,
        rtcEngine: binding.rtcEngine,
        rtcProvider: binding.rtcProvider,
        rtcStatus: binding.rtcStatus,
        isTestRoom: binding.isTestRoom,
        createdAt: binding.createdAt,
        publishedTrackCount: liveTracks.length,
        recentDiagnostics,
      });
    }
    // Unbound/rehydrated room -> report current active engine policy (Agora when AGORA_ONLY/unhealthy, Cloudflare when healthy & active)
    const fallbackDecision = resolveEngineForNewRoom();
    return res.json({
      success: true,
      found: false,
      roomId,
      rtcEngine: fallbackDecision.engine,
      rtcProvider: engineIdToProviderSlug(fallbackDecision.engine),
      rtcStatus: 'active',
      isTestRoom: false,
    });
  });

  // Join RTC room (enforces sticky room engine)
  rtcRouter.post('/rooms/:roomId/join', (req: RtcAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeShortText(req.params.roomId, 128);
    const userId = req.firebaseUser?.uid || sanitizeShortText(req.body?.userId, 128);
    if (!roomId || !userId) {
      return res.status(400).json({ error: 'roomId and userId are required.' });
    }
    let binding = roomBindings.get(roomId);
    if (!binding || binding.rtcStatus === 'ended') {
      binding = ensureRoomBinding({
        roomId,
        roomKind: req.body?.roomKind === 'live' ? 'live' : 'party',
        hostId: sanitizeShortText(req.body?.hostId, 128) || userId,
      });
    }

    if (binding.isTestRoom && !deps.isVerifiedAdmin(req)) {
      // Allow a second admin device or explicitly shared test room join only when signed in
      if (!req.firebaseUser) {
        return res.status(401).json({ error: 'Sign in required to join an isolated RTC test room.' });
      }
    }

    if (binding.hostId && userId !== binding.hostId && deps.isUserBlockedBy(binding.hostId, userId)) {
      return res.status(403).json({ error: 'Access denied: you are blocked by the room host.' });
    }

    recordParticipantJoin(roomId, userId, binding.rtcEngine);
    res.json({ success: true, room: binding });
  });

  // Leave RTC room
  rtcRouter.post('/rooms/:roomId/leave', (req: RtcAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeShortText(req.params.roomId, 128);
    const userId = req.firebaseUser?.uid || sanitizeShortText(req.body?.userId, 128);
    if (roomId && userId) {
      recordParticipantLeave(roomId, userId);
    }
    res.json({ success: true, roomId });
  });

  // Reconnect participant on the room's ORIGINAL sticky engine (never changes engine!)
  rtcRouter.post('/rooms/:roomId/reconnect', (req: RtcAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeShortText(req.params.roomId, 128);
    const userId = req.firebaseUser?.uid || sanitizeShortText(req.body?.userId, 128);
    const binding = roomBindings.get(roomId);
    const engine: RtcEngineId = binding?.rtcEngine || 'AGORA';

    totals[engine].reconnectCount += 1;
    if (binding && binding.rtcStatus !== 'ended') {
      binding.rtcStatus = 'active';
      binding.updatedAt = new Date().toISOString();
      if (userId && !binding.participantIds.includes(userId)) {
        binding.participantIds.push(userId);
      }
    }
    persistState();

    res.json({
      success: true,
      roomId,
      rtcEngine: engine,
      rtcProvider: engineIdToProviderSlug(engine),
      stickyEnforced: true,
    });
  });

  // Generate secure RTC token for the room's sticky engine
  rtcRouter.post('/rooms/:roomId/token', async (req: RtcAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeShortText(req.params.roomId, 128);
    const userId = req.firebaseUser?.uid || sanitizeShortText(req.body?.userId, 128);
    const rawRole = String(req.body?.role || 'audience').toLowerCase();
    const requestedRole: 'host' | 'speaker' | 'audience' =
      rawRole === 'host' || rawRole === 'broadcaster'
        ? 'host'
        : rawRole === 'speaker'
        ? 'speaker'
        : 'audience';

    if (!roomId || !userId) {
      return res.status(400).json({ error: 'roomId and userId are required.' });
    }

    const authoritativeRole = deps.resolveAuthoritativeRoomRole?.(roomId, userId) ?? null;
    const role: 'host' | 'speaker' | 'audience' = authoritativeRole || requestedRole;

    let binding = roomBindings.get(roomId);
    if (!binding || binding.rtcStatus === 'ended') {
      binding = ensureRoomBinding({
        roomId,
        roomKind: req.body?.roomKind === 'live' ? 'live' : 'party',
        hostId: sanitizeShortText(req.body?.hostId, 128) || userId,
      });
    }
    const engine: RtcEngineId = binding.rtcEngine;

    if (binding?.hostId && userId !== binding.hostId && deps.isUserBlockedBy(binding.hostId, userId)) {
      return res.status(403).json({ error: 'Access denied: you are blocked by the room host.' });
    }

    if (engine === 'AGORA') {
      const channelName = sanitizeShortText(req.body?.channelName, 64) || roomId;
      const agoraRole: 'broadcaster' | 'audience' = role === 'audience' ? 'audience' : 'broadcaster';
      const minted = deps.mintAgoraRtcToken(channelName, userId, agoraRole, 3600);
      return res.json({
        success: minted.configured,
        engine: 'AGORA',
        provider: 'agora',
        canPublish: role !== 'audience',
        ...minted,
      });
    }

    // Cloudflare Realtime SFU: issue signed backend proxy token (never expose Cloudflare API secrets!)
    const cfEnv = getCloudflareEnvStatus();
    if (!cfEnv.configured) {
      return res.status(503).json({
        success: false,
        engine: 'CLOUDFLARE_SFU',
        provider: 'cloudflare_sfu',
        error: `Cloudflare Realtime SFU is not configured on backend server: ${cfEnv.missingEnvVars.join(', ')}`,
      });
    }

    const signed = signRoomRtcToken({
      roomId,
      userId,
      role,
      engine: 'CLOUDFLARE_SFU',
      isTestRoom: Boolean(binding?.isTestRoom),
    });
    const iceServers = await buildIceServersForClient();

    return res.json({
      success: true,
      engine: 'CLOUDFLARE_SFU',
      provider: 'cloudflare_sfu',
      roomId,
      userId,
      role,
      rtcSessionToken: signed.token,
      expiresAt: signed.expiresAt,
      iceServers,
      proxyEndpoints: {
        createSession: '/api/rtc/cloudflare/sessions',
        tracksTemplate: '/api/rtc/cloudflare/sessions/:sessionId/tracks',
        renegotiateTemplate: '/api/rtc/cloudflare/sessions/:sessionId/renegotiate',
        roomTracks: `/api/rtc/rooms/${encodeURIComponent(roomId)}/cloudflare-tracks`,
      },
    });
  });

  // Real client connection quality & failure telemetry reporting
  rtcRouter.post('/rooms/:roomId/telemetry', (req: RtcAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeShortText(req.params.roomId, 128);
    const binding = roomBindings.get(roomId);
    const engine: RtcEngineId = binding?.rtcEngine || normalizeRtcEngineId(req.body?.engine, 'AGORA');

    if (req.body?.connectionFailed) {
      totals[engine].connectionFailures += 1;
      persistState();
    }

    const score = Number(req.body?.qualityScore);
    const latencyMs =
      typeof req.body?.rttMs === 'number' && Number.isFinite(req.body.rttMs)
        ? Math.max(0, Math.min(15000, req.body.rttMs))
        : null;

    if (Number.isFinite(score) && score >= 1 && score <= 5) {
      qualitySamples[engine].push({ score, latencyMs, ts: Date.now() });
      if (qualitySamples[engine].length > 200) {
        qualitySamples[engine].shift();
      }
    }

    if (roomId && typeof req.body?.iceConnectionState === 'string') {
      const diagKey = `${roomId}:${req.firebaseUser?.uid || sanitizeShortText(req.body?.clientKey, 48) || 'anon'}`;
      roomClientDiagnostics.set(diagKey, {
        roomId,
        iceConnectionState: sanitizeShortText(req.body.iceConnectionState, 32) || 'unknown',
        connectionState: sanitizeShortText(req.body.connectionState, 32) || 'unknown',
        iceTransportPolicy: sanitizeShortText(req.body.iceTransportPolicy, 16) || 'all',
        audioBitrateKbps: Math.max(0, Number(req.body.audioBitrateKbps) || 0),
        bytesSentAudio: Math.max(0, Number(req.body.bytesSentAudio) || 0),
        bytesRecvAudio: Math.max(0, Number(req.body.bytesRecvAudio) || 0),
        hasLocalAudio: Boolean(req.body.hasLocalAudio),
        remoteCount: Math.max(0, Number(req.body.remoteCount) || 0),
        ts: Date.now(),
      });
      if (roomClientDiagnostics.size > 100) {
        const oldestKey = roomClientDiagnostics.keys().next().value;
        if (oldestKey) roomClientDiagnostics.delete(oldestKey);
      }
    }

    res.json({ success: true });
  });

  // ============================================================================
  // CLOUDFLARE REALTIME SFU BACKEND PROXY ROUTES (Secrets Stay Strictly Server-Side)
  // ============================================================================
  function extractRtcToken(req: Request): string {
    const header = req.headers['x-rtc-session-token'];
    if (typeof header === 'string' && header.trim()) return header.trim();
    if (typeof req.body?.rtcSessionToken === 'string' && req.body.rtcSessionToken.trim()) {
      return req.body.rtcSessionToken.trim();
    }
    if (typeof req.query?.rtcSessionToken === 'string' && req.query.rtcSessionToken.trim()) {
      return req.query.rtcSessionToken.trim();
    }
    return '';
  }

  const cloudflareTrackPullFailures = new Map<string, number>();

  const CLOUDFLARE_SESSION_IDLE_TTL_MS = 20 * 60_000;

  function pruneStaleCloudflareTracks(roomId: string): CloudflarePublishedTrackRecord[] {
    const roomTracks = cloudflareRoomTracks.get(roomId);
    if (!roomTracks) return [];
    const now = Date.now();
    for (const [trackKey, rec] of Array.from(roomTracks.entries())) {
      const session = cloudflareSessions.get(rec.sessionId);
      if (!session || now - session.lastActivityAt > CLOUDFLARE_SESSION_IDLE_TTL_MS) {
        roomTracks.delete(trackKey);
        cloudflareTrackPullFailures.delete(trackKey);
        if (session && now - session.lastActivityAt > CLOUDFLARE_SESSION_IDLE_TTL_MS) {
          cloudflareSessions.delete(rec.sessionId);
        }
      }
    }
    if (roomTracks.size === 0) {
      cloudflareRoomTracks.delete(roomId);
      return [];
    }
    return Array.from(roomTracks.values());
  }

  function clearUserTracksInRoom(roomId: string, userId: string, keepSessionId?: string) {
    if (!roomId || !userId) return;
    const roomTracks = cloudflareRoomTracks.get(roomId);
    if (roomTracks) {
      for (const [tKey, tRec] of Array.from(roomTracks.entries())) {
        if (tRec.userId === userId && (!keepSessionId || tRec.sessionId !== keepSessionId)) {
          roomTracks.delete(tKey);
          cloudflareTrackPullFailures.delete(tKey);
        }
      }
      if (roomTracks.size === 0) {
        cloudflareRoomTracks.delete(roomId);
      }
    }
    for (const [oldSid, oldSession] of Array.from(cloudflareSessions.entries())) {
      if (
        oldSession.roomId === roomId &&
        oldSession.userId === userId &&
        (!keepSessionId || oldSid !== keepSessionId)
      ) {
        cloudflareSessions.delete(oldSid);
      }
    }
  }

  async function buildIceServersForClient(): Promise<
    Array<{ urls: string | string[]; username?: string; credential?: string }>
  > {
    const baseStun: Array<{ urls: string | string[]; username?: string; credential?: string }> = [
      { urls: 'stun:stun.cloudflare.com:3478' },
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun.relay.metered.ca:80' },
    ];

    // Always provide TCP/TLS port 80 & 443 TURN relays so mobile 4G/5G CGNAT carriers
    // that block/throttle UDP port 1473 to Cloudflare SFU still establish voice cleanly!
    const fallbackTurn: Array<{ urls: string | string[]; username?: string; credential?: string }> = [];
    const customTurnUrls = (process.env.TURN_URLS || '')
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean);
    if (customTurnUrls.length > 0) {
      fallbackTurn.push({
        urls: customTurnUrls,
        ...(process.env.TURN_USERNAME ? { username: process.env.TURN_USERNAME } : {}),
        ...(process.env.TURN_CREDENTIAL ? { credential: process.env.TURN_CREDENTIAL } : {}),
      });
    } else {
      fallbackTurn.push(
        {
          urls: 'turn:openrelay.metered.ca:80',
          username: 'openrelayproject',
          credential: 'openrelayproject',
        },
        {
          urls: 'turn:openrelay.metered.ca:80?transport=tcp',
          username: 'openrelayproject',
          credential: 'openrelayproject',
        },
        {
          urls: 'turn:openrelay.metered.ca:443',
          username: 'openrelayproject',
          credential: 'openrelayproject',
        },
        {
          urls: 'turn:openrelay.metered.ca:443?transport=tcp',
          username: 'openrelayproject',
          credential: 'openrelayproject',
        },
        {
          urls: 'turns:openrelay.metered.ca:443?transport=tcp',
          username: 'openrelayproject',
          credential: 'openrelayproject',
        }
      );
    }

    const turnTokenId = stripWrappingQuotes(
      process.env.CLOUDFLARE_TURN_TOKEN_ID || process.env.CLOUDFLARE_TURN_KEY_ID
    );
    const turnApiToken = stripBearerPrefix(
      process.env.CLOUDFLARE_TURN_API_TOKEN || process.env.CLOUDFLARE_TURN_SECRET
    );
    if (!turnTokenId || !turnApiToken) {
      return [...baseStun, ...fallbackTurn];
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2200);
    try {
      const resp = await fetch(
        `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(
          turnTokenId
        )}/credentials/generate-ice-servers`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${turnApiToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ ttl: 3600 }),
          signal: controller.signal,
        }
      );
      if (resp.ok) {
        const data: any = await resp.json().catch(() => null);
        if (Array.isArray(data?.iceServers) && data.iceServers.length > 0) {
          return [...data.iceServers, ...baseStun, ...fallbackTurn];
        }
      }
    } catch {
      // Fall back smoothly to base STUN + TCP/TLS 443 TURN servers if Cloudflare TURN API is unavailable
    } finally {
      clearTimeout(timer);
    }
    return [...baseStun, ...fallbackTurn];
  }

  // Ultra-fast single-roundtrip Cloudflare SFU bootstrap:
  // Combines /join + /token + Cloudflare /sessions/new + current live room tracks into 1 HTTP request!
  rtcRouter.post('/cloudflare/bootstrap', async (req: RtcAuthenticatedRequest, res: Response) => {
    const roomId = sanitizeShortText(req.body?.roomId, 128);
    const userId = req.firebaseUser?.uid || sanitizeShortText(req.body?.userId, 128);
    const rawRole = String(req.body?.role || 'audience').toLowerCase();
    const requestedRole: 'host' | 'speaker' | 'audience' =
      rawRole === 'host' || rawRole === 'broadcaster'
        ? 'host'
        : rawRole === 'speaker'
        ? 'speaker'
        : 'audience';

    if (!roomId || !userId) {
      return res.status(400).json({ error: 'roomId and userId are required.' });
    }

    const authoritativeRole = deps.resolveAuthoritativeRoomRole?.(roomId, userId) ?? null;
    const role: 'host' | 'speaker' | 'audience' = authoritativeRole || requestedRole;

    let binding = roomBindings.get(roomId);
    if (!binding || binding.rtcStatus === 'ended') {
      binding = ensureRoomBinding({
        roomId,
        roomKind: req.body?.roomKind === 'live' ? 'live' : 'party',
        hostId: sanitizeShortText(req.body?.hostId, 128) || userId,
      });
    }

    if (binding.isTestRoom && !deps.isVerifiedAdmin(req) && !req.firebaseUser) {
      return res.status(401).json({ error: 'Sign in required to join an isolated RTC test room.' });
    }

    if (binding.hostId && userId !== binding.hostId && deps.isUserBlockedBy(binding.hostId, userId)) {
      return res.status(403).json({ error: 'Access denied: you are blocked by the room host.' });
    }

    if (binding.rtcEngine !== 'CLOUDFLARE_SFU') {
      return res.status(409).json({
        success: false,
        engine: binding.rtcEngine,
        error: `Room is bound to ${binding.rtcEngine}, not CLOUDFLARE_SFU.`,
      });
    }

    const cfEnv = getCloudflareEnvStatus();
    if (!cfEnv.configured) {
      return res.status(503).json({
        success: false,
        engine: 'CLOUDFLARE_SFU',
        error: `Cloudflare Realtime SFU is not configured on backend server: ${cfEnv.missingEnvVars.join(', ')}`,
      });
    }

    recordParticipantJoin(roomId, userId, 'CLOUDFLARE_SFU');

    const [sfuResp, iceServers] = await Promise.all([
      callCloudflareSfuApi('POST', '/sessions/new', undefined, 8000),
      buildIceServersForClient(),
    ]);

    if (!sfuResp.ok || !sfuResp.data?.sessionId) {
      totals.CLOUDFLARE_SFU.connectionFailures += 1;
      persistState();
      return res.status(sfuResp.status || 502).json({
        success: false,
        error: sfuResp.error || 'Failed to create Cloudflare Realtime SFU session.',
      });
    }

    const sessionId = String(sfuResp.data.sessionId);
    clearUserTracksInRoom(roomId, userId, sessionId);

    const signed = signRoomRtcToken({
      roomId,
      userId,
      role,
      engine: 'CLOUDFLARE_SFU',
      isTestRoom: Boolean(binding.isTestRoom),
    });

    cloudflareSessions.set(sessionId, {
      sessionId,
      roomId,
      userId,
      userName: sanitizeShortText(req.body?.userName, 64) || req.firebaseUser?.name || userId,
      role,
      createdAt: Date.now(),
      lastActivityAt: Date.now(),
    });

    const tracks = pruneStaleCloudflareTracks(roomId);

    return res.json({
      success: true,
      engine: 'CLOUDFLARE_SFU',
      provider: 'cloudflare_sfu',
      roomId,
      userId,
      role,
      rtcSessionToken: signed.token,
      expiresAt: signed.expiresAt,
      sessionId,
      iceServers,
      tracks,
      latencyMs: sfuResp.latencyMs,
    });
  });

  // In-place seat role transition on an existing Cloudflare SFU session (zero disconnect / zero audio drop!)
  rtcRouter.post(
    '/cloudflare/sessions/:sessionId/role',
    (req: RtcAuthenticatedRequest, res: Response) => {
      const tokenCheck = verifyRoomRtcToken(extractRtcToken(req));
      if (!tokenCheck.valid || !tokenCheck.payload) {
        return res.status(401).json({ error: tokenCheck.error || 'Unauthorized RTC session token.' });
      }
      const sessionId = sanitizeShortText(req.params.sessionId, 160);
      const ownership = cloudflareSessions.get(sessionId);
      if (
        !ownership ||
        ownership.userId !== tokenCheck.payload.userId ||
        ownership.roomId !== tokenCheck.payload.roomId
      ) {
        return res.status(403).json({ error: 'Cloudflare SFU session ownership mismatch.' });
      }

      const rawRole = String(req.body?.role || 'audience').toLowerCase();
      const requestedNextRole: 'host' | 'speaker' | 'audience' =
        rawRole === 'host' || rawRole === 'broadcaster'
          ? 'host'
          : rawRole === 'speaker'
          ? 'speaker'
          : 'audience';

      const authoritativeNextRole =
        deps.resolveAuthoritativeRoomRole?.(ownership.roomId, ownership.userId) ?? null;
      const nextRole: 'host' | 'speaker' | 'audience' = authoritativeNextRole || requestedNextRole;

      ownership.role = nextRole;
      ownership.lastActivityAt = Date.now();

      if (nextRole === 'audience') {
        const roomTracks = cloudflareRoomTracks.get(ownership.roomId);
        if (roomTracks) {
          for (const [tKey, tRec] of Array.from(roomTracks.entries())) {
            if (tRec.userId === ownership.userId) {
              roomTracks.delete(tKey);
              cloudflareTrackPullFailures.delete(tKey);
            }
          }
          if (roomTracks.size === 0) {
            cloudflareRoomTracks.delete(ownership.roomId);
          }
        }
      }

      const binding = roomBindings.get(ownership.roomId);
      const refreshed = signRoomRtcToken({
        roomId: ownership.roomId,
        userId: ownership.userId,
        role: nextRole,
        engine: 'CLOUDFLARE_SFU',
        isTestRoom: Boolean(binding?.isTestRoom),
      });

      return res.json({
        success: true,
        sessionId,
        role: nextRole,
        rtcSessionToken: refreshed.token,
        expiresAt: refreshed.expiresAt,
      });
    }
  );

  rtcRouter.post('/cloudflare/sessions', async (req: RtcAuthenticatedRequest, res: Response) => {
    const tokenCheck = verifyRoomRtcToken(extractRtcToken(req));
    if (!tokenCheck.valid || !tokenCheck.payload) {
      return res.status(401).json({ error: tokenCheck.error || 'Unauthorized RTC session token.' });
    }
    const { roomId, userId, role } = tokenCheck.payload;
    const sfuResp = await callCloudflareSfuApi('POST', '/sessions/new', undefined, 8000);
    if (!sfuResp.ok || !sfuResp.data?.sessionId) {
      totals.CLOUDFLARE_SFU.connectionFailures += 1;
      persistState();
      return res.status(sfuResp.status || 502).json({
        error: sfuResp.error || 'Failed to create Cloudflare Realtime SFU session.',
      });
    }

    const sessionId = String(sfuResp.data.sessionId);

    // Prune any prior stale Cloudflare SFU sessions & published tracks for this same (roomId, userId)
    // so reconnecting or switching seat/role NEVER leaves dead tracks that poison remote listeners!
    clearUserTracksInRoom(roomId, userId, sessionId);

    cloudflareSessions.set(sessionId, {
      sessionId,
      roomId,
      userId,
      userName: sanitizeShortText(req.body?.userName, 64) || req.firebaseUser?.name || userId,
      role,
      createdAt: Date.now(),
      lastActivityAt: Date.now(),
    });

    return res.json({
      success: true,
      sessionId,
      roomId,
      latencyMs: sfuResp.latencyMs,
    });
  });

  rtcRouter.post(
    '/cloudflare/sessions/:sessionId/tracks',
    async (req: RtcAuthenticatedRequest, res: Response) => {
      const tokenCheck = verifyRoomRtcToken(extractRtcToken(req));
      if (!tokenCheck.valid || !tokenCheck.payload) {
        return res.status(401).json({ error: tokenCheck.error || 'Unauthorized RTC session token.' });
      }
      const sessionId = sanitizeShortText(req.params.sessionId, 160);
      const ownership = cloudflareSessions.get(sessionId);
      if (
        !ownership ||
        ownership.userId !== tokenCheck.payload.userId ||
        ownership.roomId !== tokenCheck.payload.roomId
      ) {
        return res.status(403).json({ error: 'Cloudflare SFU session ownership mismatch.' });
      }

      const { sessionDescription, tracks } = req.body || {};
      if (!Array.isArray(tracks) || tracks.length === 0) {
        return res.status(400).json({ error: 'At least one track descriptor is required.' });
      }

      // Enforce audience cannot publish local tracks
      const hasLocalTracks = tracks.some((t: any) => t?.location === 'local');
      if (hasLocalTracks && ownership.role === 'audience') {
        return res.status(403).json({
          error: 'Audience role cannot publish local tracks. Request speaker/host role first.',
        });
      }

      // Send strict Cloudflare Realtime SFU schema (strip internal metadata like 'kind')
      const sanitizedTracks = tracks.map((t: any) =>
        t?.location === 'local'
          ? {
              location: 'local',
              mid: t.mid,
              trackName: String(t.trackName || '').trim(),
            }
          : {
              location: 'remote',
              sessionId: String(t.sessionId || '').trim(),
              trackName: String(t.trackName || '').trim(),
            }
      );

      const payload: Record<string, unknown> = { tracks: sanitizedTracks };
      if (sessionDescription) {
        payload.sessionDescription = sessionDescription;
      }

      const sfuResp = await callCloudflareSfuApi(
        'POST',
        `/sessions/${encodeURIComponent(sessionId)}/tracks/new`,
        payload,
        8000
      );
      const recordTrackPullFailure = (trackKey: string) => {
        const roomTracksMap = cloudflareRoomTracks.get(ownership.roomId);
        const rec = roomTracksMap?.get(trackKey);
        if (!rec) return;
        const count = (cloudflareTrackPullFailures.get(trackKey) || 0) + 1;
        cloudflareTrackPullFailures.set(trackKey, count);
        const ageMs = Date.now() - (rec.publishedAt || 0);
        // CRITICAL: Never evict a fresh track while the publisher's ICE/DTLS is still connecting!
        // Only evict a genuinely orphaned/dead track after 45s AND >= 8 consecutive pull failures.
        if (ageMs >= 45_000 && count >= 8) {
          roomTracksMap?.delete(trackKey);
          cloudflareTrackPullFailures.delete(trackKey);
        }
      };

      if (!sfuResp.ok) {
        if (!hasLocalTracks && sanitizedTracks.length === 1) {
          const dead = sanitizedTracks[0] as any;
          if (dead?.location === 'remote' && dead.sessionId && dead.trackName) {
            recordTrackPullFailure(`${dead.sessionId}:${dead.trackName}`);
          }
        }
        totals.CLOUDFLARE_SFU.connectionFailures += 1;
        persistState();
        return res.status(sfuResp.status || 502).json({
          error: sfuResp.error || 'Cloudflare SFU track negotiation failed.',
          details: sfuResp.data,
        });
      }

      ownership.lastActivityAt = Date.now();

      // Track per-track pull status: reset failure counter on healthy pull; only evict genuinely dead old tracks
      if (!hasLocalTracks && Array.isArray(sfuResp.data?.tracks)) {
        sfuResp.data.tracks.forEach((returned: any, idx: number) => {
          const reqTrack = sanitizedTracks[idx] as any;
          if (reqTrack?.location !== 'remote' || !reqTrack.sessionId || !reqTrack.trackName) return;
          const trackKey = `${reqTrack.sessionId}:${reqTrack.trackName}`;
          if (returned?.errorCode) {
            recordTrackPullFailure(trackKey);
          } else if (returned?.mid !== undefined && returned?.mid !== null && String(returned.mid).trim() !== '') {
            cloudflareTrackPullFailures.delete(trackKey);
          }
        });
      }

      // Register published local tracks in room's live directory so remote participants can subscribe
      if (hasLocalTracks) {
        let roomTracks = cloudflareRoomTracks.get(ownership.roomId);
        if (!roomTracks) {
          roomTracks = new Map<string, CloudflarePublishedTrackRecord>();
          cloudflareRoomTracks.set(ownership.roomId, roomTracks);
        }
        for (const t of tracks) {
          if (t?.location === 'local' && typeof t.trackName === 'string' && t.trackName.trim()) {
            const kind: 'audio' | 'video' =
              t.kind === 'video' || String(t.trackName).includes('video') ? 'video' : 'audio';
            // Replace any prior track of the same (userId, kind) so listeners only pull the active track
            for (const [oldKey, oldRec] of Array.from(roomTracks.entries())) {
              if (oldRec.userId === ownership.userId && oldRec.kind === kind && oldKey !== `${sessionId}:${t.trackName}`) {
                roomTracks.delete(oldKey);
                cloudflareTrackPullFailures.delete(oldKey);
              }
            }
            const trackKey = `${sessionId}:${t.trackName}`;
            cloudflareTrackPullFailures.delete(trackKey);
            roomTracks.set(trackKey, {
              userId: ownership.userId,
              userName: ownership.userName,
              role: ownership.role,
              sessionId,
              trackName: t.trackName,
              kind,
              publishedAt: Date.now(),
            });
          }
        }
      }

      return res.json({
        success: true,
        ...sfuResp.data,
      });
    }
  );

  rtcRouter.put(
    '/cloudflare/sessions/:sessionId/renegotiate',
    async (req: RtcAuthenticatedRequest, res: Response) => {
      const tokenCheck = verifyRoomRtcToken(extractRtcToken(req));
      if (!tokenCheck.valid || !tokenCheck.payload) {
        return res.status(401).json({ error: tokenCheck.error || 'Unauthorized RTC session token.' });
      }
      const sessionId = sanitizeShortText(req.params.sessionId, 160);
      const ownership = cloudflareSessions.get(sessionId);
      if (
        !ownership ||
        ownership.userId !== tokenCheck.payload.userId ||
        ownership.roomId !== tokenCheck.payload.roomId
      ) {
        return res.status(403).json({ error: 'Cloudflare SFU session ownership mismatch.' });
      }

      const { sessionDescription } = req.body || {};
      if (!sessionDescription?.sdp || !sessionDescription?.type) {
        return res.status(400).json({ error: 'Valid sessionDescription (type, sdp) is required.' });
      }

      const sfuResp = await callCloudflareSfuApi(
        'PUT',
        `/sessions/${encodeURIComponent(sessionId)}/renegotiate`,
        { sessionDescription },
        8000
      );
      if (!sfuResp.ok) {
        return res.status(sfuResp.status || 502).json({
          error: sfuResp.error || 'Cloudflare SFU renegotiation failed.',
          details: sfuResp.data,
        });
      }

      ownership.lastActivityAt = Date.now();
      return res.json({ success: true, ...sfuResp.data });
    }
  );

  rtcRouter.get(
    '/rooms/:roomId/cloudflare-tracks',
    (req: RtcAuthenticatedRequest, res: Response) => {
      const tokenCheck = verifyRoomRtcToken(extractRtcToken(req));
      if (!tokenCheck.valid || !tokenCheck.payload) {
        return res.status(401).json({ error: tokenCheck.error || 'Unauthorized RTC session token.' });
      }
      const roomId = sanitizeShortText(req.params.roomId, 128);
      if (tokenCheck.payload.roomId !== roomId) {
        return res.status(403).json({ error: 'Room token does not match requested roomId.' });
      }

      // Refresh requester's active session timestamp so long-running speakers never expire while polling
      for (const session of cloudflareSessions.values()) {
        if (session.roomId === roomId && session.userId === tokenCheck.payload.userId) {
          session.lastActivityAt = Date.now();
        }
      }

      const tracks = pruneStaleCloudflareTracks(roomId);
      res.json({
        success: true,
        roomId,
        tracks,
      });
    }
  );

  return {
    adminRouter,
    rtcRouter,
    getConfig: () => ({ ...config }),
    getStatus: buildStatusResponse,
    getAnalytics: buildAnalyticsResponse,
    resolveEngineForNewRoom,
    ensureRoomBinding,
    recordParticipantJoin,
    recordParticipantLeave,
    clearUserTracksInRoom,
    markRoomEnded,
    runAgoraHealthCheck,
    runCloudflareHealthCheck,
    getRoomBinding: (roomId: string) => roomBindings.get(roomId) || null,
    issueSignedRoomToken: signRoomRtcToken,
    buildIceServersForClient,
    getCloudflareRoomTracks: (roomId: string) => pruneStaleCloudflareTracks(roomId),
    isCloudflareConfigured: () => getCloudflareEnvStatus().configured,
  };
}
