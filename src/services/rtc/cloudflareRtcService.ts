/**
 * Independent Cloudflare Realtime SFU WebRTC Client Service
 *
 * Uses native browser / Capacitor Android WebView RTCPeerConnection +
 * Lenzo's backend Cloudflare SFU SDP proxy (/api/rtc/cloudflare/*).
 *
 * SECURITY:
 * - Zero Cloudflare API tokens or App Secrets exist on the client or APK.
 * - Authenticated via Firebase Bearer token + short-lived HMAC room RTC session token.
 * - Zero mock connections: fails honestly when backend credentials are unconfigured or SFU unreachable.
 *
 * AUDIO RELIABILITY:
 * - Uses single-roundtrip /api/rtc/cloudflare/bootstrap in parallel with getUserMedia (~1s join).
 * - Waits briefly for ICE candidate gathering before sending offer/answer SDP to Cloudflare SFU.
 * - Reads local & remote speaking levels natively from WebRTC getStats()/getSynchronizationSources()
 *   with ZERO Web Audio AudioContext wrapping so Android WebView AEC & <audio> playback never break.
 * - Supports in-place seat role upgrades/downgrades without dropping remote speakers' voices.
 */

import { auth } from '../../firebase';
import { apiFetch } from '../../utils/apiConfig';
import { ensureNativeMediaPermissions } from '../../utils/mediaDeviceHelper';
import {
  createInitialVoiceDiagnostics,
  type VoiceDiagnosticErrorCode,
  type VoicePipelineDiagnostics,
  type VoicePipelineStages,
  type VoiceStageStatus,
} from '../../shared/voiceDiagnostics';
import type {
  CloudflarePublishedTrackRecord,
  RtcConnectionQualityStats,
} from '../../shared/rtcEngineTypes';
import type {
  IRtcProvider,
  RtcClientRole,
  RtcJoinOptions,
  RtcProviderCallbacks,
  RtcProviderConnectionState,
  RtcRemoteParticipant,
} from './rtcProviderInterface';

interface TokenMintResponse {
  success: boolean;
  engine: string;
  rtcSessionToken?: string;
  expiresAt?: number;
  iceServers?: RTCIceServer[];
  error?: string;
}

interface BootstrapResponse {
  success: boolean;
  engine?: string;
  roomId?: string;
  sessionId?: string;
  rtcSessionToken?: string;
  expiresAt?: number;
  iceServers?: RTCIceServer[];
  tracks?: CloudflarePublishedTrackRecord[];
  error?: string;
}

const TRACK_DISCOVERY_POLL_MS = 1100;
const STATS_POLL_MS = 2000;
const AUDIO_LEVEL_POLL_MS = 220;
const ICE_STALL_WATCHDOG_MS = 6500;
const MAX_RECONNECT_ATTEMPTS = 2;

async function buildAuthHeaders(rtcSessionToken?: string | null): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  try {
    const idToken = await auth.currentUser?.getIdToken();
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }
  } catch {
    // Allow fallback when auth token is unavailable
  }
  if (rtcSessionToken) {
    headers['X-RTC-Session-Token'] = rtcSessionToken;
  }
  return headers;
}

class CloudflareRtcService implements IRtcProvider {
  public readonly engineId = 'CLOUDFLARE_SFU' as const;
  public readonly providerSlug = 'cloudflare_sfu' as const;

  private pc: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  private localTransceivers: RTCRtpTransceiver[] = [];
  private rtcSessionToken: string | null = null;
  private cfSessionId: string | null = null;
  private currentRoomId: string | null = null;
  private lastJoinOptions: RtcJoinOptions | null = null;
  private callbacks: RtcProviderCallbacks = {};
  private state: RtcProviderConnectionState = 'idle';

  private speakerMuted = false;
  private micMuted = false;
  private cameraEnabled = false;
  private currentFacing: 'user' | 'environment' = 'user';

  private subscribedTrackKeys = new Set<string>();
  private midToTrackMeta = new Map<string, CloudflarePublishedTrackRecord>();
  private trackIdToUserId = new Map<string, string>();
  private remoteParticipantsMap = new Map<string, RtcRemoteParticipant>();
  private hiddenAudioElements = new Map<string, HTMLAudioElement>();
  private localVideoContainer: HTMLElement | null = null;
  private remoteVideoContainers = new Map<string, HTMLElement>();

  private discoveryTimer: ReturnType<typeof setInterval> | null = null;
  private statsTimer: ReturnType<typeof setInterval> | null = null;
  private audioLevelTimer: ReturnType<typeof setInterval> | null = null;
  private iceWatchdogTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private gestureUnlockAttached = false;

  private joinGeneration = 0;
  private reconnectAttempts = 0;
  private iceTransportPolicy: RTCIceTransportPolicy = 'all';
  private readonly clientDiagKey = `cf_${Math.random().toString(36).slice(2, 10)}`;
  private isLeaving = false;
  private isNegotiating = false;
  private zeroOutboundAudioTicks = 0;

  private localAudioLevel = 0;
  private lastBytesSentAudio = 0;
  private lastBytesSentVideo = 0;
  private lastBytesRecvAudio = 0;
  private lastBytesRecvVideo = 0;
  private lastStatsTs = 0;
  private latestStats: RtcConnectionQualityStats | null = null;
  private diagnostics: VoicePipelineDiagnostics = createInitialVoiceDiagnostics('CLOUDFLARE_SFU');
  private onDiagnosticsCallbacks = new Set<(diag: VoicePipelineDiagnostics) => void>();

  private readonly handleUserGestureUnlock = () => {
    if (!this.isLeaving && !this.speakerMuted) {
      this.resumeRemoteAudio();
    }
  };

  private emitDiagnostics() {
    const iceState = this.pc?.iceConnectionState || 'new';
    this.diagnostics.connectionState = this.state;
    this.diagnostics.iceConnectionState = iceState;
    this.diagnostics.isMicMuted = this.micMuted;
    this.diagnostics.isSpeakerMuted = this.speakerMuted;
    this.diagnostics.isAudioActuallyPublished = this.isDeliveringAudio();
    this.diagnostics.bytesSentAudio = this.lastBytesSentAudio;
    this.diagnostics.bytesRecvAudio = this.lastBytesRecvAudio;
    this.diagnostics.remoteUsersCount = this.remoteParticipantsMap.size;
    let playing = 0;
    this.hiddenAudioElements.forEach((el) => {
      if (el.srcObject && !el.paused && !el.muted) playing += 1;
    });
    this.diagnostics.remotePlayingCount = playing;
    this.diagnostics.updatedAt = Date.now();
    const snap: VoicePipelineDiagnostics = {
      ...this.diagnostics,
      stages: { ...this.diagnostics.stages },
    };
    this.onDiagnosticsCallbacks.forEach((cb) => {
      try {
        cb(snap);
      } catch {
        // ignore
      }
    });
  }

  private setStage(
    stage: keyof VoicePipelineStages,
    status: VoiceStageStatus,
    detail?: string,
    errorCode?: VoiceDiagnosticErrorCode | string | null
  ) {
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

  public isDeliveringAudio(): boolean {
    if (this.micMuted || !this.localStream || !this.pc) return false;
    const iceOk =
      this.pc.iceConnectionState === 'connected' || this.pc.iceConnectionState === 'completed';
    if (!iceOk) return false;
    return this.localStream.getAudioTracks().some((t) => t.readyState === 'live' && t.enabled);
  }

  public getDiagnostics(): VoicePipelineDiagnostics {
    return {
      ...this.diagnostics,
      connectionState: this.state,
      iceConnectionState: this.pc?.iceConnectionState || 'new',
      isAudioActuallyPublished: this.isDeliveringAudio(),
      stages: { ...this.diagnostics.stages },
    };
  }

  public onDiagnosticsChange(cb: (diag: VoicePipelineDiagnostics) => void): () => void {
    this.onDiagnosticsCallbacks.add(cb);
    try {
      cb(this.getDiagnostics());
    } catch {
      // ignore
    }
    return () => this.onDiagnosticsCallbacks.delete(cb);
  }

  public async joinRoom(
    options: RtcJoinOptions,
    callbacks: RtcProviderCallbacks = {}
  ): Promise<{ success: boolean; error?: string }> {
    // External fresh join resets retry counter and starts with direct+TURN ('all') ICE policy
    this.reconnectAttempts = 0;
    this.iceTransportPolicy = 'all';
    return this.joinRoomInternal(options, callbacks, false);
  }

  private async joinRoomInternal(
    options: RtcJoinOptions,
    callbacks: RtcProviderCallbacks = {},
    isReconnectAttempt = false
  ): Promise<{ success: boolean; error?: string }> {
    if (typeof RTCPeerConnection === 'undefined') {
      const msg = 'WebRTC RTCPeerConnection is not supported in this browser/WebView.';
      callbacks.onError?.(msg);
      return { success: false, error: msg };
    }

    const gen = ++this.joinGeneration;
    const previousRoomId = this.currentRoomId;
    const previousUserId = this.lastJoinOptions?.userId;

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    // Clean up local WebRTC resources immediately (0ms).
    // Only notify server /leave in background if switching away from a DIFFERENT room.
    this.cleanupLocalResourcesSync();
    if (previousRoomId && previousUserId && previousRoomId !== options.roomId) {
      void this.notifyServerLeave(previousRoomId, previousUserId);
    }

    this.isLeaving = false;
    if (!isReconnectAttempt) {
      this.reconnectAttempts = 0;
      this.iceTransportPolicy = 'all';
    }
    this.zeroOutboundAudioTicks = 0;
    this.callbacks = callbacks;
    this.lastJoinOptions = { ...options };
    this.currentRoomId = options.roomId;
    this.currentFacing = options.cameraFacing || 'user';
    this.diagnostics = createInitialVoiceDiagnostics(
      'CLOUDFLARE_SFU',
      options.roomId,
      options.userId,
      options.role === 'audience' ? 'audience' : 'host'
    );
    this.setStage('sdkInit', 'ok', 'WebRTC RTCPeerConnection supported');
    this.updateState(isReconnectAttempt ? 'reconnecting' : 'connecting');
    this.attachGestureUnlockListeners();

    const shouldPublish =
      options.role !== 'audience' && (options.enableAudio || options.enableVideo);

    let preAcquiredStream: MediaStream | null = null;

    try {
      // Run single-roundtrip backend bootstrap IN PARALLEL with local microphone acquisition!
      const [bootstrapResult, mediaStream] = await Promise.all([
        this.bootstrapSession(options),
        shouldPublish
          ? this.acquireLocalMediaStream(
              options.enableAudio,
              options.enableVideo,
              options.mediaStream || null
            )
          : Promise.resolve(null),
      ]);

      preAcquiredStream = mediaStream;

      // Abort cleanly if a newer joinRoom() or leaveRoom() superseded this one while awaiting
      if (gen !== this.joinGeneration || this.isLeaving) {
        this.stopStreamTracks(preAcquiredStream);
        return { success: false, error: 'SUPERSEDED' };
      }

      this.rtcSessionToken = bootstrapResult.rtcSessionToken;
      this.cfSessionId = bootstrapResult.sessionId;
      this.setStage('tokenApi', 'ok', `CF bootstrap OK (session=${bootstrapResult.sessionId.slice(0, 8)}...)`);
      this.setStage('tokenGeneration', 'ok', 'Signed room RTC session token active');
      this.setStage('tokenValidation', 'ok', 'Cloudflare SFU session authorized');
      const iceServers = bootstrapResult.iceServers;
      const hasTurnServer = iceServers.some((s) => {
        const urls = Array.isArray(s.urls) ? s.urls : [s.urls];
        return urls.some((u) => typeof u === 'string' && /^turns?:/i.test(u));
      });
      const effectivePolicy: RTCIceTransportPolicy =
        this.iceTransportPolicy === 'relay' && hasTurnServer ? 'relay' : 'all';

      // Create native WebRTC RTCPeerConnection
      const pc = new RTCPeerConnection({
        iceServers,
        bundlePolicy: 'max-bundle',
        iceTransportPolicy: effectivePolicy,
      });
      this.pc = pc;
      this.attachPeerConnectionHandlers(pc, gen);

      let negotiatedAnyMedia = false;
      // Publish local tracks immediately if seated speaker / host
      if (shouldPublish && preAcquiredStream && preAcquiredStream.getTracks().length > 0) {
        this.localStream = preAcquiredStream;
        preAcquiredStream = null; // Ownership transferred to this.localStream
        this.micMuted = !options.enableAudio;
        this.cameraEnabled = options.enableVideo;
        this.renderLocalVideo();

        await this.publishTracksToCloudflare(this.localStream.getTracks(), gen);
        if (gen !== this.joinGeneration || this.isLeaving) {
          return { success: false, error: 'SUPERSEDED' };
        }
        negotiatedAnyMedia = true;
        this.armIceWatchdog(pc, gen);
      }

      // Start remote track discovery, native WebRTC audio-level metering, & quality telemetry
      this.startTrackDiscoveryLoop(gen);
      this.startAudioLevelLoop(gen);
      this.startStatsMonitorLoop(gen);

      // Immediately subscribe to remote tracks already returned by /bootstrap (0 extra round-trips!)
      if (Array.isArray(bootstrapResult.initialTracks) && bootstrapResult.initialTracks.length > 0) {
        const remoteOnly = bootstrapResult.initialTracks.filter((t) => t.sessionId !== this.cfSessionId);
        if (remoteOnly.length > 0) negotiatedAnyMedia = true;
        await this.subscribeToTrackList(bootstrapResult.initialTracks, gen);
      } else {
        await this.pollAndSubscribeRemoteTracks(gen);
      }

      if (gen !== this.joinGeneration || this.isLeaving) {
        return { success: false, error: 'SUPERSEDED' };
      }

      this.setStage('channelJoin', 'ok', `Joined room ${options.roomId} via Cloudflare SFU`);
      // CRITICAL: NEVER report false 'connected' when media was negotiated but ICE is not yet connected!
      // Only listeners in an empty room (0 tracks to negotiate yet) enter standby 'connected';
      // active speakers/listeners wait for real pc.iceConnectionState === 'connected' | 'completed'.
      const iceAlreadyConnected =
        pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed';
      if (!negotiatedAnyMedia || iceAlreadyConnected) {
        this.setStage(
          'networkState',
          'ok',
          iceAlreadyConnected ? `ICE ${pc.iceConnectionState}` : 'Listener standby (waiting for speakers)'
        );
        this.updateState('connected');
      } else {
        this.setStage('networkState', 'active', `Establishing WebRTC ICE (${pc.iceConnectionState})...`);
        this.updateState('connecting', `Negotiating media transport (${pc.iceConnectionState})`);
      }
      return { success: true };
    } catch (err: any) {
      this.stopStreamTracks(preAcquiredStream);
      if (gen !== this.joinGeneration || this.isLeaving) {
        return { success: false, error: 'SUPERSEDED' };
      }
      const msg = err?.message || 'Cloudflare WebRTC SFU connection failed.';
      this.setStage('channelJoin', 'failed', msg, 'CLOUDFLARE_SFU_SESSION_FAILED');
      this.reportTelemetry({ connectionFailed: true });
      this.updateState('failed', msg);
      this.callbacks.onError?.(msg);
      this.cleanupLocalResourcesSync();
      return { success: false, error: msg };
    }
  }

  public async leaveRoom(_roomId?: string): Promise<void> {
    this.joinGeneration += 1;
    this.isLeaving = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    const leavingRoomId = this.currentRoomId;
    const leavingUserId = this.lastJoinOptions?.userId;

    this.detachGestureUnlockListeners();
    this.cleanupLocalResourcesSync();

    this.currentRoomId = null;
    this.rtcSessionToken = null;
    this.cfSessionId = null;
    this.localAudioLevel = 0;
    this.updateState('disconnected');

    // Fire server cleanup with keepalive so UI exit is instantaneous (0ms block)
    if (leavingRoomId && leavingUserId) {
      void this.notifyServerLeave(leavingRoomId, leavingUserId);
    }
  }

  public async reconnect(): Promise<boolean> {
    if (!this.lastJoinOptions) return false;
    this.updateState('reconnecting');

    void buildAuthHeaders().then((headers) =>
      apiFetch(
        `/api/rtc/rooms/${encodeURIComponent(this.lastJoinOptions!.roomId)}/reconnect`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ userId: this.lastJoinOptions!.userId }),
        }
      ).catch(() => {})
    );

    const res = await this.joinRoomInternal(this.lastJoinOptions, this.callbacks, true);
    return res.success;
  }

  public async simulateDisconnectAndRecover(): Promise<boolean> {
    if (!this.lastJoinOptions) return false;
    this.updateState('reconnecting', 'Simulated network drop — initiating automatic SFU recovery...');
    this.cleanupLocalResourcesSync();
    await new Promise((r) => setTimeout(r, 500));
    return this.reconnect();
  }

  public async setMicrophoneMuted(muted: boolean): Promise<void> {
    this.micMuted = muted;
    if (muted) {
      this.localAudioLevel = 0;
    }
    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        track.enabled = !muted;
      }
    }
  }

  public async setCameraEnabled(enabled: boolean): Promise<boolean> {
    this.cameraEnabled = enabled;
    if (!this.localStream) {
      if (enabled && this.lastJoinOptions && this.lastJoinOptions.role !== 'audience') {
        try {
          const stream = await this.acquireLocalMediaStream(this.lastJoinOptions.enableAudio, true);
          if (!stream) return false;
          this.localStream = stream;
          this.renderLocalVideo();
          await this.publishTracksToCloudflare(stream.getTracks(), this.joinGeneration);
          return true;
        } catch (err: any) {
          this.callbacks.onError?.(err?.message || 'Could not enable camera.');
          return false;
        }
      }
      return false;
    }

    const videoTracks = this.localStream.getVideoTracks();
    if (videoTracks.length > 0) {
      for (const track of videoTracks) {
        track.enabled = enabled;
      }
      return true;
    }

    if (enabled && this.pc && this.cfSessionId) {
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: this.currentFacing },
        });
        const newVideoTrack = camStream.getVideoTracks()[0];
        if (newVideoTrack) {
          this.localStream.addTrack(newVideoTrack);
          await this.publishTracksToCloudflare([newVideoTrack], this.joinGeneration);
          this.renderLocalVideo();
          return true;
        }
      } catch (err: any) {
        this.callbacks.onError?.(err?.message || 'Camera permission denied.');
        return false;
      }
    }
    return false;
  }

  public async switchCamera(): Promise<void> {
    this.currentFacing = this.currentFacing === 'user' ? 'environment' : 'user';
    if (!this.localStream || !this.pc) return;
    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: this.currentFacing },
      });
      const nextTrack = nextStream.getVideoTracks()[0];
      if (!nextTrack) return;
      const oldTrack = this.localStream.getVideoTracks()[0];
      const sender = this.pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender) {
        await sender.replaceTrack(nextTrack);
      }
      if (oldTrack) {
        oldTrack.stop();
        this.localStream.removeTrack(oldTrack);
      }
      this.localStream.addTrack(nextTrack);
      this.renderLocalVideo();
    } catch (err: any) {
      this.callbacks.onError?.(err?.message || 'Failed to switch camera.');
    }
  }

  public setSpeakerMuted(muted: boolean): void {
    this.speakerMuted = muted;
    for (const audioEl of this.hiddenAudioElements.values()) {
      audioEl.muted = muted;
      if (!muted) {
        void audioEl.play().catch(() => {});
      }
    }
  }

  public resumeRemoteAudio(): void {
    for (const audioEl of this.hiddenAudioElements.values()) {
      audioEl.muted = this.speakerMuted;
      audioEl.volume = 1.0;
      if (!this.speakerMuted && audioEl.paused) {
        void audioEl.play().catch(() => {});
      }
    }
  }

  /**
   * Switches between seated speaker ('host'/'speaker') and listener ('audience').
   * Uses in-place role upgrade/downgrade on the existing connected PeerConnection whenever possible
   * so remote speakers' voices NEVER drop or glitch when a user steps onto or off a seat!
   */
  public async switchRole(
    role: RtcClientRole,
    media?: { enableAudio?: boolean; enableVideo?: boolean }
  ): Promise<boolean> {
    if (!this.lastJoinOptions) return false;
    const enableAudio = media?.enableAudio ?? role !== 'audience';
    const enableVideo = media?.enableVideo ?? false;
    const nextOptions: RtcJoinOptions = {
      ...this.lastJoinOptions,
      role,
      enableAudio,
      enableVideo,
    };

    const canMutateInPlace =
      !this.isLeaving &&
      Boolean(this.pc) &&
      Boolean(this.cfSessionId) &&
      Boolean(this.rtcSessionToken) &&
      this.pc!.connectionState !== 'closed' &&
      this.pc!.connectionState !== 'failed' &&
      this.pc!.iceConnectionState !== 'failed' &&
      this.pc!.iceConnectionState !== 'closed';

    if (canMutateInPlace) {
      const gen = this.joinGeneration;
      let acquiredStream: MediaStream | null = null;
      try {
        if (role === 'audience') {
          // Step down to listener without dropping any remote audio!
          this.lastJoinOptions = nextOptions;
          this.stopLocalSendingTracks();
          const roleResp = await apiFetch(
            `/api/rtc/cloudflare/sessions/${encodeURIComponent(this.cfSessionId!)}/role`,
            {
              method: 'POST',
              headers: await buildAuthHeaders(this.rtcSessionToken),
              body: JSON.stringify({
                role: 'audience',
                rtcSessionToken: this.rtcSessionToken,
              }),
            }
          );
          if (gen !== this.joinGeneration || this.isLeaving) return false;
          if (roleResp.ok) {
            const roleData = await roleResp.json().catch(() => ({}));
            if (roleData.rtcSessionToken) {
              this.rtcSessionToken = roleData.rtcSessionToken;
            }
            return true;
          }
          // Fall back to clean rejoin if older server doesn't support /role
        } else {
          // Upgrade from audience -> seated speaker in place!
          const [roleResp, stream] = await Promise.all([
            apiFetch(
              `/api/rtc/cloudflare/sessions/${encodeURIComponent(this.cfSessionId!)}/role`,
              {
                method: 'POST',
                headers: await buildAuthHeaders(this.rtcSessionToken),
                body: JSON.stringify({
                  role,
                  rtcSessionToken: this.rtcSessionToken,
                }),
              }
            ),
            this.acquireLocalMediaStream(enableAudio, enableVideo, null),
          ]);
          acquiredStream = stream;

          if (gen !== this.joinGeneration || this.isLeaving) {
            this.stopStreamTracks(acquiredStream);
            return false;
          }

          if (roleResp.ok) {
            const roleData = await roleResp.json().catch(() => ({}));
            if (roleData.rtcSessionToken) {
              this.rtcSessionToken = roleData.rtcSessionToken;
            }
            this.lastJoinOptions = nextOptions;

            if (!acquiredStream || acquiredStream.getTracks().length === 0) {
              return false;
            }

            this.stopLocalSendingTracks();
            this.localStream = acquiredStream;
            acquiredStream = null; // Owned by this.localStream
            this.micMuted = !enableAudio;
            this.cameraEnabled = enableVideo;
            this.renderLocalVideo();

            await this.publishTracksToCloudflare(this.localStream.getTracks(), gen);
            if (gen !== this.joinGeneration || this.isLeaving) return false;
            if (this.pc) {
              this.armIceWatchdog(this.pc, gen);
            }
            return true;
          }

          // Server returned 404/error -> pass acquired stream into full joinRoom so we don't prompt twice
          if (acquiredStream) {
            nextOptions.mediaStream = acquiredStream;
            acquiredStream = null;
          }
        }
      } catch (err) {
        if (acquiredStream) {
          nextOptions.mediaStream = acquiredStream;
        }
        console.warn('[Cloudflare SFU] In-place role switch falling back to clean rejoin:', err);
      }
    }

    const res = await this.joinRoom(nextOptions, this.callbacks);
    return res.success;
  }

  public attachLocalVideo(container: HTMLElement | null): void {
    this.localVideoContainer = container;
    this.renderLocalVideo();
  }

  public attachRemoteVideo(userId: string, container: HTMLElement | null): void {
    if (container) {
      this.remoteVideoContainers.set(userId, container);
    } else {
      this.remoteVideoContainers.delete(userId);
    }
    this.renderRemoteVideoForUser(userId);
  }

  public getLocalStream(): MediaStream | null {
    return this.localStream;
  }

  /**
   * Real-time local microphone energy (0..100) sourced directly from WebRTC native stats.
   * CRITICAL: Returns 0 unless WebRTC ICE is ACTUALLY connected and local audio is live & unmuted,
   * so speaking waves NEVER falsely animate when voice is not being delivered!
   */
  public getLocalAudioLevel(): number {
    if (!this.isDeliveringAudio()) return 0;
    return this.localAudioLevel;
  }

  public getRemoteParticipants(): RtcRemoteParticipant[] {
    return Array.from(this.remoteParticipantsMap.values());
  }

  public getConnectionState(): RtcProviderConnectionState {
    return this.state;
  }

  public getCurrentRoomId(): string | null {
    return this.currentRoomId;
  }

  public getLatestNetworkStats(): RtcConnectionQualityStats | null {
    return this.latestStats;
  }

  // ============================================================================
  // INTERNAL FAST BOOTSTRAP & CLOUDFLARE SFU NEGOTIATION
  // ============================================================================

  private async bootstrapSession(options: RtcJoinOptions): Promise<{
    rtcSessionToken: string;
    sessionId: string;
    iceServers: RTCIceServer[];
    initialTracks: CloudflarePublishedTrackRecord[];
  }> {
    const defaultIceServers: RTCIceServer[] = [
      { urls: 'stun:stun.cloudflare.com:3478' },
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ];
    const headers = await buildAuthHeaders();

    // Primary fast path: 1 single HTTP roundtrip for join + token + CF session + live room tracks
    const bootResp = await apiFetch('/api/rtc/cloudflare/bootstrap', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        roomId: options.roomId,
        userId: options.userId,
        userName: options.userName || options.userId,
        role: options.role,
        roomKind: options.roomKind || 'party',
      }),
    });

    if (bootResp.ok) {
      const bootData = (await bootResp.json().catch(() => ({}))) as BootstrapResponse;
      if (bootData.success && bootData.rtcSessionToken && bootData.sessionId) {
        return {
          rtcSessionToken: bootData.rtcSessionToken,
          sessionId: String(bootData.sessionId),
          iceServers:
            Array.isArray(bootData.iceServers) && bootData.iceServers.length > 0
              ? bootData.iceServers
              : defaultIceServers,
          initialTracks: Array.isArray(bootData.tracks) ? bootData.tracks : [],
        };
      }
      throw new Error(bootData.error || 'Failed to bootstrap Cloudflare Realtime SFU session.');
    }

    // Only fall back to legacy 3-step handshake if server doesn't yet expose /bootstrap (404)
    if (bootResp.status !== 404) {
      const errData = await bootResp.json().catch(() => ({}));
      throw new Error(errData?.error || `Cloudflare SFU bootstrap failed (HTTP ${bootResp.status}).`);
    }

    await apiFetch(`/api/rtc/rooms/${encodeURIComponent(options.roomId)}/join`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        userId: options.userId,
        roomKind: options.roomKind || 'party',
      }),
    }).catch(() => {});

    const tokenResp = await apiFetch(
      `/api/rtc/rooms/${encodeURIComponent(options.roomId)}/token`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          userId: options.userId,
          role: options.role,
        }),
      }
    );
    const tokenData = (await tokenResp.json().catch(() => ({}))) as TokenMintResponse;
    if (!tokenResp.ok || !tokenData.success || !tokenData.rtcSessionToken) {
      throw new Error(
        tokenData.error || 'Failed to obtain Cloudflare SFU room authorization token.'
      );
    }

    const sessionResp = await apiFetch('/api/rtc/cloudflare/sessions', {
      method: 'POST',
      headers: await buildAuthHeaders(tokenData.rtcSessionToken),
      body: JSON.stringify({
        userName: options.userName || options.userId,
        rtcSessionToken: tokenData.rtcSessionToken,
      }),
    });
    const sessionData = await sessionResp.json().catch(() => ({}));
    if (!sessionResp.ok || !sessionData.success || !sessionData.sessionId) {
      throw new Error(
        sessionData.error || 'Failed to establish Cloudflare Realtime SFU session.'
      );
    }

    return {
      rtcSessionToken: tokenData.rtcSessionToken,
      sessionId: String(sessionData.sessionId),
      iceServers:
        Array.isArray(tokenData.iceServers) && tokenData.iceServers.length > 0
          ? tokenData.iceServers
          : defaultIceServers,
      initialTracks: [],
    };
  }

  private async notifyServerLeave(roomId: string, userId: string): Promise<void> {
    try {
      const headers = await buildAuthHeaders();
      await apiFetch(`/api/rtc/rooms/${encodeURIComponent(roomId)}/leave`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ userId }),
        keepalive: true,
      });
    } catch {
      // Best-effort cleanup
    }
  }

  private attachGestureUnlockListeners() {
    if (this.gestureUnlockAttached || typeof document === 'undefined') return;
    this.gestureUnlockAttached = true;
    document.addEventListener('pointerdown', this.handleUserGestureUnlock, { passive: true });
    document.addEventListener('touchstart', this.handleUserGestureUnlock, { passive: true });
    document.addEventListener('click', this.handleUserGestureUnlock, { passive: true });
  }

  private detachGestureUnlockListeners() {
    if (!this.gestureUnlockAttached || typeof document === 'undefined') return;
    this.gestureUnlockAttached = false;
    document.removeEventListener('pointerdown', this.handleUserGestureUnlock);
    document.removeEventListener('touchstart', this.handleUserGestureUnlock);
    document.removeEventListener('click', this.handleUserGestureUnlock);
  }

  private armIceWatchdog(pc: RTCPeerConnection, gen: number) {
    if (this.iceWatchdogTimer) {
      clearTimeout(this.iceWatchdogTimer);
      this.iceWatchdogTimer = null;
    }
    this.iceWatchdogTimer = setTimeout(() => {
      this.iceWatchdogTimer = null;
      if (gen !== this.joinGeneration || this.isLeaving || this.pc !== pc) return;
      const ice = pc.iceConnectionState;
      if (ice !== 'connected' && ice !== 'completed') {
        console.warn(`[Cloudflare SFU] ICE stalled in state "${ice}" after ${ICE_STALL_WATCHDOG_MS}ms; auto-recovering.`);
        this.scheduleAutoReconnect(`ICE handshake stalled (${ice})`);
      }
    }, ICE_STALL_WATCHDOG_MS);
  }

  private attachPeerConnectionHandlers(pc: RTCPeerConnection, gen: number) {
    pc.oniceconnectionstatechange = () => {
      if (gen !== this.joinGeneration || this.isLeaving || this.pc !== pc) return;
      const iceState = pc.iceConnectionState;
      if (iceState === 'connected' || iceState === 'completed') {
        if (this.iceWatchdogTimer) {
          clearTimeout(this.iceWatchdogTimer);
          this.iceWatchdogTimer = null;
        }
        this.reconnectAttempts = 0;
        this.zeroOutboundAudioTicks = 0;
        this.setStage('networkState', 'ok', `ICE ${iceState} (${this.iceTransportPolicy})`);
        this.updateState('connected');
        this.resumeRemoteAudio();
        void this.pollAndSubscribeRemoteTracks(gen);
      } else if (iceState === 'failed') {
        this.setStage('networkState', 'failed', `ICE connection failed (${this.iceTransportPolicy})`, 'CLOUDFLARE_SFU_ICE_FAILED');
        this.scheduleAutoReconnect('ICE connection failed');
      } else if (iceState === 'checking') {
        this.setStage('networkState', 'active', `ICE checking (${this.iceTransportPolicy})`);
      } else if (iceState === 'disconnected') {
        // Give mobile 4G brief 2.5s self-healing window before reconnecting
        setTimeout(() => {
          if (
            gen === this.joinGeneration &&
            !this.isLeaving &&
            this.pc === pc &&
            (pc.iceConnectionState === 'disconnected' || pc.iceConnectionState === 'failed')
          ) {
            this.scheduleAutoReconnect(`ICE connection ${pc.iceConnectionState}`);
          }
        }, 2500);
      }
    };

    pc.onconnectionstatechange = () => {
      if (gen !== this.joinGeneration || this.isLeaving || this.pc !== pc) return;
      if (pc.connectionState === 'connected') {
        if (this.iceWatchdogTimer) {
          clearTimeout(this.iceWatchdogTimer);
          this.iceWatchdogTimer = null;
        }
        this.reconnectAttempts = 0;
        this.updateState('connected');
        this.resumeRemoteAudio();
      } else if (pc.connectionState === 'failed') {
        this.scheduleAutoReconnect('PeerConnection failed');
      }
    };

    pc.ontrack = (event) => {
      if (gen !== this.joinGeneration || this.isLeaving || this.pc !== pc) return;
      const mid = event.transceiver?.mid || '';
      const meta = this.midToTrackMeta.get(mid);
      const userId = meta?.userId || `cf_remote_${mid || event.track.id}`;
      this.trackIdToUserId.set(event.track.id, userId);

      const existing = this.remoteParticipantsMap.get(userId) || {
        userId,
        userName: meta?.userName || userId,
        role: meta?.role || 'speaker',
        hasAudio: false,
        hasVideo: false,
        audioStream: null,
        videoStream: null,
      };

      if (event.track.kind === 'audio') {
        // Dedicated audio-only MediaStream — ZERO AudioContext attached so Android WebView plays cleanly!
        const audioStream = new MediaStream([event.track]);
        existing.hasAudio = true;
        existing.audioStream = audioStream;
        this.playRemoteAudio(userId, audioStream);

        // WebRTC remote tracks often fire ontrack while muted and unmute once ICE/DTLS delivers first RTP packet
        event.track.onunmute = () => {
          if (gen === this.joinGeneration && !this.isLeaving && this.pc === pc) {
            this.playRemoteAudio(userId, audioStream);
          }
        };
      } else if (event.track.kind === 'video') {
        const videoStream = event.streams?.[0] || new MediaStream([event.track]);
        existing.hasVideo = true;
        existing.videoStream = videoStream;
      }

      event.track.onended = () => {
        this.trackIdToUserId.delete(event.track.id);
        if (event.track.kind === 'audio') existing.hasAudio = false;
        if (event.track.kind === 'video') existing.hasVideo = false;
        if (!existing.hasAudio && !existing.hasVideo) {
          this.remoteParticipantsMap.delete(userId);
          this.removeRemoteAudio(userId);
        }
        this.emitRemoteParticipants();
      };

      this.remoteParticipantsMap.set(userId, existing);
      this.renderRemoteVideoForUser(userId);
      this.emitRemoteParticipants();
    };
  }

  private async acquireLocalMediaStream(
    enableAudio: boolean,
    enableVideo: boolean,
    providedStream?: MediaStream | null
  ): Promise<MediaStream | null> {
    if (providedStream) {
      const usableTracks = providedStream.getTracks().filter((t) => {
        if (t.readyState !== 'live') return false;
        if (t.kind === 'video' && !enableVideo) return false;
        if (t.kind === 'audio' && !enableAudio) return false;
        return true;
      });
      if (usableTracks.length > 0) {
        return new MediaStream(usableTracks);
      }
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      console.warn('[Cloudflare SFU] getUserMedia unavailable; staying connected in listen-only mode.');
      this.micMuted = true;
      this.cameraEnabled = false;
      return null;
    }

    // Request native Android OS RECORD_AUDIO / CAMERA permissions via Capacitor bridge BEFORE getUserMedia!
    try {
      const nativePerms = await ensureNativeMediaPermissions({
        audio: enableAudio,
        video: enableVideo,
      });
      if (enableAudio && !nativePerms.microphone) {
        console.warn('[Cloudflare SFU] Native Android microphone permission denied; listen-only mode.');
        this.setStage('micPermission', 'failed', 'Android RECORD_AUDIO permission denied', 'AUDIO_DEVICE_PERMISSION_DENIED');
        this.micMuted = true;
        this.cameraEnabled = false;
        return null;
      }
      if (enableAudio) {
        this.setStage('micPermission', 'ok', 'Microphone permission granted');
      }
    } catch {
      // Proceed to standard browser getUserMedia prompt
    }

    const constraints: MediaStreamConstraints = {
      audio: enableAudio
        ? {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          }
        : false,
      video: enableVideo
        ? {
            facingMode: this.currentFacing,
            width: { ideal: 640 },
            height: { ideal: 480 },
            frameRate: { ideal: 24 },
          }
        : false,
    };

    try {
      const captured = await navigator.mediaDevices.getUserMedia(constraints);
      if (enableAudio && captured.getAudioTracks().length > 0) {
        this.setStage('micPermission', 'ok', 'Microphone permission granted');
        this.setStage('micCapture', 'ok', 'Microphone audio stream active');
        this.setStage('localAudioTrack', 'ok', 'Local audio track ready');
      }
      return captured;
    } catch (mediaErr: any) {
      const errName = String(mediaErr?.name || '');
      const errMsg = String(mediaErr?.message || '');
      if (
        errName === 'NotAllowedError' ||
        errName === 'PermissionDeniedError' ||
        errName === 'NotFoundError' ||
        errName === 'DevicesNotFoundError' ||
        errName === 'NotReadableError' ||
        errName === 'SecurityError' ||
        errMsg.toLowerCase().includes('permission') ||
        errMsg.toLowerCase().includes('not found')
      ) {
        const isPerm = errName === 'NotAllowedError' || errName === 'PermissionDeniedError' || errMsg.toLowerCase().includes('permission');
        const errCode = isPerm ? 'AUDIO_DEVICE_PERMISSION_DENIED' : 'LOCAL_AUDIO_TRACK_FAILED';
        if (isPerm) {
          this.setStage('micPermission', 'failed', errName || errMsg, 'AUDIO_DEVICE_PERMISSION_DENIED');
        }
        this.setStage('micCapture', 'failed', errName || errMsg, errCode);
        this.setStage('localAudioTrack', 'failed', errName || errMsg, errCode);
        console.warn(
          '[Cloudflare SFU] Local mic/camera unavailable or denied; continuing connected in listen-only mode:',
          errName || errMsg
        );
        this.micMuted = true;
        this.cameraEnabled = false;
        return null;
      }
      // Retry with minimal constraints for older Android WebViews (OverconstrainedError etc.)
      if (enableAudio && !enableVideo) {
        try {
          const fallback = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          if (fallback.getAudioTracks().length > 0) {
            this.setStage('micPermission', 'ok', 'Microphone permission granted');
            this.setStage('micCapture', 'ok', 'Microphone audio active (minimal constraints)');
            this.setStage('localAudioTrack', 'ok', 'Local audio track ready');
          }
          return fallback;
        } catch (fallbackErr: any) {
          this.setStage('localAudioTrack', 'failed', fallbackErr?.message || 'Mic unavailable', 'LOCAL_AUDIO_TRACK_FAILED');
          this.micMuted = true;
          return null;
        }
      }
      throw mediaErr;
    }
  }

  private async publishTracksToCloudflare(tracks: MediaStreamTrack[], gen: number) {
    if (
      gen !== this.joinGeneration ||
      this.isLeaving ||
      !this.pc ||
      !this.cfSessionId ||
      !this.rtcSessionToken ||
      tracks.length === 0
    ) {
      return;
    }

    while (this.isNegotiating) {
      if (gen !== this.joinGeneration || this.isLeaving) return;
      await new Promise((r) => setTimeout(r, 60));
    }
    if (gen !== this.joinGeneration || this.isLeaving || !this.pc) return;
    this.isNegotiating = true;

    try {
      const pc = this.pc;
      if (pc.signalingState !== 'stable') {
        throw new Error(`PeerConnection not stable for publish (${pc.signalingState}).`);
      }
      const transceivers: Array<{
        transceiver: RTCRtpTransceiver;
        trackName: string;
        kind: 'audio' | 'video';
      }> = [];
      for (const track of tracks) {
        const transceiver = pc.addTransceiver(track, { direction: 'sendonly' });
        this.localTransceivers.push(transceiver);
        const kind: 'audio' | 'video' = track.kind === 'video' ? 'video' : 'audio';
        const trackName = `${this.lastJoinOptions?.userId || 'user'}_${kind}_${Date.now()}_${Math.random()
          .toString(36)
          .slice(2, 6)}`;
        transceivers.push({ transceiver, trackName, kind });
      }

      const offer = await pc.createOffer();
      if (gen !== this.joinGeneration || this.isLeaving || this.pc !== pc) return;
      await pc.setLocalDescription(offer);
      if (gen !== this.joinGeneration || this.isLeaving || this.pc !== pc) return;

      const trackDescriptors = transceivers
        .filter(({ transceiver }) => Boolean(transceiver.mid))
        .map(({ transceiver, trackName, kind }) => ({
          location: 'local',
          mid: transceiver.mid,
          trackName,
          kind,
        }));

      if (trackDescriptors.length === 0) {
        throw new Error('Failed to assign WebRTC media mid for local audio track.');
      }

      // Cloudflare Realtime SFU is a=ice-lite — send offer immediately so STUN/TURN starts right away!
      const localSdp = pc.localDescription?.sdp || offer.sdp;
      const resp = await apiFetch(
        `/api/rtc/cloudflare/sessions/${encodeURIComponent(this.cfSessionId)}/tracks`,
        {
          method: 'POST',
          headers: await buildAuthHeaders(this.rtcSessionToken),
          body: JSON.stringify({
            rtcSessionToken: this.rtcSessionToken,
            sessionDescription: {
              type: offer.type,
              sdp: localSdp,
            },
            tracks: trackDescriptors,
          }),
        }
      );

      if (gen !== this.joinGeneration || this.isLeaving || this.pc !== pc) return;

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.success || !data.sessionDescription) {
        await pc.setLocalDescription({ type: 'rollback' } as RTCSessionDescriptionInit).catch(() => {});
        const errMsg = data.error || 'Cloudflare SFU rejected local media track publish.';
        this.setStage('audioPublish', 'failed', errMsg, 'AUDIO_PUBLISH_FAILED');
        throw new Error(errMsg);
      }

      await pc.setRemoteDescription(new RTCSessionDescription(data.sessionDescription));
      // Keep local audio tracks active so RTP packets start flowing immediately to Cloudflare SFU
      for (const track of tracks) {
        if (track.kind === 'audio') {
          track.enabled = !this.micMuted;
        }
      }
      this.setStage('audioPublish', 'ok', `Published ${trackDescriptors.length} track(s) to Cloudflare SFU`);
    } finally {
      this.isNegotiating = false;
    }
  }

  private async pullRemoteTrackGroup(
    tracksToPull: CloudflarePublishedTrackRecord[],
    gen: number
  ): Promise<boolean> {
    if (
      gen !== this.joinGeneration ||
      this.isLeaving ||
      !this.pc ||
      !this.cfSessionId ||
      !this.rtcSessionToken ||
      tracksToPull.length === 0
    ) {
      return false;
    }
    const pc = this.pc;
    if (pc.signalingState !== 'stable') {
      return false;
    }

    const pullResp = await apiFetch(
      `/api/rtc/cloudflare/sessions/${encodeURIComponent(this.cfSessionId)}/tracks`,
      {
        method: 'POST',
        headers: await buildAuthHeaders(this.rtcSessionToken),
        body: JSON.stringify({
          rtcSessionToken: this.rtcSessionToken,
          tracks: tracksToPull.map((t) => ({
            location: 'remote',
            sessionId: t.sessionId,
            trackName: t.trackName,
          })),
        }),
      }
    );

    if (gen !== this.joinGeneration || this.isLeaving || this.pc !== pc) {
      return false;
    }

    const pullData = await pullResp.json().catch(() => ({}));
    if (!pullResp.ok || !pullData.success) {
      return false;
    }

    // Map returned mids ONLY for tracks that succeeded (no errorCode & non-empty mid).
    // If publisher's ICE is still warming up, Cloudflare returns errorCode='not_found_track_error' & mid=''.
    // CRITICAL: Do NOT call setRemoteDescription/renegotiate when zero valid tracks were returned!
    const pendingSubscribedKeys: string[] = [];
    if (Array.isArray(pullData.tracks)) {
      pullData.tracks.forEach((returned: any, index: number) => {
        const meta = tracksToPull[index];
        if (!meta || returned?.errorCode) return;
        const midStr =
          returned?.mid !== undefined && returned?.mid !== null ? String(returned.mid).trim() : '';
        if (!midStr) return;
        pendingSubscribedKeys.push(`${meta.sessionId}:${meta.trackName}`);
        this.midToTrackMeta.set(midStr, meta);
      });
    }

    if (pendingSubscribedKeys.length === 0) {
      return false;
    }

    if (pullData.requiresImmediateRenegotiation && pullData.sessionDescription) {
      let appliedRemoteOffer = false;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(pullData.sessionDescription));
        appliedRemoteOffer = true;
        if (gen !== this.joinGeneration || this.isLeaving || this.pc !== pc) return false;

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        if (gen !== this.joinGeneration || this.isLeaving || this.pc !== pc) return false;

        // Cloudflare SFU is a=ice-lite — submit SDP answer immediately so DTLS/SRTP starts without delay
        const answerSdp = pc.localDescription?.sdp || answer.sdp;
        const renegotiateResp = await apiFetch(
          `/api/rtc/cloudflare/sessions/${encodeURIComponent(this.cfSessionId)}/renegotiate`,
          {
            method: 'PUT',
            headers: await buildAuthHeaders(this.rtcSessionToken),
            body: JSON.stringify({
              rtcSessionToken: this.rtcSessionToken,
              sessionDescription: {
                type: answer.type,
                sdp: answerSdp,
              },
            }),
          }
        );
        if (!renegotiateResp.ok) {
          return false;
        }
        this.armIceWatchdog(pc, gen);
      } catch (err) {
        if (appliedRemoteOffer && this.pc === pc && pc.signalingState !== 'stable') {
          await pc
            .setLocalDescription({ type: 'rollback' } as RTCSessionDescriptionInit)
            .catch(() => {});
        }
        console.warn('[Cloudflare SFU] Remote track renegotiation retryable error:', err);
        return false;
      }
    }

    for (const key of pendingSubscribedKeys) {
      this.subscribedTrackKeys.add(key);
    }
    this.resumeRemoteAudio();
    setTimeout(() => {
      if (gen === this.joinGeneration && !this.isLeaving) this.resumeRemoteAudio();
    }, 350);
    return true;
  }

  private async subscribeToTrackList(allTracks: CloudflarePublishedTrackRecord[], gen: number) {
    if (
      gen !== this.joinGeneration ||
      this.isLeaving ||
      !this.pc ||
      !this.cfSessionId ||
      this.isNegotiating ||
      this.pc.signalingState !== 'stable'
    ) {
      return;
    }

    // Clean up departed speakers whose tracks are no longer published in the room
    const liveTrackKeySet = new Set(allTracks.map((t) => `${t.sessionId}:${t.trackName}`));
    const liveRemoteUserIds = new Set(
      allTracks.filter((t) => t.sessionId !== this.cfSessionId).map((t) => t.userId)
    );
    for (const subKey of Array.from(this.subscribedTrackKeys)) {
      if (!liveTrackKeySet.has(subKey)) {
        this.subscribedTrackKeys.delete(subKey);
      }
    }
    let removedAnyParticipant = false;
    for (const remoteUid of Array.from(this.remoteParticipantsMap.keys())) {
      if (!remoteUid.startsWith('cf_remote_') && !liveRemoteUserIds.has(remoteUid)) {
        this.remoteParticipantsMap.delete(remoteUid);
        this.removeRemoteAudio(remoteUid);
        removedAnyParticipant = true;
      }
    }
    if (removedAnyParticipant) {
      this.emitRemoteParticipants();
    }

    const newRemoteTracks = allTracks.filter((t) => {
      if (t.sessionId === this.cfSessionId) return false;
      if (t.userId && this.lastJoinOptions?.userId && t.userId === this.lastJoinOptions.userId) {
        return false;
      }
      const key = `${t.sessionId}:${t.trackName}`;
      return !this.subscribedTrackKeys.has(key);
    });

    if (newRemoteTracks.length === 0) return;

    this.isNegotiating = true;
    try {
      const batchOk = await this.pullRemoteTrackGroup(newRemoteTracks, gen);
      if (!batchOk && newRemoteTracks.length > 1) {
        for (const singleTrack of newRemoteTracks) {
          if (
            gen !== this.joinGeneration ||
            this.isLeaving ||
            !this.pc ||
            this.pc.signalingState !== 'stable'
          ) {
            break;
          }
          try {
            await this.pullRemoteTrackGroup([singleTrack], gen);
          } catch {
            // Skip dead track and continue subscribing to healthy speakers
          }
        }
      }
    } finally {
      this.isNegotiating = false;
    }
  }

  private async pollAndSubscribeRemoteTracks(gen: number) {
    if (
      gen !== this.joinGeneration ||
      this.isLeaving ||
      !this.pc ||
      !this.cfSessionId ||
      !this.rtcSessionToken ||
      !this.currentRoomId ||
      this.isNegotiating ||
      this.pc.signalingState !== 'stable'
    ) {
      return;
    }

    try {
      const resp = await apiFetch(
        `/api/rtc/rooms/${encodeURIComponent(
          this.currentRoomId
        )}/cloudflare-tracks?rtcSessionToken=${encodeURIComponent(this.rtcSessionToken)}`,
        {
          method: 'GET',
          headers: await buildAuthHeaders(this.rtcSessionToken),
        }
      );
      if (gen !== this.joinGeneration || this.isLeaving || !resp.ok) return;
      const data = await resp.json().catch(() => ({}));
      const allTracks: CloudflarePublishedTrackRecord[] = Array.isArray(data.tracks)
        ? data.tracks
        : [];
      await this.subscribeToTrackList(allTracks, gen);
    } catch {
      // Transient polling errors retry on next tick
    }
  }

  private startTrackDiscoveryLoop(gen: number) {
    if (this.discoveryTimer) clearInterval(this.discoveryTimer);
    this.discoveryTimer = setInterval(() => {
      if (gen !== this.joinGeneration || this.isLeaving) return;
      void this.pollAndSubscribeRemoteTracks(gen);
    }, TRACK_DISCOVERY_POLL_MS);
  }

  /**
   * Reads native WebRTC local & remote audio levels WITHOUT creating any AudioContext!
   * Works cleanly on Android Capacitor WebView + Chrome + Safari with zero AEC interference.
   */
  private startAudioLevelLoop(gen: number) {
    if (this.audioLevelTimer) clearInterval(this.audioLevelTimer);
    this.audioLevelTimer = setInterval(() => {
      if (gen !== this.joinGeneration || this.isLeaving || !this.pc) return;
      void this.sampleNativeAudioLevels(gen);
    }, AUDIO_LEVEL_POLL_MS);
  }

  private async sampleNativeAudioLevels(gen: number) {
    const pc = this.pc;
    if (!pc || gen !== this.joinGeneration || this.isLeaving) return;

    const reportedRemoteUsers = new Set<string>();

    // 1. Fast zero-allocation remote audio levels via RTCRtpReceiver.getSynchronizationSources()
    if (this.callbacks.onRemoteAudioLevel && typeof pc.getReceivers === 'function') {
      try {
        for (const receiver of pc.getReceivers()) {
          if (receiver.track?.kind !== 'audio') continue;
          const userId = this.trackIdToUserId.get(receiver.track.id);
          if (!userId) continue;
          if (typeof receiver.getSynchronizationSources === 'function') {
            const sources = receiver.getSynchronizationSources();
            if (sources && sources.length > 0 && typeof sources[0].audioLevel === 'number') {
              const level = Math.min(100, Math.round(sources[0].audioLevel * 220));
              reportedRemoteUsers.add(userId);
              this.callbacks.onRemoteAudioLevel(userId, level);
            }
          }
        }
      } catch {
        // Fallback to getStats below
      }
    }

    // 2. Native local mic level (media-source.audioLevel) + fallback remote inbound-rtp.audioLevel
    try {
      const report = await pc.getStats();
      if (gen !== this.joinGeneration || this.isLeaving || this.pc !== pc) return;

      let localLevelFound = false;
      report.forEach((stat: any) => {
        if (stat.type === 'media-source' && stat.kind === 'audio') {
          if (typeof stat.audioLevel === 'number') {
            this.localAudioLevel = this.micMuted
              ? 0
              : Math.min(100, Math.round(stat.audioLevel * 240));
            localLevelFound = true;
          }
        } else if (
          stat.type === 'inbound-rtp' &&
          stat.kind === 'audio' &&
          this.callbacks.onRemoteAudioLevel &&
          typeof stat.audioLevel === 'number'
        ) {
          const mid = stat.mid !== undefined ? String(stat.mid) : '';
          const meta = mid ? this.midToTrackMeta.get(mid) : undefined;
          const uid =
            meta?.userId ||
            (stat.trackIdentifier ? this.trackIdToUserId.get(stat.trackIdentifier) : undefined);
          if (uid && !reportedRemoteUsers.has(uid)) {
            const level = Math.min(100, Math.round(stat.audioLevel * 220));
            reportedRemoteUsers.add(uid);
            this.callbacks.onRemoteAudioLevel(uid, level);
          }
        }
      });

      if (!localLevelFound && this.micMuted) {
        this.localAudioLevel = 0;
      }
    } catch {
      // Ignore transient getStats failure
    }
  }

  private startStatsMonitorLoop(gen: number) {
    if (this.statsTimer) clearInterval(this.statsTimer);
    this.lastStatsTs = Date.now();
    this.statsTimer = setInterval(() => {
      if (gen !== this.joinGeneration || this.isLeaving) return;
      void this.collectWebRtcStats(gen);
    }, STATS_POLL_MS);
  }

  private async collectWebRtcStats(gen: number) {
    const pc = this.pc;
    if (!pc || gen !== this.joinGeneration || this.isLeaving) return;
    try {
      const report = await pc.getStats();
      if (gen !== this.joinGeneration || this.isLeaving || this.pc !== pc) return;

      let rttMs: number | null = null;
      let jitterMs: number | null = null;
      let packetsLost = 0;
      let packetsTotal = 0;
      let bytesSentAudio = 0;
      let bytesSentVideo = 0;
      let bytesRecvAudio = 0;
      let bytesRecvVideo = 0;

      report.forEach((stat: any) => {
        if (
          stat.type === 'candidate-pair' &&
          stat.state === 'succeeded' &&
          typeof stat.currentRoundTripTime === 'number'
        ) {
          rttMs = Math.round(stat.currentRoundTripTime * 1000);
        }
        if (stat.type === 'inbound-rtp') {
          if (typeof stat.jitter === 'number') {
            jitterMs = Math.round(stat.jitter * 1000);
          }
          if (typeof stat.packetsLost === 'number') packetsLost += Math.max(0, stat.packetsLost);
          if (typeof stat.packetsReceived === 'number')
            packetsTotal += Math.max(0, stat.packetsReceived);
          if (stat.kind === 'audio' && typeof stat.bytesReceived === 'number')
            bytesRecvAudio += stat.bytesReceived;
          if (stat.kind === 'video' && typeof stat.bytesReceived === 'number')
            bytesRecvVideo += stat.bytesReceived;
        }
        if (stat.type === 'outbound-rtp') {
          if (stat.kind === 'audio' && typeof stat.bytesSent === 'number')
            bytesSentAudio += stat.bytesSent;
          if (stat.kind === 'video' && typeof stat.bytesSent === 'number')
            bytesSentVideo += stat.bytesSent;
        }
      });

      // Outbound audio watchdog: if seated unmuted speaker sends 0 audio bytes for >8s on connected ICE, recover!
      const isActiveUnmutedSpeaker =
        this.lastJoinOptions?.role !== 'audience' &&
        !this.micMuted &&
        Boolean(this.localStream?.getAudioTracks().some((t) => t.readyState === 'live' && t.enabled));

      if (
        isActiveUnmutedSpeaker &&
        (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed')
      ) {
        if (bytesSentAudio <= this.lastBytesSentAudio && bytesSentAudio === 0) {
          this.zeroOutboundAudioTicks += 1;
          if (this.zeroOutboundAudioTicks >= 4) {
            this.zeroOutboundAudioTicks = 0;
            console.warn('[Cloudflare SFU] Outbound audio sent 0 bytes for 8s — auto-reconnecting speaker session.');
            this.scheduleAutoReconnect('Outbound audio stalled');
          }
        } else {
          this.zeroOutboundAudioTicks = 0;
        }
      }

      const now = Date.now();
      const elapsedSec = Math.max(0.5, (now - this.lastStatsTs) / 1000);
      const audioBitrateKbps = Math.round(
        ((Math.max(0, bytesSentAudio - this.lastBytesSentAudio) +
          Math.max(0, bytesRecvAudio - this.lastBytesRecvAudio)) *
          8) /
          1000 /
          elapsedSec
      );
      const videoBitrateKbps = Math.round(
        ((Math.max(0, bytesSentVideo - this.lastBytesSentVideo) +
          Math.max(0, bytesRecvVideo - this.lastBytesRecvVideo)) *
          8) /
          1000 /
          elapsedSec
      );

      this.lastBytesSentAudio = bytesSentAudio;
      this.lastBytesSentVideo = bytesSentVideo;
      this.lastBytesRecvAudio = bytesRecvAudio;
      this.lastBytesRecvVideo = bytesRecvVideo;
      this.lastStatsTs = now;

      const totalExpected = packetsTotal + packetsLost;
      const packetLossPercent =
        totalExpected > 0 ? Number(((packetsLost / totalExpected) * 100).toFixed(2)) : 0;

      let qualityScore = 5;
      if ((rttMs !== null && rttMs > 450) || packetLossPercent > 8) qualityScore = 1;
      else if ((rttMs !== null && rttMs > 280) || packetLossPercent > 4) qualityScore = 2;
      else if ((rttMs !== null && rttMs > 160) || packetLossPercent > 2) qualityScore = 3;
      else if ((rttMs !== null && rttMs > 85) || packetLossPercent > 0.5) qualityScore = 4;

      const stats: RtcConnectionQualityStats = {
        engine: 'CLOUDFLARE_SFU',
        connectionState: pc.connectionState || this.state,
        iceConnectionState: pc.iceConnectionState,
        rttMs,
        packetLossPercent,
        jitterMs,
        audioBitrateKbps,
        videoBitrateKbps,
        qualityScore,
        timestamp: now,
      };
      this.latestStats = stats;
      this.callbacks.onNetworkQuality?.(stats);

      this.reportTelemetry({
        qualityScore,
        rttMs,
        iceConnectionState: pc.iceConnectionState,
        connectionState: pc.connectionState || this.state,
        iceTransportPolicy: this.iceTransportPolicy,
        audioBitrateKbps,
        bytesSentAudio,
        bytesRecvAudio,
        hasLocalAudio: Boolean(this.localStream?.getAudioTracks().some((t) => t.readyState === 'live')),
        remoteCount: this.remoteParticipantsMap.size,
        clientKey: this.lastJoinOptions?.userId || this.clientDiagKey,
      });
    } catch {
      // Ignore transient getStats error
    }
  }

  private reportTelemetry(payload: {
    qualityScore?: number;
    rttMs?: number | null;
    connectionFailed?: boolean;
    iceConnectionState?: string;
    connectionState?: string;
    iceTransportPolicy?: string;
    audioBitrateKbps?: number;
    bytesSentAudio?: number;
    bytesRecvAudio?: number;
    hasLocalAudio?: boolean;
    remoteCount?: number;
    clientKey?: string;
  }) {
    if (!this.currentRoomId) return;
    const roomId = this.currentRoomId;
    void buildAuthHeaders().then((headers) =>
      apiFetch(`/api/rtc/rooms/${encodeURIComponent(roomId)}/telemetry`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          engine: 'CLOUDFLARE_SFU',
          ...payload,
        }),
      }).catch(() => {})
    );
  }

  private scheduleAutoReconnect(reason: string) {
    if (this.isLeaving || !this.lastJoinOptions) return;
    if (this.reconnectTimer) return; // Already scheduled
    if (this.reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
      this.cleanupLocalResourcesSync();
      this.reportTelemetry({
        connectionFailed: true,
        iceConnectionState: 'failed',
        connectionState: 'failed',
        iceTransportPolicy: this.iceTransportPolicy,
        clientKey: this.lastJoinOptions?.userId || this.clientDiagKey,
      });
      this.updateState(
        'failed',
        `Reconnect failed after ${MAX_RECONNECT_ATTEMPTS} attempts (${reason}).`
      );
      this.callbacks.onError?.(`Cloudflare SFU disconnected: ${reason}`);
      return;
    }
    this.reconnectAttempts += 1;
    // On retry after ICE failure/stall, force TCP/TLS port 443 TURN relay so carrier UDP blocks never stall audio!
    if (this.reconnectAttempts >= 1) {
      this.iceTransportPolicy = 'relay';
    }
    const delayMs = Math.min(2500, 600 * this.reconnectAttempts);
    this.updateState(
      'reconnecting',
      `Reconnecting (${this.reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS}, ${this.iceTransportPolicy}): ${reason}`
    );

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.isLeaving) {
        void this.reconnect();
      }
    }, delayMs);
  }

  private playRemoteAudio(userId: string, stream: MediaStream) {
    let audioEl = this.hiddenAudioElements.get(userId);
    if (!audioEl && typeof document !== 'undefined') {
      audioEl = document.createElement('audio');
      audioEl.autoplay = true;
      (audioEl as any).playsInline = true;
      audioEl.setAttribute('playsinline', 'true');
      audioEl.setAttribute('webkit-playsinline', 'true');
      // Keep inside viewport with tiny non-zero opacity so Android WebView NEVER throttles remote voice playback
      audioEl.style.position = 'fixed';
      audioEl.style.width = '1px';
      audioEl.style.height = '1px';
      audioEl.style.opacity = '0.001';
      audioEl.style.pointerEvents = 'none';
      audioEl.style.left = '0px';
      audioEl.style.top = '0px';
      document.body.appendChild(audioEl);
      this.hiddenAudioElements.set(userId, audioEl);
    }
    if (audioEl) {
      if (audioEl.srcObject !== stream) {
        audioEl.srcObject = stream;
      }
      audioEl.volume = 1.0;
      audioEl.muted = this.speakerMuted;
      if (!this.speakerMuted) {
        const playPromise = audioEl.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise
            .then(() => {
              this.setStage('remoteAudioSubscribed', 'ok', `Subscribed uid=${userId}`);
              this.setStage('remoteAudioPlayback', 'ok', `Playing audio uid=${userId}`);
            })
            .catch((err: any) => {
              const name = String(err?.name || '');
              this.setStage(
                'remoteAudioPlayback',
                'failed',
                err?.message || 'Remote audio autoplay blocked',
                'REMOTE_AUDIO_PLAYBACK_FAILED'
              );
              if (
                name === 'NotAllowedError' ||
                /autoplay|gesture|interact/i.test(String(err?.message || ''))
              ) {
                this.callbacks.onAutoplayBlocked?.();
              }
            });
        }
      }
    }
  }

  private removeRemoteAudio(userId: string) {
    const audioEl = this.hiddenAudioElements.get(userId);
    if (audioEl) {
      audioEl.srcObject = null;
      audioEl.remove();
      this.hiddenAudioElements.delete(userId);
    }
  }

  private renderLocalVideo() {
    if (!this.localVideoContainer) return;
    this.localVideoContainer.innerHTML = '';
    if (!this.localStream || this.localStream.getVideoTracks().length === 0) return;
    const video = document.createElement('video');
    video.srcObject = this.localStream;
    video.autoplay = true;
    video.muted = true;
    video.playsInline = true;
    video.style.width = '100%';
    video.style.height = '100%';
    video.style.objectFit = 'cover';
    this.localVideoContainer.appendChild(video);
    void video.play().catch(() => {});
  }

  private renderRemoteVideoForUser(userId: string) {
    const container = this.remoteVideoContainers.get(userId);
    const participant = this.remoteParticipantsMap.get(userId);
    if (!container) return;
    container.innerHTML = '';
    if (!participant?.videoStream) return;
    const video = document.createElement('video');
    video.srcObject = participant.videoStream;
    video.autoplay = true;
    video.playsInline = true;
    video.muted = true; // Audio plays cleanly via dedicated <audio> element
    video.style.width = '100%';
    video.style.height = '100%';
    video.style.objectFit = 'cover';
    container.appendChild(video);
    void video.play().catch(() => {});
  }

  private emitRemoteParticipants() {
    this.callbacks.onRemoteParticipantsChange?.(this.getRemoteParticipants());
  }

  private updateState(state: RtcProviderConnectionState, detail?: string) {
    this.state = state;
    this.callbacks.onConnectionStateChange?.(state, detail);
  }

  private stopStreamTracks(stream: MediaStream | null) {
    if (!stream) return;
    for (const track of stream.getTracks()) {
      try {
        track.stop();
      } catch {
        // Ignore stop error
      }
    }
  }

  private stopLocalSendingTracks() {
    for (const transceiver of this.localTransceivers) {
      try {
        void transceiver.sender?.replaceTrack(null).catch(() => {});
        transceiver.direction = 'inactive';
      } catch {
        // Ignore transceiver error
      }
    }
    this.localTransceivers = [];
    this.stopStreamTracks(this.localStream);
    this.localStream = null;
    this.localAudioLevel = 0;
  }

  private cleanupLocalResourcesSync() {
    if (this.discoveryTimer) {
      clearInterval(this.discoveryTimer);
      this.discoveryTimer = null;
    }
    if (this.statsTimer) {
      clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
    if (this.audioLevelTimer) {
      clearInterval(this.audioLevelTimer);
      this.audioLevelTimer = null;
    }
    if (this.iceWatchdogTimer) {
      clearTimeout(this.iceWatchdogTimer);
      this.iceWatchdogTimer = null;
    }
    this.isNegotiating = false;
    this.localTransceivers = [];
    if (this.pc) {
      try {
        this.pc.oniceconnectionstatechange = null;
        this.pc.onconnectionstatechange = null;
        this.pc.ontrack = null;
        this.pc.close();
      } catch {
        // Ignore close error
      }
      this.pc = null;
    }
    this.stopStreamTracks(this.localStream);
    this.localStream = null;
    this.localAudioLevel = 0;
    for (const userId of Array.from(this.hiddenAudioElements.keys())) {
      this.removeRemoteAudio(userId);
    }
    this.subscribedTrackKeys.clear();
    this.midToTrackMeta.clear();
    this.trackIdToUserId.clear();
    this.remoteParticipantsMap.clear();
    this.emitRemoteParticipants();
  }
}

export const cloudflareRtcService = new CloudflareRtcService();
