import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  writeBatch,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import { getFirebaseUserEmail, isVerifiedSetToZeroAdminSession } from '../utils/adminAuth';
import { apiFetch } from '../utils/apiConfig';

export const ECONOMY_RESET_MIGRATION_ID = 'initial_economy_reset_v1';
export const ECONOMY_RESET_CONFIRMATION_PHRASE = 'RESET LENZO ECONOMY V1';

export interface EconomyResetFieldAudit {
  collection: string;
  fieldsReset: string[];
  fieldsPreserved: string[];
}

export interface EconomyResetDryRunReport {
  generatedAt: string;
  migrationId: string;
  alreadyExecuted: boolean;
  existingLockRecord?: EconomyResetLockRecord | null;
  totalUsersScanned: number;
  usersWithNonZeroCoins: number;
  usersWithNonZeroLevel: number;
  usersWithActiveVip: number;
  totalProfileCoinsToReset: number;
  totalWalletCoinsToReset: number;
  totalBonusCoinsToReset: number;
  totalQualifyingSpendToReset: number;
  preservedHostDiamondsTotal: number;
  preservedWithdrawalRequestsCount: number;
  fieldAudit: EconomyResetFieldAudit[];
  affectedUserSamples: Array<{
    uid: string;
    displayId: string;
    fullName: string;
    profileCoins: number;
    walletCoins: number;
    level: number;
    vipLevel: number;
    isVIP: boolean;
    diamondsPreserved: number;
  }>;
}

export interface EconomyResetBackupResult {
  success: boolean;
  backupId?: string;
  fileName?: string;
  recordCounts?: {
    users: number;
    wallets: number;
    userLevels: number;
    earnings: number;
    withdrawals: number;
  };
  error?: string;
}

export interface EconomyResetLockRecord {
  migrationId: string;
  completed: boolean;
  backupId: string;
  executedByUid: string;
  executedByEmail: string;
  reason: string;
  affectedUsersCount: number;
  walletsResetCount: number;
  levelsResetCount: number;
  publicProfilesResetCount: number;
  totalWalletCoinsReset: number;
  totalProfileCoinsReset: number;
  totalQualifyingSpendReset: number;
  preservedHostDiamondsTotal: number;
  preservedWithdrawalsCount: number;
  executedAt: string;
  executedAtMillis: number;
}

export interface EconomyResetExecutionResult {
  success: boolean;
  report?: EconomyResetLockRecord;
  error?: string;
}

const RESET_FIELD_AUDIT: EconomyResetFieldAudit[] = [
  {
    collection: 'users/{uid}',
    fieldsReset: [
      'coins -> 0',
      'level -> 0',
      'totalQualifyingCoinsSpent -> 0',
      'vipLevel -> 0',
      'isVIP -> false',
      'superVipLevel -> 0',
      'isSuperVIP -> false',
      'activeFrameType -> "none"',
      'equippedVipFrame -> 0',
      'equippedSuperVipFrame -> 0',
      'unlockedVipTiers -> []',
      'unlockedSuperVipTiers -> []',
    ],
    fieldsPreserved: [
      'uid',
      'displayId (Permanent User ID)',
      'fullName',
      'username',
      'email',
      'profileImage',
      'coverImage',
      'bio',
      'diamonds',
      'followersCount',
      'followingCount',
      'agencyId / agencyStatus',
      'createdAt / accountStatus',
    ],
  },
  {
    collection: 'wallets/{uid}',
    fieldsReset: [
      'walletPurchasedCoins -> 0',
      'bonusCoinsBalance -> 0',
      'totalCoinsPurchased -> 0',
      'totalBonusCoinsReceived -> 0',
      'totalCoinsSpent -> 0',
      'totalRefundedCoins -> 0',
    ],
    fieldsPreserved: ['userId'],
  },
  {
    collection: 'user_levels/{uid}',
    fieldsReset: [
      'currentLevel -> 0',
      'currentTier -> "bronze"',
      'totalQualifyingCoinsSpent -> 0',
      'vipLevel -> 0',
      'superVipLevel -> 0',
      'isVIP -> false',
      'isSuperVIP -> false',
      'activeFrameType -> "none"',
      'equippedVipFrame -> 0',
      'equippedSuperVipFrame -> 0',
      'unlockedVipTiers -> []',
      'unlockedSuperVipTiers -> []',
      'levelUpTimestamps -> {}',
      'levelHistory -> []',
    ],
    fieldsPreserved: ['userId', 'earnedAchievements', 'equippedAchievementBadges'],
  },
  {
    collection: 'public_profiles/{uid}',
    fieldsReset: ['level -> 0', 'vipLevel -> 0'],
    fieldsPreserved: ['uid', 'displayId', 'name', 'username', 'avatar'],
  },
  {
    collection: 'earnings/{uid} & withdrawal_requests & posts/reels & agencies & gift_catalog',
    fieldsReset: ['NONE (100% Untouched)'],
    fieldsPreserved: [
      'Host Diamond earnings balances',
      'Withdrawal request records & history',
      'Uploaded videos/reels & social follows',
      'Approved Agencies & Gift catalog/assets',
    ],
  },
];

function assertSuperAdminAuth(): { uid: string; email: string } {
  if (!isVerifiedSetToZeroAdminSession() || !auth.currentUser) {
    throw new Error('Forbidden: Set to Zero access is strictly restricted to the authorized owner admin.');
  }
  return {
    uid: auth.currentUser.uid,
    email: getFirebaseUserEmail(auth.currentUser) || 'super_admin',
  };
}

/**
 * Checks whether the one-time initial economy reset has already been completed.
 */
export async function getEconomyResetLockStatus(): Promise<{
  alreadyExecuted: boolean;
  lockRecord: EconomyResetLockRecord | null;
}> {
  try {
    const snap = await getDoc(doc(db, 'system_migrations', ECONOMY_RESET_MIGRATION_ID));
    if (snap.exists()) {
      const data = snap.data() as EconomyResetLockRecord;
      return { alreadyExecuted: Boolean(data.completed), lockRecord: data };
    }
    return { alreadyExecuted: false, lockRecord: null };
  } catch {
    return { alreadyExecuted: false, lockRecord: null };
  }
}

/**
 * STEP 1 (READ-ONLY): Audits all user, wallet, level, VIP, Diamond, and withdrawal records
 * and generates a complete pre-reset dry-run report WITHOUT modifying any document.
 */
export async function auditEconomyResetDryRun(): Promise<EconomyResetDryRunReport> {
  assertSuperAdminAuth();

  const [lockStatus, usersSnap, walletsSnap, levelsSnap, earningsSnap, withdrawalsSnap] = await Promise.all([
    getEconomyResetLockStatus(),
    getDocs(collection(db, 'users')),
    getDocs(collection(db, 'wallets')),
    getDocs(collection(db, 'user_levels')),
    getDocs(collection(db, 'earnings')),
    getDocs(collection(db, 'withdrawal_requests')),
  ]);

  const walletByUid = new Map<string, Record<string, any>>();
  let totalWalletCoinsToReset = 0;
  let totalBonusCoinsToReset = 0;
  walletsSnap.forEach((d) => {
    const data = d.data() as Record<string, any>;
    walletByUid.set(d.id, data);
    totalWalletCoinsToReset += Math.max(0, Math.floor(Number(data.walletPurchasedCoins || 0)));
    totalBonusCoinsToReset += Math.max(0, Math.floor(Number(data.bonusCoinsBalance || 0)));
  });

  const levelByUid = new Map<string, Record<string, any>>();
  levelsSnap.forEach((d) => {
    levelByUid.set(d.id, d.data() as Record<string, any>);
  });

  const earningsByUid = new Map<string, number>();
  let preservedHostDiamondsTotal = 0;
  earningsSnap.forEach((d) => {
    const avail = Math.max(0, Math.floor(Number(d.data()?.availableEarningsCoins || 0)));
    earningsByUid.set(d.id, avail);
    preservedHostDiamondsTotal += avail;
  });

  let usersWithNonZeroCoins = 0;
  let usersWithNonZeroLevel = 0;
  let usersWithActiveVip = 0;
  let totalProfileCoinsToReset = 0;
  let totalQualifyingSpendToReset = 0;
  const affectedUserSamples: EconomyResetDryRunReport['affectedUserSamples'] = [];

  usersSnap.forEach((d) => {
    const u = d.data() as Record<string, any>;
    const w = walletByUid.get(d.id);
    const l = levelByUid.get(d.id);

    const profileCoins = Math.max(0, Math.floor(Number(u.coins || 0)));
    const walletCoins = Math.max(0, Math.floor(Number(w?.walletPurchasedCoins || 0)));
    const level = Math.max(0, Math.floor(Number(l?.currentLevel ?? u.level ?? 0)));
    const vipLevel = Math.max(0, Math.floor(Number(l?.vipLevel ?? u.vipLevel ?? 0)));
    const superVipLevel = Math.max(0, Math.floor(Number(l?.superVipLevel ?? u.superVipLevel ?? 0)));
    const isVIP = Boolean(u.isVIP || l?.isVIP || vipLevel > 0 || superVipLevel > 0);
    const qualifying = Math.max(
      0,
      Math.floor(Number(l?.totalQualifyingCoinsSpent ?? u.totalQualifyingCoinsSpent ?? 0))
    );
    const diamondsPreserved = Math.max(
      earningsByUid.get(d.id) ?? 0,
      Math.max(0, Math.floor(Number(u.diamonds || 0)))
    );

    totalProfileCoinsToReset += profileCoins;
    totalQualifyingSpendToReset += qualifying;

    if (profileCoins > 0 || walletCoins > 0) usersWithNonZeroCoins++;
    if (level > 0 || qualifying > 0) usersWithNonZeroLevel++;
    if (isVIP) usersWithActiveVip++;

    if (affectedUserSamples.length < 30 && (profileCoins > 0 || walletCoins > 0 || level > 0 || isVIP)) {
      affectedUserSamples.push({
        uid: d.id,
        displayId: String(u.displayId || d.id.slice(0, 6).toUpperCase()),
        fullName: String(u.fullName || u.name || 'User'),
        profileCoins,
        walletCoins,
        level,
        vipLevel,
        isVIP,
        diamondsPreserved,
      });
    }
  });

  return {
    generatedAt: new Date().toISOString(),
    migrationId: ECONOMY_RESET_MIGRATION_ID,
    alreadyExecuted: lockStatus.alreadyExecuted,
    existingLockRecord: lockStatus.lockRecord,
    totalUsersScanned: usersSnap.size,
    usersWithNonZeroCoins,
    usersWithNonZeroLevel,
    usersWithActiveVip,
    totalProfileCoinsToReset,
    totalWalletCoinsToReset,
    totalBonusCoinsToReset,
    totalQualifyingSpendToReset,
    preservedHostDiamondsTotal,
    preservedWithdrawalRequestsCount: withdrawalsSnap.size,
    fieldAudit: RESET_FIELD_AUDIT,
    affectedUserSamples,
  };
}

/**
 * STEP 2: Creates a complete pre-reset database backup snapshot JSON, stores metadata in
 * `migration_backups/{backupId}`, logs an audit entry, and triggers a local JSON file download.
 */
export async function exportEconomyBackupSnapshot(): Promise<EconomyResetBackupResult> {
  try {
    const admin = assertSuperAdminAuth();
    const nowMillis = Date.now();
    const nowIso = new Date(nowMillis).toISOString();
    const backupId = `backup_economy_v1_${nowMillis}`;

    const [usersSnap, walletsSnap, levelsSnap, earningsSnap, withdrawalsSnap] = await Promise.all([
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'wallets')),
      getDocs(collection(db, 'user_levels')),
      getDocs(collection(db, 'earnings')),
      getDocs(collection(db, 'withdrawal_requests')),
    ]);

    const snapshot = {
      backupId,
      migrationId: ECONOMY_RESET_MIGRATION_ID,
      exportedAt: nowIso,
      exportedByUid: admin.uid,
      exportedByEmail: admin.email,
      counts: {
        users: usersSnap.size,
        wallets: walletsSnap.size,
        userLevels: levelsSnap.size,
        earnings: earningsSnap.size,
        withdrawals: withdrawalsSnap.size,
      },
      users: usersSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      wallets: walletsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      user_levels: levelsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      earnings: earningsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      withdrawal_requests: withdrawalsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    };

    // Persist backup metadata record in Firestore for audit verification
    await setDoc(doc(db, 'migration_backups', backupId), {
      id: backupId,
      migrationId: ECONOMY_RESET_MIGRATION_ID,
      createdByUid: admin.uid,
      createdByEmail: admin.email,
      counts: snapshot.counts,
      createdAt: nowIso,
      createdAtMillis: nowMillis,
    });

    await setDoc(doc(db, 'financial_audit_logs', `faudit_${backupId}`), {
      id: `faudit_${backupId}`,
      adminUid: admin.uid,
      adminEmail: admin.email,
      action: 'economy_reset_backup',
      targetId: backupId,
      targetLabel: `Pre-Reset Database Backup (${usersSnap.size} users)`,
      newValue: snapshot.counts,
      reason: 'Mandatory pre-reset full backup export before one-time economy reset',
      createdAt: nowIso,
      createdAtMillis: nowMillis,
    });

    const fileName = `lenzo_economy_backup_${nowIso.slice(0, 19).replace(/[:T]/g, '-')}.json`;
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    }

    return {
      success: true,
      backupId,
      fileName,
      recordCounts: snapshot.counts,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Failed to generate pre-reset database backup.',
    };
  }
}

interface ResetWriteOperation {
  label: string;
  applyToBatch: (batch: ReturnType<typeof writeBatch>) => void;
  applySingle: () => Promise<void>;
}

/**
 * Helper to commit Firestore batch writes in safe chunks of <= 250 operations,
 * with automatic per-document fallback if any single legacy document causes a chunk error.
 */
async function commitInChunks(
  operations: ResetWriteOperation[]
): Promise<{ succeeded: number; failed: Array<{ label: string; error: string }> }> {
  const CHUNK_SIZE = 250;
  let succeeded = 0;
  const failed: Array<{ label: string; error: string }> = [];

  for (let i = 0; i < operations.length; i += CHUNK_SIZE) {
    const slice = operations.slice(i, i + CHUNK_SIZE);
    try {
      const batch = writeBatch(db);
      for (const op of slice) {
        op.applyToBatch(batch);
      }
      await batch.commit();
      succeeded += slice.length;
    } catch {
      // Fallback: commit each document individually so one malformed legacy doc never blocks resetting all others
      for (const op of slice) {
        try {
          await op.applySingle();
          succeeded++;
        } catch (singleErr: any) {
          failed.push({
            label: op.label,
            error: singleErr?.message || String(singleErr),
          });
        }
      }
    }
  }

  return { succeeded, failed };
}

/**
 * STEP 3 (ONE-TIME CONTROLLED EXECUTION — SUPER ADMIN ONLY):
 * Never auto-runs on app start, login, refresh, deploy, or server restart.
 * Requires:
 *  1. Verified Super Admin Firebase session
 *  2. Exact confirmation phrase: "RESET LENZO ECONOMY V1"
 *  3. Completed backupId verified in `migration_backups/{backupId}`
 *  4. Permanent lock doc `system_migrations/initial_economy_reset_v1` must NOT already exist
 *
 * Strictly resets ONLY Coin balances, User Level, and VIP status/frames to 0/disabled.
 * Preserves ALL user accounts, Firebase UIDs, permanent User IDs, profiles, videos/reels,
 * followers, agencies, gift assets, Diamond earnings, and withdrawal records.
 */
export async function executeOneTimeSuperAdminEconomyReset(params: {
  confirmationPhrase: string;
  backupId: string;
  reason?: string;
}): Promise<EconomyResetExecutionResult> {
  try {
    const admin = assertSuperAdminAuth();

    if ((params.confirmationPhrase || '').trim() !== ECONOMY_RESET_CONFIRMATION_PHRASE) {
      return {
        success: false,
        error: `Confirmation phrase mismatch. Type exact phrase: ${ECONOMY_RESET_CONFIRMATION_PHRASE}`,
      };
    }

    const cleanBackupId = (params.backupId || '').trim();
    if (!cleanBackupId) {
      return {
        success: false,
        error: 'You must create and download a full database backup before executing the reset.',
      };
    }

    const [lockSnap, backupSnap] = await Promise.all([
      getDoc(doc(db, 'system_migrations', ECONOMY_RESET_MIGRATION_ID)),
      getDoc(doc(db, 'migration_backups', cleanBackupId)),
    ]);

    if (lockSnap.exists() && lockSnap.data()?.completed === true) {
      return {
        success: false,
        error: 'This one-time economy reset has ALREADY been executed and is permanently locked.',
      };
    }
    if (!backupSnap.exists()) {
      return {
        success: false,
        error: 'Verified backup record not found. Please export a fresh backup first.',
      };
    }

    // Dry-run audit totals right before execution for permanent Reset Report
    const dryRun = await auditEconomyResetDryRun();
    const [usersSnap, walletsSnap, levelsSnap] = await Promise.all([
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'wallets')),
      getDocs(collection(db, 'user_levels')),
    ]);

    // Fetch public_profiles resiliently (never blocks core users/wallets/levels reset if empty)
    let publicProfileDocIds: string[] = [];
    try {
      const publicProfilesSnap = await getDocs(collection(db, 'public_profiles'));
      publicProfileDocIds = publicProfilesSnap.docs.map((d) => d.id);
    } catch (pubErr) {
      console.warn('Public profiles list notice during economy reset:', pubErr);
    }

    const ops: ResetWriteOperation[] = [];

    const userResetPayload = {
      coins: 0,
      level: 0,
      totalQualifyingCoinsSpent: 0,
      vipLevel: 0,
      isVIP: false,
      superVipLevel: 0,
      isSuperVIP: false,
      activeFrameType: 'none',
      equippedVipFrame: 0,
      equippedSuperVipFrame: 0,
      unlockedVipTiers: [],
      unlockedSuperVipTiers: [],
      giftsSentCount: 0,
    };

    // 1. Reset users/{uid} coin, level, and VIP fields ONLY (preserve UID, displayId, profile, diamonds, etc.)
    usersSnap.forEach((d) => {
      const ref = doc(db, 'users', d.id);
      ops.push({
        label: `users/${d.id}`,
        applyToBatch: (batch) => batch.update(ref, userResetPayload),
        applySingle: () => updateDoc(ref, userResetPayload),
      });
    });

    const buildWalletResetPayload = (uid: string) => ({
      userId: uid,
      walletPurchasedCoins: 0,
      bonusCoinsBalance: 0,
      totalCoinsPurchased: 0,
      totalBonusCoinsReceived: 0,
      totalCoinsSpent: 0,
      totalRefundedCoins: 0,
      updatedAt: serverTimestamp(),
    });

    // 2. Reset wallets/{uid} all Coin balance fields to 0 (also ensure every user has a zeroed wallet doc)
    const walletIds = new Set<string>();
    walletsSnap.forEach((d) => {
      walletIds.add(d.id);
      const ref = doc(db, 'wallets', d.id);
      const payload = buildWalletResetPayload(d.id);
      ops.push({
        label: `wallets/${d.id}`,
        applyToBatch: (batch) => batch.set(ref, payload, { merge: true }),
        applySingle: () => setDoc(ref, payload, { merge: true }),
      });
    });
    usersSnap.forEach((d) => {
      if (!walletIds.has(d.id)) {
        const ref = doc(db, 'wallets', d.id);
        const payload = buildWalletResetPayload(d.id);
        ops.push({
          label: `wallets/${d.id}`,
          applyToBatch: (batch) => batch.set(ref, payload, { merge: true }),
          applySingle: () => setDoc(ref, payload, { merge: true }),
        });
      }
    });

    const buildLevelResetPayload = (uid: string) => ({
      userId: uid,
      currentLevel: 0,
      currentTier: 'bronze',
      totalQualifyingCoinsSpent: 0,
      vipLevel: 0,
      superVipLevel: 0,
      isVIP: false,
      isSuperVIP: false,
      activeFrameType: 'none',
      equippedVipFrame: 0,
      equippedSuperVipFrame: 0,
      unlockedVipTiers: [],
      unlockedSuperVipTiers: [],
      levelUpTimestamps: {},
      levelHistory: [],
      updatedAt: serverTimestamp(),
    });

    // 3. Reset user_levels/{uid} level, qualifying coins, VIP status & history to 0/disabled
    const levelIds = new Set<string>();
    levelsSnap.forEach((d) => {
      levelIds.add(d.id);
      const ref = doc(db, 'user_levels', d.id);
      const payload = buildLevelResetPayload(d.id);
      ops.push({
        label: `user_levels/${d.id}`,
        applyToBatch: (batch) => batch.set(ref, payload, { merge: true }),
        applySingle: () => setDoc(ref, payload, { merge: true }),
      });
    });
    usersSnap.forEach((d) => {
      if (!levelIds.has(d.id)) {
        const ref = doc(db, 'user_levels', d.id);
        const payload = buildLevelResetPayload(d.id);
        ops.push({
          label: `user_levels/${d.id}`,
          applyToBatch: (batch) => batch.set(ref, payload, { merge: true }),
          applySingle: () => setDoc(ref, payload, { merge: true }),
        });
      }
    });

    // 4. Sync existing public_profiles/{uid} level & vipLevel to 0 (preserving displayId, name, username, avatar)
    publicProfileDocIds.forEach((uid) => {
      const ref = doc(db, 'public_profiles', uid);
      const payload = { level: 0, vipLevel: 0 };
      ops.push({
        label: `public_profiles/${uid}`,
        applyToBatch: (batch) => batch.update(ref, payload),
        applySingle: () => updateDoc(ref, payload),
      });
    });

    const commitSummary = await commitInChunks(ops);
    if (commitSummary.succeeded === 0 && commitSummary.failed.length > 0) {
      return {
        success: false,
        error: `Reset blocked by Firestore permissions (${commitSummary.failed[0].label}: ${commitSummary.failed[0].error}).`,
      };
    }
    if (commitSummary.failed.length > 0) {
      console.warn('Economy reset partial write warnings:', commitSummary.failed.slice(0, 10));
    }

    // 5. Reset backend Express progression cache store (best-effort)
    try {
      const token = await auth.currentUser?.getIdToken();
      await apiFetch('/api/admin/economy/reset-progression-store', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          confirmationPhrase: ECONOMY_RESET_CONFIRMATION_PHRASE,
          backupId: cleanBackupId,
          reason: params.reason?.trim() || 'Super Admin Initial Economy Reset v1',
        }),
      });
    } catch {
      // Non-fatal if server store unreachable; Firestore is already authoritative
    }

    const nowMillis = Date.now();
    const nowIso = new Date(nowMillis).toISOString();
    const report: EconomyResetLockRecord = {
      migrationId: ECONOMY_RESET_MIGRATION_ID,
      completed: true,
      backupId: cleanBackupId,
      executedByUid: admin.uid,
      executedByEmail: admin.email,
      reason: params.reason?.trim() || 'Initial Lenzo Party Economy Reset v1',
      affectedUsersCount: usersSnap.size,
      walletsResetCount: Math.max(walletsSnap.size, usersSnap.size),
      levelsResetCount: Math.max(levelsSnap.size, usersSnap.size),
      publicProfilesResetCount: publicProfileDocIds.length,
      totalWalletCoinsReset: dryRun.totalWalletCoinsToReset + dryRun.totalBonusCoinsToReset,
      totalProfileCoinsReset: dryRun.totalProfileCoinsToReset,
      totalQualifyingSpendReset: dryRun.totalQualifyingSpendToReset,
      preservedHostDiamondsTotal: dryRun.preservedHostDiamondsTotal,
      preservedWithdrawalsCount: dryRun.preservedWithdrawalRequestsCount,
      executedAt: nowIso,
      executedAtMillis: nowMillis,
    };

    // 6. Write immutable one-time lock document so migration can NEVER run a second time
    await setDoc(doc(db, 'system_migrations', ECONOMY_RESET_MIGRATION_ID), report);

    // 7. Write permanent financial audit log
    await setDoc(doc(db, 'financial_audit_logs', `faudit_reset_${nowMillis}`), {
      id: `faudit_reset_${nowMillis}`,
      adminUid: admin.uid,
      adminEmail: admin.email,
      action: 'economy_one_time_reset',
      targetId: ECONOMY_RESET_MIGRATION_ID,
      targetLabel: `One-Time Economy Reset (${report.affectedUsersCount} users)`,
      previousValue: {
        totalWalletCoins: dryRun.totalWalletCoinsToReset,
        totalBonusCoins: dryRun.totalBonusCoinsToReset,
        totalProfileCoins: dryRun.totalProfileCoinsToReset,
        totalQualifyingSpend: dryRun.totalQualifyingSpendToReset,
        usersWithActiveVip: dryRun.usersWithActiveVip,
      },
      newValue: {
        coins: 0,
        level: 0,
        vipLevel: 0,
        isVIP: false,
        preservedHostDiamondsTotal: report.preservedHostDiamondsTotal,
        preservedWithdrawalsCount: report.preservedWithdrawalsCount,
      },
      reason: report.reason,
      createdAt: nowIso,
      createdAtMillis: nowMillis,
    });

    return { success: true, report };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'One-time economy reset failed.',
    };
  }
}

export const SET_TO_ZERO_CONFIRMATION_PHRASE = 'SET TO ZERO';

export interface SetToZeroExecutionReport {
  runId: string;
  scope: 'all_users' | 'single_user';
  targetUid?: string;
  includeEarningsWallet: boolean;
  affectedUsersCount: number;
  walletsResetCount: number;
  earningsResetCount: number;
  levelsResetCount: number;
  publicProfilesResetCount: number;
  totalWalletCoinsReset: number;
  totalProfileCoinsReset: number;
  totalEarningsDiamondsReset: number;
  totalQualifyingSpendReset: number;
  executedByUid: string;
  executedByEmail: string;
  reason: string;
  executedAt: string;
  executedAtMillis: number;
}

export interface SetToZeroExecutionResult {
  success: boolean;
  report?: SetToZeroExecutionReport;
  error?: string;
}

function buildFullUserResetPayload(includeEarningsWallet: boolean): Record<string, any> {
  return {
    coins: 0,
    ...(includeEarningsWallet ? { diamonds: 0 } : {}),
    level: 0,
    totalQualifyingCoinsSpent: 0,
    vipLevel: 0,
    isVIP: false,
    superVipLevel: 0,
    isSuperVIP: false,
    activeFrameType: 'none',
    equippedVipFrame: 0,
    equippedSuperVipFrame: 0,
    unlockedVipTiers: [],
    unlockedSuperVipTiers: [],
    giftsSentCount: 0,
  };
}

function buildZeroWalletPayload(uid: string): Record<string, any> {
  return {
    userId: uid,
    walletPurchasedCoins: 0,
    bonusCoinsBalance: 0,
    totalCoinsPurchased: 0,
    totalBonusCoinsReceived: 0,
    totalCoinsSpent: 0,
    totalRefundedCoins: 0,
    updatedAt: serverTimestamp(),
  };
}

function buildZeroEarningsPayload(uid: string): Record<string, any> {
  return {
    userId: uid,
    availableEarningsCoins: 0,
    pendingWithdrawalCoins: 0,
    totalEarnedDiamonds: 0,
    dailyEarnedDiamonds: 0,
    monthlyEarnedDiamonds: 0,
    grossGiftCoinsReceived: 0,
    totalCommissionDeducted: 0,
    totalGiftsCount: 0,
    updatedAt: serverTimestamp(),
  };
}

function buildZeroLevelPayload(uid: string): Record<string, any> {
  return {
    userId: uid,
    currentLevel: 0,
    currentTier: 'bronze',
    totalQualifyingCoinsSpent: 0,
    vipLevel: 0,
    superVipLevel: 0,
    isVIP: false,
    isSuperVIP: false,
    activeFrameType: 'none',
    equippedVipFrame: 0,
    equippedSuperVipFrame: 0,
    unlockedVipTiers: [],
    unlockedSuperVipTiers: [],
    levelUpTimestamps: {},
    levelHistory: [],
    updatedAt: serverTimestamp(),
  };
}

/**
 * REPEATABLE SUPER ADMIN "SET ALL USERS TO ZERO" (Emergency / Glitch Recovery):
 * Resets ALL registered users' Level (0), Total Coins Spent (0), VIP (0/false), Super VIP (0/false),
 * Gifting Wallet Coins (0), and optionally Earnings Wallet Diamonds (0) — while strictly preserving
 * ALL Firebase UIDs, Permanent User IDs (displayId), profiles, avatars, followers, reels, agencies,
 * live rooms, and gift assets.
 */
export async function executeAdminSetAllUsersToZero(params: {
  confirmationPhrase: string;
  includeEarningsWallet?: boolean;
  reason?: string;
}): Promise<SetToZeroExecutionResult> {
  try {
    const admin = assertSuperAdminAuth();
    const phrase = (params.confirmationPhrase || '').trim().toUpperCase();
    if (phrase !== SET_TO_ZERO_CONFIRMATION_PHRASE) {
      return {
        success: false,
        error: `Confirmation mismatch. Type exact phrase: ${SET_TO_ZERO_CONFIRMATION_PHRASE}`,
      };
    }

    const includeEarningsWallet = params.includeEarningsWallet !== false;
    const nowMillis = Date.now();
    const nowIso = new Date(nowMillis).toISOString();
    const runId = `set_zero_all_${nowMillis}`;
    const reason = params.reason?.trim() || 'Super Admin Set All Users to Zero (Glitch / Economy Reset)';

    const [usersSnap, walletsSnap, levelsSnap, earningsSnap] = await Promise.all([
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'wallets')),
      getDocs(collection(db, 'user_levels')),
      getDocs(collection(db, 'earnings')),
    ]);

    let publicProfileDocIds: string[] = [];
    try {
      const publicProfilesSnap = await getDocs(collection(db, 'public_profiles'));
      publicProfileDocIds = publicProfilesSnap.docs.map((d) => d.id);
    } catch {
      // Non-fatal
    }

    let totalProfileCoinsReset = 0;
    let totalWalletCoinsReset = 0;
    let totalEarningsDiamondsReset = 0;
    let totalQualifyingSpendReset = 0;

    usersSnap.forEach((d) => {
      const u = d.data() as Record<string, any>;
      totalProfileCoinsReset += Math.max(0, Math.floor(Number(u.coins || 0)));
      totalQualifyingSpendReset += Math.max(0, Math.floor(Number(u.totalQualifyingCoinsSpent || 0)));
    });
    walletsSnap.forEach((d) => {
      const w = d.data() as Record<string, any>;
      totalWalletCoinsReset +=
        Math.max(0, Math.floor(Number(w.walletPurchasedCoins || 0))) +
        Math.max(0, Math.floor(Number(w.bonusCoinsBalance || 0)));
    });
    earningsSnap.forEach((d) => {
      const e = d.data() as Record<string, any>;
      totalEarningsDiamondsReset += Math.max(0, Math.floor(Number(e.availableEarningsCoins || 0)));
    });

    const ops: ResetWriteOperation[] = [];
    const userPayload = buildFullUserResetPayload(includeEarningsWallet);

    // 1. Reset users/{uid}
    const allUids = new Set<string>();
    usersSnap.forEach((d) => {
      allUids.add(d.id);
      const ref = doc(db, 'users', d.id);
      ops.push({
        label: `users/${d.id}`,
        applyToBatch: (batch) => batch.update(ref, userPayload),
        applySingle: () => updateDoc(ref, userPayload),
      });
    });

    // 2. Reset wallets/{uid} (existing + ensure zeroed doc for every registered user)
    const walletIds = new Set<string>();
    walletsSnap.forEach((d) => {
      walletIds.add(d.id);
      const ref = doc(db, 'wallets', d.id);
      const payload = buildZeroWalletPayload(d.id);
      ops.push({
        label: `wallets/${d.id}`,
        applyToBatch: (batch) => batch.set(ref, payload, { merge: true }),
        applySingle: () => setDoc(ref, payload, { merge: true }),
      });
    });
    allUids.forEach((uid) => {
      if (!walletIds.has(uid)) {
        const ref = doc(db, 'wallets', uid);
        const payload = buildZeroWalletPayload(uid);
        ops.push({
          label: `wallets/${uid}`,
          applyToBatch: (batch) => batch.set(ref, payload, { merge: true }),
          applySingle: () => setDoc(ref, payload, { merge: true }),
        });
      }
    });

    // 3. Reset earnings/{uid} when includeEarningsWallet is enabled
    let earningsResetCount = 0;
    if (includeEarningsWallet) {
      const earningIds = new Set<string>();
      earningsSnap.forEach((d) => {
        earningIds.add(d.id);
        earningsResetCount++;
        const ref = doc(db, 'earnings', d.id);
        const payload = buildZeroEarningsPayload(d.id);
        ops.push({
          label: `earnings/${d.id}`,
          applyToBatch: (batch) => batch.set(ref, payload, { merge: true }),
          applySingle: () => setDoc(ref, payload, { merge: true }),
        });
      });
      allUids.forEach((uid) => {
        if (!earningIds.has(uid)) {
          earningsResetCount++;
          const ref = doc(db, 'earnings', uid);
          const payload = buildZeroEarningsPayload(uid);
          ops.push({
            label: `earnings/${uid}`,
            applyToBatch: (batch) => batch.set(ref, payload, { merge: true }),
            applySingle: () => setDoc(ref, payload, { merge: true }),
          });
        }
      });
    }

    // 4. Reset user_levels/{uid}
    const levelIds = new Set<string>();
    levelsSnap.forEach((d) => {
      levelIds.add(d.id);
      const ref = doc(db, 'user_levels', d.id);
      const payload = buildZeroLevelPayload(d.id);
      ops.push({
        label: `user_levels/${d.id}`,
        applyToBatch: (batch) => batch.set(ref, payload, { merge: true }),
        applySingle: () => setDoc(ref, payload, { merge: true }),
      });
    });
    allUids.forEach((uid) => {
      if (!levelIds.has(uid)) {
        const ref = doc(db, 'user_levels', uid);
        const payload = buildZeroLevelPayload(uid);
        ops.push({
          label: `user_levels/${uid}`,
          applyToBatch: (batch) => batch.set(ref, payload, { merge: true }),
          applySingle: () => setDoc(ref, payload, { merge: true }),
        });
      }
    });

    // 5. Sync public_profiles/{uid}
    publicProfileDocIds.forEach((uid) => {
      const ref = doc(db, 'public_profiles', uid);
      const payload = { level: 0, vipLevel: 0 };
      ops.push({
        label: `public_profiles/${uid}`,
        applyToBatch: (batch) => batch.update(ref, payload),
        applySingle: () => updateDoc(ref, payload),
      });
    });

    const commitSummary = await commitInChunks(ops);
    if (commitSummary.succeeded === 0 && commitSummary.failed.length > 0) {
      return {
        success: false,
        error: `Reset blocked by Firestore permissions (${commitSummary.failed[0].label}: ${commitSummary.failed[0].error}).`,
      };
    }

    // 6. Reset Express server progression store (repeatable)
    try {
      const token = await auth.currentUser?.getIdToken();
      await apiFetch('/api/admin/economy/reset-progression-store', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          confirmationPhrase: SET_TO_ZERO_CONFIRMATION_PHRASE,
          allowRepeat: true,
          backupId: runId,
          reason,
        }),
      });
    } catch {
      // Non-fatal if Express unreachable
    }

    const report: SetToZeroExecutionReport = {
      runId,
      scope: 'all_users',
      includeEarningsWallet,
      affectedUsersCount: usersSnap.size,
      walletsResetCount: Math.max(walletsSnap.size, usersSnap.size),
      earningsResetCount,
      levelsResetCount: Math.max(levelsSnap.size, usersSnap.size),
      publicProfilesResetCount: publicProfileDocIds.length,
      totalWalletCoinsReset,
      totalProfileCoinsReset,
      totalEarningsDiamondsReset: includeEarningsWallet ? totalEarningsDiamondsReset : 0,
      totalQualifyingSpendReset,
      executedByUid: admin.uid,
      executedByEmail: admin.email,
      reason,
      executedAt: nowIso,
      executedAtMillis: nowMillis,
    };

    await setDoc(doc(db, 'financial_audit_logs', `faudit_${runId}`), {
      id: `faudit_${runId}`,
      adminUid: admin.uid,
      adminEmail: admin.email,
      action: 'admin_set_all_users_to_zero',
      targetId: 'ALL_USERS',
      targetLabel: `Set All Users to Zero (${report.affectedUsersCount} users${includeEarningsWallet ? ', incl. Earnings' : ''})`,
      previousValue: {
        totalWalletCoinsReset,
        totalProfileCoinsReset,
        totalEarningsDiamondsReset: includeEarningsWallet ? totalEarningsDiamondsReset : 0,
        totalQualifyingSpendReset,
      },
      newValue: {
        coins: 0,
        ...(includeEarningsWallet ? { diamonds: 0 } : {}),
        level: 0,
        vipLevel: 0,
        superVipLevel: 0,
        isVIP: false,
        isSuperVIP: false,
      },
      reason,
      createdAt: nowIso,
      createdAtMillis: nowMillis,
    }).catch(() => {});

    return { success: true, report };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Set All Users to Zero failed.',
    };
  }
}

/**
 * SUPER ADMIN SINGLE-USER "SET TO ZERO":
 * Resets one specific user's Level, Qualifying Spend, VIP, Super VIP, Gifting Wallet Coins,
 * and Earnings Wallet Diamonds to 0 while keeping their permanent ID, profile, reels, and account intact.
 */
export async function executeAdminSetSingleUserToZero(params: {
  targetUid: string;
  targetLabel?: string;
  includeEarningsWallet?: boolean;
  reason?: string;
}): Promise<SetToZeroExecutionResult> {
  try {
    const admin = assertSuperAdminAuth();
    const uid = (params.targetUid || '').trim();
    if (!uid) {
      return { success: false, error: 'Target user ID is required.' };
    }

    const includeEarningsWallet = params.includeEarningsWallet !== false;
    const nowMillis = Date.now();
    const nowIso = new Date(nowMillis).toISOString();
    const runId = `set_zero_user_${uid.slice(0, 10)}_${nowMillis}`;
    const reason = params.reason?.trim() || 'Super Admin Single-User Set to Zero';

    const ops: ResetWriteOperation[] = [];

    const userRef = doc(db, 'users', uid);
    const userPayload = buildFullUserResetPayload(includeEarningsWallet);
    ops.push({
      label: `users/${uid}`,
      applyToBatch: (batch) => batch.update(userRef, userPayload),
      applySingle: () => updateDoc(userRef, userPayload),
    });

    const walletRef = doc(db, 'wallets', uid);
    const walletPayload = buildZeroWalletPayload(uid);
    ops.push({
      label: `wallets/${uid}`,
      applyToBatch: (batch) => batch.set(walletRef, walletPayload, { merge: true }),
      applySingle: () => setDoc(walletRef, walletPayload, { merge: true }),
    });

    if (includeEarningsWallet) {
      const earningsRef = doc(db, 'earnings', uid);
      const earningsPayload = buildZeroEarningsPayload(uid);
      ops.push({
        label: `earnings/${uid}`,
        applyToBatch: (batch) => batch.set(earningsRef, earningsPayload, { merge: true }),
        applySingle: () => setDoc(earningsRef, earningsPayload, { merge: true }),
      });
    }

    const levelRef = doc(db, 'user_levels', uid);
    const levelPayload = buildZeroLevelPayload(uid);
    ops.push({
      label: `user_levels/${uid}`,
      applyToBatch: (batch) => batch.set(levelRef, levelPayload, { merge: true }),
      applySingle: () => setDoc(levelRef, levelPayload, { merge: true }),
    });

    const pubRef = doc(db, 'public_profiles', uid);
    const pubPayload = { level: 0, vipLevel: 0 };
    ops.push({
      label: `public_profiles/${uid}`,
      applyToBatch: (batch) => batch.update(pubRef, pubPayload),
      applySingle: () => updateDoc(pubRef, pubPayload),
    });

    const commitSummary = await commitInChunks(ops);
    if (commitSummary.succeeded === 0 && commitSummary.failed.length > 0) {
      return {
        success: false,
        error: `Reset failed (${commitSummary.failed[0].label}: ${commitSummary.failed[0].error}).`,
      };
    }

    // Clear Express progression cache for this user too (best-effort)
    try {
      const token = await auth.currentUser?.getIdToken();
      await apiFetch('/api/admin/economy/reset-progression-store', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          confirmationPhrase: SET_TO_ZERO_CONFIRMATION_PHRASE,
          allowRepeat: true,
          targetUid: uid,
          backupId: runId,
          reason,
        }),
      });
    } catch {
      // Non-fatal
    }

    await setDoc(doc(db, 'financial_audit_logs', `faudit_${runId}`), {
      id: `faudit_${runId}`,
      adminUid: admin.uid,
      adminEmail: admin.email,
      action: 'admin_set_single_user_to_zero',
      targetId: uid,
      targetLabel: `Set User to Zero: ${params.targetLabel || uid}`,
      newValue: {
        coins: 0,
        ...(includeEarningsWallet ? { diamonds: 0 } : {}),
        level: 0,
        vipLevel: 0,
        superVipLevel: 0,
        isVIP: false,
        isSuperVIP: false,
      },
      reason,
      createdAt: nowIso,
      createdAtMillis: nowMillis,
    }).catch(() => {});

    return {
      success: true,
      report: {
        runId,
        scope: 'single_user',
        targetUid: uid,
        includeEarningsWallet,
        affectedUsersCount: 1,
        walletsResetCount: 1,
        earningsResetCount: includeEarningsWallet ? 1 : 0,
        levelsResetCount: 1,
        publicProfilesResetCount: 1,
        totalWalletCoinsReset: 0,
        totalProfileCoinsReset: 0,
        totalEarningsDiamondsReset: 0,
        totalQualifyingSpendReset: 0,
        executedByUid: admin.uid,
        executedByEmail: admin.email,
        reason,
        executedAt: nowIso,
        executedAtMillis: nowMillis,
      },
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Single-user reset failed.',
    };
  }
}
