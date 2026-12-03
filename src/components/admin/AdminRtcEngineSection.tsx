import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Copy,
  Cpu,
  FlaskConical,
  History,
  Mic,
  MicOff,
  PauseCircle,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  ShieldAlert,
  ShieldCheck,
  Square,
  SwitchCamera,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { auth } from '../../firebase';
import { rtcEngineManager } from '../../services/rtc/rtcEngineManager';
import type {
  RtcClientRole,
  RtcProviderConnectionState,
  RtcRemoteParticipant,
} from '../../services/rtc/rtcProviderInterface';
import type {
  RtcAnalyticsResponse,
  RtcConnectionQualityStats,
  RtcEngineId,
  RtcFailoverThresholds,
  RtcHealthState,
  RtcStatusResponse,
  RtcSwitchingMode,
} from '../../shared/rtcEngineTypes';

interface AdminRtcEngineSectionProps {
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

function getHealthBadgeClasses(status: RtcHealthState): string {
  switch (status) {
    case 'healthy':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40';
    case 'degraded':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/40';
    case 'offline':
      return 'bg-rose-500/15 text-rose-300 border-rose-500/40';
    default:
      return 'bg-slate-500/15 text-slate-300 border-slate-500/40';
  }
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return 'Never checked';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Never checked';
  return d.toLocaleString();
}

export const AdminRtcEngineSection: React.FC<AdminRtcEngineSectionProps> = ({
  onNotify,
  onError,
}) => {
  const [status, setStatus] = useState<RtcStatusResponse | null>(null);
  const [analytics, setAnalytics] = useState<RtcAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [lastConnectionTestResult, setLastConnectionTestResult] = useState<{
    engine: RtcEngineId;
    success: boolean;
    message: string;
    latencyMs: number | null;
    sessionPreview?: string | null;
    timestamp: string;
  } | null>(null);

  // Threshold editor state
  const [thresholds, setThresholds] = useState<RtcFailoverThresholds>({
    agoraConcurrentRoomsWarning: 40,
    agoraConcurrentRoomsLimit: 50,
    agoraConcurrentParticipantsLimit: 250,
    agoraMonthlyMinutesLimit: 9500,
    warningPercent: 80,
  });
  const [maintenanceMessage, setMaintenanceMessage] = useState('');

  // Isolated Cloudflare Testing Mode state
  const [testRoomIdInput, setTestRoomIdInput] = useState('');
  const [activeTestRoomId, setActiveTestRoomId] = useState<string | null>(null);
  const [testRole, setTestRole] = useState<RtcClientRole>('host');
  const [testConnState, setTestConnState] = useState<RtcProviderConnectionState>('idle');
  const [testStatusNote, setTestStatusNote] = useState<string>('');
  const [testMicMuted, setTestMicMuted] = useState(false);
  const [testCameraOn, setTestCameraOn] = useState(true);
  const [testSpeakerMuted, setTestSpeakerMuted] = useState(false);
  const [testRemoteParticipants, setTestRemoteParticipants] = useState<RtcRemoteParticipant[]>([]);
  const [testStats, setTestStats] = useState<RtcConnectionQualityStats | null>(null);

  const localVideoRef = useRef<HTMLDivElement | null>(null);
  const remoteVideoRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const refreshData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const [st, an] = await Promise.all([
          rtcEngineManager.fetchAdminStatus(),
          rtcEngineManager.fetchAdminAnalytics(),
        ]);
        setStatus(st);
        setAnalytics(an);
        setThresholds({ ...st.config.failoverThresholds });
        setMaintenanceMessage(st.config.maintenanceMessage || '');
      } catch (err: any) {
        onError(err?.message || 'Failed to load RTC Engine status from backend.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [onError]
  );

  useEffect(() => {
    void refreshData(false);
    const interval = setInterval(() => {
      void refreshData(true);
    }, 15_000);
    return () => {
      clearInterval(interval);
    };
  }, [refreshData]);

  // Ensure any isolated test call cleans up on unmount
  useEffect(() => {
    return () => {
      const cf = rtcEngineManager.getCloudflareService();
      if (cf.getCurrentRoomId()?.startsWith('cf_test_')) {
        void cf.leaveRoom().catch(() => {});
      }
    };
  }, []);

  // Re-attach remote video containers when remote participants update
  useEffect(() => {
    const cf = rtcEngineManager.getCloudflareService();
    for (const p of testRemoteParticipants) {
      const container = remoteVideoRefs.current.get(p.userId);
      if (container && p.hasVideo) {
        cf.attachRemoteVideo(p.userId, container);
      }
    }
  }, [testRemoteParticipants]);

  const runAction = async (actionKey: string, fn: () => Promise<void>) => {
    setBusyAction(actionKey);
    try {
      await fn();
      await refreshData(true);
    } catch (err: any) {
      onError(err?.message || 'RTC Engine action failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleHealthCheck = (engine?: RtcEngineId) =>
    runAction(engine ? `health_${engine}` : 'health_all', async () => {
      const res = await rtcEngineManager.runHealthCheck(engine);
      const cf = res.results.CLOUDFLARE_SFU;
      const ag = res.results.AGORA;
      const summary = [
        ag ? `Agora: ${ag.status.toUpperCase()}` : null,
        cf ? `Cloudflare SFU: ${cf.status.toUpperCase()} (${cf.details})` : null,
      ]
        .filter(Boolean)
        .join(' • ');
      onNotify(summary || 'Health check completed.');
    });

  const handleConnectionTest = (engine: RtcEngineId) =>
    runAction(`test_${engine}`, async () => {
      const res = await rtcEngineManager.testRtcConnection(engine);
      setLastConnectionTestResult({
        engine,
        success: res.success,
        message: res.message,
        latencyMs: res.latencyMs,
        sessionPreview: res.sessionPreview,
        timestamp: new Date().toISOString(),
      });
      if (res.success) {
        onNotify(`${engine} connection test passed (${res.latencyMs ?? 0}ms).`);
      } else {
        onError(`${engine} connection test failed: ${res.message}`);
      }
    });

  const handleSetAgoraDefault = () =>
    runAction('set_agora_default', async () => {
      await rtcEngineManager.activateEngine({
        engine: 'AGORA',
        switchingMode: 'AGORA_ONLY',
        setAsDefault: true,
      });
      onNotify('Agora RTC is now locked as the default engine (AGORA_ONLY).');
    });

  const handleSetCloudflareDefault = () =>
    runAction('set_cf_default', async () => {
      await rtcEngineManager.activateEngine({
        engine: 'CLOUDFLARE_SFU',
        switchingMode: 'CLOUDFLARE_ONLY',
        setAsDefault: true,
      });
      onNotify('Cloudflare WebRTC SFU set as default for NEW rooms. Existing Agora rooms remain unaffected.');
    });

  const handleEnableCloudflare = () =>
    runAction('enable_cf', async () => {
      const check = await rtcEngineManager.runHealthCheck('CLOUDFLARE_SFU');
      if (check.results.CLOUDFLARE_SFU?.status !== 'healthy') {
        throw new Error(
          `Cannot enable Cloudflare SFU until health check succeeds: ${check.results.CLOUDFLARE_SFU?.details || 'Unhealthy'}`
        );
      }
      await rtcEngineManager.updateAdminConfig({
        cloudflareEnabled: true,
      });
      onNotify('Cloudflare SFU enabled (production routing remains on Agora until mode is changed).');
    });

  const handleDisableCloudflare = () =>
    runAction('disable_cf', async () => {
      await rtcEngineManager.disableEngine('CLOUDFLARE_SFU');
      onNotify('Cloudflare SFU disabled and production locked to AGORA_ONLY.');
    });

  const handleActivateAutomatic = () =>
    runAction('activate_auto', async () => {
      const check = await rtcEngineManager.runHealthCheck('CLOUDFLARE_SFU');
      if (check.results.CLOUDFLARE_SFU?.status !== 'healthy') {
        throw new Error(
          `Automatic Switching requires a healthy Cloudflare SFU standby: ${check.results.CLOUDFLARE_SFU?.details || 'Unhealthy'}`
        );
      }
      await rtcEngineManager.activateEngine({
        engine: 'CLOUDFLARE_SFU',
        switchingMode: 'AUTOMATIC',
        setAsDefault: false,
      });
      onNotify('Automatic Switching activated (Agora primary; Cloudflare SFU standby on threshold/failure).');
    });

  const handleSelectMode = (mode: RtcSwitchingMode) => {
    if (mode === 'AGORA_ONLY') return handleSetAgoraDefault();
    if (mode === 'AUTOMATIC') return handleActivateAutomatic();
    return handleSetCloudflareDefault();
  };

  const handleToggleMaintenance = () =>
    runAction('toggle_maintenance', async () => {
      const next = !status?.config.maintenanceMode;
      await rtcEngineManager.updateAdminConfig({
        maintenanceMode: next,
        maintenanceMessage:
          maintenanceMessage.trim() || 'Live audio/video rooms are under scheduled maintenance.',
      });
      onNotify(next ? 'RTC Maintenance Mode ENABLED.' : 'RTC Maintenance Mode disabled.');
    });

  const handleSaveThresholds = () =>
    runAction('save_thresholds', async () => {
      await rtcEngineManager.updateAdminConfig({
        failoverThresholds: thresholds,
        maintenanceMessage,
      });
      onNotify('Automatic failover thresholds saved.');
    });

  // ============================================================================
  // ISOLATED CLOUDFLARE SFU TESTING MODE HANDLERS
  // ============================================================================

  const handleCreateAndJoinTestRoom = async () => {
    setBusyAction('create_test_room');
    setTestStatusNote('Creating isolated Cloudflare SFU test room...');
    try {
      const cf = rtcEngineManager.getCloudflareService();
      let roomId = testRoomIdInput.trim();
      if (!roomId) {
        const binding = await rtcEngineManager.createIsolatedTestRoom('CLOUDFLARE_SFU');
        roomId = binding.roomId;
        setTestRoomIdInput(roomId);
      } else if (!roomId.startsWith('cf_test_')) {
        const binding = await rtcEngineManager.createIsolatedTestRoom('CLOUDFLARE_SFU', roomId);
        roomId = binding.roomId;
        setTestRoomIdInput(roomId);
      }

      setActiveTestRoomId(roomId);
      const userId = auth.currentUser?.uid || `admin_${Date.now()}`;
      const userName = auth.currentUser?.displayName || auth.currentUser?.email || 'Admin Tester';

      const joinRes = await cf.joinRoom(
        {
          roomId,
          userId,
          userName,
          role: testRole,
          enableAudio: testRole !== 'audience' && !testMicMuted,
          enableVideo: testRole !== 'audience' && testCameraOn,
          roomKind: 'test',
        },
        {
          onConnectionStateChange: (state, detail) => {
            setTestConnState(state);
            if (detail) setTestStatusNote(detail);
          },
          onRemoteParticipantsChange: (participants) => {
            setTestRemoteParticipants(participants);
          },
          onNetworkQuality: (stats) => {
            setTestStats(stats);
          },
          onError: (msg) => {
            setTestStatusNote(msg);
          },
        }
      );

      if (!joinRes.success) {
        throw new Error(joinRes.error || 'Could not connect to Cloudflare SFU test room.');
      }

      if (testRole !== 'audience' && localVideoRef.current) {
        cf.attachLocalVideo(localVideoRef.current);
      }
      setTestStatusNote(`Connected to isolated Cloudflare SFU test room "${roomId}".`);
      onNotify(`Joined isolated Cloudflare SFU test room: ${roomId}`);
      await refreshData(true);
    } catch (err: any) {
      const msg = err?.message || 'Isolated Cloudflare SFU test failed.';
      setTestStatusNote(msg);
      onError(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const handleLeaveTestRoom = async (deleteRoom = false) => {
    setBusyAction('leave_test_room');
    try {
      const cf = rtcEngineManager.getCloudflareService();
      const targetId = activeTestRoomId;
      await cf.leaveRoom(targetId || undefined);
      if (deleteRoom && targetId) {
        await rtcEngineManager.deleteIsolatedTestRoom(targetId);
        setTestRoomIdInput('');
      }
      setActiveTestRoomId(null);
      setTestConnState('idle');
      setTestRemoteParticipants([]);
      setTestStats(null);
      setTestStatusNote('Disconnected from isolated test room.');
      await refreshData(true);
    } catch (err: any) {
      onError(err?.message || 'Failed to leave test room.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleTestMic = async () => {
    const next = !testMicMuted;
    setTestMicMuted(next);
    await rtcEngineManager.getCloudflareService().setMicrophoneMuted(next);
  };

  const handleToggleTestCamera = async () => {
    const next = !testCameraOn;
    setTestCameraOn(next);
    const cf = rtcEngineManager.getCloudflareService();
    await cf.setCameraEnabled(next);
    if (next && localVideoRef.current) {
      cf.attachLocalVideo(localVideoRef.current);
    }
  };

  const handleToggleTestSpeaker = () => {
    const next = !testSpeakerMuted;
    setTestSpeakerMuted(next);
    rtcEngineManager.getCloudflareService().setSpeakerMuted(next);
  };

  const handleSimulateReconnect = async () => {
    setBusyAction('sim_reconnect');
    try {
      const ok = await rtcEngineManager.getCloudflareService().simulateDisconnectAndRecover();
      if (ok) {
        if (testRole !== 'audience' && localVideoRef.current) {
          rtcEngineManager.getCloudflareService().attachLocalVideo(localVideoRef.current);
        }
        onNotify('Simulated disconnect recovered cleanly on Cloudflare SFU.');
      } else {
        onError('Reconnect recovery test failed.');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const copyTestRoomId = () => {
    if (!testRoomIdInput.trim()) return;
    void navigator.clipboard?.writeText(testRoomIdInput.trim());
    onNotify('Copied Test Room ID to clipboard — paste on a second admin device to join.');
  };

  if (loading && !status) {
    return (
      <div className="rounded-2xl bg-[#130E24] border border-white/10 p-8 flex items-center justify-center gap-3 text-sm text-[#A59BC4]">
        <RefreshCw className="w-4 h-4 animate-spin text-purple-400" />
        <span>Loading Dual RTC Engine status & telemetry...</span>
      </div>
    );
  }

  const agora = status?.engines.AGORA;
  const cf = status?.engines.CLOUDFLARE_SFU;
  const config = status?.config;
  const quota = status?.quotaVisibility;

  return (
    <div className="space-y-6">
      {/* Header Banner + Emergency Rollback */}
      <div className="rounded-2xl bg-gradient-to-br from-[#1C1238] via-[#130E24] to-[#0E182B] border border-purple-500/30 p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <Cpu className="w-5 h-5 text-purple-400" />
            <h2 className="text-lg font-extrabold text-white tracking-tight">
              RTC Engine Management (Dual Engine: Agora + Cloudflare SFU)
            </h2>
          </div>
          <p className="text-xs text-[#B5ACD4]">
            Agora RTC remains the permanent production default. Switching engines applies strictly to{' '}
            <strong className="text-white">new rooms</strong> — active live rooms always finish cleanly on their original engine.
          </p>
          {status && (
            <div className="pt-1 flex flex-wrap items-center gap-2 text-[11px]">
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-bold">
                Active Production Default: {config?.defaultEngine || 'AGORA'}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-purple-500/15 border border-purple-500/35 text-purple-200 font-semibold">
                Mode: {config?.switchingMode || 'AGORA_ONLY'}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-500/35 text-sky-200 font-semibold">
                {status.rolloutStageLabel}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void refreshData(false)}
            disabled={busyAction !== null}
            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold text-white flex items-center gap-1.5 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void handleSetAgoraDefault()}
            disabled={busyAction !== null}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-extrabold text-white flex items-center gap-1.5 shadow-lg shadow-emerald-950/50 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Return to Agora
          </button>
        </div>
      </div>

      {/* Live Engine Status Comparison Cards */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Agora Card */}
        <div className="rounded-2xl bg-[#130E24] border border-white/10 p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                <Radio className="w-5 h-5 text-emerald-400" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-extrabold text-white">Agora RTC (Primary Default)</h3>
                  {config?.defaultEngine === 'AGORA' && (
                    <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                      DEFAULT
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#9A8FBC] mt-0.5">{agora?.health.details}</p>
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold uppercase ${getHealthBadgeClasses(
                agora?.health.status || 'unconfigured'
              )}`}
            >
              {agora?.health.status || 'unknown'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl bg-white/[0.03] border border-white/5 p-3">
              <div className="text-[10px] text-[#8E82B3] uppercase font-bold">Active Rooms</div>
              <div className="text-lg font-extrabold text-white mt-0.5">
                {agora?.metrics.activeRooms ?? 0}
              </div>
            </div>
            <div className="rounded-xl bg-white/[0.03] border border-white/5 p-3">
              <div className="text-[10px] text-[#8E82B3] uppercase font-bold">Participants</div>
              <div className="text-lg font-extrabold text-white mt-0.5">
                {agora?.metrics.connectedParticipants ?? 0}
              </div>
            </div>
            <div className="rounded-xl bg-white/[0.03] border border-white/5 p-3">
              <div className="text-[10px] text-[#8E82B3] uppercase font-bold">Failures</div>
              <div className="text-lg font-extrabold text-rose-300 mt-0.5">
                {agora?.metrics.connectionFailures ?? 0}
              </div>
            </div>
            <div className="rounded-xl bg-white/[0.03] border border-white/5 p-3">
              <div className="text-[10px] text-[#8E82B3] uppercase font-bold">Avg Quality</div>
              <div className="text-lg font-extrabold text-emerald-300 mt-0.5">
                {agora?.metrics.averageQualityScore !== null &&
                agora?.metrics.averageQualityScore !== undefined
                  ? `${agora.metrics.averageQualityScore}/5`
                  : 'N/A'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#9A8FBC] border-t border-white/5">
            <span>
              Server: <strong className="text-white">{agora?.health.serverAvailable ? 'Available' : 'Offline'}</strong> • API:{' '}
              <strong className="text-white">{agora?.health.apiReachable ? 'Connected' : 'Unreachable'}</strong>
            </span>
            <span>Last Check: {formatDateTime(agora?.health.checkedAt)}</span>
          </div>
        </div>

        {/* Cloudflare SFU Card */}
        <div className="rounded-2xl bg-[#130E24] border border-white/10 p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center">
                <Server className="w-5 h-5 text-orange-400" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-extrabold text-white">Cloudflare WebRTC SFU (Realtime)</h3>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      config?.cloudflareEnabled
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'bg-white/10 text-[#9A8FBC]'
                    }`}
                  >
                    {config?.cloudflareEnabled ? 'ENABLED' : 'DISABLED'}
                  </span>
                </div>
                <p className="text-[11px] text-[#9A8FBC] mt-0.5">{cf?.health.details}</p>
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold uppercase ${getHealthBadgeClasses(
                cf?.health.status || 'unconfigured'
              )}`}
            >
              {cf?.health.status || 'unconfigured'}
            </span>
          </div>

          {cf?.health.missingEnvVars && cf.health.missingEnvVars.length > 0 && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-[11px] text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Backend Environment Variables Required:</span>{' '}
                {cf.health.missingEnvVars.join(', ')}. Configure these in your server environment (never in frontend/APK), then run a Cloudflare Health Check.
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl bg-white/[0.03] border border-white/5 p-3">
              <div className="text-[10px] text-[#8E82B3] uppercase font-bold">Active Rooms</div>
              <div className="text-lg font-extrabold text-white mt-0.5">
                {cf?.metrics.activeRooms ?? 0}
                {(cf?.metrics.activeTestRooms ?? 0) > 0 && (
                  <span className="text-[10px] text-sky-300 ml-1">
                    (+{cf?.metrics.activeTestRooms} test)
                  </span>
                )}
              </div>
            </div>
            <div className="rounded-xl bg-white/[0.03] border border-white/5 p-3">
              <div className="text-[10px] text-[#8E82B3] uppercase font-bold">Participants</div>
              <div className="text-lg font-extrabold text-white mt-0.5">
                {cf?.metrics.connectedParticipants ?? 0}
              </div>
            </div>
            <div className="rounded-xl bg-white/[0.03] border border-white/5 p-3">
              <div className="text-[10px] text-[#8E82B3] uppercase font-bold">Failures</div>
              <div className="text-lg font-extrabold text-rose-300 mt-0.5">
                {cf?.metrics.connectionFailures ?? 0}
              </div>
            </div>
            <div className="rounded-xl bg-white/[0.03] border border-white/5 p-3">
              <div className="text-[10px] text-[#8E82B3] uppercase font-bold">Avg Latency</div>
              <div className="text-lg font-extrabold text-sky-300 mt-0.5">
                {cf?.metrics.averageLatencyMs !== null && cf?.metrics.averageLatencyMs !== undefined
                  ? `${cf.metrics.averageLatencyMs}ms`
                  : cf?.health.latencyMs !== null && cf?.health.latencyMs !== undefined
                  ? `${cf.health.latencyMs}ms`
                  : 'N/A'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#9A8FBC] border-t border-white/5">
            <span>
              Endpoint: <strong className="text-white">{cf?.health.endpointHost || 'rtc.live.cloudflare.com'}</strong> • API:{' '}
              <strong className="text-white">{cf?.health.apiReachable ? 'Reachable' : 'Not Verified'}</strong>
            </span>
            <span>Last Check: {formatDateTime(cf?.health.checkedAt)}</span>
          </div>
        </div>
      </div>

      {/* Engine Selection & Admin Actions */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 rounded-2xl bg-[#130E24] border border-white/10 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              <Zap className="w-4 h-4 text-purple-400" />
              Engine Selection & Admin Controls
            </h3>
            <span className="text-[11px] text-[#9A8FBC]">
              Next new room routes to:{' '}
              <strong className="text-emerald-300">{status?.effectiveNewRoomEngine || 'AGORA'}</strong>
            </span>
          </div>

          {/* 3 Operating Mode Selector Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(
              [
                {
                  mode: 'AGORA_ONLY' as RtcSwitchingMode,
                  title: 'Agora RTC',
                  subtitle: 'Permanent default — all rooms use Agora',
                },
                {
                  mode: 'CLOUDFLARE_ONLY' as RtcSwitchingMode,
                  title: 'Cloudflare WebRTC SFU',
                  subtitle: 'Manual switch — new rooms use Cloudflare SFU',
                },
                {
                  mode: 'AUTOMATIC' as RtcSwitchingMode,
                  title: 'Automatic Switching',
                  subtitle: 'Agora primary; auto-failover new rooms to Cloudflare',
                },
              ] as const
            ).map((opt) => {
              const selected = config?.switchingMode === opt.mode;
              return (
                <button
                  key={opt.mode}
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleSelectMode(opt.mode)}
                  className={`text-left p-3.5 rounded-xl border transition-all ${
                    selected
                      ? 'bg-purple-600/20 border-purple-400 text-white shadow-md shadow-purple-950/40'
                      : 'bg-white/[0.02] border-white/10 text-[#C6BFE0] hover:bg-white/[0.05]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold">{opt.title}</span>
                    {selected && <CheckCircle2 className="w-4 h-4 text-purple-300 shrink-0" />}
                  </div>
                  <p className="text-[11px] text-[#9A8FBC] mt-1">{opt.subtitle}</p>
                </button>
              );
            })}
          </div>

          {/* Complete Admin Action Buttons */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleSetAgoraDefault()}
              className="px-3 py-2.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-200 text-xs font-bold transition"
            >
              Set Agora as Default
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleSetCloudflareDefault()}
              className="px-3 py-2.5 rounded-xl bg-orange-600/20 hover:bg-orange-600/30 border border-orange-500/40 text-orange-200 text-xs font-bold transition"
            >
              Set Cloudflare as Default
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                void (config?.cloudflareEnabled
                  ? handleDisableCloudflare()
                  : handleEnableCloudflare())
              }
              className={`px-3 py-2.5 rounded-xl border text-xs font-bold transition ${
                config?.cloudflareEnabled
                  ? 'bg-rose-600/20 hover:bg-rose-600/30 border-rose-500/40 text-rose-200'
                  : 'bg-sky-600/20 hover:bg-sky-600/30 border-sky-500/40 text-sky-200'
              }`}
            >
              {config?.cloudflareEnabled ? 'Disable Cloudflare' : 'Enable Cloudflare'}
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleActivateAutomatic()}
              className="px-3 py-2.5 rounded-xl bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/40 text-purple-200 text-xs font-bold transition"
            >
              Activate Automatic
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleHealthCheck('CLOUDFLARE_SFU')}
              className="px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
            >
              <Activity className="w-3.5 h-3.5 text-orange-300" />
              Cloudflare Health Check
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleConnectionTest('CLOUDFLARE_SFU')}
              className="px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
            >
              <Wifi className="w-3.5 h-3.5 text-sky-300" />
              Test Cloudflare RTC
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleConnectionTest('AGORA')}
              className="px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
              Test Agora RTC
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleToggleMaintenance()}
              className={`px-3 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                config?.maintenanceMode
                  ? 'bg-amber-600/30 border-amber-400 text-amber-200'
                  : 'bg-white/5 hover:bg-white/10 border-white/15 text-[#C6BFE0]'
              }`}
            >
              <PauseCircle className="w-3.5 h-3.5" />
              {config?.maintenanceMode ? 'Maintenance ON' : 'Maintenance Mode'}
            </button>
          </div>

          {lastConnectionTestResult && (
            <div
              className={`rounded-xl p-3 border text-xs flex items-center justify-between gap-3 ${
                lastConnectionTestResult.success
                  ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
                  : 'bg-rose-500/10 border-rose-500/35 text-rose-200'
              }`}
            >
              <div>
                <strong>{lastConnectionTestResult.engine} Test:</strong>{' '}
                {lastConnectionTestResult.message}
                {lastConnectionTestResult.sessionPreview && (
                  <span className="ml-2 text-white/70">
                    (Session: {lastConnectionTestResult.sessionPreview})
                  </span>
                )}
              </div>
              <span className="text-[10px] opacity-80 shrink-0">
                {lastConnectionTestResult.latencyMs !== null
                  ? `${lastConnectionTestResult.latencyMs}ms`
                  : ''}
              </span>
            </div>
          )}
        </div>

        {/* Failover Thresholds & Honest Agora Quota Card */}
        <div className="rounded-2xl bg-[#130E24] border border-white/10 p-5 space-y-4">
          <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            Failover Thresholds & Usage
          </h3>

          {quota && (
            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#A59BC4] font-semibold">Tracked Agora Minutes (Month)</span>
                <span className="text-white font-extrabold">
                  {quota.trackedAgoraMinutesThisMonth} / {quota.configuredAgoraMinutesLimit} min (
                  {quota.usagePercent}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    quota.thresholdReached
                      ? 'bg-rose-500'
                      : quota.warningReached
                      ? 'bg-amber-400'
                      : 'bg-emerald-400'
                  }`}
                  style={{ width: `${Math.min(100, quota.usagePercent)}%` }}
                />
              </div>
              <p className="text-[10px] text-[#8E82B3] leading-relaxed">
                {quota.externalProviderNote}
              </p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <label className="space-y-1">
              <span className="text-[10px] text-[#9A8FBC] font-semibold">Rooms Warning</span>
              <input
                type="number"
                min={1}
                value={thresholds.agoraConcurrentRoomsWarning}
                onChange={(e) =>
                  setThresholds((p) => ({
                    ...p,
                    agoraConcurrentRoomsWarning: Number(e.target.value) || 1,
                  }))
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0D0819] border border-white/15 text-white text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-[#9A8FBC] font-semibold">Auto-Switch Rooms</span>
              <input
                type="number"
                min={1}
                value={thresholds.agoraConcurrentRoomsLimit}
                onChange={(e) =>
                  setThresholds((p) => ({
                    ...p,
                    agoraConcurrentRoomsLimit: Number(e.target.value) || 1,
                  }))
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0D0819] border border-white/15 text-white text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-[#9A8FBC] font-semibold">Participants Limit</span>
              <input
                type="number"
                min={2}
                value={thresholds.agoraConcurrentParticipantsLimit}
                onChange={(e) =>
                  setThresholds((p) => ({
                    ...p,
                    agoraConcurrentParticipantsLimit: Number(e.target.value) || 2,
                  }))
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0D0819] border border-white/15 text-white text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-[#9A8FBC] font-semibold">Monthly Mins Limit</span>
              <input
                type="number"
                min={100}
                value={thresholds.agoraMonthlyMinutesLimit}
                onChange={(e) =>
                  setThresholds((p) => ({
                    ...p,
                    agoraMonthlyMinutesLimit: Number(e.target.value) || 100,
                  }))
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0D0819] border border-white/15 text-white text-xs"
              />
            </label>
          </div>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleSaveThresholds()}
            className="w-full py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-xs font-extrabold text-white flex items-center justify-center gap-1.5 transition"
          >
            <Save className="w-3.5 h-3.5" />
            Save Failover Thresholds
          </button>
        </div>
      </div>

      {/* Isolated Cloudflare SFU Testing Mode Console */}
      <div className="rounded-2xl bg-[#130E24] border border-sky-500/30 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-sky-400" />
              Isolated Cloudflare WebRTC SFU Testing Console (Admin Only)
            </h3>
            <p className="text-[11px] text-[#9A8FBC] mt-0.5">
              Test real Cloudflare Realtime SFU audio/video, multi-device joins, host vs. audience roles, and reconnect recovery without touching Agora production users.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-500/35 text-sky-200 text-[11px] font-bold uppercase self-start">
            WebRTC State: {testConnState}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5 space-y-1">
            <label className="text-[10px] text-[#9A8FBC] font-bold uppercase">
              Isolated Test Room ID (Blank = Auto-Create, or Paste from 2nd Device)
            </label>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={testRoomIdInput}
                onChange={(e) => setTestRoomIdInput(e.target.value)}
                placeholder="cf_test_..."
                className="flex-1 px-3 py-2 rounded-xl bg-[#0D0819] border border-white/15 text-xs text-white"
              />
              <button
                type="button"
                onClick={copyTestRoomId}
                disabled={!testRoomIdInput.trim()}
                className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-white text-xs"
                title="Copy Test Room ID"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="md:col-span-3 space-y-1">
            <label className="text-[10px] text-[#9A8FBC] font-bold uppercase">Test Role</label>
            <select
              value={testRole}
              onChange={(e) => setTestRole(e.target.value as RtcClientRole)}
              disabled={Boolean(activeTestRoomId)}
              className="w-full px-3 py-2 rounded-xl bg-[#0D0819] border border-white/15 text-xs text-white"
            >
              <option value="host">Host / Broadcaster (Mic + Cam)</option>
              <option value="speaker">Speaker (Audio)</option>
              <option value="audience">Audience (Subscribe Only)</option>
            </select>
          </div>

          <div className="md:col-span-4 flex flex-wrap gap-2">
            {!activeTestRoomId ? (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleCreateAndJoinTestRoom()}
                className="flex-1 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-extrabold text-white flex items-center justify-center gap-1.5 transition"
              >
                <Play className="w-3.5 h-3.5" />
                Start / Join Test Room
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleLeaveTestRoom(false)}
                  className="flex-1 px-3 py-2 rounded-xl bg-amber-600/25 hover:bg-amber-600/35 border border-amber-500/40 text-amber-200 text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Square className="w-3.5 h-3.5" />
                  Leave
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleLeaveTestRoom(true)}
                  className="px-3 py-2 rounded-xl bg-rose-600/25 hover:bg-rose-600/35 border border-rose-500/40 text-rose-200 text-xs font-bold"
                >
                  End Room
                </button>
              </>
            )}
          </div>
        </div>

        {/* Media Controls & Live Telemetry while in Test Room */}
        {activeTestRoomId && (
          <div className="space-y-4 pt-2 border-t border-white/10">
            <div className="flex flex-wrap items-center gap-2">
              {testRole !== 'audience' && (
                <>
                  <button
                    type="button"
                    onClick={() => void handleToggleTestMic()}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 ${
                      testMicMuted
                        ? 'bg-rose-500/20 border-rose-500/40 text-rose-200'
                        : 'bg-emerald-500/20 border-emerald-500/40 text-emerald-200'
                    }`}
                  >
                    {testMicMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                    {testMicMuted ? 'Mic Muted' : 'Mic Live'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleTestCamera()}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 ${
                      testCameraOn
                        ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-200'
                        : 'bg-white/5 border-white/15 text-[#A59BC4]'
                    }`}
                  >
                    {testCameraOn ? (
                      <Camera className="w-3.5 h-3.5" />
                    ) : (
                      <CameraOff className="w-3.5 h-3.5" />
                    )}
                    {testCameraOn ? 'Camera On' : 'Camera Off'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void rtcEngineManager.getCloudflareService().switchCamera()}
                    className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold text-white flex items-center gap-1.5"
                  >
                    <SwitchCamera className="w-3.5 h-3.5" />
                    Switch Cam
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={handleToggleTestSpeaker}
                className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold text-white flex items-center gap-1.5"
              >
                {testSpeakerMuted ? (
                  <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                )}
                {testSpeakerMuted ? 'Speaker Muted' : 'Speaker On'}
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleSimulateReconnect()}
                className="px-3 py-1.5 rounded-lg bg-purple-600/25 hover:bg-purple-600/35 border border-purple-500/40 text-purple-200 text-xs font-bold flex items-center gap-1.5"
              >
                <WifiOff className="w-3.5 h-3.5" />
                Test Reconnect Recovery
              </button>
            </div>

            {/* Video Preview + Live WebRTC getStats() Metrics */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
              <div className="rounded-xl bg-[#0B0716] border border-white/10 overflow-hidden aspect-video relative">
                <div ref={localVideoRef} className="w-full h-full" />
                <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/70 text-[10px] font-bold text-white">
                  Local Preview ({testRole})
                </span>
              </div>

              <div className="rounded-xl bg-[#0B0716] border border-white/10 p-3 space-y-2">
                <div className="text-[11px] font-bold text-sky-300">
                  Remote Participants ({testRemoteParticipants.length})
                </div>
                {testRemoteParticipants.length === 0 ? (
                  <p className="text-[11px] text-[#8E82B3]">
                    Waiting for a 2nd participant to join Test Room ID <code className="text-white">{activeTestRoomId}</code>...
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2">
                    {testRemoteParticipants.map((p) => (
                      <div
                        key={p.userId}
                        className="rounded-lg bg-white/5 border border-white/10 p-2 space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-white truncate">
                            {p.userName || p.userId}
                          </span>
                          <span className="text-emerald-300 text-[10px]">
                            {p.hasAudio ? 'Audio' : ''} {p.hasVideo ? 'Video' : ''}
                          </span>
                        </div>
                        {p.hasVideo && (
                          <div
                            ref={(el) => {
                              if (el) remoteVideoRefs.current.set(p.userId, el);
                              else remoteVideoRefs.current.delete(p.userId);
                            }}
                            className="w-full aspect-video rounded bg-black overflow-hidden"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-[#0B0716] border border-white/10 p-3 space-y-2">
                <div className="text-[11px] font-bold text-emerald-300">
                  Live WebRTC Telemetry (getStats)
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="p-2 rounded bg-white/[0.03]">
                    <div className="text-[#8E82B3] text-[10px]">RTT Latency</div>
                    <div className="font-extrabold text-white">
                      {testStats?.rttMs !== null && testStats?.rttMs !== undefined
                        ? `${testStats.rttMs} ms`
                        : 'Measuring...'}
                    </div>
                  </div>
                  <div className="p-2 rounded bg-white/[0.03]">
                    <div className="text-[#8E82B3] text-[10px]">Packet Loss</div>
                    <div className="font-extrabold text-white">
                      {testStats?.packetLossPercent !== null &&
                      testStats?.packetLossPercent !== undefined
                        ? `${testStats.packetLossPercent}%`
                        : '0%'}
                    </div>
                  </div>
                  <div className="p-2 rounded bg-white/[0.03]">
                    <div className="text-[#8E82B3] text-[10px]">Audio / Video</div>
                    <div className="font-extrabold text-white">
                      {testStats?.audioBitrateKbps ?? 0} / {testStats?.videoBitrateKbps ?? 0} kbps
                    </div>
                  </div>
                  <div className="p-2 rounded bg-white/[0.03]">
                    <div className="text-[#8E82B3] text-[10px]">ICE / Quality</div>
                    <div className="font-extrabold text-emerald-300">
                      {testStats?.iceConnectionState || testConnState} ({testStats?.qualityScore ?? '-'}/5)
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {testStatusNote && (
          <div className="text-[11px] text-[#B5ACD4] bg-white/[0.03] border border-white/5 rounded-lg px-3 py-2">
            {testStatusNote}
          </div>
        )}
      </div>

      {/* Active Sticky Room Bindings & Audit Logs */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-[#130E24] border border-white/10 p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
            <Radio className="w-4 h-4 text-emerald-400" />
            Active Sticky Room Engine Assignments ({analytics?.activeRoomBindings.length ?? 0})
          </h3>
          {!analytics?.activeRoomBindings.length ? (
            <p className="text-xs text-[#8E82B3]">
              No active RTC rooms right now. Newly created rooms will appear here with their locked engine.
            </p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {analytics.activeRoomBindings.map((b) => (
                <div
                  key={b.roomId}
                  className="rounded-xl bg-white/[0.03] border border-white/5 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-white truncate">{b.roomId}</div>
                    <div className="text-[10px] text-[#8E82B3]">
                      Kind: {b.roomKind} • Participants: {b.participantIds.length}
                      {b.isTestRoom ? ' • ISOLATED TEST' : ''}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-extrabold shrink-0 ${
                      b.rtcEngine === 'CLOUDFLARE_SFU'
                        ? 'bg-orange-500/20 text-orange-300'
                        : 'bg-emerald-500/20 text-emerald-300'
                    }`}
                  >
                    {b.rtcEngine}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-[#130E24] border border-white/10 p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
            <History className="w-4 h-4 text-purple-400" />
            RTC Engine Audit Logs ({analytics?.recentAuditLogs.length ?? 0})
          </h3>
          {!analytics?.recentAuditLogs.length ? (
            <p className="text-xs text-[#8E82B3]">No RTC configuration actions recorded yet.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {analytics.recentAuditLogs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl bg-white/[0.03] border border-white/5 px-3 py-2 space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white">{log.action}</span>
                    <span
                      className={`text-[10px] font-bold ${
                        log.success ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {log.success ? 'SUCCESS' : 'BLOCKED/FAILED'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#B5ACD4]">{log.details}</p>
                  <div className="text-[10px] text-[#7E73A3] flex items-center justify-between">
                    <span>{log.adminEmail}</span>
                    <span>{formatDateTime(log.timestamp)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
