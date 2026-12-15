/**
 * Lenzo Party — Clean Dual-Provider Party Room Audio Engine
 *
 * Primary Engine: Agora RTC (`AGORA`)
 * Integrated Fallback / Alternative: Cloudflare Realtime SFU (`CLOUDFLARE_SFU`)
 *
 * Architecture & Audio Delivery Guarantees:
 * 1. Dedicated per-room audio controller — NEVER conflicts with Solo Live RTC state.
 * 2. Strict session generation counter (`sessionGen`) aborts stale async joins and
 *    tears down all previous clients, PeerConnections, and `<audio>` elements so rapid
 *    re-entry or provider switching NEVER produces duplicate tracks, echoes, or leaks.
 * 3. Server-enforced role publishing:
 *    - Host & seated Guests publish microphone audio (hardware AEC/ANS/AGC).
 *    - Listeners NEVER publish microphone audio and ALWAYS subscribe to all active speakers.
 * 4. Immediate mid-session subscription:
 *    - Agora: listeners registered BEFORE `join()`, immediate `remoteUsers` sweep right AFTER
 *      `join()`, plus defensive +500ms & +1500ms sweeps.
 *    - Cloudflare SFU: serialized SDP negotiation queue (zero SDP state collisions),
 *      instant pull from `/bootstrap` tracks + WS `party:sfu_track_published` push + 1.8s safety poll,
 *      DOM-mounted `<audio autoplay playsinline>` pool for reliable playback on mobile & desktop.
 * 5. Automatic browser autoplay-unlock detection + user-gesture recovery.
 * 6. Real audio-level speaking detection (Agora `volume-indicator`, WebRTC `getStats()`/`getSynchronizationSources()`).
 * 7. Automatic token refresh, network recovery (`window.online` / `connection-state-change`), and
 *    Cloudflare SFU TURN-relay retry on weak/CGNAT mobile 4G/5G networks.
 */

import AgoraRTC, {
  type IAgoraRTCClient,
  type ILocalAudioTrack,
  type IRemoteAudioTrack,
} from 'agora-rtc-sdk-ng';
import { apiFetch } from '../utils/apiConfig';
import {
  ensureNativeMediaPermissions,
  setNativeLiveAudioMode,
} from '../utils/mediaDeviceHelper';
import { isLowBandwidthNetwork } from '../utils/networkQuality';
import type { RtcEngineId, CloudflarePublishedTrackRecord } from '../shared/rtcEngineTypes';
import {
  partyRoomService,
  type PartyParticipantRole,
  type PartyRtcCredentials,
} from './partyRoomService';

/**
 * Optimizes WebRTC Opus SDP parameters for clean human voice and low-internet resilience:
 * - useinbandfec=1: masks packet loss cleanly on weak mobile connections
 * - usedtx=1: Discontinuous Transmission cuts bandwidth ~50-65% during silence
 * - stereo=0;sprop-stereo=0: pure mono speech clarity at half the bitrate
 * - maxaveragebitrate: 24 kbps on normal networks, 16 kbps on low/2G/3G networks
 */
function optimizeVoiceOpusSdp(sdp: string | undefined, lowBandwidth: boolean): string {
  if (!sdp || typeof sdp !== 'string') return sdp || '';
  const opusMatch = sdp.match(/a=rtpmap:(\d+)\s+opus\/48000\/2/i);
  if (!opusMatch) return sdp;
  const pt = opusMatch[1];
  const targetBitrate = lowBandwidth ? 16000 : 24000;
  const desiredParams: Record<string, string> = {
    minptime: '10',
    useinbandfec: '1',
    usedtx: '1',
    stereo: '0',
    'sprop-stereo': '0',
    maxaveragebitrate: String(targetBitrate),
  };

  const fmtpRegex = new RegExp(`(a=fmtp:${pt}\\s+)([^\\r\\n]+)`, 'i');
  if (fmtpRegex.test(sdp)) {
    return sdp.replace(fmtpRegex, (_full, prefix: string, paramsStr: string) => {
      const map = new Map<string, string>();
      for (const token of paramsStr.split(';')) {
        const trimmed = token.trim();
        if (!trimmed) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx > 0) {
          map.set(trimmed.slice(0, eqIdx).trim().toLowerCase(), trimmed.slice(eqIdx + 1).trim());
        } else {
          map.set(trimmed.toLowerCase(), '');
        }
      }
      for (const [k, v] of Object.entries(desiredParams)) {
        map.set(k, v);
      }
      const rebuilt = Array.from(map.entries())
        .map(([k, v]) => (v === '' ? k : `${k}=${v}`))
        .join(';');
      return `${prefix}${rebuilt}`;
    });
  }

  const rtpmapLineRegex = new RegExp(`(a=rtpmap:${pt}\\s+opus\\/48000\\/2\\r?\\n)`, 'i');
  const fmtpParams = Object.entries(desiredParams)
    .map(([k, v]) => `${k}=${v}`)
    .join(';');
  return sdp.replace(rtpmapLineRegex, `$1a=fmtp:${pt} ${fmtpParams}\r\n`);
}

export type PartyAudioConnectionState = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error';
export type PartyNetworkQuality = 'good' | 'fair' | 'poor' | 'unknown';

export interface PartyAudioSnapshot {
  connectionState: PartyAudioConnectionState;
  engine: RtcEngineId;
  role: PartyParticipantRole;
  canPublish: boolean;
  isMicPublishing: boolean;
  isMicMuted: boolean;
  isSpeakerMuted: boolean;
  autoplayBlocked: boolean;
  micPermissionDenied: boolean;
  remoteSpeakerIds: string[];
  remotePlayingCount: number;
  speakingLevels: Record<string, number>;
  networkQuality: PartyNetworkQuality;
  lastError: string | null;
}

export interface PartyAudioConnectOptions {
  roomId: string;
  userId: string;
  userName: string;
  role: PartyParticipantRole;
  credentials: PartyRtcCredentials;
  initialMuted?: boolean;
  onLocalSpeakingLevel?: (level: number) => void;
  onSfuTrackPublished?: (sessionId: string, trackName: string) => void;
}

const AUDIO_POOL_ID = 'lenzo-party-sfu-audio-pool';
const AGORA_HEALTH_SWEEP_MS = 2500;
const AGORA_MAX_RECONNECT_ATTEMPTS = 8;
const SFU_MAX_RECONNECT_ATTEMPTS = 6;
const SFU_DISCOVERY_POLL_MS = 1800;
const SFU_SPEAKING_POLL_MS = 180;

let agoraConsolePatched = false;

function isMicPermissionError(err: any): boolean {
  const code = String(err?.code || '');
  const name = String(err?.name || '');
  const msg = String(err?.message || err || '');
  return (
    code === 'PERMISSION_DENIED' ||
    code === 'DEVICE_NOT_FOUND' ||
    name === 'NotAllowedError' ||
    name === 'PermissionDeniedError' ||
    name === 'NotFoundError' ||
    name === 'SecurityError' ||
    /PERMISSION_DENIED|NotAllowedError|Permission denied|not allowed/i.test(msg)
  );
}

async function isBrowserMicExplicitlyDenied(): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined') return false;
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      return true;
    }
    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      const status = await navigator.permissions.query({ name: 'microphone' as PermissionName });
      return status?.state === 'denied';
    }
  } catch {
    // Permissions API not supported for microphone in some browsers (e.g. Safari)
  }
  return false;
}

function patchBenignAgoraWsFlushLogs() {
  if (agoraConsolePatched || typeof console === 'undefined') return;
  agoraConsolePatched = true;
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
      return;
    }
    origError(...args);
  };
}

function getOrCreateAudioPoolElement(): HTMLDivElement | null {
  if (typeof document === 'undefined') return null;
  let pool = document.getElementById(AUDIO_POOL_ID) as HTMLDivElement | null;
  if (!pool) {
    pool = document.createElement('div');
    pool.id = AUDIO_POOL_ID;
    pool.setAttribute('aria-hidden', 'true');
    pool.style.position = 'fixed';
    pool.style.width = '1px';
    pool.style.height = '1px';
    pool.style.overflow = 'hidden';
    pool.style.opacity = '0';
    pool.style.pointerEvents = 'none';
    pool.style.left = '-9999px';
    pool.style.top = '-9999px';
    document.body.appendChild(pool);
  }
  return pool;
}

function waitForIceGathering(pc: RTCPeerConnection, maxWaitMs = 900): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      pc.removeEventListener('icegatheringstatechange', onState);
      pc.removeEventListener('icecandidate', onCand);
      resolve();
    };
    const onState = () => {
      if (pc.iceGatheringState === 'complete') finish();
    };
    const onCand = (ev: RTCPeerConnectionIceEvent) => {
      if (!ev.candidate) finish();
    };
    const timer = setTimeout(finish, maxWaitMs);
    pc.addEventListener('icegatheringstatechange', onState);
    pc.addEventListener('icecandidate', onCand);
  });
}

export class PartyRoomAudioEngine {
  private sessionGen = 0;
  private listeners = new Set<(snap: PartyAudioSnapshot) => void>();

  // Common state
  private roomId: string | null = null;
  private userId: string | null = null;
  private userName = '';
  private engine: RtcEngineId = 'AGORA';
  private role: PartyParticipantRole = 'listener';
  private connectionState: PartyAudioConnectionState = 'idle';
  private isMicPublishing = false;
  private isMicMuted = false;
  private isSpeakerMuted = false;
  private autoplayBlocked = false;
  private micPermissionDenied = false;
  private networkQuality: PartyNetworkQuality = 'unknown';
  private lastError: string | null = null;
  private speakingLevels: Record<string, number> = {};
  private onLocalSpeakingLevel?: (level: number) => void;
  private onSfuTrackPublished?: (sessionId: string, trackName: string) => void;
  private nativeAudioOwnerId: string | null = null;

  // Serialized role transition state (prevents dropped role upgrades during join/reconnect)
  private roleTransitionChain: Promise<void> = Promise.resolve();
  private pendingAgoraRoleUpdate: {
    role: PartyParticipantRole;
    creds: PartyRtcCredentials | null;
  } | null = null;

  // Agora state (strictly isolated)
  private agoraClient: IAgoraRTCClient | null = null;
  private agoraLocalTrack: ILocalAudioTrack | null = null;
  private agoraRemoteTracks = new Map<string, IRemoteAudioTrack>();
  private agoraInFlightSubs = new Set<string>();
  private agoraSweepTimers: ReturnType<typeof setTimeout>[] = [];
  private agoraHealthWatchdogTimer: ReturnType<typeof setInterval> | null = null;
  private agoraLocalVolumeTimer: ReturnType<typeof setInterval> | null = null;
  private agoraReconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private agoraReconnectAttempts = 0;
  private agoraRenewing = false;
  private agoraAppliedClientRole: 'host' | 'audience' | null = null;

  // Cloudflare SFU state (strictly isolated)
  private agoraMicPublishPromise: Promise<void> | null = null;
  private sfuPc: RTCPeerConnection | null = null;
  private sfuLocalStream: MediaStream | null = null;
  private sfuSessionId: string | null = null;
  private sfuSessionToken: string | null = null;
  private sfuSubscribedKeys = new Set<string>();
  private sfuMidToMeta = new Map<string, CloudflarePublishedTrackRecord>();
  private sfuAudioElements = new Map<string, HTMLAudioElement>();
  private sfuRemoteUserIds = new Set<string>();
  private sfuNegotiationQueue: Promise<any> = Promise.resolve();
  private sfuDiscoveryTimer: ReturnType<typeof setInterval> | null = null;
  private sfuSpeakingTimer: ReturnType<typeof setInterval> | null = null;
  private sfuIceRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private sfuReconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private sfuIceTransportPolicy: RTCIceTransportPolicy = 'all';
  private sfuReconnectAttempts = 0;

  // Global unlock, network-switch, visibility, & devicechange listeners
  private gestureUnlockBound = false;
  private onlineListenerBound = false;
  private visibilityListenerBound = false;
  private networkChangeListenerBound = false;
  private deviceChangeListenerBound = false;
  private lastNetworkType: string | null = null;

  constructor() {
    AgoraRTC.setLogLevel(3);
    patchBenignAgoraWsFlushLogs();
  }

  private isListenerRole(): boolean {
    return this.role === 'listener';
  }

  private isLocalAgoraTrackLive(): boolean {
    if (!this.agoraLocalTrack) return false;
    try {
      const mst = this.agoraLocalTrack.getMediaStreamTrack?.();
      if (mst && mst.readyState !== 'live') {
        return false;
      }
    } catch {
      return false;
    }
    return true;
  }

  // ============================================================================
  // PUBLIC SUBSCRIPTION & SNAPSHOT
  // ============================================================================
  public subscribe(cb: (snap: PartyAudioSnapshot) => void): () => void {
    this.listeners.add(cb);
    try {
      cb(this.getSnapshot());
    } catch {
      // ignore
    }
    return () => {
      this.listeners.delete(cb);
    };
  }

  public getSnapshot(): PartyAudioSnapshot {
    const remoteSpeakerIds =
      this.engine === 'AGORA'
        ? Array.from(this.agoraRemoteTracks.keys())
        : Array.from(this.sfuRemoteUserIds);

    let remotePlayingCount = 0;
    if (this.engine === 'AGORA') {
      this.agoraRemoteTracks.forEach((track) => {
        if (track.isPlaying) remotePlayingCount += 1;
      });
    } else {
      this.sfuAudioElements.forEach((el) => {
        if (el.srcObject && !el.paused && !el.muted) remotePlayingCount += 1;
      });
    }

    return {
      connectionState: this.connectionState,
      engine: this.engine,
      role: this.role,
      canPublish: this.role !== 'listener',
      isMicPublishing: this.isMicPublishing,
      isMicMuted: this.isMicMuted,
      isSpeakerMuted: this.isSpeakerMuted,
      autoplayBlocked: this.autoplayBlocked,
      micPermissionDenied: this.micPermissionDenied,
      remoteSpeakerIds,
      remotePlayingCount,
      speakingLevels: { ...this.speakingLevels },
      networkQuality: this.networkQuality,
      lastError: this.lastError,
    };
  }

  private emit() {
    const snap = this.getSnapshot();
    this.listeners.forEach((cb) => {
      try {
        cb(snap);
      } catch {
        // ignore
      }
    });
  }

  // ============================================================================
  // LIFECYCLE: CONNECT / DISCONNECT / ROLE TRANSITIONS
  // ============================================================================
  public async connect(options: PartyAudioConnectOptions): Promise<boolean> {
    // Strictly tear down any previous engine or room session before starting a new one
    await this.disconnect();

    const gen = ++this.sessionGen;
    this.roomId = options.roomId;
    this.userId = options.userId;
    this.userName = options.userName;
    this.role = options.role;
    this.engine = options.credentials.engine;
    this.isMicMuted = options.role === 'listener' ? true : Boolean(options.initialMuted);
    this.micPermissionDenied = false;
    this.autoplayBlocked = false;
    this.lastError = null;
    this.speakingLevels = {};
    this.networkQuality = 'unknown';
    this.pendingAgoraRoleUpdate = null;
    this.agoraAppliedClientRole = null;
    this.onLocalSpeakingLevel = options.onLocalSpeakingLevel;
    this.onSfuTrackPublished = options.onSfuTrackPublished;
    this.connectionState = 'connecting';
    this.emit();

    this.nativeAudioOwnerId = `party_audio_${options.roomId}_${gen}`;
    void setNativeLiveAudioMode(true, this.nativeAudioOwnerId);
    this.bindGlobalListeners();

    if (this.engine === 'CLOUDFLARE_SFU') {
      return this.connectCloudflareSfu(gen, options.credentials, false);
    }
    return this.connectAgora(gen, options.credentials);
  }

  public async disconnect(): Promise<void> {
    this.sessionGen += 1;
    this.pendingAgoraRoleUpdate = null;
    this.agoraAppliedClientRole = null;
    this.unbindGlobalListeners();
    await Promise.allSettled([this.teardownAgora(), this.teardownCloudflareSfu()]);

    if (this.nativeAudioOwnerId) {
      const ownerId = this.nativeAudioOwnerId;
      this.nativeAudioOwnerId = null;
      void setNativeLiveAudioMode(false, ownerId);
    }

    this.roomId = null;
    this.userId = null;
    this.connectionState = 'idle';
    this.isMicPublishing = false;
    this.autoplayBlocked = false;
    this.speakingLevels = {};
    this.lastError = null;
    this.emit();
  }

  /**
   * Forces an immediate controlled reconnect (used on manual retry or after WS reconnect).
   */
  public async forceReconnect(): Promise<void> {
    const gen = this.sessionGen;
    if (!this.roomId || !this.userId) return;
    if (this.engine === 'AGORA') {
      this.agoraReconnectAttempts = 0;
      if (this.agoraReconnectTimer) {
        clearTimeout(this.agoraReconnectTimer);
        this.agoraReconnectTimer = null;
      }
      if (this.agoraClient?.connectionState === 'CONNECTED') {
        await this.sweepAgoraRemoteUsers(gen);
        await this.flushPendingAgoraRole(gen);
        if (this.role !== 'listener' && !this.isMicMuted) {
          await this.ensureAgoraMicPublished(gen);
        }
        return;
      }
      this.scheduleAgoraReconnect(gen, true);
    } else {
      this.sfuReconnectAttempts = 0;
      if (this.sfuReconnectTimer) {
        clearTimeout(this.sfuReconnectTimer);
        this.sfuReconnectTimer = null;
      }
      await this.reconnectCloudflareSfu(gen);
    }
  }

  /**
   * Seamless role transition (Listener <-> Seated Guest) without dropping remote audio!
   * Serialized so concurrent UI triggers NEVER race or drop role upgrades mid-connect.
   */
  public async updateRole(
    nextRole: PartyParticipantRole,
    freshCredentials?: PartyRtcCredentials | null,
    options?: { muted?: boolean }
  ): Promise<void> {
    const gen = this.sessionGen;
    if (!this.roomId || !this.userId) return;

    const prevRole = this.role;
    this.role = nextRole;
    if (nextRole === 'listener') {
      this.isMicMuted = true;
    } else if (typeof options?.muted === 'boolean') {
      this.isMicMuted = options.muted;
    } else if (prevRole === 'listener') {
      this.isMicMuted = false;
    }
    this.emit();

    const run = this.roleTransitionChain.then(async () => {
      if (gen !== this.sessionGen || !this.roomId || !this.userId) return;
      // Always apply the latest target role (this.role) so rapid seat toggles converge cleanly
      const targetRole = this.role;
      if (this.engine === 'CLOUDFLARE_SFU') {
        await this.updateCloudflareRole(gen, targetRole);
      } else {
        await this.updateAgoraRole(gen, targetRole, freshCredentials || null);
      }
    });
    this.roleTransitionChain = run.catch(() => {});
    await run;
  }

  /**
   * Mute or unmute local microphone (strictly no-op for Listeners).
   * Preserves live tracks via setEnabled() for instant toggles, and self-heals dead tracks automatically.
   */
  public async setMicMuted(muted: boolean): Promise<void> {
    if (this.role === 'listener') {
      this.isMicMuted = true;
      this.emit();
      return;
    }
    const gen = this.sessionGen;
    this.isMicMuted = muted;
    if (muted && this.userId) {
      this.speakingLevels[this.userId] = 0;
      this.onLocalSpeakingLevel?.(0);
    }
    this.emit();

    if (this.engine === 'AGORA') {
      if (muted) {
        if (this.agoraLocalTrack) {
          await this.agoraLocalTrack.setEnabled(false).catch(() => {});
        }
        this.isMicPublishing = false;
      } else {
        // Ensure Agora client role is broadcaster before publishing/enabling mic
        if (
          this.agoraClient &&
          this.agoraClient.connectionState === 'CONNECTED' &&
          this.agoraAppliedClientRole !== 'host'
        ) {
          await this.updateAgoraRole(gen, this.role, null);
        } else {
          await this.ensureAgoraMicPublished(gen);
        }
      }
      this.emit();
      return;
    }

    // Cloudflare SFU
    if (muted) {
      if (this.sfuLocalStream) {
        this.sfuLocalStream.getAudioTracks().forEach((t) => {
          t.enabled = false;
        });
      }
      this.isMicPublishing = false;
    } else {
      if (this.sfuLocalStream && this.sfuLocalStream.getAudioTracks().some((t) => t.readyState === 'live')) {
        this.sfuLocalStream.getAudioTracks().forEach((t) => {
          t.enabled = true;
        });
        this.isMicPublishing = true;
      } else {
        await this.publishCloudflareLocalAudio(gen);
      }
    }
    this.emit();
  }

  public setSpeakerMuted(muted: boolean): void {
    this.isSpeakerMuted = muted;
    if (this.engine === 'AGORA') {
      this.agoraRemoteTracks.forEach((track) => {
        try {
          track.setVolume(muted ? 0 : 100);
          if (!muted && !track.isPlaying) {
            void this.playAgoraRemoteTrack(track);
          }
        } catch {
          // ignore
        }
      });
    } else {
      this.sfuAudioElements.forEach((el) => {
        el.muted = muted;
        el.volume = 1;
        if (!muted && el.paused) {
          void el.play().catch(() => {
            this.autoplayBlocked = true;
            this.emit();
          });
        }
      });
    }
    this.emit();
  }

  /**
   * Unlocks browser/WebView autoplay on user gesture and replays every remote speaker track.
   */
  public unlockAudio(): void {
    this.autoplayBlocked = false;
    if (this.engine === 'AGORA') {
      this.agoraRemoteTracks.forEach((track) => {
        if (!this.isSpeakerMuted) {
          void this.playAgoraRemoteTrack(track);
        }
      });
    } else {
      this.sfuAudioElements.forEach((el) => {
        el.muted = this.isSpeakerMuted;
        el.volume = 1;
        if (!this.isSpeakerMuted) {
          void el.play().catch(() => {
            this.autoplayBlocked = true;
          });
        }
      });
    }
    this.emit();
  }

  /**
   * Explicitly retries acquiring and publishing the microphone after the user
   * grants browser/iframe/device microphone permission.
   */
  public async retryMicrophone(): Promise<void> {
    if (this.role === 'listener') return;
    const gen = this.sessionGen;
    this.micPermissionDenied = false;
    this.isMicMuted = false;
    this.lastError = null;
    this.emit();
    if (this.engine === 'AGORA') {
      await this.ensureAgoraMicPublished(gen);
    } else if (this.engine === 'CLOUDFLARE_SFU') {
      await this.publishCloudflareLocalAudio(gen);
    }
  }

  /**
   * Called by WebSocket handler whenever another speaker publishes a new Cloudflare SFU track
   * so Listeners & co-speakers pull the track within ~150ms instead of waiting for polling.
   */
  public notifyRemoteSfuTrackAvailable(): void {
    if (this.engine !== 'CLOUDFLARE_SFU' || !this.sfuPc || !this.sfuSessionId) return;
    const gen = this.sessionGen;
    void this.syncCloudflareRemoteTracks(gen);
  }

  // ============================================================================
  // GLOBAL GESTURE UNLOCK, NETWORK SWITCH, VISIBILITY, & DEVICE RECOVERY
  // ============================================================================
  private handleGestureUnlock = () => {
    if (this.autoplayBlocked && !this.isSpeakerMuted) {
      this.unlockAudio();
    }
  };

  private handleNetworkRecovery = (forceRestartOnSwitch = false) => {
    const gen = this.sessionGen;
    if (!this.roomId || !this.userId) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    // Fresh network availability always resets backoff budgets so recovery never gets permanently stuck
    this.agoraReconnectAttempts = 0;
    this.sfuReconnectAttempts = 0;

    if (this.engine === 'AGORA') {
      if (this.agoraClient?.connectionState === 'CONNECTED' && !forceRestartOnSwitch) {
        void this.sweepAgoraRemoteUsers(gen);
        void this.flushPendingAgoraRole(gen);
        if (this.role !== 'listener' && !this.isMicMuted && !this.isLocalAgoraTrackLive()) {
          void this.ensureAgoraMicPublished(gen);
        }
      } else {
        this.scheduleAgoraReconnect(gen, true);
      }
    } else if (this.engine === 'CLOUDFLARE_SFU') {
      const ice = this.sfuPc?.iceConnectionState;
      if ((ice === 'connected' || ice === 'completed') && !forceRestartOnSwitch) {
        void this.syncCloudflareRemoteTracks(gen);
      } else {
        void this.reconnectCloudflareSfu(gen);
      }
    }
  };

  private handleWindowOnline = () => {
    this.handleNetworkRecovery(false);
  };

  private handleNetworkConnectionChange = () => {
    const conn: any = typeof navigator !== 'undefined' ? (navigator as any).connection : null;
    const nextType = conn ? `${conn.type || ''}:${conn.effectiveType || ''}` : null;
    const switchedMedium = Boolean(
      this.lastNetworkType && nextType && this.lastNetworkType !== nextType
    );
    this.lastNetworkType = nextType;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    // On Wi-Fi <-> Cellular handoff, verify or recover RTC connection cleanly
    this.handleNetworkRecovery(
      switchedMedium &&
        ((this.engine === 'AGORA' && this.agoraClient?.connectionState !== 'CONNECTED') ||
          (this.engine === 'CLOUDFLARE_SFU' &&
            this.sfuPc?.iceConnectionState !== 'connected' &&
            this.sfuPc?.iceConnectionState !== 'completed'))
    );
  };

  private handleVisibilityChange = () => {
    if (typeof document === 'undefined' || document.visibilityState !== 'visible') return;
    const gen = this.sessionGen;
    if (!this.roomId || !this.userId) return;
    // Re-apply native communication audio mode & verify subscriptions/mic after returning from background
    if (this.nativeAudioOwnerId) {
      void setNativeLiveAudioMode(true, this.nativeAudioOwnerId);
    }
    this.handleNetworkRecovery(false);
    if (!this.isSpeakerMuted) {
      this.unlockAudio();
    }
    if (this.engine === 'AGORA' && gen === this.sessionGen && this.role !== 'listener' && !this.isMicMuted) {
      if (!this.isLocalAgoraTrackLive()) {
        void this.ensureAgoraMicPublished(gen);
      }
    }
  };

  private handleAudioDeviceChange = () => {
    const gen = this.sessionGen;
    if (!this.roomId || !this.userId) return;
    if (this.engine === 'AGORA') {
      if (!this.isSpeakerMuted) {
        this.agoraRemoteTracks.forEach((track) => {
          if (!track.isPlaying) {
            this.playAgoraRemoteTrack(track);
          }
        });
      }
      if (this.role !== 'listener' && !this.isMicMuted && !this.isLocalAgoraTrackLive()) {
        void this.ensureAgoraMicPublished(gen);
      }
    } else if (this.engine === 'CLOUDFLARE_SFU') {
      if (
        this.role !== 'listener' &&
        !this.isMicMuted &&
        (!this.sfuLocalStream || !this.sfuLocalStream.getAudioTracks().some((t) => t.readyState === 'live'))
      ) {
        void this.publishCloudflareLocalAudio(gen);
      }
    }
  };

  private bindGlobalListeners() {
    if (typeof window === 'undefined') return;
    if (!this.gestureUnlockBound) {
      this.gestureUnlockBound = true;
      window.addEventListener('pointerdown', this.handleGestureUnlock, { passive: true });
      window.addEventListener('keydown', this.handleGestureUnlock, { passive: true });
    }
    if (!this.onlineListenerBound) {
      this.onlineListenerBound = true;
      window.addEventListener('online', this.handleWindowOnline);
    }
    if (!this.visibilityListenerBound && typeof document !== 'undefined') {
      this.visibilityListenerBound = true;
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
    const conn: any = typeof navigator !== 'undefined' ? (navigator as any).connection : null;
    if (!this.networkChangeListenerBound && conn && typeof conn.addEventListener === 'function') {
      this.networkChangeListenerBound = true;
      this.lastNetworkType = `${conn.type || ''}:${conn.effectiveType || ''}`;
      conn.addEventListener('change', this.handleNetworkConnectionChange);
    }
    if (
      !this.deviceChangeListenerBound &&
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.addEventListener === 'function'
    ) {
      this.deviceChangeListenerBound = true;
      navigator.mediaDevices.addEventListener('devicechange', this.handleAudioDeviceChange);
    }
  }

  private unbindGlobalListeners() {
    if (typeof window === 'undefined') return;
    if (this.gestureUnlockBound) {
      this.gestureUnlockBound = false;
      window.removeEventListener('pointerdown', this.handleGestureUnlock);
      window.removeEventListener('keydown', this.handleGestureUnlock);
    }
    if (this.onlineListenerBound) {
      this.onlineListenerBound = false;
      window.removeEventListener('online', this.handleWindowOnline);
    }
    if (this.visibilityListenerBound && typeof document !== 'undefined') {
      this.visibilityListenerBound = false;
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
    const conn: any = typeof navigator !== 'undefined' ? (navigator as any).connection : null;
    if (this.networkChangeListenerBound && conn && typeof conn.removeEventListener === 'function') {
      this.networkChangeListenerBound = false;
      conn.removeEventListener('change', this.handleNetworkConnectionChange);
    }
    if (
      this.deviceChangeListenerBound &&
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.removeEventListener === 'function'
    ) {
      this.deviceChangeListenerBound = false;
      navigator.mediaDevices.removeEventListener('devicechange', this.handleAudioDeviceChange);
    }
  }

  // ============================================================================
  // AGORA RTC ENGINE (PRIMARY)
  // ============================================================================
  private async connectAgora(gen: number, creds: PartyRtcCredentials): Promise<boolean> {
    if (!creds.appId || creds.configured === false) {
      this.connectionState = 'error';
      this.lastError = 'Agora RTC credentials are not configured on the server.';
      this.emit();
      return false;
    }

    const client = AgoraRTC.createClient({ mode: 'live', codec: 'vp8' });
    this.agoraClient = client;
    this.agoraAppliedClientRole = null;

    AgoraRTC.onAudioAutoplayFailed = () => {
      if (gen !== this.sessionGen) return;
      this.autoplayBlocked = true;
      this.emit();
    };

    // Register ALL events BEFORE client.join() so zero remote publications are missed
    client.on('user-published', (user, mediaType) => {
      if (gen !== this.sessionGen || this.agoraClient !== client) return;
      if (mediaType === 'audio') {
        void this.subscribeAgoraUser(gen, client, user);
      }
    });

    client.on('user-joined', (user) => {
      if (gen !== this.sessionGen || this.agoraClient !== client) return;
      if (user.hasAudio) {
        void this.subscribeAgoraUser(gen, client, user);
      }
    });

    client.on('user-unpublished', (user, mediaType) => {
      if (gen !== this.sessionGen || this.agoraClient !== client) return;
      if (mediaType === 'audio') {
        const key = String(user.uid);
        const track = this.agoraRemoteTracks.get(key);
        if (track) {
          try {
            track.stop();
          } catch {
            // ignore
          }
          this.agoraRemoteTracks.delete(key);
        }
        this.speakingLevels[key] = 0;
        this.emit();
      }
    });

    client.on('user-left', (user) => {
      if (gen !== this.sessionGen || this.agoraClient !== client) return;
      const key = String(user.uid);
      const track = this.agoraRemoteTracks.get(key);
      if (track) {
        try {
          track.stop();
        } catch {
          // ignore
        }
        this.agoraRemoteTracks.delete(key);
      }
      delete this.speakingLevels[key];
      this.emit();
    });

    client.on('connection-state-change', (curState, prevState, reason) => {
      if (gen !== this.sessionGen || this.agoraClient !== client) return;
      if (curState === 'CONNECTED') {
        this.connectionState = 'connected';
        this.agoraReconnectAttempts = 0;
        this.lastError = null;
        if (prevState === 'RECONNECTING') {
          void this.sweepAgoraRemoteUsers(gen);
          void this.flushPendingAgoraRole(gen).then(() => {
            if (gen === this.sessionGen && this.role !== 'listener' && !this.isMicMuted) {
              void this.ensureAgoraMicPublished(gen);
            }
          });
        } else if (this.pendingAgoraRoleUpdate) {
          void this.flushPendingAgoraRole(gen);
        }
        this.emit();
      } else if (curState === 'RECONNECTING') {
        this.connectionState = 'reconnecting';
        this.emit();
      } else if (curState === 'DISCONNECTED' && reason !== 'LEAVE') {
        this.connectionState = 'reconnecting';
        this.emit();
        this.scheduleAgoraReconnect(gen);
      }
    });

    client.on('token-privilege-will-expire', () => {
      if (gen !== this.sessionGen || this.agoraClient !== client) return;
      void this.renewAgoraToken(gen, client);
    });

    client.on('token-privilege-did-expire', () => {
      if (gen !== this.sessionGen || this.agoraClient !== client) return;
      void this.renewAgoraToken(gen, client);
    });

    client.on('network-quality', (stats) => {
      if (gen !== this.sessionGen || this.agoraClient !== client) return;
      const worst = Math.max(Number(stats.uplinkNetworkQuality || 0), Number(stats.downlinkNetworkQuality || 0));
      const nextQuality: PartyNetworkQuality =
        worst === 0 ? 'unknown' : worst <= 2 ? 'good' : worst <= 3 ? 'fair' : 'poor';
      if (this.networkQuality !== nextQuality) {
        this.networkQuality = nextQuality;
        this.emit();
      }
    });

    try {
      client.enableAudioVolumeIndicator();
      client.on('volume-indicator', (volumes) => {
        if (gen !== this.sessionGen || this.agoraClient !== client) return;
        let changed = false;
        const activeUids = new Set<string>();
        const localUidStr = String(creds.uid);
        for (const v of volumes) {
          const rawUid = String(v.uid);
          const isLocal =
            v.uid === 0 ||
            rawUid === '0' ||
            rawUid === localUidStr ||
            Boolean(this.userId && rawUid === this.userId);
          const key = isLocal && this.userId ? this.userId : rawUid;
          activeUids.add(key);
          const lvl =
            isLocal && (this.isMicMuted || this.role === 'listener')
              ? 0
              : Math.round(Math.max(0, Math.min(100, v.level)));
          if (this.speakingLevels[key] !== lvl) {
            this.speakingLevels[key] = lvl;
            changed = true;
          }
          if (isLocal && this.userId && this.role !== 'listener' && !this.isMicMuted) {
            this.onLocalSpeakingLevel?.(lvl);
          }
        }
        for (const existingKey of Object.keys(this.speakingLevels)) {
          if (!activeUids.has(existingKey) && this.speakingLevels[existingKey] !== 0) {
            this.speakingLevels[existingKey] = 0;
            changed = true;
            if (existingKey === this.userId) {
              this.onLocalSpeakingLevel?.(0);
            }
          }
        }
        if (changed) this.emit();
      });

      // Lightweight local Agora track volume poll fallback (covers WebViews where volume-indicator omits local uid 0)
      if (this.agoraLocalVolumeTimer) clearInterval(this.agoraLocalVolumeTimer);
      this.agoraLocalVolumeTimer = setInterval(() => {
        if (gen !== this.sessionGen || this.agoraClient !== client || !this.userId) return;
        if (this.role === 'listener' || this.isMicMuted || !this.agoraLocalTrack) {
          if ((this.speakingLevels[this.userId] || 0) !== 0) {
            this.speakingLevels[this.userId] = 0;
            this.onLocalSpeakingLevel?.(0);
            this.emit();
          }
          return;
        }
        try {
          const raw = Number(this.agoraLocalTrack.getVolumeLevel?.() || 0);
          const scaled = Math.round(Math.max(0, Math.min(100, raw * 120)));
          // Clean noise-gate floor so idle room hiss never triggers speaking waves or WS chatter
          const trackLvl = scaled <= 5 ? 0 : scaled;
          if (
            trackLvl > (this.speakingLevels[this.userId] || 0) ||
            (trackLvl === 0 && (this.speakingLevels[this.userId] || 0) > 0)
          ) {
            this.speakingLevels[this.userId] = trackLvl;
            this.onLocalSpeakingLevel?.(trackLvl);
            this.emit();
          }
        } catch {
          // Non-fatal
        }
      }, 180);
    } catch {
      // Non-fatal
    }

    try {
      const canPublish = this.role !== 'listener' && creds.canPublish;
      if (canPublish) {
        await client.setClientRole('host');
        this.agoraAppliedClientRole = 'host';
      } else {
        // AUDIENCE_LEVEL_ULTRA_LOW_LATENCY (2) guarantees real-time <300ms direct RTC audio for Listeners
        await client.setClientRole('audience', { level: 2 });
        this.agoraAppliedClientRole = 'audience';
      }
      if (gen !== this.sessionGen) return false;

      await client.join(
        creds.appId,
        creds.channelName,
        creds.token || null,
        creds.uid
      );
      if (gen !== this.sessionGen) {
        await client.leave().catch(() => {});
        return false;
      }

      this.connectionState = 'connected';
      this.agoraReconnectAttempts = 0;
      this.lastError = null;
      this.emit();

      // Immediate remote audio sweep (critical for Listeners & speakers joining an active 8-10 user room)
      await this.sweepAgoraRemoteUsers(gen);

      // Flush any role change that arrived while client.join() was in flight!
      await this.flushPendingAgoraRole(gen);

      // Publish microphone ONLY if authorized speaker & not muted
      if (this.role !== 'listener' && !this.isMicMuted) {
        if (this.agoraAppliedClientRole !== 'host') {
          await this.updateAgoraRole(gen, this.role, null);
        } else {
          await this.ensureAgoraMicPublished(gen);
        }
      }

      // Defensive staggered sweeps + continuous 2.5s health watchdog so 100% of active speakers
      // are subscribed and playing even under high 8-10+ participant join/seat churn
      this.agoraSweepTimers.push(
        setTimeout(() => {
          if (gen === this.sessionGen) void this.sweepAgoraRemoteUsers(gen);
        }, 450),
        setTimeout(() => {
          if (gen === this.sessionGen) void this.sweepAgoraRemoteUsers(gen);
        }, 1400)
      );
      this.startAgoraHealthWatchdog(gen, client);

      return true;
    } catch (err: any) {
      if (gen !== this.sessionGen) return false;
      this.connectionState = 'reconnecting';
      this.lastError = err?.message || 'Connecting to Agora voice channel...';
      this.emit();
      this.scheduleAgoraReconnect(gen);
      return false;
    }
  }

  private startAgoraHealthWatchdog(gen: number, client: IAgoraRTCClient) {
    if (this.agoraHealthWatchdogTimer) {
      clearInterval(this.agoraHealthWatchdogTimer);
      this.agoraHealthWatchdogTimer = null;
    }
    this.agoraHealthWatchdogTimer = setInterval(() => {
      if (gen !== this.sessionGen || this.agoraClient !== client) return;
      if (client.connectionState !== 'CONNECTED') return;

      // 1. Verify every remote user with audio is subscribed & playing
      void this.sweepAgoraRemoteUsers(gen);

      // 2. Prune orphaned remote tracks for users no longer in client.remoteUsers
      const activeRemoteKeys = new Set<string>(
        (client.remoteUsers || []).filter((u) => u.hasAudio).map((u) => String(u.uid))
      );
      let pruned = false;
      for (const [uidKey, track] of Array.from(this.agoraRemoteTracks.entries())) {
        if (!activeRemoteKeys.has(uidKey)) {
          try {
            track.stop();
          } catch {
            // ignore
          }
          this.agoraRemoteTracks.delete(uidKey);
          delete this.speakingLevels[uidKey];
          pruned = true;
        } else if (!this.isSpeakerMuted && !track.isPlaying) {
          this.playAgoraRemoteTrack(track);
        }
      }
      if (pruned) this.emit();

      // 3. Verify speaker role & live mic publication (self-heals dead tracks & dropped roles)
      if (this.pendingAgoraRoleUpdate) {
        void this.flushPendingAgoraRole(gen);
      } else if (this.role !== 'listener' && !this.isMicMuted && !this.micPermissionDenied) {
        if (this.agoraAppliedClientRole !== 'host') {
          void this.updateAgoraRole(gen, this.role, null);
        } else if (
          !this.agoraMicPublishPromise &&
          (!this.isLocalAgoraTrackLive() ||
            !this.agoraLocalTrack ||
            !client.localTracks.includes(this.agoraLocalTrack))
        ) {
          void this.ensureAgoraMicPublished(gen);
        }
      }
    }, AGORA_HEALTH_SWEEP_MS);
  }

  private async flushPendingAgoraRole(gen: number): Promise<void> {
    if (!this.pendingAgoraRoleUpdate) return;
    const pending = this.pendingAgoraRoleUpdate;
    this.pendingAgoraRoleUpdate = null;
    await this.updateAgoraRole(gen, pending.role, pending.creds);
  }

  private async subscribeAgoraUser(gen: number, client: IAgoraRTCClient, user: any): Promise<void> {
    if (!user || user.uid === undefined || user.uid === null) return;
    const key = String(user.uid);
    if (this.agoraInFlightSubs.has(key)) return;
    this.agoraInFlightSubs.add(key);

    try {
      if (gen !== this.sessionGen || this.agoraClient !== client || client.connectionState !== 'CONNECTED') {
        return;
      }
      if (!user.audioTrack) {
        await client.subscribe(user, 'audio');
      }
      if (gen !== this.sessionGen || this.agoraClient !== client || client.connectionState !== 'CONNECTED') {
        try {
          user.audioTrack?.stop();
        } catch {
          // ignore
        }
        return;
      }
      const track: IRemoteAudioTrack | undefined = user.audioTrack;
      if (!track) return;

      const prev = this.agoraRemoteTracks.get(key);
      if (prev && prev !== track) {
        try {
          prev.stop();
        } catch {
          // ignore
        }
      }
      this.agoraRemoteTracks.set(key, track);
      track.setVolume(this.isSpeakerMuted ? 0 : 100);
      if (!this.isSpeakerMuted) {
        this.playAgoraRemoteTrack(track);
      }
      this.emit();
    } catch {
      // Retry will be picked up cleanly by the 2.5s health watchdog
    } finally {
      this.agoraInFlightSubs.delete(key);
    }
  }

  private playAgoraRemoteTrack(track: IRemoteAudioTrack) {
    try {
      if (track.isPlaying) return;
      const res: any = track.play();
      if (res && typeof res.then === 'function') {
        res
          .then(() => {
            if (this.autoplayBlocked) {
              this.autoplayBlocked = false;
              this.emit();
            }
          })
          .catch(() => {
            this.autoplayBlocked = true;
            this.emit();
          });
      }
    } catch {
      this.autoplayBlocked = true;
      this.emit();
    }
  }

  private async sweepAgoraRemoteUsers(gen: number): Promise<void> {
    const client = this.agoraClient;
    if (gen !== this.sessionGen || !client || client.connectionState !== 'CONNECTED') return;
    const tasks: Promise<void>[] = [];
    for (const remoteUser of client.remoteUsers || []) {
      if (!remoteUser.hasAudio) continue;
      const key = String(remoteUser.uid);
      const existingTrack = this.agoraRemoteTracks.get(key);
      if (existingTrack && existingTrack === remoteUser.audioTrack) {
        if (!this.isSpeakerMuted && !existingTrack.isPlaying) {
          this.playAgoraRemoteTrack(existingTrack);
        }
        continue;
      }
      tasks.push(this.subscribeAgoraUser(gen, client, remoteUser));
    }
    if (tasks.length > 0) {
      await Promise.allSettled(tasks);
    }
  }

  private async ensureAgoraMicPublished(gen: number): Promise<void> {
    if (this.agoraMicPublishPromise) {
      await this.agoraMicPublishPromise;
      if (gen !== this.sessionGen || this.role === 'listener') return;
      if (
        this.agoraLocalTrack &&
        this.isLocalAgoraTrackLive() &&
        this.agoraClient?.localTracks.includes(this.agoraLocalTrack)
      ) {
        await this.agoraLocalTrack.setEnabled(!this.isMicMuted).catch(() => {});
        this.isMicPublishing = !this.isMicMuted;
        this.emit();
        return;
      }
    }

    const run = (async () => {
      const client = this.agoraClient;
      if (gen !== this.sessionGen || !client || client.connectionState !== 'CONNECTED') return;
      if (this.role === 'listener') return;

      try {
        await ensureNativeMediaPermissions({ audio: true, video: false }).catch(() => {});
        if (gen !== this.sessionGen || this.isListenerRole()) return;

        // If existing track died (Android call/focus loss/Bluetooth disconnect), clean it up so unmute NEVER gets stuck
        if (this.agoraLocalTrack && !this.isLocalAgoraTrackLive()) {
          const deadTrack = this.agoraLocalTrack;
          this.agoraLocalTrack = null;
          if (client.localTracks.includes(deadTrack)) {
            await client.unpublish([deadTrack]).catch(() => {});
          }
          try {
            deadTrack.stop();
            deadTrack.close();
          } catch {
            // ignore
          }
        }

        if (!this.agoraLocalTrack) {
          // Pre-check browser microphone permission so we never trigger Agora PERMISSION_DENIED errors when blocked
          const denied = await isBrowserMicExplicitlyDenied();
          if (gen !== this.sessionGen || this.isListenerRole()) return;
          if (denied) {
            this.micPermissionDenied = true;
            this.isMicMuted = true;
            this.isMicPublishing = false;
            this.lastError = 'Microphone permission denied. Allow mic access to speak.';
            this.emit();
            return;
          }

          const useLowBandwidthSpeech =
            isLowBandwidthNetwork() || this.networkQuality === 'poor';
          const speechEncoderProfile = useLowBandwidthSpeech
            ? 'speech_low_quality'
            : 'speech_standard';

          let createdTrack: ILocalAudioTrack;
          try {
            createdTrack = await AgoraRTC.createMicrophoneAudioTrack({
              encoderConfig: speechEncoderProfile,
              AEC: true,
              ANS: true,
              AGC: true,
            });
          } catch (firstErr: any) {
            if (isMicPermissionError(firstErr)) throw firstErr;
            try {
              createdTrack = await AgoraRTC.createMicrophoneAudioTrack({
                encoderConfig: 'speech_low_quality',
                AEC: true,
                ANS: true,
                AGC: true,
              });
            } catch (secondErr: any) {
              if (isMicPermissionError(secondErr)) throw secondErr;
              createdTrack = await AgoraRTC.createMicrophoneAudioTrack();
            }
          }

          if (gen !== this.sessionGen || this.isListenerRole()) {
            try {
              createdTrack.stop();
              createdTrack.close();
            } catch {
              // ignore
            }
            return;
          }

          // Attach track-ended self-healing listener (recovers microphone automatically if OS kills capture)
          try {
            const mst = createdTrack.getMediaStreamTrack?.();
            if (mst) {
              mst.addEventListener('ended', () => {
                if (gen === this.sessionGen && this.agoraLocalTrack === createdTrack) {
                  this.isMicPublishing = false;
                  if (this.role !== 'listener' && !this.isMicMuted) {
                    setTimeout(() => {
                      if (gen === this.sessionGen && this.role !== 'listener' && !this.isMicMuted) {
                        void this.ensureAgoraMicPublished(gen);
                      }
                    }, 500);
                  }
                }
              });
            }
          } catch {
            // ignore
          }

          this.agoraLocalTrack = createdTrack;
        }

        // Defensively unpublish & close any stale duplicate local audio tracks on this client
        const staleTracks = client.localTracks.filter((t) => t !== this.agoraLocalTrack);
        if (staleTracks.length > 0) {
          await client.unpublish(staleTracks).catch(() => {});
          for (const st of staleTracks) {
            try {
              st.stop();
              st.close();
            } catch {
              // ignore
            }
          }
        }

        this.micPermissionDenied = false;
        this.agoraLocalTrack.setVolume(100);
        await this.agoraLocalTrack.setEnabled(!this.isMicMuted);

        const alreadyPublished = client.localTracks.includes(this.agoraLocalTrack);
        if (!alreadyPublished) {
          await client.publish([this.agoraLocalTrack]);
        }
        this.isMicPublishing = !this.isMicMuted;
        this.lastError = null;
        this.emit();
      } catch (err: any) {
        if (gen !== this.sessionGen) return;
        const msg = String(err?.message || err || '');
        if (isMicPermissionError(err)) {
          this.micPermissionDenied = true;
          this.isMicMuted = true;
          this.lastError = 'Microphone permission denied. Allow mic access to speak.';
        } else {
          this.lastError = `Microphone error: ${msg || 'Unable to publish audio'}`;
        }
        this.isMicPublishing = false;
        this.emit();
      }
    })();

    this.agoraMicPublishPromise = run;
    try {
      await run;
    } finally {
      if (this.agoraMicPublishPromise === run) {
        this.agoraMicPublishPromise = null;
      }
    }
  }

  private async unpublishAgoraMic(): Promise<void> {
    if (this.agoraMicPublishPromise) {
      await this.agoraMicPublishPromise.catch(() => {});
    }
    const client = this.agoraClient;
    const track = this.agoraLocalTrack;
    this.agoraLocalTrack = null;
    this.isMicPublishing = false;
    const tracksToClose = new Set<any>();
    if (track) tracksToClose.add(track);
    if (client && Array.isArray(client.localTracks)) {
      for (const t of client.localTracks) tracksToClose.add(t);
    }
    if (tracksToClose.size > 0) {
      const list = Array.from(tracksToClose);
      if (client && client.connectionState === 'CONNECTED') {
        try {
          await client.unpublish(list);
        } catch {
          // ignore
        }
      }
      for (const t of list) {
        try {
          t.stop();
          t.close();
        } catch {
          // ignore
        }
      }
    }
  }

  private async updateAgoraRole(
    gen: number,
    nextRole: PartyParticipantRole,
    freshCreds: PartyRtcCredentials | null
  ): Promise<void> {
    const client = this.agoraClient;
    if (gen !== this.sessionGen) return;
    if (!client || client.connectionState !== 'CONNECTED') {
      // Queue instead of dropping so role upgrade takes effect the instant Agora reaches CONNECTED
      this.pendingAgoraRoleUpdate = { role: nextRole, creds: freshCreds };
      return;
    }

    if (nextRole === 'listener') {
      await this.unpublishAgoraMic();
      if (this.agoraAppliedClientRole !== 'audience') {
        try {
          await client.setClientRole('audience', { level: 2 });
          this.agoraAppliedClientRole = 'audience';
        } catch {
          // ignore
        }
      }
      this.emit();
      return;
    }

    // Upgrading to seated speaker: renew token with server-authoritative broadcaster grant FIRST
    try {
      const needsRoleSwitch = this.agoraAppliedClientRole !== 'host';
      if (needsRoleSwitch || freshCreds?.token) {
        let creds = freshCreds;
        if (!creds && this.roomId && this.userId) {
          creds = await partyRoomService.fetchRtcCredentials(this.roomId, this.userId);
        }
        if (gen !== this.sessionGen || this.agoraClient !== client) return;
        if (creds?.token) {
          await client.renewToken(creds.token);
        }
        if (needsRoleSwitch) {
          await client.setClientRole('host');
          this.agoraAppliedClientRole = 'host';
        }
      }
      if (!this.isMicMuted) {
        await this.ensureAgoraMicPublished(gen);
      } else if (this.agoraLocalTrack) {
        await this.agoraLocalTrack.setEnabled(false).catch(() => {});
        this.isMicPublishing = false;
      }
      this.emit();
    } catch (err: any) {
      if (gen !== this.sessionGen) return;
      this.lastError = err?.message || 'Could not enable speaker microphone.';
      this.emit();
    }
  }

  private async renewAgoraToken(gen: number, client: IAgoraRTCClient): Promise<void> {
    if (this.agoraRenewing || !this.roomId || !this.userId) return;
    this.agoraRenewing = true;
    try {
      const creds = await partyRoomService.fetchRtcCredentials(this.roomId, this.userId);
      if (gen === this.sessionGen && this.agoraClient === client && creds.token) {
        await client.renewToken(creds.token);
      }
    } catch {
      // non-fatal
    } finally {
      this.agoraRenewing = false;
    }
  }

  private scheduleAgoraReconnect(gen: number, immediate = false) {
    if (gen !== this.sessionGen || this.agoraReconnectTimer) return;
    if (this.agoraReconnectAttempts >= AGORA_MAX_RECONNECT_ATTEMPTS) {
      this.connectionState = 'error';
      this.lastError = 'Voice connection lost. Tap Reconnect to retry.';
      this.emit();
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    this.agoraReconnectAttempts += 1;
    const baseDelay = immediate
      ? 250
      : Math.min(8000, 600 * Math.pow(1.65, this.agoraReconnectAttempts - 1));
    const jitter = Math.floor(Math.random() * 250);
    const delayMs = baseDelay + jitter;

    this.agoraReconnectTimer = setTimeout(async () => {
      this.agoraReconnectTimer = null;
      if (gen !== this.sessionGen || !this.roomId || !this.userId) return;
      if (this.agoraClient?.connectionState === 'CONNECTED') return;
      try {
        const creds = await partyRoomService.fetchRtcCredentials(this.roomId, this.userId);
        if (gen !== this.sessionGen) return;
        await this.teardownAgora();
        const ok = await this.connectAgora(gen, creds);
        if (!ok && gen === this.sessionGen) {
          this.scheduleAgoraReconnect(gen);
        }
      } catch {
        this.scheduleAgoraReconnect(gen);
      }
    }, delayMs);
  }

  private async teardownAgora(): Promise<void> {
    this.agoraSweepTimers.forEach((t) => clearTimeout(t));
    this.agoraSweepTimers = [];
    if (this.agoraHealthWatchdogTimer) {
      clearInterval(this.agoraHealthWatchdogTimer);
      this.agoraHealthWatchdogTimer = null;
    }
    if (this.agoraLocalVolumeTimer) {
      clearInterval(this.agoraLocalVolumeTimer);
      this.agoraLocalVolumeTimer = null;
    }
    if (this.agoraReconnectTimer) {
      clearTimeout(this.agoraReconnectTimer);
      this.agoraReconnectTimer = null;
    }
    this.agoraInFlightSubs.clear();
    this.agoraAppliedClientRole = null;

    this.agoraRemoteTracks.forEach((t) => {
      try {
        t.stop();
      } catch {
        // ignore
      }
    });
    this.agoraRemoteTracks.clear();

    await this.unpublishAgoraMic();

    const client = this.agoraClient;
    this.agoraClient = null;
    if (client) {
      try {
        client.removeAllListeners();
        if (client.connectionState !== 'DISCONNECTED') {
          await client.leave();
        }
      } catch {
        // ignore
      }
    }
  }

  // ============================================================================
  // CLOUDFLARE REALTIME SFU ENGINE (INTEGRATED FALLBACK)
  // ============================================================================
  private enqueueSfuNegotiation<T>(gen: number, task: () => Promise<T>): Promise<T | undefined> {
    const next = this.sfuNegotiationQueue.then(async () => {
      if (gen !== this.sessionGen) return undefined;
      return task();
    });
    this.sfuNegotiationQueue = next.catch(() => undefined);
    return next;
  }

  private async sfuApiHeaders(): Promise<Record<string, string>> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (this.sfuSessionToken) headers['X-RTC-Session-Token'] = this.sfuSessionToken;
    return headers;
  }

  private async connectCloudflareSfu(
    gen: number,
    creds: PartyRtcCredentials,
    isReconnect: boolean
  ): Promise<boolean> {
    if (typeof RTCPeerConnection === 'undefined') {
      this.connectionState = 'error';
      this.lastError = 'WebRTC is not supported in this browser.';
      this.emit();
      return false;
    }

    if (!isReconnect) {
      this.sfuReconnectAttempts = 0;
      this.sfuIceTransportPolicy = 'all';
    }

    try {
      const bootstrapResp = await apiFetch('/api/rtc/cloudflare/bootstrap', {
        method: 'POST',
        headers: await this.sfuApiHeaders(),
        timeoutMs: 9000,
        body: JSON.stringify({
          roomId: creds.roomId,
          userId: creds.uid,
          userName: this.userName,
          role: creds.role,
          roomKind: 'party',
        }),
      });
      const bootstrapData = await bootstrapResp.json().catch(() => ({}));
      if (gen !== this.sessionGen) return false;

      if (!bootstrapResp.ok || !bootstrapData.success || !bootstrapData.sessionId) {
        throw new Error(bootstrapData?.error || 'Could not start Cloudflare SFU session.');
      }

      this.sfuSessionId = String(bootstrapData.sessionId);
      this.sfuSessionToken = String(bootstrapData.rtcSessionToken || creds.rtcSessionToken || '');
      const iceServers: RTCIceServer[] =
        Array.isArray(bootstrapData.iceServers) && bootstrapData.iceServers.length > 0
          ? bootstrapData.iceServers
          : creds.iceServers || [{ urls: 'stun:stun.cloudflare.com:3478' }];

      const hasTurn = iceServers.some((s) => {
        const u = Array.isArray(s.urls) ? s.urls : [s.urls];
        return u.some((x) => typeof x === 'string' && /^turns?:/i.test(x));
      });
      const iceTransportPolicy: RTCIceTransportPolicy =
        this.sfuIceTransportPolicy === 'relay' && hasTurn ? 'relay' : 'all';

      const pc = new RTCPeerConnection({
        iceServers,
        bundlePolicy: 'max-bundle',
        iceTransportPolicy,
      });
      this.sfuPc = pc;

      pc.ontrack = (event) => {
        if (gen !== this.sessionGen || this.sfuPc !== pc) return;
        const track = event.track;
        if (track.kind !== 'audio') return;
        const mid = event.transceiver?.mid || '';
        const meta = mid ? this.sfuMidToMeta.get(mid) : undefined;
        const key = meta ? `${meta.sessionId}:${meta.trackName}` : track.id;
        const remoteUid = meta?.userId || key;
        this.sfuRemoteUserIds.add(remoteUid);
        this.attachSfuRemoteAudioTrack(key, remoteUid, track);
        track.onended = () => {
          this.removeSfuRemoteAudioElement(key, remoteUid);
        };
        this.emit();
      };

      pc.oniceconnectionstatechange = () => {
        if (gen !== this.sessionGen || this.sfuPc !== pc) return;
        const st = pc.iceConnectionState;
        if (st === 'connected' || st === 'completed') {
          if (this.sfuIceRetryTimer) {
            clearTimeout(this.sfuIceRetryTimer);
            this.sfuIceRetryTimer = null;
          }
          this.connectionState = 'connected';
          this.sfuReconnectAttempts = 0;
          this.networkQuality = 'good';
          this.lastError = null;
          this.emit();
        } else if (st === 'disconnected') {
          this.connectionState = 'reconnecting';
          this.networkQuality = 'poor';
          this.emit();
          if (!this.sfuIceRetryTimer) {
            this.sfuIceRetryTimer = setTimeout(() => {
              this.sfuIceRetryTimer = null;
              if (gen === this.sessionGen && this.sfuPc === pc && pc.iceConnectionState !== 'connected') {
                void this.reconnectCloudflareSfu(gen);
              }
            }, 4000);
          }
        } else if (st === 'failed') {
          this.connectionState = 'reconnecting';
          this.networkQuality = 'poor';
          this.emit();
          void this.reconnectCloudflareSfu(gen);
        }
      };

      // Publish local audio ONLY if Host or seated Guest
      const canPublish = this.role !== 'listener' && bootstrapData.role !== 'audience';
      if (canPublish && !this.isMicMuted) {
        await this.publishCloudflareLocalAudio(gen);
      }

      // Immediately pull any existing active speaker tracks returned by /bootstrap
      const initialTracks: CloudflarePublishedTrackRecord[] = Array.isArray(bootstrapData.tracks)
        ? bootstrapData.tracks
        : [];
      if (initialTracks.length > 0) {
        await this.pullCloudflareRemoteTracks(gen, initialTracks);
      }

      if (gen !== this.sessionGen) return false;

      // Start periodic safety discovery & native speaking level polling
      this.startCloudflareLoops(gen);

      // If Listener joined an empty room with 0 remote tracks yet, enter ready connected standby
      const hasAnyTrack =
        Boolean(this.sfuLocalStream) ||
        initialTracks.some((t) => t.sessionId !== this.sfuSessionId);
      if (!hasAnyTrack || pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
        this.connectionState = 'connected';
        this.emit();
      }
      return true;
    } catch (err: any) {
      if (gen !== this.sessionGen) return false;
      this.connectionState = 'error';
      this.lastError = err?.message || 'Cloudflare SFU connection failed.';
      this.emit();
      return false;
    }
  }

  private async publishCloudflareLocalAudio(gen: number): Promise<void> {
    if (this.role === 'listener') return;
    await ensureNativeMediaPermissions({ audio: true, video: false }).catch(() => {});
    if (gen !== this.sessionGen) return;

    const denied = await isBrowserMicExplicitlyDenied();
    if (gen !== this.sessionGen || this.isListenerRole()) return;
    if (denied) {
      this.micPermissionDenied = true;
      this.isMicMuted = true;
      this.isMicPublishing = false;
      this.lastError = 'Microphone permission denied. Allow mic access to speak.';
      this.emit();
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: { ideal: 1 },
          sampleRate: { ideal: isLowBandwidthNetwork() ? 16000 : 24000 },
        },
        video: false,
      });
    } catch (primaryErr: any) {
      if (isMicPermissionError(primaryErr)) {
        if (gen !== this.sessionGen) return;
        this.micPermissionDenied = true;
        this.isMicMuted = true;
        this.lastError = 'Microphone permission denied. Allow mic access to speak.';
        this.isMicPublishing = false;
        this.emit();
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
      } catch (err: any) {
        if (gen !== this.sessionGen) return;
        this.micPermissionDenied = isMicPermissionError(err);
        if (this.micPermissionDenied) {
          this.isMicMuted = true;
        }
        this.lastError = this.micPermissionDenied
          ? 'Microphone permission denied. Allow mic access to speak.'
          : 'Could not access microphone.';
        this.isMicPublishing = false;
        this.emit();
        return;
      }
    }

    if (gen !== this.sessionGen || this.isListenerRole()) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    this.stopCloudflareLocalStream();
    this.sfuLocalStream = stream;
    this.micPermissionDenied = false;
    const audioTrack = stream.getAudioTracks()[0];
    if (!audioTrack) return;
    audioTrack.enabled = !this.isMicMuted;

    await this.enqueueSfuNegotiation(gen, async () => {
      const pc = this.sfuPc;
      const sessionId = this.sfuSessionId;
      if (!pc || !sessionId || gen !== this.sessionGen) return;

      const lowBw = isLowBandwidthNetwork() || this.networkQuality === 'poor';
      const transceiver = pc.addTransceiver(audioTrack, { direction: 'sendonly' });
      const offer = await pc.createOffer();
      const tunedOffer: RTCSessionDescriptionInit = {
        type: offer.type,
        sdp: optimizeVoiceOpusSdp(offer.sdp, lowBw),
      };
      await pc.setLocalDescription(tunedOffer);
      await waitForIceGathering(pc, lowBw ? 1400 : 900);
      if (gen !== this.sessionGen || this.sfuPc !== pc) return;

      const trackName = `party_audio_${this.userId}_${Date.now().toString(36)}`;
      const resp = await apiFetch(`/api/rtc/cloudflare/sessions/${encodeURIComponent(sessionId)}/tracks`, {
        method: 'POST',
        headers: await this.sfuApiHeaders(),
        timeoutMs: 9000,
        body: JSON.stringify({
          rtcSessionToken: this.sfuSessionToken,
          sessionDescription: pc.localDescription,
          tracks: [
            {
              location: 'local',
              mid: transceiver.mid,
              trackName,
              kind: 'audio',
            },
          ],
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (gen !== this.sessionGen || this.sfuPc !== pc) return;
      if (!resp.ok || !data.sessionDescription) {
        throw new Error(data?.error || 'Failed to publish audio track to Cloudflare SFU.');
      }

      await pc.setRemoteDescription(new RTCSessionDescription(data.sessionDescription));
      this.isMicPublishing = !this.isMicMuted;
      this.onSfuTrackPublished?.(sessionId, trackName);
      this.emit();
    });
  }

  private async syncCloudflareRemoteTracks(gen: number): Promise<void> {
    if (gen !== this.sessionGen || !this.roomId || !this.sfuSessionId || !this.sfuSessionToken) return;
    try {
      const resp = await apiFetch(
        `/api/rtc/rooms/${encodeURIComponent(this.roomId)}/cloudflare-tracks`,
        {
          method: 'GET',
          headers: await this.sfuApiHeaders(),
          timeoutMs: 6000,
          skipDedup: true,
        }
      );
      if (!resp.ok || gen !== this.sessionGen) return;
      const data = await resp.json().catch(() => ({}));
      const tracks: CloudflarePublishedTrackRecord[] = Array.isArray(data.tracks) ? data.tracks : [];
      await this.pullCloudflareRemoteTracks(gen, tracks);
    } catch {
      // retry on next poll
    }
  }

  private async pullCloudflareRemoteTracks(
    gen: number,
    allTracks: CloudflarePublishedTrackRecord[]
  ): Promise<void> {
    const activeKeys = new Set<string>();
    const toPull: CloudflarePublishedTrackRecord[] = [];

    for (const t of allTracks) {
      if (t.kind !== 'audio') continue;
      if (t.sessionId === this.sfuSessionId || t.userId === this.userId) continue;
      const key = `${t.sessionId}:${t.trackName}`;
      activeKeys.add(key);
      if (!this.sfuSubscribedKeys.has(key)) {
        toPull.push(t);
      }
    }

    // Clean up audio elements for tracks no longer published in the room
    for (const existingKey of Array.from(this.sfuSubscribedKeys)) {
      if (!activeKeys.has(existingKey)) {
        this.sfuSubscribedKeys.delete(existingKey);
        this.removeSfuRemoteAudioElement(existingKey);
      }
    }

    if (toPull.length === 0) return;

    await this.enqueueSfuNegotiation(gen, async () => {
      const pc = this.sfuPc;
      const sessionId = this.sfuSessionId;
      if (!pc || !sessionId || gen !== this.sessionGen) return;

      const freshToPull = toPull.filter((t) => !this.sfuSubscribedKeys.has(`${t.sessionId}:${t.trackName}`));
      if (freshToPull.length === 0) return;

      const resp = await apiFetch(`/api/rtc/cloudflare/sessions/${encodeURIComponent(sessionId)}/tracks`, {
        method: 'POST',
        headers: await this.sfuApiHeaders(),
        timeoutMs: 9000,
        body: JSON.stringify({
          rtcSessionToken: this.sfuSessionToken,
          tracks: freshToPull.map((t) => ({
            location: 'remote',
            sessionId: t.sessionId,
            trackName: t.trackName,
          })),
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (gen !== this.sessionGen || this.sfuPc !== pc || !resp.ok) return;

      if (Array.isArray(data.tracks)) {
        data.tracks.forEach((returned: any, idx: number) => {
          const meta = freshToPull[idx];
          if (!meta || returned?.errorCode) return;
          const key = `${meta.sessionId}:${meta.trackName}`;
          this.sfuSubscribedKeys.add(key);
          if (returned.mid !== undefined && returned.mid !== null) {
            this.sfuMidToMeta.set(String(returned.mid), meta);
          }
        });
      }

      if (data.requiresImmediateRenegotiation && data.sessionDescription) {
        await pc.setRemoteDescription(new RTCSessionDescription(data.sessionDescription));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await waitForIceGathering(pc, 700);
        if (gen !== this.sessionGen || this.sfuPc !== pc) return;

        await apiFetch(`/api/rtc/cloudflare/sessions/${encodeURIComponent(sessionId)}/renegotiate`, {
          method: 'PUT',
          headers: await this.sfuApiHeaders(),
          timeoutMs: 9000,
          body: JSON.stringify({
            rtcSessionToken: this.sfuSessionToken,
            sessionDescription: pc.localDescription,
          }),
        });
      }
    });
  }

  private attachSfuRemoteAudioTrack(key: string, remoteUid: string, track: MediaStreamTrack) {
    this.removeSfuRemoteAudioElement(key);
    const pool = getOrCreateAudioPoolElement();
    if (!pool) return;

    const audioEl = document.createElement('audio');
    audioEl.autoplay = true;
    (audioEl as any).playsInline = true;
    audioEl.muted = this.isSpeakerMuted;
    audioEl.volume = 1;
    audioEl.dataset.remoteUserId = remoteUid;
    audioEl.srcObject = new MediaStream([track]);
    pool.appendChild(audioEl);
    this.sfuAudioElements.set(key, audioEl);

    if (!this.isSpeakerMuted) {
      audioEl.play().catch(() => {
        this.autoplayBlocked = true;
        this.emit();
      });
    }
  }

  private removeSfuRemoteAudioElement(key: string, remoteUid?: string) {
    const el = this.sfuAudioElements.get(key);
    if (el) {
      const uid = remoteUid || el.dataset.remoteUserId;
      try {
        el.pause();
        el.srcObject = null;
        el.remove();
      } catch {
        // ignore
      }
      this.sfuAudioElements.delete(key);
      if (uid) {
        const stillHasAnother = Array.from(this.sfuAudioElements.values()).some(
          (other) => other.dataset.remoteUserId === uid
        );
        if (!stillHasAnother) {
          this.sfuRemoteUserIds.delete(uid);
          delete this.speakingLevels[uid];
        }
      }
    }
  }

  private async updateCloudflareRole(gen: number, nextRole: PartyParticipantRole): Promise<void> {
    const sessionId = this.sfuSessionId;
    if (!sessionId || !this.sfuPc) return;

    const apiRole = nextRole === 'host' ? 'host' : nextRole === 'guest' || nextRole === 'vip' ? 'speaker' : 'audience';
    if (nextRole === 'listener') {
      this.stopCloudflareLocalStream();
      this.isMicPublishing = false;
    }

    try {
      const resp = await apiFetch(
        `/api/rtc/cloudflare/sessions/${encodeURIComponent(sessionId)}/role`,
        {
          method: 'POST',
          headers: await this.sfuApiHeaders(),
          timeoutMs: 6000,
          body: JSON.stringify({
            role: apiRole,
            rtcSessionToken: this.sfuSessionToken,
          }),
        }
      );
      const data = await resp.json().catch(() => ({}));
      if (gen !== this.sessionGen) return;
      if (resp.ok && data.rtcSessionToken) {
        this.sfuSessionToken = String(data.rtcSessionToken);
      }
      if (nextRole !== 'listener' && !this.isMicMuted) {
        await this.publishCloudflareLocalAudio(gen);
      }
      this.emit();
    } catch {
      // Fallback: full reconnect on SFU
      await this.reconnectCloudflareSfu(gen);
    }
  }

  private startCloudflareLoops(gen: number) {
    if (this.sfuDiscoveryTimer) clearInterval(this.sfuDiscoveryTimer);
    if (this.sfuSpeakingTimer) clearInterval(this.sfuSpeakingTimer);

    this.sfuDiscoveryTimer = setInterval(() => {
      if (gen !== this.sessionGen) return;
      void this.syncCloudflareRemoteTracks(gen);
    }, SFU_DISCOVERY_POLL_MS);

    this.sfuSpeakingTimer = setInterval(async () => {
      if (gen !== this.sessionGen || !this.sfuPc) return;
      try {
        const nextLevels: Record<string, number> = {};
        // Remote audio levels via WebRTC getSynchronizationSources (zero AudioContext interference!)
        for (const receiver of this.sfuPc.getReceivers()) {
          if (receiver.track?.kind !== 'audio') continue;
          const srcs = receiver.getSynchronizationSources?.() || [];
          const audioLevel = srcs.reduce((max, s) => Math.max(max, Number(s.audioLevel || 0)), 0);
          const transceiver = this.sfuPc.getTransceivers().find((tr) => tr.receiver === receiver);
          const meta = transceiver?.mid ? this.sfuMidToMeta.get(transceiver.mid) : undefined;
          if (meta?.userId) {
            nextLevels[meta.userId] = Math.round(Math.min(100, audioLevel * 220));
          }
        }
        // Local audio level via getStats media-source
        if (this.userId && this.role !== 'listener' && !this.isMicMuted && this.isMicPublishing) {
          const stats = await this.sfuPc.getStats();
          let localLvl = 0;
          stats.forEach((report: any) => {
            if (report.type === 'media-source' && report.kind === 'audio' && typeof report.audioLevel === 'number') {
              localLvl = Math.max(localLvl, Math.round(Math.min(100, report.audioLevel * 220)));
            }
          });
          nextLevels[this.userId] = localLvl;
          this.onLocalSpeakingLevel?.(localLvl);
        }
        this.speakingLevels = nextLevels;
        this.emit();
      } catch {
        // ignore transient stats errors
      }
    }, SFU_SPEAKING_POLL_MS);
  }

  private async reconnectCloudflareSfu(gen: number): Promise<void> {
    if (gen !== this.sessionGen || !this.roomId || !this.userId) return;
    if (this.sfuReconnectTimer) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (this.sfuReconnectAttempts >= SFU_MAX_RECONNECT_ATTEMPTS) {
      this.connectionState = 'error';
      this.lastError = 'Voice connection lost. Tap Reconnect to retry.';
      this.emit();
      return;
    }
    this.sfuReconnectAttempts += 1;
    // On second attempt, force TURN relay (TCP/TLS 443) to punch through strict mobile 4G/5G CGNAT
    if (this.sfuReconnectAttempts >= 2) {
      this.sfuIceTransportPolicy = 'relay';
    }
    this.connectionState = 'reconnecting';
    this.emit();

    const delayMs =
      this.sfuReconnectAttempts === 1
        ? 300
        : Math.min(7000, 700 * Math.pow(1.65, this.sfuReconnectAttempts - 1)) +
          Math.floor(Math.random() * 250);

    this.sfuReconnectTimer = setTimeout(async () => {
      this.sfuReconnectTimer = null;
      if (gen !== this.sessionGen || !this.roomId || !this.userId) return;
      try {
        const creds = await partyRoomService.fetchRtcCredentials(this.roomId, this.userId);
        if (gen !== this.sessionGen) return;
        await this.teardownCloudflareSfu();
        const ok = await this.connectCloudflareSfu(gen, creds, true);
        if (!ok && gen === this.sessionGen) {
          void this.reconnectCloudflareSfu(gen);
        }
      } catch {
        if (gen === this.sessionGen) {
          void this.reconnectCloudflareSfu(gen);
        }
      }
    }, delayMs);
  }

  private stopCloudflareLocalStream() {
    if (this.sfuLocalStream) {
      this.sfuLocalStream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      this.sfuLocalStream = null;
    }
    if (this.sfuPc) {
      this.sfuPc.getSenders().forEach((sender) => {
        if (sender.track) {
          try {
            sender.track.stop();
            void sender.replaceTrack(null).catch(() => {});
          } catch {
            // ignore
          }
        }
      });
    }
  }

  private async teardownCloudflareSfu(): Promise<void> {
    if (this.sfuDiscoveryTimer) {
      clearInterval(this.sfuDiscoveryTimer);
      this.sfuDiscoveryTimer = null;
    }
    if (this.sfuSpeakingTimer) {
      clearInterval(this.sfuSpeakingTimer);
      this.sfuSpeakingTimer = null;
    }
    if (this.sfuIceRetryTimer) {
      clearTimeout(this.sfuIceRetryTimer);
      this.sfuIceRetryTimer = null;
    }
    if (this.sfuReconnectTimer) {
      clearTimeout(this.sfuReconnectTimer);
      this.sfuReconnectTimer = null;
    }

    this.stopCloudflareLocalStream();

    this.sfuAudioElements.forEach((el) => {
      try {
        el.pause();
        el.srcObject = null;
        el.remove();
      } catch {
        // ignore
      }
    });
    this.sfuAudioElements.clear();
    this.sfuSubscribedKeys.clear();
    this.sfuMidToMeta.clear();
    this.sfuRemoteUserIds.clear();

    if (this.sfuPc) {
      try {
        this.sfuPc.ontrack = null;
        this.sfuPc.oniceconnectionstatechange = null;
        this.sfuPc.close();
      } catch {
        // ignore
      }
      this.sfuPc = null;
    }

    this.sfuSessionId = null;
    this.sfuSessionToken = null;
    this.isMicPublishing = false;
  }
}

export const partyRoomAudioEngine = new PartyRoomAudioEngine();
