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
 */

import { auth } from '../../firebase';
import { apiFetch } from '../../utils/apiConfig';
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

const TRACK_DISCOVERY_POLL_MS = 1200;
const STATS_POLL_MS = 2000;
const MAX_RECONNECT_ATTEMPTS = 4;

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
  private remoteParticipantsMap = new Map<string, RtcRemoteParticipant>();
  private hiddenAudioElements = new Map<string, HTMLAudioElement>();
  private remoteAudioAnalysers = new Map<string, { cleanup: () => void }>();
  private localVideoContainer: HTMLElement | null = null;
  private remoteVideoContainers = new Map<string, HTMLElement>();

  private discoveryTimer: ReturnType<typeof setInterval> | null = null;
  private statsTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempts = 0;
  private isLeaving = false;
  private isNegotiating = false;

  private lastBytesSentAudio = 0;
  private lastBytesSentVideo = 0;
  private lastBytesRecvAudio = 0;
  private lastBytesRecvVideo = 0;
  private lastStatsTs = 0;
  private latestStats: RtcConnectionQualityStats | null = null;

  public async joinRoom(
    options: RtcJoinOptions,
    callbacks: RtcProviderCallbacks = {}
  ): Promise<{ success: boolean; error?: string }> {
    if (typeof RTCPeerConnection === 'undefined') {
      const msg = 'WebRTC RTCPeerConnection is not supported in this browser/WebView.';
      callbacks.onError?.(msg);
      return { success: false, error: msg };
    }

    await this.leaveRoom();
    this.isLeaving = false;
    this.reconnectAttempts = 0;
    this.callbacks = callbacks;
    this.lastJoinOptions = { ...options };
    this.currentRoomId = options.roomId;
    this.currentFacing = options.cameraFacing || 'user';
    this.updateState('connecting');

    try {
      // 1. Register room join on server (sticky engine enforcement)
      await apiFetch(`/api/rtc/rooms/${encodeURIComponent(options.roomId)}/join`, {
        method: 'POST',
        headers: await buildAuthHeaders(),
        body: JSON.stringify({
          userId: options.userId,
          roomKind: options.roomKind || 'party',
        }),
      }).catch(() => {});

      // 2. Request short-lived HMAC-signed room RTC token from backend
      const tokenResp = await apiFetch(
        `/api/rtc/rooms/${encodeURIComponent(options.roomId)}/token`,
        {
          method: 'POST',
          headers: await buildAuthHeaders(),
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

      this.rtcSessionToken = tokenData.rtcSessionToken;
      const iceServers: RTCIceServer[] =
        Array.isArray(tokenData.iceServers) && tokenData.iceServers.length > 0
          ? tokenData.iceServers
          : [{ urls: 'stun:stun.cloudflare.com:3478' }];

      // 3. Create real Cloudflare Realtime SFU session via backend proxy
      const sessionResp = await apiFetch('/api/rtc/cloudflare/sessions', {
        method: 'POST',
        headers: await buildAuthHeaders(this.rtcSessionToken),
        body: JSON.stringify({
          userName: options.userName || options.userId,
          rtcSessionToken: this.rtcSessionToken,
        }),
      });
      const sessionData = await sessionResp.json().catch(() => ({}));
      if (!sessionResp.ok || !sessionData.success || !sessionData.sessionId) {
        throw new Error(
          sessionData.error || 'Failed to establish Cloudflare Realtime SFU session.'
        );
      }
      this.cfSessionId = String(sessionData.sessionId);

      // 4. Create native WebRTC RTCPeerConnection
      const pc = new RTCPeerConnection({
        iceServers,
        bundlePolicy: 'max-bundle',
      });
      this.pc = pc;
      this.attachPeerConnectionHandlers(pc);

      // 5. Acquire (or reuse) local media & publish tracks if host or speaker
      const shouldPublish = options.role !== 'audience' && (options.enableAudio || options.enableVideo);
      if (shouldPublish) {
        await this.acquireAndPublishLocalMedia(
          options.enableAudio,
          options.enableVideo,
          options.mediaStream || null
        );
      }

      // 6. Start remote track discovery & real WebRTC stats telemetry
      this.startTrackDiscoveryLoop();
      this.startStatsMonitorLoop();

      // Immediate first discovery pass
      await this.pollAndSubscribeRemoteTracks();

      this.updateState('connected');
      return { success: true };
    } catch (err: any) {
      const msg = err?.message || 'Cloudflare WebRTC SFU connection failed.';
      this.reportTelemetry({ connectionFailed: true });
      this.updateState('failed', msg);
      this.callbacks.onError?.(msg);
      await this.cleanupLocalResourcesOnly();
      return { success: false, error: msg };
    }
  }

  public async leaveRoom(_roomId?: string): Promise<void> {
    this.isLeaving = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    const leavingRoomId = this.currentRoomId;
    const leavingUserId = this.lastJoinOptions?.userId;

    await this.cleanupLocalResourcesOnly();

    if (leavingRoomId && leavingUserId) {
      await apiFetch(`/api/rtc/rooms/${encodeURIComponent(leavingRoomId)}/leave`, {
        method: 'POST',
        headers: await buildAuthHeaders(),
        body: JSON.stringify({ userId: leavingUserId }),
      }).catch(() => {});
    }

    this.currentRoomId = null;
    this.rtcSessionToken = null;
    this.cfSessionId = null;
    this.updateState('disconnected');
  }

  public async reconnect(): Promise<boolean> {
    if (!this.lastJoinOptions) return false;
    this.updateState('reconnecting');

    // Notify backend to record sticky reconnect on CLOUDFLARE_SFU
    await apiFetch(
      `/api/rtc/rooms/${encodeURIComponent(this.lastJoinOptions.roomId)}/reconnect`,
      {
        method: 'POST',
        headers: await buildAuthHeaders(),
        body: JSON.stringify({ userId: this.lastJoinOptions.userId }),
      }
    ).catch(() => {});

    const res = await this.joinRoom(this.lastJoinOptions, this.callbacks);
    return res.success;
  }

  /**
   * Used by Admin Testing Console to verify real automatic reconnection after a simulated disconnect.
   */
  public async simulateDisconnectAndRecover(): Promise<boolean> {
    if (!this.lastJoinOptions) return false;
    this.updateState('reconnecting', 'Simulated network drop — initiating automatic SFU recovery...');
    await this.cleanupLocalResourcesOnly();
    await new Promise((r) => setTimeout(r, 700));
    return this.reconnect();
  }

  public async setMicrophoneMuted(muted: boolean): Promise<void> {
    this.micMuted = muted;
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
          await this.acquireAndPublishLocalMedia(
            this.lastJoinOptions.enableAudio,
            true
          );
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
          await this.publishTracksToCloudflare([newVideoTrack]);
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
      if (!this.speakerMuted) {
        void audioEl.play().catch(() => {});
      }
    }
  }

  public async switchRole(
    role: RtcClientRole,
    media?: { enableAudio?: boolean; enableVideo?: boolean }
  ): Promise<boolean> {
    if (!this.lastJoinOptions) return false;
    const nextOptions: RtcJoinOptions = {
      ...this.lastJoinOptions,
      role,
      enableAudio: media?.enableAudio ?? role !== 'audience',
      enableVideo: media?.enableVideo ?? false,
    };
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
  // INTERNAL WEBRTC + CLOUDFLARE REALTIME SFU NEGOTIATION
  // ============================================================================

  private attachPeerConnectionHandlers(pc: RTCPeerConnection) {
    pc.oniceconnectionstatechange = () => {
      if (this.isLeaving || this.pc !== pc) return;
      const iceState = pc.iceConnectionState;
      if (iceState === 'connected' || iceState === 'completed') {
        this.reconnectAttempts = 0;
        this.updateState('connected');
        this.resumeRemoteAudio();
        void this.pollAndSubscribeRemoteTracks();
      } else if (iceState === 'disconnected' || iceState === 'failed') {
        this.scheduleAutoReconnect(`ICE connection ${iceState}`);
      }
    };

    pc.onconnectionstatechange = () => {
      if (this.isLeaving || this.pc !== pc) return;
      if (pc.connectionState === 'connected') {
        this.reconnectAttempts = 0;
        this.updateState('connected');
        this.resumeRemoteAudio();
      } else if (pc.connectionState === 'failed') {
        this.scheduleAutoReconnect('PeerConnection failed');
      }
    };

    pc.ontrack = (event) => {
      const mid = event.transceiver?.mid || '';
      const meta = this.midToTrackMeta.get(mid);
      const userId = meta?.userId || `cf_remote_${mid || event.track.id}`;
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
        // Always wrap remote audio in a dedicated audio-only MediaStream so audio playback never stalls
        const audioStream = new MediaStream([event.track]);
        existing.hasAudio = true;
        existing.audioStream = audioStream;
        this.playRemoteAudio(userId, audioStream);
        this.attachRemoteAudioLevelMonitor(userId, audioStream);
        // CRITICAL: WebRTC remote tracks start muted during setRemoteDescription and unmute when ICE/DTLS connects
        event.track.onunmute = () => {
          if (!this.isLeaving && this.pc === pc) {
            this.playRemoteAudio(userId, audioStream);
          }
        };
      } else if (event.track.kind === 'video') {
        const videoStream = event.streams?.[0] || new MediaStream([event.track]);
        existing.hasVideo = true;
        existing.videoStream = videoStream;
      }

      event.track.onended = () => {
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

  private async acquireAndPublishLocalMedia(
    enableAudio: boolean,
    enableVideo: boolean,
    providedStream?: MediaStream | null
  ) {
    let stream: MediaStream | null = null;
    if (providedStream) {
      const usableTracks = providedStream.getTracks().filter((t) => {
        if (t.readyState !== 'live') return false;
        if (t.kind === 'video' && !enableVideo) return false;
        if (t.kind === 'audio' && !enableAudio) return false;
        return true;
      });
      if (usableTracks.length > 0) {
        stream = new MediaStream(usableTracks);
      }
    }

    if (!stream) {
      if (!navigator.mediaDevices?.getUserMedia) {
        console.warn('[Cloudflare SFU] getUserMedia unavailable; staying connected in listen-only mode.');
        this.micMuted = true;
        this.cameraEnabled = false;
        return;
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
        stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch (mediaErr: any) {
        const errName = String(mediaErr?.name || '');
        const errMsg = String(mediaErr?.message || '');
        if (
          errName === 'NotAllowedError' ||
          errName === 'PermissionDeniedError' ||
          errName === 'NotFoundError' ||
          errName === 'DevicesNotFoundError' ||
          errName === 'NotReadableError' ||
          errName === 'OverconstrainedError' ||
          errName === 'SecurityError' ||
          errMsg.toLowerCase().includes('permission') ||
          errMsg.toLowerCase().includes('not found')
        ) {
          console.warn(
            '[Cloudflare SFU] Local mic/camera unavailable or denied; continuing connected in listen-only mode:',
            errName || errMsg
          );
          this.micMuted = true;
          this.cameraEnabled = false;
          return;
        }
        throw mediaErr;
      }
    }

    this.localStream = stream;
    this.micMuted = !enableAudio;
    this.cameraEnabled = enableVideo;
    this.renderLocalVideo();

    await this.publishTracksToCloudflare(stream.getTracks());
  }

  private async publishTracksToCloudflare(tracks: MediaStreamTrack[]) {
    if (!this.pc || !this.cfSessionId || !this.rtcSessionToken || tracks.length === 0) return;

    while (this.isNegotiating) {
      await new Promise((r) => setTimeout(r, 80));
    }
    this.isNegotiating = true;

    try {
      const transceivers: Array<{ transceiver: RTCRtpTransceiver; trackName: string; kind: 'audio' | 'video' }> = [];
      for (const track of tracks) {
        const transceiver = this.pc.addTransceiver(track, { direction: 'sendonly' });
        const kind: 'audio' | 'video' = track.kind === 'video' ? 'video' : 'audio';
        const trackName = `${this.lastJoinOptions?.userId || 'user'}_${kind}_${Date.now()}`;
        transceivers.push({ transceiver, trackName, kind });
      }

      const offer = await this.pc.createOffer();
      await this.pc.setLocalDescription(offer);

      const trackDescriptors = transceivers.map(({ transceiver, trackName, kind }) => ({
        location: 'local',
        mid: transceiver.mid,
        trackName,
        kind,
      }));

      const localSdp = this.pc.localDescription?.sdp || offer.sdp;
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

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.success || !data.sessionDescription) {
        throw new Error(data.error || 'Cloudflare SFU rejected local media track publish.');
      }

      await this.pc.setRemoteDescription(new RTCSessionDescription(data.sessionDescription));
      // Ensure local audio tracks stay live so RTP packets begin flowing immediately to Cloudflare SFU
      for (const track of tracks) {
        if (track.kind === 'audio') {
          track.enabled = !this.micMuted;
        }
      }
    } finally {
      this.isNegotiating = false;
    }
  }

  private async pullRemoteTrackGroup(tracksToPull: CloudflarePublishedTrackRecord[]): Promise<boolean> {
    if (!this.pc || !this.cfSessionId || !this.rtcSessionToken || tracksToPull.length === 0) {
      return false;
    }
    if (this.pc.signalingState !== 'stable') {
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
        await this.pc.setRemoteDescription(new RTCSessionDescription(pullData.sessionDescription));
        appliedRemoteOffer = true;
        const answer = await this.pc.createAnswer();
        await this.pc.setLocalDescription(answer);
        const answerSdp = this.pc.localDescription?.sdp || answer.sdp;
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
      } catch (err) {
        if (appliedRemoteOffer && this.pc && this.pc.signalingState !== 'stable') {
          await this.pc.setLocalDescription({ type: 'rollback' } as RTCSessionDescriptionInit).catch(() => {});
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
      if (!this.isLeaving) this.resumeRemoteAudio();
    }, 450);
    return true;
  }

  private async pollAndSubscribeRemoteTracks() {
    if (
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
        `/api/rtc/rooms/${encodeURIComponent(this.currentRoomId)}/cloudflare-tracks?rtcSessionToken=${encodeURIComponent(this.rtcSessionToken)}`,
        {
          method: 'GET',
          headers: await buildAuthHeaders(this.rtcSessionToken),
        }
      );
      if (!resp.ok) return;
      const data = await resp.json().catch(() => ({}));
      const allTracks: CloudflarePublishedTrackRecord[] = Array.isArray(data.tracks)
        ? data.tracks
        : [];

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
        if (t.sessionId === this.cfSessionId) return false; // Never subscribe to own published tracks
        if (t.userId && this.lastJoinOptions?.userId && t.userId === this.lastJoinOptions.userId) {
          return false; // Never echo own user's stale session track
        }
        const key = `${t.sessionId}:${t.trackName}`;
        return !this.subscribedTrackKeys.has(key);
      });

      if (newRemoteTracks.length === 0) return;

      this.isNegotiating = true;
      try {
        const batchOk = await this.pullRemoteTrackGroup(newRemoteTracks);
        // If batch pull failed with multiple tracks, isolate healthy tracks one-by-one so 1 stale session never silences the room!
        if (!batchOk && newRemoteTracks.length > 1) {
          for (const singleTrack of newRemoteTracks) {
            if (this.isLeaving || !this.pc || this.pc.signalingState !== 'stable') break;
            try {
              await this.pullRemoteTrackGroup([singleTrack]);
            } catch {
              // Skip dead track and continue subscribing to all healthy speakers
            }
          }
        }
      } finally {
        this.isNegotiating = false;
      }
    } catch {
      // Transient polling errors retry on next tick
    }
  }

  private startTrackDiscoveryLoop() {
    if (this.discoveryTimer) clearInterval(this.discoveryTimer);
    this.discoveryTimer = setInterval(() => {
      void this.pollAndSubscribeRemoteTracks();
    }, TRACK_DISCOVERY_POLL_MS);
  }

  private startStatsMonitorLoop() {
    if (this.statsTimer) clearInterval(this.statsTimer);
    this.lastStatsTs = Date.now();
    this.statsTimer = setInterval(() => {
      void this.collectWebRtcStats();
    }, STATS_POLL_MS);
  }

  private async collectWebRtcStats() {
    if (!this.pc || this.isLeaving) return;
    try {
      const report = await this.pc.getStats();
      let rttMs: number | null = null;
      let jitterMs: number | null = null;
      let packetsLost = 0;
      let packetsTotal = 0;
      let bytesSentAudio = 0;
      let bytesSentVideo = 0;
      let bytesRecvAudio = 0;
      let bytesRecvVideo = 0;

      report.forEach((stat: any) => {
        if (stat.type === 'candidate-pair' && stat.state === 'succeeded' && typeof stat.currentRoundTripTime === 'number') {
          rttMs = Math.round(stat.currentRoundTripTime * 1000);
        }
        if (stat.type === 'inbound-rtp') {
          if (typeof stat.jitter === 'number') {
            jitterMs = Math.round(stat.jitter * 1000);
          }
          if (typeof stat.packetsLost === 'number') packetsLost += Math.max(0, stat.packetsLost);
          if (typeof stat.packetsReceived === 'number') packetsTotal += Math.max(0, stat.packetsReceived);
          if (stat.kind === 'audio' && typeof stat.bytesReceived === 'number') bytesRecvAudio += stat.bytesReceived;
          if (stat.kind === 'video' && typeof stat.bytesReceived === 'number') bytesRecvVideo += stat.bytesReceived;
        }
        if (stat.type === 'outbound-rtp') {
          if (stat.kind === 'audio' && typeof stat.bytesSent === 'number') bytesSentAudio += stat.bytesSent;
          if (stat.kind === 'video' && typeof stat.bytesSent === 'number') bytesSentVideo += stat.bytesSent;
        }
      });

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

      // Score 1..5 from real RTT & packet loss
      let qualityScore = 5;
      if ((rttMs !== null && rttMs > 450) || packetLossPercent > 8) qualityScore = 1;
      else if ((rttMs !== null && rttMs > 280) || packetLossPercent > 4) qualityScore = 2;
      else if ((rttMs !== null && rttMs > 160) || packetLossPercent > 2) qualityScore = 3;
      else if ((rttMs !== null && rttMs > 85) || packetLossPercent > 0.5) qualityScore = 4;

      const stats: RtcConnectionQualityStats = {
        engine: 'CLOUDFLARE_SFU',
        connectionState: this.pc.connectionState || this.state,
        iceConnectionState: this.pc.iceConnectionState,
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
      });
    } catch {
      // Ignore transient getStats error
    }
  }

  private reportTelemetry(payload: { qualityScore?: number; rttMs?: number | null; connectionFailed?: boolean }) {
    if (!this.currentRoomId) return;
    void buildAuthHeaders().then((headers) =>
      apiFetch(`/api/rtc/rooms/${encodeURIComponent(this.currentRoomId!)}/telemetry`, {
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
    if (this.reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
      this.updateState('failed', `Reconnect failed after ${MAX_RECONNECT_ATTEMPTS} attempts (${reason}).`);
      this.callbacks.onError?.(`Cloudflare SFU disconnected: ${reason}`);
      return;
    }
    this.reconnectAttempts += 1;
    const delayMs = Math.min(8000, 1200 * this.reconnectAttempts);
    this.updateState('reconnecting', `Reconnecting (${this.reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS}): ${reason}`);

    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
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
      audioEl.setAttribute('playsinline', 'true');
      audioEl.setAttribute('webkit-playsinline', 'true');
      // Avoid display:none which some Android WebViews throttle for WebRTC audio elements
      audioEl.style.position = 'fixed';
      audioEl.style.width = '1px';
      audioEl.style.height = '1px';
      audioEl.style.opacity = '0';
      audioEl.style.pointerEvents = 'none';
      audioEl.style.left = '-9999px';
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
          playPromise.catch((err: any) => {
            const name = String(err?.name || '');
            if (name === 'NotAllowedError' || /autoplay|gesture|interact/i.test(String(err?.message || ''))) {
              this.callbacks.onAutoplayBlocked?.();
            }
          });
        }
      }
    }
  }

  private attachRemoteAudioLevelMonitor(userId: string, stream: MediaStream) {
    this.remoteAudioAnalysers.get(userId)?.cleanup();
    this.remoteAudioAnalysers.delete(userId);
    if (typeof window === 'undefined' || !this.callbacks.onRemoteAudioLevel) return;
    const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    try {
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const timer = setInterval(() => {
        if (this.isLeaving) return;
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
        analyser.getByteTimeDomainData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          const v = (dataArray[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / dataArray.length);
        const level = Math.min(100, Math.round(rms * 320));
        this.callbacks.onRemoteAudioLevel?.(userId, level);
      }, 220);
      this.remoteAudioAnalysers.set(userId, {
        cleanup: () => {
          clearInterval(timer);
          try {
            source.disconnect();
            analyser.disconnect();
            void ctx.close().catch(() => {});
          } catch {
            // Ignore audio context close error
          }
        },
      });
    } catch {
      // Non-fatal: remote audio continues playing through <audio>
    }
  }

  private removeRemoteAudio(userId: string) {
    this.remoteAudioAnalysers.get(userId)?.cleanup();
    this.remoteAudioAnalysers.delete(userId);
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
    video.muted = true; // Audio is played cleanly via dedicated audio element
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

  private async cleanupLocalResourcesOnly() {
    if (this.discoveryTimer) {
      clearInterval(this.discoveryTimer);
      this.discoveryTimer = null;
    }
    if (this.statsTimer) {
      clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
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
    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore stop error
        }
      }
      this.localStream = null;
    }
    for (const userId of Array.from(this.hiddenAudioElements.keys())) {
      this.removeRemoteAudio(userId);
    }
    for (const analyser of this.remoteAudioAnalysers.values()) {
      analyser.cleanup();
    }
    this.remoteAudioAnalysers.clear();
    this.subscribedTrackKeys.clear();
    this.midToTrackMeta.clear();
    this.remoteParticipantsMap.clear();
    this.emitRemoteParticipants();
  }
}

export const cloudflareRtcService = new CloudflareRtcService();
