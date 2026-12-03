/**
 * Shared Dual RTC Engine Architecture Types & Production-Safe Defaults
 * Supports Agora RTC (permanent default production engine) and
 * Cloudflare Realtime SFU (independent secondary WebRTC SFU engine).
 */

export type RtcEngineId = 'AGORA' | 'CLOUDFLARE_SFU';
export type RtcProviderSlug = 'agora' | 'cloudflare_sfu';
export type RtcSwitchingMode = 'AGORA_ONLY' | 'CLOUDFLARE_ONLY' | 'AUTOMATIC';
export type RtcRoomKind = 'party' | 'live' | 'test';
export type RtcRoomStatus = 'active' | 'reconnecting' | 'ended';
export type RtcHealthState = 'healthy' | 'degraded' | 'offline' | 'unconfigured';

export interface RtcFailoverThresholds {
  /** Warning threshold for concurrent Agora rooms before alerting admins */
  agoraConcurrentRoomsWarning: number;
  /** Auto-switch threshold for concurrent Agora rooms when switchingMode === 'AUTOMATIC' */
  agoraConcurrentRoomsLimit: number;
  /** Auto-switch threshold for concurrent Agora participants when switchingMode === 'AUTOMATIC' */
  agoraConcurrentParticipantsLimit: number;
  /** Auto-switch threshold for monthly tracked Agora participant-minutes (free tier = 10,000 mins) */
  agoraMonthlyMinutesLimit: number;
  /** Warning percentage (0..100) for threshold alerts */
  warningPercent: number;
}

export interface RtcEngineConfig {
  activeEngine: RtcEngineId;
  defaultEngine: RtcEngineId;
  cloudflareEnabled: boolean;
  switchingMode: RtcSwitchingMode;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  failoverThresholds: RtcFailoverThresholds;
  updatedAt: string;
  updatedBy: string;
  version: number;
}

export interface RtcRoomBinding {
  roomId: string;
  roomKind: RtcRoomKind;
  rtcEngine: RtcEngineId;
  rtcProvider: RtcProviderSlug;
  rtcStatus: RtcRoomStatus;
  isTestRoom: boolean;
  hostId: string;
  createdAt: string;
  updatedAt: string;
  participantIds: string[];
  lastFailoverReason?: string;
}

export interface RtcEngineHealthSnapshot {
  engine: RtcEngineId;
  provider: RtcProviderSlug;
  status: RtcHealthState;
  configured: boolean;
  serverAvailable: boolean;
  apiReachable: boolean;
  latencyMs: number | null;
  checkedAt: string | null;
  details: string;
  missingEnvVars: string[];
  endpointHost?: string;
}

export interface RtcEngineRuntimeMetrics {
  activeRooms: number;
  activeTestRooms: number;
  connectedParticipants: number;
  totalRoomsCreated: number;
  totalJoins: number;
  connectionFailures: number;
  reconnectCount: number;
  averageQualityScore: number | null; // 1..5 scale when telemetry reported
  averageLatencyMs: number | null;
  trackedParticipantMinutesMonth: number;
  monthKey: string;
}

export interface RtcQuotaVisibility {
  source: 'server_tracked_local';
  externalProviderBillingApiAvailable: boolean;
  externalProviderNote: string;
  trackedAgoraMinutesThisMonth: number;
  configuredAgoraMinutesLimit: number;
  usagePercent: number;
  thresholdReached: boolean;
  warningReached: boolean;
}

export interface RtcStatusResponse {
  config: RtcEngineConfig;
  effectiveNewRoomEngine: RtcEngineId;
  effectiveRoutingReason: string;
  rolloutStage: number;
  rolloutStageLabel: string;
  engines: {
    AGORA: {
      health: RtcEngineHealthSnapshot;
      metrics: RtcEngineRuntimeMetrics;
    };
    CLOUDFLARE_SFU: {
      health: RtcEngineHealthSnapshot;
      metrics: RtcEngineRuntimeMetrics;
    };
  };
  quotaVisibility: RtcQuotaVisibility;
  serverTime: string;
}

export interface RtcAuditLogEntry {
  id: string;
  timestamp: string;
  adminUid: string;
  adminEmail: string;
  action:
    | 'CONFIG_UPDATED'
    | 'SET_DEFAULT_ENGINE'
    | 'ACTIVATE_ENGINE'
    | 'DISABLE_ENGINE'
    | 'ACTIVATE_AUTOMATIC_SWITCHING'
    | 'RETURN_TO_AGORA'
    | 'TOGGLE_MAINTENANCE'
    | 'HEALTH_CHECK'
    | 'TEST_CONNECTION'
    | 'TEST_ROOM_CREATED'
    | 'AUTO_FAILOVER_ROUTED';
  previousEngine?: RtcEngineId;
  newEngine?: RtcEngineId;
  previousMode?: RtcSwitchingMode;
  newMode?: RtcSwitchingMode;
  success: boolean;
  details: string;
}

export interface RtcAnalyticsResponse {
  config: RtcEngineConfig;
  summary: {
    totalActiveRooms: number;
    totalConnectedParticipants: number;
    agoraSharePercent: number;
    cloudflareSharePercent: number;
    totalConnectionFailures: number;
    totalReconnects: number;
  };
  byEngine: {
    AGORA: RtcEngineRuntimeMetrics;
    CLOUDFLARE_SFU: RtcEngineRuntimeMetrics;
  };
  activeRoomBindings: RtcRoomBinding[];
  recentAuditLogs: RtcAuditLogEntry[];
  quotaVisibility: RtcQuotaVisibility;
  generatedAt: string;
}

export interface RtcConnectionQualityStats {
  engine: RtcEngineId;
  connectionState: string;
  iceConnectionState?: string;
  rttMs: number | null;
  packetLossPercent: number | null;
  jitterMs: number | null;
  audioBitrateKbps: number | null;
  videoBitrateKbps: number | null;
  qualityScore: number; // 1 (poor) .. 5 (excellent)
  timestamp: number;
}

export interface CloudflarePublishedTrackRecord {
  userId: string;
  userName?: string;
  role: 'host' | 'speaker' | 'audience';
  sessionId: string;
  trackName: string;
  kind: 'audio' | 'video';
  publishedAt: number;
}

export function engineIdToProviderSlug(engine: RtcEngineId): RtcProviderSlug {
  return engine === 'CLOUDFLARE_SFU' ? 'cloudflare_sfu' : 'agora';
}

export function normalizeRtcEngineId(value: unknown, fallback: RtcEngineId = 'AGORA'): RtcEngineId {
  if (value === 'CLOUDFLARE_SFU' || value === 'cloudflare_sfu' || value === 'cloudflare') {
    return 'CLOUDFLARE_SFU';
  }
  if (value === 'AGORA' || value === 'agora') {
    return 'AGORA';
  }
  return fallback;
}

export function normalizeRtcSwitchingMode(
  value: unknown,
  fallback: RtcSwitchingMode = 'AGORA_ONLY'
): RtcSwitchingMode {
  if (value === 'CLOUDFLARE_ONLY' || value === 'AUTOMATIC' || value === 'AGORA_ONLY') {
    return value;
  }
  return fallback;
}

export const DEFAULT_RTC_FAILOVER_THRESHOLDS: RtcFailoverThresholds = {
  agoraConcurrentRoomsWarning: 40,
  agoraConcurrentRoomsLimit: 50,
  agoraConcurrentParticipantsLimit: 250,
  agoraMonthlyMinutesLimit: 9500,
  warningPercent: 80,
};

/**
 * Production-safe default configuration.
 * Agora is ALWAYS the permanent default engine until explicitly changed by an Admin.
 */
export const DEFAULT_RTC_ENGINE_CONFIG: RtcEngineConfig = {
  activeEngine: 'AGORA',
  defaultEngine: 'AGORA',
  cloudflareEnabled: false,
  switchingMode: 'AGORA_ONLY',
  maintenanceMode: false,
  maintenanceMessage: '',
  failoverThresholds: { ...DEFAULT_RTC_FAILOVER_THRESHOLDS },
  updatedAt: new Date(0).toISOString(),
  updatedBy: 'system-default',
  version: 1,
};
