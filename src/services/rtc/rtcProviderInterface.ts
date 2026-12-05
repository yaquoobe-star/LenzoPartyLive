/**
 * Clean RTC Provider Interface for Lenzo Party Live Dual RTC Engine Architecture.
 * Keeps Agora RTC and Cloudflare WebRTC SFU completely independent behind a shared contract.
 */

import type {
  RtcConnectionQualityStats,
  RtcEngineId,
  RtcProviderSlug,
} from '../../shared/rtcEngineTypes';

export type RtcClientRole = 'host' | 'speaker' | 'audience';

export type RtcProviderConnectionState =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'failed';

export interface RtcJoinOptions {
  roomId: string;
  channelName?: string;
  userId: string;
  userName?: string;
  role: RtcClientRole;
  enableAudio: boolean;
  enableVideo: boolean;
  roomKind?: 'party' | 'live' | 'test';
  cameraFacing?: 'user' | 'environment';
  mediaStream?: MediaStream | null;
}

export interface RtcRemoteParticipant {
  userId: string;
  userName?: string;
  role: RtcClientRole;
  hasAudio: boolean;
  hasVideo: boolean;
  audioStream?: MediaStream | null;
  videoStream?: MediaStream | null;
}

export interface RtcProviderCallbacks {
  onConnectionStateChange?: (state: RtcProviderConnectionState, detail?: string) => void;
  onRemoteParticipantsChange?: (participants: RtcRemoteParticipant[]) => void;
  onRemoteAudioLevel?: (userId: string, level: number) => void;
  onNetworkQuality?: (stats: RtcConnectionQualityStats) => void;
  onAutoplayBlocked?: () => void;
  onError?: (message: string) => void;
}

export interface IRtcProvider {
  readonly engineId: RtcEngineId;
  readonly providerSlug: RtcProviderSlug;

  joinRoom(options: RtcJoinOptions, callbacks?: RtcProviderCallbacks): Promise<{
    success: boolean;
    error?: string;
  }>;
  leaveRoom(roomId?: string): Promise<void>;
  reconnect(): Promise<boolean>;

  setMicrophoneMuted(muted: boolean): Promise<void>;
  setCameraEnabled(enabled: boolean): Promise<boolean>;
  switchCamera?(): Promise<void>;
  setSpeakerMuted(muted: boolean): void;
  resumeRemoteAudio?(): void;
  switchRole(role: RtcClientRole, media?: { enableAudio?: boolean; enableVideo?: boolean }): Promise<boolean>;

  attachLocalVideo(container: HTMLElement | null): void;
  attachRemoteVideo(userId: string, container: HTMLElement | null): void;

  getLocalStream?(): MediaStream | null;
  getRemoteParticipants(): RtcRemoteParticipant[];
  getConnectionState(): RtcProviderConnectionState;
  getCurrentRoomId(): string | null;
  getLatestNetworkStats(): RtcConnectionQualityStats | null;
}
