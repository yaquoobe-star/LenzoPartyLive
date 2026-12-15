import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  ModerationActionRecord,
  ModerationActionType,
  PlatformStaffPermissions,
  PlatformStaffRecord,
  PlatformStaffRole,
  PublicStaffBadge,
} from '../types';
import {
  getFirebaseUserEmail,
  isAuthorizedAdminEmail,
  isVerifiedAdminSession,
} from '../utils/adminAuth';
import { apiFetch } from '../utils/apiConfig';
import { sendPushNotification } from './pushNotificationService';

export const GHOST_ADMIN_EMAIL = 'saifkhokhar657@gmail.com';

export function isGhostAdminEmail(email?: string | null): boolean {
  if (!email || typeof email !== 'string') return false;
  return email.trim().toLowerCase() === GHOST_ADMIN_EMAIL;
}

export function isVerifiedGhostAdminSession(): boolean {
  if (!isVerifiedAdminSession()) return false;
  const email = getFirebaseUserEmail(auth.currentUser);
  return isGhostAdminEmail(email);
}

export const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

export type AppointableStaffRole = Exclude<PlatformStaffRole, 'none'>;

export interface TargetModerationSnapshot {
  uid: string;
  name: string;
  displayId: string;
  accountStatus: 'active' | 'suspended' | 'pending' | 'blocked';
  isBlocked: boolean;
  blockReason: string;
  suspendedUntil: number;
  suspendReason: string;
  liveBannedUntil: number;
  liveBanReason: string;
  partyBannedUntil: number;
  partyBanReason: string;
  publicStaffBadge: PublicStaffBadge;
  isAdmin: boolean;
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_\-]+$/;

function isValidDocId(id: string | undefined | null): id is string {
  return typeof id === 'string' && id.length > 0 && id.length <= 128 && VALID_ID_REGEX.test(id);
}

function makeActionId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`.replace(/[^a-zA-Z0-9_\-]/g, '');
}

async function getBearerHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const user = auth.currentUser;
  if (user) {
    try {
      const token = await user.getIdToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    } catch {
      // ignore
    }
  }
  return headers;
}

export function getDefaultStaffPermissions(role: AppointableStaffRole): PlatformStaffPermissions {
  if (role === 'ghost_id') {
    return {
      canPrivateMode: true,
      canDropBroadcast: false,
      canBanId: false,
    };
  }
  return {
    canPrivateMode: false,
    canDropBroadcast: true,
    canBanId: true,
  };
}

function normalizeStaffPermissions(
  role: AppointableStaffRole,
  raw: any
): PlatformStaffPermissions {
  const defaults = getDefaultStaffPermissions(role);
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }
  return {
    canPrivateMode:
      typeof raw.canPrivateMode === 'boolean' ? raw.canPrivateMode : defaults.canPrivateMode,
    canDropBroadcast:
      typeof raw.canDropBroadcast === 'boolean' ? raw.canDropBroadcast : defaults.canDropBroadcast,
    canBanId: typeof raw.canBanId === 'boolean' ? raw.canBanId : defaults.canBanId,
  };
}

function mapStaffDoc(id: string, data: Record<string, any>): PlatformStaffRecord {
  const rawRole = String(data.role || '');
  const role: AppointableStaffRole =
    rawRole === 'official_moderator' ||
    rawRole === 'private_moderator' ||
    rawRole === 'official_id' ||
    rawRole === 'ghost_id'
      ? rawRole
      : 'official_moderator';
  const showTag =
    role === 'private_moderator' || role === 'ghost_id' ? false : data.showTag !== false;
  const tagLabel =
    role === 'official_id'
      ? 'Lenzo Party Official'
      : role === 'official_moderator'
        ? 'Official Moderator'
        : '';
  const permissions = normalizeStaffPermissions(role, data.permissions);
  const ghostPrivateEnabled =
    typeof data.ghostPrivateEnabled === 'boolean'
      ? data.ghostPrivateEnabled
      : role === 'ghost_id' && permissions.canPrivateMode;

  return {
    uid: String(data.uid || id),
    displayId: String(data.displayId || id.slice(0, 6).toUpperCase()),
    name: String(data.name || 'Lenzo Staff'),
    username: String(data.username || ''),
    avatar: String(data.avatar || ''),
    role,
    showTag,
    tagLabel,
    active: data.active !== false,
    permissions,
    ghostPrivateEnabled,
    appointedBy: String(data.appointedBy || ''),
    appointedAt: String(data.appointedAt || ''),
  };
}

// ============================================================================
// 1. GLOBAL REAL-TIME VISIBLE STAFF BADGE STORE (ZERO PII, ZERO PRIVATE LEAK)
// ============================================================================

let visibleBadgeMap: Record<string, PublicStaffBadge> = {};
let visibleStaffSubscribers = new Set<() => void>();
let globalVisibleUnsub: (() => void) | null = null;
let myCurrentStaffRecord: PlatformStaffRecord | null = null;
let myStaffSubscribers = new Set<(rec: PlatformStaffRecord | null) => void>();

function emitVisibleBadgeChange() {
  visibleStaffSubscribers.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore subscriber errors
    }
  });
}

function emitMyStaffChange() {
  myStaffSubscribers.forEach((cb) => {
    try {
      cb(myCurrentStaffRecord);
    } catch {
      // ignore subscriber errors
    }
  });
}

export function getCachedPublicStaffBadge(
  userId?: string | null,
  fallback?: PublicStaffBadge | null
): PublicStaffBadge {
  if (userId && visibleBadgeMap[userId]) {
    return visibleBadgeMap[userId];
  }
  if (fallback === 'official_moderator' || fallback === 'official_id') {
    return fallback;
  }
  return 'none';
}

export function isVisiblyProtectedStaff(
  userId?: string | null,
  fallback?: PublicStaffBadge | null
): boolean {
  const badge = getCachedPublicStaffBadge(userId, fallback);
  return badge === 'official_moderator' || badge === 'official_id';
}

export function subscribeVisibleBadgeStore(listener: () => void): () => void {
  visibleStaffSubscribers.add(listener);
  return () => {
    visibleStaffSubscribers.delete(listener);
  };
}

/**
 * Starts the single shared Firestore listener for all PUBLICLY VISIBLE staff badges
 * (`official_moderator` and `official_id`). Private Moderators have `showTag == false`
 * and are strictly excluded from this query so their tag is never visible.
 */
export function startVisiblePlatformStaffSync(): () => void {
  if (!auth.currentUser) {
    return () => {};
  }
  if (globalVisibleUnsub) {
    return globalVisibleUnsub;
  }
  const q = query(
    collection(db, 'platform_staff'),
    where('showTag', '==', true),
    where('active', '==', true),
    limit(200)
  );
  globalVisibleUnsub = onSnapshot(
    q,
    (snap) => {
      const next: Record<string, PublicStaffBadge> = {};
      snap.docs.forEach((d) => {
        const rec = mapStaffDoc(d.id, d.data() as Record<string, any>);
        if (rec.active && rec.showTag) {
          if (rec.role === 'official_moderator') {
            next[rec.uid] = 'official_moderator';
          } else if (rec.role === 'official_id') {
            next[rec.uid] = 'official_id';
          }
        }
      });
      visibleBadgeMap = next;
      emitVisibleBadgeChange();
    },
    (err) => {
      console.warn('[PlatformModeration] Visible staff badge sync notice:', err?.message || err);
    }
  );
  return () => {
    if (globalVisibleUnsub) {
      globalVisibleUnsub();
      globalVisibleUnsub = null;
    }
  };
}

/**
 * Subscribe to the currently signed-in user's own `platform_staff/{uid}` record.
 * Works for Official Moderators, Private Moderators (stealth!), and Official IDs.
 */
export function subscribeMyPlatformStaffRole(
  uid: string | null | undefined,
  onUpdate: (record: PlatformStaffRecord | null) => void
): () => void {
  myStaffSubscribers.add(onUpdate);

  if (!uid || !isValidDocId(uid) || !auth.currentUser) {
    myCurrentStaffRecord = null;
    onUpdate(null);
    return () => {
      myStaffSubscribers.delete(onUpdate);
    };
  }

  const unsub = onSnapshot(
    doc(db, 'platform_staff', uid),
    (snap) => {
      if (!snap.exists()) {
        myCurrentStaffRecord = null;
        emitMyStaffChange();
        return;
      }
      const rec = mapStaffDoc(snap.id, snap.data() as Record<string, any>);
      myCurrentStaffRecord = rec.active ? rec : null;
      emitMyStaffChange();

      // Sync active staff UID, permissions & ghost mode with Express backend cache
      if (rec.active) {
        void (async () => {
          try {
            const headers = await getBearerHeaders();
            await apiFetch('/api/moderation/staff/verify-self', {
              method: 'POST',
              headers,
              body: JSON.stringify({
                role: rec.role,
                permissions: rec.permissions,
                ghostPrivateEnabled: Boolean(rec.ghostPrivateEnabled),
              }),
            });
          } catch {
            // Firestore rules remain authoritative
          }
        })();
      }
    },
    () => {
      myCurrentStaffRecord = null;
      emitMyStaffChange();
    }
  );

  return () => {
    unsub();
    myStaffSubscribers.delete(onUpdate);
  };
}

export function getCurrentPlatformStaffRecord(): PlatformStaffRecord | null {
  return myCurrentStaffRecord;
}

export interface EffectiveStaffCapabilities {
  isAdmin: boolean;
  canPrivateMode: boolean;
  canDropBroadcast: boolean;
  canBanId: boolean;
  canModerateAny: boolean;
  isGhostPrivateEnabled: boolean;
  hasGhostSeatBypass: boolean;
}

export function getEffectiveStaffPermissions(
  staffRecord?: PlatformStaffRecord | null,
  emailOverride?: string | null
): EffectiveStaffCapabilities {
  const email = emailOverride || getFirebaseUserEmail(auth.currentUser);
  const isAdmin = Boolean(auth.currentUser && isAuthorizedAdminEmail(email) && isVerifiedAdminSession());
  const activeRec = staffRecord !== undefined ? staffRecord : myCurrentStaffRecord;
  const active = Boolean(activeRec && activeRec.active);

  const canPrivateMode = Boolean(active && activeRec?.permissions?.canPrivateMode);
  const canDropBroadcast = isAdmin || Boolean(active && activeRec?.permissions?.canDropBroadcast);
  const canBanId = isAdmin || Boolean(active && activeRec?.permissions?.canBanId);
  const isGhostPrivateEnabled = Boolean(canPrivateMode && activeRec?.ghostPrivateEnabled);
  const hasGhostSeatBypass = Boolean(
    active && (activeRec?.role === 'ghost_id' || canPrivateMode)
  );

  return {
    isAdmin,
    canPrivateMode,
    canDropBroadcast,
    canBanId,
    canModerateAny: isAdmin || canDropBroadcast || canBanId,
    isGhostPrivateEnabled,
    hasGhostSeatBypass,
  };
}

export function hasPlatformModerationPower(
  staffRecord?: PlatformStaffRecord | null,
  emailOverride?: string | null
): boolean {
  return getEffectiveStaffPermissions(staffRecord, emailOverride).canModerateAny;
}

export function isGhostModeActive(staffRecord?: PlatformStaffRecord | null): boolean {
  const activeRec = staffRecord !== undefined ? staffRecord : myCurrentStaffRecord;
  return Boolean(
    activeRec &&
      activeRec.active &&
      activeRec.permissions?.canPrivateMode &&
      activeRec.ghostPrivateEnabled
  );
}

export function hasGhostSeatBypass(staffRecord?: PlatformStaffRecord | null): boolean {
  const activeRec = staffRecord !== undefined ? staffRecord : myCurrentStaffRecord;
  return Boolean(
    activeRec &&
      activeRec.active &&
      (activeRec.role === 'ghost_id' || activeRec.permissions?.canPrivateMode)
  );
}

/**
 * Allows a user who has `canPrivateMode` permission (Ghost ID or Moderator with Private ID power)
 * to toggle their own Ghost / Private Mode ON or OFF directly from Settings.
 */
export async function toggleMyGhostPrivateMode(
  enabled: boolean
): Promise<{ success: boolean; enabled?: boolean; error?: string }> {
  try {
    const user = auth.currentUser;
    if (!user) return { success: false, error: 'Sign in required.' };

    const activeRec = myCurrentStaffRecord;
    if (!activeRec || activeRec.uid !== user.uid || !activeRec.active || !activeRec.permissions?.canPrivateMode) {
      return { success: false, error: 'Ghost ID Private Mode is not enabled for your account.' };
    }

    const nextEnabled = Boolean(enabled);
    await updateDoc(doc(db, 'platform_staff', user.uid), {
      ghostPrivateEnabled: nextEnabled,
    });

    if (myCurrentStaffRecord && myCurrentStaffRecord.uid === user.uid) {
      myCurrentStaffRecord = {
        ...myCurrentStaffRecord,
        ghostPrivateEnabled: nextEnabled,
      };
      emitMyStaffChange();
    }

    // Sync immediately to Express backend so room engine honors Ghost mode right away
    try {
      const headers = await getBearerHeaders();
      await apiFetch('/api/moderation/staff/verify-self', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          role: activeRec.role,
          permissions: activeRec.permissions,
          ghostPrivateEnabled: nextEnabled,
        }),
      });
    } catch {
      // Firestore remains authoritative
    }

    return { success: true, enabled: nextEnabled };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Unable to update Ghost ID Private Mode.' };
  }
}

// ============================================================================
// 2. ADMIN APPOINTMENT, PERMISSIONS & REVOCATION (MOD / OFFICIAL ID / GHOST ID)
// ============================================================================

function assertVerifiedAdminForStaff(requireGhostOwner = false): { uid: string; email: string } {
  const user = auth.currentUser;
  const email = getFirebaseUserEmail(user);
  if (requireGhostOwner) {
    if (!user || !isVerifiedGhostAdminSession()) {
      throw new Error('Access denied: Only the authorized Owner Admin (saifkhokhar657@gmail.com) can manage Ghost IDs.');
    }
    return { uid: user.uid, email };
  }
  if (!user || !isAuthorizedAdminEmail(email) || !isVerifiedAdminSession()) {
    throw new Error('Only authorized Lenzo Party administrators can appoint or remove Moderators and Official IDs.');
  }
  return { uid: user.uid, email };
}

export function subscribeAllPlatformStaffForAdmin(
  onUpdate: (records: PlatformStaffRecord[]) => void,
  onError?: (msg: string) => void,
  options?: { includeGhosts?: boolean }
): () => void {
  const includeGhosts = Boolean(options?.includeGhosts && isVerifiedGhostAdminSession());
  const q = includeGhosts
    ? query(collection(db, 'platform_staff'), limit(300))
    : query(
        collection(db, 'platform_staff'),
        where('role', 'in', ['official_moderator', 'private_moderator', 'official_id']),
        limit(300)
      );

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapStaffDoc(d.id, d.data() as Record<string, any>))
        .filter((r) => r.active && (includeGhosts || r.role !== 'ghost_id'))
        .sort((a, b) => (b.appointedAt || '').localeCompare(a.appointedAt || ''));
      onUpdate(list);
    },
    (err) => {
      console.warn('[PlatformModeration] Admin staff listener error:', err);
      onError?.(err?.message || 'Unable to load platform moderators & official IDs.');
      onUpdate([]);
    }
  );
}

export async function adminAppointPlatformStaff(params: {
  targetUid: string;
  displayId: string;
  name: string;
  username?: string;
  avatar?: string;
  role: AppointableStaffRole;
  permissions?: PlatformStaffPermissions;
}): Promise<{ success: boolean; record?: PlatformStaffRecord; error?: string }> {
  try {
    const isGhostRole = params.role === 'ghost_id';
    const admin = assertVerifiedAdminForStaff(isGhostRole);
    const uid = params.targetUid.trim();
    if (!isValidDocId(uid)) {
      return { success: false, error: 'Valid target user UID is required.' };
    }

    const permissions = normalizeStaffPermissions(params.role, params.permissions);
    // Ensure at least one permission is enabled
    if (!permissions.canPrivateMode && !permissions.canDropBroadcast && !permissions.canBanId) {
      return {
        success: false,
        error: 'Select at least one permission (Private ID, Drop Broadcast, or Ban/Suspend ID).',
      };
    }

    const showTag = params.role !== 'private_moderator' && params.role !== 'ghost_id';
    const tagLabel =
      params.role === 'official_id'
        ? 'Lenzo Party Official'
        : params.role === 'official_moderator'
          ? 'Official Moderator'
          : '';
    const publicStaffBadge: PublicStaffBadge =
      params.role === 'official_id'
        ? 'official_id'
        : params.role === 'official_moderator'
          ? 'official_moderator'
          : 'none';
    const nowIso = new Date().toISOString();
    const ghostPrivateEnabled = isGhostRole ? Boolean(permissions.canPrivateMode) : false;

    const record: PlatformStaffRecord = {
      uid,
      displayId: (params.displayId || uid.slice(0, 6).toUpperCase()).slice(0, 32),
      name: (params.name || 'Lenzo User').trim().slice(0, 80),
      username: (params.username || '').trim().slice(0, 60),
      avatar: (params.avatar || '').slice(0, 1500),
      role: params.role,
      showTag,
      tagLabel,
      active: true,
      permissions,
      ghostPrivateEnabled,
      appointedBy: admin.email,
      appointedAt: nowIso,
    };

    const powerSummaryParts: string[] = [];
    if (permissions.canPrivateMode) powerSummaryParts.push('Private/Ghost ID');
    if (permissions.canDropBroadcast) powerSummaryParts.push('Drop/Ban Broadcasts');
    if (permissions.canBanId) powerSummaryParts.push('Suspend/Ban IDs');

    const batch = writeBatch(db);
    batch.set(doc(db, 'platform_staff', uid), record);
    batch.update(doc(db, 'users', uid), {
      publicStaffBadge,
    });
    const logId = makeActionId('staff');
    batch.set(doc(db, 'progression_audit_logs', logId), {
      id: logId,
      adminUid: admin.uid,
      adminEmail: admin.email,
      action: `staff_appointed_${params.role}`,
      targetUid: uid,
      targetLabel: `${record.name} (${record.displayId})`,
      summary: `Appointed ${record.name} (${record.displayId}) as ${
        params.role === 'ghost_id'
          ? 'Ghost ID'
          : params.role === 'official_id'
            ? 'Lenzo Party Official ID'
            : params.role === 'official_moderator'
              ? 'Official Moderator (Visible Tag)'
              : 'Private Moderator (Hidden Tag)'
      } · Powers: ${powerSummaryParts.join(', ')}`,
      reason: 'Admin staff appointment',
      createdAt: nowIso,
    });
    await batch.commit();

    // Sync to Express backend cache for server-side immunity, Ghost mode & broadcast termination
    try {
      const headers = await getBearerHeaders();
      await apiFetch('/api/admin/staff/sync', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'appoint',
          uid,
          role: params.role,
          showTag,
          name: record.name,
          permissions,
          ghostPrivateEnabled,
        }),
      });
    } catch {
      // Firestore rules remain authoritative
    }

    const notifTitle =
      params.role === 'ghost_id'
        ? '👻 Ghost ID Access Granted!'
        : params.role === 'official_id'
          ? '👑 Appointed as Lenzo Party Official!'
          : params.role === 'official_moderator'
            ? '🛡️ Appointed as Official Moderator!'
            : '🛡️ Private Moderator Access Granted!';
    const notifMessage =
      params.role === 'ghost_id'
        ? `Ghost ID access has been enabled on your account. Open Settings to toggle Ghost ID Private Mode anytime. Active powers: ${powerSummaryParts.join(', ')}.`
        : params.role === 'official_id'
          ? `You now carry the Lenzo Party Official tag with kick/block protection. Active powers: ${powerSummaryParts.join(', ')}.`
          : params.role === 'official_moderator'
            ? `You now carry the Official Moderator tag with kick/block protection. Active powers: ${powerSummaryParts.join(', ')}.`
            : `You have been granted Private Moderator access (no public tag shown) with kick/block protection. Active powers: ${powerSummaryParts.join(', ')}.`;

    void sendPushNotification({
      targetUserId: uid,
      type: 'system',
      title: notifTitle,
      message: notifMessage,
      actionType: 'open_profile',
      targetId: uid,
      priority: 'urgent',
      allowSelf: true,
      eventKey: `staff_${params.role}`,
    });

    return { success: true, record };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to appoint staff role.' };
  }
}

/**
 * Updates the granular permissions (`canPrivateMode`, `canDropBroadcast`, `canBanId`)
 * on an already appointed Ghost ID, Moderator, or Official ID without revoking them.
 */
export async function adminUpdatePlatformStaffPermissions(params: {
  targetUid: string;
  targetName: string;
  role: AppointableStaffRole;
  permissions: PlatformStaffPermissions;
  currentGhostPrivateEnabled?: boolean;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const isGhostRole = params.role === 'ghost_id';
    const admin = assertVerifiedAdminForStaff(isGhostRole);
    const uid = params.targetUid.trim();
    if (!isValidDocId(uid)) {
      return { success: false, error: 'Valid target user UID is required.' };
    }

    const permissions = normalizeStaffPermissions(params.role, params.permissions);
    if (!permissions.canPrivateMode && !permissions.canDropBroadcast && !permissions.canBanId) {
      return {
        success: false,
        error: 'At least one power must remain enabled (or revoke the role instead).',
      };
    }

    const nextGhostEnabled = permissions.canPrivateMode
      ? Boolean(params.currentGhostPrivateEnabled ?? isGhostRole)
      : false;
    const nowIso = new Date().toISOString();

    const powerSummaryParts: string[] = [];
    if (permissions.canPrivateMode) powerSummaryParts.push('Private/Ghost ID');
    if (permissions.canDropBroadcast) powerSummaryParts.push('Drop/Ban Broadcasts');
    if (permissions.canBanId) powerSummaryParts.push('Suspend/Ban IDs');

    const batch = writeBatch(db);
    batch.update(doc(db, 'platform_staff', uid), {
      permissions,
      ghostPrivateEnabled: nextGhostEnabled,
    });
    const logId = makeActionId('staffperm');
    batch.set(doc(db, 'progression_audit_logs', logId), {
      id: logId,
      adminUid: admin.uid,
      adminEmail: admin.email,
      action: `staff_permissions_updated_${params.role}`,
      targetUid: uid,
      targetLabel: params.targetName || uid,
      summary: `Updated ${params.role} powers for ${params.targetName || uid}: ${powerSummaryParts.join(', ')}`,
      reason: 'Admin granular permission update',
      createdAt: nowIso,
    });
    await batch.commit();

    try {
      const headers = await getBearerHeaders();
      await apiFetch('/api/admin/staff/sync', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'appoint',
          uid,
          role: params.role,
          showTag: params.role === 'official_moderator' || params.role === 'official_id',
          name: params.targetName,
          permissions,
          ghostPrivateEnabled: nextGhostEnabled,
        }),
      });
    } catch {
      // Firestore remains authoritative
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to update permissions.' };
  }
}

export async function adminRevokePlatformStaff(params: {
  targetUid: string;
  targetName: string;
  previousRole?: AppointableStaffRole;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const isGhostRole = params.previousRole === 'ghost_id';
    const admin = assertVerifiedAdminForStaff(isGhostRole);
    const uid = params.targetUid.trim();
    if (!isValidDocId(uid)) {
      return { success: false, error: 'Valid target user UID is required.' };
    }

    const nowIso = new Date().toISOString();
    const batch = writeBatch(db);
    batch.delete(doc(db, 'platform_staff', uid));
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (userSnap.exists()) {
      batch.update(doc(db, 'users', uid), {
        publicStaffBadge: 'none',
      });
    }
    const logId = makeActionId('staffrm');
    batch.set(doc(db, 'progression_audit_logs', logId), {
      id: logId,
      adminUid: admin.uid,
      adminEmail: admin.email,
      action: 'staff_revoked',
      targetUid: uid,
      targetLabel: params.targetName || uid,
      summary: `Removed ${params.previousRole || 'staff'} role from ${params.targetName || uid}`,
      reason: 'Admin staff revocation',
      createdAt: nowIso,
    });
    await batch.commit();

    try {
      const headers = await getBearerHeaders();
      await apiFetch('/api/admin/staff/sync', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'revoke', uid, role: params.previousRole }),
      });
    } catch {
      // Firestore remains authoritative
    }

    void sendPushNotification({
      targetUserId: uid,
      type: 'system',
      title: isGhostRole ? '👻 Ghost ID Access Removed' : '🛡️ Moderation Access Updated',
      message: isGhostRole
        ? 'Your Lenzo Party Ghost ID access has been removed by Administration.'
        : 'Your Lenzo Party Moderator / Official ID privileges have been removed by Administration.',
      actionType: 'open_notifications',
      priority: 'high',
      eventKey: 'staff_revoked',
    });

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to revoke staff role.' };
  }
}

// ============================================================================
// 3. ON-BROADCAST MODERATOR & OFFICIAL ID ENFORCEMENT ACTIONS
// ============================================================================

async function resolveCurrentActor(
  requiredPower?: 'canDropBroadcast' | 'canBanId'
): Promise<{
  uid: string;
  name: string;
  role: 'admin' | AppointableStaffRole;
  permissions: PlatformStaffPermissions;
}> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign in required to perform moderation actions.');
  }
  const email = getFirebaseUserEmail(user);
  if (isAuthorizedAdminEmail(email) && isVerifiedAdminSession()) {
    return {
      uid: user.uid,
      name: user.displayName || 'Lenzo Administration',
      role: 'admin',
      permissions: { canPrivateMode: true, canDropBroadcast: true, canBanId: true },
    };
  }
  let rec: PlatformStaffRecord | null = null;
  if (myCurrentStaffRecord && myCurrentStaffRecord.uid === user.uid && myCurrentStaffRecord.active) {
    rec = myCurrentStaffRecord;
  } else {
    const snap = await getDoc(doc(db, 'platform_staff', user.uid));
    if (snap.exists()) {
      const mapped = mapStaffDoc(snap.id, snap.data() as Record<string, any>);
      if (mapped.active) {
        myCurrentStaffRecord = mapped;
        rec = mapped;
      }
    }
  }
  if (!rec) {
    throw new Error('Access denied: Only authorized Moderators, Official IDs, or Admins can perform this action.');
  }
  if (requiredPower === 'canBanId' && !rec.permissions.canBanId) {
    throw new Error('Your role does not have Suspend / Ban User ID permission enabled.');
  }
  if (requiredPower === 'canDropBroadcast' && !rec.permissions.canDropBroadcast) {
    throw new Error('Your role does not have Drop / Ban Broadcast permission enabled.');
  }
  return {
    uid: user.uid,
    name: rec.name || user.displayName || 'Lenzo Moderator',
    role: rec.role,
    permissions: rec.permissions,
  };
}

async function logModerationAction(params: {
  actor: { uid: string; name: string; role: 'admin' | AppointableStaffRole };
  targetUid: string;
  targetName: string;
  targetDisplayId?: string;
  actionType: ModerationActionType;
  roomId?: string;
  streamId?: string;
  reason: string;
  expiresAt?: number;
}): Promise<void> {
  const id = makeActionId('modact');
  const nowMillis = Date.now();
  const payload: Record<string, any> = {
    id,
    actorUid: params.actor.uid.slice(0, 128),
    actorName: params.actor.name.slice(0, 80),
    actorRole: params.actor.role,
    targetUid: params.targetUid.slice(0, 128),
    targetName: (params.targetName || 'Lenzo User').slice(0, 80),
    targetDisplayId: (params.targetDisplayId || params.targetUid.slice(0, 6).toUpperCase()).slice(0, 32),
    actionType: params.actionType,
    reason: (params.reason || 'Moderation action').slice(0, 300),
    createdAt: new Date(nowMillis).toISOString(),
    createdAtMillis: nowMillis,
  };
  if (params.roomId) payload.roomId = params.roomId.slice(0, 128);
  if (params.streamId) payload.streamId = params.streamId.slice(0, 128);
  if (typeof params.expiresAt === 'number' && params.expiresAt > 0) {
    payload.expiresAt = params.expiresAt;
  }
  await setDoc(doc(db, 'moderation_actions', id), payload).catch((err) => {
    console.warn('[PlatformModeration] Action log notice:', err);
  });
}

function getActorPublicLabel(role: 'admin' | AppointableStaffRole): string {
  if (role === 'official_id') return 'Lenzo Party Official';
  if (role === 'admin') return 'Lenzo Party Administration';
  return 'Lenzo Party Moderation';
}

export async function fetchTargetModerationStatus(
  targetUid: string
): Promise<TargetModerationSnapshot | null> {
  if (!isValidDocId(targetUid) || !auth.currentUser) return null;
  try {
    const snap = await getDoc(doc(db, 'users', targetUid));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, any>;
    const rawEmail = String(data.email || '');
    return {
      uid: targetUid,
      name: String(data.fullName || 'Lenzo User'),
      displayId: String(data.displayId || targetUid.slice(0, 6).toUpperCase()),
      accountStatus:
        data.accountStatus === 'blocked' || data.isBlocked
          ? 'blocked'
          : data.accountStatus === 'suspended'
            ? 'suspended'
            : data.accountStatus === 'pending'
              ? 'pending'
              : 'active',
      isBlocked: Boolean(data.isBlocked || data.accountStatus === 'blocked'),
      blockReason: String(data.blockReason || ''),
      suspendedUntil: typeof data.suspendedUntil === 'number' ? data.suspendedUntil : 0,
      suspendReason: String(data.suspendReason || ''),
      liveBannedUntil: typeof data.liveBannedUntil === 'number' ? data.liveBannedUntil : 0,
      liveBanReason: String(data.liveBanReason || ''),
      partyBannedUntil: typeof data.partyBannedUntil === 'number' ? data.partyBannedUntil : 0,
      partyBanReason: String(data.partyBanReason || ''),
      publicStaffBadge:
        data.publicStaffBadge === 'official_moderator' || data.publicStaffBadge === 'official_id'
          ? data.publicStaffBadge
          : 'none',
      isAdmin: Boolean(data.isAdmin || isAuthorizedAdminEmail(rawEmail)),
    };
  } catch {
    return null;
  }
}

export function subscribeRecentModerationActions(
  onUpdate: (actions: ModerationActionRecord[]) => void,
  onError?: (msg: string) => void
): () => void {
  if (!auth.currentUser) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'moderation_actions'),
    orderBy('createdAtMillis', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: ModerationActionRecord[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, any>;
        return {
          id: String(data.id || d.id),
          actorUid: String(data.actorUid || ''),
          actorName: String(data.actorName || 'Moderator'),
          actorRole:
            data.actorRole === 'admin' ||
            data.actorRole === 'official_moderator' ||
            data.actorRole === 'private_moderator' ||
            data.actorRole === 'official_id' ||
            data.actorRole === 'ghost_id'
              ? data.actorRole
              : 'official_moderator',
          targetUid: String(data.targetUid || ''),
          targetName: String(data.targetName || 'Lenzo User'),
          targetDisplayId: String(data.targetDisplayId || ''),
          actionType: data.actionType as ModerationActionType,
          roomId: data.roomId ? String(data.roomId) : undefined,
          streamId: data.streamId ? String(data.streamId) : undefined,
          reason: String(data.reason || ''),
          expiresAt: typeof data.expiresAt === 'number' ? data.expiresAt : undefined,
          createdAt: String(data.createdAt || ''),
          createdAtMillis: typeof data.createdAtMillis === 'number' ? data.createdAtMillis : 0,
        };
      });
      onUpdate(list);
    },
    (err) => {
      onError?.(err?.message || 'Could not load moderation actions.');
      onUpdate([]);
    }
  );
}

/**
 * Suspend or Unsuspend a user ID from the entire app (on-the-spot Moderator / Official ID control).
 */
export async function moderatorSetAppSuspension(params: {
  targetUid: string;
  targetName: string;
  targetDisplayId?: string;
  suspended: boolean;
  durationHours?: number; // 0 = indefinite/until unsuspended
  reason?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const actor = await resolveCurrentActor('canBanId');
    const targetUid = params.targetUid.trim();
    if (!isValidDocId(targetUid)) return { success: false, error: 'Invalid target user.' };
    if (targetUid === actor.uid && params.suspended) {
      return { success: false, error: 'You cannot suspend your own account.' };
    }

    const nowIso = new Date().toISOString();
    const hours = Math.max(0, Math.floor(Number(params.durationHours ?? 24)));
    const suspendedUntil = params.suspended && hours > 0 ? Date.now() + hours * 3_600_000 : 0;
    const actorLabel = getActorPublicLabel(actor.role);
    const cleanReason = (
      params.reason?.trim() ||
      (params.suspended ? `Account suspended from app by ${actorLabel}.` : 'Suspension lifted.')
    ).slice(0, 280);

    await updateDoc(doc(db, 'users', targetUid), {
      accountStatus: params.suspended ? 'suspended' : 'active',
      isBlocked: false,
      suspendedUntil: params.suspended ? suspendedUntil : 0,
      suspendReason: params.suspended ? cleanReason : '',
      suspendedAt: params.suspended ? nowIso : '',
      suspendedBy: params.suspended ? `${actorLabel} (${actor.uid.slice(0, 8)})` : '',
    });

    await logModerationAction({
      actor,
      targetUid,
      targetName: params.targetName,
      targetDisplayId: params.targetDisplayId,
      actionType: params.suspended ? 'suspend_app' : 'unsuspend_app',
      reason: cleanReason,
      expiresAt: suspendedUntil || undefined,
    });

    const durText = !params.suspended
      ? ''
      : hours === 0
        ? 'Permanent'
        : hours >= 24
          ? `${Math.round(hours / 24)} day(s)`
          : `${hours} hour(s)`;

    void sendPushNotification({
      targetUserId: targetUid,
      type: 'system',
      title: params.suspended ? '⚠️ Account Suspended from App' : '✅ Account Suspension Lifted',
      message: params.suspended
        ? `Your account has been suspended (${durText}) by ${actorLabel}. ${cleanReason}`
        : `Your account suspension has been lifted by ${actorLabel}. You can use Lenzo Party again.`,
      actionType: 'open_notifications',
      priority: 'urgent',
      eventKey: params.suspended ? 'mod_suspend' : 'mod_unsuspend',
    });

    return { success: true };
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (msg.toLowerCase().includes('permission')) {
      return { success: false, error: 'Protected staff or admin accounts cannot be suspended.' };
    }
    return { success: false, error: msg || 'Failed to update app suspension.' };
  }
}

/**
 * Block or Unblock a user ID globally from the app.
 */
export async function moderatorSetIdBlock(params: {
  targetUid: string;
  targetName: string;
  targetDisplayId?: string;
  blocked: boolean;
  reason?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const actor = await resolveCurrentActor('canBanId');
    const targetUid = params.targetUid.trim();
    if (!isValidDocId(targetUid)) return { success: false, error: 'Invalid target user.' };
    if (targetUid === actor.uid && params.blocked) {
      return { success: false, error: 'You cannot block your own account.' };
    }

    const nowIso = new Date().toISOString();
    const actorLabel = getActorPublicLabel(actor.role);
    const cleanReason = (
      params.reason?.trim() ||
      (params.blocked ? `ID blocked by ${actorLabel}.` : 'ID unblocked.')
    ).slice(0, 280);

    await updateDoc(doc(db, 'users', targetUid), {
      isBlocked: params.blocked,
      accountStatus: params.blocked ? 'blocked' : 'active',
      blockReason: params.blocked ? cleanReason : '',
      blockedAt: params.blocked ? nowIso : '',
      blockedBy: params.blocked ? `${actorLabel} (${actor.uid.slice(0, 8)})` : '',
      ...(params.blocked ? {} : { suspendedUntil: 0, suspendReason: '' }),
    });

    await logModerationAction({
      actor,
      targetUid,
      targetName: params.targetName,
      targetDisplayId: params.targetDisplayId,
      actionType: params.blocked ? 'block_id' : 'unblock_id',
      reason: cleanReason,
    });

    void sendPushNotification({
      targetUserId: targetUid,
      type: 'system',
      title: params.blocked ? '🚫 Account ID Blocked' : '✅ Account ID Unblocked',
      message: params.blocked
        ? `Your Lenzo Party ID has been blocked by ${actorLabel}. ${cleanReason}`
        : `Your Lenzo Party ID has been unblocked by ${actorLabel}.`,
      actionType: 'open_notifications',
      priority: 'urgent',
      eventKey: params.blocked ? 'mod_block_id' : 'mod_unblock_id',
    });

    return { success: true };
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (msg.toLowerCase().includes('permission')) {
      return { success: false, error: 'Protected staff or admin accounts cannot be blocked.' };
    }
    return { success: false, error: msg || 'Failed to update ID block status.' };
  }
}

/**
 * Shut down a Live Stream immediately AND optionally ban the host from starting Live Streams for 24 hours.
 */
export async function moderatorShutdownOrBanLive(params: {
  streamId?: string;
  streamTitle?: string;
  targetUid: string;
  targetName: string;
  targetDisplayId?: string;
  ban24h: boolean;
  reason?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const actor = await resolveCurrentActor('canDropBroadcast');
    const targetUid = params.targetUid.trim();
    if (!isValidDocId(targetUid)) return { success: false, error: 'Invalid target host.' };
    if (targetUid === actor.uid) {
      return { success: false, error: 'You cannot ban your own Live Stream.' };
    }

    const actorLabel = getActorPublicLabel(actor.role);
    const cleanReason = (
      params.reason?.trim() ||
      (params.ban24h
        ? `Live Stream turned off and banned for 24 hours by ${actorLabel}.`
        : `Live Stream turned off by ${actorLabel}.`)
    ).slice(0, 280);

    const banExpiresAt = params.ban24h ? Date.now() + TWENTY_FOUR_HOURS_MS : 0;

    // 1. Apply 24h live ban on target user's Firestore doc first (also enforces staff immunity via rules!)
    if (params.ban24h) {
      await updateDoc(doc(db, 'users', targetUid), {
        liveBannedUntil: banExpiresAt,
        liveBanReason: cleanReason,
        liveBannedBy: `${actorLabel} (${actor.uid.slice(0, 8)})`,
      });
    }

    // 2. Shut down the active live stream on backend WebSocket & Firestore
    const canonicalStreamId =
      params.streamId?.trim() ||
      `live_${targetUid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 96)}`;

    const headers = await getBearerHeaders();
    await apiFetch(`/api/moderation/streams/${encodeURIComponent(canonicalStreamId)}/end`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        reason: cleanReason,
        targetUid,
        ban24h: params.ban24h,
        banExpiresAt,
      }),
    }).catch(() => null);

    try {
      await deleteDoc(doc(db, 'live_streams', canonicalStreamId));
    } catch {
      await updateDoc(doc(db, 'live_streams', canonicalStreamId), {
        status: 'ended',
        isLive: false,
        hostPresent: false,
      }).catch(() => null);
    }

    await logModerationAction({
      actor,
      targetUid,
      targetName: params.targetName,
      targetDisplayId: params.targetDisplayId,
      actionType: params.ban24h ? 'ban_live_24h' : 'end_live',
      streamId: canonicalStreamId,
      reason: cleanReason,
      expiresAt: banExpiresAt || undefined,
    });

    // 3. Instant notification to host
    void sendPushNotification({
      targetUserId: targetUid,
      type: 'rooms',
      title: params.ban24h ? '🚫 Live Stream Banned (24 Hours)' : '⚠️ Live Stream Turned Off',
      message: params.ban24h
        ? `Your Live Stream has been turned off and banned for 24 hours by ${actorLabel}. Reason: ${cleanReason}`
        : `Your Live Stream has been turned off by ${actorLabel}. Reason: ${cleanReason}`,
      actionType: 'open_notifications',
      priority: 'urgent',
      eventKey: params.ban24h ? 'mod_live_ban_24h' : 'mod_live_end',
    });

    return { success: true };
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (msg.toLowerCase().includes('permission')) {
      return { success: false, error: 'Protected staff or admin streams cannot be banned.' };
    }
    return { success: false, error: msg || 'Failed to shut down / ban live stream.' };
  }
}

/**
 * Lift an active 24-hour Live Stream ban immediately and notify the user.
 */
export async function moderatorUnbanLive(params: {
  targetUid: string;
  targetName: string;
  targetDisplayId?: string;
  reason?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const actor = await resolveCurrentActor('canDropBroadcast');
    const targetUid = params.targetUid.trim();
    if (!isValidDocId(targetUid)) return { success: false, error: 'Invalid target user.' };

    const actorLabel = getActorPublicLabel(actor.role);
    const cleanReason = (params.reason?.trim() || `Live Stream ban lifted by ${actorLabel}.`).slice(0, 280);

    await updateDoc(doc(db, 'users', targetUid), {
      liveBannedUntil: 0,
      liveBanReason: '',
      liveBannedBy: '',
    });

    await logModerationAction({
      actor,
      targetUid,
      targetName: params.targetName,
      targetDisplayId: params.targetDisplayId,
      actionType: 'unban_live',
      reason: cleanReason,
    });

    void sendPushNotification({
      targetUserId: targetUid,
      type: 'rooms',
      title: '✅ Live Stream Unbanned',
      message: `Your 24-hour Live Stream ban has been lifted by ${actorLabel}. You can go Live again now.`,
      actionType: 'open_notifications',
      priority: 'high',
      eventKey: 'mod_live_unban',
    });

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to unban live stream.' };
  }
}

/**
 * Drop/Close a Party Room immediately AND optionally ban the host from starting Party Rooms for 24 hours.
 */
export async function moderatorDropOrBanParty(params: {
  roomId?: string;
  roomTitle?: string;
  targetUid: string;
  targetName: string;
  targetDisplayId?: string;
  ban24h: boolean;
  reason?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const actor = await resolveCurrentActor('canDropBroadcast');
    const targetUid = params.targetUid.trim();
    if (!isValidDocId(targetUid)) return { success: false, error: 'Invalid target host.' };
    if (targetUid === actor.uid) {
      return { success: false, error: 'You cannot drop/ban your own Party Room.' };
    }

    const actorLabel = getActorPublicLabel(actor.role);
    const cleanReason = (
      params.reason?.trim() ||
      (params.ban24h
        ? `Party Room dropped and banned for 24 hours by ${actorLabel}.`
        : `Party Room dropped by ${actorLabel}.`)
    ).slice(0, 280);

    const banExpiresAt = params.ban24h ? Date.now() + TWENTY_FOUR_HOURS_MS : 0;

    // 1. Apply 24h party ban on target user's Firestore doc (also enforces staff immunity via rules!)
    if (params.ban24h) {
      await updateDoc(doc(db, 'users', targetUid), {
        partyBannedUntil: banExpiresAt,
        partyBanReason: cleanReason,
        partyBannedBy: `${actorLabel} (${actor.uid.slice(0, 8)})`,
      });
    }

    // 2. Drop the active Party Room immediately on server WebSocket & Firestore
    const canonicalRoomId = params.roomId?.trim() || '';
    if (canonicalRoomId) {
      const headers = await getBearerHeaders();
      await apiFetch(`/api/moderation/rooms/${encodeURIComponent(canonicalRoomId)}/end`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          reason: cleanReason,
          targetUid,
          ban24h: params.ban24h,
          banExpiresAt,
        }),
      }).catch(() => null);

      try {
        await deleteDoc(doc(db, 'party_rooms', canonicalRoomId));
      } catch {
        await updateDoc(doc(db, 'party_rooms', canonicalRoomId), {
          status: 'closed',
          hostPresent: false,
          announcement: cleanReason,
        }).catch(() => null);
      }
    }

    await logModerationAction({
      actor,
      targetUid,
      targetName: params.targetName,
      targetDisplayId: params.targetDisplayId,
      actionType: params.ban24h ? 'ban_party_24h' : 'drop_party',
      roomId: canonicalRoomId || undefined,
      reason: cleanReason,
      expiresAt: banExpiresAt || undefined,
    });

    // 3. Instant notification to host
    void sendPushNotification({
      targetUserId: targetUid,
      type: 'rooms',
      title: params.ban24h ? '🚫 Party Room Banned (24 Hours)' : '⚠️ Party Room Closed',
      message: params.ban24h
        ? `Your Party Room has been dropped and banned for 24 hours by ${actorLabel}. Reason: ${cleanReason}`
        : `Your Party Room has been closed by ${actorLabel}. Reason: ${cleanReason}`,
      actionType: 'open_notifications',
      priority: 'urgent',
      eventKey: params.ban24h ? 'mod_party_ban_24h' : 'mod_party_drop',
    });

    return { success: true };
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (msg.toLowerCase().includes('permission')) {
      return { success: false, error: 'Protected staff or admin Party Rooms cannot be banned.' };
    }
    return { success: false, error: msg || 'Failed to drop / ban Party Room.' };
  }
}

/**
 * Lift an active 24-hour Party Room ban immediately and notify the user.
 */
export async function moderatorUnbanParty(params: {
  targetUid: string;
  targetName: string;
  targetDisplayId?: string;
  reason?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const actor = await resolveCurrentActor('canDropBroadcast');
    const targetUid = params.targetUid.trim();
    if (!isValidDocId(targetUid)) return { success: false, error: 'Invalid target user.' };

    const actorLabel = getActorPublicLabel(actor.role);
    const cleanReason = (params.reason?.trim() || `Party Room ban lifted by ${actorLabel}.`).slice(0, 280);

    await updateDoc(doc(db, 'users', targetUid), {
      partyBannedUntil: 0,
      partyBanReason: '',
      partyBannedBy: '',
    });

    await logModerationAction({
      actor,
      targetUid,
      targetName: params.targetName,
      targetDisplayId: params.targetDisplayId,
      actionType: 'unban_party',
      reason: cleanReason,
    });

    void sendPushNotification({
      targetUserId: targetUid,
      type: 'rooms',
      title: '✅ Party Room Unbanned',
      message: `Your 24-hour Party Room ban has been lifted by ${actorLabel}. You can start Party Rooms again now.`,
      actionType: 'open_notifications',
      priority: 'high',
      eventKey: 'mod_party_unban',
    });

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to unban Party Room.' };
  }
}

export function formatBanCountdown(expiresAt?: number | null): string {
  if (!expiresAt || expiresAt <= Date.now()) return '';
  const diffMs = expiresAt - Date.now();
  const hours = Math.floor(diffMs / 3_600_000);
  const mins = Math.ceil((diffMs % 3_600_000) / 60_000);
  if (hours > 0) return `${hours}h ${mins}m remaining`;
  return `${Math.max(1, mins)}m remaining`;
}
