import {
  BroadcasterRankingEntry,
  ChatMessage,
  GiftItem,
  LiveStream,
  LiveViewerInfo,
  RankingCategory,
  RankingConfig,
  RankingEntry,
  RankingPeriod,
  RankingResponse,
  RankingScope,
  UserProfile,
} from '../types';
import { apiFetch, getWsUrl } from '../utils/apiConfig';
import { syncPublicProfile } from './firestoreService';

type RealtimeCallback = (event: string, payload: any) => void;

export type PingTransport = 'ws' | 'http';
export type LatencyStatus = 'good' | 'moderate' | 'high' | 'offline';

export interface PingMeasurement {
  rttMs: number | null;
  transport: PingTransport;
  status: LatencyStatus;
  measuredAt: number;
  serverTime?: number;
  avgRttMs: number | null;
  jitterMs: number | null;
  wsConnected: boolean;
  error?: string;
}

type LatencyCallback = (measurement: PingMeasurement) => void;

interface PendingWsPing {
  startedAtPerf: number;
  timer: ReturnType<typeof setTimeout>;
  resolve: (result: { rttMs: number; serverTime?: number }) => void;
  reject: (err: Error) => void;
}

function classifyLatency(rttMs: number | null): LatencyStatus {
  if (rttMs === null || !Number.isFinite(rttMs)) return 'offline';
  if (rttMs < 120) return 'good';
  if (rttMs < 300) return 'moderate';
  return 'high';
}

class LiveAndRoomService {
  private socket: WebSocket | null = null;
  private userId: string | null = null;
  private activeStreamId: string | null = null;
  private listeners = new Set<RealtimeCallback>();
  private latencyListeners = new Set<LatencyCallback>();
  private pendingPings = new Map<string, PendingWsPing>();
  private recentRttSamples: number[] = [];
  private lastPingMeasurement: PingMeasurement | null = null;
  private pingMonitorRefCount = 0;
  private pingMonitorTimer: ReturnType<typeof setInterval> | null = null;
  private pingMonitorIntervalMs = 8000;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempts = 0;
  private isConnecting = false;
  private hasConnectedOnce = false;

  constructor() {
    this.initWebSocket();
    this.installConsolePingHelper();
    this.installNetworkRecoveryListeners();
  }

  private installNetworkRecoveryListeners() {
    if (typeof window === 'undefined') return;
    const recover = () => {
      if (
        this.socket &&
        (this.socket.readyState === WebSocket.OPEN ||
          this.socket.readyState === WebSocket.CONNECTING)
      ) {
        return;
      }
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      this.reconnectAttempts = 0;
      if (!this.isConnecting) {
        this.initWebSocket();
      }
    };
    window.addEventListener('online', recover);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          recover();
        }
      });
    }
  }

  private safeSocketSend(socket: WebSocket | null, serialized: string): boolean {
    if (!socket || socket.readyState !== WebSocket.OPEN) return false;
    try {
      socket.send(serialized);
      return true;
    } catch {
      return false;
    }
  }

  public setCurrentUser(userId: string | null) {
    this.userId = userId;
    if (userId) {
      this.safeSocketSend(this.socket, JSON.stringify({ type: 'auth', userId }));
    }
  }

  public subscribeLive(streamId: string, userId?: string) {
    this.activeStreamId = streamId;
    if (userId) this.userId = userId;
    this.safeSocketSend(
      this.socket,
      JSON.stringify({ type: 'subscribe_live', streamId, userId: this.userId })
    );
  }

  public unsubscribeLive() {
    this.activeStreamId = null;
    this.safeSocketSend(this.socket, JSON.stringify({ type: 'unsubscribe_live' }));
  }

  private pendingMessages: string[] = [];

  private sendRaw(payloadObj: Record<string, any>) {
    const serialized = JSON.stringify(payloadObj);
    if (this.safeSocketSend(this.socket, serialized)) {
      return;
    }
    if (this.pendingMessages.length < 40) {
      this.pendingMessages.push(serialized);
    }
    if (!this.isConnecting && (!this.socket || this.socket.readyState >= WebSocket.CLOSING)) {
      this.initWebSocket();
    }
  }

  public sendSignal(params: {
    signalType: string;
    fromUserId: string;
    targetUserId?: string;
    streamId?: string;
    roomId?: string;
    payload?: Record<string, any>;
  }) {
    this.sendRaw({
      type: 'webrtc:signal',
      ...params,
    });
  }

  public sendLiveMediaState(
    streamId: string,
    hostId: string,
    state: { isCameraOn: boolean; isMicMuted: boolean; isFrontCamera?: boolean }
  ) {
    this.sendRaw({
      type: 'live:media_state',
      streamId,
      hostId,
      ...state,
    });
  }

  /**
   * Zero-hop instant WebSocket gift broadcast to every connected Host and Viewer in this Live Stream.
   */
  public emitLiveGiftRealtime(
    streamId: string,
    sender: UserProfile,
    recipient: UserProfile,
    gift: GiftItem,
    quantity: number,
    eventId: string
  ) {
    this.sendRaw({
      type: 'live:gift_emit',
      streamId,
      eventId,
      sender: {
        id: sender.id,
        name: sender.name,
        avatar: sender.avatar,
        level: sender.level,
        vipLevel: sender.vipLevel,
        superVipLevel: sender.superVipLevel,
        isVIP: sender.isVIP,
      },
      recipient: {
        id: recipient.id,
        name: recipient.name,
        avatar: recipient.avatar,
      },
      gift: {
        id: gift.id,
        name: gift.name,
        icon: gift.icon,
        coins: gift.coins,
        levelValue: gift.levelValue,
        thumbnailUrl:
          gift.thumbnailUrl && gift.thumbnailUrl.length <= 4000 ? gift.thumbnailUrl : undefined,
        videoUrl: gift.videoUrl,
        svgaUrl: gift.svgaUrl,
        animationFormat: gift.animationFormat,
        opacity: gift.opacity,
        blendMode: gift.blendMode,
        featherEdges: gift.featherEdges,
        soundEnabled: gift.soundEnabled,
        volume: gift.volume,
        hasNativeAudio: gift.hasNativeAudio,
      },
      quantity: Math.max(1, Math.floor(quantity || 1)),
      timestamp: Date.now(),
    });
  }

  public addEventListener(cb: RealtimeCallback): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  public getLastPing(): PingMeasurement | null {
    return this.lastPingMeasurement;
  }

  public subscribeLatency(cb: LatencyCallback): () => void {
    this.latencyListeners.add(cb);
    if (this.lastPingMeasurement) {
      try {
        cb(this.lastPingMeasurement);
      } catch {
        // ignore subscriber errors
      }
    }
    return () => {
      this.latencyListeners.delete(cb);
    };
  }

  private recordPingMeasurement(
    rttMs: number | null,
    transport: PingTransport,
    serverTime?: number,
    error?: string
  ): PingMeasurement {
    if (rttMs !== null && Number.isFinite(rttMs)) {
      this.recentRttSamples.push(rttMs);
      if (this.recentRttSamples.length > 10) {
        this.recentRttSamples.shift();
      }
    }

    const sampleCount = this.recentRttSamples.length;
    const avgRttMs =
      sampleCount > 0
        ? Math.round(this.recentRttSamples.reduce((sum, v) => sum + v, 0) / sampleCount)
        : null;

    let jitterMs: number | null = null;
    if (sampleCount >= 2) {
      let deltaSum = 0;
      for (let i = 1; i < sampleCount; i++) {
        deltaSum += Math.abs(this.recentRttSamples[i] - this.recentRttSamples[i - 1]);
      }
      jitterMs = Math.round(deltaSum / (sampleCount - 1));
    }

    const measurement: PingMeasurement = {
      rttMs,
      transport,
      status: classifyLatency(rttMs),
      measuredAt: Date.now(),
      serverTime,
      avgRttMs,
      jitterMs,
      wsConnected: Boolean(this.socket && this.socket.readyState === WebSocket.OPEN),
      ...(error ? { error } : {}),
    };

    this.lastPingMeasurement = measurement;
    this.latencyListeners.forEach((cb) => {
      try {
        cb(measurement);
      } catch {
        // ignore subscriber errors
      }
    });
    return measurement;
  }

  /**
   * Measures round-trip time (RTT) between this client and the backend server.
   * Uses the live WebSocket connection by default (`ping` -> `pong`) with automatic
   * fallback to `GET /api/ping` when WebSocket is disconnected or `transport: 'http'`.
   */
  public async ping(options?: {
    timeoutMs?: number;
    transport?: 'auto' | 'ws' | 'http';
    logToConsole?: boolean;
  }): Promise<PingMeasurement> {
    const timeoutMs = Math.max(500, options?.timeoutMs ?? 4000);
    const requestedTransport = options?.transport ?? 'auto';
    const wsOpen = Boolean(this.socket && this.socket.readyState === WebSocket.OPEN);

    const measureHttpPing = async (): Promise<PingMeasurement> => {
      const startedAtPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = setTimeout(() => controller?.abort(), timeoutMs);
      try {
        const res = await apiFetch('/api/ping', {
          method: 'GET',
          cache: 'no-store',
          signal: controller?.signal,
        });
        clearTimeout(timer);
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = await res.json().catch(() => ({}));
        const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const rttMs = Math.max(1, Math.round(nowPerf - startedAtPerf));
        return this.recordPingMeasurement(
          rttMs,
          'http',
          typeof data?.serverTime === 'number' ? data.serverTime : undefined
        );
      } catch (err: any) {
        clearTimeout(timer);
        return this.recordPingMeasurement(null, 'http', undefined, err?.message || 'Ping timeout');
      }
    };

    let result: PingMeasurement;

    if (requestedTransport === 'http' || (!wsOpen && requestedTransport === 'auto')) {
      result = await measureHttpPing();
    } else if (!wsOpen && requestedTransport === 'ws') {
      result = this.recordPingMeasurement(null, 'ws', undefined, 'WebSocket not connected');
    } else {
      const pingId = `p_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const startedAtPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
      try {
        const wsResult = await new Promise<{ rttMs: number; serverTime?: number }>((resolve, reject) => {
          const timer = setTimeout(() => {
            this.pendingPings.delete(pingId);
            reject(new Error('WebSocket ping timeout'));
          }, timeoutMs);
          this.pendingPings.set(pingId, { startedAtPerf, timer, resolve, reject });
          try {
            this.socket?.send(
              JSON.stringify({
                type: 'ping',
                id: pingId,
                clientSentAt: Date.now(),
              })
            );
          } catch (sendErr: any) {
            clearTimeout(timer);
            this.pendingPings.delete(pingId);
            reject(sendErr instanceof Error ? sendErr : new Error('WebSocket send failed'));
          }
        });
        result = this.recordPingMeasurement(wsResult.rttMs, 'ws', wsResult.serverTime);
      } catch (wsErr: any) {
        if (requestedTransport === 'auto') {
          result = await measureHttpPing();
        } else {
          result = this.recordPingMeasurement(null, 'ws', undefined, wsErr?.message || 'WS ping failed');
        }
      }
    }

    if (options?.logToConsole || result.status === 'high' || result.status === 'offline') {
      const label =
        result.rttMs !== null
          ? `${result.rttMs}ms (${result.transport.toUpperCase()} · avg ${result.avgRttMs ?? result.rttMs}ms${
              result.jitterMs !== null ? ` · jitter ${result.jitterMs}ms` : ''
            })`
          : `OFFLINE (${result.error || 'unreachable'})`;
      if (result.status === 'high' || result.status === 'offline') {
        console.warn(`[Lenzo Ping] High latency detected — ${label}. Gift delivery may experience delay.`);
      } else {
        console.info(`[Lenzo Ping] Backend RTT: ${label}`);
      }
    }

    return result;
  }

  /**
   * Starts a reference-counted periodic ping loop (safe to call from multiple components).
   * Returns a cleanup function that stops the timer once all consumers unmount.
   */
  public startPingMonitor(intervalMs = 8000): () => void {
    const safeInterval = Math.max(2000, intervalMs);
    this.pingMonitorRefCount += 1;

    const needsRestart =
      !this.pingMonitorTimer || safeInterval < this.pingMonitorIntervalMs;
    if (needsRestart) {
      if (this.pingMonitorTimer) {
        clearInterval(this.pingMonitorTimer);
      }
      this.pingMonitorIntervalMs = safeInterval;
      void this.ping();
      this.pingMonitorTimer = setInterval(() => {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
          return;
        }
        void this.ping();
      }, this.pingMonitorIntervalMs);
    }

    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.pingMonitorRefCount = Math.max(0, this.pingMonitorRefCount - 1);
      if (this.pingMonitorRefCount === 0 && this.pingMonitorTimer) {
        clearInterval(this.pingMonitorTimer);
        this.pingMonitorTimer = null;
        this.pingMonitorIntervalMs = 8000;
      }
    };
  }

  /**
   * Exposes `window.lenzoPing()` in the browser developer console for instant latency diagnostics.
   */
  private installConsolePingHelper() {
    if (typeof window === 'undefined') return;
    let consoleStopper: (() => void) | null = null;
    const pingFn = async (transport: 'auto' | 'ws' | 'http' = 'auto') => {
      const measurement = await this.ping({ transport, logToConsole: true });
      return measurement;
    };
    pingFn.start = (intervalMs = 5000) => {
      if (consoleStopper) consoleStopper();
      const unsubLog = this.subscribeLatency((m) => {
        console.info(
          `[Lenzo Ping Monitor] RTT=${m.rttMs ?? 'N/A'}ms | Avg=${m.avgRttMs ?? 'N/A'}ms | Jitter=${
            m.jitterMs ?? 'N/A'
          }ms | Via=${m.transport.toUpperCase()} | Status=${m.status.toUpperCase()}`
        );
      });
      const stopMonitor = this.startPingMonitor(intervalMs);
      consoleStopper = () => {
        unsubLog();
        stopMonitor();
        consoleStopper = null;
      };
      console.info(`[Lenzo Ping Monitor] Started (${intervalMs}ms interval). Call lenzoPing.stop() to stop.`);
      return consoleStopper;
    };
    pingFn.stop = () => {
      if (consoleStopper) {
        consoleStopper();
        console.info('[Lenzo Ping Monitor] Stopped.');
      }
    };
    pingFn.last = () => this.getLastPing();
    (window as any).lenzoPing = pingFn;
  }

  private notify(event: string, payload: any) {
    this.listeners.forEach((cb) => {
      try {
        cb(event, payload);
      } catch (err) {
        console.error('[Realtime] Listener error:', err);
      }
    });
  }

  private initWebSocket() {
    if (typeof window === 'undefined' || this.isConnecting) return;
    if (
      this.socket &&
      (this.socket.readyState === WebSocket.OPEN ||
        this.socket.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    // Detach and close any previous socket before opening a new one
    if (this.socket) {
      const prevSocket = this.socket;
      this.socket = null;
      try {
        prevSocket.onopen = null;
        prevSocket.onmessage = null;
        prevSocket.onclose = null;
        prevSocket.onerror = null;
        if (prevSocket.readyState < WebSocket.CLOSING) {
          prevSocket.close();
        }
      } catch {
        // ignore
      }
    }

    this.isConnecting = true;

    try {
      const wsUrl = getWsUrl('/ws');
      const socket = new WebSocket(wsUrl);
      this.socket = socket;

      socket.onopen = () => {
        if (this.socket !== socket) {
          try {
            socket.close();
          } catch {
            // ignore
          }
          return;
        }
        const wasReconnect = this.hasConnectedOnce;
        this.hasConnectedOnce = true;
        this.isConnecting = false;
        this.reconnectAttempts = 0;

        if (socket.readyState !== WebSocket.OPEN) return;

        if (this.userId) {
          this.safeSocketSend(socket, JSON.stringify({ type: 'auth', userId: this.userId }));
        }
        if (this.activeStreamId) {
          this.safeSocketSend(
            socket,
            JSON.stringify({ type: 'subscribe_live', streamId: this.activeStreamId, userId: this.userId })
          );
        }
        if (this.pendingMessages.length > 0 && socket.readyState === WebSocket.OPEN) {
          const queued = this.pendingMessages.splice(0, this.pendingMessages.length);
          queued.forEach((raw) => {
            this.safeSocketSend(socket, raw);
          });
        }
        if (wasReconnect) {
          this.notify('realtime:reconnected', {
            streamId: this.activeStreamId,
            reconnectedAt: Date.now(),
          });
        }
        // Refresh RTT immediately once WebSocket connects if any monitor/listener is active
        if (this.latencyListeners.size > 0 || this.pingMonitorRefCount > 0) {
          void this.ping();
        }
      };

      socket.onmessage = (event) => {
        if (this.socket !== socket) return;
        try {
          const parsed = JSON.parse(event.data);
          if (parsed?.event === 'pong') {
            const pongId = typeof parsed?.payload?.id === 'string' ? parsed.payload.id : '';
            const pending = pongId ? this.pendingPings.get(pongId) : undefined;
            if (pending) {
              clearTimeout(pending.timer);
              this.pendingPings.delete(pongId);
              const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
              const rttMs = Math.max(1, Math.round(nowPerf - pending.startedAtPerf));
              pending.resolve({
                rttMs,
                serverTime:
                  typeof parsed.payload?.serverReceivedAt === 'number'
                    ? parsed.payload.serverReceivedAt
                    : undefined,
              });
            }
            return;
          }
          if (parsed?.event) {
            this.notify(parsed.event, parsed.payload);
          }
        } catch {
          // ignore malformed messages
        }
      };

      socket.onclose = () => {
        if (this.socket !== socket) return;
        this.isConnecting = false;
        this.socket = null;
        this.pendingPings.forEach((pending) => {
          clearTimeout(pending.timer);
          pending.reject(new Error('WebSocket closed before pong received'));
        });
        this.pendingPings.clear();
        this.scheduleReconnect();
      };

      socket.onerror = () => {
        if (this.socket !== socket) return;
        // Wait for `onclose` to clear `this.socket` and schedule reconnect; do not drop `isConnecting` early
        // while the socket is still transitioning, otherwise a second socket can race with this one.
      };
    } catch {
      this.isConnecting = false;
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer || this.reconnectAttempts >= 12) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      // Wait for the browser's `online` event instead of burning retries while offline
      return;
    }
    const baseDelay = Math.min(30000, 1500 * Math.pow(1.8, this.reconnectAttempts));
    const jitter = Math.round(Math.random() * 600);
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.initWebSocket();
    }, baseDelay + jitter);
  }

  // --- LIVE STREAMING API ---

  public async fetchActiveStreams(): Promise<LiveStream[]> {
    try {
      const res = await apiFetch('/api/live/active_streams');
      if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
        const data = await res.json();
        return Array.isArray(data.streams) ? data.streams : [];
      }
    } catch (err) {
      console.warn('[Live] fetchActiveStreams error:', err);
    }
    return [];
  }

  public async startLiveStream(stream: LiveStream): Promise<LiveStream> {
    const res = await apiFetch('/api/live/start', {
      method: 'POST',
      body: JSON.stringify(stream),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Failed to start live stream' }));
      throw new Error(err.error || 'Failed to start live stream');
    }
    const data = await res.json();
    return data.stream || stream;
  }

  public async joinLiveStream(
    streamId: string,
    user: UserProfile,
    streamMeta?: { host?: UserProfile; title?: string; category?: string },
    options?: { silentGhost?: boolean }
  ): Promise<{ stream?: LiveStream; viewers?: LiveViewerInfo[]; comments?: ChatMessage[] }> {
    const res = await apiFetch(`/api/live/${encodeURIComponent(streamId)}/join`, {
      method: 'POST',
      body: JSON.stringify({
        user,
        streamMeta,
        ...(options?.silentGhost ? { silentGhost: true } : {}),
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Live broadcast ended or unavailable' }));
      throw new Error(err.error || 'Failed to join live stream');
    }
    return await res.json();
  }

  public async sendLiveHeartbeat(streamId: string, userId: string): Promise<void> {
    await apiFetch(`/api/live/${encodeURIComponent(streamId)}/heartbeat`, {
      method: 'POST',
      body: JSON.stringify({ userId }),
    }).catch(() => {});
  }

  public async leaveLiveStream(streamId: string, userId: string): Promise<LiveStream | null> {
    try {
      const res = await apiFetch(`/api/live/${encodeURIComponent(streamId)}/leave`, {
        method: 'POST',
        body: JSON.stringify({ userId }),
        keepalive: true,
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        return (data?.stream as LiveStream) || null;
      }
    } catch {
      // ignore transient network errors on exit
    }
    return null;
  }

  public async endLiveStream(streamId: string, hostId: string): Promise<void> {
    const res = await apiFetch(`/api/live/${encodeURIComponent(streamId)}/end`, {
      method: 'POST',
      body: JSON.stringify({ hostId }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Failed to end live stream' }));
      throw new Error(err.error || 'Failed to end live stream');
    }
  }

  public async fetchLiveViewers(
    streamId: string,
    page = 1,
    limit = 20
  ): Promise<{ viewers: LiveViewerInfo[]; totalCount: number; hasMore: boolean }> {
    const res = await apiFetch(
      `/api/live/${encodeURIComponent(streamId)}/viewers?page=${page}&limit=${limit}`
    );
    if (!res.ok) {
      return { viewers: [], totalCount: 0, hasMore: false };
    }
    return await res.json();
  }

  public async sendLiveComment(
    streamId: string,
    sender: UserProfile,
    text: string,
    customId?: string,
    streamMeta?: { host?: UserProfile; title?: string; category?: string }
  ): Promise<ChatMessage> {
    const res = await apiFetch(`/api/live/${encodeURIComponent(streamId)}/comment`, {
      method: 'POST',
      body: JSON.stringify({ sender, text, customId, streamMeta }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Failed to send comment' }));
      throw new Error(err.error || 'Failed to send comment');
    }
    const data = await res.json();
    return data.message;
  }

  public async sendLiveHeart(
    streamId: string,
    senderId: string,
    count = 1,
    streamMeta?: { host?: UserProfile; title?: string; category?: string }
  ): Promise<number> {
    try {
      const res = await apiFetch(`/api/live/${encodeURIComponent(streamId)}/heart`, {
        method: 'POST',
        body: JSON.stringify({ senderId, count, streamMeta }),
      });
      if (res.ok) {
        const data = await res.json();
        return data.likesCount || 0;
      }
    } catch {
      // ignore transient heart burst errors
    }
    return 0;
  }

  public async recordLiveGift(
    streamId: string,
    sender: UserProfile,
    recipient: UserProfile,
    gift: GiftItem,
    quantity: number,
    eventId?: string
  ): Promise<void> {
    await apiFetch(`/api/live/${encodeURIComponent(streamId)}/gift`, {
      method: 'POST',
      body: JSON.stringify({ sender, recipient, gift, quantity, eventId }),
    }).catch(() => {});
  }

  // --- RANKINGS & ADMIN CONFIG API ---

  public async fetchTopBroadcasters(): Promise<{
    broadcasters: BroadcasterRankingEntry[];
    config?: RankingConfig;
  }> {
    try {
      const res = await apiFetch('/api/rankings/top-broadcasters');
      if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
        const data = await res.json();
        return {
          broadcasters: Array.isArray(data.broadcasters) ? data.broadcasters : [],
          config: data.config,
        };
      }
    } catch {
      // ignore
    }
    return { broadcasters: [] };
  }

  public async fetchLeaderboard(params: {
    scope?: RankingScope;
    category?: RankingCategory;
    period?: RankingPeriod;
    contextId?: string;
    userId?: string;
    limit?: number;
  }): Promise<RankingResponse> {
    const scope: RankingScope = params.scope || 'global';
    const category: RankingCategory = params.category || 'all';
    const period: RankingPeriod = params.period || 'daily';
    const qs = new URLSearchParams({
      scope,
      category,
      period,
    });
    if (params.contextId) qs.set('contextId', params.contextId);
    if (params.userId) qs.set('userId', params.userId);
    if (params.limit) qs.set('limit', String(params.limit));

    try {
      const res = await apiFetch(`/api/rankings?${qs.toString()}`);
      if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
        const data = await res.json();
        return {
          rankings: Array.isArray(data.rankings) ? data.rankings : [],
          myRank: data.myRank ?? null,
          myEntry: data.myEntry ?? null,
          totalCount: Number(data.totalCount || 0),
          scope: data.scope || scope,
          category: data.category || category,
          period: data.period || period,
          contextId: data.contextId ?? null,
          resetAt: data.resetAt ?? null,
          config: data.config,
        };
      }
    } catch {
      // ignore network failure
    }
    return {
      rankings: [],
      myRank: null,
      myEntry: null,
      totalCount: 0,
      scope,
      category,
      period,
      contextId: params.contextId ?? null,
      resetAt: null,
    };
  }

  public async fetchRankings(
    tab: 'Star' | 'Contribution' | 'Wealth',
    period: RankingPeriod,
    userId?: string
  ): Promise<{ rankings: RankingEntry[]; myRank: number | null; config?: RankingConfig }> {
    const category: RankingCategory =
      tab === 'Star' ? 'host' : tab === 'Contribution' ? 'gifter' : 'all';
    const data = await this.fetchLeaderboard({
      scope: 'global',
      category,
      period,
      userId,
    });
    return {
      rankings: data.rankings,
      myRank: data.myRank,
      config: data.config,
    };
  }

  public async fetchAdminRankingConfig(): Promise<RankingConfig | null> {
    try {
      const res = await apiFetch('/api/admin/ranking-config');
      if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
        const data = await res.json();
        return data.config || null;
      }
    } catch {
      // ignore
    }
    return null;
  }

  public async updateRankingConfig(config: Partial<RankingConfig>): Promise<RankingConfig> {
    const res = await apiFetch('/api/admin/ranking-config', {
      method: 'PUT',
      body: JSON.stringify(config),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Failed to update ranking config' }));
      throw new Error(err.error || 'Failed to update ranking config');
    }
    const data = await res.json();
    return data.config;
  }

  public async syncUser(user: UserProfile): Promise<void> {
    if (!user?.id) return;
    void syncPublicProfile(user);
    await apiFetch('/api/users/sync', {
      method: 'POST',
      body: JSON.stringify({ user }),
    }).catch(() => {});
  }
}

export const liveAndRoomService = new LiveAndRoomService();
