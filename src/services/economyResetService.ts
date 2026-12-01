import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  writeBatch,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import { isVerifiedAdminSession } from '../utils/adminAuth';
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
  if (!isVerifiedAdminSession() || !auth.currentUser) {
    throw new Error('Forbidden: Verified Super Admin authorization is required.');
  }
  return {
    uid: auth.currentUser.uid,
    email: auth.currentUser.email || 'super_admin',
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

/**
 * Helper to commit Firestore batch writes in safe chunks of <= 350 operations.
 */
async function commitInChunks(operations: Array<(batch: ReturnType<typeof writeBatch>) => void>): Promise<void> {
  const CHUNK_SIZE = 350;
  for (let i = 0; i < operations.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    const slice = operations.slice(i, i + CHUNK_SIZE);
    for (const op of slice) {
      op(batch);
    }
    await batch.commit();
  }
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
    const [usersSnap, walletsSnap, levelsSnap, publicProfilesSnap] = await Promise.all([
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'wallets')),
      getDocs(collection(db, 'user_levels')),
      getDocs(collection(db, 'public_profiles')),
    ]);

    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    // 1. Reset users/{uid} coin, level, and VIP fields ONLY (preserve UID, displayId, profile, diamonds, etc.)
    usersSnap.forEach((d) => {
      ops.push((batch) => {
        batch.set(
          doc(db, 'users', d.id),
          {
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
          },
          { merge: true }
        );
      });
    });

    // 2. Reset wallets/{uid} all Coin balance fields to 0 (also ensure every user has a zeroed wallet doc)
    const walletIds = new Set<string>();
    walletsSnap.forEach((d) => {
      walletIds.add(d.id);
      ops.push((batch) => {
        batch.set(
          doc(db, 'wallets', d.id),
          {
            userId: d.id,
            walletPurchasedCoins: 0,
            bonusCoinsBalance: 0,
            totalCoinsPurchased: 0,
            totalBonusCoinsReceived: 0,
            totalCoinsSpent: 0,
            totalRefundedCoins: 0,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      });
    });
    usersSnap.forEach((d) => {
      if (!walletIds.has(d.id)) {
        ops.push((batch) => {
          batch.set(
            doc(db, 'wallets', d.id),
            {
              userId: d.id,
              walletPurchasedCoins: 0,
              bonusCoinsBalance: 0,
              totalCoinsPurchased: 0,
              totalBonusCoinsReceived: 0,
              totalCoinsSpent: 0,
              totalRefundedCoins: 0,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        });
      }
    });

    // 3. Reset user_levels/{uid} level, qualifying coins, VIP status & history to 0/disabled
    const levelIds = new Set<string>();
    levelsSnap.forEach((d) => {
      levelIds.add(d.id);
      ops.push((batch) => {
        batch.set(
          doc(db, 'user_levels', d.id),
          {
            userId: d.id,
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
          },
          { merge: true }
        );
      });
    });
    usersSnap.forEach((d) => {
      if (!levelIds.has(d.id)) {
        ops.push((batch) => {
          batch.set(
            doc(db, 'user_levels', d.id),
            {
              userId: d.id,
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
            },
            { merge: true }
          );
        });
      }
    });

    // 4. Sync public_profiles/{uid} level & vipLevel to 0 (preserving displayId, name, username, avatar)
    publicProfilesSnap.forEach((d) => {
      ops.push((batch) => {
        batch.set(
          doc(db, 'public_profiles', d.id),
          {
            level: 0,
            vipLevel: 0,
          },
          { merge: true }
        );
      });
    });

    await commitInChunks(ops);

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
      publicProfilesResetCount: publicProfilesSnap.size,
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
