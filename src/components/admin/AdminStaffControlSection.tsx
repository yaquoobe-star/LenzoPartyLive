import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Ban,
  Check,
  CheckCircle2,
  Crown,
  EyeOff,
  Ghost,
  History,
  Lock,
  Radio,
  Search,
  Shield,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Tv,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { AdminUserRecord } from '../../services/adminService';
import {
  AppointableStaffRole,
  adminAppointPlatformStaff,
  adminRevokePlatformStaff,
  adminUpdatePlatformStaffPermissions,
  formatBanCountdown,
  getDefaultStaffPermissions,
  moderatorSetAppSuspension,
  moderatorSetIdBlock,
  moderatorUnbanLive,
  moderatorUnbanParty,
} from '../../services/platformModerationService';
import {
  ModerationActionRecord,
  PlatformStaffPermissions,
  PlatformStaffRecord,
} from '../../types';
import { StaffRoleTag } from '../common/StaffRoleTag';

interface AdminStaffControlSectionProps {
  mode: 'moderators' | 'official_ids' | 'ghost_ids';
  users: AdminUserRecord[];
  staffRecords: PlatformStaffRecord[];
  recentActions: ModerationActionRecord[];
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

const ACTION_LABELS: Record<ModerationActionRecord['actionType'], { label: string; color: string }> = {
  suspend_app: { label: 'Suspended from App', color: 'text-amber-300 bg-amber-500/15 border-amber-500/35' },
  unsuspend_app: { label: 'Unsuspended', color: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/35' },
  block_id: { label: 'ID Blocked', color: 'text-rose-300 bg-rose-500/15 border-rose-500/35' },
  unblock_id: { label: 'ID Unblocked', color: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/35' },
  end_live: { label: 'Live Turned Off', color: 'text-orange-300 bg-orange-500/15 border-orange-500/35' },
  ban_live_24h: { label: 'Live Banned 24h', color: 'text-rose-300 bg-rose-500/15 border-rose-500/35' },
  unban_live: { label: 'Live Unbanned', color: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/35' },
  drop_party: { label: 'Party Dropped', color: 'text-orange-300 bg-orange-500/15 border-orange-500/35' },
  ban_party_24h: { label: 'Party Banned 24h', color: 'text-rose-300 bg-rose-500/15 border-rose-500/35' },
  unban_party: { label: 'Party Unbanned', color: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/35' },
};

const POWER_DEFINITIONS: Array<{
  key: keyof PlatformStaffPermissions;
  shortLabel: string;
  label: string;
  description: string;
  activeClass: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    key: 'canPrivateMode',
    shortLabel: 'Private ID',
    label: 'Private ID / Ghost Entry',
    description:
      'Settings Ghost toggle, zero entry/leave notice, enter locked/private rooms & take any seat directly without approval',
    activeClass: 'bg-indigo-500/20 border-indigo-400/60 text-indigo-200',
    icon: Ghost,
  },
  {
    key: 'canDropBroadcast',
    shortLabel: 'Drop Broadcast',
    label: 'Drop / Shut Down Broadcasts',
    description: 'Turn Off Live Streams, Drop Party Rooms, and apply/lift 24h Live & Party bans',
    activeClass: 'bg-orange-500/20 border-orange-400/60 text-orange-200',
    icon: Radio,
  },
  {
    key: 'canBanId',
    shortLabel: 'Ban / Suspend ID',
    label: 'Suspend / Ban User IDs',
    description: 'Suspend/Unsuspend accounts from app and Block/Unblock user IDs globally',
    activeClass: 'bg-rose-500/20 border-rose-400/60 text-rose-200',
    icon: Ban,
  },
];

export const AdminStaffControlSection: React.FC<AdminStaffControlSectionProps> = ({
  mode,
  users,
  staffRecords,
  recentActions,
  onNotify,
  onError,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [moderatorType, setModeratorType] = useState<'official_moderator' | 'private_moderator'>(
    'official_moderator'
  );
  const [activeSubTab, setActiveSubTab] = useState<'roster' | 'actions'>('roster');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const targetAppointRole: AppointableStaffRole =
    mode === 'ghost_ids'
      ? 'ghost_id'
      : mode === 'official_ids'
        ? 'official_id'
        : moderatorType;

  const [selectedPermissions, setSelectedPermissions] = useState<PlatformStaffPermissions>(() =>
    getDefaultStaffPermissions(targetAppointRole)
  );

  // Reset default checkboxes cleanly whenever switching section mode or moderator type
  useEffect(() => {
    setSelectedPermissions(getDefaultStaffPermissions(targetAppointRole));
  }, [targetAppointRole]);

  const staffByUid = useMemo(() => {
    const map = new Map<string, PlatformStaffRecord>();
    staffRecords.forEach((rec) => {
      if (rec.active) map.set(rec.uid, rec);
    });
    return map;
  }, [staffRecords]);

  const officialModerators = useMemo(
    () => staffRecords.filter((r) => r.active && r.role === 'official_moderator'),
    [staffRecords]
  );

  const privateModerators = useMemo(
    () => staffRecords.filter((r) => r.active && r.role === 'private_moderator'),
    [staffRecords]
  );

  const officialIds = useMemo(
    () => staffRecords.filter((r) => r.active && r.role === 'official_id'),
    [staffRecords]
  );

  const ghostIds = useMemo(
    () => staffRecords.filter((r) => r.active && r.role === 'ghost_id'),
    [staffRecords]
  );

  const matchingUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? users.filter((u) => {
          return (
            u.fullName.toLowerCase().includes(q) ||
            u.username.toLowerCase().includes(q) ||
            u.displayId.toLowerCase().includes(q) ||
            u.email.toLowerCase().includes(q) ||
            u.uid.toLowerCase().includes(q)
          );
        })
      : users.slice(0, 18);
    return list.slice(0, 24);
  }, [users, searchQuery]);

  const selectedUser = useMemo(
    () => users.find((u) => u.uid === selectedUserId) || null,
    [users, selectedUserId]
  );

  const toggleDraftPermission = (key: keyof PlatformStaffPermissions) => {
    setSelectedPermissions((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleAppoint = async (user: AdminUserRecord, role: AppointableStaffRole) => {
    if (
      !selectedPermissions.canPrivateMode &&
      !selectedPermissions.canDropBroadcast &&
      !selectedPermissions.canBanId
    ) {
      onError('Select at least one permission checkbox before appointing.');
      return;
    }
    const key = `appoint_${user.uid}_${role}`;
    setBusyKey(key);
    try {
      const res = await adminAppointPlatformStaff({
        targetUid: user.uid,
        displayId: user.displayId,
        name: user.fullName || user.username || 'Lenzo User',
        username: user.username,
        avatar: user.profileImage,
        role,
        permissions: selectedPermissions,
      });
      if (!res.success) {
        onError(res.error || 'Failed to appoint role.');
      } else {
        const label =
          role === 'ghost_id'
            ? 'Ghost ID'
            : role === 'official_id'
              ? 'Lenzo Party Official ID'
              : role === 'official_moderator'
                ? 'Official Moderator (Visible Tag)'
                : 'Private Moderator (Hidden Tag)';
        onNotify(`${user.fullName} (ID: ${user.displayId}) appointed as ${label}.`);
        setSelectedUserId(null);
        setSearchQuery('');
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleExistingPermission = async (
    rec: PlatformStaffRecord,
    permKey: keyof PlatformStaffPermissions
  ) => {
    const nextPerms: PlatformStaffPermissions = {
      ...rec.permissions,
      [permKey]: !rec.permissions[permKey],
    };
    if (!nextPerms.canPrivateMode && !nextPerms.canDropBroadcast && !nextPerms.canBanId) {
      onError('At least one power must stay active. Use Remove/Revoke to remove all powers.');
      return;
    }
    const key = `perm_${rec.uid}_${permKey}`;
    setBusyKey(key);
    try {
      const res = await adminUpdatePlatformStaffPermissions({
        targetUid: rec.uid,
        targetName: rec.name,
        role: rec.role,
        permissions: nextPerms,
        currentGhostPrivateEnabled: rec.ghostPrivateEnabled,
      });
      if (!res.success) {
        onError(res.error || 'Failed to update permission.');
      } else {
        onNotify(`Updated permissions for ${rec.name} (ID: ${rec.displayId}).`);
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleRevoke = async (rec: PlatformStaffRecord) => {
    const key = `revoke_${rec.uid}`;
    setBusyKey(key);
    try {
      const res = await adminRevokePlatformStaff({
        targetUid: rec.uid,
        targetName: rec.name,
        previousRole: rec.role,
      });
      if (!res.success) {
        onError(res.error || 'Failed to revoke role.');
      } else {
        onNotify(`Removed privileges from ${rec.name} (ID: ${rec.displayId}).`);
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleSwitchModeratorType = async (
    rec: PlatformStaffRecord,
    nextRole: 'official_moderator' | 'private_moderator'
  ) => {
    const key = `switch_${rec.uid}`;
    setBusyKey(key);
    try {
      const res = await adminAppointPlatformStaff({
        targetUid: rec.uid,
        displayId: rec.displayId,
        name: rec.name,
        username: rec.username,
        avatar: rec.avatar,
        role: nextRole,
        permissions: rec.permissions,
      });
      if (!res.success) {
        onError(res.error || 'Failed to update moderator visibility.');
      } else {
        onNotify(
          `${rec.name} switched to ${
            nextRole === 'official_moderator'
              ? 'Official Moderator (Visible Tag)'
              : 'Private Moderator (Hidden Tag)'
          }.`
        );
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleQuickLiftFromLog = async (action: ModerationActionRecord) => {
    const key = `lift_${action.id}`;
    setBusyKey(key);
    try {
      let res: { success: boolean; error?: string } = { success: false, error: 'Unsupported action.' };
      if (action.actionType === 'ban_live_24h') {
        res = await moderatorUnbanLive({
          targetUid: action.targetUid,
          targetName: action.targetName,
          targetDisplayId: action.targetDisplayId,
        });
      } else if (action.actionType === 'ban_party_24h') {
        res = await moderatorUnbanParty({
          targetUid: action.targetUid,
          targetName: action.targetName,
          targetDisplayId: action.targetDisplayId,
        });
      } else if (action.actionType === 'suspend_app') {
        res = await moderatorSetAppSuspension({
          targetUid: action.targetUid,
          targetName: action.targetName,
          targetDisplayId: action.targetDisplayId,
          suspended: false,
        });
      } else if (action.actionType === 'block_id') {
        res = await moderatorSetIdBlock({
          targetUid: action.targetUid,
          targetName: action.targetName,
          targetDisplayId: action.targetDisplayId,
          blocked: false,
        });
      }
      if (!res.success) {
        onError(res.error || 'Failed to lift restriction.');
      } else {
        onNotify(`Restriction lifted for ${action.targetName} (ID: ${action.targetDisplayId}).`);
      }
    } finally {
      setBusyKey(null);
    }
  };

  const isOfficialIdMode = mode === 'official_ids';
  const isGhostMode = mode === 'ghost_ids';

  const renderInlinePermissionToggles = (rec: PlatformStaffRecord) => (
    <div className="flex flex-wrap items-center gap-1.5 mt-2">
      {POWER_DEFINITIONS.map((p) => {
        const enabled = Boolean(rec.permissions?.[p.key]);
        const Icon = p.icon;
        const toggleKey = `perm_${rec.uid}_${p.key}`;
        return (
          <button
            key={p.key}
            type="button"
            disabled={busyKey !== null}
            onClick={() => void handleToggleExistingPermission(rec, p.key)}
            title={`Click to ${enabled ? 'disable' : 'enable'} ${p.label}`}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[10px] font-bold transition-all disabled:opacity-50 ${
              enabled
                ? p.activeClass
                : 'bg-[#0B0716] border-[#261E40] text-[#6F658F] hover:text-[#B4A9D1] hover:border-white/20'
            }`}
          >
            <span
              className={`w-3 h-3 rounded-sm flex items-center justify-center border ${
                enabled ? 'bg-white/15 border-current' : 'border-[#463B6B]'
              }`}
            >
              {enabled && <Check className="w-2.5 h-2.5" />}
            </span>
            <Icon className="w-2.5 h-2.5" />
            <span>{p.shortLabel}</span>
            {busyKey === toggleKey && <span className="opacity-70">…</span>}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Top Overview Header */}
      <div
        className={`rounded-xl border p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
          isGhostMode
            ? 'bg-gradient-to-r from-[#1A0E38] via-[#13102B] to-[#0E0B20] border-indigo-400/40'
            : isOfficialIdMode
              ? 'bg-gradient-to-r from-[#2A1508] via-[#1B1126] to-[#130E24] border-[#FBBF24]/35'
              : 'bg-gradient-to-r from-[#072625] via-[#12122A] to-[#130E24] border-[#2DD4BF]/35'
        }`}
      >
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            {isGhostMode ? (
              <Ghost className="w-5 h-5 text-indigo-300 shrink-0" />
            ) : isOfficialIdMode ? (
              <Crown className="w-5 h-5 text-[#FDE047] shrink-0" />
            ) : (
              <ShieldCheck className="w-5 h-5 text-[#5EEAD4] shrink-0" />
            )}
            <h2 className="text-base font-bold text-white">
              {isGhostMode
                ? 'Ghost IDs Control Center (Owner Exclusive)'
                : isOfficialIdMode
                  ? 'Official IDs Control Center'
                  : 'Official Moderators & Private Moderators'}
            </h2>
            {isGhostMode ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-500/20 border border-indigo-400/45 text-[10px] font-extrabold uppercase tracking-wider text-indigo-200">
                <Lock className="w-3 h-3" />
                Owner Admin Only
              </span>
            ) : (
              <StaffRoleTag
                badge={isOfficialIdMode ? 'official_id' : 'official_moderator'}
                size="md"
              />
            )}
          </div>
          <p className="text-xs text-[#C4BADF] leading-relaxed max-w-3xl">
            {isGhostMode
              ? 'Appoint private Ghost IDs (visible exclusively to saifkhokhar657@gmail.com). Ghost IDs receive a Ghost Mode switch in Settings to go fully private: silent entry & exit with zero join/leave notifications, unrestricted entry into public and locked/private broadcasts, direct seat access without host invite or approval, and full kick/block immunity. Use the checkboxes below to choose exact powers per ID.'
              : isOfficialIdMode
                ? 'Appoint verified Lenzo Party Official IDs with selectable granular permissions (Private ID, Drop Broadcast, Suspend/Ban ID). Official IDs display the "Lenzo Party Official" tag beside their name everywhere and cannot be kicked or blocked.'
                : 'Appoint Official Moderators (visible tag) or Private Moderators (stealth — hidden tag). Select exact powers per Moderator using the permission checkboxes: Private ID Mode, Drop/Ban Broadcasts, and Suspend/Ban User IDs.'}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 shrink-0">
          {isGhostMode ? (
            <>
              <div className="px-3.5 py-2.5 rounded-lg bg-[#0B0716]/80 border border-indigo-400/35 text-center">
                <div className="text-lg font-bold font-mono tabular-nums text-indigo-300">
                  {ghostIds.length}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-[#B4A9D1]">
                  Ghost IDs
                </div>
              </div>
              <div className="px-3.5 py-2.5 rounded-lg bg-[#0B0716]/80 border border-emerald-400/30 text-center">
                <div className="text-lg font-bold font-mono tabular-nums text-emerald-300">
                  {ghostIds.filter((g) => g.ghostPrivateEnabled).length}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-[#B4A9D1]">
                  Private ON
                </div>
              </div>
            </>
          ) : isOfficialIdMode ? (
            <>
              <div className="px-3.5 py-2.5 rounded-lg bg-[#0B0716]/80 border border-[#FBBF24]/30 text-center">
                <div className="text-lg font-bold font-mono tabular-nums text-[#FDE047]">
                  {officialIds.length}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-[#B4A9D1]">
                  Official IDs
                </div>
              </div>
              <div className="px-3.5 py-2.5 rounded-lg bg-[#0B0716]/80 border border-[#261E40] text-center">
                <div className="text-lg font-bold font-mono tabular-nums text-white">
                  {recentActions.filter((a) => a.actorRole === 'official_id').length}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-[#B4A9D1]">
                  Official Actions
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="px-3.5 py-2.5 rounded-lg bg-[#0B0716]/80 border border-[#2DD4BF]/30 text-center">
                <div className="text-lg font-bold font-mono tabular-nums text-[#5EEAD4]">
                  {officialModerators.length}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-[#B4A9D1]">
                  Official Mods
                </div>
              </div>
              <div className="px-3.5 py-2.5 rounded-lg bg-[#0B0716]/80 border border-violet-500/35 text-center">
                <div className="text-lg font-bold font-mono tabular-nums text-violet-300">
                  {privateModerators.length}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-[#B4A9D1]">
                  Private Mods
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Sub-tabs: Appoint & Active Roster vs Live Moderator Action Log */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center rounded-lg bg-[#130E24] border border-[#261E40] p-1">
          <button
            type="button"
            onClick={() => setActiveSubTab('roster')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 transition-colors ${
              activeSubTab === 'roster'
                ? 'bg-[#FFC84A] text-[#0B0716]'
                : 'text-[#A59BC4] hover:text-white'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>
              {isGhostMode
                ? 'Appoint & Ghost IDs'
                : isOfficialIdMode
                  ? 'Appoint & Official IDs'
                  : 'Appoint & Moderators'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('actions')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 transition-colors ${
              activeSubTab === 'actions'
                ? 'bg-[#FFC84A] text-[#0B0716]'
                : 'text-[#A59BC4] hover:text-white'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>On-Broadcast Action Log ({recentActions.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#9F95BF]">
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#130E24] border border-[#261E40]">
            <Shield className="w-3 h-3 text-emerald-400" />
            Kick &amp; Block Immunity Active
          </span>
          {isGhostMode ? (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#130E24] border border-indigo-400/35 text-indigo-200">
              <Ghost className="w-3 h-3 text-indigo-300" />
              Silent Entry + Direct Seat Bypass
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#130E24] border border-[#261E40]">
              <Tv className="w-3 h-3 text-rose-400" />
              Granular Power Controls Enabled
            </span>
          )}
        </div>
      </div>

      {activeSubTab === 'roster' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* LEFT: Search, Power Checkboxes & Appoint User Card */}
          <div className="xl:col-span-5 rounded-xl bg-[#130E24] border border-[#261E40] p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-[#FFC84A]" />
                  <span>
                    {isGhostMode
                      ? 'Select User to Grant Ghost ID'
                      : isOfficialIdMode
                        ? 'Select User to Appoint Official ID'
                        : 'Select User to Appoint Moderator'}
                  </span>
                </h3>
                <p className="text-[11px] text-[#8E83B0] mt-0.5">
                  Search by Name, Username, Lenzo ID, Email, or UID
                </p>
              </div>
            </div>

            {/* Moderator Type Selector (Visible Official Moderator vs Hidden Private Moderator) */}
            {!isOfficialIdMode && !isGhostMode && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setModeratorType('official_moderator')}
                  className={`p-2.5 rounded-lg border text-left transition-all ${
                    moderatorType === 'official_moderator'
                      ? 'bg-[#064E3B]/40 border-[#2DD4BF] text-white'
                      : 'bg-[#0B0716] border-[#261E40] text-[#9E93BF] hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#5EEAD4]" />
                    <span>Official Moderator</span>
                  </div>
                  <p className="text-[10px] text-[#A9A0C7] mt-1">
                    Visible &quot;Official Moderator&quot; tag next to name everywhere.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setModeratorType('private_moderator')}
                  className={`p-2.5 rounded-lg border text-left transition-all ${
                    moderatorType === 'private_moderator'
                      ? 'bg-violet-950/60 border-violet-400 text-white'
                      : 'bg-[#0B0716] border-[#261E40] text-[#9E93BF] hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <EyeOff className="w-3.5 h-3.5 text-violet-300" />
                    <span>Private Moderator</span>
                  </div>
                  <p className="text-[10px] text-[#A9A0C7] mt-1">
                    No visible tag anywhere. Stealth custom moderation powers.
                  </p>
                </button>
              </div>
            )}

            {/* Granular Power Selection Checkboxes */}
            <div className="rounded-lg bg-[#0B0716] border border-[#261E40] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#FFC84A]">
                  Select Access Powers
                </span>
                <span className="text-[10px] text-[#8E83B0]">Choose 1 or more</span>
              </div>
              <div className="space-y-1.5">
                {POWER_DEFINITIONS.map((power) => {
                  const checked = selectedPermissions[power.key];
                  const Icon = power.icon;
                  return (
                    <button
                      key={power.key}
                      type="button"
                      onClick={() => toggleDraftPermission(power.key)}
                      className={`w-full p-2.5 rounded-lg border text-left flex items-start gap-2.5 transition-all ${
                        checked
                          ? power.activeClass
                          : 'bg-[#120D22] border-[#241C3C] text-[#9E93BF] hover:border-white/20'
                      }`}
                    >
                      <span
                        className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                          checked
                            ? 'bg-white/20 border-current text-white'
                            : 'border-[#4A3F70] bg-[#0B0716]'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-xs font-bold">
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>{power.label}</span>
                        </div>
                        <p className="text-[10px] opacity-80 mt-0.5 leading-snug">
                          {power.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Search Box */}
            <div className="relative">
              <Search className="w-4 h-4 text-[#8E83B0] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Type username, name, or Lenzo ID..."
                className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#0B0716] border border-[#2A2146] text-xs text-white placeholder-[#7C719E] focus:outline-none focus:border-[#FFC84A]"
              />
            </div>

            {/* Selected User Preview + Confirm Appoint */}
            {selectedUser && (
              <div className="p-3 rounded-lg bg-[#1A1330] border border-[#FFC84A]/50 space-y-3">
                <div className="flex items-center gap-3">
                  <img
                    src={selectedUser.profileImage || '/icon.png'}
                    alt={selectedUser.fullName}
                    className="w-10 h-10 rounded-full object-cover border border-white/15 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-white truncate">
                      {selectedUser.fullName}
                    </div>
                    <div className="text-[11px] text-[#A59BC4] truncate">
                      ID: <span className="font-mono text-[#FFC84A]">{selectedUser.displayId}</span>{' '}
                      · @{selectedUser.username || 'user'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() => void handleAppoint(selectedUser, targetAppointRole)}
                  className={`w-full py-2.5 px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all disabled:opacity-50 ${
                    isGhostMode
                      ? 'bg-gradient-to-r from-indigo-500 to-violet-600 text-white'
                      : isOfficialIdMode
                        ? 'bg-gradient-to-r from-[#F59E0B] to-[#FBBF24] text-[#0B0716]'
                        : moderatorType === 'private_moderator'
                          ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white'
                          : 'bg-gradient-to-r from-emerald-500 to-cyan-500 text-[#041C1B]'
                  }`}
                >
                  {isGhostMode ? (
                    <>
                      <Ghost className="w-3.5 h-3.5" />
                      <span>Grant Ghost ID Access</span>
                    </>
                  ) : isOfficialIdMode ? (
                    <>
                      <Crown className="w-3.5 h-3.5" />
                      <span>Appoint as Lenzo Party Official ID</span>
                    </>
                  ) : moderatorType === 'private_moderator' ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>Appoint as Private Moderator (No Tag)</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Appoint as Official Moderator</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Searchable User List */}
            <div className="max-h-[340px] overflow-y-auto divide-y divide-[#201836] rounded-lg border border-[#221A3A] bg-[#0B0716]">
              {matchingUsers.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#8E83B0]">
                  No matching users found.
                </div>
              ) : (
                matchingUsers.map((u) => {
                  const existingStaff = staffByUid.get(u.uid);
                  const isSelected = selectedUserId === u.uid;
                  return (
                    <button
                      key={u.uid}
                      type="button"
                      onClick={() => setSelectedUserId(u.uid)}
                      className={`w-full px-3 py-2.5 flex items-center justify-between gap-2.5 text-left transition-colors ${
                        isSelected ? 'bg-[#FFC84A]/15' : 'hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={u.profileImage || '/icon.png'}
                          alt={u.fullName}
                          className="w-8 h-8 rounded-full object-cover border border-white/10 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-semibold text-white truncate max-w-[140px]">
                              {u.fullName || 'Lenzo User'}
                            </span>
                            {existingStaff &&
                              (existingStaff.role === 'official_id' ||
                                existingStaff.role === 'official_moderator') && (
                                <StaffRoleTag badge={existingStaff.role} size="xs" />
                              )}
                            {existingStaff && existingStaff.role === 'private_moderator' && (
                              <span className="px-1.5 py-[1px] rounded text-[9px] font-bold bg-violet-500/20 border border-violet-400/40 text-violet-200">
                                Private Mod
                              </span>
                            )}
                            {existingStaff && existingStaff.role === 'ghost_id' && (
                              <span className="px-1.5 py-[1px] rounded text-[9px] font-bold bg-indigo-500/20 border border-indigo-400/45 text-indigo-200 inline-flex items-center gap-0.5">
                                <Ghost className="w-2.5 h-2.5" />
                                Ghost ID
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#8E83B0] font-mono truncate">
                            ID: {u.displayId} · Lv.{u.level}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-1 rounded shrink-0 ${
                          isSelected
                            ? 'bg-[#FFC84A] text-[#0B0716]'
                            : 'bg-white/[0.06] text-[#B4A9D1]'
                        }`}
                      >
                        {isSelected ? 'Selected' : 'Select'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* RIGHT: Active Appointed Roster with Live Power Checkboxes */}
          <div className="xl:col-span-7 space-y-4">
            {isGhostMode ? (
              /* Ghost IDs Roster (Owner Admin Only) */
              <div className="rounded-xl bg-[#130E24] border border-indigo-400/35 overflow-hidden">
                <div className="px-4 py-3.5 border-b border-[#241C3C] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Ghost className="w-4 h-4 text-indigo-300" />
                    <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                      Active Ghost IDs ({ghostIds.length})
                    </h3>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-500/20 border border-indigo-400/40 text-indigo-200">
                    Visible Only to Owner Admin
                  </span>
                </div>

                {ghostIds.length === 0 ? (
                  <div className="p-8 text-center space-y-2">
                    <Ghost className="w-8 h-8 text-indigo-400/40 mx-auto" />
                    <p className="text-xs font-semibold text-white">No Ghost IDs appointed yet</p>
                    <p className="text-[11px] text-[#8E83B0] max-w-md mx-auto">
                      Select any user on the left, choose their powers (Private ID, Drop Broadcast, Ban ID), and grant Ghost ID access. They will see the Ghost ID Mode toggle inside their Settings.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[#211A36]">
                    {ghostIds.map((rec) => (
                      <div key={rec.uid} className="p-3.5 space-y-2">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={rec.avatar || '/icon.png'}
                              alt={rec.name}
                              className="w-10 h-10 rounded-full object-cover border-2 border-indigo-400/60 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-bold text-white truncate">
                                  {rec.name}
                                </span>
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-indigo-500/20 border border-indigo-400/45 text-indigo-200">
                                  <Ghost className="w-2.5 h-2.5" />
                                  Ghost ID
                                </span>
                                <span
                                  className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold uppercase border ${
                                    rec.ghostPrivateEnabled
                                      ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                                      : 'bg-white/[0.05] border-white/15 text-[#9F95BF]'
                                  }`}
                                >
                                  {rec.ghostPrivateEnabled ? 'Settings Private: ON' : 'Settings Private: OFF'}
                                </span>
                              </div>
                              <div className="text-[11px] text-[#988DB9] mt-0.5 truncate">
                                ID: <span className="font-mono text-indigo-300">{rec.displayId}</span>{' '}
                                · Silent Entry · Locked Room &amp; Direct Seat Bypass · Kick/Block Immune
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={busyKey !== null}
                            onClick={() => void handleRevoke(rec)}
                            className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/35 text-rose-200 text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Revoke Ghost ID</span>
                          </button>
                        </div>

                        {renderInlinePermissionToggles(rec)}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : isOfficialIdMode ? (
              /* Official IDs Roster */
              <div className="rounded-xl bg-[#130E24] border border-[#FBBF24]/30 overflow-hidden">
                <div className="px-4 py-3.5 border-b border-[#241C3C] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Crown className="w-4 h-4 text-[#FDE047]" />
                    <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                      Active Lenzo Party Official IDs ({officialIds.length})
                    </h3>
                  </div>
                  <StaffRoleTag badge="official_id" size="xs" />
                </div>

                {officialIds.length === 0 ? (
                  <div className="p-8 text-center space-y-2">
                    <Crown className="w-8 h-8 text-[#FBBF24]/40 mx-auto" />
                    <p className="text-xs font-semibold text-white">No Official IDs appointed yet</p>
                    <p className="text-[11px] text-[#8E83B0]">
                      Select any account on the left to grant the &quot;Lenzo Party Official&quot; tag and custom powers.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[#211A36]">
                    {officialIds.map((rec) => (
                      <div key={rec.uid} className="p-3.5 space-y-2">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={rec.avatar || '/icon.png'}
                              alt={rec.name}
                              className="w-10 h-10 rounded-full object-cover border-2 border-[#FBBF24]/60 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-bold text-white truncate">
                                  {rec.name}
                                </span>
                                <StaffRoleTag badge="official_id" size="xs" />
                              </div>
                              <div className="text-[11px] text-[#988DB9] mt-0.5 truncate">
                                ID: <span className="font-mono text-[#FFC84A]">{rec.displayId}</span>{' '}
                                · Appointed{' '}
                                {rec.appointedAt
                                  ? new Date(rec.appointedAt).toLocaleDateString()
                                  : 'Recently'}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={busyKey === `revoke_${rec.uid}`}
                            onClick={() => void handleRevoke(rec)}
                            className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/35 text-rose-200 text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Revoke Official ID</span>
                          </button>
                        </div>

                        {renderInlinePermissionToggles(rec)}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              /* Moderators Mode: Two Clear Rosters (Official Moderators + Private Moderators) */
              <>
                {/* 1. Official Moderators (Visible Tag) */}
                <div className="rounded-xl bg-[#130E24] border border-[#2DD4BF]/30 overflow-hidden">
                  <div className="px-4 py-3.5 border-b border-[#241C3C] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-[#5EEAD4]" />
                      <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                        Official Moderators — Visible Tag ({officialModerators.length})
                      </h3>
                    </div>
                    <StaffRoleTag badge="official_moderator" size="xs" />
                  </div>

                  {officialModerators.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[#8E83B0]">
                      No Official Moderators appointed yet. Select a user on the left to appoint one.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#211A36]">
                      {officialModerators.map((rec) => (
                        <div key={rec.uid} className="p-3.5 space-y-2">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <img
                                src={rec.avatar || '/icon.png'}
                                alt={rec.name}
                                className="w-10 h-10 rounded-full object-cover border-2 border-[#2DD4BF]/60 shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs font-bold text-white truncate">
                                    {rec.name}
                                  </span>
                                  <StaffRoleTag badge="official_moderator" size="xs" />
                                </div>
                                <div className="text-[11px] text-[#988DB9] mt-0.5 truncate">
                                  ID: <span className="font-mono text-[#5EEAD4]">{rec.displayId}</span>{' '}
                                  · Protected from Kick &amp; Block
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() => void handleSwitchModeratorType(rec, 'private_moderator')}
                                className="px-2.5 py-1.5 rounded-lg bg-violet-500/15 hover:bg-violet-500/30 border border-violet-400/35 text-violet-200 text-[11px] font-bold flex items-center gap-1 disabled:opacity-50"
                                title="Hide tag and make Private Moderator"
                              >
                                <ArrowLeftRight className="w-3 h-3" />
                                <span>Make Private</span>
                              </button>
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() => void handleRevoke(rec)}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/35 text-rose-200 text-[11px] font-bold flex items-center gap-1 disabled:opacity-50"
                              >
                                <ShieldOff className="w-3 h-3" />
                                <span>Remove</span>
                              </button>
                            </div>
                          </div>

                          {renderInlinePermissionToggles(rec)}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 2. Private Moderators (Hidden / Stealth — No Tag Shown in App) */}
                <div className="rounded-xl bg-[#130E24] border border-violet-500/35 overflow-hidden">
                  <div className="px-4 py-3.5 border-b border-[#241C3C] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <EyeOff className="w-4 h-4 text-violet-300" />
                      <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                        Private Moderators — Hidden Tag / Stealth ({privateModerators.length})
                      </h3>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-violet-500/20 border border-violet-400/40 text-violet-200">
                      Visible Only to Admin
                    </span>
                  </div>

                  {privateModerators.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[#8E83B0]">
                      No Private Moderators appointed yet. Private Moderators hold customizable powers and kick/block immunity with zero visible badge.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#211A36]">
                      {privateModerators.map((rec) => (
                        <div key={rec.uid} className="p-3.5 space-y-2">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <img
                                src={rec.avatar || '/icon.png'}
                                alt={rec.name}
                                className="w-10 h-10 rounded-full object-cover border-2 border-violet-400/60 shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs font-bold text-white truncate">
                                    {rec.name}
                                  </span>
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-violet-500/20 border border-violet-400/40 text-violet-200">
                                    <EyeOff className="w-2.5 h-2.5" />
                                    Hidden Tag
                                  </span>
                                </div>
                                <div className="text-[11px] text-[#988DB9] mt-0.5 truncate">
                                  ID: <span className="font-mono text-violet-300">{rec.displayId}</span>{' '}
                                  · Stealth Access &amp; Kick/Block Immunity
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() => void handleSwitchModeratorType(rec, 'official_moderator')}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 text-[11px] font-bold flex items-center gap-1 disabled:opacity-50"
                                title="Show Official Moderator tag publicly"
                              >
                                <ArrowLeftRight className="w-3 h-3" />
                                <span>Show Tag</span>
                              </button>
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() => void handleRevoke(rec)}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/35 text-rose-200 text-[11px] font-bold flex items-center gap-1 disabled:opacity-50"
                              >
                                <ShieldOff className="w-3 h-3" />
                                <span>Remove</span>
                              </button>
                            </div>
                          </div>

                          {renderInlinePermissionToggles(rec)}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        /* Live On-Broadcast Moderation Action Log */
        <div className="rounded-xl bg-[#130E24] border border-[#261E40] overflow-hidden">
          <div className="px-4 py-3.5 border-b border-[#241C3C] flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <History className="w-4 h-4 text-[#FFC84A]" />
              <span>Real-Time Moderator &amp; Official ID Actions</span>
            </h3>
            <span className="text-[11px] text-[#8E83B0]">Latest 100 actions</span>
          </div>

          {recentActions.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#8E83B0]">
              No moderator or Official ID enforcement actions recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-[#211A36]">
              {recentActions.map((act) => {
                const meta = ACTION_LABELS[act.actionType] || {
                  label: act.actionType,
                  color: 'text-white bg-white/10 border-white/20',
                };
                const isLiftable =
                  act.actionType === 'ban_live_24h' ||
                  act.actionType === 'ban_party_24h' ||
                  act.actionType === 'suspend_app' ||
                  act.actionType === 'block_id';
                const countdown = act.expiresAt ? formatBanCountdown(act.expiresAt) : '';
                return (
                  <div
                    key={act.id}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded border ${meta.color}`}
                        >
                          {meta.label}
                        </span>
                        <span className="text-xs font-bold text-white">
                          {act.targetName}{' '}
                          <span className="font-mono text-[#FFC84A]">({act.targetDisplayId})</span>
                        </span>
                        {countdown && (
                          <span className="text-[10px] font-mono text-rose-300">
                            · {countdown}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#A59BC4] truncate">{act.reason}</p>
                      <div className="text-[10px] text-[#7E739E]">
                        By <span className="text-[#D4CBEB] font-semibold">{act.actorName}</span> (
                        {act.actorRole.replace('_', ' ')}) ·{' '}
                        {act.createdAt ? new Date(act.createdAt).toLocaleString() : ''}
                      </div>
                    </div>

                    {isLiftable && (
                      <button
                        type="button"
                        disabled={busyKey === `lift_${act.id}`}
                        onClick={() => void handleQuickLiftFromLog(act)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          {act.actionType === 'ban_live_24h'
                            ? 'Unban Live'
                            : act.actionType === 'ban_party_24h'
                              ? 'Unban Party'
                              : act.actionType === 'suspend_app'
                                ? 'Unsuspend'
                                : 'Unblock ID'}
                        </span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
