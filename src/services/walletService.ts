import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
  runTransaction,
  increment,
  Timestamp,
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../firebase';
import { isVerifiedAdminSession } from '../utils/adminAuth';
import { apiUrl } from '../utils/apiConfig';
import { notifyAdminsOfEvent, sendPushNotification } from './pushNotificationService';
import { buildDirectChatId, sendChatMessage } from './firestoreService';
import {
  INSUFFICIENT_COINS_COMBO_STOPPED_MESSAGE,
  OFFICIAL_DEFAULT_COIN_PACKAGES,
  OFFICIAL_ECONOMY_DEFAULTS,
  OFFICIAL_GIFT_CATALOG,
  OFFICIAL_POLICY_VERSION,
  PlatformEconomyConfig,
  calculateComboPurchasePlan,
  calculateGiftSplit,
  calculateWithdrawalWaterfall,
  getDayKey,
  getMonthKey,
  normalizeEconomyConfig,
  roundPkr,
} from '../shared/financialEngine';
import { ALL_500_GIFTS } from '../data/giftCatalog';
import {
  ActiveFrameType,
  EarnedAchievementRecord,
  LevelUpEvent,
  UserLevelProgression,
} from '../types/levelAndVip';
import {
  calculateLevelProgression,
  detectMilestoneUnlocks,
  getLevelDefinition,
} from '../utils/levelAndVipConfig';
import {
  UserWalletData,
  UserEarningsData,
  WalletSettings,
  WalletRechargePackage,
  FinancialTransaction,
  FailedGiftTransactionRecord,
  WithdrawalRequest,
  WithdrawalStatus,
  PayoutMethodConfig,
  CoinSellerAgency,
  UserProfile,
  GiftItem,
  KycRequestRecord,
} from '../types';

function economyToWalletSettings(cfg: PlatformEconomyConfig): WalletSettings {
  return {
    configVersion: cfg.configVersion,
    commissionPolicyVersion: cfg.policyVersion,
    coinPurchasePkrPer100k: cfg.coinPurchasePkrPer100k,
    coinPurchasePkrPerCoin: cfg.coinPurchasePkrPerCoin,
    commissionRatePercent: cfg.appSharePercent,
    hostSharePercent: cfg.hostSharePercent,
    diamondConversionRatio: cfg.diamondConversionRatio,
    diamondWithdrawalPkrPer100k: cfg.diamondWithdrawalPkrPer100k,
    exchangeRatePkrPerCoin: cfg.diamondWithdrawalPkrPerDiamond,
    minWithdrawalCoins: cfg.minWithdrawalDiamonds,
    maxWithdrawalCoins: cfg.maxWithdrawalDiamonds,
    agencyCommissionPercent: cfg.agencyCommissionPercent,
    withdrawalFeePercent: cfg.withdrawalProcessingFeePercent,
    bonusCoinsEnabled: cfg.bonusCoinsEnabled,
    maxBonusCoinPercent: cfg.maxBonusCoinPercent,
    enabledPaymentMethods: cfg.enabledPaymentMethods,
    earningsToWalletConversionRate: 1.0,
    updatedAt: cfg.updatedAt,
    updatedByEmail: cfg.updatedByEmail,
    lastChangeReason: cfg.lastChangeReason,
  };
}

export function walletSettingsToEconomyConfig(settings?: Partial<WalletSettings> | null): PlatformEconomyConfig {
  if (!settings) return { ...OFFICIAL_ECONOMY_DEFAULTS };
  const isLegacyV2 = settings.commissionPolicyVersion !== OFFICIAL_POLICY_VERSION;
  if (isLegacyV2) {
    return { ...OFFICIAL_ECONOMY_DEFAULTS };
  }
  return normalizeEconomyConfig({
    configVersion: settings.configVersion ?? OFFICIAL_ECONOMY_DEFAULTS.configVersion,
    coinPurchasePkrPer100k:
      settings.coinPurchasePkrPer100k ?? OFFICIAL_ECONOMY_DEFAULTS.coinPurchasePkrPer100k,
    // Strict production policy: 40% App Share / 60% Recipient Host Diamonds (1:1 ratio)
    appSharePercent: 40,
    hostSharePercent: 60,
    diamondConversionRatio: 1.0,
    diamondWithdrawalPkrPer100k:
      settings.diamondWithdrawalPkrPer100k ?? OFFICIAL_ECONOMY_DEFAULTS.diamondWithdrawalPkrPer100k,
    minWithdrawalDiamonds: settings.minWithdrawalCoins ?? OFFICIAL_ECONOMY_DEFAULTS.minWithdrawalDiamonds,
    maxWithdrawalDiamonds: settings.maxWithdrawalCoins ?? OFFICIAL_ECONOMY_DEFAULTS.maxWithdrawalDiamonds,
    agencyCommissionPercent:
      settings.agencyCommissionPercent ?? OFFICIAL_ECONOMY_DEFAULTS.agencyCommissionPercent,
    withdrawalProcessingFeePercent:
      settings.withdrawalFeePercent ?? OFFICIAL_ECONOMY_DEFAULTS.withdrawalProcessingFeePercent,
    bonusCoinsEnabled: settings.bonusCoinsEnabled ?? OFFICIAL_ECONOMY_DEFAULTS.bonusCoinsEnabled,
    maxBonusCoinPercent: settings.maxBonusCoinPercent ?? OFFICIAL_ECONOMY_DEFAULTS.maxBonusCoinPercent,
    enabledPaymentMethods: settings.enabledPaymentMethods ?? OFFICIAL_ECONOMY_DEFAULTS.enabledPaymentMethods,
  });
}

// Official Final Global Wallet Settings:
// 100,000 Coins = PKR 3,000 | 40% App Beans / 60% Host Diamonds | 100,000 Diamonds = PKR 2,600
export const DEFAULT_WALLET_SETTINGS: WalletSettings = economyToWalletSettings(OFFICIAL_ECONOMY_DEFAULTS);

// Official Default Coin Recharge Packages strictly aligned to 100,000 Coins = PKR 3,000
export const DEFAULT_COIN_PACKAGES: WalletRechargePackage[] = OFFICIAL_DEFAULT_COIN_PACKAGES.map((p) => ({
  ...p,
}));

// Default Payout Methods (Bank Transfer, EasyPaisa, JazzCash)
export const DEFAULT_PAYOUT_METHODS: PayoutMethodConfig[] = [
  {
    id: 'bank_transfer',
    name: 'Bank Transfer (IBFT / 1Link)',
    type: 'bank_transfer',
    enabled: true,
    instructions: 'Provide your Full Account Title, Bank Name, and Account Number / 24-digit IBAN',
    minAmountCoins: OFFICIAL_ECONOMY_DEFAULTS.minWithdrawalDiamonds,
  },
  {
    id: 'easypaisa',
    name: 'EasyPaisa',
    type: 'easypaisa',
    enabled: true,
    instructions: 'Provide your registered EasyPaisa 11-digit mobile number and Account Title',
    minAmountCoins: OFFICIAL_ECONOMY_DEFAULTS.minWithdrawalDiamonds,
  },
  {
    id: 'jazzcash',
    name: 'JazzCash',
    type: 'jazzcash',
    enabled: true,
    instructions: 'Provide your registered JazzCash 11-digit mobile number and Account Title',
    minAmountCoins: OFFICIAL_ECONOMY_DEFAULTS.minWithdrawalDiamonds,
  },
];

// Strictly real Firestore agencies only — NO fake/mock placeholder agencies
export const DEFAULT_COIN_SELLER_AGENCIES: CoinSellerAgency[] = [];

const LEGACY_PLACEHOLDER_AGENCY_IDS = new Set([
  'agency_lenzo_hq_lhr',
  'agency_karachi_gold',
  'agency_isb_rwp_prime',
  'agency_multan_fsd_star',
  'agency_gulf_international',
]);

const TERMINAL_WITHDRAWAL_STATUSES = new Set<WithdrawalStatus>([
  'paid',
  'objection',
  'rejected',
  'cancelled',
]);

export const WITHDRAWAL_OBJECTION_PRESETS: string[] = [
  'KYC Verification Not Completed — Please submit your ID Card & Details in Settings → KYC Verification',
  'KYC Verification Rejected — Re-upload clear Front & Back ID Card photos in Settings → KYC',
  'Account Title Does Not Match KYC Full Name — Payout account must match your verified ID name',
  'Account Number / IBAN Invalid or Mismatched — Update payout account number to match your KYC account',
  'Active Host / Policy Requirement Incomplete — Complete platform policy criteria before requesting payout',
];

function normalizeCompareText(val?: string | null): string {
  return String(val || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function normalizeAccountDigits(val?: string | null): string {
  return String(val || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export interface WithdrawalComplianceReport {
  kycStatus: 'none' | 'pending' | 'approved' | 'rejected';
  kycVerified: boolean;
  kycFullName: string;
  kycAccountNumber: string;
  kycPhoneNumber: string;
  issues: string[];
  hasIssues: boolean;
}

/**
 * Evaluates live KYC & Payout Policy compliance for a withdrawal request.
 * Shared by both user submission (snapshot) and Admin Withdrawal Panel (live diagnostics).
 */
export function evaluateWithdrawalCompliance(
  paymentMethod: WithdrawalRequest['paymentMethod'],
  paymentDetails: WithdrawalRequest['paymentDetails'],
  kyc?: KycRequestRecord | null,
  userProfileKyc?: { kycVerified?: boolean; kycStatus?: 'none' | 'pending' | 'approved' | 'rejected' } | null
): WithdrawalComplianceReport {
  const issues: string[] = [];
  const kycStatus: 'none' | 'pending' | 'approved' | 'rejected' =
    kyc?.status ||
    userProfileKyc?.kycStatus ||
    (userProfileKyc?.kycVerified ? 'approved' : 'none');
  const kycVerified = kycStatus === 'approved' || Boolean(userProfileKyc?.kycVerified);
  const kycFullName = String(kyc?.fullName || '').trim();
  const kycAccountNumber = String(kyc?.accountNumber || '').trim();
  const kycPhoneNumber = String(kyc?.phoneNumber || '').trim();

  if (kycStatus === 'none') {
    issues.push('KYC Not Submitted — User has not submitted ID verification in Settings → KYC');
  } else if (kycStatus === 'pending') {
    issues.push('KYC Pending Approval — ID Card & KYC details are awaiting Admin verification');
  } else if (kycStatus === 'rejected') {
    issues.push(
      `KYC Rejected${kyc?.rejectionReason ? `: ${kyc.rejectionReason}` : ' — User must re-submit valid KYC documents'}`
    );
  }

  const reqTitle = String(paymentDetails?.accountTitle || '').trim();
  const reqAccount = String(paymentDetails?.accountNumber || '').trim();
  const reqDigits = reqAccount.replace(/[^0-9]/g, '');

  if (kycFullName && reqTitle && normalizeCompareText(kycFullName) !== normalizeCompareText(reqTitle)) {
    issues.push(`Account Title Mismatch — Request "${reqTitle}" ≠ KYC Name "${kycFullName}"`);
  }
  if (
    kycAccountNumber &&
    reqAccount &&
    normalizeAccountDigits(kycAccountNumber) !== normalizeAccountDigits(reqAccount)
  ) {
    issues.push(`Account Number Mismatch — Request "${reqAccount}" ≠ KYC Account "${kycAccountNumber}"`);
  }

  if (paymentMethod === 'easypaisa' || paymentMethod === 'jazzcash') {
    if (reqDigits.length !== 11) {
      issues.push(
        `Invalid ${paymentMethod === 'easypaisa' ? 'EasyPaisa' : 'JazzCash'} Number — Must be 11 digits (got ${reqDigits.length})`
      );
    }
  } else if (paymentMethod === 'bank_transfer') {
    if (normalizeAccountDigits(reqAccount).length < 8) {
      issues.push('Incomplete Bank Account / IBAN — Must be at least 8 characters');
    }
  }

  return {
    kycStatus,
    kycVerified,
    kycFullName,
    kycAccountNumber,
    kycPhoneNumber,
    issues,
    hasIssues: issues.length > 0,
  };
}

function generateIdempotencyId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

async function getBearerAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    const token = await auth.currentUser?.getIdToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  } catch {
    // non-fatal
  }
  return headers;
}

/**
 * 1. SETTINGS & CONFIGURATION SERVICE (Synced with platform_financial_settings/global)
 */
export function subscribeWalletSettings(onUpdate: (settings: WalletSettings) => void) {
  const canonicalRef = doc(db, 'platform_financial_settings', 'global');
  const legacyRef = doc(db, 'wallet_settings', 'global');

  return onSnapshot(
    canonicalRef,
    (snap) => {
      if (snap.exists()) {
        const cfg = normalizeEconomyConfig(snap.data() as Partial<PlatformEconomyConfig>);
        onUpdate(economyToWalletSettings(cfg));
      } else {
        // Auto-bootstrap v3 official economy settings when an authorized Admin connects (never touches user balances!)
        if (isVerifiedAdminSession()) {
          const seedCfg: PlatformEconomyConfig = {
            ...OFFICIAL_ECONOMY_DEFAULTS,
            updatedAt: new Date().toISOString(),
            updatedByUid: auth.currentUser?.uid || '',
            updatedByEmail: auth.currentUser?.email || '',
            lastChangeReason: 'Initial v3 official economy configuration sync',
          };
          setDoc(canonicalRef, seedCfg, { merge: true }).catch(() => {});
          setDoc(
            legacyRef,
            { ...economyToWalletSettings(seedCfg), updatedAt: serverTimestamp() },
            { merge: true }
          ).catch(() => {});
        }
        onUpdate(DEFAULT_WALLET_SETTINGS);
      }
    },
    (err) => {
      console.warn('Financial settings subscription notice:', err);
      onUpdate(DEFAULT_WALLET_SETTINGS);
    }
  );
}

export async function updateWalletSettings(settings: Partial<WalletSettings>): Promise<void> {
  const canonicalRef = doc(db, 'platform_financial_settings', 'global');
  const legacyRef = doc(db, 'wallet_settings', 'global');
  try {
    const mergedEconomy = normalizeEconomyConfig({
      coinPurchasePkrPer100k: settings.coinPurchasePkrPer100k,
      appSharePercent: settings.commissionRatePercent,
      hostSharePercent:
        settings.hostSharePercent ??
        (settings.commissionRatePercent !== undefined ? 100 - settings.commissionRatePercent : undefined),
      diamondConversionRatio: settings.diamondConversionRatio,
      diamondWithdrawalPkrPer100k:
        settings.diamondWithdrawalPkrPer100k ??
        (settings.exchangeRatePkrPerCoin !== undefined
          ? roundPkr(settings.exchangeRatePkrPerCoin * 100000)
          : undefined),
      minWithdrawalDiamonds: settings.minWithdrawalCoins,
      maxWithdrawalDiamonds: settings.maxWithdrawalCoins,
      agencyCommissionPercent: settings.agencyCommissionPercent,
      withdrawalProcessingFeePercent: settings.withdrawalFeePercent,
      updatedAt: new Date().toISOString(),
      updatedByUid: auth.currentUser?.uid || '',
      updatedByEmail: auth.currentUser?.email || '',
    });

    await setDoc(canonicalRef, mergedEconomy, { merge: true });
    await setDoc(
      legacyRef,
      { ...economyToWalletSettings(mergedEconomy), updatedAt: serverTimestamp() },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'platform_financial_settings/global');
  }
}

/**
 * 2. COIN RECHARGE PACKAGES SERVICE (Aligned to 100,000 Coins = PKR 3,000)
 */
export function subscribeCoinPackages(onUpdate: (packages: WalletRechargePackage[]) => void) {
  const collRef = collection(db, 'coin_packages');
  return onSnapshot(
    collRef,
    (snap) => {
      if (!snap.empty) {
        const pkgs = snap.docs.map((d) => ({ id: d.id, ...d.data() } as WalletRechargePackage));
        // Detect if collection still only contains pre-v3 legacy packages (e.g., 1,000 coins = PKR 2,000)
        const hasLegacyPriceBug = pkgs.some(
          (p) => p.id === 'pack_1000' && p.coins === 1000 && p.pricePkr === 2000
        );
        if (hasLegacyPriceBug) {
          onUpdate(DEFAULT_COIN_PACKAGES);
          return;
        }
        pkgs.sort((a, b) => a.coins - b.coins);
        onUpdate(pkgs);
      } else {
        if (isVerifiedAdminSession()) {
          DEFAULT_COIN_PACKAGES.forEach((pkg) => {
            setDoc(doc(db, 'coin_packages', pkg.id), pkg, { merge: true }).catch(console.warn);
          });
        }
        onUpdate(DEFAULT_COIN_PACKAGES);
      }
    },
    () => {
      onUpdate(DEFAULT_COIN_PACKAGES);
    }
  );
}

export async function saveCoinPackage(pkg: WalletRechargePackage): Promise<void> {
  const docRef = doc(db, 'coin_packages', pkg.id);
  try {
    await setDoc(
      docRef,
      {
        ...pkg,
        displayPrice: pkg.displayPrice || `PKR ${Number(pkg.pricePkr || 0).toLocaleString()}`,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `coin_packages/${pkg.id}`);
  }
}

/**
 * 2B. REAL COIN SELLER AGENCIES SERVICE (ZERO FAKE/MOCK SEEDING)
 */
export function subscribeCoinSellerAgencies(
  isAdmin: boolean,
  onUpdate: (agencies: CoinSellerAgency[]) => void
) {
  const collRef = collection(db, 'coin_seller_agencies');
  const q = isAdmin ? collRef : query(collRef, where('enabled', '==', true));

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...d.data() } as CoinSellerAgency))
        .filter((item) => !LEGACY_PLACEHOLDER_AGENCY_IDS.has(item.id));
      items.sort((a, b) => {
        if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
        return (a.agencyCode || a.name).localeCompare(b.agencyCode || b.name);
      });
      onUpdate(items);
    },
    (err) => {
      console.warn('Coin seller agencies listener notice:', err);
      onUpdate([]);
    }
  );
}

export async function saveCoinSellerAgency(agency: CoinSellerAgency): Promise<{ success: boolean; error?: string }> {
  const cleanId = agency.id.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  if (!cleanId) return { success: false, error: 'Invalid agency ID' };
  const docRef = doc(db, 'coin_seller_agencies', cleanId);
  try {
    await setDoc(
      docRef,
      {
        id: cleanId,
        name: agency.name.trim().slice(0, 80),
        ownerName: agency.ownerName.trim().slice(0, 60),
        agencyCode: agency.agencyCode.trim().toUpperCase().slice(0, 24),
        city: agency.city.trim().slice(0, 50),
        country: agency.country.trim().slice(0, 50),
        whatsapp: agency.whatsapp.trim().slice(0, 24),
        phone: agency.phone.trim().slice(0, 24),
        paymentMethods: agency.paymentMethods.slice(0, 8).map((m) => m.trim().slice(0, 32)).filter(Boolean),
        workingHours: agency.workingHours.trim().slice(0, 60),
        minCoinsOrder: Math.max(0, Number(agency.minCoinsOrder || 0)),
        rateNote: (agency.rateNote || '').trim().slice(0, 120),
        badge: (agency.badge || 'VERIFIED').trim().slice(0, 24),
        isVerified: Boolean(agency.isVerified),
        isOnline: Boolean(agency.isOnline),
        enabled: Boolean(agency.enabled),
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to save coin seller agency' };
  }
}

export async function deleteCoinSellerAgency(agencyId: string): Promise<{ success: boolean; error?: string }> {
  try {
    await deleteDoc(doc(db, 'coin_seller_agencies', agencyId));
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to delete agency' };
  }
}

function isUninitializedZeroWalletStub(data: Record<string, any> | undefined): boolean {
  if (!data) return true;
  const coins = Math.max(0, Math.floor(Number(data.walletPurchasedCoins ?? 0)));
  const purchased = Math.max(0, Math.floor(Number(data.totalCoinsPurchased ?? 0)));
  const spent = Math.max(0, Math.floor(Number(data.totalCoinsSpent ?? 0)));
  const refunded = Math.max(0, Math.floor(Number(data.totalRefundedCoins ?? 0)));
  return coins === 0 && purchased === 0 && spent === 0 && refunded === 0;
}

function isUninitializedZeroEarningsStub(data: Record<string, any> | undefined): boolean {
  if (!data) return true;
  const available = Math.max(0, Math.floor(Number(data.availableEarningsCoins ?? 0)));
  const pending = Math.max(0, Math.floor(Number(data.pendingWithdrawalCoins ?? 0)));
  const withdrawn = Math.max(0, Math.floor(Number(data.totalWithdrawnCoins ?? 0)));
  const converted = Math.max(0, Math.floor(Number(data.totalConvertedToWallet ?? 0)));
  const giftsCount = Math.max(0, Math.floor(Number(data.totalGiftsCount ?? 0)));
  const gross = Math.max(0, Math.floor(Number(data.grossGiftCoinsReceived ?? 0)));
  return (
    available === 0 &&
    pending === 0 &&
    withdrawn === 0 &&
    converted === 0 &&
    giftsCount === 0 &&
    gross === 0
  );
}

/**
 * 3. REAL USER COIN WALLET (PURCHASED COINS + TRACKED BONUS COINS)
 *    Self-healing persistence: NEVER overwrites or zeroes out a user's balance on app updates,
 *    refreshes, session expiry, or device switches. If wallets/{uid} is missing or an uninitialized
 *    zero stub while users/{uid}.coins holds the authoritative balance, automatically reconciles
 *    from users/{uid}.coins.
 */
export function subscribeUserWallet(
  userId: string,
  onUpdate: (wallet: UserWalletData) => void
) {
  let cancelled = false;
  let checkedUserRecovery = false;
  const docRef = doc(db, 'wallets', userId);
  const userDocRef = doc(db, 'users', userId);

  const buildWalletPayload = (data: Record<string, any> | undefined, overrideCoins?: number): UserWalletData => {
    const coins =
      typeof overrideCoins === 'number'
        ? Math.max(0, Math.floor(overrideCoins))
        : Math.max(0, Math.floor(Number(data?.walletPurchasedCoins ?? 0)));
    return {
      userId,
      walletPurchasedCoins: coins,
      bonusCoinsBalance: Math.max(0, Math.floor(Number(data?.bonusCoinsBalance ?? 0))),
      totalCoinsPurchased: Math.max(0, Math.floor(Number(data?.totalCoinsPurchased ?? 0))),
      totalBonusCoinsReceived: Math.max(0, Math.floor(Number(data?.totalBonusCoinsReceived ?? 0))),
      totalCoinsSpent: Math.max(0, Math.floor(Number(data?.totalCoinsSpent ?? 0))),
      totalRefundedCoins: Math.max(0, Math.floor(Number(data?.totalRefundedCoins ?? 0))),
      updatedAt:
        data?.updatedAt && typeof (data.updatedAt as Timestamp).toDate === 'function'
          ? (data.updatedAt as Timestamp).toDate().toISOString()
          : typeof data?.updatedAt === 'string'
            ? data.updatedAt
            : new Date().toISOString(),
    };
  };

  const unsub = onSnapshot(
    docRef,
    (snap) => {
      if (cancelled) return;
      const exists = snap.exists();
      const data = exists ? (snap.data() as Record<string, any>) : undefined;

      // Fast path: wallet doc exists and has real balance or transaction history
      if (exists && !isUninitializedZeroWalletStub(data)) {
        onUpdate(buildWalletPayload(data));
        return;
      }

      // Missing doc or uninitialized zero stub: verify users/{uid}.coins BEFORE emitting 0
      if (!checkedUserRecovery) {
        checkedUserRecovery = true;
        void getDoc(userDocRef)
          .then((userSnap) => {
            if (cancelled) return;
            const userDocCoins = userSnap.exists()
              ? Math.max(0, Math.floor(Number(userSnap.data()?.coins ?? 0)))
              : 0;
            const recovered = buildWalletPayload(data, userDocCoins);
            onUpdate(recovered);

            // Persist self-healed balance back into wallets/{uid} so all future sessions & devices read it instantly
            if (!exists || userDocCoins > 0) {
              setDoc(
                docRef,
                {
                  userId,
                  walletPurchasedCoins: userDocCoins,
                  bonusCoinsBalance: recovered.bonusCoinsBalance,
                  totalCoinsPurchased: recovered.totalCoinsPurchased,
                  totalBonusCoinsReceived: recovered.totalBonusCoinsReceived,
                  totalCoinsSpent: recovered.totalCoinsSpent,
                  totalRefundedCoins: recovered.totalRefundedCoins,
                  updatedAt: serverTimestamp(),
                },
                { merge: true }
              ).catch((err) => {
                console.warn('Wallet self-heal sync notice:', err);
              });
            }
          })
          .catch((err) => {
            console.warn('Wallet recovery read notice:', err);
            // Do NOT blindly emit 0 on transient network errors if doc didn't exist yet
            if (!cancelled && exists) {
              onUpdate(buildWalletPayload(data));
            }
          });
      } else if (exists) {
        onUpdate(buildWalletPayload(data));
      }
    },
    (err) => {
      console.warn('Wallet listener notice:', err);
    }
  );

  return () => {
    cancelled = true;
    unsub();
  };
}

/**
 * 4. REAL HOST DIAMOND EARNINGS WALLET (60% GIFT SHARE -> DIAMONDS ONLY)
 *    Self-healing persistence: NEVER overwrites or zeroes out a user's Earnings Wallet on updates,
 *    refreshes, session expiry, or device switches. Reconciles from users/{uid}.diamonds when
 *    earnings/{uid} is missing or an uninitialized zero stub.
 */
export function subscribeUserEarnings(
  userId: string,
  onUpdate: (earnings: UserEarningsData) => void
) {
  let cancelled = false;
  let checkedUserRecovery = false;
  const docRef = doc(db, 'earnings', userId);
  const userDocRef = doc(db, 'users', userId);

  const buildEarningsPayload = (
    data: Record<string, any> | undefined,
    overrideDiamonds?: number
  ): UserEarningsData => {
    const todayKey = getDayKey();
    const monthKey = getMonthKey();
    const available =
      typeof overrideDiamonds === 'number'
        ? Math.max(0, Math.floor(overrideDiamonds))
        : Math.max(0, Math.floor(Number(data?.availableEarningsCoins ?? 0)));
    const pending = Math.max(0, Math.floor(Number(data?.pendingWithdrawalCoins ?? 0)));
    const withdrawn = Math.max(0, Math.floor(Number(data?.totalWithdrawnCoins ?? 0)));
    const computedTotalEarned = Math.max(
      Math.max(0, Math.floor(Number(data?.totalEarnedDiamonds ?? 0))),
      available + pending + withdrawn
    );
    return {
      userId,
      availableEarningsCoins: available,
      pendingWithdrawalCoins: pending,
      totalWithdrawnCoins: withdrawn,
      totalEarnedDiamonds: computedTotalEarned,
      dailyEarnedDiamonds:
        data?.lastEarnedDayKey === todayKey ? Math.max(0, Math.floor(Number(data?.dailyEarnedDiamonds ?? 0))) : 0,
      monthlyEarnedDiamonds:
        data?.lastEarnedMonthKey === monthKey ? Math.max(0, Math.floor(Number(data?.monthlyEarnedDiamonds ?? 0))) : 0,
      lastEarnedDayKey: data?.lastEarnedDayKey || todayKey,
      lastEarnedMonthKey: data?.lastEarnedMonthKey || monthKey,
      grossGiftCoinsReceived: Math.max(0, Math.floor(Number(data?.grossGiftCoinsReceived ?? 0))),
      totalCommissionDeducted: Math.max(0, Math.floor(Number(data?.totalCommissionDeducted ?? 0))),
      totalConvertedToWallet: Math.max(0, Math.floor(Number(data?.totalConvertedToWallet ?? 0))),
      totalGiftsCount: Math.max(0, Math.floor(Number(data?.totalGiftsCount ?? 0))),
      updatedAt:
        data?.updatedAt && typeof (data.updatedAt as Timestamp).toDate === 'function'
          ? (data.updatedAt as Timestamp).toDate().toISOString()
          : typeof data?.updatedAt === 'string'
            ? data.updatedAt
            : new Date().toISOString(),
    };
  };

  const unsub = onSnapshot(
    docRef,
    (snap) => {
      if (cancelled) return;
      const exists = snap.exists();
      const data = exists ? (snap.data() as Record<string, any>) : undefined;

      // Fast path: earnings doc exists and has real balance or history
      if (exists && !isUninitializedZeroEarningsStub(data)) {
        onUpdate(buildEarningsPayload(data));
        return;
      }

      // Missing doc or uninitialized zero stub: verify users/{uid}.diamonds BEFORE emitting 0
      if (!checkedUserRecovery) {
        checkedUserRecovery = true;
        void getDoc(userDocRef)
          .then((userSnap) => {
            if (cancelled) return;
            const userDocDiamonds = userSnap.exists()
              ? Math.max(0, Math.floor(Number(userSnap.data()?.diamonds ?? 0)))
              : 0;
            const recovered = buildEarningsPayload(data, userDocDiamonds);
            onUpdate(recovered);

            if (!exists || userDocDiamonds > 0) {
              setDoc(
                docRef,
                {
                  userId,
                  availableEarningsCoins: userDocDiamonds,
                  pendingWithdrawalCoins: recovered.pendingWithdrawalCoins,
                  totalWithdrawnCoins: recovered.totalWithdrawnCoins,
                  totalEarnedDiamonds: recovered.totalEarnedDiamonds,
                  dailyEarnedDiamonds: recovered.dailyEarnedDiamonds,
                  monthlyEarnedDiamonds: recovered.monthlyEarnedDiamonds,
                  lastEarnedDayKey: recovered.lastEarnedDayKey,
                  lastEarnedMonthKey: recovered.lastEarnedMonthKey,
                  grossGiftCoinsReceived: recovered.grossGiftCoinsReceived,
                  totalCommissionDeducted: recovered.totalCommissionDeducted,
                  totalConvertedToWallet: recovered.totalConvertedToWallet,
                  totalGiftsCount: recovered.totalGiftsCount,
                  updatedAt: serverTimestamp(),
                },
                { merge: true }
              ).catch((err) => {
                console.warn('Earnings self-heal sync notice:', err);
              });
            }
          })
          .catch((err) => {
            console.warn('Earnings recovery read notice:', err);
            if (!cancelled && exists) {
              onUpdate(buildEarningsPayload(data));
            }
          });
      } else if (exists) {
        onUpdate(buildEarningsPayload(data));
      }
    },
    (err) => {
      console.warn('Earnings listener notice:', err);
    }
  );

  return () => {
    cancelled = true;
    unsub();
  };
}

/**
 * 5. ONLINE COIN RECHARGE — LOCKED UNTIL VERIFIED PAYMENT GATEWAY
 * Only verified Admin / Coin Seller Agency payments can credit Coins.
 */
export async function purchaseCoins(
  _userId: string,
  _packageId: string,
  _settings: WalletSettings = DEFAULT_WALLET_SETTINGS
): Promise<{ success: boolean; newBalance: number; error?: string }> {
  return {
    success: false,
    newBalance: 0,
    error: 'Online payment gateway is coming soon. Please purchase verified Coins via Official Offline Coin Seller Agencies.',
  };
}

/**
 * 6. PRODUCTION AUTOMATIC GIFTING ENGINE
 *    - Authenticates sender & requests backend authoritative gift quote (`/api/finance/quote-gift`).
 *    - Enforces idempotency via `gift_transactions/{idempotencyKey}` inside Firestore `runTransaction`.
 *    - Deducts 100% Coins from Sender Coin Wallet (`wallets/{senderId}` & `users/{senderId}.coins`).
 *    - Credits 60% Host Share directly as Diamonds (`earnings/{receiverId}` & `users/{receiverId}.diamonds`).
 *      Host NEVER receives gifted Coins as earnings.
 *    - Credits 40% App Share as App Beans to `platform_revenue/global` AND immutable `platform_beans_ledger/{idempotencyKey}`.
 *    - Records immutable audit ledgers across root & user subcollections in real time.
 */
// Per-sender serialized async queue to eliminate concurrent rapid-tap / combo race conditions
const senderGiftQueues = new Map<string, Promise<any>>();

export function enqueueSenderGiftOperation<T>(senderId: string, operation: () => Promise<T>): Promise<T> {
  const previous = senderGiftQueues.get(senderId) || Promise.resolve();
  const next = previous.catch(() => {}).then(() => operation());
  const tracked = next.finally(() => {
    if (senderGiftQueues.get(senderId) === tracked) {
      senderGiftQueues.delete(senderId);
    }
  });
  senderGiftQueues.set(senderId, tracked);
  return next;
}

/**
 * Logs rejected/failed gift attempts to `failed_gift_transactions` for Admin audit visibility
 * without ever modifying wallets, recipient Diamonds, or user levels.
 */
export async function recordFailedGiftAttempt(payload: Omit<FailedGiftTransactionRecord, 'id' | 'createdAt' | 'createdAtMillis'>): Promise<void> {
  try {
    const authUid = auth.currentUser?.uid;
    if (!authUid || authUid !== payload.senderId) return;
    const nowMillis = Date.now();
    const id = generateIdempotencyId(`fgift_${payload.senderId.slice(0, 6)}`);
    const record: FailedGiftTransactionRecord = {
      ...payload,
      id,
      createdAt: new Date(nowMillis).toISOString(),
      createdAtMillis: nowMillis,
    };
    await setDoc(doc(db, 'failed_gift_transactions', id), record);
  } catch {
    // Non-fatal audit logging
  }
}

export function subscribeFailedGiftTransactions(
  onUpdate: (items: FailedGiftTransactionRecord[]) => void,
  maxItems: number = 120
) {
  const q = query(
    collection(db, 'failed_gift_transactions'),
    orderBy('createdAtMillis', 'desc'),
    limit(maxItems)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        ...(d.data() as FailedGiftTransactionRecord),
        id: d.id,
      }));
      onUpdate(items);
    },
    (err) => {
      console.warn('Failed gift transactions listener notice:', err);
    }
  );
}

export interface BatchGiftSettlementResult {
  success: boolean;
  actualRoundsSent: number;
  actualGiftsSent: number;
  actualCoinsDeducted: number;
  previousBalance: number;
  remainingBalance: number;
  comboStopped: boolean;
  stopReason?: string;
  netEarnings: number;
  commission: number;
  netEarningsByRecipient: Record<string, number>;
  selfNetDiamonds: number;
  transactionId?: string;
  duplicate?: boolean;
  progression?: UserLevelProgression;
  levelUpEvent?: LevelUpEvent;
  error?: string;
}

/**
 * ATOMIC SINGLE- OR MULTI-RECIPIENT GIFT & COMBO SETTLEMENT TRANSACTION:
 * 1. Serialized per-sender queue prevents parallel rapid-tap / combo race conditions.
 * 2. Authoritatively resolves gift price & enabled status from Firestore `gift_catalog/{giftId}`
 *    and official catalog — never trusts tampered client price or disabled gift.
 * 3. Reads authoritative `wallets/{senderId}.walletPurchasedCoins` (zero ghost-balance fallback!).
 * 4. Computes exact per-gift combo clamping via `calculateComboPurchasePlan`:
 *    - 500 Coins, 100-Coin gift, x10 -> exactly 5 gifts sent, 500 deducted, 0 remaining, comboStopped=true.
 *    - 450 Coins, 100-Coin gift, x10 -> exactly 4 gifts sent, 400 deducted, 50 remaining, comboStopped=true.
 *    - 2,500 Coins, 1,000-Coin gift, x5 -> exactly 2 gifts sent, 2,000 deducted, 500 remaining, comboStopped=true.
 *    - 25,000 Coins, 30,000-Coin gift -> rejected (0 sent, 0 deducted, 25,000 remaining, logged to failed_gift_transactions).
 * 5. Atomically deducts sender wallet ONCE, credits 60% Host Diamonds to every recipient,
 *    credits 40% App Beans, and writes immutable audit records in a single Firestore transaction.
 */
export async function processBatchGiftTransaction(
  senderUser: UserProfile,
  recipientUsers: UserProfile[],
  gift: GiftItem,
  requestedRounds: number = 1,
  settings: WalletSettings = DEFAULT_WALLET_SETTINGS,
  options?: {
    context?: 'live_stream' | 'party_room' | 'pk_battle' | 'private_room' | 'direct';
    roomId?: string;
    idempotencyKey?: string;
    isCombo?: boolean;
    comboCount?: number;
    comboGroupId?: string;
  }
): Promise<BatchGiftSettlementResult> {
  return enqueueSenderGiftOperation(senderUser.id, async () => {
    const authUid = auth.currentUser?.uid;
    if (!authUid || authUid !== senderUser.id) {
      return {
        success: false,
        actualRoundsSent: 0,
        actualGiftsSent: 0,
        actualCoinsDeducted: 0,
        previousBalance: Math.max(0, Math.floor(senderUser.coins || 0)),
        remainingBalance: Math.max(0, Math.floor(senderUser.coins || 0)),
        comboStopped: true,
        stopReason: 'Authentication required to send gifts.',
        netEarnings: 0,
        commission: 0,
        netEarningsByRecipient: {},
        selfNetDiamonds: 0,
        error: 'Authentication required to send gifts.',
      };
    }

    // Deduplicate recipients by UID while preserving order
    const uniqueRecipients: UserProfile[] = [];
    const seenIds = new Set<string>();
    for (const r of recipientUsers) {
      if (r && r.id && !seenIds.has(r.id)) {
        seenIds.add(r.id);
        uniqueRecipients.push(r);
      }
    }
    if (uniqueRecipients.length === 0) {
      return {
        success: false,
        actualRoundsSent: 0,
        actualGiftsSent: 0,
        actualCoinsDeducted: 0,
        previousBalance: Math.max(0, Math.floor(senderUser.coins || 0)),
        remainingBalance: Math.max(0, Math.floor(senderUser.coins || 0)),
        comboStopped: true,
        stopReason: 'No valid gift recipient selected.',
        netEarnings: 0,
        commission: 0,
        netEarningsByRecipient: {},
        selfNetDiamonds: 0,
        error: 'No valid gift recipient selected.',
      };
    }

    const safeRequestedRounds = Math.max(1, Math.min(999, Math.floor(Number(requestedRounds || 1))));
    const idempotencyKey = options?.idempotencyKey || generateIdempotencyId(`gift_${senderUser.id.slice(0, 6)}`);
    const economyCfg = walletSettingsToEconomyConfig(settings);
    const recipientCount = uniqueRecipients.length;
    const primaryRecipient = uniqueRecipients[0];

    const nowMillis = Date.now();
    const nowIso = new Date(nowMillis).toISOString();
    const nowDisplay = new Date(nowMillis).toLocaleString();
    const todayKey = getDayKey(new Date(nowMillis));
    const monthKey = getMonthKey(new Date(nowMillis));

    const giftTxRef = doc(db, 'gift_transactions', idempotencyKey);
    const senderWalletRef = doc(db, 'wallets', senderUser.id);
    const senderUserRef = doc(db, 'users', senderUser.id);
    const senderLevelRef = doc(db, 'user_levels', senderUser.id);
    const processedLevelTxRef = doc(db, 'user_levels', senderUser.id, 'processed_txs', idempotencyKey);
    const giftCatalogRef = doc(db, 'gift_catalog', gift.id);
    const platformRevenueRef = doc(db, 'platform_revenue', 'global');
    const beansLedgerRef = doc(db, 'platform_beans_ledger', idempotencyKey);

    // Prepare fallback catalog price from static authoritative registry (never trusts tampered client price if official)
    const officialEntry = OFFICIAL_GIFT_CATALOG[gift.id];
    const builtinEntry = ALL_500_GIFTS.find((g) => g.id === gift.id);

    let txOutcome: BatchGiftSettlementResult | null = null;
    let failedAuditPayload: Omit<FailedGiftTransactionRecord, 'id' | 'createdAt' | 'createdAtMillis'> | null = null;
    let deferredRecipientProfileSyncs: Array<{ uid: string; diamonds: number }> = [];
    let postCommitRevenueIncrement: {
      totalAppBeans: number;
      totalDeduction: number;
      totalHostDiamonds: number;
      actualGiftsSent: number;
    } | null = null;

    const executeAtomicGiftTx = async () => {
      await runTransaction(db, async (tx) => {
        deferredRecipientProfileSyncs = [];
        postCommitRevenueIncrement = null;
        // Execute ALL transactional reads in parallel first (Firestore rule: all reads before writes)
        const recipientEarningsRefs = uniqueRecipients.map((r) => doc(db, 'earnings', r.id));
        const otherRecipientIds = uniqueRecipients
          .filter((r) => r.id !== senderUser.id)
          .map((r) => r.id);
        const otherRecipientUserRefs = otherRecipientIds.map((uid) => doc(db, 'users', uid));

        const [
          existingGiftSnap,
          senderSnap,
          senderUserSnap,
          senderLevelSnap,
          processedLevelTxSnap,
          catalogSnap,
          ...remainingSnaps
        ] = await Promise.all([
          tx.get(giftTxRef),
          tx.get(senderWalletRef),
          tx.get(senderUserRef),
          tx.get(senderLevelRef),
          tx.get(processedLevelTxRef),
          tx.get(giftCatalogRef),
          ...recipientEarningsRefs.map((ref) => tx.get(ref)),
          ...otherRecipientUserRefs.map((ref) => tx.get(ref)),
        ]);

        const recipientSnaps = remainingSnaps.slice(0, recipientEarningsRefs.length);
        const otherRecipientUserSnaps = remainingSnaps.slice(recipientEarningsRefs.length);
        const recipientUserExistsMap = new Map<string, boolean>();
        otherRecipientIds.forEach((uid, i) => {
          recipientUserExistsMap.set(uid, Boolean(otherRecipientUserSnaps[i]?.exists()));
        });

        // 1. Authoritative sender wallet balance (self-heals uninitialized zero wallet stubs from users/{uid}.coins)
        const walletDocCoins = senderSnap.exists()
          ? Math.max(0, Math.floor(Number(senderSnap.data().walletPurchasedCoins ?? 0)))
          : 0;
        const userDocCoins = senderUserSnap.exists()
          ? Math.max(0, Math.floor(Number(senderUserSnap.data().coins ?? 0)))
          : 0;
        const authoritativeSenderBalance =
          !senderSnap.exists() || isUninitializedZeroWalletStub(senderSnap.data())
            ? Math.max(walletDocCoins, userDocCoins)
            : walletDocCoins;

        // 2. Idempotency check: if already processed, return existing settled record cleanly without double-deducting or double-leveling
        if (existingGiftSnap.exists()) {
          const prev = existingGiftSnap.data() as any;
          const levelData = senderLevelSnap.exists() ? (senderLevelSnap.data() as any) : {};
          const userData = senderUserSnap.exists() ? (senderUserSnap.data() as any) : {};
          const existingQualifying = senderLevelSnap.exists()
            ? Math.max(0, Math.floor(Number(levelData.totalQualifyingCoinsSpent || 0)))
            : Math.max(0, Math.floor(Number(userData.totalQualifyingCoinsSpent || 0)));
          const existingProgression = calculateLevelProgression(
            existingQualifying,
            senderUser.id,
            Number(levelData.equippedVipFrame || userData.equippedVipFrame || 0),
            {
              activeFrameType:
                levelData.activeFrameType === 'vip' || levelData.activeFrameType === 'super_vip'
                  ? levelData.activeFrameType
                  : 'none',
              equippedSuperVipFrame: Number(levelData.equippedSuperVipFrame || userData.equippedSuperVipFrame || 0),
              grantedVipTiers: Array.isArray(levelData.unlockedVipTiers) ? levelData.unlockedVipTiers : [],
              grantedSuperVipTiers: Array.isArray(levelData.unlockedSuperVipTiers) ? levelData.unlockedSuperVipTiers : [],
            }
          );
          txOutcome = {
            success: true,
            duplicate: true,
            actualRoundsSent: Number(prev.actualRoundsDelivered || prev.quantity || 0),
            actualGiftsSent: Number(prev.quantity || 0),
            actualCoinsDeducted: Number(prev.coinAmount || 0),
            previousBalance: Number(prev.previousBalance ?? authoritativeSenderBalance),
            remainingBalance: authoritativeSenderBalance,
            comboStopped: Boolean(prev.comboStopped),
            netEarnings: Number(prev.hostDiamondsAmount || 0),
            commission: Number(prev.appBeansAmount || 0),
            netEarningsByRecipient: {},
            selfNetDiamonds: 0,
            transactionId: idempotencyKey,
            progression: existingProgression,
          };
          return;
        }

        // 3. Authoritative gift catalog validation (price + enabled status)
        let authoritativeUnitPrice = 0;
        let resolvedGiftName = gift.name || 'Gift';
        let resolvedGiftIcon = gift.icon || '🎁';

        if (catalogSnap.exists()) {
          const catData = catalogSnap.data() as any;
          if (catData.enabled === false || catData.isActive === false) {
            failedAuditPayload = {
              idempotencyKey,
              senderId: senderUser.id,
              senderDisplayId: senderUser.displayId || '',
              senderName: senderUser.name || 'User',
              receiverId: primaryRecipient.id,
              receiverIds: uniqueRecipients.map((r) => r.id),
              receiverName: recipientCount > 1 ? `All (${recipientCount})` : primaryRecipient.name,
              recipientCount,
              giftId: gift.id,
              giftName: String(catData.name || resolvedGiftName),
              unitPriceCoins: Math.floor(Number(catData.coins || 0)),
              requestedQuantity: safeRequestedRounds,
              availableBalance: authoritativeSenderBalance,
              requiredCoins: 0,
              isCombo: Boolean(options?.isCombo),
              comboGroupId: options?.comboGroupId || '',
              context: options?.context || 'live_stream',
              roomId: options?.roomId || '',
              reason: 'Gift is currently disabled by Admin.',
              errorCode: 'GIFT_DISABLED',
              status: 'rejected',
            };
            throw new Error('GIFT_DISABLED');
          }
          authoritativeUnitPrice = Math.floor(Number(catData.coins || 0));
          if (catData.name) resolvedGiftName = String(catData.name);
          if (catData.icon) resolvedGiftIcon = String(catData.icon);
        } else if (officialEntry) {
          authoritativeUnitPrice = officialEntry.coins;
          resolvedGiftName = officialEntry.name;
        } else if (builtinEntry) {
          authoritativeUnitPrice = builtinEntry.coins;
          resolvedGiftName = builtinEntry.name;
          resolvedGiftIcon = builtinEntry.icon || resolvedGiftIcon;
        } else {
          // Only allow positive integer fallback for legacy custom gifts not yet in catalog doc
          authoritativeUnitPrice = Math.floor(Number(gift.coins || 0));
        }

        if (!Number.isFinite(authoritativeUnitPrice) || authoritativeUnitPrice <= 0) {
          failedAuditPayload = {
            idempotencyKey,
            senderId: senderUser.id,
            senderDisplayId: senderUser.displayId || '',
            senderName: senderUser.name || 'User',
            receiverId: primaryRecipient.id,
            receiverIds: uniqueRecipients.map((r) => r.id),
            receiverName: recipientCount > 1 ? `All (${recipientCount})` : primaryRecipient.name,
            recipientCount,
            giftId: gift.id,
            giftName: resolvedGiftName,
            unitPriceCoins: 0,
            requestedQuantity: safeRequestedRounds,
            availableBalance: authoritativeSenderBalance,
            requiredCoins: 0,
            isCombo: Boolean(options?.isCombo),
            comboGroupId: options?.comboGroupId || '',
            context: options?.context || 'live_stream',
            roomId: options?.roomId || '',
            reason: 'Invalid or unknown gift price.',
            errorCode: 'INVALID_GIFT_PRICE',
            status: 'rejected',
          };
          throw new Error('INVALID_GIFT_PRICE');
        }

        // 4. Deterministic Combo & Multi-Recipient Clamping against LIVE Firestore balance
        const plan = calculateComboPurchasePlan({
          availableCoins: authoritativeSenderBalance,
          unitPriceCoins: authoritativeUnitPrice,
          requestedQuantity: safeRequestedRounds,
          recipientCount,
        });

        if (!plan.allowed || plan.actualRoundsSent <= 0 || plan.totalDeduction <= 0 || plan.remainingBalance < 0) {
          failedAuditPayload = {
            idempotencyKey,
            senderId: senderUser.id,
            senderDisplayId: senderUser.displayId || '',
            senderName: senderUser.name || 'User',
            receiverId: primaryRecipient.id,
            receiverIds: uniqueRecipients.map((r) => r.id),
            receiverName: recipientCount > 1 ? `All (${recipientCount})` : primaryRecipient.name,
            recipientCount,
            giftId: gift.id,
            giftName: resolvedGiftName,
            unitPriceCoins: authoritativeUnitPrice,
            requestedQuantity: safeRequestedRounds,
            availableBalance: authoritativeSenderBalance,
            requiredCoins: authoritativeUnitPrice * recipientCount,
            isCombo: Boolean(options?.isCombo),
            comboGroupId: options?.comboGroupId || '',
            context: options?.context || 'live_stream',
            roomId: options?.roomId || '',
            reason: INSUFFICIENT_COINS_COMBO_STOPPED_MESSAGE,
            errorCode: 'INSUFFICIENT_COINS',
            status: 'rejected',
          };
          txOutcome = {
            success: false,
            actualRoundsSent: 0,
            actualGiftsSent: 0,
            actualCoinsDeducted: 0,
            previousBalance: authoritativeSenderBalance,
            remainingBalance: authoritativeSenderBalance,
            comboStopped: true,
            stopReason: INSUFFICIENT_COINS_COMBO_STOPPED_MESSAGE,
            netEarnings: 0,
            commission: 0,
            netEarningsByRecipient: {},
            selfNetDiamonds: 0,
            error: INSUFFICIENT_COINS_COMBO_STOPPED_MESSAGE,
          };
          throw new Error('INSUFFICIENT_COINS');
        }

        // 5. Deduct exact totalDeduction ONCE from sender's Gifting Wallet (guaranteed >= 0)
        //    AND settle 1:1 spend-backed Level Progression in the EXACT SAME ATOMIC TRANSACTION
        //    so rapid combo taps can NEVER double/triple count levels or desync from real deducted Coins.
        const newSenderCoins = plan.remainingBalance;
        const prevSpent = senderSnap.exists() ? Number(senderSnap.data().totalCoinsSpent || 0) : 0;

        const levelData = senderLevelSnap.exists() ? (senderLevelSnap.data() as Record<string, any>) : {};
        const userData = senderUserSnap.exists() ? (senderUserSnap.data() as Record<string, any>) : {};
        const grantedVipTiers: number[] = Array.isArray(levelData.unlockedVipTiers)
          ? levelData.unlockedVipTiers
          : Array.isArray(userData.unlockedVipTiers)
            ? userData.unlockedVipTiers
            : [];
        const grantedSuperVipTiers: number[] = Array.isArray(levelData.unlockedSuperVipTiers)
          ? levelData.unlockedSuperVipTiers
          : Array.isArray(userData.unlockedSuperVipTiers)
            ? userData.unlockedSuperVipTiers
            : [];
        const equippedVip =
          typeof levelData.equippedVipFrame === 'number'
            ? levelData.equippedVipFrame
            : typeof userData.equippedVipFrame === 'number'
              ? userData.equippedVipFrame
              : 0;
        const equippedSuperVip =
          typeof levelData.equippedSuperVipFrame === 'number'
            ? levelData.equippedSuperVipFrame
            : typeof userData.equippedSuperVipFrame === 'number'
              ? userData.equippedSuperVipFrame
              : 0;
        const activeFrameType: ActiveFrameType =
          levelData.activeFrameType === 'vip' ||
          levelData.activeFrameType === 'super_vip' ||
          levelData.activeFrameType === 'none'
            ? levelData.activeFrameType
            : userData.activeFrameType === 'vip' || userData.activeFrameType === 'super_vip'
              ? userData.activeFrameType
              : 'none';
        const earnedAchievements: EarnedAchievementRecord[] = Array.isArray(levelData.earnedAchievements)
          ? levelData.earnedAchievements
          : [];
        const equippedAchievementBadges: string[] = Array.isArray(levelData.equippedAchievementBadges)
          ? levelData.equippedAchievementBadges
          : [];
        const existingTimestamps: Record<string, string> =
          levelData.levelUpTimestamps && typeof levelData.levelUpTimestamps === 'object'
            ? { ...levelData.levelUpTimestamps }
            : {};
        const existingHistory = Array.isArray(levelData.levelHistory) ? [...levelData.levelHistory] : [];

        // Authoritative stored qualifying Coins from user_levels (0 when creating user_levels for the first time so create delta == exact wallet deduction)
        const currentQualifyingCoins = senderLevelSnap.exists()
          ? Math.max(0, Math.floor(Number(levelData.totalQualifyingCoinsSpent || 0)))
          : 0;

        // Strict idempotency guard: only credit level spend if processed_txs/{idempotencyKey} does NOT exist
        const levelSpendToAdd = processedLevelTxSnap.exists() ? 0 : plan.totalDeduction;
        const newTotalQualifyingCoins = currentQualifyingCoins + levelSpendToAdd;
        const levelDiff = detectMilestoneUnlocks(currentQualifyingCoins, newTotalQualifyingCoins, {
          autoUnlockVipByLevel: false,
        });

        if (levelSpendToAdd > 0 && levelDiff.leveledUp) {
          for (const lvl of levelDiff.crossedLevels) {
            existingTimestamps[`level_${lvl}`] = nowIso;
          }
          existingHistory.unshift({
            fromLevel: levelDiff.oldLevel,
            toLevel: levelDiff.newLevel,
            coinsSpent: levelSpendToAdd,
            totalCoinsAfter: newTotalQualifyingCoins,
            transactionId: idempotencyKey,
            timestamp: nowIso,
          });
          if (existingHistory.length > 100) {
            existingHistory.length = 100;
          }
        }

        const newProgression = calculateLevelProgression(newTotalQualifyingCoins, senderUser.id, equippedVip, {
          activeFrameType,
          equippedSuperVipFrame: equippedSuperVip,
          grantedVipTiers,
          grantedSuperVipTiers,
          earnedAchievements,
          equippedAchievementBadges,
          levelUpTimestamps: existingTimestamps,
          levelHistory: existingHistory,
        });

        const settledLevelUpEvent: LevelUpEvent | undefined =
          levelSpendToAdd > 0 && levelDiff.leveledUp
            ? {
                oldLevel: levelDiff.oldLevel,
                newLevel: levelDiff.newLevel,
                oldTier: levelDiff.oldTierId,
                newTier: levelDiff.newTierId,
                tierChanged: levelDiff.tierChanged,
                coinsSpent: levelSpendToAdd,
                badge: getLevelDefinition(levelDiff.newLevel),
              }
            : undefined;

        tx.set(
          senderWalletRef,
          {
            userId: senderUser.id,
            walletPurchasedCoins: newSenderCoins,
            totalCoinsSpent: prevSpent + plan.totalDeduction,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );

        if (levelSpendToAdd > 0) {
          tx.set(processedLevelTxRef, {
            transactionId: idempotencyKey,
            userId: senderUser.id,
            coinsSpent: levelSpendToAdd,
            oldLevel: levelDiff.oldLevel,
            newLevel: levelDiff.newLevel,
            totalCoinsAfter: newTotalQualifyingCoins,
            createdAt: nowIso,
          });
          tx.set(
            senderLevelRef,
            {
              userId: senderUser.id,
              currentLevel: newProgression.currentLevel,
              currentTier: newProgression.currentTier,
              totalQualifyingCoinsSpent: newTotalQualifyingCoins,
              earnedAchievements,
              equippedAchievementBadges,
              levelUpTimestamps: existingTimestamps,
              levelHistory: existingHistory,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        }

        // 6. Calculate exact 40% App / 60% Host split per recipient so totals reconcile with zero rounding drift
        const perRecipientGross = plan.actualRoundsSent * authoritativeUnitPrice;
        const perRecipientSplit = calculateGiftSplit(perRecipientGross, {
          ...economyCfg,
          appSharePercent: 40,
          hostSharePercent: 60,
          diamondConversionRatio: 1.0,
        });
        const totalAppBeans = perRecipientSplit.appBeansAmount * recipientCount;
        const totalHostDiamonds = perRecipientSplit.hostDiamondsAmount * recipientCount;
        const totalHostGrossPkr = roundPkr(perRecipientSplit.hostGrossPkrValue * recipientCount);
        const totalAppRevenuePkr = roundPkr(perRecipientSplit.appRevenuePkrEstimate * recipientCount);

        const netEarningsByRecipient: Record<string, number> = {};
        let selfNetDiamonds = 0;
        let selfNewAvailableDiamonds: number | null = null;
        const syncRecipientUsersInline = uniqueRecipients.length <= 5;

        for (let idx = 0; idx < uniqueRecipients.length; idx++) {
          const recUser = uniqueRecipients[idx];
          const recSnap = recipientSnaps[idx];
          const recEarningsRef = recipientEarningsRefs[idx];
          const recUserRef = doc(db, 'users', recUser.id);

          const currentDiamonds = recSnap.exists() ? Number(recSnap.data().availableEarningsCoins || 0) : 0;
          const prevTotalEarned = recSnap.exists()
            ? Math.max(Number(recSnap.data().totalEarnedDiamonds || 0), currentDiamonds)
            : 0;
          const prevDaily =
            recSnap.exists() && recSnap.data().lastEarnedDayKey === todayKey
              ? Number(recSnap.data().dailyEarnedDiamonds || 0)
              : 0;
          const prevMonthly =
            recSnap.exists() && recSnap.data().lastEarnedMonthKey === monthKey
              ? Number(recSnap.data().monthlyEarnedDiamonds || 0)
              : 0;
          const prevGross = recSnap.exists() ? Number(recSnap.data().grossGiftCoinsReceived || 0) : 0;
          const prevCommission = recSnap.exists() ? Number(recSnap.data().totalCommissionDeducted || 0) : 0;
          const prevGiftCount = recSnap.exists() ? Number(recSnap.data().totalGiftsCount || 0) : 0;

          const newAvailableDiamonds = currentDiamonds + perRecipientSplit.hostDiamondsAmount;
          netEarningsByRecipient[recUser.id] = perRecipientSplit.hostDiamondsAmount;
          if (recUser.id === senderUser.id) {
            selfNetDiamonds += perRecipientSplit.hostDiamondsAmount;
            selfNewAvailableDiamonds = newAvailableDiamonds;
          }

          tx.set(
            recEarningsRef,
            {
              userId: recUser.id,
              availableEarningsCoins: newAvailableDiamonds,
              totalEarnedDiamonds: prevTotalEarned + perRecipientSplit.hostDiamondsAmount,
              dailyEarnedDiamonds: prevDaily + perRecipientSplit.hostDiamondsAmount,
              monthlyEarnedDiamonds: prevMonthly + perRecipientSplit.hostDiamondsAmount,
              lastEarnedDayKey: todayKey,
              lastEarnedMonthKey: monthKey,
              grossGiftCoinsReceived: prevGross + perRecipientGross,
              totalCommissionDeducted: prevCommission + perRecipientSplit.appBeansAmount,
              totalGiftsCount: prevGiftCount + plan.actualRoundsSent,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );

          // Avoid duplicate writes to senderUserRef (handled atomically below) and only update existing recipient profiles
          if (recUser.id !== senderUser.id && recipientUserExistsMap.get(recUser.id)) {
            if (syncRecipientUsersInline) {
              tx.set(recUserRef, { diamonds: newAvailableDiamonds }, { merge: true });
            } else {
              deferredRecipientProfileSyncs.push({
                uid: recUser.id,
                diamonds: newAvailableDiamonds,
              });
            }
          }

          // Per-recipient Host Diamond Earnings Transaction
          const receiverTxId = recipientCount > 1 ? `${idempotencyKey}_dia_${idx}` : `${idempotencyKey}_dia`;
          const receiverTxPayload = {
            id: receiverTxId,
            userId: recUser.id,
            category: 'gift_received',
            balanceType: 'earnings',
            amount: perRecipientSplit.hostDiamondsAmount,
            previousBalance: currentDiamonds,
            balanceAfter: newAvailableDiamonds,
            pkrAmount: perRecipientSplit.hostGrossPkrValue,
            status: 'completed',
            description: `Received ${plan.actualRoundsSent}x ${resolvedGiftName} ${resolvedGiftIcon} from ${senderUser.name} (+${perRecipientSplit.hostDiamondsAmount.toLocaleString()} Diamonds • ${perRecipientSplit.hostSharePercent}% Host Share)`,
            timestamp: nowDisplay,
            timestampMillis: nowMillis,
            referenceId: idempotencyKey,
            idempotencyKey,
            configVersion: perRecipientSplit.configVersion,
            metadata: {
              senderId: senderUser.id,
              senderName: senderUser.name,
              grossGiftCost: perRecipientGross,
              appBeansAmount: perRecipientSplit.appBeansAmount,
              appSharePercent: perRecipientSplit.appSharePercent,
              hostSharePercent: perRecipientSplit.hostSharePercent,
              hostGrossPkr: perRecipientSplit.hostGrossPkrValue,
            },
          };
          tx.set(doc(db, 'earnings_transactions', receiverTxId), receiverTxPayload);
          tx.set(doc(db, 'users', recUser.id, 'diamond_transactions', receiverTxId), receiverTxPayload);
        }

        // Single atomic sync for users/{senderId} (coins + level + self-gift diamonds if seated)
        if (senderUserSnap.exists()) {
          tx.set(
            senderUserRef,
            {
              coins: newSenderCoins,
              level: newProgression.currentLevel,
              totalQualifyingCoinsSpent: newTotalQualifyingCoins,
              ...(selfNewAvailableDiamonds !== null ? { diamonds: selfNewAvailableDiamonds } : {}),
            },
            { merge: true }
          );
        }

        // 7. Queue atomic post-commit 40% App Share increment on platform_revenue/global
        //    (Kept outside runTransaction to completely eliminate global single-doc contention & timeouts during combos)
        postCommitRevenueIncrement = {
          totalAppBeans,
          totalDeduction: plan.totalDeduction,
          totalHostDiamonds,
          actualGiftsSent: plan.actualGiftsSent,
        };

        const receiverLabel =
          recipientCount > 1 ? `All Seated (${recipientCount})` : primaryRecipient.name || 'Host';

        // 8. Immutable App Beans Revenue Ledger Entry
        tx.set(beansLedgerRef, {
          id: idempotencyKey,
          idempotencyKey,
          source: 'gift_split',
          senderId: senderUser.id,
          senderName: senderUser.name || 'User',
          receiverId: primaryRecipient.id,
          receiverName: receiverLabel,
          giftId: gift.id,
          giftName: resolvedGiftName,
          context: options?.context || 'live_stream',
          grossCoins: plan.totalDeduction,
          appSharePercent: perRecipientSplit.appSharePercent,
          hostSharePercent: perRecipientSplit.hostSharePercent,
          beansAmount: totalAppBeans,
          hostDiamondsIssued: totalHostDiamonds,
          estimatedAppRevenuePkr: totalAppRevenuePkr,
          hostGrossPkr: totalHostGrossPkr,
          configVersion: perRecipientSplit.configVersion,
          dayKey: todayKey,
          monthKey,
          createdAt: nowIso,
          createdAtMillis: nowMillis,
        });

        // 9. Immutable Master Gift Transaction Record (full audit fields for Admin & Combo reporting)
        tx.set(giftTxRef, {
          id: idempotencyKey,
          idempotencyKey,
          senderId: senderUser.id,
          senderDisplayId: senderUser.displayId || '',
          senderName: senderUser.name || 'User',
          receiverId: primaryRecipient.id,
          receiverDisplayId: primaryRecipient.displayId || '',
          receiverIds: uniqueRecipients.map((r) => r.id),
          receiverDisplayIds: uniqueRecipients.map((r) => r.displayId || ''),
          receiverName: receiverLabel,
          recipientCount,
          giftId: gift.id,
          giftName: resolvedGiftName,
          giftIcon: resolvedGiftIcon,
          requestedQuantity: safeRequestedRounds,
          actualRoundsDelivered: plan.actualRoundsSent,
          quantity: plan.actualGiftsSent,
          unitPriceCoins: authoritativeUnitPrice,
          coinAmount: plan.totalDeduction,
          previousBalance: authoritativeSenderBalance,
          remainingBalance: newSenderCoins,
          isCombo: Boolean(options?.isCombo || safeRequestedRounds > 1 || (options?.comboCount || 0) > 1),
          comboCount: options?.comboCount || plan.actualRoundsSent,
          comboGroupId: options?.comboGroupId || '',
          comboStopped: plan.comboStopped,
          appSharePercent: perRecipientSplit.appSharePercent,
          hostSharePercent: perRecipientSplit.hostSharePercent,
          appBeansAmount: totalAppBeans,
          hostDiamondsAmount: totalHostDiamonds,
          hostGrossPkr: totalHostGrossPkr,
          context: options?.context || 'live_stream',
          roomId: options?.roomId || '',
          configVersion: perRecipientSplit.configVersion,
          status: 'completed',
          createdAt: nowIso,
          createdAtMillis: nowMillis,
        });

        // 10. Sender Coin Wallet Transaction (root + per-user subcollection)
        const senderTxId = `${idempotencyKey}_coin`;
        const senderTxPayload = {
          id: senderTxId,
          userId: senderUser.id,
          category: 'gift_sent',
          balanceType: 'wallet',
          amount: -plan.totalDeduction,
          previousBalance: authoritativeSenderBalance,
          balanceAfter: newSenderCoins,
          creditSource: 'gift_debit',
          actorId: senderUser.id,
          pkrAmount: roundPkr(plan.totalDeduction * economyCfg.coinPurchasePkrPerCoin),
          status: 'completed',
          description:
            recipientCount > 1
              ? `Sent ${plan.actualRoundsSent}x ${resolvedGiftName} ${resolvedGiftIcon} to ${recipientCount} hosts (${plan.actualGiftsSent} gifts)`
              : `Sent ${plan.actualRoundsSent}x ${resolvedGiftName} ${resolvedGiftIcon} to ${primaryRecipient.name}`,
          timestamp: nowDisplay,
          timestampMillis: nowMillis,
          referenceId: idempotencyKey,
          idempotencyKey,
          configVersion: perRecipientSplit.configVersion,
          metadata: {
            recipientId: primaryRecipient.id,
            recipientIds: uniqueRecipients.map((r) => r.id),
            recipientName: receiverLabel,
            recipientCount,
            giftId: gift.id,
            giftName: resolvedGiftName,
            requestedQuantity: safeRequestedRounds,
            actualRoundsSent: plan.actualRoundsSent,
            quantity: plan.actualGiftsSent,
            isCombo: Boolean(options?.isCombo || safeRequestedRounds > 1),
            comboStopped: plan.comboStopped,
            context: options?.context || 'live_stream',
          },
        };
        tx.set(doc(db, 'wallet_transactions', senderTxId), senderTxPayload);
        tx.set(doc(db, 'users', senderUser.id, 'coin_transactions', senderTxId), senderTxPayload);

        // 11. Legacy commission_transactions audit mirror
        const commTxId = `${idempotencyKey}_comm`;
        tx.set(doc(db, 'commission_transactions', commTxId), {
          id: commTxId,
          senderId: senderUser.id,
          recipientId: primaryRecipient.id,
          grossCost: plan.totalDeduction,
          commissionCoins: totalAppBeans,
          netEarningsCoins: totalHostDiamonds,
          commissionPercent: perRecipientSplit.appSharePercent,
          configVersion: perRecipientSplit.configVersion,
          timestamp: serverTimestamp(),
          timestampMillis: nowMillis,
        });

        txOutcome = {
          success: true,
          actualRoundsSent: plan.actualRoundsSent,
          actualGiftsSent: plan.actualGiftsSent,
          actualCoinsDeducted: plan.totalDeduction,
          previousBalance: authoritativeSenderBalance,
          remainingBalance: newSenderCoins,
          comboStopped: plan.comboStopped,
          stopReason: plan.stopReason,
          netEarnings: totalHostDiamonds,
          commission: totalAppBeans,
          netEarningsByRecipient,
          selfNetDiamonds,
          transactionId: idempotencyKey,
          duplicate: false,
          progression: newProgression,
          levelUpEvent: settledLevelUpEvent,
        };
      });
    };

    try {
      const maxAttempts = 3;
      let lastTxErr: any = null;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          await executeAtomicGiftTx();
          lastTxErr = null;
          break;
        } catch (attemptErr: any) {
          lastTxErr = attemptErr;
          const code = String(attemptErr?.code || '').toLowerCase();
          const msg = String(attemptErr?.message || '').toLowerCase();
          const isBusinessErr =
            attemptErr?.message === 'GIFT_DISABLED' ||
            attemptErr?.message === 'INVALID_GIFT_PRICE' ||
            attemptErr?.message === 'INSUFFICIENT_COINS';
          const isRetryable =
            !isBusinessErr &&
            (code.includes('aborted') ||
              code.includes('unavailable') ||
              code.includes('deadline') ||
              code.includes('resource-exhausted') ||
              code.includes('internal') ||
              msg.includes('aborted') ||
              msg.includes('timeout') ||
              msg.includes('deadline') ||
              msg.includes('unavailable') ||
              msg.includes('contention'));
          if (!isRetryable || attempt >= maxAttempts) {
            throw attemptErr;
          }
          await new Promise((resolve) =>
            setTimeout(resolve, attempt * 180 + Math.floor(Math.random() * 110))
          );
        }
      }
      if (lastTxErr) throw lastTxErr;

      // Credit 40% App Beans aggregate counter asynchronously after atomic user settlement succeeds
      const revenueInc = postCommitRevenueIncrement as {
        totalAppBeans: number;
        totalDeduction: number;
        totalHostDiamonds: number;
        actualGiftsSent: number;
      } | null;
      if (revenueInc && revenueInc.totalDeduction > 0) {
        setDoc(
          platformRevenueRef,
          {
            id: 'global',
            totalBeansEarned: increment(revenueInc.totalAppBeans),
            totalGiftingCoinsProcessed: increment(revenueInc.totalDeduction),
            totalHostDiamondsIssued: increment(revenueInc.totalHostDiamonds),
            totalGiftCount: increment(revenueInc.actualGiftsSent),
            updatedAt: nowIso,
          },
          { merge: true }
        ).catch(() => {});
      }

      // Sync recipient profile diamond counters for large (>5) multi-recipient Select All batches
      if (deferredRecipientProfileSyncs.length > 0) {
        Promise.allSettled(
          deferredRecipientProfileSyncs.map(({ uid, diamonds }) =>
            updateDoc(doc(db, 'users', uid), { diamonds })
          )
        ).catch(() => {});
      }

      // Fire non-blocking server receipt mirror + recipient push notifications AFTER verified deduction
      const settledOutcome = txOutcome as BatchGiftSettlementResult | null;
      if (settledOutcome && settledOutcome.success && !settledOutcome.duplicate) {
        const confirmed = settledOutcome;
        getBearerAuthHeaders()
          .then((headers) =>
            fetch(apiUrl('/api/finance/quote-gift'), {
              method: 'POST',
              headers,
              body: JSON.stringify({
                receiverId: primaryRecipient.id,
                receiverIds: uniqueRecipients.map((r) => r.id),
                recipientCount,
                giftId: gift.id,
                giftName: gift.name,
                quantity: confirmed.actualRoundsSent,
                availableCoins: confirmed.previousBalance,
                customStoreGiftPriceCoins: Math.floor(confirmed.actualCoinsDeducted / Math.max(1, confirmed.actualGiftsSent)),
                idempotencyKey,
              }),
            })
          )
          .catch(() => {});

        for (const recUser of uniqueRecipients) {
          const earnedDiamonds = confirmed.netEarningsByRecipient[recUser.id] || 0;
          if (recUser.id && recUser.id !== senderUser.id && earnedDiamonds > 0) {
            const pkrVal = roundPkr(earnedDiamonds * economyCfg.diamondWithdrawalPkrPerDiamond);
            void sendPushNotification({
              targetUserId: recUser.id,
              type: 'gifts',
              title: `🎁 ${senderUser.name} sent ${confirmed.actualRoundsSent}× ${gift.name}!`,
              message: `You earned +${earnedDiamonds.toLocaleString()} Host Diamonds 💎 (worth PKR ${pkrVal.toLocaleString()}).`,
              avatar: senderUser.avatar || undefined,
              senderId: senderUser.id,
              senderName: senderUser.name,
              actionType: 'open_wallet',
              targetId: idempotencyKey,
              priority: confirmed.actualCoinsDeducted >= 10000 ? 'high' : 'normal',
              eventKey: 'gift_received',
            });
          }
        }
      }

      return (
        settledOutcome || {
          success: false,
          actualRoundsSent: 0,
          actualGiftsSent: 0,
          actualCoinsDeducted: 0,
          previousBalance: Math.max(0, Math.floor(senderUser.coins || 0)),
          remainingBalance: Math.max(0, Math.floor(senderUser.coins || 0)),
          comboStopped: true,
          netEarnings: 0,
          commission: 0,
          netEarningsByRecipient: {},
          selfNetDiamonds: 0,
          error: 'Gift transaction did not produce a settlement result.',
        }
      );
    } catch (err: any) {
      if (failedAuditPayload) {
        void recordFailedGiftAttempt(failedAuditPayload);
      }
      if (txOutcome) {
        return txOutcome;
      }

      // Network-error protection: before reporting failure or allowing any retry, verify whether
      // the transaction with this idempotencyKey actually committed in Firestore or on the backend.
      const errCode = String(err?.code || '').toLowerCase();
      const errMsg = String(err?.message || '').toLowerCase();
      const isExpectedBusinessRejection =
        err?.message === 'GIFT_DISABLED' ||
        err?.message === 'INVALID_GIFT_PRICE' ||
        err?.message === 'INSUFFICIENT_COINS';

      if (
        !isExpectedBusinessRejection &&
        (errCode.includes('unavailable') ||
          errCode.includes('deadline') ||
          errCode.includes('aborted') ||
          errMsg.includes('network') ||
          errMsg.includes('failed to fetch') ||
          errMsg.includes('offline'))
      ) {
        try {
          const [verifiedTxSnap, freshWalletSnap] = await Promise.all([
            getDoc(giftTxRef),
            getDoc(senderWalletRef),
          ]);
          const freshBalance = freshWalletSnap.exists()
            ? Math.max(0, Math.floor(Number(freshWalletSnap.data()?.walletPurchasedCoins ?? 0)))
            : Math.max(0, Math.floor(senderUser.coins || 0));

          if (verifiedTxSnap.exists()) {
            const committed = verifiedTxSnap.data() as any;
            return {
              success: true,
              duplicate: true,
              actualRoundsSent: Number(committed.actualRoundsDelivered || committed.quantity || 0),
              actualGiftsSent: Number(committed.quantity || 0),
              actualCoinsDeducted: Number(committed.coinAmount || 0),
              previousBalance: Number(committed.previousBalance ?? freshBalance),
              remainingBalance: freshBalance,
              comboStopped: Boolean(committed.comboStopped),
              netEarnings: Number(committed.hostDiamondsAmount || 0),
              commission: Number(committed.appBeansAmount || 0),
              netEarningsByRecipient: {},
              selfNetDiamonds: 0,
              transactionId: idempotencyKey,
            };
          }

          // Secondary status check against backend idempotency receipt store
          const headers = await getBearerAuthHeaders().catch(() => ({}));
          const statusRes = await fetch(
            apiUrl(`/api/finance/tx-status/${encodeURIComponent(idempotencyKey)}`),
            { headers }
          ).catch(() => null);
          if (statusRes && statusRes.ok) {
            const statusData = await statusRes.json().catch(() => null);
            if (statusData?.found && statusData?.receipt) {
              const r = statusData.receipt;
              return {
                success: true,
                duplicate: true,
                actualRoundsSent: Number(r.actualRoundsSent || r.quantity || 0),
                actualGiftsSent: Number(r.actualGiftsSent || r.quantity || 0),
                actualCoinsDeducted: Number(r.totalDeduction || r.coinAmount || 0),
                previousBalance: Number(r.previousBalance ?? freshBalance),
                remainingBalance: freshBalance,
                comboStopped: Boolean(r.comboStopped),
                netEarnings: Number(r.hostDiamondsAmount || 0),
                commission: Number(r.appBeansAmount || 0),
                netEarningsByRecipient: {},
                selfNetDiamonds: 0,
                transactionId: idempotencyKey,
              };
            }
          }
        } catch {
          // Proceed to safe non-deducting failure response below
        }
      }

      const message =
        err?.message === 'GIFT_DISABLED'
          ? 'This gift is currently disabled.'
          : err?.message === 'INVALID_GIFT_PRICE'
            ? 'Invalid gift price.'
            : err?.message === 'INSUFFICIENT_COINS'
              ? INSUFFICIENT_COINS_COMBO_STOPPED_MESSAGE
              : err?.message || 'Gift transaction failed.';
      return {
        success: false,
        actualRoundsSent: 0,
        actualGiftsSent: 0,
        actualCoinsDeducted: 0,
        previousBalance: Math.max(0, Math.floor(senderUser.coins || 0)),
        remainingBalance: Math.max(0, Math.floor(senderUser.coins || 0)),
        comboStopped: true,
        stopReason: message,
        netEarnings: 0,
        commission: 0,
        netEarningsByRecipient: {},
        selfNetDiamonds: 0,
        error: message,
      };
    }
  });
}

/**
 * Backward-compatible single-recipient wrapper around `processBatchGiftTransaction`.
 */
export async function processGiftTransaction(
  senderUser: UserProfile,
  recipientUser: UserProfile,
  gift: GiftItem,
  quantity: number = 1,
  settings: WalletSettings = DEFAULT_WALLET_SETTINGS,
  options?: {
    context?: 'live_stream' | 'party_room' | 'pk_battle' | 'private_room' | 'direct';
    roomId?: string;
    idempotencyKey?: string;
    isCombo?: boolean;
    comboCount?: number;
    comboGroupId?: string;
  }
): Promise<BatchGiftSettlementResult> {
  return processBatchGiftTransaction(senderUser, [recipientUser], gift, quantity, settings, options);
}

/**
 * 7. ATOMIC 1:1 DIAMONDS -> GIFTING COINS EXCHANGE
 *    - Deducts exact Diamonds from Earnings Wallet (`earnings/{uid}` & `users/{uid}.diamonds`).
 *    - Credits exact 1:1 Coins into Gifting Coin Wallet (`wallets/{uid}` & `users/{uid}.coins`).
 *    - Verified atomically via `isVerifiedEarningsConversion` in Firestore Security Rules.
 *    - Records immutable audit ledgers in both Diamonds & Coin Wallet transaction logs.
 */
export async function convertEarningsToWallet(
  userId: string,
  diamondsToConvert: number,
  settings: WalletSettings = DEFAULT_WALLET_SETTINGS
): Promise<{
  success: boolean;
  walletCoinsReceived: number;
  newDiamonds?: number;
  newCoins?: number;
  error?: string;
}> {
  try {
    const authUid = auth.currentUser?.uid;
    if (!authUid || authUid !== userId) {
      return {
        success: false,
        walletCoinsReceived: 0,
        error: 'Authentication required to exchange Diamonds.',
      };
    }

    const amount = Math.floor(Number(diamondsToConvert || 0));
    if (!Number.isFinite(amount) || amount < 1) {
      return {
        success: false,
        walletCoinsReceived: 0,
        error: 'Enter at least 1 Diamond to exchange into Coins.',
      };
    }

    const economyCfg = walletSettingsToEconomyConfig(settings);
    const idempotencyKey = generateIdempotencyId(`exch_${userId.slice(0, 6)}`);
    const nowMillis = Date.now();
    const nowDisplay = new Date(nowMillis).toLocaleString();

    const earningsRef = doc(db, 'earnings', userId);
    const walletRef = doc(db, 'wallets', userId);
    const userRef = doc(db, 'users', userId);

    let finalDiamonds = 0;
    let finalCoins = 0;

    await runTransaction(db, async (tx) => {
      const [earningsSnap, walletSnap, userSnap] = await Promise.all([
        tx.get(earningsRef),
        tx.get(walletRef),
        tx.get(userRef),
      ]);

      const earningsDocDiamonds = earningsSnap.exists()
        ? Math.max(0, Math.floor(Number(earningsSnap.data().availableEarningsCoins ?? 0)))
        : 0;
      const userDocDiamonds = userSnap.exists()
        ? Math.max(0, Math.floor(Number(userSnap.data().diamonds ?? 0)))
        : 0;
      const pendingWithdrawalDiamonds = earningsSnap.exists()
        ? Math.max(0, Math.floor(Number(earningsSnap.data().pendingWithdrawalCoins ?? 0)))
        : 0;
      if (pendingWithdrawalDiamonds > 0) {
        throw new Error(
          `Exchange locked: ${pendingWithdrawalDiamonds.toLocaleString()} Diamonds are currently held for your pending withdrawal request. Diamond-to-Coin exchange unlocks once Admin approves or returns your request.`
        );
      }

      const availableDiamonds =
        !earningsSnap.exists() || isUninitializedZeroEarningsStub(earningsSnap.data())
          ? Math.max(earningsDocDiamonds, userDocDiamonds)
          : earningsDocDiamonds;
      if (availableDiamonds < amount) {
        throw new Error(
          `Insufficient available Diamonds. You have ${availableDiamonds.toLocaleString()} Diamonds.`
        );
      }

      const prevConverted = earningsSnap.exists()
        ? Number(earningsSnap.data().totalConvertedToWallet ?? 0)
        : 0;
      const walletDocCoins = walletSnap.exists()
        ? Math.max(0, Math.floor(Number(walletSnap.data().walletPurchasedCoins ?? 0)))
        : 0;
      const userDocCoins = userSnap.exists()
        ? Math.max(0, Math.floor(Number(userSnap.data().coins ?? 0)))
        : 0;
      const existingWalletCoins =
        !walletSnap.exists() || isUninitializedZeroWalletStub(walletSnap.data())
          ? Math.max(walletDocCoins, userDocCoins)
          : walletDocCoins;

      const coinsReceived = amount; // Exact 1:1 Diamonds -> Gifting Coins
      finalDiamonds = availableDiamonds - amount;
      // Unified Gifting Coin Wallet balance: wallets/{uid}.walletPurchasedCoins is single source of truth
      finalCoins = existingWalletCoins + coinsReceived;

      // 1. Deduct Diamonds from Earnings Wallet
      tx.set(
        earningsRef,
        {
          userId,
          availableEarningsCoins: finalDiamonds,
          totalConvertedToWallet: prevConverted + amount,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      // 2. Credit 1:1 Coins into Unified Gifting Coin Wallet
      if (walletSnap.exists()) {
        tx.set(
          walletRef,
          {
            userId,
            walletPurchasedCoins: finalCoins,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } else {
        tx.set(walletRef, {
          userId,
          walletPurchasedCoins: coinsReceived,
          bonusCoinsBalance: 0,
          totalCoinsPurchased: 0,
          totalBonusCoinsReceived: 0,
          totalCoinsSpent: 0,
          totalRefundedCoins: 0,
          updatedAt: serverTimestamp(),
        });
      }

      // 3. Synchronize User Profile balances atomically to exact Wallet & Earnings balances
      if (userSnap.exists()) {
        tx.set(
          userRef,
          {
            diamonds: finalDiamonds,
            coins: finalCoins,
          },
          { merge: true }
        );
      }

      // 4. Immutable Diamond Earnings Ledger Entry (Debit)
      const diaTxId = `${idempotencyKey}_dia`;
      const diaTxPayload = {
        id: diaTxId,
        userId,
        category: 'earnings_conversion',
        balanceType: 'earnings',
        amount: -amount,
        previousBalance: availableDiamonds,
        balanceAfter: finalDiamonds,
        pkrAmount: roundPkr(amount * economyCfg.diamondWithdrawalPkrPerDiamond),
        status: 'completed',
        description: `Exchanged ${amount.toLocaleString()} 💎 Diamonds → +${coinsReceived.toLocaleString()} 🪙 Gifting Coins (1:1)`,
        timestamp: nowDisplay,
        timestampMillis: nowMillis,
        referenceId: idempotencyKey,
        idempotencyKey,
        configVersion: economyCfg.configVersion,
      };
      tx.set(doc(db, 'earnings_transactions', diaTxId), diaTxPayload);
      tx.set(doc(db, 'users', userId, 'diamond_transactions', diaTxId), diaTxPayload);

      // 5. Immutable Coin Wallet Ledger Entry (Credit)
      const coinTxId = `${idempotencyKey}_coin`;
      const coinTxPayload = {
        id: coinTxId,
        userId,
        category: 'earnings_conversion',
        balanceType: 'wallet',
        amount: coinsReceived,
        previousBalance: existingWalletCoins,
        balanceAfter: finalCoins,
        pkrAmount: roundPkr(coinsReceived * economyCfg.coinPurchasePkrPerCoin),
        status: 'completed',
        description: `Exchanged ${amount.toLocaleString()} 💎 Diamonds → +${coinsReceived.toLocaleString()} 🪙 Gifting Coins (1:1)`,
        timestamp: nowDisplay,
        timestampMillis: nowMillis,
        referenceId: idempotencyKey,
        idempotencyKey,
        configVersion: economyCfg.configVersion,
      };
      tx.set(doc(db, 'wallet_transactions', coinTxId), coinTxPayload);
      tx.set(doc(db, 'users', userId, 'coin_transactions', coinTxId), coinTxPayload);
    });

    return {
      success: true,
      walletCoinsReceived: amount,
      newDiamonds: finalDiamonds,
      newCoins: finalCoins,
    };
  } catch (err: any) {
    return {
      success: false,
      walletCoinsReceived: 0,
      error: err?.message || 'Failed to exchange Diamonds to Coins.',
    };
  }
}

/**
 * Helper: Look up whether host is actively linked to a Host Agency (for transparent Agency Commission waterfall)
 */
export async function lookupActiveHostAgencyContract(hostUid: string): Promise<{
  agencyId: string;
  agencyName: string;
  agencyOwnerUid: string;
  dealCommissionPercent: number | null;
} | null> {
  try {
    const q = query(
      collection(db, 'agency_host_requests'),
      where('hostUid', '==', hostUid),
      where('status', '==', 'accepted'),
      limit(1)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const data = snap.docs[0].data();
    const agencyId = String(data.agencyId || '');
    if (!agencyId) return null;

    // Check if Admin configured an agency-specific commission override
    let overridePct: number | null =
      typeof data.dealCommissionPercent === 'number' && Number.isFinite(data.dealCommissionPercent)
        ? data.dealCommissionPercent
        : null;
    try {
      const finSnap = await getDoc(doc(db, 'agency_financial_records', agencyId));
      if (finSnap.exists() && typeof finSnap.data().commissionPercentOverride === 'number') {
        overridePct = Number(finSnap.data().commissionPercentOverride);
      }
    } catch {
      // non-fatal
    }

    return {
      agencyId,
      agencyName: String(data.agencyName || 'Host Agency'),
      agencyOwnerUid: String(data.agencyOwnerUid || ''),
      dealCommissionPercent: overridePct,
    };
  } catch {
    return null;
  }
}

/**
 * 8. PRODUCTION ATOMIC DIAMOND WITHDRAWAL REQUEST
 *    Official Rate: 100,000 Diamonds = PKR 2,600 (1 Diamond = PKR 0.026)
 *    - Verifies identity, min/max limits, and available Diamond balance.
 *    - Applies independently configured Agency Commission (ONLY if host has active agency) and Processing Fee (never deducted twice).
 *    - Reserves Diamonds atomically into `pendingWithdrawalCoins`.
 *    - Writes `withdrawal_requests/{reqId}` + `users/{uid}/withdrawals/{reqId}` + `earnings_transactions` + `users/{uid}/diamond_transactions`.
 */
export async function requestWithdrawal(
  userId: string,
  userName: string,
  coinsRequested: number,
  paymentMethod: 'bank_transfer' | 'jazzcash' | 'easypaisa' | 'cash_pickup',
  paymentDetails: {
    accountTitle: string;
    accountNumber: string;
    bankOrProviderName: string;
    phoneNumber?: string;
    cnicOrId?: string;
    city?: string;
  },
  settings: WalletSettings = DEFAULT_WALLET_SETTINGS
): Promise<{ success: boolean; requestId: string; finalPayablePkr: number; error?: string }> {
  try {
    const authUid = auth.currentUser?.uid;
    if (!authUid || authUid !== userId) {
      return { success: false, requestId: '', finalPayablePkr: 0, error: 'Authentication required to submit withdrawal.' };
    }

    const diamondsReq = Math.floor(Number(coinsRequested || 0));
    const economyCfg = walletSettingsToEconomyConfig(settings);
    const effectiveMinDiamonds = Math.max(100000, economyCfg.minWithdrawalDiamonds);

    if (diamondsReq < effectiveMinDiamonds) {
      const minPkr = roundPkr(effectiveMinDiamonds * economyCfg.diamondWithdrawalPkrPerDiamond);
      return {
        success: false,
        requestId: '',
        finalPayablePkr: 0,
        error: `Minimum withdrawal limit is ${effectiveMinDiamonds.toLocaleString()} Diamonds (PKR ${minPkr.toLocaleString()}).`,
      };
    }
    if (diamondsReq > economyCfg.maxWithdrawalDiamonds) {
      return {
        success: false,
        requestId: '',
        finalPayablePkr: 0,
        error: `Maximum withdrawal limit is ${economyCfg.maxWithdrawalDiamonds.toLocaleString()} Diamonds per transaction.`,
      };
    }

    const activeAgency = await lookupActiveHostAgencyContract(userId);
    const idempotencyKey = generateIdempotencyId(`wd_${userId.slice(0, 6)}`);

    let waterfall = calculateWithdrawalWaterfall(diamondsReq, economyCfg, {
      hostHasActiveAgency: Boolean(activeAgency),
      agencyCommissionOverridePercent: activeAgency?.dealCommissionPercent ?? null,
    });

    // Authoritative server-side withdrawal calculation
    try {
      const headers = await getBearerAuthHeaders();
      const resp = await fetch(apiUrl('/api/finance/quote-withdrawal'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          diamondsRequested: diamondsReq,
          hostHasActiveAgency: Boolean(activeAgency),
          agencyCommissionOverridePercent: activeAgency?.dealCommissionPercent ?? null,
          idempotencyKey,
        }),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data?.success && data?.quote) {
          waterfall = {
            diamondsRequested: Number(data.quote.diamondsRequested),
            diamondRatePkr: Number(data.quote.diamondRatePkr),
            grossAmountPkr: Number(data.quote.grossAmountPkr),
            agencyCommissionPercent: Number(data.quote.agencyCommissionPercent),
            agencyCommissionPkr: Number(data.quote.agencyCommissionPkr),
            processingFeePercent: Number(data.quote.processingFeePercent),
            processingFeePkr: Number(data.quote.processingFeePkr),
            totalDeductionsPkr: Number(data.quote.totalDeductionsPkr),
            netPayablePkr: Number(data.quote.netPayablePkr),
            configVersion: Number(data.quote.configVersion || economyCfg.configVersion),
          };
        }
      }
    } catch {
      // Fallback to identical shared engine
    }

    // Best-effort read of user's KYC record for compliance snapshot shown to Admin
    let liveKycRecord: KycRequestRecord | null = null;
    try {
      const kycSnap = await getDoc(doc(db, 'kyc_requests', userId));
      if (kycSnap.exists()) {
        liveKycRecord = {
          ...(kycSnap.data() as KycRequestRecord),
          uid: kycSnap.id,
        };
      }
    } catch {
      // Non-fatal: Admin panel also performs live KYC diagnostics
    }

    const nowMillis = Date.now();
    const nowDisplay = new Date(nowMillis).toLocaleString();
    const earningsRef = doc(db, 'earnings', userId);
    const userRef = doc(db, 'users', userId);
    const reqDocRef = doc(db, 'withdrawal_requests', idempotencyKey);
    const userWithdrawRef = doc(db, 'users', userId, 'withdrawals', idempotencyKey);

    await runTransaction(db, async (tx) => {
      const earningsSnap = await tx.get(earningsRef);
      const userSnap = await tx.get(userRef);
      const eData = earningsSnap.exists() ? (earningsSnap.data() as Record<string, any>) : null;
      const uData = userSnap.exists() ? (userSnap.data() as Record<string, any>) : null;
      const userProfileDiamonds = uData ? Math.max(0, Math.floor(Number(uData.diamonds || 0))) : 0;
      const available =
        !eData || isUninitializedZeroEarningsStub(eData)
          ? userProfileDiamonds
          : Math.max(0, Math.floor(Number(eData.availableEarningsCoins || 0)));
      const pending = eData ? Math.max(0, Math.floor(Number(eData.pendingWithdrawalCoins || 0))) : 0;
      const prevTotalEarned = eData ? Math.max(0, Math.floor(Number(eData.totalEarnedCoins || 0))) : 0;

      if (pending > 0) {
        throw new Error(
          `You already have a pending withdrawal (${pending.toLocaleString()} Diamonds held). Please wait for Admin approval or response before submitting another request.`
        );
      }

      if (available < diamondsReq) {
        throw new Error(`Insufficient available Diamonds. Available: ${available.toLocaleString()} Diamonds.`);
      }

      const compliance = evaluateWithdrawalCompliance(paymentMethod, paymentDetails, liveKycRecord, {
        kycVerified: Boolean(uData?.kycVerified),
        kycStatus: (uData?.kycStatus as 'none' | 'pending' | 'approved' | 'rejected') || undefined,
      });

      const newAvailable = available - diamondsReq;
      const newPending = pending + diamondsReq;

      tx.set(
        earningsRef,
        {
          userId,
          availableEarningsCoins: newAvailable,
          pendingWithdrawalCoins: newPending,
          totalEarnedCoins: Math.max(prevTotalEarned, available),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      tx.set(userRef, { diamonds: newAvailable }, { merge: true });

      const userDisplayId = uData ? String(uData.displayId || '') : '';
      const reqData: WithdrawalRequest = {
        id: idempotencyKey,
        userId,
        userName,
        userEmail: auth.currentUser?.email || '',
        userDisplayId,
        coinsRequested: diamondsReq,
        exchangeRatePkr: waterfall.diamondRatePkr,
        grossAmountPkr: waterfall.grossAmountPkr,
        agencyCommissionPercent: waterfall.agencyCommissionPercent,
        agencyCommissionPkr: waterfall.agencyCommissionPkr,
        processingFeePercent: waterfall.processingFeePercent,
        feeAmountPkr: waterfall.processingFeePkr,
        finalPayablePkr: waterfall.netPayablePkr,
        ...(activeAgency
          ? {
              agencyId: activeAgency.agencyId,
              agencyName: activeAgency.agencyName,
              agencyOwnerUid: activeAgency.agencyOwnerUid,
            }
          : {}),
        paymentMethod,
        paymentDetails,
        status: 'pending',
        idempotencyKey,
        configVersion: waterfall.configVersion,
        requestedAt: nowDisplay,
        requestedAtMillis: nowMillis,
        updatedAt: nowDisplay,
        kycVerifiedAtSubmit: compliance.kycVerified,
        kycStatusAtSubmit: compliance.kycStatus,
        ...(compliance.kycFullName ? { kycSubmittedName: compliance.kycFullName } : {}),
        ...(compliance.kycAccountNumber ? { kycSubmittedAccountNumber: compliance.kycAccountNumber } : {}),
        complianceIssues: compliance.issues,
      };

      tx.set(reqDocRef, reqData);
      tx.set(userWithdrawRef, reqData);

      const txId = `${idempotencyKey}_req`;
      const txPayload = {
        id: txId,
        userId,
        category: 'withdrawal_request',
        balanceType: 'earnings',
        amount: -diamondsReq,
        pkrAmount: waterfall.netPayablePkr,
        status: 'pending',
        description: `Withdrawal #${idempotencyKey.slice(-6).toUpperCase()}: ${diamondsReq.toLocaleString()} Diamonds -> Net PKR ${waterfall.netPayablePkr.toLocaleString()} via ${paymentDetails.bankOrProviderName}`,
        timestamp: nowDisplay,
        timestampMillis: nowMillis,
        referenceId: idempotencyKey,
        idempotencyKey,
        configVersion: waterfall.configVersion,
      };
      tx.set(doc(db, 'earnings_transactions', txId), txPayload);
      tx.set(doc(db, 'users', userId, 'diamond_transactions', txId), txPayload);
    });

    // Notify host confirmation & notify Admins of new withdrawal request
    void sendPushNotification({
      targetUserId: userId,
      type: 'wallet',
      title: '💎 Withdrawal Request Submitted',
      message: `${diamondsReq.toLocaleString()} Diamonds reserved -> Net Payable PKR ${waterfall.netPayablePkr.toLocaleString()} (${paymentDetails.bankOrProviderName}).`,
      actionType: 'open_wallet',
      targetId: idempotencyKey,
      allowSelf: true,
      eventKey: 'wd_submitted',
    });

    void notifyAdminsOfEvent({
      type: 'wallet',
      title: `💸 New Withdrawal Request: PKR ${waterfall.netPayablePkr.toLocaleString()}`,
      message: `${userName || 'Host'} requested ${diamondsReq.toLocaleString()} Diamonds via ${paymentDetails.bankOrProviderName}.`,
      actionType: 'open_admin',
      targetId: idempotencyKey,
      priority: 'high',
    });

    return { success: true, requestId: idempotencyKey, finalPayablePkr: waterfall.netPayablePkr };
  } catch (err: any) {
    return { success: false, requestId: '', finalPayablePkr: 0, error: err?.message || 'Withdrawal submission failed.' };
  }
}

/**
 * 9. PRODUCTION ADMIN WITHDRAWAL LIFECYCLE MANAGEMENT
 *    Supports all 7 statuses: pending | under_review | approved | processing | paid | rejected | cancelled.
 *    - Enforces strict terminal-state lock inside `runTransaction` so a withdrawal can NEVER be paid twice or double-refunded!
 *    - Records `agency_commissions` + `agency_financial_records` on `paid` if linked to a Host Agency.
 *    - Updates `platform_revenue/global` payout totals & writes immutable `financial_audit_logs`.
 */
export async function adminUpdateWithdrawalStatus(
  request: WithdrawalRequest,
  newStatus: WithdrawalStatus,
  adminRemarks: string = '',
  paymentReference: string = '',
  objectionIssues: string[] = []
): Promise<{ success: boolean; error?: string }> {
  try {
    if (!isVerifiedAdminSession()) {
      return { success: false, error: 'Unauthorized: Admin verification required.' };
    }

    const adminUid = auth.currentUser?.uid || '';
    const adminEmail = auth.currentUser?.email || '';
    const nowMillis = Date.now();
    const nowIso = new Date(nowMillis).toISOString();
    const nowDisplay = new Date(nowMillis).toLocaleString();

    const reqRef = doc(db, 'withdrawal_requests', request.id);
    const userWithdrawRef = doc(db, 'users', request.userId, 'withdrawals', request.id);
    const earningsRef = doc(db, 'earnings', request.userId);
    const userRef = doc(db, 'users', request.userId);
    const platformRevenueRef = doc(db, 'platform_revenue', 'global');

    await runTransaction(db, async (tx) => {
      const liveReqSnap = await tx.get(reqRef);
      if (!liveReqSnap.exists()) {
        throw new Error('Withdrawal request no longer exists.');
      }
      const liveReq = liveReqSnap.data() as WithdrawalRequest;

      // Double-payout & double-refund prevention
      if (TERMINAL_WITHDRAWAL_STATUSES.has(liveReq.status)) {
        throw new Error(
          `Withdrawal #${request.id.slice(-6).toUpperCase()} is already finalized as "${liveReq.status.toUpperCase()}" and cannot be processed twice.`
        );
      }
      if (liveReq.status === newStatus) {
        throw new Error(`Withdrawal is already in "${newStatus}" status.`);
      }

      const earningsSnap = await tx.get(earningsRef);
      const pending = earningsSnap.exists() ? Number(earningsSnap.data().pendingWithdrawalCoins || 0) : 0;
      const available = earningsSnap.exists() ? Number(earningsSnap.data().availableEarningsCoins || 0) : 0;
      const totalWithdrawn = earningsSnap.exists() ? Number(earningsSnap.data().totalWithdrawnCoins || 0) : 0;

      const userWithdrawSnap = await tx.get(userWithdrawRef);

      let agencyFinSnap: any = null;
      const agencyFinRef = liveReq.agencyId ? doc(db, 'agency_financial_records', liveReq.agencyId) : null;
      if (newStatus === 'paid' && agencyFinRef) {
        agencyFinSnap = await tx.get(agencyFinRef);
      }

      const resolvedRef = paymentReference.trim() || liveReq.paymentReference || `LP-PAY-${nowMillis.toString().slice(-8)}`;

      if (newStatus === 'paid') {
        const newPending = Math.max(0, pending - liveReq.coinsRequested);
        const newTotalWithdrawn = totalWithdrawn + liveReq.coinsRequested;

        tx.set(
          earningsRef,
          {
            userId: liveReq.userId,
            pendingWithdrawalCoins: newPending,
            totalWithdrawnCoins: newTotalWithdrawn,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );

        const reqPatch = {
          status: 'paid' as WithdrawalStatus,
          adminRemarks: adminRemarks.trim() || 'Payout completed successfully.',
          paymentReference: resolvedRef,
          paidAt: nowIso,
          processedByAdmin: adminEmail,
          updatedAt: nowDisplay,
        };
        tx.update(reqRef, reqPatch);
        if (userWithdrawSnap.exists()) {
          tx.update(userWithdrawRef, reqPatch);
        }

        // Track platform payout totals
        const agencyCommPkr = Number(liveReq.agencyCommissionPkr || 0);
        tx.set(
          platformRevenueRef,
          {
            id: 'global',
            totalWithdrawalsPaidPkr: increment(Number(liveReq.finalPayablePkr || 0)),
            totalDiamondsWithdrawn: increment(Number(liveReq.coinsRequested || 0)),
            totalAgencyCommissionPkr: increment(agencyCommPkr),
            updatedAt: nowIso,
          },
          { merge: true }
        );

        // Payment completion transaction record
        const payTxId = `${liveReq.id}_paid`;
        const payTxPayload = {
          id: payTxId,
          userId: liveReq.userId,
          category: 'withdrawal_payment',
          balanceType: 'earnings',
          amount: 0,
          pkrAmount: liveReq.finalPayablePkr,
          status: 'completed',
          description: `Payout PAID #${liveReq.id.slice(-6).toUpperCase()} — PKR ${liveReq.finalPayablePkr.toLocaleString()} (Ref: ${resolvedRef})`,
          timestamp: nowDisplay,
          timestampMillis: nowMillis,
          referenceId: liveReq.id,
        };
        tx.set(doc(db, 'earnings_transactions', payTxId), payTxPayload);
        tx.set(doc(db, 'users', liveReq.userId, 'diamond_transactions', payTxId), payTxPayload);

        // Agency Commission accounting record (ONLY if host has active agency & commission > 0)
        if (liveReq.agencyId && liveReq.agencyOwnerUid && agencyCommPkr > 0) {
          const commId = `agcomm_${liveReq.id}`;
          tx.set(doc(db, 'agency_commissions', commId), {
            id: commId,
            agencyId: liveReq.agencyId,
            agencyName: liveReq.agencyName || 'Host Agency',
            agencyOwnerUid: liveReq.agencyOwnerUid,
            hostUid: liveReq.userId,
            hostName: liveReq.userName,
            withdrawalId: liveReq.id,
            diamondsWithdrawn: liveReq.coinsRequested,
            hostGrossPkr: liveReq.grossAmountPkr,
            commissionPercent: Number(liveReq.agencyCommissionPercent || 0),
            commissionPkr: agencyCommPkr,
            status: 'accrued',
            createdAt: nowIso,
            createdAtMillis: nowMillis,
          });

          if (agencyFinRef) {
            const prevEarned = agencyFinSnap?.exists() ? Number(agencyFinSnap.data().totalCommissionEarnedPkr || 0) : 0;
            const prevPendingComm = agencyFinSnap?.exists() ? Number(agencyFinSnap.data().pendingCommissionPkr || 0) : 0;
            const prevHostWdPkr = agencyFinSnap?.exists() ? Number(agencyFinSnap.data().totalHostWithdrawalsPkr || 0) : 0;
            const prevHostDia = agencyFinSnap?.exists() ? Number(agencyFinSnap.data().totalHostDiamondsEarned || 0) : 0;
            tx.set(
              agencyFinRef,
              {
                id: liveReq.agencyId,
                agencyId: liveReq.agencyId,
                agencyName: liveReq.agencyName || 'Host Agency',
                agencyOwnerUid: liveReq.agencyOwnerUid,
                totalHostDiamondsEarned: prevHostDia + liveReq.coinsRequested,
                totalHostWithdrawalsPkr: roundPkr(prevHostWdPkr + liveReq.grossAmountPkr),
                totalCommissionEarnedPkr: roundPkr(prevEarned + agencyCommPkr),
                pendingCommissionPkr: roundPkr(prevPendingComm + agencyCommPkr),
                updatedAt: nowIso,
              },
              { merge: true }
            );
          }
        }
      } else if (newStatus === 'objection' || newStatus === 'rejected' || newStatus === 'cancelled') {
        // Atomically return held Diamonds to Host's available Diamond Earnings Wallet (unlocks exchange & re-request)
        const newPending = Math.max(0, pending - liveReq.coinsRequested);
        const newAvailable = available + liveReq.coinsRequested;

        tx.set(
          earningsRef,
          {
            userId: liveReq.userId,
            pendingWithdrawalCoins: newPending,
            availableEarningsCoins: newAvailable,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
        tx.set(userRef, { diamonds: newAvailable }, { merge: true });

        const cleanObjectionIssues = Array.isArray(objectionIssues)
          ? objectionIssues.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 10)
          : [];
        const defaultRemarks =
          newStatus === 'objection'
            ? cleanObjectionIssues.length > 0
              ? `Objection raised: ${cleanObjectionIssues.join('; ')}. Please complete requirements and submit a new withdrawal request.`
              : 'Withdrawal returned with Admin Objection. Please complete KYC / policy requirements and submit again.'
            : `Request ${newStatus}. Diamonds returned to your Earnings Wallet.`;

        const reqPatch: Record<string, any> = {
          status: newStatus,
          adminRemarks: adminRemarks.trim() || defaultRemarks,
          processedByAdmin: adminEmail,
          updatedAt: nowDisplay,
        };
        if (newStatus === 'objection') {
          reqPatch.objectionIssues = cleanObjectionIssues;
          reqPatch.objectionMessage = adminRemarks.trim() || defaultRemarks;
          reqPatch.objectionSentAt = nowIso;
        }
        tx.update(reqRef, reqPatch);
        if (userWithdrawSnap.exists()) {
          tx.update(userWithdrawRef, reqPatch);
        }

        const refundTxId = `${liveReq.id}_refund`;
        const refundPayload = {
          id: refundTxId,
          userId: liveReq.userId,
          category: 'withdrawal_refund',
          balanceType: 'earnings',
          amount: liveReq.coinsRequested,
          pkrAmount: liveReq.finalPayablePkr,
          status: 'completed',
          description:
            newStatus === 'objection'
              ? `Withdrawal #${liveReq.id.slice(-6).toUpperCase()} returned (Admin Objection): +${liveReq.coinsRequested.toLocaleString()} Diamonds restored`
              : `Withdrawal #${liveReq.id.slice(-6).toUpperCase()} ${newStatus}: +${liveReq.coinsRequested.toLocaleString()} Diamonds restored`,
          timestamp: nowDisplay,
          timestampMillis: nowMillis,
          referenceId: liveReq.id,
        };
        tx.set(doc(db, 'earnings_transactions', refundTxId), refundPayload);
        tx.set(doc(db, 'users', liveReq.userId, 'diamond_transactions', refundTxId), refundPayload);
      } else {
        // 'pending' | 'under_review' | 'approved' | 'processing'
        const reqPatch = {
          status: newStatus,
          adminRemarks: adminRemarks.trim() || liveReq.adminRemarks || '',
          paymentReference: paymentReference.trim() || liveReq.paymentReference || '',
          processedByAdmin: adminEmail,
          updatedAt: nowDisplay,
        };
        tx.update(reqRef, reqPatch);
        if (userWithdrawSnap.exists()) {
          tx.update(userWithdrawRef, reqPatch);
        }
      }

      // Immutable Financial Audit Log
      const auditId = generateIdempotencyId('faudit_wd');
      tx.set(doc(db, 'financial_audit_logs', auditId), {
        id: auditId,
        adminUid,
        adminEmail,
        action: 'withdrawal_status_change',
        targetId: liveReq.id,
        targetLabel: `${liveReq.userName} (${liveReq.coinsRequested.toLocaleString()} 💎 -> PKR ${liveReq.finalPayablePkr.toLocaleString()})`,
        previousValue: { status: liveReq.status },
        newValue: {
          status: newStatus,
          paymentReference: resolvedRef,
          ...(objectionIssues.length > 0 ? { objectionIssues } : {}),
        },
        reason: adminRemarks.trim() || `Updated withdrawal status to ${newStatus}`,
        createdAt: nowIso,
        createdAtMillis: nowMillis,
      });
    });

    // Notify host in real time of withdrawal lifecycle update (Push Notification + Official Inbox Message)
    const statusLabelMap: Record<WithdrawalStatus, string> = {
      pending: 'Pending',
      under_review: 'Under Review',
      approved: 'Approved',
      processing: 'Processing',
      paid: 'Approved & Paid ✅',
      objection: 'Objection — Action Required ⚠️',
      rejected: 'Rejected (Diamonds Refunded)',
      cancelled: 'Cancelled (Diamonds Refunded)',
    };
    const statusLabel = statusLabelMap[newStatus] || newStatus;
    const cleanObjectionList = Array.isArray(objectionIssues)
      ? objectionIssues.map((s) => String(s || '').trim()).filter(Boolean)
      : [];
    const reqShort = `#${request.id.slice(-6).toUpperCase()}`;

    void sendPushNotification({
      targetUserId: request.userId,
      type: 'wallet',
      title: `💸 Withdrawal ${statusLabel}`,
      message:
        newStatus === 'paid'
          ? `Approved & Paid! 💎 ${request.coinsRequested.toLocaleString()} Diamonds deducted from Earnings. Net PKR ${request.finalPayablePkr.toLocaleString()} sent via ${request.paymentDetails.bankOrProviderName}.${paymentReference ? ` Ref: ${paymentReference}` : ''}`
          : newStatus === 'objection'
            ? `Admin raised an objection on withdrawal ${reqShort}. Your 💎 ${request.coinsRequested.toLocaleString()} Diamonds have been returned. Check your Inbox to complete requirements and submit again.`
            : newStatus === 'rejected' || newStatus === 'cancelled'
              ? `Your ${request.coinsRequested.toLocaleString()} Diamonds have been returned to your available balance.${adminRemarks ? ` Note: ${adminRemarks}` : ''}`
              : `Your withdrawal of PKR ${request.finalPayablePkr.toLocaleString()} is now ${statusLabel}.${adminRemarks ? ` ${adminRemarks}` : ''}`,
      actionType: 'open_wallet',
      targetId: request.id,
      priority:
        newStatus === 'paid' || newStatus === 'objection' || newStatus === 'rejected' ? 'high' : 'normal',
      eventKey: `wd_${newStatus}`,
    });

    // Send Official Inbox Direct Message so the user sees exact approval / objection / policy details in Chat Inbox
    if (
      adminUid &&
      adminUid !== request.userId &&
      (newStatus === 'paid' || newStatus === 'approved' || newStatus === 'objection' || newStatus === 'rejected')
    ) {
      try {
        const chatId = buildDirectChatId(adminUid, request.userId);
        let inboxText = '';
        if (newStatus === 'paid') {
          inboxText = [
            `✅ Withdrawal Approved & Paid (${reqShort})`,
            `Your withdrawal request has been approved and processed by Lenzo Party Official.`,
            `• Diamonds Deducted: 💎 ${request.coinsRequested.toLocaleString()} Diamonds (cut from Diamond Earnings)`,
            `• Net Payout: PKR ${request.finalPayablePkr.toLocaleString()}`,
            `• Payout Account: ${request.paymentDetails.bankOrProviderName} — ${request.paymentDetails.accountTitle} (${request.paymentDetails.accountNumber})`,
            paymentReference.trim() ? `• Payment Reference: ${paymentReference.trim()}` : '',
            adminRemarks.trim() ? `• Admin Note: ${adminRemarks.trim()}` : '',
          ]
            .filter(Boolean)
            .join('\n');
        } else if (newStatus === 'objection') {
          const issuesLines =
            cleanObjectionList.length > 0
              ? cleanObjectionList.map((item) => `• ${item}`).join('\n')
              : '• Required KYC / Payout Policy criteria incomplete';
          inboxText = [
            `⚠️ Withdrawal Objection — Action Required (${reqShort})`,
            `Your withdrawal request for 💎 ${request.coinsRequested.toLocaleString()} Diamonds (Net PKR ${request.finalPayablePkr.toLocaleString()}) has been returned with the following objections:`,
            issuesLines,
            adminRemarks.trim() ? `\nAdmin Instructions: ${adminRemarks.trim()}` : '',
            `\n💎 Your ${request.coinsRequested.toLocaleString()} Diamonds have been returned to your Earnings Wallet. Please complete the required KYC / policy steps above and submit a new withdrawal request.`,
          ]
            .filter(Boolean)
            .join('\n');
        } else if (newStatus === 'rejected') {
          inboxText = [
            `❌ Withdrawal Request Rejected (${reqShort})`,
            `Your withdrawal request for 💎 ${request.coinsRequested.toLocaleString()} Diamonds could not be approved.`,
            adminRemarks.trim() ? `Reason: ${adminRemarks.trim()}` : '',
            `💎 Your ${request.coinsRequested.toLocaleString()} Diamonds have been restored to your Earnings Wallet.`,
          ]
            .filter(Boolean)
            .join('\n');
        } else if (newStatus === 'approved') {
          inboxText = [
            `✅ Withdrawal Approved (${reqShort})`,
            `Your withdrawal request for 💎 ${request.coinsRequested.toLocaleString()} Diamonds (Net PKR ${request.finalPayablePkr.toLocaleString()}) has been approved and is queued for final transfer.`,
            adminRemarks.trim() ? `Admin Note: ${adminRemarks.trim()}` : '',
          ]
            .filter(Boolean)
            .join('\n');
        }

        if (inboxText) {
          await sendChatMessage(chatId, {
            senderId: adminUid,
            senderName: 'Lenzo Party Official',
            senderAvatar: '',
            recipientId: request.userId,
            recipientName: request.userName || 'Host',
            recipientAvatar: '',
            recipientDisplayId: request.userDisplayId || '',
            type: 'text',
            text: inboxText,
          });
        }
      } catch {
        // Non-fatal: financial transaction already committed atomically
      }
    }

    // If paid and linked to a Host Agency with commission > 0, notify the Agency owner too
    if (newStatus === 'paid' && request.agencyOwnerUid && (request.agencyCommissionPkr || 0) > 0) {
      void sendPushNotification({
        targetUserId: request.agencyOwnerUid,
        type: 'agency',
        title: `🏢 Agency Commission Earned: PKR ${Number(request.agencyCommissionPkr || 0).toLocaleString()}`,
        message: `Commission accrued from ${request.userName}'s paid withdrawal (${request.coinsRequested.toLocaleString()} Diamonds).`,
        actionType: 'open_agency',
        targetId: request.agencyId || request.id,
        priority: 'high',
        eventKey: 'ag_comm_earned',
      });
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to update withdrawal status.' };
  }
}

/**
 * 10. REAL-TIME TRANSACTIONS & USER WITHDRAWALS LISTENERS
 */
export function subscribeTransactions(
  userId: string,
  balanceType: 'wallet' | 'earnings',
  onUpdate: (transactions: FinancialTransaction[]) => void
) {
  const rootCollName = balanceType === 'wallet' ? 'wallet_transactions' : 'earnings_transactions';
  const subCollName = balanceType === 'wallet' ? 'coin_transactions' : 'diamond_transactions';

  let subItems: FinancialTransaction[] = [];
  let rootItems: FinancialTransaction[] = [];

  const emitMerged = () => {
    const dedup = new Map<string, FinancialTransaction>();
    for (const item of rootItems) {
      if (item && item.id) dedup.set(item.id, item);
    }
    for (const item of subItems) {
      if (item && item.id) dedup.set(item.id, item);
    }
    const merged = Array.from(dedup.values())
      .sort((a, b) => Number(b.timestampMillis || 0) - Number(a.timestampMillis || 0))
      .slice(0, 150);
    onUpdate(merged);
  };

  // Primary: per-user subcollection ordered newest-first (uses single-field index, never misses recent items)
  const subQ = query(
    collection(db, 'users', userId, subCollName),
    orderBy('timestampMillis', 'desc'),
    limit(120)
  );
  // Secondary: root collection fallback for any legacy or admin-created entries
  const rootQ = query(
    collection(db, rootCollName),
    where('userId', '==', userId),
    limit(120)
  );

  const unsubSub = onSnapshot(
    subQ,
    (snap) => {
      subItems = snap.docs.map((d) => ({ id: d.id, ...d.data() } as FinancialTransaction));
      emitMerged();
    },
    (err) => {
      console.warn(`User subcollection transactions (${subCollName}) listener notice:`, err);
    }
  );

  const unsubRoot = onSnapshot(
    rootQ,
    (snap) => {
      rootItems = snap.docs.map((d) => ({ id: d.id, ...d.data() } as FinancialTransaction));
      emitMerged();
    },
    (err) => {
      console.warn(`Transactions (${balanceType}) listener notice:`, err);
    }
  );

  return () => {
    unsubSub();
    unsubRoot();
  };
}

export function subscribeUserWithdrawalRequests(
  userId: string,
  onUpdate: (requests: WithdrawalRequest[]) => void
) {
  const q = query(
    collection(db, 'withdrawal_requests'),
    where('userId', '==', userId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...d.data() } as WithdrawalRequest))
        .sort((a, b) => Number(b.requestedAtMillis || 0) - Number(a.requestedAtMillis || 0));
      onUpdate(items);
    },
    (err) => {
      console.warn('User withdrawal requests listener notice:', err);
    }
  );
}

/**
 * 11. ADMIN ALL WITHDRAWAL REQUESTS LISTENER
 */
export function subscribeAllWithdrawalRequests(
  onUpdate: (requests: WithdrawalRequest[]) => void
) {
  const q = query(collection(db, 'withdrawal_requests'), orderBy('requestedAtMillis', 'desc'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...d.data() } as WithdrawalRequest));
      onUpdate(items);
    },
    (err) => {
      console.warn('Admin withdrawal requests listener notice:', err);
    }
  );
}

/**
 * 12. ADMIN BALANCE ADJUSTMENT WITH IMMUTABLE AUDIT TRAIL
 */
export async function adminAdjustBalance(
  targetUserId: string,
  balanceType: 'wallet' | 'earnings',
  coinDelta: number,
  reason: string,
  adminEmail: string
): Promise<{ success: boolean; error?: string }> {
  try {
    if (!isVerifiedAdminSession()) {
      return { success: false, error: 'Unauthorized: Verified admin required.' };
    }
    const adminUid = auth.currentUser?.uid || '';
    const nowMillis = Date.now();
    const nowIso = new Date(nowMillis).toISOString();
    const nowDisplay = new Date(nowMillis).toLocaleString();
    const docRef = doc(db, balanceType === 'wallet' ? 'wallets' : 'earnings', targetUserId);
    const userRef = doc(db, 'users', targetUserId);

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(docRef);
      if (balanceType === 'wallet') {
        const current = snap.exists() ? Number(snap.data().walletPurchasedCoins || 0) : 0;
        const prevPurchased = snap.exists() ? Number(snap.data().totalCoinsPurchased || 0) : 0;
        const next = Math.max(0, current + coinDelta);
        tx.set(
          docRef,
          {
            userId: targetUserId,
            walletPurchasedCoins: next,
            totalCoinsPurchased: coinDelta > 0 ? prevPurchased + coinDelta : prevPurchased,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
        tx.set(userRef, { coins: next }, { merge: true });

        const txId = generateIdempotencyId('adj_coin');
        const payload = {
          id: txId,
          userId: targetUserId,
          category: 'admin_adjustment',
          balanceType: 'wallet',
          amount: coinDelta,
          previousBalance: current,
          balanceAfter: next,
          creditSource: 'admin_credit',
          actorId: adminUid || adminEmail,
          status: 'completed',
          description: `Admin Adjustment (${adminEmail}): ${reason}`,
          timestamp: nowDisplay,
          timestampMillis: nowMillis,
        };
        tx.set(doc(db, 'wallet_transactions', txId), payload);
        tx.set(doc(db, 'users', targetUserId, 'coin_transactions', txId), payload);

        const auditId = generateIdempotencyId('faudit_adj');
        tx.set(doc(db, 'financial_audit_logs', auditId), {
          id: auditId,
          adminUid,
          adminEmail,
          action: 'balance_adjustment',
          targetId: targetUserId,
          targetLabel: `Coin Wallet (${coinDelta >= 0 ? '+' : ''}${coinDelta.toLocaleString()} Coins)`,
          previousValue: { walletPurchasedCoins: current },
          newValue: { walletPurchasedCoins: next },
          reason: reason || 'Admin manual adjustment',
          createdAt: nowIso,
          createdAtMillis: nowMillis,
        });
      } else {
        const current = snap.exists() ? Number(snap.data().availableEarningsCoins || 0) : 0;
        const next = Math.max(0, current + coinDelta);
        tx.set(
          docRef,
          { userId: targetUserId, availableEarningsCoins: next, updatedAt: serverTimestamp() },
          { merge: true }
        );
        tx.set(userRef, { diamonds: next }, { merge: true });

        const txId = generateIdempotencyId('adj_dia');
        const payload = {
          id: txId,
          userId: targetUserId,
          category: 'admin_adjustment',
          balanceType: 'earnings',
          amount: coinDelta,
          status: 'completed',
          description: `Admin Adjustment (${adminEmail}): ${reason}`,
          timestamp: nowDisplay,
          timestampMillis: nowMillis,
        };
        tx.set(doc(db, 'earnings_transactions', txId), payload);
        tx.set(doc(db, 'users', targetUserId, 'diamond_transactions', txId), payload);

        const auditId = generateIdempotencyId('faudit_adj');
        tx.set(doc(db, 'financial_audit_logs', auditId), {
          id: auditId,
          adminUid,
          adminEmail,
          action: 'balance_adjustment',
          targetId: targetUserId,
          targetLabel: `Diamond Earnings (${coinDelta >= 0 ? '+' : ''}${coinDelta.toLocaleString()} 💎)`,
          previousValue: { availableEarningsCoins: current },
          newValue: { availableEarningsCoins: next },
          reason: reason || 'Admin manual adjustment',
          createdAt: nowIso,
          createdAtMillis: nowMillis,
        });
      }
    });

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Admin adjustment failed' };
  }
}
