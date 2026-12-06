/**
 * Shared Real-Time Voice Pipeline Diagnostics Types & Helpers
 *
 * Tracks every real stage from physical microphone capture to remote audio playback
 * across Agora RTC, Cloudflare Realtime SFU, and WebRTC Party Voice Mesh.
 * Never reports fake success or exposes sensitive tokens/secrets.
 */

export type VoiceStageStatus = 'pending' | 'ok' | 'failed' | 'skipped' | 'active';

export type VoiceDiagnosticErrorCode =
  | 'AGORA_APP_ID_MISSING'
  | 'AGORA_TOKEN_GENERATION_FAILED'
  | 'AGORA_INVALID_TOKEN'
  | 'AGORA_QUOTA_OR_PROJECT_SUSPENDED'
  | 'AGORA_CHANNEL_JOIN_FAILED'
  | 'LOCAL_AUDIO_TRACK_FAILED'
  | 'AUDIO_PUBLISH_FAILED'
  | 'REMOTE_AUDIO_SUBSCRIBE_FAILED'
  | 'REMOTE_AUDIO_PLAYBACK_FAILED'
  | 'AUDIO_DEVICE_PERMISSION_DENIED'
  | 'AGORA_NETWORK_CONNECTION_FAILED'
  | 'CLOUDFLARE_SFU_SESSION_FAILED'
  | 'CLOUDFLARE_SFU_ICE_FAILED'
  | 'WEBRTC_MESH_ICE_FAILED';

export interface VoiceStageState {
  status: VoiceStageStatus;
  detail?: string;
  errorCode?: VoiceDiagnosticErrorCode | string | null;
  updatedAt: number;
}

export interface VoicePipelineStages {
  micPermission: VoiceStageState;
  micCapture: VoiceStageState;
  sdkInit: VoiceStageState;
  tokenApi: VoiceStageState;
  tokenGeneration: VoiceStageState;
  tokenValidation: VoiceStageState;
  channelJoin: VoiceStageState;
  localAudioTrack: VoiceStageState;
  audioPublish: VoiceStageState;
  remoteUserJoined: VoiceStageState;
  remoteAudioPublished: VoiceStageState;
  remoteAudioSubscribed: VoiceStageState;
  remoteAudioPlayback: VoiceStageState;
  networkState: VoiceStageState;
}

export interface VoicePipelineDiagnostics {
  engine: 'AGORA' | 'CLOUDFLARE_SFU' | 'WEBRTC_MESH' | 'NONE';
  channelName: string;
  localUid: string;
  role: 'host' | 'audience';
  connectionState: string;
  iceConnectionState: string;
  isMicMuted: boolean;
  isSpeakerMuted: boolean;
  isAudioActuallyPublished: boolean;
  bytesSentAudio: number;
  bytesRecvAudio: number;
  remoteUsersCount: number;
  remotePlayingCount: number;
  lastErrorCode: VoiceDiagnosticErrorCode | string | null;
  lastErrorMessage: string | null;
  stages: VoicePipelineStages;
  updatedAt: number;
}

function makeStage(status: VoiceStageStatus = 'pending', detail?: string): VoiceStageState {
  return {
    status,
    ...(detail ? { detail } : {}),
    updatedAt: Date.now(),
  };
}

export function createInitialVoiceDiagnostics(
  engine: VoicePipelineDiagnostics['engine'] = 'NONE',
  channelName = '',
  localUid = '',
  role: 'host' | 'audience' = 'audience'
): VoicePipelineDiagnostics {
  return {
    engine,
    channelName,
    localUid,
    role,
    connectionState: 'idle',
    iceConnectionState: 'new',
    isMicMuted: false,
    isSpeakerMuted: false,
    isAudioActuallyPublished: false,
    bytesSentAudio: 0,
    bytesRecvAudio: 0,
    remoteUsersCount: 0,
    remotePlayingCount: 0,
    lastErrorCode: null,
    lastErrorMessage: null,
    stages: {
      micPermission: makeStage(role === 'audience' ? 'skipped' : 'pending'),
      micCapture: makeStage(role === 'audience' ? 'skipped' : 'pending'),
      sdkInit: makeStage('pending'),
      tokenApi: makeStage('pending'),
      tokenGeneration: makeStage('pending'),
      tokenValidation: makeStage('pending'),
      channelJoin: makeStage('pending'),
      localAudioTrack: makeStage(role === 'audience' ? 'skipped' : 'pending'),
      audioPublish: makeStage(role === 'audience' ? 'skipped' : 'pending'),
      remoteUserJoined: makeStage('pending'),
      remoteAudioPublished: makeStage('pending'),
      remoteAudioSubscribed: makeStage('pending'),
      remoteAudioPlayback: makeStage('pending'),
      networkState: makeStage('pending'),
    },
    updatedAt: Date.now(),
  };
}

/**
 * Classifies real Agora SDK errors into actionable diagnostic error codes
 * without ever exposing certificates or raw token strings.
 */
export function classifyAgoraError(err: any): {
  code: VoiceDiagnosticErrorCode;
  message: string;
} {
  const sdkCode = String(err?.code || '').toUpperCase();
  const rawMsg = String(err?.message || err || 'Unknown Agora error');
  const lower = rawMsg.toLowerCase();

  if (
    sdkCode === 'PERMISSION_DENIED' ||
    err?.name === 'NotAllowedError' ||
    err?.name === 'PermissionDeniedError' ||
    lower.includes('permission denied') ||
    lower.includes('notallowederror')
  ) {
    return {
      code: 'AUDIO_DEVICE_PERMISSION_DENIED',
      message: `Microphone permission denied (${sdkCode || err?.name || 'NotAllowedError'})`,
    };
  }

  if (
    sdkCode === 'DEVICE_NOT_FOUND' ||
    err?.name === 'NotFoundError' ||
    err?.name === 'NotReadableError' ||
    lower.includes('microphone') ||
    lower.includes('track-mic')
  ) {
    return {
      code: 'LOCAL_AUDIO_TRACK_FAILED',
      message: `Local audio track capture failed: ${rawMsg}`,
    };
  }

  if (
    sdkCode === 'INVALID_VENDOR_KEY' ||
    lower.includes('app id is not configured') ||
    lower.includes('invalid vendor key')
  ) {
    return {
      code: 'AGORA_APP_ID_MISSING',
      message: `Agora App ID missing or rejected by Agora (${sdkCode || 'INVALID_APP_ID'})`,
    };
  }

  if (
    sdkCode === 'INVALID_TOKEN' ||
    sdkCode === 'DYNAMIC_KEY_EXPIRED' ||
    sdkCode === 'TOKEN_EXPIRE' ||
    lower.includes('invalid token') ||
    lower.includes('dynamic key') ||
    lower.includes('token expire')
  ) {
    return {
      code: 'AGORA_INVALID_TOKEN',
      message: `Agora token rejected or expired (${sdkCode || 'TOKEN_ERROR'}): ${rawMsg}`,
    };
  }

  if (sdkCode === 'CAN_NOT_GET_GATEWAY_SERVER' || lower.includes('can_not_get_gateway_server')) {
    if (lower.includes('flag: 4096') || lower.includes('2010026')) {
      return {
        code: 'AGORA_QUOTA_OR_PROJECT_SUSPENDED',
        message:
          'Agora gateway rejected channel join (CAN_NOT_GET_GATEWAY_SERVER, flag: 4096 / code 2010026 — Agora project quota exhausted or suspended in Agora Console).',
      };
    }
    return {
      code: 'AGORA_NETWORK_CONNECTION_FAILED',
      message: `Agora gateway unreachable (${sdkCode}): ${rawMsg}`,
    };
  }

  if (sdkCode === 'WS_ABORT' || lower.includes('network') || lower.includes('timeout')) {
    return {
      code: 'AGORA_NETWORK_CONNECTION_FAILED',
      message: `Agora network connection failed (${sdkCode || 'NETWORK'}): ${rawMsg}`,
    };
  }

  return {
    code: 'AGORA_CHANNEL_JOIN_FAILED',
    message: `${sdkCode ? `[${sdkCode}] ` : ''}${rawMsg}`,
  };
}
