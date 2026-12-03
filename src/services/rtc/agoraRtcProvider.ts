/**
 * Non-destructive Agora RTC Provider Adapter.
 * Wraps the existing production `agoraRtcService` without rewriting or altering
 * its core token, channel, seat, audio/video, or reconnection logic.
 */

import { agoraRtcService } from '../../utils/agoraRtcService';
import type { RtcConnectionQualityStats } from '../../shared/rtcEngineTypes';
import type {
  IRtcProvider,
  RtcClientRole,
  RtcJoinOptions,
  RtcProviderCallbacks,
  RtcProviderConnectionState,
  RtcRemoteParticipant,
} from './rtcProviderInterface';

class AgoraRtcProviderAdapter implements IRtcProvider {
  public readonly engineId = 'AGORA' as const;
  public readonly providerSlug = 'agora' as const;

  private currentRoomId: string | null = null;
  private lastJoinOptions: RtcJoinOptions | null = null;
  private callbacks: RtcProviderCallbacks = {};
  private state: RtcProviderConnectionState = 'idle';
  private unsubStatus: (() => void) | null = null;
  private latestStats: RtcConnectionQualityStats | null = null;

  public async joinRoom(
    options: RtcJoinOptions,
    callbacks: RtcProviderCallbacks = {}
  ): Promise<{ success: boolean; error?: string }> {
    this.callbacks = callbacks;
    this.lastJoinOptions = options;
    this.currentRoomId = options.roomId;
    this.updateState('connecting');

    this.unsubStatus?.();
    this.unsubStatus = agoraRtcService.onStatusChange((status) => {
      if (status.state === 'CONNECTED') this.updateState('connected');
      else if (status.state === 'RECONNECTING') this.updateState('reconnecting');
      else if (status.state === 'CONNECTING') this.updateState('connecting');
      else this.updateState('disconnected');
    });

    try {
      const channelName = options.channelName || options.roomId;
      const agoraRole = options.role === 'audience' ? 'audience' : 'host';
      const tokenData = await agoraRtcService.requestRtcToken(
        channelName,
        options.userId,
        agoraRole === 'host' ? 'broadcaster' : 'audience'
      );
      if (!tokenData.configured || !tokenData.appId) {
        throw new Error('Agora RTC is not configured on backend server.');
      }
      await agoraRtcService.joinChannel({
        appId: tokenData.appId,
        channelName,
        userAccount: tokenData.uid || options.userId,
        role: agoraRole,
        token: tokenData.token,
        enableAudio: options.enableAudio,
        enableVideo: options.enableVideo,
      });
      this.updateState('connected');
      this.latestStats = {
        engine: 'AGORA',
        connectionState: 'connected',
        rttMs: null,
        packetLossPercent: null,
        jitterMs: null,
        audioBitrateKbps: null,
        videoBitrateKbps: null,
        qualityScore: 5,
        timestamp: Date.now(),
      };
      this.callbacks.onNetworkQuality?.(this.latestStats);
      return { success: true };
    } catch (err: any) {
      const msg = err?.message || 'Agora RTC join failed.';
      this.updateState('failed', msg);
      this.callbacks.onError?.(msg);
      return { success: false, error: msg };
    }
  }

  public async leaveRoom(roomId?: string): Promise<void> {
    this.unsubStatus?.();
    this.unsubStatus = null;
    try {
      const targetChannel =
        roomId && this.lastJoinOptions?.roomId === roomId
          ? this.lastJoinOptions.channelName || roomId
          : undefined;
      await agoraRtcService.leaveChannel(targetChannel);
    } catch {
      // Leave cleanly
    }
    this.currentRoomId = null;
    this.updateState('disconnected');
  }

  public async reconnect(): Promise<boolean> {
    if (!this.lastJoinOptions) return false;
    this.updateState('reconnecting');
    const result = await this.joinRoom(this.lastJoinOptions, this.callbacks);
    return result.success;
  }

  public async setMicrophoneMuted(muted: boolean): Promise<void> {
    await agoraRtcService.setMicrophoneMuted(muted);
  }

  public async setCameraEnabled(enabled: boolean): Promise<boolean> {
    try {
      await agoraRtcService.setCameraEnabled(enabled);
      return true;
    } catch {
      return false;
    }
  }

  public setSpeakerMuted(muted: boolean): void {
    agoraRtcService.setSpeakerMuted(muted);
  }

  public async switchRole(
    role: RtcClientRole,
    media?: { enableAudio?: boolean; enableVideo?: boolean }
  ): Promise<boolean> {
    const agoraRole = role === 'audience' ? 'audience' : 'host';
    return agoraRtcService.switchRole(agoraRole, {
      enableAudio: media?.enableAudio ?? role !== 'audience',
      enableVideo: media?.enableVideo ?? false,
    });
  }

  public attachLocalVideo(container: HTMLElement | null): void {
    if (container) {
      agoraRtcService.playLocalVideo(container);
    }
  }

  public attachRemoteVideo(_userId: string, _container: HTMLElement | null): void {
    // Existing ActiveLiveScreen / AudioRoomScreen handle Agora remote tracks directly
  }

  public getRemoteParticipants(): RtcRemoteParticipant[] {
    return [];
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

  private updateState(state: RtcProviderConnectionState, detail?: string) {
    this.state = state;
    this.callbacks.onConnectionStateChange?.(state, detail);
  }
}

export const agoraRtcProvider = new AgoraRtcProviderAdapter();
