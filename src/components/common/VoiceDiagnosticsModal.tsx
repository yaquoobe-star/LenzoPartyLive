import React from 'react';
import { X, RefreshCw, Volume2, Mic, AlertTriangle, CheckCircle2, Clock, MinusCircle, Radio } from 'lucide-react';
import { VoicePipelineDiagnostics, VoicePipelineStages, VoiceStageStatus } from '../../shared/voiceDiagnostics';

interface VoiceDiagnosticsModalProps {
  isOpen: boolean;
  onClose: () => void;
  diagnostics: VoicePipelineDiagnostics;
  primaryEngineFailure?: {
    engine: string;
    code: string;
    message: string;
  } | null;
  onRetryMic?: () => void;
  onResumeAudio?: () => void;
}

const STAGE_ROWS: Array<{ key: keyof VoicePipelineStages; label: string }> = [
  { key: 'micPermission', label: '1. Microphone Permission' },
  { key: 'micCapture', label: '2. Microphone Capture' },
  { key: 'sdkInit', label: '3. Voice SDK Initialization' },
  { key: 'tokenApi', label: '4. Backend Token API Request' },
  { key: 'tokenGeneration', label: '5. Token Generation' },
  { key: 'tokenValidation', label: '6. Token Validation' },
  { key: 'channelJoin', label: '7. Channel Joining' },
  { key: 'localAudioTrack', label: '8. Local Audio Track Creation' },
  { key: 'audioPublish', label: '9. Audio Publishing' },
  { key: 'remoteUserJoined', label: '10. Remote User Joined' },
  { key: 'remoteAudioPublished', label: '11. Remote Audio Track Published' },
  { key: 'remoteAudioSubscribed', label: '12. Remote Audio Subscribed' },
  { key: 'remoteAudioPlayback', label: '13. Remote Audio Playback' },
  { key: 'networkState', label: '14. Network Connection State' },
];

function renderStatusIcon(status: VoiceStageStatus) {
  if (status === 'ok') {
    return <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />;
  }
  if (status === 'failed') {
    return <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />;
  }
  if (status === 'active') {
    return <Radio className="w-4 h-4 text-amber-400 animate-pulse shrink-0" />;
  }
  if (status === 'skipped') {
    return <MinusCircle className="w-4 h-4 text-white/35 shrink-0" />;
  }
  return <Clock className="w-4 h-4 text-white/45 shrink-0" />;
}

function statusBadgeColor(status: VoiceStageStatus): string {
  if (status === 'ok') return 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30';
  if (status === 'failed') return 'bg-rose-500/20 text-rose-300 border-rose-400/35';
  if (status === 'active') return 'bg-amber-500/20 text-amber-200 border-amber-400/35';
  if (status === 'skipped') return 'bg-white/5 text-white/45 border-white/10';
  return 'bg-white/5 text-white/60 border-white/10';
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const VoiceDiagnosticsModal: React.FC<VoiceDiagnosticsModalProps> = ({
  isOpen,
  onClose,
  diagnostics,
  primaryEngineFailure,
  onRetryMic,
  onResumeAudio,
}) => {
  if (!isOpen) return null;

  const hasError = Boolean(
    diagnostics.lastErrorCode ||
      Object.values(diagnostics.stages).some((s) => s.status === 'failed')
  );

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4"
      onClick={onClose}
      data-no-doubletap="true"
    >
      <div
        className="w-full max-w-md max-h-[85vh] bg-[#140928] border border-white/15 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-2 bg-[#1B0C36]">
          <div className="min-w-0">
            <h3 className="text-sm font-black tracking-wide text-white flex items-center gap-2">
              <Radio className={`w-4 h-4 ${hasError ? 'text-rose-400' : 'text-emerald-400'}`} />
              Real-Time Voice Diagnostics
            </h3>
            <p className="text-[10.5px] text-white/60 truncate mt-0.5">
              Engine: <span className="font-mono text-cyan-300">{diagnostics.engine}</span> • Role:{' '}
              <span className="font-mono text-white/85">{diagnostics.role}</span> • State:{' '}
              <span className="font-mono text-white/85">{diagnostics.connectionState}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 shrink-0"
            aria-label="Close voice diagnostics"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Telemetry Summary */}
        <div className="px-4 py-2.5 bg-white/[0.03] border-b border-white/10 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-white/[0.04] border border-white/10 px-2 py-1.5">
            <div className="text-[9.5px] uppercase text-white/50 font-bold">Audio Sent</div>
            <div className="text-xs font-mono font-black text-cyan-300 mt-0.5">
              {formatBytes(diagnostics.bytesSentAudio)}
            </div>
          </div>
          <div className="rounded-xl bg-white/[0.04] border border-white/10 px-2 py-1.5">
            <div className="text-[9.5px] uppercase text-white/50 font-bold">Audio Recv</div>
            <div className="text-xs font-mono font-black text-emerald-300 mt-0.5">
              {formatBytes(diagnostics.bytesRecvAudio)}
            </div>
          </div>
          <div className="rounded-xl bg-white/[0.04] border border-white/10 px-2 py-1.5">
            <div className="text-[9.5px] uppercase text-white/50 font-bold">Remote Audio</div>
            <div className="text-xs font-mono font-black text-amber-200 mt-0.5">
              {diagnostics.remotePlayingCount}/{diagnostics.remoteUsersCount} playing
            </div>
          </div>
        </div>

        {/* Channel / UID metadata (never shows secrets or tokens) */}
        <div className="px-4 py-2 border-b border-white/10 text-[10.5px] font-mono text-white/65 flex flex-wrap gap-x-3 gap-y-1">
          <span>Ch: {diagnostics.channelName || '—'}</span>
          <span>UID: {diagnostics.localUid || '—'}</span>
          <span>ICE: {diagnostics.iceConnectionState || '—'}</span>
          <span>Published: {diagnostics.isAudioActuallyPublished ? 'YES' : 'NO'}</span>
        </div>

        {/* Error Alert Banners */}
        {(diagnostics.lastErrorCode || primaryEngineFailure) && (
          <div className="px-4 pt-2.5 space-y-2">
            {primaryEngineFailure && (
              <div className="rounded-2xl bg-amber-500/15 border border-amber-400/35 px-3 py-2 text-[11px]">
                <div className="font-mono font-black text-amber-200">
                  Primary {primaryEngineFailure.engine} Fallback: {primaryEngineFailure.code}
                </div>
                <div className="text-amber-100/85 mt-0.5 leading-snug">
                  {primaryEngineFailure.message}
                </div>
              </div>
            )}
            {diagnostics.lastErrorCode && (
              <div className="rounded-2xl bg-rose-500/15 border border-rose-400/40 px-3 py-2 text-[11px]">
                <div className="font-mono font-black text-rose-300">
                  {diagnostics.lastErrorCode}
                </div>
                {diagnostics.lastErrorMessage && (
                  <div className="text-rose-100/90 mt-0.5 leading-snug">
                    {diagnostics.lastErrorMessage}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* 14-Stage Real Pipeline Checklist */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-1.5">
          {STAGE_ROWS.map(({ key, label }) => {
            const stage = diagnostics.stages[key];
            return (
              <div
                key={key}
                className="rounded-xl bg-white/[0.04] border border-white/10 px-2.5 py-2 flex items-start justify-between gap-2"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <div className="mt-0.5">{renderStatusIcon(stage.status)}</div>
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-bold text-white/95 leading-tight">
                      {label}
                    </div>
                    {stage.detail && (
                      <div className="text-[10px] text-white/60 mt-0.5 break-words leading-snug">
                        {stage.detail}
                      </div>
                    )}
                    {stage.errorCode && (
                      <div className="text-[9.5px] font-mono font-bold text-rose-300 mt-0.5">
                        {stage.errorCode}
                      </div>
                    )}
                  </div>
                </div>
                <span
                  className={`text-[9.5px] font-mono uppercase font-black px-1.5 py-0.5 rounded-md border shrink-0 ${statusBadgeColor(
                    stage.status
                  )}`}
                >
                  {stage.status}
                </span>
              </div>
            );
          })}
        </div>

        {/* Recovery Actions */}
        <div className="px-4 py-3 border-t border-white/10 bg-[#1B0C36] flex items-center gap-2">
          {onRetryMic && (
            <button
              type="button"
              onClick={onRetryMic}
              className="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-[#FA26A0] to-[#7B2CBF] text-xs font-black text-white flex items-center justify-center gap-1.5 active:scale-[0.98]"
            >
              <Mic className="w-3.5 h-3.5" />
              Retry Mic Publish
            </button>
          )}
          {onResumeAudio && (
            <button
              type="button"
              onClick={onResumeAudio}
              className="flex-1 py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-black text-white flex items-center justify-center gap-1.5 active:scale-[0.98]"
            >
              <Volume2 className="w-3.5 h-3.5" />
              Resume Speaker
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white/80 flex items-center justify-center gap-1"
          >
            <RefreshCw className="w-3 h-3" />
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
