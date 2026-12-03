import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot,
  serverTimestamp,
  runTransaction,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import { apiFetch } from '../utils/apiConfig';
import {
  ActiveFrameType,
  EarnedAchievementRecord,
  LevelUpEvent,
  ProgressionUnlockHistoryEntry,
  UserLevelProgression,
} from '../types/levelAndVip';
import {
  calculateLevelProgression,
  detectMilestoneUnlocks,
  getLevelDefinition,
  getVipFrameDefinition,
} from '../utils/levelAndVipConfig';
import {
  EvaluatedAchievementBadge,
  MAX_EQUIPPED_ACHIEVEMENT_BADGES,
  UserActivityMetrics,
} from '../shared/progressionEngine';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  try {
    const token = await auth.currentUser?.getIdToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // non-fatal if not signed in via Firebase
  }
  return headers;
}

/**
 * Normalizes any remote progression payload through our exact local 0–100 Coin Chart engine.
 * Respects Firestore as source of truth (including Super Admin resets to 0) and keeps VIP decoupled.
 */
function normalizeProgressionPayload(
  raw: Partial<UserLevelProgression> | null | undefined,
  userId: string,
  authoritativeFirestoreCoins: number | null = null,
  grantedVip?: { unlockedVipTiers?: number[]; unlockedSuperVipTiers?: number[] }
): UserLevelProgression {
  const remoteCoins =
    typeof raw?.totalQualifyingCoinsSpent === 'number' && Number.isFinite(raw.totalQualifyingCoinsSpent)
      ? Math.max(0, Math.floor(raw.totalQualifyingCoinsSpent))
      : 0;
  const totalCoins =
    authoritativeFirestoreCoins !== null && Number.isFinite(authoritativeFirestoreCoins)
      ? Math.max(0, Math.floor(authoritativeFirestoreCoins))
      : remoteCoins;
  const equippedVipFrame = typeof raw?.equippedVipFrame === 'number' ? raw.equippedVipFrame : 0;
  const equippedSuperVipFrame = typeof raw?.equippedSuperVipFrame === 'number' ? raw.equippedSuperVipFrame : 0;
  const activeFrameType: ActiveFrameType =
    raw?.activeFrameType === 'vip' || raw?.activeFrameType === 'super_vip' || raw?.activeFrameType === 'none'
      ? raw.activeFrameType
      : 'none';

  return calculateLevelProgression(totalCoins, userId, equippedVipFrame, {
    activeFrameType,
    equippedSuperVipFrame,
    grantedVipTiers: grantedVip?.unlockedVipTiers ?? (Array.isArray(raw?.unlockedVipTiers) ? raw.unlockedVipTiers : []),
    grantedSuperVipTiers:
      grantedVip?.unlockedSuperVipTiers ?? (Array.isArray(raw?.unlockedSuperVipTiers) ? raw.unlockedSuperVipTiers : []),
    earnedAchievements: Array.isArray(raw?.earnedAchievements) ? raw.earnedAchievements : [],
    equippedAchievementBadges: Array.isArray(raw?.equippedAchievementBadges)
      ? raw.equippedAchievementBadges.slice(0, MAX_EQUIPPED_ACHIEVEMENT_BADGES)
      : [],
    levelUpTimestamps: raw?.levelUpTimestamps,
    levelHistory: Array.isArray(raw?.levelHistory) ? raw.levelHistory : [],
  });
}

/**
 * 1. SUBSCRIBE TO USER LEVEL PROGRESSION (Realtime Firestore Primary — Reset-Safe & VIP-Decoupled)
 */
export function subscribeUserLevelProgression(
  userId: string,
  initialCoinsSpent: number = 0,
  onUpdate: (progression: UserLevelProgression) => void
) {
  const docRef = doc(db, 'user_levels', userId);
  const userRef = doc(db, 'users', userId);
  let latestFirestoreCoins = Math.max(0, Math.floor(initialCoinsSpent || 0));

  return onSnapshot(
    docRef,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        // Always trust live Firestore document value directly (allows Super Admin reset to 0 to sync immediately)
        const totalCoins =
          typeof data.totalQualifyingCoinsSpent === 'number' && Number.isFinite(data.totalQualifyingCoinsSpent)
            ? Math.max(0, Math.floor(data.totalQualifyingCoinsSpent))
            : 0;
        latestFirestoreCoins = totalCoins;

        const grantedVipTiers: number[] = Array.isArray(data.unlockedVipTiers) ? data.unlockedVipTiers : [];
        const grantedSuperVipTiers: number[] = Array.isArray(data.unlockedSuperVipTiers)
          ? data.unlockedSuperVipTiers
          : [];
        const equippedVipFrame = typeof data.equippedVipFrame === 'number' ? data.equippedVipFrame : 0;
        const equippedSuperVipFrame = typeof data.equippedSuperVipFrame === 'number' ? data.equippedSuperVipFrame : 0;
        const activeFrameType: ActiveFrameType =
          data.activeFrameType === 'vip' || data.activeFrameType === 'super_vip' || data.activeFrameType === 'none'
            ? data.activeFrameType
            : 'none';
        const earnedAchievements: EarnedAchievementRecord[] = Array.isArray(data.earnedAchievements)
          ? data.earnedAchievements
          : [];
        const equippedAchievementBadges: string[] = Array.isArray(data.equippedAchievementBadges)
          ? data.equippedAchievementBadges.slice(0, MAX_EQUIPPED_ACHIEVEMENT_BADGES)
          : [];
        const levelUpTimestamps: Record<string, string> =
          data.levelUpTimestamps && typeof data.levelUpTimestamps === 'object' ? data.levelUpTimestamps : {};
        const levelHistory = Array.isArray(data.levelHistory) ? data.levelHistory : [];

        const prog = calculateLevelProgression(totalCoins, userId, equippedVipFrame, {
          activeFrameType,
          equippedSuperVipFrame,
          grantedVipTiers,
          grantedSuperVipTiers,
          earnedAchievements,
          equippedAchievementBadges,
          levelUpTimestamps,
          levelHistory,
        });

        // Auto-sync ONLY level/tier fields if outdated under the exact 0–100 chart (NEVER overwrite VIP status!)
        if (data.currentLevel !== prog.currentLevel || data.currentTier !== prog.currentTier) {
          setDoc(
            docRef,
            {
              currentLevel: prog.currentLevel,
              currentTier: prog.currentTier,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          ).catch(() => {});
          setDoc(
            userRef,
            {
              level: prog.currentLevel,
              totalQualifyingCoinsSpent: prog.totalQualifyingCoinsSpent,
            },
            { merge: true }
          ).catch(() => {});
        }

        onUpdate(prog);
      } else {
        const initialProg = calculateLevelProgression(0, userId, 0, {
          grantedVipTiers: [],
          grantedSuperVipTiers: [],
        });
        setDoc(
          docRef,
          {
            userId,
            currentLevel: 0,
            currentTier: initialProg.currentTier,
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
            earnedAchievements: [],
            equippedAchievementBadges: [],
            levelUpTimestamps: {},
            levelHistory: [],
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => {});
        onUpdate(initialProg);
      }
    },
    (err) => {
      console.warn('Level progression listener notice:', err);
      onUpdate(calculateLevelProgression(latestFirestoreCoins, userId, 0));
    }
  );
}

/**
 * Fetch authoritative progression, evaluated achievements, and unlock history from backend,
 * strictly respecting live Firestore state (so resets to 0 are never overwritten by stale cache).
 */
export async function fetchAuthoritativeProgression(userId: string): Promise<{
  progression: UserLevelProgression;
  achievements: EvaluatedAchievementBadge[];
  unlockHistory: ProgressionUnlockHistoryEntry[];
} | null> {
  try {
    let firestoreCoins: number | null = null;
    let grantedVip: { unlockedVipTiers?: number[]; unlockedSuperVipTiers?: number[] } = {
      unlockedVipTiers: [],
      unlockedSuperVipTiers: [],
    };
    try {
      const snap = await getDoc(doc(db, 'user_levels', userId));
      if (snap.exists()) {
        const d = snap.data();
        if (typeof d.totalQualifyingCoinsSpent === 'number') {
          firestoreCoins = Math.max(0, Math.floor(d.totalQualifyingCoinsSpent));
        }
        grantedVip = {
          unlockedVipTiers: Array.isArray(d.unlockedVipTiers) ? d.unlockedVipTiers : [],
          unlockedSuperVipTiers: Array.isArray(d.unlockedSuperVipTiers) ? d.unlockedSuperVipTiers : [],
        };
      }
    } catch {
      // ignore read failure
    }

    const headers = await getAuthHeaders();
    const res = await apiFetch(`/api/progression/user/${encodeURIComponent(userId)}`, {
      headers,
    });
    if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
      const data = await res.json();
      return {
        ...data,
        progression: normalizeProgressionPayload(data.progression, userId, firestoreCoins, grantedVip),
      };
    }
  } catch {
    // offline fallback handled by Firestore snapshot
  }
  return null;
}

/**
 * 2. RECORD QUALIFYING SPENT COINS & REAL-TIME LEVEL UP (Strictly From Verified Gift Coin Deductions)
 * - Deduplicates by confirmed gift transactionId inside `user_levels/{userId}/processed_txs/{txId}`
 *   so repeated taps, retries, or replays can NEVER double-count level progression.
 * - Persists complete permanent level history & level-up timestamps.
 * - STRICT VIP SEPARATION: NEVER automatically grants or activates VIP status or VIP frames.
 */
export async function addQualifyingGiftingCoins(
  userId: string,
  coinsSpent: number,
  options?: {
    transactionId?: string;
    reason?: string;
    userSnapshot?: {
      name?: string;
      avatar?: string;
      email?: string;
      metrics?: Partial<UserActivityMetrics>;
    };
  }
): Promise<{
  progression: UserLevelProgression;
  levelUpEvent?: LevelUpEvent;
  duplicate?: boolean;
}> {
  const safeSpend = Math.max(0, Math.floor(Number.isFinite(coinsSpent) ? coinsSpent : 0));
  const rawTxId = (options?.transactionId || '').trim();
  // Reject non-qualifying credit/refund reasons defensively
  const reasonLower = (options?.reason || 'gift_sent').toLowerCase();
  if (
    safeSpend <= 0 ||
    !rawTxId ||
    reasonLower.includes('admin_credit') ||
    reasonLower.includes('agency_credit') ||
    reasonLower.includes('free_coin') ||
    reasonLower.includes('refund')
  ) {
    return {
      progression: calculateLevelProgression(0, userId, 0),
      duplicate: false,
    };
  }

  const txId = rawTxId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const docRef = doc(db, 'user_levels', userId);
  const userRef = doc(db, 'users', userId);
  const processedTxRef = doc(db, 'user_levels', userId, 'processed_txs', txId);

  let resultProgression: UserLevelProgression = calculateLevelProgression(0, userId, 0);
  let levelUpEvent: LevelUpEvent | undefined;
  let wasDuplicate = false;

  try {
    await runTransaction(db, async (tx) => {
      const [processedSnap, snap, userSnap] = await Promise.all([
        tx.get(processedTxRef),
        tx.get(docRef),
        tx.get(userRef),
      ]);

      const data = snap.exists() ? snap.data() : {};
      const userData = userSnap.exists() ? userSnap.data() : {};

      const grantedVipTiers: number[] = Array.isArray(data.unlockedVipTiers)
        ? data.unlockedVipTiers
        : Array.isArray(userData.unlockedVipTiers)
        ? userData.unlockedVipTiers
        : [];
      const grantedSuperVipTiers: number[] = Array.isArray(data.unlockedSuperVipTiers)
        ? data.unlockedSuperVipTiers
        : Array.isArray(userData.unlockedSuperVipTiers)
        ? userData.unlockedSuperVipTiers
        : [];

      const equippedVip = typeof data.equippedVipFrame === 'number'
        ? data.equippedVipFrame
        : typeof userData.equippedVipFrame === 'number'
        ? userData.equippedVipFrame
        : 0;
      const equippedSuperVip = typeof data.equippedSuperVipFrame === 'number'
        ? data.equippedSuperVipFrame
        : typeof userData.equippedSuperVipFrame === 'number'
        ? userData.equippedSuperVipFrame
        : 0;
      const activeFrameType: ActiveFrameType =
        data.activeFrameType === 'vip' || data.activeFrameType === 'super_vip' || data.activeFrameType === 'none'
          ? data.activeFrameType
          : userData.activeFrameType === 'vip' || userData.activeFrameType === 'super_vip'
          ? userData.activeFrameType
          : 'none';
      const earnedAchievements: EarnedAchievementRecord[] = Array.isArray(data.earnedAchievements)
        ? data.earnedAchievements
        : [];
      const equippedAchievementBadges: string[] = Array.isArray(data.equippedAchievementBadges)
        ? data.equippedAchievementBadges
        : [];
      const existingTimestamps: Record<string, string> =
        data.levelUpTimestamps && typeof data.levelUpTimestamps === 'object' ? { ...data.levelUpTimestamps } : {};
      const existingHistory = Array.isArray(data.levelHistory) ? [...data.levelHistory] : [];

      // Authoritative stored qualifying coins from user_levels (if exists) else users profile
      const currentCoins = snap.exists()
        ? Math.max(0, Math.floor(Number(data.totalQualifyingCoinsSpent || 0)))
        : Math.max(0, Math.floor(Number(userData.totalQualifyingCoinsSpent || 0)));

      // Strict idempotency guard: never double-count the same confirmed gift transactionId
      if (processedSnap.exists()) {
        wasDuplicate = true;
        resultProgression = calculateLevelProgression(currentCoins, userId, equippedVip, {
          activeFrameType,
          equippedSuperVipFrame: equippedSuperVip,
          grantedVipTiers,
          grantedSuperVipTiers,
          earnedAchievements,
          equippedAchievementBadges,
          levelUpTimestamps: existingTimestamps,
          levelHistory: existingHistory,
        });
        return;
      }

      const nowIso = new Date().toISOString();
      const newTotalCoins = currentCoins + safeSpend;
      const diff = detectMilestoneUnlocks(currentCoins, newTotalCoins, { autoUnlockVipByLevel: false });

      if (diff.leveledUp) {
        for (const lvl of diff.crossedLevels) {
          existingTimestamps[`level_${lvl}`] = nowIso;
        }
        existingHistory.unshift({
          fromLevel: diff.oldLevel,
          toLevel: diff.newLevel,
          coinsSpent: safeSpend,
          totalCoinsAfter: newTotalCoins,
          transactionId: txId,
          timestamp: nowIso,
        });
        if (existingHistory.length > 100) {
          existingHistory.length = 100;
        }
      }

      const newProg = calculateLevelProgression(newTotalCoins, userId, equippedVip, {
        activeFrameType,
        equippedSuperVipFrame: equippedSuperVip,
        grantedVipTiers,
        grantedSuperVipTiers,
        earnedAchievements,
        equippedAchievementBadges,
        levelUpTimestamps: existingTimestamps,
        levelHistory: existingHistory,
      });
      resultProgression = newProg;

      if (diff.leveledUp) {
        levelUpEvent = {
          oldLevel: diff.oldLevel,
          newLevel: diff.newLevel,
          oldTier: diff.oldTierId,
          newTier: diff.newTierId,
          tierChanged: diff.tierChanged,
          coinsSpent: safeSpend,
          badge: getLevelDefinition(diff.newLevel),
        };
      }

      // Mark transactionId permanently processed inside the same atomic tx
      tx.set(processedTxRef, {
        transactionId: txId,
        userId,
        coinsSpent: safeSpend,
        oldLevel: diff.oldLevel,
        newLevel: diff.newLevel,
        totalCoinsAfter: newTotalCoins,
        createdAt: nowIso,
      });

      // Update user_levels WITHOUT modifying explicitly granted VIP tiers
      tx.set(
        docRef,
        {
          userId,
          currentLevel: newProg.currentLevel,
          currentTier: newProg.currentTier,
          totalQualifyingCoinsSpent: newTotalCoins,
          earnedAchievements,
          equippedAchievementBadges,
          levelUpTimestamps: existingTimestamps,
          levelHistory: existingHistory,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      // Update users/{uid} level & qualifying coins ONLY — NEVER auto-grant VIP / Super VIP!
      tx.set(
        userRef,
        {
          level: newProg.currentLevel,
          totalQualifyingCoinsSpent: newTotalCoins,
        },
        { merge: true }
      );
    });
  } catch (err) {
    console.warn('Level progression Firestore tx error:', err);
  }

  if (!wasDuplicate) {
    void syncPublicProfileLevelBestEffort(userId, resultProgression.currentLevel);
    void mirrorProgressionSpendToServer(userId, safeSpend, {
      transactionId: txId,
      reason: options?.reason || 'gift_sent',
      userSnapshot: options?.userSnapshot,
    });
  }

  return {
    progression: resultProgression,
    levelUpEvent,
    duplicate: wasDuplicate,
  };
}

/**
 * Safely syncs `public_profiles/{userId}.level` ONLY if the public profile doc already exists,
 * avoiding partial-document creation failures against `isValidPublicProfile`.
 */
export async function syncPublicProfileLevelBestEffort(userId: string, level: number): Promise<void> {
  if (!userId || !Number.isFinite(level)) return;
  try {
    const safeLevel = Math.max(0, Math.min(100, Math.floor(level)));
    const ref = doc(db, 'public_profiles', userId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, { level: safeLevel });
    }
  } catch {
    // Non-fatal best-effort public discovery sync
  }
}

/**
 * Mirrors an already-confirmed atomic Firestore Coin spend to the Express progression endpoint
 * (strictly idempotent by transactionId) for global rankings & admin audit logs.
 */
export async function mirrorProgressionSpendToServer(
  userId: string,
  coinsSpent: number,
  options: {
    transactionId: string;
    reason?: string;
    userSnapshot?: {
      name?: string;
      avatar?: string;
      email?: string;
      metrics?: Partial<UserActivityMetrics>;
    };
  }
): Promise<void> {
  const safeSpend = Math.max(0, Math.floor(Number.isFinite(coinsSpent) ? coinsSpent : 0));
  const txId = (options.transactionId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (!userId || safeSpend <= 0 || !txId) return;
  try {
    const headers = await getAuthHeaders();
    await apiFetch('/api/progression/spend', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        userId,
        coinsSpent: safeSpend,
        transactionId: txId,
        reason: options.reason || 'gift_sent',
        userSnapshot: options.userSnapshot,
      }),
    });
  } catch {
    // Non-blocking mirror
  }
}

/**
 * 3. EQUIP ACTIVE PROFILE FRAME (VIP 1..12 OR SUPER VIP 1..6 OR NONE)
 * Strictly validated server-side so locked frames cannot be equipped and frames never overlap!
 */
export async function equipActiveFrame(
  userId: string,
  frameType: ActiveFrameType,
  tier: number = 0
): Promise<{
  success: boolean;
  progression?: UserLevelProgression;
  message?: string;
  error?: string;
}> {
  try {
    const headers = await getAuthHeaders();
    const res = await apiFetch('/api/progression/equip-frame', {
      method: 'POST',
      headers,
      body: JSON.stringify({ userId, frameType, tier }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        success: false,
        error: data.error || 'Frame is locked or invalid.',
        message: data.error || 'Frame is locked or invalid.',
      };
    }

    const prog: UserLevelProgression | undefined = data.progression;

    // Mirror active frame choice into Firestore
    try {
      const nextVip = frameType === 'vip' ? tier : 0;
      const nextSuperVip = frameType === 'super_vip' ? tier : 0;
      await setDoc(
        doc(db, 'user_levels', userId),
        {
          activeFrameType: frameType,
          equippedVipFrame: nextVip,
          equippedSuperVipFrame: nextSuperVip,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await setDoc(
        doc(db, 'users', userId),
        {
          activeFrameType: frameType,
          equippedVipFrame: nextVip,
          equippedSuperVipFrame: nextSuperVip,
        },
        { merge: true }
      );
    } catch {
      // non-blocking
    }

    return {
      success: true,
      progression: prog,
      message: data.message || 'Profile frame updated',
    };
  } catch (err: any) {
    // Offline fallback with strict local unlock verification against Firestore
    try {
      const docRef = doc(db, 'user_levels', userId);
      const snap = await getDoc(docRef);
      const data = snap.exists() ? snap.data() : {};
      const unlockedVip: number[] = Array.isArray(data.unlockedVipTiers) ? data.unlockedVipTiers : [];
      const unlockedSuperVip: number[] = Array.isArray(data.unlockedSuperVipTiers) ? data.unlockedSuperVipTiers : [];

      if (frameType === 'vip' && tier > 0 && !unlockedVip.includes(tier)) {
        const msg = `VIP ${tier} frame is locked. Reach Level ${tier * 8} to unlock it.`;
        return { success: false, error: msg, message: msg };
      }
      if (frameType === 'super_vip' && tier > 0 && !unlockedSuperVip.includes(tier)) {
        const msg = `Super VIP ${tier} frame is locked. Reach Level ${tier * 12} to unlock it.`;
        return { success: false, error: msg, message: msg };
      }

      const nextVip = frameType === 'vip' ? tier : 0;
      const nextSuperVip = frameType === 'super_vip' ? tier : 0;

      await setDoc(
        docRef,
        {
          activeFrameType: frameType,
          equippedVipFrame: nextVip,
          equippedSuperVipFrame: nextSuperVip,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await setDoc(
        doc(db, 'users', userId),
        {
          activeFrameType: frameType,
          equippedVipFrame: nextVip,
          equippedSuperVipFrame: nextSuperVip,
        },
        { merge: true }
      );
      return { success: true, message: 'Frame equipped successfully' };
    } catch (innerErr: any) {
      const msg = innerErr?.message || err?.message || 'Failed to equip frame';
      return { success: false, error: msg, message: msg };
    }
  }
}

/**
 * Legacy helper alias for VIP frame equipping
 */
export async function equipVipFrame(
  userId: string,
  vipTier: number | null
): Promise<{ success: boolean; progression?: UserLevelProgression; message?: string; error?: string }> {
  const tierNum = vipTier ?? 0;
  return equipActiveFrame(userId, tierNum > 0 ? 'vip' : 'none', tierNum);
}

/**
 * Helper for Super VIP frame equipping
 */
export async function equipSuperVipFrame(
  userId: string,
  superVipTier: number | null
): Promise<{ success: boolean; progression?: UserLevelProgression; message?: string; error?: string }> {
  const tierNum = superVipTier ?? 0;
  return equipActiveFrame(userId, tierNum > 0 ? 'super_vip' : 'none', tierNum);
}

/**
 * 4. SERVER-VERIFIED ACHIEVEMENT EVALUATION & BADGE VAULT EQUIP (MAX 3)
 */
export async function syncAndEvaluateAchievements(
  userId: string,
  metrics: Partial<UserActivityMetrics>
): Promise<{
  achievements: EvaluatedAchievementBadge[];
  newlyEarned: EvaluatedAchievementBadge[];
  equippedAchievementBadges: string[];
} | null> {
  try {
    const headers = await getAuthHeaders();
    const res = await apiFetch('/api/progression/achievements/evaluate', {
      method: 'POST',
      headers,
      body: JSON.stringify({ userId, metrics }),
    });
    if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
      return await res.json();
    }
  } catch {
    // ignore
  }
  return null;
}

export async function equipAchievementBadges(
  userId: string,
  badgeIds: string[]
): Promise<{
  success: boolean;
  equippedAchievementBadges?: string[];
  error?: string;
}> {
  if (badgeIds.length > MAX_EQUIPPED_ACHIEVEMENT_BADGES) {
    return {
      success: false,
      error: `You can equip at most ${MAX_EQUIPPED_ACHIEVEMENT_BADGES} achievement badges on your profile.`,
    };
  }
  try {
    const headers = await getAuthHeaders();
    const res = await apiFetch('/api/progression/achievements/equip', {
      method: 'POST',
      headers,
      body: JSON.stringify({ userId, badgeIds }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { success: false, error: data.error || 'Could not equip achievement badges.' };
    }

    try {
      await setDoc(
        doc(db, 'user_levels', userId),
        { equippedAchievementBadges: data.equippedAchievementBadges || badgeIds, updatedAt: serverTimestamp() },
        { merge: true }
      );
      await setDoc(
        doc(db, 'users', userId),
        { equippedBadges: data.equippedAchievementBadges || badgeIds },
        { merge: true }
      );
    } catch {
      // non-blocking
    }

    return {
      success: true,
      equippedAchievementBadges: data.equippedAchievementBadges || badgeIds,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to equip badges.' };
  }
}
