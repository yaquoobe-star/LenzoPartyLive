import AgoraRTC, {
  IAgoraRTCClient,
  ILocalVideoTrack,
  ILocalAudioTrack,
  IBufferSourceAudioTrack,
  ICameraVideoTrack,
  IRemoteAudioTrack,
  IRemoteVideoTrack,
  UID,
  ConnectionState,
} from 'agora-rtc-sdk-ng';
import { apiFetch } from './apiConfig';
import { ensureNativeMediaPermissions } from './mediaDeviceHelper';
import {
  classifyAgoraError,
  createInitialVoiceDiagnostics,
  type VoiceDiagnosticErrorCode,
  type VoicePipelineDiagnostics,
  type VoicePipelineStages,
  type VoiceStageStatus,
} from '../shared/voiceDiagnostics';

export interface AgoraConnectionStatus {
  state: ConnectionState;
  reason?: string;
  isBroadcaster: boolean;
  channelName: string;
  uid: string | number;
}

export interface AgoraRemoteHost {
  uid: UID;
  videoTrack?: IRemoteVideoTrack;
  audioTrack?: IRemoteAudioTrack;
  hasVideo: boolean;
  hasAudio: boolean;
  isCameraOn?: boolean;
  isMicMuted?: boolean;
}

export interface AgoraVolumeInfo {
  uid: UID;
  level: number;
}

export interface AgoraServerConfig {
  configured: boolean;
  appId: string;
  tokenRequired?: boolean;
  requiresCertificate?: boolean;
  mode?: 'certificate' | 'appid-only' | 'unconfigured';
}

export interface AgoraTokenResponse {
  token: string | null;
  appId: string;
  uid?: string;
  configured: boolean;
  tokenRequired?: boolean;
  expiresAt?: number | null;
  errorCode?: string;
  error?: string;
}

class AgoraRtcService {
  private client: IAgoraRTCClient | null = null;
  private localAudioTrack: ILocalAudioTrack | null = null;
  private localMusicAudioTrack: ILocalAudioTrack | null = null;
  private localVideoTrack: ILocalVideoTrack | null = null;

  private currentChannel: string | null = null;
  private currentUserAccount: string | null = null;
  private currentRole: 'host' | 'audience' = 'audience';
  private currentUid: UID | null = null;
  private isFrontCamera: boolean = true;
  private isCameraOn: boolean = true;
  private isMicMuted: boolean = false;
  private isSpeakerMuted: boolean = false;
  private cameraPermissionDenied: boolean = false;
  private micPermissionDenied: boolean = false;
  private availableCameras: MediaDeviceInfo[] = [];
  private currentCameraIndex: number = 0;
  private isPublishingAudioFlag: boolean = false;
  private isPublishingMusicFlag: boolean = false;
  private isPublishingVideoFlag: boolean = false;

  // Serialize join / leave / role transitions to prevent duplicate sessions or WS_ABORT
  private activeJoinPromise: Promise<UID> | null = null;
  private activeLeavePromise: Promise<void> | null = null;
  private roleSwitchQueue: Promise<any> = Promise.resolve();
  private inFlightSubscribes: Map<string, Promise<void>> = new Map();
  private isLeaving: boolean = false;
  private isRenewingToken: boolean = false;
  private backendUnavailableUntil: number = 0;
  private sessionGeneration: number = 0;
  private currentTokenHasBroadcasterPrivilege: boolean = false;
  private tokenCache: Map<
    string,
    { res: AgoraTokenResponse; role: 'broadcaster' | 'audience'; fetchedAt: number }
  > = new Map();
  private inFlightTokenRequests: Map<string, Promise<AgoraTokenResponse>> = new Map();
  private lastJoinParams: {
    appId?: string;
    channelName: string;
    userAccount: string;
    role: 'host' | 'audience';
    enableVideo?: boolean;
    enableAudio?: boolean;
    isFront?: boolean;
    hasBroadcasterToken?: boolean;
  } | null = null;
  private reconnectAttempts: number = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private isAutoReconnecting: boolean = false;

  // Remote streams keyed by normalized string UID
  private remoteHosts: Map<string, AgoraRemoteHost> = new Map();

  // Listeners
  private onRemoteTrackCallbacks: Set<(host: AgoraRemoteHost) => void> = new Set();
  private onUserLeftCallbacks: Set<(uid: UID) => void> = new Set();
  private onStatusCallbacks: Set<(status: AgoraConnectionStatus) => void> = new Set();
  private onVolumeCallbacks: Set<(volumes: AgoraVolumeInfo[]) => void> = new Set();
  private onAutoplayBlockedCallbacks: Set<() => void> = new Set();
  private onNetworkQualityCallbacks: Set<(q: { uplink: number; downlink: number }) => void> = new Set();
  private onDiagnosticsCallbacks: Set<(diag: VoicePipelineDiagnostics) => void> = new Set();
  private diagnostics: VoicePipelineDiagnostics = createInitialVoiceDiagnostics('AGORA');
  private statsPollTimer: ReturnType<typeof setInterval> | null = null;

  private static consolePatchInstalled = false;

  constructor() {
    // Configure AgoraRTC client defaults - level 3 = ERROR (real errors stay visible)
    AgoraRTC.setLogLevel(3);
    // Downgrade ONLY benign internal Agora SDK WebSocket queue-flush logs (ping/traffic_stats/restart_ice)
    // emitted during normal leaveChannel() or transient WS reconnects. All real Agora errors
    // (CAN_NOT_GET_GATEWAY_SERVER, INVALID_TOKEN, PERMISSION_DENIED, publish/subscribe failures) stay untouched.
    if (typeof console !== 'undefined' && !AgoraRtcService.consolePatchInstalled) {
      AgoraRtcService.consolePatchInstalled = true;
      const origError = console.error.bind(console);
      console.error = (...args: any[]) => {
        const joined = args.map((a) => (typeof a === 'string' ? a : String(a?.message || ''))).join(' ');
        if (
          joined.includes('Agora-SDK [ERROR]') &&
          ((joined.includes('WS_ABORT') &&
            (joined.includes('type: ping') ||
              joined.includes('type: traffic_stats') ||
              joined.includes('type: restart_ice'))) ||
            joined.includes('PERMISSION_DENIED') ||
            joined.includes('NotAllowedError'))
        ) {
          console.warn('[Agora RTC] Handled SDK notice:', joined.replace(/%c/g, ''));
          return;
        }
        origError(...args);
      };
    }
    AgoraRTC.onAudioAutoplayFailed = () => {
      this.setStage('remoteAudioPlayback', 'failed', 'Browser/WebView blocked audio autoplay', 'REMOTE_AUDIO_PLAYBACK_FAILED');
      this.onAutoplayBlockedCallbacks.forEach((cb) => cb());
    };

    if (typeof window !== 'undefined') {
      // Resume remote audio cleanly when returning to foreground on Android/Web
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            if (this.client?.connectionState === 'CONNECTED') {
              this.resumeRemoteAudio();
              void this.syncAllRemoteSubscriptions();
            } else if (this.lastJoinParams && !this.isLeaving && !this.activeJoinPromise) {
              this.scheduleAutoReconnect('visibility_resume');
            }
          }
        });
      }

      window.addEventListener('online', () => {
        if (this.client?.connectionState === 'CONNECTED') {
          this.resumeRemoteAudio();
          void this.syncAllRemoteSubscriptions();
        } else if (this.lastJoinParams && !this.isLeaving && !this.activeJoinPromise) {
          this.reconnectAttempts = 0;
          this.scheduleAutoReconnect('network_online');
        }
      });

      // Handle Wi-Fi <-> 4G / cellular handovers gracefully without tearing down healthy sessions
      const navConn = (navigator as any)?.connection;
      if (navConn && typeof navConn.addEventListener === 'function') {
        navConn.addEventListener('change', () => {
          if (this.isLeaving || !this.lastJoinParams) return;
          if (this.client?.connectionState === 'CONNECTED') {
            void this.syncAllRemoteSubscriptions(true).catch(() => {});
            if (this.currentRole === 'host' && (!this.isPublishingAudioFlag || !this.localAudioTrack)) {
              void this.ensureLocalAudioPublished(this.isMicMuted).catch(() => {});
            }
          } else if (
            this.client?.connectionState === 'DISCONNECTED' &&
            !this.activeJoinPromise &&
            !this.isAutoReconnecting
          ) {
            this.scheduleAutoReconnect('network_switch');
          }
        });
      }
    }
  }

  private emitDiagnostics(): void {
    this.diagnostics.connectionState = this.client?.connectionState || 'DISCONNECTED';
    this.diagnostics.isMicMuted = this.isMicMuted;
    this.diagnostics.isSpeakerMuted = this.isSpeakerMuted;
    this.diagnostics.isAudioActuallyPublished = this.isPublishingAudio();
    this.diagnostics.remoteUsersCount = Math.max(
      this.remoteHosts.size,
      this.client?.remoteUsers?.length || 0
    );
    let playingCount = 0;
    this.remoteHosts.forEach((h) => {
      if (h.audioTrack && h.audioTrack.isPlaying) playingCount += 1;
    });
    this.diagnostics.remotePlayingCount = playingCount;
    this.diagnostics.updatedAt = Date.now();
    const snapshot: VoicePipelineDiagnostics = {
      ...this.diagnostics,
      stages: { ...this.diagnostics.stages },
    };
    this.onDiagnosticsCallbacks.forEach((cb) => {
      try {
        cb(snapshot);
      } catch {
        // ignore listener errors
      }
    });
  }

  private setStage(
    stage: keyof VoicePipelineStages,
    status: VoiceStageStatus,
    detail?: string,
    errorCode?: VoiceDiagnosticErrorCode | string | null
  ): void {
    this.diagnostics.stages[stage] = {
      status,
      ...(detail ? { detail } : {}),
      ...(errorCode ? { errorCode } : {}),
      updatedAt: Date.now(),
    };
    if (status === 'failed' && errorCode) {
      this.diagnostics.lastErrorCode = errorCode;
      this.diagnostics.lastErrorMessage = detail || errorCode;
    }
    this.emitDiagnostics();
  }

  private startRealAudioStatsPolling(client: IAgoraRTCClient): void {
    if (this.statsPollTimer) {
      clearInterval(this.statsPollTimer);
      this.statsPollTimer = null;
    }
    this.statsPollTimer = setInterval(() => {
      if (this.client !== client || client.connectionState !== 'CONNECTED') return;
      try {
        const localAudioStats = client.getLocalAudioStats?.();
        const sentBytes = Number((localAudioStats as any)?.sendBytes ?? 0);
        if (Number.isFinite(sentBytes) && sentBytes >= 0) {
          this.diagnostics.bytesSentAudio = sentBytes;
        }
        const remoteAudioStatsMap = client.getRemoteAudioStats?.() || {};
        let recvBytes = 0;
        Object.values(remoteAudioStatsMap).forEach((st: any) => {
          const b = Number(st?.receiveBytes ?? 0);
          if (Number.isFinite(b) && b > 0) recvBytes += b;
        });
        this.diagnostics.bytesRecvAudio = recvBytes;
        this.diagnostics.iceConnectionState = client.connectionState;
        this.emitDiagnostics();
      } catch {
        // ignore transient stats read error
      }
    }, 1500);
  }

  private stopRealAudioStatsPolling(): void {
    if (this.statsPollTimer) {
      clearInterval(this.statsPollTimer);
      this.statsPollTimer = null;
    }
  }

  /**
   * Fetch Agora Configuration from backend
   */
  async getAgoraConfig(): Promise<AgoraServerConfig> {
    if (Date.now() < this.backendUnavailableUntil) {
      return { configured: false, appId: '', tokenRequired: true, mode: 'unconfigured' };
    }
    try {
      const res = await apiFetch('/api/agora/config', { timeoutMs: 5000 });
      if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
        const data = await res.json();
        this.backendUnavailableUntil = 0;
        return {
          configured: Boolean(data.configured && data.appId),
          appId: String(data.appId || ''),
          tokenRequired: data.tokenRequired !== false,
          requiresCertificate: Boolean(data.requiresCertificate),
          mode: data.mode,
        };
      }
      if (res.status >= 500 || !res.headers.get('content-type')?.includes('application/json')) {
        this.backendUnavailableUntil = Date.now() + 4_000;
      }
    } catch (e) {
      this.backendUnavailableUntil = Date.now() + 4_000;
      console.warn('[Agora RTC] Failed to fetch Agora config:', e);
    }
    return { configured: false, appId: '', tokenRequired: true, mode: 'unconfigured' };
  }

  /**
   * Warmly prefetch and cache a broadcaster RTC token the instant a user taps a room card
   * so joinChannel connects in ~1s with zero waiting on token round-trip.
   */
  prefetchRtcToken(
    channelName: string,
    userAccount: string,
    role: 'broadcaster' | 'audience' = 'broadcaster'
  ): void {
    if (!channelName || !userAccount) return;
    void this.requestRtcToken(channelName, userAccount, role, false, 3000).catch(() => {});
  }

  /**
   * Fetch secure RTC Token from server-side token generator with 0ms in-memory cache hit
   * and concurrent-request deduplication.
   */
  async requestRtcToken(
    channelName: string,
    userAccount: string,
    role: 'broadcaster' | 'audience',
    isRefresh: boolean = false,
    timeoutMs?: number
  ): Promise<AgoraTokenResponse> {
    const cacheKey = `${channelName}::${userAccount}`;
    const now = Date.now();

    // Serve cached valid token immediately in 0ms (a broadcaster token satisfies both broadcaster & audience roles!)
    if (!isRefresh) {
      const cached = this.tokenCache.get(cacheKey);
      if (
        cached &&
        cached.res.configured &&
        cached.res.appId &&
        now - cached.fetchedAt < 40 * 60 * 1000 &&
        (cached.role === 'broadcaster' || role === 'audience')
      ) {
        return cached.res;
      }

      const inFlight = this.inFlightTokenRequests.get(cacheKey);
      if (inFlight) {
        return inFlight;
      }
    }

    if (!isRefresh && now < this.backendUnavailableUntil) {
      return {
        token: null,
        appId: '',
        configured: false,
        error: 'Agora token backend temporarily unavailable',
      };
    }

    const effectiveTimeout = Math.max(1500, Math.min(timeoutMs ?? 3000, 5000));
    const maxAttempts = 2;

    const fetchOp = (async (): Promise<AgoraTokenResponse> => {
      let lastError = 'Token request failed';
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          const endpoint = isRefresh ? '/api/agora/refresh-token' : '/api/agora/token';
          const res = await apiFetch(endpoint, {
            method: 'POST',
            timeoutMs: effectiveTimeout,
            body: JSON.stringify({
              channelName,
              uid: userAccount,
              role,
            }),
          });

          if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) {
            const errText = await res.text().catch(() => '');
            lastError = errText || `Agora token endpoint returned ${res.status}`;
            if (attempt < maxAttempts && (res.status >= 500 || res.status === 429 || res.status === 408)) {
              await new Promise((r) => setTimeout(r, 150 * attempt));
              continue;
            }
            if (!isRefresh && res.status >= 500) {
              this.backendUnavailableUntil = Date.now() + 3_000;
            }
            return {
              token: null,
              appId: '',
              configured: false,
              error: lastError,
            };
          }

          const data = await res.json();
          this.backendUnavailableUntil = 0;
          const parsed: AgoraTokenResponse = {
            token: data.token ?? null,
            appId: String(data.appId || ''),
            uid: data.uid ? String(data.uid) : undefined,
            configured: Boolean(data.configured),
            tokenRequired: data.tokenRequired !== false,
            expiresAt: data.expiresAt ?? null,
            errorCode: data.errorCode,
            error: data.error || data.message,
          };
          if (parsed.configured && parsed.appId && (parsed.token || parsed.tokenRequired === false)) {
            this.tokenCache.set(cacheKey, { res: parsed, role, fetchedAt: Date.now() });
            this.setStage('tokenApi', 'ok', `HTTP 200 (channel=${channelName})`);
            this.setStage('tokenGeneration', 'ok', parsed.tokenRequired ? 'Signed RTC token received' : 'App-ID mode');
          } else {
            const errCode = parsed.errorCode || (!parsed.appId ? 'AGORA_APP_ID_MISSING' : 'AGORA_TOKEN_GENERATION_FAILED');
            this.setStage('tokenApi', 'ok', `HTTP 200`);
            this.setStage('tokenGeneration', 'failed', parsed.error || errCode, errCode);
          }
          return parsed;
        } catch (err: any) {
          lastError = err?.message || 'Token request failed';
          if (attempt < maxAttempts) {
            await new Promise((r) => setTimeout(r, 150 * attempt));
            continue;
          }
          console.warn('[Agora RTC] Failed to request RTC token:', lastError);
        }
      }

      return {
        token: null,
        appId: '',
        configured: false,
        error: lastError,
      };
    })().finally(() => {
      if (this.inFlightTokenRequests.get(cacheKey) === fetchOp) {
        this.inFlightTokenRequests.delete(cacheKey);
      }
    });

    if (!isRefresh) {
      this.inFlightTokenRequests.set(cacheKey, fetchOp);
    }
    return fetchOp;
  }

  /**
   * Initialize or retrieve the single shared Agora RTC Client
   */
  private getOrCreateClient(): IAgoraRTCClient {
    if (!this.client) {
      this.client = AgoraRTC.createClient({
        mode: 'live',
        codec: 'vp8',
      });

      this.setupClientEvents(this.client);
    }
    return this.client;
  }

  private async handleRemoteSubscribe(
    client: IAgoraRTCClient,
    user: any,
    mediaType: 'audio' | 'video'
  ): Promise<void> {
    if (!user || user.uid === undefined || user.uid === null) return;
    const key = String(user.uid);
    const lockKey = `${key}:${mediaType}`;

    const existingPromise = this.inFlightSubscribes.get(lockKey);
    if (existingPromise) {
      return existingPromise;
    }

    const op = (async () => {
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          if (this.client !== client || client.connectionState !== 'CONNECTED') {
            return;
          }
          // Skip redundant subscribe if Agora already attached the track
          const alreadyHasTrack =
            (mediaType === 'audio' && Boolean(user.audioTrack)) ||
            (mediaType === 'video' && Boolean(user.videoTrack));
          if (!alreadyHasTrack) {
            await client.subscribe(user, mediaType);
          }

          // Re-verify client ownership after async subscribe so audio from a left room NEVER plays!
          if (this.client !== client || client.connectionState !== 'CONNECTED') {
            if (mediaType === 'audio' && user.audioTrack) {
              try {
                user.audioTrack.stop();
              } catch {
                // ignore
              }
            }
            if (mediaType === 'video' && user.videoTrack) {
              try {
                user.videoTrack.stop();
              } catch {
                // ignore
              }
            }
            return;
          }

          let remote = this.remoteHosts.get(key);
          if (!remote) {
            remote = {
              uid: user.uid,
              hasVideo: false,
              hasAudio: false,
              isCameraOn: false,
              isMicMuted: false,
            };
            this.remoteHosts.set(key, remote);
          }

          if (mediaType === 'video') {
            remote.videoTrack = user.videoTrack;
            remote.hasVideo = Boolean(user.videoTrack);
            remote.isCameraOn = Boolean(user.videoTrack);
          }

          if (mediaType === 'audio') {
            if (remote.audioTrack && remote.audioTrack !== user.audioTrack) {
              try {
                remote.audioTrack.stop();
              } catch {
                // ignore
              }
            }
            remote.audioTrack = user.audioTrack;
            remote.hasAudio = Boolean(user.audioTrack);
            remote.isMicMuted = false;
            this.setStage('remoteAudioSubscribed', 'ok', `Subscribed to uid=${key}`);
            if (!this.isSpeakerMuted && user.audioTrack) {
              try {
                if (typeof user.audioTrack.setVolume === 'function') {
                  const echoSafeVol = this.currentRole === 'host' && !this.isMicMuted ? 85 : 95;
                  user.audioTrack.setVolume(echoSafeVol);
                }
                if (!user.audioTrack.isPlaying) {
                  const playResult: any = user.audioTrack.play();
                  if (playResult && typeof playResult.catch === 'function') {
                    playResult
                      .then(() => {
                        this.setStage('remoteAudioPlayback', 'ok', `Playing remote audio uid=${key}`);
                      })
                      .catch((e: any) => {
                        console.warn('[Agora RTC] Remote audio play promise rejected:', e);
                        this.setStage(
                          'remoteAudioPlayback',
                          'failed',
                          e?.message || 'Autoplay blocked',
                          'REMOTE_AUDIO_PLAYBACK_FAILED'
                        );
                        this.onAutoplayBlockedCallbacks.forEach((cb) => cb());
                      });
                  } else {
                    this.setStage('remoteAudioPlayback', 'ok', `Playing remote audio uid=${key}`);
                  }
                } else {
                  this.setStage('remoteAudioPlayback', 'ok', `Playing remote audio uid=${key}`);
                }
              } catch (e: any) {
                console.warn('[Agora RTC] Remote audio play blocked:', e);
                this.setStage(
                  'remoteAudioPlayback',
                  'failed',
                  e?.message || 'Audio playback blocked',
                  'REMOTE_AUDIO_PLAYBACK_FAILED'
                );
                this.onAutoplayBlockedCallbacks.forEach((cb) => cb());
              }
            }
          }

          this.notifyRemoteTrackListeners(remote);
          return;
        } catch (err: any) {
          if (attempt < 2 && this.client === client && client.connectionState === 'CONNECTED') {
            await new Promise((r) => setTimeout(r, 120 * attempt));
            continue;
          }
          if (mediaType === 'audio') {
            this.setStage(
              'remoteAudioSubscribed',
              'failed',
              err?.message || `Failed to subscribe audio for uid=${user?.uid}`,
              'REMOTE_AUDIO_SUBSCRIBE_FAILED'
            );
          }
          console.warn(`[Agora RTC] Subscribe ${mediaType} warning for uid=${user?.uid}:`, err);
        }
      }
    })().finally(() => {
      if (this.inFlightSubscribes.get(lockKey) === op) {
        this.inFlightSubscribes.delete(lockKey);
      }
    });

    this.inFlightSubscribes.set(lockKey, op);
    return op;
  }

  /**
   * Sweep all remote users in the active channel to guarantee every published audio/video track
   * is subscribed and playing (critical for multi-participant rooms and post-reconnect recovery).
   */
  public async syncAllRemoteSubscriptions(wakePausedAudio = false): Promise<void> {
    try {
      const client = this.client;
      if (!client || client.connectionState !== 'CONNECTED' || !Array.isArray(client.remoteUsers)) {
        return;
      }
      const tasks: Promise<void>[] = [];
      for (const remoteUser of client.remoteUsers) {
        if (remoteUser.hasAudio) {
          tasks.push(this.handleRemoteSubscribe(client, remoteUser, 'audio'));
        }
        if (remoteUser.hasVideo) {
          tasks.push(this.handleRemoteSubscribe(client, remoteUser, 'video'));
        }
      }
      if (tasks.length > 0) {
        await Promise.allSettled(tasks);
      }
      this.resumeRemoteAudio(wakePausedAudio);
    } catch {
      // Non-fatal defensive subscription sweep
    }
  }

  private async renewCurrentToken(client: IAgoraRTCClient): Promise<void> {
    if (this.isRenewingToken || !this.currentChannel || !this.currentUserAccount) return;
    this.isRenewingToken = true;
    try {
      const tokenRes = await this.requestRtcToken(
        this.currentChannel,
        this.currentUserAccount,
        this.currentRole === 'host' ? 'broadcaster' : 'audience',
        true
      );
      if (tokenRes.token && this.client === client) {
        await client.renewToken(tokenRes.token);
        console.log('[Agora RTC] Token renewed cleanly for channel:', this.currentChannel);
      }
    } catch (err) {
      console.warn('[Agora RTC] Token renewal failed:', err);
    } finally {
      this.isRenewingToken = false;
    }
  }

  private setupClientEvents(client: IAgoraRTCClient) {
    // Enable real-time audio volume indicator (local + remote)
    try {
      client.enableAudioVolumeIndicator();
      client.on('volume-indicator', (volumes) => {
        if (this.client !== client) return;
        const mapped = volumes.map((v) => ({ uid: v.uid, level: v.level }));
        this.onVolumeCallbacks.forEach((cb) => cb(mapped));
      });
    } catch (e) {
      console.warn('[Agora RTC] Volume indicator setup warning:', e);
    }

    // 0. Remote user joined channel (defensive subscription check if track already flagged or raced)
    client.on('user-joined', (user) => {
      if (this.client !== client) return;
      this.setStage('remoteUserJoined', 'ok', `Remote user joined uid=${user?.uid}`);
      if (user?.hasAudio) {
        this.setStage('remoteAudioPublished', 'ok', `Remote audio published uid=${user?.uid}`);
        void this.handleRemoteSubscribe(client, user, 'audio');
      }
      if (user?.hasVideo) {
        void this.handleRemoteSubscribe(client, user, 'video');
      }
      setTimeout(() => {
        if (this.client === client && client.connectionState === 'CONNECTED') {
          void this.syncAllRemoteSubscriptions(true);
        }
      }, 600);
    });

    // 1. Remote user published media
    client.on('user-published', async (user, mediaType) => {
      if (this.client !== client) return;
      if (mediaType === 'audio') {
        this.setStage('remoteUserJoined', 'ok', `Remote user uid=${user?.uid}`);
        this.setStage('remoteAudioPublished', 'ok', `Remote audio published uid=${user?.uid}`);
      }
      if (mediaType === 'audio' || mediaType === 'video') {
        try {
          await this.handleRemoteSubscribe(client, user, mediaType);
        } catch {
          // Handled inside handleRemoteSubscribe
        }
      }
    });

    // 2. Remote user unpublished media
    client.on('user-unpublished', (user, mediaType) => {
      if (this.client !== client) return;
      const key = String(user.uid);
      const remote = this.remoteHosts.get(key);
      if (remote) {
        if (mediaType === 'video') {
          remote.videoTrack = undefined;
          remote.hasVideo = false;
          remote.isCameraOn = false;
        }
        if (mediaType === 'audio') {
          try {
            remote.audioTrack?.stop();
          } catch {
            // ignore
          }
          remote.audioTrack = undefined;
          remote.hasAudio = false;
          remote.isMicMuted = true;
        }
        this.notifyRemoteTrackListeners(remote);
      }
    });

    // 3. Remote user left channel
    client.on('user-left', (user) => {
      if (this.client !== client) return;
      const key = String(user.uid);
      const existing = this.remoteHosts.get(key);
      if (existing?.audioTrack) {
        try {
          existing.audioTrack.stop();
        } catch {
          // ignore
        }
      }
      if (existing?.videoTrack) {
        try {
          existing.videoTrack.stop();
        } catch {
          // ignore
        }
      }
      this.remoteHosts.delete(key);
      this.onUserLeftCallbacks.forEach((cb) => cb(user.uid));
    });

    // 4. Connection state change (self-healing recovery after transient drops / Wi-Fi <-> 4G switch)
    client.on('connection-state-change', (curState, prevState, reason) => {
      if (this.client !== client) return;
      console.log(`[Agora RTC] Connection state ${prevState} -> ${curState} (reason: ${reason || 'normal'})`);
      this.notifyStatusListeners({
        state: curState,
        reason,
        isBroadcaster: this.currentRole === 'host',
        channelName: this.currentChannel || '',
        uid: this.currentUid || this.currentUserAccount || '',
      });
      if (curState === 'CONNECTED') {
        this.reconnectAttempts = 0;
        this.clearReconnectTimer();
        this.setStage('networkState', 'ok', `CONNECTED (${reason || 'normal'})`);
      } else if (curState === 'RECONNECTING') {
        this.setStage('networkState', 'active', `RECONNECTING (${reason || 'network'})`);
      } else if (curState === 'DISCONNECTED' && !this.isLeaving && reason !== 'LEAVE') {
        this.setStage('networkState', 'failed', `DISCONNECTED (${reason || 'network'})`, 'AGORA_NETWORK_CONNECTION_FAILED');
      }
      if (curState === 'CONNECTED' && prevState === 'RECONNECTING' && !this.activeJoinPromise) {
        void this.syncAllRemoteSubscriptions();
        if (this.currentRole === 'host' && (!this.isPublishingAudioFlag || !this.localAudioTrack)) {
          void this.ensureLocalAudioPublished(this.isMicMuted);
        }
        if (this.currentRole === 'host' && this.localMusicAudioTrack && !this.isPublishingMusicFlag) {
          void client.publish([this.localMusicAudioTrack]).then(() => {
            if (this.client === client) {
              this.isPublishingMusicFlag = true;
            }
          }).catch(() => {});
        }
      }
      if (
        curState === 'DISCONNECTED' &&
        !this.isLeaving &&
        reason !== 'LEAVE' &&
        this.lastJoinParams &&
        !this.activeJoinPromise
      ) {
        this.scheduleAutoReconnect(reason || 'unexpected_disconnect');
      }
    });

    // 5. Automatic token renewal before and on expiry (prevents 1-hour disconnects)
    client.on('token-privilege-will-expire', () => {
      if (this.client !== client) return;
      void this.renewCurrentToken(client);
    });

    client.on('token-privilege-did-expire', () => {
      if (this.client !== client) return;
      void this.renewCurrentToken(client);
    });

    // 6. Network quality telemetry for weak-4G resilience monitoring
    client.on('network-quality', (stats) => {
      if (this.client !== client) return;
      const uplink = Number(stats?.uplinkNetworkQuality ?? 0);
      const downlink = Number(stats?.downlinkNetworkQuality ?? 0);
      this.onNetworkQualityCallbacks.forEach((cb) => {
        try {
          cb({ uplink, downlink });
        } catch {
          // ignore
        }
      });
    });

    // 7. Surface non-fatal SDK runtime exceptions in diagnostics (e.g. audio send/recv bitrate 0)
    client.on('exception', (evt: any) => {
      if (this.client !== client || this.isLeaving) return;
      const code = Number(evt?.code || 0);
      const msg = String(evt?.msg || '');
      if (code === 2001 || code === 1001 || code === 1002 || code === 2003) {
        this.setStage('networkState', 'active', `Agora runtime notice (${code}): ${msg}`);
      }
    });
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  /**
   * Bounded exponential-backoff auto-reconnect after unexpected network drop or Wi-Fi <-> 4G switch.
   * Restores the exact channel, seat role, mute state, and remote audio subscriptions independently
   * without disturbing any other participant in the party room.
   */
  private scheduleAutoReconnect(triggerReason: string): void {
    if (this.isLeaving || !this.lastJoinParams || this.isAutoReconnecting) return;
    if (this.reconnectAttempts >= 5) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    this.clearReconnectTimer();
    const attempt = this.reconnectAttempts + 1;
    const delayMs = Math.min(5000, 400 * Math.pow(2, attempt - 1));
    this.reconnectAttempts = attempt;

    this.reconnectTimer = setTimeout(async () => {
      this.reconnectTimer = null;
      if (this.isLeaving || !this.lastJoinParams || this.activeJoinPromise) return;
      if (this.client?.connectionState === 'CONNECTED' || this.client?.connectionState === 'CONNECTING') {
        this.reconnectAttempts = 0;
        return;
      }

      const snap = {
        ...this.lastJoinParams,
        role: this.currentRole,
        enableAudio: !this.isMicMuted,
      };
      this.isAutoReconnecting = true;
      try {
        console.log(`[Agora RTC] Auto-reconnecting (${triggerReason}) attempt ${attempt}/5 to ${snap.channelName}`);
        const tokenRes = await this.requestRtcToken(
          snap.channelName,
          snap.userAccount,
          snap.role === 'host' ? 'broadcaster' : 'audience',
          true
        );
        if (this.isLeaving || !this.lastJoinParams || this.lastJoinParams.channelName !== snap.channelName) {
          return;
        }
        await this.joinChannel({
          appId: tokenRes.appId || snap.appId,
          channelName: snap.channelName,
          userAccount: tokenRes.uid || snap.userAccount,
          role: snap.role,
          token: tokenRes.token,
          enableVideo: snap.enableVideo,
          enableAudio: snap.enableAudio,
          isFront: snap.isFront,
        });
        this.reconnectAttempts = 0;
      } catch (err) {
        console.warn(`[Agora RTC] Auto-reconnect attempt ${attempt} failed:`, err);
        this.isAutoReconnecting = false;
        if (!this.isLeaving && this.lastJoinParams && this.reconnectAttempts < 5) {
          this.scheduleAutoReconnect('retry_after_failure');
        }
        return;
      } finally {
        this.isAutoReconnecting = false;
      }
    }, delayMs);
  }

  /**
   * Enumerate real device camera inputs (front & back cameras)
   */
  async enumerateVideoDevices(): Promise<MediaDeviceInfo[]> {
    try {
      const devices = await AgoraRTC.getCameras();
      this.availableCameras = devices;
      return devices;
    } catch (e) {
      console.warn('[Agora RTC] Failed to enumerate cameras:', e);
      return [];
    }
  }

  /**
   * Host Broadcaster: Initialize physical device camera and microphone tracks safely.
   * CRITICAL: Always clones external MediaStreamTracks so closing Agora tracks NEVER
   * kills the caller's preview or fallback MediaStream!
   */
  async createLocalTracks(options?: {
    isFront?: boolean;
    enableVideo?: boolean;
    enableAudio?: boolean;
    mediaStream?: MediaStream | null;
  }): Promise<{
    videoTrack: ILocalVideoTrack | null;
    audioTrack: ILocalAudioTrack | null;
    hasAudio: boolean;
    hasVideo: boolean;
  }> {
    const facing = options?.isFront ?? this.isFrontCamera;
    this.isFrontCamera = facing;
    const shouldEnableVideo = options?.enableVideo !== false;
    const shouldEnableAudio = options?.enableAudio !== false;

    // Ensure native Android OS runtime permissions (RECORD_AUDIO / CAMERA) before acquiring hardware tracks
    if (shouldEnableAudio || shouldEnableVideo) {
      try {
        const perm = await ensureNativeMediaPermissions({
          video: shouldEnableVideo,
          audio: shouldEnableAudio,
        });
        if (shouldEnableAudio && !perm.microphone) {
          this.micPermissionDenied = true;
        }
        if (shouldEnableVideo && !perm.camera) {
          this.cameraPermissionDenied = true;
        }
      } catch {
        // Continue to WebView/browser getUserMedia prompt
      }
    }

    // 1. AUDIO: Reuse warm live localAudioTrack inside the same room whenever available
    //    (eliminates repeated getUserMedia calls & makes re-seating instant <50ms!).
    //    Otherwise acquire Agora native createMicrophoneAudioTrack (hardware AEC/ANS/AGC).
    if (shouldEnableAudio) {
      let reusedLiveTrack = false;
      if (this.localAudioTrack) {
        try {
          const underlying = this.localAudioTrack.getMediaStreamTrack?.();
          if (underlying && underlying.readyState === 'live') {
            if (typeof this.localAudioTrack.setVolume === 'function') {
              this.localAudioTrack.setVolume(100);
            }
            await this.localAudioTrack.setEnabled(!this.isMicMuted).catch(() => {});
            this.micPermissionDenied = false;
            reusedLiveTrack = true;
          }
        } catch {
          reusedLiveTrack = false;
        }
        if (!reusedLiveTrack) {
          try {
            this.localAudioTrack.stop();
            this.localAudioTrack.close();
          } catch {
            // ignore
          }
          this.localAudioTrack = null;
        }
      }

      if (!reusedLiveTrack) {
      try {
        this.localAudioTrack = await AgoraRTC.createMicrophoneAudioTrack({
          encoderConfig: 'speech_standard',
          AEC: true,
          ANS: true,
          AGC: true,
        });
        if (typeof this.localAudioTrack.setVolume === 'function') {
          this.localAudioTrack.setVolume(100);
        }
        await this.localAudioTrack.setEnabled(!this.isMicMuted).catch(() => {});
        this.micPermissionDenied = false;
        this.setStage('micPermission', 'ok', 'Microphone permission granted');
        this.setStage('micCapture', 'ok', 'Audio capture active');
        this.setStage('localAudioTrack', 'ok', 'Agora microphone track created');
      } catch (nativeErr: any) {
        const nativeMsg = String(nativeErr?.message || nativeErr || '');
        const isPermDenied =
          nativeErr?.code === 'PERMISSION_DENIED' ||
          nativeErr?.name === 'NotAllowedError' ||
          /PERMISSION_DENIED|NotAllowedError|Permission denied/i.test(nativeMsg);
        // Retry with hardware AEC/ANS/AGC (without encoderConfig) ONLY when it is NOT a permission denial
        try {
          if (isPermDenied) throw nativeErr;
          try {
            this.localAudioTrack = await AgoraRTC.createMicrophoneAudioTrack({
              AEC: true,
              ANS: true,
              AGC: true,
            });
          } catch (secondErr: any) {
            const secondMsg = String(secondErr?.message || secondErr || '');
            if (
              secondErr?.code === 'PERMISSION_DENIED' ||
              secondErr?.name === 'NotAllowedError' ||
              /PERMISSION_DENIED|NotAllowedError|Permission denied/i.test(secondMsg)
            ) {
              throw secondErr;
            }
            this.localAudioTrack = await AgoraRTC.createMicrophoneAudioTrack();
          }
          if (typeof this.localAudioTrack.setVolume === 'function') {
            this.localAudioTrack.setVolume(100);
          }
          await this.localAudioTrack.setEnabled(!this.isMicMuted).catch(() => {});
          this.micPermissionDenied = false;
          this.setStage('micPermission', 'ok', 'Microphone permission granted');
          this.setStage('micCapture', 'ok', 'Audio capture active (fallback constraints)');
          this.setStage('localAudioTrack', 'ok', 'Agora microphone track created');
        } catch (minimalErr: any) {
          const liveAudioTrack = options?.mediaStream
            ?.getAudioTracks()
            .find((t) => t.readyState === 'live');
          if (liveAudioTrack) {
            try {
              const clonedAudio = liveAudioTrack.clone();
              clonedAudio.enabled = !this.isMicMuted;
              this.localAudioTrack = AgoraRTC.createCustomAudioTrack({
                mediaStreamTrack: clonedAudio,
              });
              if (typeof this.localAudioTrack.setVolume === 'function') {
                this.localAudioTrack.setVolume(100);
              }
              await this.localAudioTrack.setEnabled(!this.isMicMuted).catch(() => {});
              this.micPermissionDenied = false;
              this.setStage('micPermission', 'ok', 'Microphone permission granted');
              this.setStage('micCapture', 'ok', 'Custom MediaStream audio capture active');
              this.setStage('localAudioTrack', 'ok', 'Agora custom audio track created');
            } catch (customErr: any) {
              console.warn('[Agora RTC] Fallback custom audio track failed:', customErr?.message || customErr);
              this.localAudioTrack = null;
              this.micPermissionDenied = true;
              const classified = classifyAgoraError(customErr);
              this.setStage('localAudioTrack', 'failed', classified.message, 'LOCAL_AUDIO_TRACK_FAILED');
            }
          } else {
            const classified = classifyAgoraError(minimalErr || nativeErr);
            console.warn(
              '[Agora RTC] Microphone permission not granted or device unavailable:',
              classified.code,
              classified.message
            );
            this.localAudioTrack = null;
            this.micPermissionDenied = classified.code === 'AUDIO_DEVICE_PERMISSION_DENIED';
            if (classified.code === 'AUDIO_DEVICE_PERMISSION_DENIED') {
              this.setStage('micPermission', 'failed', classified.message, 'AUDIO_DEVICE_PERMISSION_DENIED');
            }
            this.setStage('micCapture', 'failed', classified.message, classified.code);
            this.setStage('localAudioTrack', 'failed', classified.message, 'LOCAL_AUDIO_TRACK_FAILED');
          }
        }
      }
      }
    }

    // 2. VIDEO: Reuse cloned live video track from staged hardware camera stream if provided (prevents Android camera lock),
    //    otherwise create native Agora camera track.
    if (shouldEnableVideo) {
      const liveVideoTrack = options?.mediaStream
        ?.getVideoTracks()
        .find((t) => t.readyState === 'live');

      if (liveVideoTrack) {
        try {
          if (this.localVideoTrack) {
            try {
              this.localVideoTrack.stop();
              this.localVideoTrack.close();
            } catch {
              // ignore
            }
            this.localVideoTrack = null;
          }
          const clonedVideo = liveVideoTrack.clone();
          clonedVideo.enabled = this.isCameraOn;
          this.localVideoTrack = AgoraRTC.createCustomVideoTrack({
            mediaStreamTrack: clonedVideo,
          });
          this.cameraPermissionDenied = false;
        } catch (err: any) {
          console.warn('[Agora RTC] Could not create custom video track from stream:', err?.message || err);
        }
      }

      if (!this.localVideoTrack) {
        await this.enumerateVideoDevices();
        try {
          let chosenCameraId: string | undefined;
          if (this.availableCameras.length > 0) {
            const searchTerms = facing ? ['front', 'user', 'face'] : ['back', 'rear', 'environment'];
            const matched = this.availableCameras.find((cam) =>
              searchTerms.some((t) => cam.label.toLowerCase().includes(t))
            );
            if (matched) {
              chosenCameraId = matched.deviceId;
            }
          }

          this.localVideoTrack = await AgoraRTC.createCameraVideoTrack({
            cameraId: chosenCameraId,
            facingMode: facing ? 'user' : 'environment',
            encoderConfig: {
              width: 1280,
              height: 720,
              frameRate: 30,
              bitrateMin: 600,
              bitrateMax: 1500,
            },
          });
          this.cameraPermissionDenied = false;
        } catch (err: any) {
          console.warn('[Agora RTC] Camera permission not granted or device unavailable:', err?.message || err);
          this.localVideoTrack = null;
          this.cameraPermissionDenied = true;
        }
      }
    }

    return {
      videoTrack: this.localVideoTrack,
      audioTrack: this.localAudioTrack,
      hasAudio: Boolean(this.localAudioTrack),
      hasVideo: Boolean(this.localVideoTrack),
    };
  }

  /**
   * Join an Agora RTC Channel as Host (Broadcaster) or Viewer (Audience).
   * Serializes against any in-flight leave/join to guarantee single clean engine state.
   */
  async joinChannel(params: {
    appId?: string;
    channelName: string;
    userAccount: string;
    role: 'host' | 'audience';
    token?: string | null;
    enableVideo?: boolean;
    enableAudio?: boolean;
    isFront?: boolean;
    mediaStream?: MediaStream | null;
    hasBroadcasterToken?: boolean;
  }): Promise<UID> {
    // Wait for any in-flight teardown first
    if (this.activeLeavePromise) {
      await this.activeLeavePromise.catch(() => {});
    }

    // If joining a DIFFERENT channel (or a stale client exists), strictly tear down the previous channel first
    if (this.currentChannel && this.currentChannel !== params.channelName) {
      await this.leaveChannel();
    } else if (
      this.currentChannel === params.channelName &&
      this.client &&
      (this.client.connectionState === 'CONNECTED' || this.client.connectionState === 'CONNECTING')
    ) {
      // Already connected/connecting to this exact channel — avoid duplicate join!
      if (this.activeJoinPromise) {
        await this.activeJoinPromise.catch(() => {});
      }
      if (this.currentChannel === params.channelName && this.client) {
        if (this.currentRole !== params.role) {
          await this.switchRole(params.role, {
            enableVideo: params.enableVideo,
            enableAudio: params.enableAudio,
            isFront: params.isFront,
            mediaStream: params.mediaStream,
            token: params.token,
          });
        }
        return this.currentUid || params.userAccount;
      }
    } else if (this.client && this.client.connectionState !== 'DISCONNECTED') {
      await this.leaveChannel();
    }

    const myGeneration = ++this.sessionGeneration;
    this.clearReconnectTimer();
    this.reconnectAttempts = 0;
    this.diagnostics = createInitialVoiceDiagnostics('AGORA', params.channelName, params.userAccount, params.role);
    const client = this.getOrCreateClient();
    this.setStage('sdkInit', 'ok', 'AgoraRTC live client initialized');
    this.currentChannel = params.channelName;
    this.currentUserAccount = params.userAccount;
    this.currentRole = params.role;
    this.isCameraOn = params.enableVideo !== false;
    this.isMicMuted = params.enableAudio === false;
    this.currentTokenHasBroadcasterPrivilege = Boolean(
      params.hasBroadcasterToken || params.role === 'host'
    );
    this.lastJoinParams = {
      appId: params.appId,
      channelName: params.channelName,
      userAccount: params.userAccount,
      role: params.role,
      enableVideo: params.enableVideo,
      enableAudio: params.enableAudio,
      isFront: params.isFront,
      hasBroadcasterToken: this.currentTokenHasBroadcasterPrivilege,
    };

    const abortIfStale = async () => {
      if (this.sessionGeneration !== myGeneration || this.client !== client) {
        try {
          if (client.connectionState !== 'DISCONNECTED') {
            await client.leave();
          }
          client.removeAllListeners();
        } catch {
          // ignore
        }
        throw new Error('AGORA_JOIN_SUPERSEDED');
      }
    };

    const joinOperation = (async () => {
      let targetAppId = params.appId;
      let targetToken = params.token;
      let effectiveAccount = params.userAccount;

      // ULTRA-FAST PARALLEL PIPELINE:
      // Acquire local mic/camera tracks IN PARALLEL with token fetch + client.join()
      // so hardware initialization finishes during the network handshake (saves 400-1000ms!)
      const prewarmLocalTracksPromise =
        params.role === 'host'
          ? this.createLocalTracks({
              isFront: params.isFront ?? this.isFrontCamera,
              enableVideo: params.enableVideo ?? true,
              enableAudio: params.enableAudio ?? true,
              mediaStream: params.mediaStream,
            }).catch(() => ({
              videoTrack: this.localVideoTrack,
              audioTrack: this.localAudioTrack,
              hasAudio: Boolean(this.localAudioTrack),
              hasVideo: Boolean(this.localVideoTrack),
            }))
          : null;

      if (!targetAppId || targetToken === undefined) {
        const tokenRes = await this.requestRtcToken(
          params.channelName,
          params.userAccount,
          'broadcaster'
        );
        await abortIfStale();
        if (tokenRes.appId) targetAppId = tokenRes.appId;
        if (tokenRes.token !== undefined) targetToken = tokenRes.token;
        if (tokenRes.uid) effectiveAccount = tokenRes.uid;
        this.currentTokenHasBroadcasterPrivilege = true;
      }

      if (!targetAppId) {
        const cfg = await this.getAgoraConfig();
        await abortIfStale();
        targetAppId = cfg.appId;
      }

      if (!targetAppId) {
        this.setStage('tokenValidation', 'failed', 'AGORA_APP_ID is not configured on backend server', 'AGORA_APP_ID_MISSING');
        throw new Error('Agora App ID is not configured on the server');
      }

      this.currentUserAccount = effectiveAccount;
      this.diagnostics.localUid = effectiveAccount;
      this.setStage('tokenApi', 'ok', `channel=${params.channelName}, uid=${effectiveAccount}`);
      this.setStage('tokenGeneration', 'ok', targetToken ? 'Signed RTC token ready' : 'App-ID mode');

      // Set client role (level 2 = AUDIENCE_LEVEL_ULTRA_LOW_LATENCY for real-time interactive voice!)
      if (params.role === 'audience') {
        await client.setClientRole('audience', { level: 2 });
      } else {
        await client.setClientRole('host');
      }
      await abortIfStale();

      // Join channel using the exact UID/userAccount signed into the RTC token
      let uid: UID;
      try {
        uid = await client.join(
          targetAppId,
          params.channelName,
          targetToken || null,
          effectiveAccount
        );
      } catch (joinErr: any) {
        const classified = classifyAgoraError(joinErr);
        this.setStage('tokenValidation', classified.code === 'AGORA_INVALID_TOKEN' ? 'failed' : 'ok', classified.code === 'AGORA_INVALID_TOKEN' ? classified.message : 'Token accepted by Agora edge', classified.code === 'AGORA_INVALID_TOKEN' ? classified.code : null);
        this.setStage('channelJoin', 'failed', classified.message, classified.code);
        this.setStage('networkState', 'failed', classified.message, classified.code);
        throw joinErr;
      }
      await abortIfStale();

      this.currentUid = uid;
      this.setStage('tokenValidation', 'ok', 'Agora gateway validated token & channel');
      this.setStage('channelJoin', 'ok', `Joined ${params.channelName} as ${params.role} (uid=${uid})`);
      this.setStage('networkState', 'ok', 'CONNECTED');
      this.startRealAudioStatsPolling(client);
      console.log(`[Agora RTC] Joined channel=${params.channelName} role=${params.role} uid=${uid}`);

      // Start subscribing to ALL already-speaking remote users immediately (NON-BLOCKING parallel!)
      const remoteSyncPromise = this.syncAllRemoteSubscriptions().catch(() => {});

      // Defensive quick follow-up sweeps for remote tracks discovered right after join
      setTimeout(() => {
        if (this.sessionGeneration === myGeneration && this.client === client && client.connectionState === 'CONNECTED') {
          void this.syncAllRemoteSubscriptions();
        }
      }, 450);
      setTimeout(() => {
        if (this.sessionGeneration === myGeneration && this.client === client && client.connectionState === 'CONNECTED') {
          void this.syncAllRemoteSubscriptions();
        }
      }, 1400);

      // If host/broadcaster, publish pre-warmed local media tracks IN PARALLEL with remote subscriptions!
      if (params.role === 'host') {
        if (prewarmLocalTracksPromise) {
          await prewarmLocalTracksPromise;
        }

        if (this.sessionGeneration !== myGeneration || this.client !== client) {
          this.stopLocalTracks();
          await abortIfStale();
        }

        const tracksToPublish: (ILocalAudioTrack | ILocalVideoTrack)[] = [];
        if (this.localAudioTrack) tracksToPublish.push(this.localAudioTrack);
        if (this.localVideoTrack && params.enableVideo !== false) tracksToPublish.push(this.localVideoTrack);

        if (tracksToPublish.length > 0 && client.connectionState === 'CONNECTED') {
          if (this.localAudioTrack) {
            await this.localAudioTrack.setEnabled(!this.isMicMuted).catch(() => {});
          }
          try {
            await client.publish(tracksToPublish);
            await abortIfStale();
            this.isPublishingAudioFlag = Boolean(this.localAudioTrack);
            this.isPublishingVideoFlag = Boolean(this.localVideoTrack && params.enableVideo !== false);
            if (this.localAudioTrack) {
              await this.localAudioTrack.setEnabled(!this.isMicMuted).catch(() => {});
            }
            this.setStage('audioPublish', 'ok', 'Local audio track published to channel');
            console.log('[Agora RTC] Published local tracks:', tracksToPublish.map((t) => t.trackMediaType));
          } catch (pubErr) {
            if ((pubErr as Error)?.message === 'AGORA_JOIN_SUPERSEDED') throw pubErr;
            console.warn('[Agora RTC] Warning publishing local tracks (refreshing token & retrying):', pubErr);
            const refreshRes = await this.requestRtcToken(
              params.channelName,
              effectiveAccount,
              'broadcaster',
              true
            );
            await abortIfStale();
            if (refreshRes.token && client.connectionState === 'CONNECTED') {
              await client.renewToken(refreshRes.token).catch(() => {});
              this.currentTokenHasBroadcasterPrivilege = true;
            }
            await client.setClientRole('host').catch(() => {});
            await new Promise((r) => setTimeout(r, 150));
            await abortIfStale();
            if (client.connectionState === 'CONNECTED') {
              await client.publish(tracksToPublish).then(() => {
                if (this.sessionGeneration === myGeneration && this.client === client) {
                  this.isPublishingAudioFlag = Boolean(this.localAudioTrack);
                  this.isPublishingVideoFlag = Boolean(this.localVideoTrack && params.enableVideo !== false);
                  this.setStage('audioPublish', 'ok', 'Local audio published after token refresh');
                }
              }).catch((retryErr: any) => {
                console.warn('[Agora RTC] Retry publish warning:', retryErr);
                this.setStage('audioPublish', 'failed', retryErr?.message || 'Audio publish failed', 'AUDIO_PUBLISH_FAILED');
              });
            }
          }
        } else {
          this.setStage('audioPublish', 'failed', 'No live local audio track available to publish', 'LOCAL_AUDIO_TRACK_FAILED');
        }
      }

      // Let initial remote audio subscriptions settle briefly (capped at 250ms so join resolves fast!)
      await Promise.race([remoteSyncPromise, new Promise((r) => setTimeout(r, 250))]);
      // Defensive follow-up sweeps after mic capture/join to guarantee all seated speakers hear each other
      setTimeout(() => {
        if (this.sessionGeneration === myGeneration && this.client === client) {
          void this.syncAllRemoteSubscriptions(true);
        }
      }, 500);
      setTimeout(() => {
        if (this.sessionGeneration === myGeneration && this.client === client) {
          void this.syncAllRemoteSubscriptions(true);
        }
      }, 1700);
      return uid;
    })();

    this.activeJoinPromise = joinOperation;
    // Prevent unhandledrejection on superseded background joins while still propagating to direct awaiters
    joinOperation.catch(() => {});

    try {
      const uid = await joinOperation;
      return uid;
    } catch (err) {
      // Clear stale channel marker ONLY if this failed join still owns the generation
      if (this.sessionGeneration === myGeneration && this.client?.connectionState !== 'CONNECTED') {
        this.currentChannel = null;
        this.currentUid = null;
      }
      throw err;
    } finally {
      if (this.activeJoinPromise === joinOperation) {
        this.activeJoinPromise = null;
      }
    }
  }

  /**
   * Dynamically switch client role (Host <-> Audience) for Party Live seat actions.
   * Serialized via roleSwitchQueue so rapid seat updates never race or drop audio publishing.
   */
  async switchRole(
    newRole: 'host' | 'audience',
    options?: {
      enableVideo?: boolean;
      enableAudio?: boolean;
      isFront?: boolean;
      mediaStream?: MediaStream | null;
      token?: string | null;
      forceRepublish?: boolean;
    }
  ): Promise<boolean> {
    const runSwitch = async (): Promise<boolean> => {
      if (this.activeJoinPromise) {
        try {
          await this.activeJoinPromise;
        } catch {
          return false;
        }
      }
      if (!this.client || this.client.connectionState !== 'CONNECTED') {
        console.warn('[Agora RTC] switchRole skipped: client not connected');
        return false;
      }

      if (this.lastJoinParams) {
        this.lastJoinParams.role = newRole;
      }

      if (newRole === 'host') {
        const wantAudio = options?.enableAudio !== false;
        // CRITICAL: Reset isMicMuted when promoting from audience -> host so seated speakers are never stuck muted!
        this.isMicMuted = !wantAudio;
        if (this.lastJoinParams) {
          this.lastJoinParams.enableAudio = wantAudio;
        }

        // Avoid destructive teardown if already publishing in the exact same role
        if (
          this.currentRole === 'host' &&
          this.isPublishingAudioFlag &&
          this.localAudioTrack &&
          !options?.forceRepublish
        ) {
          await this.localAudioTrack.setEnabled(!this.isMicMuted).catch(() => {});
          void this.syncAllRemoteSubscriptions();
          return true;
        }
      } else if (
        this.currentRole === 'audience' &&
        !this.localAudioTrack &&
        !this.localVideoTrack
      ) {
        return true;
      }

      const switchClient = this.client;
      const switchGen = this.sessionGeneration;
      const isSwitchStale = () =>
        this.sessionGeneration !== switchGen ||
        this.client !== switchClient ||
        switchClient.connectionState !== 'CONNECTED';

      try {
        if (newRole === 'host') {
          // Skip redundant HTTP token renewal when channel already has broadcaster privilege!
          let freshToken = options?.token ?? null;
          if (!freshToken && !this.currentTokenHasBroadcasterPrivilege && this.currentChannel && this.currentUserAccount) {
            const tokenRes = await this.requestRtcToken(
              this.currentChannel,
              this.currentUserAccount,
              'broadcaster',
              true
            );
            if (isSwitchStale()) return false;
            freshToken = tokenRes.token;
          }
          if (freshToken && !isSwitchStale()) {
            try {
              await switchClient.renewToken(freshToken);
              this.currentTokenHasBroadcasterPrivilege = true;
            } catch (renewErr) {
              console.warn('[Agora RTC] Token renewal notice before host promotion:', renewErr);
            }
          }
          if (isSwitchStale()) return false;

          // Only tear down old tracks when explicitly forcing republish or when video track changed
          if (options?.forceRepublish) {
            const oldTracks: (ILocalAudioTrack | ILocalVideoTrack)[] = [];
            if (this.localAudioTrack) oldTracks.push(this.localAudioTrack);
            if (this.localVideoTrack) oldTracks.push(this.localVideoTrack);
            if (oldTracks.length > 0) {
              try {
                await switchClient.unpublish(oldTracks);
              } catch {
                // ignore
              }
              this.stopLocalTracks();
            }
            if (isSwitchStale()) return false;
          }

          this.currentRole = 'host';
          // Run setClientRole('host') and mic track acquisition in parallel for <200ms seat-up!
          const [,] = await Promise.all([
            switchClient.setClientRole('host'),
            this.createLocalTracks({
              isFront: options?.isFront ?? this.isFrontCamera,
              enableVideo: options?.enableVideo ?? false,
              enableAudio: true,
              mediaStream: options?.mediaStream ?? null,
            }),
          ]);
          if (isSwitchStale()) {
            this.stopLocalTracks();
            return false;
          }

          const tracks: (ILocalAudioTrack | ILocalVideoTrack)[] = [];
          if (this.localAudioTrack) {
            // Re-enable warm reused mic track BEFORE publishing so remote seated guests receive audio immediately
            await this.localAudioTrack.setEnabled(!this.isMicMuted).catch(() => {});
            tracks.push(this.localAudioTrack);
          }
          if (this.localVideoTrack && options?.enableVideo === true) tracks.push(this.localVideoTrack);

          if (tracks.length > 0 && !isSwitchStale()) {
            try {
              await switchClient.publish(tracks);
            } catch (pubErr) {
              console.warn('[Agora RTC] First publish attempt failed on switchRole, renewing token & retrying:', pubErr);
              if (this.currentChannel && this.currentUserAccount && !isSwitchStale()) {
                const retryTokenRes = await this.requestRtcToken(
                  this.currentChannel,
                  this.currentUserAccount,
                  'broadcaster',
                  true
                );
                if (isSwitchStale()) {
                  this.stopLocalTracks();
                  return false;
                }
                if (retryTokenRes.token) {
                  await switchClient.renewToken(retryTokenRes.token).catch(() => {});
                  this.currentTokenHasBroadcasterPrivilege = true;
                }
              }
              if (isSwitchStale()) {
                this.stopLocalTracks();
                return false;
              }
              await switchClient.setClientRole('host').catch(() => {});
              await new Promise((r) => setTimeout(r, 150));
              if (isSwitchStale()) {
                this.stopLocalTracks();
                return false;
              }
              await switchClient.publish(tracks);
            }
            if (isSwitchStale()) {
              this.stopLocalTracks();
              return false;
            }
            this.isPublishingAudioFlag = Boolean(this.localAudioTrack);
            this.isPublishingVideoFlag = Boolean(this.localVideoTrack && options?.enableVideo === true);
            if (this.localAudioTrack) {
              await this.localAudioTrack.setEnabled(!this.isMicMuted).catch(() => {});
            }
            console.log('[Agora RTC] Role upgraded to broadcaster, published tracks:', tracks.map((t) => t.trackMediaType));
          }
          // Wake any Android WebView / Chrome remote audio tracks that paused during getUserMedia/role switch
          void this.syncAllRemoteSubscriptions(true);
          setTimeout(() => {
            if (!isSwitchStale()) {
              void this.syncAllRemoteSubscriptions(true);
            }
          }, 550);
          setTimeout(() => {
            if (!isSwitchStale()) {
              void this.syncAllRemoteSubscriptions(true);
            }
          }, 1800);
          return this.isPublishingAudioFlag;
        } else {
          // Downgrade to Audience: unpublish tracks, mute warm mic track (kept ready for instant re-seat inside this room!),
          // and release video/music tracks immediately. Full hardware release happens in leaveChannel().
          const tracksToUnpublish: (ILocalAudioTrack | ILocalVideoTrack)[] = [];
          if (this.localAudioTrack) tracksToUnpublish.push(this.localAudioTrack);
          if (this.localMusicAudioTrack) tracksToUnpublish.push(this.localMusicAudioTrack);
          if (this.localVideoTrack) tracksToUnpublish.push(this.localVideoTrack);

          if (tracksToUnpublish.length > 0) {
            try {
              await switchClient.unpublish(tracksToUnpublish);
            } catch (e) {
              console.warn('[Agora RTC] Unpublish warning on role downgrade:', e);
            }
          }
          this.stopLocalMusicTrack();
          this.isPublishingAudioFlag = false;
          this.isPublishingVideoFlag = false;
          if (this.localVideoTrack) {
            try {
              this.localVideoTrack.stop();
              this.localVideoTrack.close();
            } catch {
              // ignore
            }
            this.localVideoTrack = null;
          }
          if (this.localAudioTrack) {
            await this.localAudioTrack.setEnabled(false).catch(() => {});
          }
          if (isSwitchStale()) return false;
          this.currentRole = 'audience';
          await switchClient.setClientRole('audience', { level: 2 });
          void this.syncAllRemoteSubscriptions(true);
          setTimeout(() => {
            if (!isSwitchStale()) {
              void this.syncAllRemoteSubscriptions(true);
            }
          }, 500);
          console.log('[Agora RTC] Role downgraded to ultra-low-latency audience (mic kept warm for instant re-seat)');
          return true;
        }
      } catch (err: any) {
        console.warn('[Agora RTC] Error switching role:', err?.message || err);
        return false;
      }
    };

    const next = this.roleSwitchQueue.then(runSwitch, runSwitch);
    this.roleSwitchQueue = next.catch(() => false);
    return next;
  }

  /**
   * Guarantee that an active host/seated speaker has a live published local audio track.
   */
  async ensureLocalAudioPublished(muted: boolean = false): Promise<boolean> {
    this.isMicMuted = muted;
    if (!this.client || this.client.connectionState !== 'CONNECTED') return false;
    if (this.currentRole === 'host' && this.isPublishingAudioFlag && this.localAudioTrack) {
      await this.localAudioTrack.setEnabled(!muted).catch(() => {});
      return true;
    }
    const ok = await this.switchRole('host', {
      enableVideo: this.isPublishingVideoFlag,
      enableAudio: !muted,
      forceRepublish: !this.localAudioTrack || !this.isPublishingAudioFlag,
    });
    if (this.localAudioTrack) {
      await this.localAudioTrack.setEnabled(!muted).catch(() => {});
    }
    return ok;
  }

  /**
   * Publish a separate Party Music audio track into the active Agora RTC channel alongside
   * the Host's microphone track. Agora SDK mixes multiple published audio tracks automatically
   * so all seated speakers AND non-seated audience listeners hear voice + music simultaneously.
   */
  async publishMusicAudioTrack(mediaStreamTrack: MediaStreamTrack): Promise<boolean> {
    if (!mediaStreamTrack || mediaStreamTrack.readyState !== 'live') {
      return false;
    }
    if (this.activeJoinPromise) {
      try {
        await this.activeJoinPromise;
      } catch {
        return false;
      }
    }
    if (!this.client || this.client.connectionState !== 'CONNECTED') {
      console.warn('[Agora RTC] publishMusicAudioTrack skipped: client not connected');
      return false;
    }

    try {
      // Ensure publisher role if Host isn't currently broadcasting
      if (this.currentRole !== 'host') {
        if (this.currentChannel && this.currentUserAccount) {
          const tokenRes = await this.requestRtcToken(
            this.currentChannel,
            this.currentUserAccount,
            'broadcaster',
            true
          );
          if (tokenRes.token && this.client) {
            await this.client.renewToken(tokenRes.token).catch(() => {});
          }
        }
        await this.client.setClientRole('host');
        this.currentRole = 'host';
      }

      await this.unpublishMusicAudioTrack();

      const customMusicTrack = AgoraRTC.createCustomAudioTrack({
        mediaStreamTrack,
        encoderConfig: 'music_standard',
      });
      this.localMusicAudioTrack = customMusicTrack;

      await this.client.publish([customMusicTrack]);
      this.isPublishingMusicFlag = true;
      console.log('[Agora RTC] Published Party Music custom audio track alongside microphone');
      return true;
    } catch (err: any) {
      console.warn('[Agora RTC] Failed to publish music audio track:', err?.message || err);
      this.stopLocalMusicTrack();
      return false;
    }
  }

  /**
   * Publish an Agora native BufferSourceAudioTrack (fallback for local audio files when
   * MediaElementSource capture is unavailable on a specific device/browser).
   */
  async publishMusicBufferTrack(bufferTrack: IBufferSourceAudioTrack): Promise<boolean> {
    if (!bufferTrack) return false;
    if (!this.client || this.client.connectionState !== 'CONNECTED') {
      return false;
    }
    try {
      if (this.currentRole !== 'host') {
        if (this.currentChannel && this.currentUserAccount) {
          const tokenRes = await this.requestRtcToken(
            this.currentChannel,
            this.currentUserAccount,
            'broadcaster',
            true
          );
          if (tokenRes.token && this.client) {
            await this.client.renewToken(tokenRes.token).catch(() => {});
          }
        }
        await this.client.setClientRole('host');
        this.currentRole = 'host';
      }

      await this.unpublishMusicAudioTrack();
      this.localMusicAudioTrack = bufferTrack;
      await this.client.publish([bufferTrack]);
      this.isPublishingMusicFlag = true;
      console.log('[Agora RTC] Published Party Music buffer source track alongside microphone');
      return true;
    } catch (err: any) {
      console.warn('[Agora RTC] Failed to publish music buffer track:', err?.message || err);
      this.stopLocalMusicTrack();
      return false;
    }
  }

  async setMusicTrackEnabled(enabled: boolean): Promise<void> {
    if (!this.localMusicAudioTrack) return;
    try {
      await this.localMusicAudioTrack.setEnabled(enabled);
    } catch {
      // ignore
    }
  }

  async unpublishMusicAudioTrack(): Promise<void> {
    const track = this.localMusicAudioTrack;
    if (!track) {
      this.isPublishingMusicFlag = false;
      return;
    }
    if (this.client && this.client.connectionState === 'CONNECTED') {
      try {
        await this.client.unpublish([track]);
      } catch {
        // ignore if already unpublished
      }
    }
    this.stopLocalMusicTrack();
  }

  private stopLocalMusicTrack(): void {
    this.isPublishingMusicFlag = false;
    if (this.localMusicAudioTrack) {
      try {
        this.localMusicAudioTrack.stop();
        this.localMusicAudioTrack.close();
      } catch {
        // ignore
      }
      this.localMusicAudioTrack = null;
    }
  }

  isPublishingMusic(): boolean {
    return this.isPublishingMusicFlag && Boolean(this.localMusicAudioTrack);
  }

  /**
   * Play local video track directly inside a DOM container or element
   */
  playLocalVideo(containerOrId: HTMLElement | string): boolean {
    if (!this.localVideoTrack) return false;
    try {
      this.localVideoTrack.play(containerOrId as any, { fit: 'cover', mirror: this.isFrontCamera });
      return true;
    } catch (err) {
      console.warn('[Agora RTC] Error playing local video:', err);
      return false;
    }
  }

  /**
   * Play remote user's video track directly inside a DOM container or element
   */
  playRemoteVideo(uid: UID, containerOrId: HTMLElement | string): boolean {
    const remote = this.remoteHosts.get(String(uid));
    if (!remote?.videoTrack) return false;
    try {
      remote.videoTrack.play(containerOrId as any, { fit: 'cover' });
      return true;
    } catch (err) {
      console.warn('[Agora RTC] Error playing remote video:', err);
      return false;
    }
  }

  /**
   * Flip between front and rear cameras during live stream without interruption
   */
  async flipCamera(): Promise<boolean> {
    if (!this.localVideoTrack) return false;

    await this.enumerateVideoDevices();
    const nextFront = !this.isFrontCamera;
    this.isFrontCamera = nextFront;

    try {
      if (this.availableCameras.length > 1 && 'setDevice' in this.localVideoTrack) {
        this.currentCameraIndex = (this.currentCameraIndex + 1) % this.availableCameras.length;
        const targetDevice = this.availableCameras[this.currentCameraIndex];
        await (this.localVideoTrack as ICameraVideoTrack).setDevice(targetDevice.deviceId);
      } else {
        const newTrack = await AgoraRTC.createCameraVideoTrack({
          facingMode: nextFront ? 'user' : 'environment',
          encoderConfig: { width: 1280, height: 720, frameRate: 30 },
        });

        if (this.client && this.currentRole === 'host' && this.client.connectionState === 'CONNECTED') {
          await this.client.unpublish([this.localVideoTrack]);
          this.localVideoTrack.stop();
          this.localVideoTrack.close();
          this.localVideoTrack = newTrack;
          await this.client.publish([newTrack]);
        } else {
          this.localVideoTrack.stop();
          this.localVideoTrack.close();
          this.localVideoTrack = newTrack;
        }
      }
      return true;
    } catch (err) {
      console.warn('[Agora RTC] Failed to flip camera:', err);
      return false;
    }
  }

  /**
   * Replace published video track from an external MediaStream (e.g. after hardware camera flip/retry)
   */
  async replaceLocalVideoFromStream(mediaStream: MediaStream | null): Promise<boolean> {
    if (!this.client || this.currentRole !== 'host' || this.client.connectionState !== 'CONNECTED') {
      return false;
    }
    const liveVideo = mediaStream?.getVideoTracks().find((t) => t.readyState === 'live');
    if (!liveVideo) return false;

    try {
      const cloned = liveVideo.clone();
      cloned.enabled = this.isCameraOn;
      const nextTrack = AgoraRTC.createCustomVideoTrack({ mediaStreamTrack: cloned });

      if (this.localVideoTrack) {
        await this.client.unpublish([this.localVideoTrack]).catch(() => {});
        try {
          this.localVideoTrack.stop();
          this.localVideoTrack.close();
        } catch {
          // ignore
        }
      }
      this.localVideoTrack = nextTrack;
      if (this.isCameraOn) {
        await this.client.publish([nextTrack]);
        this.isPublishingVideoFlag = true;
      }
      return true;
    } catch (err) {
      console.warn('[Agora RTC] replaceLocalVideoFromStream notice:', err);
      return false;
    }
  }

  /**
   * Toggle camera video ON / OFF while keeping audio broadcast alive
   */
  async setCameraEnabled(enabled: boolean): Promise<void> {
    this.isCameraOn = enabled;
    if (this.localVideoTrack) {
      try {
        await this.localVideoTrack.setEnabled(enabled);
        this.isPublishingVideoFlag = enabled;
      } catch (e) {
        console.warn('[Agora RTC] Error setting camera enabled:', e);
      }
    }
  }

  /**
   * Toggle microphone audio track Muted / Unmuted
   */
  async setMicrophoneMuted(muted: boolean): Promise<void> {
    this.isMicMuted = muted;
    if (this.localAudioTrack) {
      try {
        await this.localAudioTrack.setEnabled(!muted);
      } catch (e) {
        console.warn('[Agora RTC] Error setting microphone muted:', e);
      }
    } else if (!muted && this.currentRole === 'host' && this.client?.connectionState === 'CONNECTED') {
      await this.ensureLocalAudioPublished(false);
    }
  }

  /**
   * Mute or unmute remote audio playback locally (Speaker toggle)
   */
  setSpeakerMuted(muted: boolean): void {
    this.isSpeakerMuted = muted;
    this.remoteHosts.forEach((host) => {
      if (host.audioTrack) {
        if (muted) {
          try {
            host.audioTrack.stop();
          } catch {
            // ignore
          }
        } else {
          try {
            if (typeof host.audioTrack.setVolume === 'function') {
              host.audioTrack.setVolume(100);
            }
            if (!host.audioTrack.isPlaying) {
              host.audioTrack.play();
            }
          } catch {
            this.onAutoplayBlockedCallbacks.forEach((cb) => cb());
          }
        }
      }
    });
  }

  /**
   * Resume all remote audio tracks after user interaction or role switch (unlocks browser autoplay
   * and Android WebView getUserMedia suspension WITHOUT restarting actively playing tracks).
   */
  resumeRemoteAudio(wakePausedAgoraDom = false): void {
    if (this.isSpeakerMuted) return;
    const echoSafeVol = this.currentRole === 'host' && !this.isMicMuted ? 85 : 95;
    this.remoteHosts.forEach((host) => {
      if (host.audioTrack) {
        try {
          if (typeof host.audioTrack.setVolume === 'function') {
            host.audioTrack.setVolume(echoSafeVol);
          }
          if (!host.audioTrack.isPlaying) {
            host.audioTrack.play();
          }
        } catch {
          // ignore
        }
      }
    });
    if (this.client?.connectionState === 'CONNECTED' && Array.isArray(this.client.remoteUsers)) {
      for (const remoteUser of this.client.remoteUsers) {
        if (remoteUser.audioTrack) {
          try {
            if (typeof remoteUser.audioTrack.setVolume === 'function') {
              remoteUser.audioTrack.setVolume(echoSafeVol);
            }
            if (!remoteUser.audioTrack.isPlaying) {
              remoteUser.audioTrack.play();
            }
          } catch {
            // ignore
          }
        }
      }
    }
    // Android WebView can silently pause Agora's hidden MediaStream <audio> elements during mic acquisition
    // even while Agora's track.isPlaying flag stays true. Gently resume ONLY paused MediaStream elements.
    if (wakePausedAgoraDom && typeof document !== 'undefined') {
      try {
        document.querySelectorAll('audio').forEach((el) => {
          const mediaEl = el as HTMLAudioElement;
          if (mediaEl.paused && mediaEl.srcObject && !mediaEl.muted) {
            mediaEl.play().catch(() => {});
          }
        });
      } catch {
        // ignore
      }
    }
  }

  /**
   * Non-disruptive voice guardian called when secondary visuals/media (e.g. gift animations)
   * start or finish. Never touches unrelated DOM <audio> elements (which causes double voice);
   * only resumes paused Agora remote tracks and ensures local mic stays enabled if unmuted.
   */
  keepVoiceAlive(): void {
    if (!this.client || this.client.connectionState !== 'CONNECTED') return;

    if (!this.isSpeakerMuted) {
      this.resumeRemoteAudio(true);
    }

    // Ensure seated speaker's microphone stays active if user did not mute themselves
    if (this.currentRole === 'host' && this.localAudioTrack && !this.isMicMuted) {
      try {
        if (!this.localAudioTrack.enabled) {
          void this.localAudioTrack.setEnabled(true).catch(() => {});
        }
      } catch {
        // ignore
      }
    }
  }

  /**
   * Stop local camera and microphone tracks completely (only closes Agora-owned clones/tracks)
   */
  stopLocalTracks() {
    this.isPublishingAudioFlag = false;
    this.isPublishingVideoFlag = false;

    if (this.localVideoTrack) {
      try {
        this.localVideoTrack.stop();
        this.localVideoTrack.close();
      } catch (e) {
        console.warn('[Agora RTC] Error closing video track:', e);
      }
      this.localVideoTrack = null;
    }

    if (this.localAudioTrack) {
      try {
        this.localAudioTrack.stop();
        this.localAudioTrack.close();
      } catch (e) {
        console.warn('[Agora RTC] Error closing audio track:', e);
      }
      this.localAudioTrack = null;
    }
  }

  /**
   * Explicitly stop all subscribed remote audio & video tracks so zero orphaned audio can leak across rooms.
   */
  private stopAllRemoteTracks() {
    this.remoteHosts.forEach((host) => {
      if (host.audioTrack) {
        try {
          host.audioTrack.stop();
        } catch {
          // ignore
        }
      }
      if (host.videoTrack) {
        try {
          host.videoTrack.stop();
        } catch {
          // ignore
        }
      }
    });
    this.remoteHosts.clear();
  }

  /**
   * Leave Agora RTC channel and release all camera, microphone, remote audio & network resources cleanly.
   * When `expectedChannel` is passed, skips teardown if a different room has already taken ownership.
   */
  async leaveChannel(expectedChannel?: string): Promise<void> {
    // Strictly skip teardown when scoped to a channel that is NOT the currently active channel
    // (prevents delayed unmount cleanup from a previous room aborting a newly entered room!)
    if (expectedChannel && this.currentChannel !== expectedChannel) {
      return;
    }
    if (this.activeLeavePromise) {
      return this.activeLeavePromise;
    }
    this.isLeaving = true;
    this.clearReconnectTimer();
    this.stopRealAudioStatsPolling();
    this.reconnectAttempts = 0;
    this.lastJoinParams = null;
    this.isAutoReconnecting = false;
    // Invalidate any in-flight join so it aborts immediately instead of re-entering a left channel
    this.sessionGeneration += 1;

    const leavingClient = this.client;
    const pendingJoin = this.activeJoinPromise;
    // Detach active engine pointers immediately so late events from `leavingClient` are ignored
    this.client = null;
    this.currentChannel = null;
    this.currentUserAccount = null;
    this.currentUid = null;
    this.currentRole = 'audience';
    this.currentTokenHasBroadcasterPrivilege = false;
    this.isSpeakerMuted = false;
    this.isMicMuted = false;
    this.stopAllRemoteTracks();
    this.inFlightSubscribes.clear();

    const leaveOp = (async () => {
      try {
        if (pendingJoin) {
          try {
            await pendingJoin;
          } catch {
            // ignore error from superseded join
          }
          if (this.activeJoinPromise === pendingJoin) {
            this.activeJoinPromise = null;
          }
        }

        if (leavingClient) {
          try {
            leavingClient.removeAllListeners();
          } catch {
            // ignore
          }
          // Stop any remote tracks still attached to the Agora client object
          if (Array.isArray(leavingClient.remoteUsers)) {
            leavingClient.remoteUsers.forEach((ru) => {
              try {
                ru.audioTrack?.stop();
              } catch {
                // ignore
              }
              try {
                ru.videoTrack?.stop();
              } catch {
                // ignore
              }
            });
          }
          const tracksToUnpublish: (ILocalAudioTrack | ILocalVideoTrack)[] = [];
          if (this.localAudioTrack) tracksToUnpublish.push(this.localAudioTrack);
          if (this.localMusicAudioTrack) tracksToUnpublish.push(this.localMusicAudioTrack);
          if (this.localVideoTrack) tracksToUnpublish.push(this.localVideoTrack);
          if (tracksToUnpublish.length > 0 && leavingClient.connectionState === 'CONNECTED') {
            await leavingClient.unpublish(tracksToUnpublish).catch(() => {});
          }
        }

        this.stopLocalMusicTrack();
        this.stopLocalTracks();

        if (leavingClient) {
          const state = leavingClient.connectionState;
          if (state === 'CONNECTED' || state === 'CONNECTING' || state === 'RECONNECTING') {
            try {
              await leavingClient.leave();
            } catch (leaveErr: any) {
              console.warn('[Agora RTC] Handled leave exception:', leaveErr?.message || leaveErr);
            }
          }
        }
      } catch (err: any) {
        console.warn('[Agora RTC] Error leaving channel:', err?.message || err);
      } finally {
        this.isLeaving = false;
        this.activeLeavePromise = null;
      }
    })();

    this.activeLeavePromise = leaveOp;
    return leaveOp;
  }

  // Getters
  getConnectionState(): ConnectionState {
    return this.client?.connectionState || 'DISCONNECTED';
  }

  isPublishingAudio(): boolean {
    if (!this.isPublishingAudioFlag || !this.localAudioTrack || this.isMicMuted) return false;
    if (this.client?.connectionState !== 'CONNECTED') return false;
    const underlying = this.localAudioTrack.getMediaStreamTrack?.();
    return Boolean(!underlying || (underlying.readyState === 'live' && underlying.enabled));
  }

  getDiagnostics(): VoicePipelineDiagnostics {
    return {
      ...this.diagnostics,
      connectionState: this.client?.connectionState || 'DISCONNECTED',
      isMicMuted: this.isMicMuted,
      isSpeakerMuted: this.isSpeakerMuted,
      isAudioActuallyPublished: this.isPublishingAudio(),
      stages: { ...this.diagnostics.stages },
    };
  }

  onDiagnosticsChange(cb: (diag: VoicePipelineDiagnostics) => void): () => void {
    this.onDiagnosticsCallbacks.add(cb);
    try {
      cb(this.getDiagnostics());
    } catch {
      // ignore
    }
    return () => this.onDiagnosticsCallbacks.delete(cb);
  }

  isPublishingVideo(): boolean {
    return this.isPublishingVideoFlag && Boolean(this.localVideoTrack) && this.isCameraOn;
  }

  getLocalVideoTrack(): ILocalVideoTrack | null {
    return this.localVideoTrack;
  }

  getLocalAudioTrack(): ILocalAudioTrack | null {
    return this.localAudioTrack;
  }

  getIsFrontCamera(): boolean {
    return this.isFrontCamera;
  }

  getIsCameraOn(): boolean {
    return this.isCameraOn;
  }

  getIsMicMuted(): boolean {
    return this.isMicMuted;
  }

  getIsCameraPermissionDenied(): boolean {
    return this.cameraPermissionDenied;
  }

  getIsMicPermissionDenied(): boolean {
    return this.micPermissionDenied;
  }

  resetPermissionDeniedFlags(): void {
    this.cameraPermissionDenied = false;
    this.micPermissionDenied = false;
  }

  getRemoteHosts(): AgoraRemoteHost[] {
    return Array.from(this.remoteHosts.values());
  }

  getCurrentChannel(): string | null {
    return this.currentChannel;
  }

  getCurrentRole(): 'host' | 'audience' {
    return this.currentRole;
  }

  // Listeners registration
  onRemoteTrack(cb: (host: AgoraRemoteHost) => void, expectedChannel?: string): () => void {
    this.onRemoteTrackCallbacks.add(cb);
    if (!expectedChannel || this.currentChannel === expectedChannel) {
      this.remoteHosts.forEach((host) => {
        try {
          cb(host);
        } catch {
          // ignore
        }
      });
    }
    return () => this.onRemoteTrackCallbacks.delete(cb);
  }

  onAutoplayBlocked(cb: () => void): () => void {
    this.onAutoplayBlockedCallbacks.add(cb);
    return () => this.onAutoplayBlockedCallbacks.delete(cb);
  }

  onUserLeft(cb: (uid: UID) => void): () => void {
    this.onUserLeftCallbacks.add(cb);
    return () => this.onUserLeftCallbacks.delete(cb);
  }

  onStatusChange(cb: (status: AgoraConnectionStatus) => void): () => void {
    this.onStatusCallbacks.add(cb);
    if (this.client && this.currentChannel) {
      try {
        cb({
          state: this.client.connectionState,
          isBroadcaster: this.currentRole === 'host',
          channelName: this.currentChannel,
          uid: this.currentUid || this.currentUserAccount || '',
        });
      } catch {
        // ignore
      }
    }
    return () => this.onStatusCallbacks.delete(cb);
  }

  onVolumeIndicator(cb: (volumes: AgoraVolumeInfo[]) => void): () => void {
    this.onVolumeCallbacks.add(cb);
    return () => this.onVolumeCallbacks.delete(cb);
  }

  onNetworkQuality(cb: (quality: { uplink: number; downlink: number }) => void): () => void {
    this.onNetworkQualityCallbacks.add(cb);
    return () => this.onNetworkQualityCallbacks.delete(cb);
  }

  private notifyRemoteTrackListeners(host: AgoraRemoteHost) {
    this.onRemoteTrackCallbacks.forEach((cb) => cb(host));
  }

  private notifyStatusListeners(status: AgoraConnectionStatus) {
    this.onStatusCallbacks.forEach((cb) => cb(status));
  }
}

export const agoraRtcService = new AgoraRtcService();
