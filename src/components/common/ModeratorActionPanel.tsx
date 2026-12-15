import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  History,
  PowerOff,
  Radio,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Tv,
  Unlock,
  X,
} from 'lucide-react';
import {
  TargetModerationSnapshot,
  fetchTargetModerationStatus,
  formatBanCountdown,
  moderatorDropOrBanParty,
  moderatorSetAppSuspension,
  moderatorSetIdBlock,
  moderatorShutdownOrBanLive,
  moderatorUnbanLive,
  moderatorUnbanParty,
  subscribeRecentModerationActions,
} from '../../services/platformModerationService';
import { ModerationActionRecord } from '../../types';

export interface ModeratorActionPanelProps {
  targetUser: {
    id: string;
    name: string;
    displayId?: string;
  };
  currentUserId?: string;
  /** Pass when currently inside a Live Stream (enables instant Turn Off Live / 24h Live Ban) */
  liveContext?: {
    streamId: string;
    streamTitle?: string;
    hostId: string;
  } | null;
  /** Pass when currently inside a Party Room (enables instant Drop Party / 24h Party Ban) */
  partyContext?: {
    roomId: string;
    roomTitle?: string;
    hostId: string;
  } | null;
  onBroadcastTerminated?: (kind: 'live' | 'party') => void;
  onToast?: (msg: string) => void;
  compact?: boolean;
  /** Granular permission: Suspend from App & Block/Unblock ID */
  canBanId?: boolean;
  /** Granular permission: Turn Off / Ban Live & Drop / Ban Party */
  canDropBroadcast?: boolean;
}

/**
 * Compact, high-contrast on-broadcast Moderation Control Panel.
 * Rendered ONLY when the signed-in user has active Suspend/Ban ID or Drop Broadcast powers.
 */
export const ModeratorActionPanel: React.FC<ModeratorActionPanelProps> = ({
  targetUser,
  currentUserId,
  liveContext,
  partyContext,
  onBroadcastTerminated,
  onToast,
  compact = false,
  canBanId = true,
  canDropBroadcast = true,
}) => {
  const [snapshot, setSnapshot] = useState<TargetModerationSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [reason, setReason] = useState('');
  const [suspendDuration, setSuspendDuration] = useState<24 | 168 | 0>(24);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadSnapshot = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchTargetModerationStatus(targetUser.id);
      setSnapshot(data);
    } finally {
      setLoading(false);
    }
  }, [targetUser.id]);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  // Never show enforcement actions against yourself or when user holds no moderation powers
  if (
    !targetUser.id ||
    (currentUserId && targetUser.id === currentUserId) ||
    (!canBanId && !canDropBroadcast)
  ) {
    return null;
  }

  const now = Date.now();
  const isSuspended =
    snapshot?.accountStatus === 'suspended' &&
    (!snapshot.suspendedUntil || snapshot.suspendedUntil > now);
  const isBlocked = Boolean(snapshot?.isBlocked || snapshot?.accountStatus === 'blocked');
  const isLiveBanned = Boolean(snapshot?.liveBannedUntil && snapshot.liveBannedUntil > now);
  const isPartyBanned = Boolean(snapshot?.partyBannedUntil && snapshot.partyBannedUntil > now);
  const isProtectedVisibly =
    snapshot?.isAdmin ||
    snapshot?.publicStaffBadge === 'official_moderator' ||
    snapshot?.publicStaffBadge === 'official_id';

  const isTargetLiveHost = Boolean(liveContext && liveContext.hostId === targetUser.id);
  const isTargetPartyHost = Boolean(partyContext && partyContext.hostId === targetUser.id);

  const runAction = async (
    key: string,
    fn: () => Promise<{ success: boolean; error?: string }>,
    successMsg: string,
    terminatedKind?: 'live' | 'party'
  ) => {
    setBusyAction(key);
    setFeedback(null);
    try {
      const res = await fn();
      if (!res.success) {
        const errText = res.error || 'Action failed.';
        setFeedback({ type: 'err', text: errText });
        onToast?.(errText);
      } else {
        setFeedback({ type: 'ok', text: successMsg });
        onToast?.(successMsg);
        await loadSnapshot();
        if (terminatedKind) {
          onBroadcastTerminated?.(terminatedKind);
        }
      }
    } finally {
      setBusyAction(null);
    }
  };

  const displayId = snapshot?.displayId || targetUser.displayId || targetUser.id.slice(0, 6).toUpperCase();

  return (
    <div
      className={`rounded-2xl bg-gradient-to-b from-[#170F2B] to-[#100A1F] border border-emerald-400/35 ${
        compact ? 'p-3 space-y-2.5' : 'p-3.5 space-y-3'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="text-[11px] font-black uppercase tracking-wider text-emerald-300 truncate">
            Moderator Controls
          </span>
        </div>
        <span className="text-[10px] font-mono text-white/50 shrink-0">ID: {displayId}</span>
      </div>

      {/* Protected Staff Guard */}
      {isProtectedVisibly ? (
        <div className="rounded-xl bg-amber-500/10 border border-amber-400/35 px-3 py-2 text-[11px] text-amber-200 flex items-center gap-2">
          <Shield className="w-4 h-4 text-amber-300 shrink-0" />
          <span>Protected Official / Moderator account — cannot be suspended, blocked, or kicked.</span>
        </div>
      ) : (
        <>
          {/* Live Status Indicators */}
          {!loading && (isSuspended || isBlocked || isLiveBanned || isPartyBanned) && (
            <div className="flex flex-wrap gap-1.5">
              {isSuspended && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-200">
                  Suspended {snapshot?.suspendedUntil ? `(${formatBanCountdown(snapshot.suspendedUntil)})` : '(Permanent)'}
                </span>
              )}
              {isBlocked && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-500/20 border border-rose-400/40 text-rose-200">
                  ID Blocked
                </span>
              )}
              {isLiveBanned && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-500/20 border border-rose-400/40 text-rose-200">
                  Live Banned ({formatBanCountdown(snapshot?.liveBannedUntil)})
                </span>
              )}
              {isPartyBanned && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-orange-500/20 border border-orange-400/40 text-orange-200">
                  Party Banned ({formatBanCountdown(snapshot?.partyBannedUntil)})
                </span>
              )}
            </div>
          )}

          {/* Optional Reason Input */}
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason (optional — sent in instant notification)..."
            maxLength={180}
            className="w-full px-3 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11px] text-white placeholder-white/40 focus:outline-none focus:border-emerald-400/60"
          />

          {/* Feedback Banner */}
          {feedback && (
            <div
              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold flex items-center gap-1.5 ${
                feedback.type === 'ok'
                  ? 'bg-emerald-500/15 border border-emerald-400/40 text-emerald-200'
                  : 'bg-rose-500/15 border border-rose-400/40 text-rose-200'
              }`}
            >
              {feedback.type === 'ok' ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="leading-snug">{feedback.text}</span>
            </div>
          )}

          {/* 1. Suspend from App + Block/Unblock ID (Requires canBanId) */}
          {canBanId && (
          <div className="space-y-1.5">
            {!isSuspended && (
              <div className="flex items-center gap-1">
                <span className="text-[10px] text-white/50 mr-1">Suspend:</span>
                {([
                  { label: '24h', val: 24 as const },
                  { label: '7d', val: 168 as const },
                  { label: 'Perm', val: 0 as const },
                ]).map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setSuspendDuration(opt.val)}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold border transition-colors ${
                      suspendDuration === opt.val
                        ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                        : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              {isSuspended ? (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() =>
                    void runAction(
                      'unsuspend',
                      () =>
                        moderatorSetAppSuspension({
                          targetUid: targetUser.id,
                          targetName: targetUser.name,
                          targetDisplayId: displayId,
                          suspended: false,
                          reason,
                        }),
                      `${targetUser.name} unsuspended from app.`
                    )
                  }
                  className="py-2 px-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200 text-[11px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Unlock className="w-3.5 h-3.5 shrink-0" />
                  <span>Unsuspend</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() =>
                    void runAction(
                      'suspend',
                      () =>
                        moderatorSetAppSuspension({
                          targetUid: targetUser.id,
                          targetName: targetUser.name,
                          targetDisplayId: displayId,
                          suspended: true,
                          durationHours: suspendDuration,
                          reason,
                        }),
                      `${targetUser.name} suspended from app.`
                    )
                  }
                  className="py-2 px-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-amber-200 text-[11px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>Suspend App</span>
                </button>
              )}

              {isBlocked ? (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() =>
                    void runAction(
                      'unblock_id',
                      () =>
                        moderatorSetIdBlock({
                          targetUid: targetUser.id,
                          targetName: targetUser.name,
                          targetDisplayId: displayId,
                          blocked: false,
                          reason,
                        }),
                      `${targetUser.name}'s ID unblocked.`
                    )
                  }
                  className="py-2 px-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200 text-[11px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Unlock className="w-3.5 h-3.5 shrink-0" />
                  <span>Unblock ID</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() =>
                    void runAction(
                      'block_id',
                      () =>
                        moderatorSetIdBlock({
                          targetUid: targetUser.id,
                          targetName: targetUser.name,
                          targetDisplayId: displayId,
                          blocked: true,
                          reason,
                        }),
                      `${targetUser.name}'s ID blocked globally.`
                    )
                  }
                  className="py-2 px-2.5 rounded-xl bg-rose-600/25 hover:bg-rose-600/40 border border-rose-500/50 text-rose-200 text-[11px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Ban className="w-3.5 h-3.5 shrink-0" />
                  <span>Block ID</span>
                </button>
              )}
            </div>
          </div>
          )}

          {/* 2. Live Stream & Party Room Controls (Requires canDropBroadcast) */}
          {canDropBroadcast && (
          <div className="grid grid-cols-2 gap-2">
            {isLiveBanned ? (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  void runAction(
                    'unban_live',
                    () =>
                      moderatorUnbanLive({
                        targetUid: targetUser.id,
                        targetName: targetUser.name,
                        targetDisplayId: displayId,
                        reason,
                      }),
                    `${targetUser.name}'s Live Stream unbanned.`
                  )
                }
                className="py-2 px-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200 text-[11px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Tv className="w-3.5 h-3.5 shrink-0" />
                <span>Unban Live</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  void runAction(
                    'ban_live_24h',
                    () =>
                      moderatorShutdownOrBanLive({
                        streamId: isTargetLiveHost ? liveContext?.streamId : undefined,
                        streamTitle: isTargetLiveHost ? liveContext?.streamTitle : undefined,
                        targetUid: targetUser.id,
                        targetName: targetUser.name,
                        targetDisplayId: displayId,
                        ban24h: true,
                        reason,
                      }),
                    `${targetUser.name}'s Live Stream turned off & banned for 24h.`,
                    isTargetLiveHost ? 'live' : undefined
                  )
                }
                className="py-2 px-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/45 text-rose-100 text-[11px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <PowerOff className="w-3.5 h-3.5 shrink-0" />
                <span>{isTargetLiveHost ? 'End & Ban Live 24h' : 'Ban Live (24h)'}</span>
              </button>
            )}

            {/* Party Room Controls (Drop Party / Ban Party 24h / Unban Party) */}
            {isPartyBanned ? (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  void runAction(
                    'unban_party',
                    () =>
                      moderatorUnbanParty({
                        targetUid: targetUser.id,
                        targetName: targetUser.name,
                        targetDisplayId: displayId,
                        reason,
                      }),
                    `${targetUser.name}'s Party Room unbanned.`
                  )
                }
                className="py-2 px-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200 text-[11px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Radio className="w-3.5 h-3.5 shrink-0" />
                <span>Unban Party</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  void runAction(
                    'ban_party_24h',
                    () =>
                      moderatorDropOrBanParty({
                        roomId: isTargetPartyHost ? partyContext?.roomId : undefined,
                        roomTitle: isTargetPartyHost ? partyContext?.roomTitle : undefined,
                        targetUid: targetUser.id,
                        targetName: targetUser.name,
                        targetDisplayId: displayId,
                        ban24h: true,
                        reason,
                      }),
                    `${targetUser.name}'s Party Room dropped & banned for 24h.`,
                    isTargetPartyHost ? 'party' : undefined
                  )
                }
                className="py-2 px-2.5 rounded-xl bg-orange-500/20 hover:bg-orange-500/35 border border-orange-400/45 text-orange-100 text-[11px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                <span>{isTargetPartyHost ? 'Drop & Ban Party 24h' : 'Ban Party (24h)'}</span>
              </button>
            )}
          </div>
          )}

          {/* Instant Turn-Off without 24h Ban when viewing host's active Live or Party */}
          {canDropBroadcast && (isTargetLiveHost || isTargetPartyHost) && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => {
                if (isTargetLiveHost && liveContext) {
                  void runAction(
                    'end_live_only',
                    () =>
                      moderatorShutdownOrBanLive({
                        streamId: liveContext.streamId,
                        streamTitle: liveContext.streamTitle,
                        targetUid: targetUser.id,
                        targetName: targetUser.name,
                        targetDisplayId: displayId,
                        ban24h: false,
                        reason,
                      }),
                    `Live Stream turned off immediately.`,
                    'live'
                  );
                } else if (isTargetPartyHost && partyContext) {
                  void runAction(
                    'drop_party_only',
                    () =>
                      moderatorDropOrBanParty({
                        roomId: partyContext.roomId,
                        roomTitle: partyContext.roomTitle,
                        targetUid: targetUser.id,
                        targetName: targetUser.name,
                        targetDisplayId: displayId,
                        ban24h: false,
                        reason,
                      }),
                    `Party Room closed immediately.`,
                    'party'
                  );
                }
              }}
              className="w-full py-1.5 px-3 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-white/90 text-[11px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <PowerOff className="w-3.5 h-3.5 text-rose-300" />
              <span>
                {isTargetLiveHost ? 'Turn Off Live Only (No 24h Ban)' : 'Drop Party Only (No 24h Ban)'}
              </span>
            </button>
          )}
        </>
      )}
    </div>
  );
};

interface ModeratorHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  roleLabel: string;
  onToast?: (msg: string) => void;
  canBanId?: boolean;
  canDropBroadcast?: boolean;
}

/**
 * Recent Actions & Quick-Unban Hub for active staff with moderation permissions.
 */
export const ModeratorHubModal: React.FC<ModeratorHubModalProps> = ({
  isOpen,
  onClose,
  roleLabel,
  onToast,
  canBanId = true,
  canDropBroadcast = true,
}) => {
  const [actions, setActions] = useState<ModerationActionRecord[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    return subscribeRecentModerationActions((list) => setActions(list));
  }, [isOpen]);

  if (!isOpen) return null;

  const handleLift = async (act: ModerationActionRecord) => {
    setBusyId(act.id);
    try {
      let res: { success: boolean; error?: string } = { success: false, error: 'Unsupported action.' };
      if (act.actionType === 'ban_live_24h') {
        res = await moderatorUnbanLive({
          targetUid: act.targetUid,
          targetName: act.targetName,
          targetDisplayId: act.targetDisplayId,
        });
      } else if (act.actionType === 'ban_party_24h') {
        res = await moderatorUnbanParty({
          targetUid: act.targetUid,
          targetName: act.targetName,
          targetDisplayId: act.targetDisplayId,
        });
      } else if (act.actionType === 'suspend_app') {
        res = await moderatorSetAppSuspension({
          targetUid: act.targetUid,
          targetName: act.targetName,
          targetDisplayId: act.targetDisplayId,
          suspended: false,
        });
      } else if (act.actionType === 'block_id') {
        res = await moderatorSetIdBlock({
          targetUid: act.targetUid,
          targetName: act.targetName,
          targetDisplayId: act.targetDisplayId,
          blocked: false,
        });
      }
      if (!res.success) {
        onToast?.(res.error || 'Unable to lift restriction.');
      } else {
        onToast?.(`Restriction lifted for ${act.targetName}.`);
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[85vh] bg-[#130D24] border border-emerald-400/35 rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-2 bg-[#1A1230]">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-black text-white truncate">Moderation Control Hub</div>
              <div className="text-[11px] text-emerald-300 truncate">{roleLabel} · Active Powers</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 bg-[#0E091B] border-b border-white/10 text-[11px] text-white/75 leading-relaxed">
          Tap any user inside a <span className="text-white font-bold">Live Stream</span> or{' '}
          <span className="text-white font-bold">Party Room</span> to Suspend from App, Block/Unblock ID, Turn Off Live (24h Ban), or Drop Party (24h Ban). You can also lift recent bans below.
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-white/10">
          {actions.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <History className="w-7 h-7 text-white/25 mx-auto" />
              <div className="text-xs text-white/60">No moderation actions recorded yet.</div>
            </div>
          ) : (
            actions.map((act) => {
              const liftable =
                ((act.actionType === 'ban_live_24h' || act.actionType === 'ban_party_24h') &&
                  canDropBroadcast) ||
                ((act.actionType === 'suspend_app' || act.actionType === 'block_id') && canBanId);
              const countdown = act.expiresAt ? formatBanCountdown(act.expiresAt) : '';
              return (
                <div key={act.id} className="p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold text-white truncate">{act.targetName}</span>
                      <span className="text-[10px] font-mono text-amber-300">
                        ({act.targetDisplayId})
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-white/80 font-semibold uppercase">
                        {act.actionType.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="text-[11px] text-white/60 truncate mt-0.5">{act.reason}</div>
                    <div className="text-[10px] text-white/40 mt-0.5">
                      {act.createdAt ? new Date(act.createdAt).toLocaleString() : ''}
                      {countdown ? ` · ${countdown}` : ''}
                    </div>
                  </div>
                  {liftable && (
                    <button
                      type="button"
                      disabled={busyId === act.id}
                      onClick={() => void handleLift(act)}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/45 text-emerald-200 text-[11px] font-bold shrink-0 disabled:opacity-50"
                    >
                      {act.actionType === 'ban_live_24h'
                        ? 'Unban Live'
                        : act.actionType === 'ban_party_24h'
                          ? 'Unban Party'
                          : act.actionType === 'suspend_app'
                            ? 'Unsuspend'
                            : 'Unblock'}
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
