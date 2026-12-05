/**
 * Centralized Dual RTC Engine Manager (Client Side)
 *
 * - Default configuration is ALWAYS Agora RTC (`AGORA`, `cloudflareEnabled=false`, `AGORA_ONLY`).
 * - Resolves and enforces room-level sticky engine routing so active rooms NEVER
 *   silently switch engines mid-session or on reconnect.
 * - Provides authenticated Admin Panel API client methods for RTC Engine Management
 *   and Isolated Cloudflare Testing Mode.
 */

import { auth } from '../../firebase';
import { apiFetch } from '../../utils/apiConfig';
import {
  DEFAULT_RTC_ENGINE_CONFIG,
  RtcAnalyticsResponse,
  RtcEngineConfig,
  RtcEngineHealthSnapshot,
  RtcEngineId,
  RtcFailoverThresholds,
  RtcRoomBinding,
  RtcStatusResponse,
  RtcSwitchingMode,
  normalizeRtcEngineId,
} from '../../shared/rtcEngineTypes';
import { agoraRtcProvider } from './agoraRtcProvider';
import { cloudflareRtcService } from './cloudflareRtcService';
import type { IRtcProvider } from './rtcProviderInterface';

async function getAdminAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const idToken = await auth.currentUser?.getIdToken(true);
  if (idToken) {
    headers.Authorization = `Bearer ${idToken}`;
  }
  return headers;
}

class RtcEngineManager {
  private cachedConfig: RtcEngineConfig = { ...DEFAULT_RTC_ENGINE_CONFIG };
  private stickyRoomEngineMap = new Map<string, RtcEngineId>();

  /**
   * Returns the independent RTC provider for the requested engine.
   * Defaults safely to Agora whenever engine is unspecified or unrecognized.
   */
  public getProvider(engine?: RtcEngineId | null): IRtcProvider {
    if (engine === 'CLOUDFLARE_SFU') {
      return cloudflareRtcService;
    }
    return agoraRtcProvider;
  }

  public getCloudflareService() {
    return cloudflareRtcService;
  }

  public getDefaultConfig(): RtcEngineConfig {
    return { ...this.cachedConfig };
  }

  /**
   * Records a room's authoritative sticky engine locally once created/loaded.
   */
  public rememberRoomEngine(roomId: string, engine?: RtcEngineId | null) {
    if (!roomId) return;
    const normalized = normalizeRtcEngineId(engine, 'AGORA');
    if (!this.stickyRoomEngineMap.has(roomId)) {
      this.stickyRoomEngineMap.set(roomId, normalized);
    }
  }

  public clearRoomEngine(roomId: string) {
    if (!roomId) return;
    this.stickyRoomEngineMap.delete(roomId);
  }

  /**
   * Resolves the sticky RTC engine for a room without ever migrating an existing room.
   * Falls back safely to 'AGORA' if offline or room has no explicit Cloudflare binding.
   */
  public async resolveRoomEngine(
    roomId: string,
    explicitHint?: RtcEngineId | null
  ): Promise<RtcEngineId> {
    try {
      const resp = await apiFetch(`/api/rtc/rooms/${encodeURIComponent(roomId)}/engine`);
      if (resp.ok) {
        const data = await resp.json().catch(() => ({}));
        const resolved = normalizeRtcEngineId(data?.rtcEngine, explicitHint || 'AGORA');
        this.stickyRoomEngineMap.set(roomId, resolved);
        return resolved;
      }
    } catch {
      // Fall back to explicit hint or cached binding when server unreachable
    }
    if (explicitHint === 'CLOUDFLARE_SFU' || explicitHint === 'AGORA') {
      this.rememberRoomEngine(roomId, explicitHint);
      return explicitHint;
    }
    const cached = this.stickyRoomEngineMap.get(roomId);
    if (cached) return cached;
    return 'AGORA';
  }

  // ============================================================================
  // ADMIN PANEL RTC MANAGEMENT API METHODS (Verified Super Admin Required)
  // ============================================================================

  public async fetchAdminStatus(): Promise<RtcStatusResponse> {
    const resp = await apiFetch('/api/admin/rtc/status', {
      method: 'GET',
      headers: await getAdminAuthHeaders(),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.success) {
      throw new Error(data.error || `Failed to load RTC engine status (HTTP ${resp.status}).`);
    }
    if (data.config) {
      this.cachedConfig = data.config;
    }
    return data as RtcStatusResponse;
  }

  public async fetchAdminAnalytics(): Promise<RtcAnalyticsResponse> {
    const resp = await apiFetch('/api/admin/rtc/analytics', {
      method: 'GET',
      headers: await getAdminAuthHeaders(),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.success) {
      throw new Error(data.error || `Failed to load RTC analytics (HTTP ${resp.status}).`);
    }
    return data as RtcAnalyticsResponse;
  }

  public async updateAdminConfig(patch: {
    activeEngine?: RtcEngineId;
    defaultEngine?: RtcEngineId;
    cloudflareEnabled?: boolean;
    switchingMode?: RtcSwitchingMode;
    maintenanceMode?: boolean;
    maintenanceMessage?: string;
    failoverThresholds?: Partial<RtcFailoverThresholds>;
  }): Promise<RtcStatusResponse> {
    const resp = await apiFetch('/api/admin/rtc/config', {
      method: 'PUT',
      headers: await getAdminAuthHeaders(),
      body: JSON.stringify(patch),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.success) {
      throw new Error(data.error || `Failed to update RTC configuration (HTTP ${resp.status}).`);
    }
    if (data.status?.config) {
      this.cachedConfig = data.status.config;
    }
    return data.status as RtcStatusResponse;
  }

  public async runHealthCheck(engine?: RtcEngineId): Promise<{
    results: Partial<Record<RtcEngineId, RtcEngineHealthSnapshot>>;
    status: RtcStatusResponse;
  }> {
    const resp = await apiFetch('/api/admin/rtc/health-check', {
      method: 'POST',
      headers: await getAdminAuthHeaders(),
      body: JSON.stringify(engine ? { engine } : {}),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.success) {
      throw new Error(data.error || `Health check failed (HTTP ${resp.status}).`);
    }
    return {
      results: data.results || {},
      status: data.status as RtcStatusResponse,
    };
  }

  public async testRtcConnection(engine: RtcEngineId): Promise<{
    success: boolean;
    engine: RtcEngineId;
    health: RtcEngineHealthSnapshot;
    credentialsGenerated: boolean;
    sessionPreview?: string | null;
    latencyMs: number | null;
    message: string;
  }> {
    const resp = await apiFetch('/api/admin/rtc/test-connection', {
      method: 'POST',
      headers: await getAdminAuthHeaders(),
      body: JSON.stringify({ engine }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data.error || `RTC connection test failed (HTTP ${resp.status}).`);
    }
    return data;
  }

  public async activateEngine(params: {
    engine: RtcEngineId;
    switchingMode?: RtcSwitchingMode;
    setAsDefault?: boolean;
  }): Promise<RtcStatusResponse> {
    const resp = await apiFetch('/api/admin/rtc/activate-engine', {
      method: 'POST',
      headers: await getAdminAuthHeaders(),
      body: JSON.stringify(params),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.success) {
      throw new Error(data.error || `Failed to activate ${params.engine} (HTTP ${resp.status}).`);
    }
    if (data.status?.config) {
      this.cachedConfig = data.status.config;
    }
    return data.status as RtcStatusResponse;
  }

  public async disableEngine(engine: RtcEngineId = 'CLOUDFLARE_SFU'): Promise<RtcStatusResponse> {
    const resp = await apiFetch('/api/admin/rtc/disable-engine', {
      method: 'POST',
      headers: await getAdminAuthHeaders(),
      body: JSON.stringify({ engine }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.success) {
      throw new Error(data.error || `Failed to disable ${engine} (HTTP ${resp.status}).`);
    }
    if (data.status?.config) {
      this.cachedConfig = data.status.config;
    }
    return data.status as RtcStatusResponse;
  }

  public async createIsolatedTestRoom(
    engine: RtcEngineId = 'CLOUDFLARE_SFU',
    customRoomId?: string
  ): Promise<RtcRoomBinding> {
    const resp = await apiFetch('/api/admin/rtc/test-rooms', {
      method: 'POST',
      headers: await getAdminAuthHeaders(),
      body: JSON.stringify({ engine, roomId: customRoomId }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.success || !data.room) {
      throw new Error(data.error || `Could not create isolated test room (HTTP ${resp.status}).`);
    }
    this.rememberRoomEngine(data.room.roomId, data.room.rtcEngine);
    return data.room as RtcRoomBinding;
  }

  public async deleteIsolatedTestRoom(roomId: string): Promise<void> {
    await apiFetch(`/api/admin/rtc/test-rooms/${encodeURIComponent(roomId)}`, {
      method: 'DELETE',
      headers: await getAdminAuthHeaders(),
    }).catch(() => {});
    this.clearRoomEngine(roomId);
  }
}

export const rtcEngineManager = new RtcEngineManager();
