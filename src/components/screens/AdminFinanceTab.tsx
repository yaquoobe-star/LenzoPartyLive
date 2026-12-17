import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Building2,
  CheckCircle2,
  Coins,
  Download,
  Edit3,
  FileSpreadsheet,
  Gem,
  Landmark,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sliders,
  Trash2,
  TrendingUp,
  Wallet,
  AlertTriangle,
  Gift,
  Lock,
  XCircle,
  RotateCcw,
} from 'lucide-react';
import {
  OFFICIAL_ECONOMY_DEFAULTS,
  PlatformEconomyConfig,
  QaAssertionResult,
  calculateCoinPurchasePricePkr,
  calculateGiftSplit,
  calculateWithdrawalWaterfall,
  getDayKey,
  getMonthKey,
  roundPkr,
  runFinancialQaAssertions,
  validateEconomySettings,
} from '../../shared/financialEngine';
import {
  AgencyCommissionRecord,
  AgencyFinancialRecord,
  CoinPurchaseRecord,
  FailedGiftTransactionRecord,
  FinancialAuditLog,
  GiftTransactionRecord,
  KycRequestRecord,
  PlatformBeansLedgerEntry,
  PlatformRevenueSummary,
  UserEarningsData,
  WalletRechargePackage,
  WithdrawalRequest,
  WithdrawalStatus,
} from '../../types';
import {
  EMPTY_PLATFORM_REVENUE,
  ReconciliationReport,
  adminCreditVerifiedCoinPurchase,
  adminDeleteCoinPackage,
  adminMarkAgencyCommissionPaid,
  adminSaveCoinPackage,
  adminSaveEconomySettings,
  adminSeedOfficialCoinPackages,
  adminUpdateAgencyCommissionOverride,
  downloadCsvReport,
  runFinancialMigrationAndReconciliation,
  subscribeAgencyCommissions,
  subscribeAgencyFinancialRecords,
  subscribeAllHostEarnings,
  subscribeCoinPurchases,
  subscribeFinancialAuditLogs,
  subscribeGiftTransactions,
  subscribePlatformBeansLedger,
  subscribePlatformFinancialSettings,
  subscribePlatformRevenue,
} from '../../services/financialService';
import {
  WITHDRAWAL_OBJECTION_PRESETS,
  adminUpdateWithdrawalStatus,
  evaluateWithdrawalCompliance,
  subscribeAllWithdrawalRequests,
  subscribeCoinPackages,
  subscribeFailedGiftTransactions,
} from '../../services/walletService';
import { subscribeAllKycRequestsForAdmin } from '../../services/kycService';
import {
  ECONOMY_RESET_CONFIRMATION_PHRASE,
  SET_TO_ZERO_CONFIRMATION_PHRASE,
  EconomyResetDryRunReport,
  EconomyResetLockRecord,
  SetToZeroExecutionReport,
  auditEconomyResetDryRun,
  executeAdminSetAllUsersToZero,
  executeAdminSetSingleUserToZero,
  executeOneTimeSuperAdminEconomyReset,
  exportEconomyBackupSnapshot,
  getEconomyResetLockStatus,
} from '../../services/economyResetService';
import { AdminUserRecord, subscribeAllUsersForAdmin } from '../../services/adminService';
import { DualAgencyRecord, subscribeAllAgenciesForAdmin } from '../../services/agencyService';
import { isVerifiedSetToZeroAdminSession } from '../../utils/adminAuth';

export type FinanceSubTab =
  | 'overview'
  | 'economy'
  | 'packages'
  | 'hosts'
  | 'withdrawals'
  | 'agencies'
  | 'ledger'
  | 'economy_audit';

interface AdminFinanceTabProps {
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
  initialSubTab?: FinanceSubTab;
}

const WITHDRAWAL_STATUS_OPTIONS: WithdrawalStatus[] = [
  'pending',
  'under_review',
  'approved',
  'processing',
  'paid',
  'objection',
  'rejected',
  'cancelled',
];

export const AdminFinanceTab: React.FC<AdminFinanceTabProps> = ({
  onNotify,
  onError,
  initialSubTab = 'overview',
}) => {
  const canAccessSetToZero = isVerifiedSetToZeroAdminSession();
  const resolvedInitialSubTab: FinanceSubTab =
    initialSubTab === 'economy_audit' && !canAccessSetToZero ? 'overview' : initialSubTab;
  const [subTab, setSubTab] = useState<FinanceSubTab>(resolvedInitialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab === 'economy_audit' && !canAccessSetToZero ? 'overview' : initialSubTab);
  }, [initialSubTab, canAccessSetToZero]);

  // Live Real-Time Firestore Financial State
  const [economy, setEconomy] = useState<PlatformEconomyConfig>(OFFICIAL_ECONOMY_DEFAULTS);
  const [revenue, setRevenue] = useState<PlatformRevenueSummary>(EMPTY_PLATFORM_REVENUE);
  const [beansLedger, setBeansLedger] = useState<PlatformBeansLedgerEntry[]>([]);
  const [giftTxs, setGiftTxs] = useState<GiftTransactionRecord[]>([]);
  const [coinPurchases, setCoinPurchases] = useState<CoinPurchaseRecord[]>([]);
  const [packages, setPackages] = useState<WalletRechargePackage[]>([]);
  const [hostEarnings, setHostEarnings] = useState<UserEarningsData[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [agencyCommissions, setAgencyCommissions] = useState<AgencyCommissionRecord[]>([]);
  const [agencyRecords, setAgencyRecords] = useState<AgencyFinancialRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<FinancialAuditLog[]>([]);
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [dualAgencies, setDualAgencies] = useState<DualAgencyRecord[]>([]);
  const [kycRequests, setKycRequests] = useState<KycRequestRecord[]>([]);

  // Economy Settings Form State
  const [cfgPurchase100k, setCfgPurchase100k] = useState('3000');
  const [cfgAppShare, setCfgAppShare] = useState('40');
  const [cfgHostShare, setCfgHostShare] = useState('60');
  const [cfgDiamondRatio, setCfgDiamondRatio] = useState('1');
  const [cfgWithdraw100k, setCfgWithdraw100k] = useState('2600');
  const [cfgMinWd, setCfgMinWd] = useState('10000');
  const [cfgMaxWd, setCfgMaxWd] = useState('10000000');
  const [cfgAgencyComm, setCfgAgencyComm] = useState('0');
  const [cfgFeePct, setCfgFeePct] = useState('0');
  const [cfgBonusEnabled, setCfgBonusEnabled] = useState(true);
  const [cfgMaxBonusPct, setCfgMaxBonusPct] = useState('25');
  const [cfgMethods, setCfgMethods] = useState<Array<'bank_transfer' | 'easypaisa' | 'jazzcash' | 'cash_pickup'>>([
    'bank_transfer',
    'easypaisa',
    'jazzcash',
  ]);
  const [cfgReason, setCfgReason] = useState('');
  const [savingCfg, setSavingCfg] = useState(false);

  // Coin Package Editor + Verified Purchase Form
  const [pkgId, setPkgId] = useState('');
  const [pkgCoins, setPkgCoins] = useState('100000');
  const [pkgBonus, setPkgBonus] = useState('0');
  const [pkgPricePkr, setPkgPricePkr] = useState('3000');
  const [pkgBadge, setPkgBadge] = useState('OFFICIAL');
  const [pkgVisibility, setPkgVisibility] = useState<'public' | 'vip_only' | 'hidden'>('public');
  const [pkgPopular, setPkgPopular] = useState(false);
  const [pkgPromo, setPkgPromo] = useState(false);
  const [pkgEnabled, setPkgEnabled] = useState(true);
  const [savingPkg, setSavingPkg] = useState(false);

  const [buyTargetUid, setBuyTargetUid] = useState('');
  const [buyPaidCoins, setBuyPaidCoins] = useState('100000');
  const [buyBonusCoins, setBuyBonusCoins] = useState('0');
  const [buyMethod, setBuyMethod] = useState('Bank Transfer');
  const [buyRef, setBuyRef] = useState('');
  const [creditingBuy, setCreditingBuy] = useState(false);

  // Filters & Drill-Down
  const [dateRangeFilter, setDateRangeFilter] = useState<'all' | 'today' | 'month'>('all');
  const [hostSearch, setHostSearch] = useState('');
  const [wdFilter, setWdFilter] = useState<'all' | 'remaining' | 'kyc_issues' | WithdrawalStatus>('all');
  const [wdSearch, setWdSearch] = useState('');
  const [selectedWd, setSelectedWd] = useState<WithdrawalRequest | null>(null);
  const [wdRemarks, setWdRemarks] = useState('');
  const [wdPayRef, setWdPayRef] = useState('');
  const [wdObjectionOpenId, setWdObjectionOpenId] = useState<string | null>(null);
  const [wdSelectedObjections, setWdSelectedObjections] = useState<string[]>([]);
  const [processingWd, setProcessingWd] = useState(false);

  // Agency Rule Editor
  const [agencyOverrideInputs, setAgencyOverrideInputs] = useState<Record<string, string>>({});

  // QA Suite & Reconciliation
  const [qaResults, setQaResults] = useState<QaAssertionResult[] | null>(null);
  const [reconReport, setReconReport] = useState<ReconciliationReport | null>(null);
  const [runningRecon, setRunningRecon] = useState(false);

  // Gifts Audit, Failed Requests & Super Admin One-Time Economy Reset State
  const [failedGiftTxs, setFailedGiftTxs] = useState<FailedGiftTransactionRecord[]>([]);
  const [userAuditSearch, setUserAuditSearch] = useState('');
  const [resetLockStatus, setResetLockStatus] = useState<{
    alreadyExecuted: boolean;
    lockRecord: EconomyResetLockRecord | null;
  }>({ alreadyExecuted: false, lockRecord: null });
  const [dryRunReport, setDryRunReport] = useState<EconomyResetDryRunReport | null>(null);
  const [runningDryRun, setRunningDryRun] = useState(false);
  const [exportingBackup, setExportingBackup] = useState(false);
  const [verifiedBackupId, setVerifiedBackupId] = useState('');
  const [backupFileInfo, setBackupFileInfo] = useState('');
  const [resetPhraseInput, setResetPhraseInput] = useState('');
  const [resetReasonInput, setResetReasonInput] = useState('Initial Lenzo Party Economy Reset v1');
  const [executingReset, setExecutingReset] = useState(false);

  // Repeatable Emergency / Glitch "Set All Users to Zero" State
  const [zeroPhraseInput, setZeroPhraseInput] = useState('');
  const [zeroReasonInput, setZeroReasonInput] = useState('Super Admin Full Reset to Zero (Glitch / Economy Recovery)');
  const [zeroIncludeEarnings, setZeroIncludeEarnings] = useState(true);
  const [executingZeroAll, setExecutingZeroAll] = useState(false);
  const [lastZeroReport, setLastZeroReport] = useState<SetToZeroExecutionReport | null>(null);
  const [zeroingSingleUid, setZeroingSingleUid] = useState<string | null>(null);

  useEffect(() => {
    const unsubs = [
      subscribePlatformFinancialSettings((cfg) => {
        setEconomy(cfg);
        setCfgPurchase100k(String(cfg.coinPurchasePkrPer100k));
        setCfgAppShare(String(cfg.appSharePercent));
        setCfgHostShare(String(cfg.hostSharePercent));
        setCfgDiamondRatio(String(cfg.diamondConversionRatio));
        setCfgWithdraw100k(String(cfg.diamondWithdrawalPkrPer100k));
        setCfgMinWd(String(cfg.minWithdrawalDiamonds));
        setCfgMaxWd(String(cfg.maxWithdrawalDiamonds));
        setCfgAgencyComm(String(cfg.agencyCommissionPercent));
        setCfgFeePct(String(cfg.withdrawalProcessingFeePercent));
        setCfgBonusEnabled(cfg.bonusCoinsEnabled);
        setCfgMaxBonusPct(String(cfg.maxBonusCoinPercent));
        setCfgMethods(cfg.enabledPaymentMethods);
      }),
      subscribePlatformRevenue(setRevenue),
      subscribePlatformBeansLedger(setBeansLedger),
      subscribeGiftTransactions(setGiftTxs),
      subscribeFailedGiftTransactions(setFailedGiftTxs),
      subscribeCoinPurchases(setCoinPurchases),
      subscribeCoinPackages(setPackages),
      subscribeAllHostEarnings(setHostEarnings),
      subscribeAllWithdrawalRequests(setWithdrawals),
      subscribeAgencyCommissions(setAgencyCommissions),
      subscribeAgencyFinancialRecords(setAgencyRecords),
      subscribeFinancialAuditLogs(setAuditLogs),
      subscribeAllUsersForAdmin(setUsers),
      subscribeAllAgenciesForAdmin(setDualAgencies),
      subscribeAllKycRequestsForAdmin(setKycRequests),
    ];
    void getEconomyResetLockStatus().then(setResetLockStatus);
    return () => unsubs.forEach((u) => u());
  }, []);

  const userMap = useMemo(() => {
    const map = new Map<string, AdminUserRecord>();
    users.forEach((u) => map.set(u.uid, u));
    return map;
  }, [users]);

  const kycMap = useMemo(() => {
    const map = new Map<string, KycRequestRecord>();
    kycRequests.forEach((k) => map.set(k.uid, k));
    return map;
  }, [kycRequests]);

  const todayKey = getDayKey();
  const monthKey = getMonthKey();

  const analytics = useMemo(() => {
    const filteredBeans = beansLedger.filter((entry) => {
      if (dateRangeFilter === 'today') return entry.dayKey === todayKey;
      if (dateRangeFilter === 'month') return entry.monthKey === monthKey;
      return true;
    });

    const dailyBeans = beansLedger
      .filter((e) => e.dayKey === todayKey)
      .reduce((sum, e) => sum + Number(e.beansAmount || 0), 0);
    const monthlyBeans = beansLedger
      .filter((e) => e.monthKey === monthKey)
      .reduce((sum, e) => sum + Number(e.beansAmount || 0), 0);
    const filteredBeansSum = filteredBeans.reduce((sum, e) => sum + Number(e.beansAmount || 0), 0);
    const filteredGrossCoins = filteredBeans.reduce((sum, e) => sum + Number(e.grossCoins || 0), 0);

    const pendingWithdrawals = withdrawals.filter(
      (w) => !['paid', 'objection', 'rejected', 'cancelled'].includes(w.status)
    );
    const pendingWithdrawalsPkr = pendingWithdrawals.reduce((sum, w) => sum + Number(w.finalPayablePkr || 0), 0);
    const pendingWithdrawalsDiamonds = pendingWithdrawals.reduce((sum, w) => sum + Number(w.coinsRequested || 0), 0);

    const totalHostDiamondsAvailable = hostEarnings.reduce((s, h) => s + Number(h.availableEarningsCoins || 0), 0);
    const totalHostDiamondsEarned = hostEarnings.reduce((s, h) => s + Number(h.totalEarnedDiamonds || 0), 0);
    const totalHostDiamondsWithdrawn = hostEarnings.reduce((s, h) => s + Number(h.totalWithdrawnCoins || 0), 0);
    const activeHostsCount = hostEarnings.filter((h) => (h.totalEarnedDiamonds || 0) > 0).length;

    const totalAgencyCommissionAccruedPkr = agencyCommissions.reduce((s, c) => s + Number(c.commissionPkr || 0), 0);

    const totalCoinsBought =
      revenue.totalCoinsSoldPaid > 0
        ? revenue.totalCoinsSoldPaid
        : coinPurchases.reduce((s, c) => s + Number(c.paidCoins || 0), 0);

    return {
      dailyBeans,
      monthlyBeans,
      filteredBeansSum,
      filteredGrossCoins,
      pendingWithdrawalsCount: pendingWithdrawals.length,
      pendingWithdrawalsPkr: roundPkr(pendingWithdrawalsPkr),
      pendingWithdrawalsDiamonds,
      totalHostDiamondsAvailable,
      totalHostDiamondsEarned,
      totalHostDiamondsWithdrawn,
      activeHostsCount,
      totalAgencyCommissionAccruedPkr: roundPkr(totalAgencyCommissionAccruedPkr),
      totalCoinsBought,
    };
  }, [beansLedger, withdrawals, hostEarnings, agencyCommissions, coinPurchases, revenue, dateRangeFilter, todayKey, monthKey]);

  const draftEconomyPreview = useMemo(() => {
    const candidate: Partial<PlatformEconomyConfig> = {
      coinPurchasePkrPer100k: Number(cfgPurchase100k),
      appSharePercent: Number(cfgAppShare),
      hostSharePercent: Number(cfgHostShare),
      diamondConversionRatio: Number(cfgDiamondRatio),
      diamondWithdrawalPkrPer100k: Number(cfgWithdraw100k),
      minWithdrawalDiamonds: Number(cfgMinWd),
      maxWithdrawalDiamonds: Number(cfgMaxWd),
      agencyCommissionPercent: Number(cfgAgencyComm),
      withdrawalProcessingFeePercent: Number(cfgFeePct),
      bonusCoinsEnabled: cfgBonusEnabled,
      maxBonusCoinPercent: Number(cfgMaxBonusPct),
      enabledPaymentMethods: cfgMethods,
    };
    const check = validateEconomySettings(candidate);
    if (!check.valid || !check.normalized) {
      return { valid: false, error: check.error, gift100k: null, wd100k: null, wd100kAgency: null };
    }
    return {
      valid: true,
      error: null,
      gift100k: calculateGiftSplit(100000, check.normalized),
      wd100k: calculateWithdrawalWaterfall(100000, check.normalized, { hostHasActiveAgency: false }),
      wd100kAgency: calculateWithdrawalWaterfall(100000, check.normalized, { hostHasActiveAgency: true }),
    };
  }, [
    cfgPurchase100k,
    cfgAppShare,
    cfgHostShare,
    cfgDiamondRatio,
    cfgWithdraw100k,
    cfgMinWd,
    cfgMaxWd,
    cfgAgencyComm,
    cfgFeePct,
    cfgBonusEnabled,
    cfgMaxBonusPct,
    cfgMethods,
  ]);

  const handleSaveEconomy = async () => {
    if (!draftEconomyPreview.valid) {
      onError(draftEconomyPreview.error || 'Please fix economy validation errors.');
      return;
    }
    if (!cfgReason.trim()) {
      onError('Please enter a Change Reason for the immutable financial audit log.');
      return;
    }
    setSavingCfg(true);
    const res = await adminSaveEconomySettings(
      {
        coinPurchasePkrPer100k: Number(cfgPurchase100k),
        appSharePercent: Number(cfgAppShare),
        hostSharePercent: Number(cfgHostShare),
        diamondConversionRatio: Number(cfgDiamondRatio),
        diamondWithdrawalPkrPer100k: Number(cfgWithdraw100k),
        minWithdrawalDiamonds: Number(cfgMinWd),
        maxWithdrawalDiamonds: Number(cfgMaxWd),
        agencyCommissionPercent: Number(cfgAgencyComm),
        withdrawalProcessingFeePercent: Number(cfgFeePct),
        bonusCoinsEnabled: cfgBonusEnabled,
        maxBonusCoinPercent: Number(cfgMaxBonusPct),
        enabledPaymentMethods: cfgMethods,
      },
      cfgReason
    );
    setSavingCfg(false);
    if (res.success) {
      setCfgReason('');
      onNotify(`Economy Settings saved (v${res.config?.configVersion}) and logged to audit trail.`);
    } else {
      onError(res.error || 'Failed to update economy settings.');
    }
  };

  const handleSavePkg = async () => {
    const coinsNum = parseInt(pkgCoins, 10);
    const bonusNum = parseInt(pkgBonus || '0', 10);
    const priceNum = parseFloat(pkgPricePkr);
    if (!Number.isFinite(coinsNum) || coinsNum <= 0 || !Number.isFinite(priceNum) || priceNum <= 0) {
      onError('Enter valid positive Coin quantity and PKR price.');
      return;
    }
    setSavingPkg(true);
    const id = pkgId.trim() || `pack_${coinsNum}`;
    const res = await adminSaveCoinPackage(
      {
        id,
        coins: coinsNum,
        bonusCoins: Math.max(0, bonusNum || 0),
        pricePkr: priceNum,
        displayPrice: `PKR ${priceNum.toLocaleString()}`,
        badge: pkgBadge.trim() || undefined,
        visibility: pkgVisibility,
        isPopular: pkgPopular,
        isPromotional: pkgPromo,
        enabled: pkgEnabled,
      },
      pkgId ? `Updated coin package ${id}` : `Created coin package ${id}`
    );
    setSavingPkg(false);
    if (res.success) {
      onNotify(`Saved Coin Package ${id} (${coinsNum.toLocaleString()} Coins = PKR ${priceNum.toLocaleString()}).`);
      setPkgId('');
    } else {
      onError(res.error || 'Failed to save package.');
    }
  };

  const handleCreditVerifiedPurchase = async () => {
    const uid = buyTargetUid.trim();
    const paid = parseInt(buyPaidCoins, 10);
    const bonus = parseInt(buyBonusCoins || '0', 10);
    if (!uid || !Number.isFinite(paid) || paid <= 0 || !buyRef.trim()) {
      onError('Select/enter User UID, positive Paid Coins, and Payment Reference.');
      return;
    }
    const targetUser = userMap.get(uid);
    setCreditingBuy(true);
    const res = await adminCreditVerifiedCoinPurchase({
      targetUid: uid,
      targetName: targetUser?.fullName || uid.slice(0, 10),
      targetDisplayId: targetUser?.displayId || '',
      paidCoins: paid,
      bonusCoins: Math.max(0, bonus || 0),
      paymentMethod: buyMethod,
      paymentReference: buyRef.trim(),
      economyConfig: economy,
    });
    setCreditingBuy(false);
    if (res.success) {
      onNotify(`Credited ${paid.toLocaleString()} Paid + ${Math.max(0, bonus || 0).toLocaleString()} Bonus Coins (TX ${res.purchaseId?.slice(-6).toUpperCase()}).`);
      setBuyRef('');
    } else {
      onError(res.error || 'Failed to credit verified coin purchase.');
    }
  };

  const handleUpdateWithdrawal = async (
    req: WithdrawalRequest,
    status: WithdrawalStatus,
    objectionList: string[] = []
  ) => {
    if (status === 'objection' && objectionList.length === 0 && !wdRemarks.trim()) {
      onError('Select at least one KYC/policy objection issue or type instructions for the user.');
      return;
    }
    setProcessingWd(true);
    const res = await adminUpdateWithdrawalStatus(req, status, wdRemarks, wdPayRef, objectionList);
    setProcessingWd(false);
    if (res.success) {
      onNotify(
        status === 'paid'
          ? `Withdrawal #${req.id.slice(-6).toUpperCase()} APPROVED & PAID — Diamonds deducted and Inbox confirmation sent!`
          : status === 'objection'
            ? `Objection sent to ${req.userName}'s Inbox — Held Diamonds returned so they can complete requirements and resubmit.`
            : `Withdrawal #${req.id.slice(-6).toUpperCase()} updated to ${status.toUpperCase()}.`
      );
      setSelectedWd(null);
      setWdObjectionOpenId(null);
      setWdSelectedObjections([]);
      setWdRemarks('');
      setWdPayRef('');
    } else {
      onError(res.error || 'Failed to update withdrawal.');
    }
  };

  const handleRunQaSuite = () => {
    const report = runFinancialQaAssertions();
    setQaResults(report.results);
    if (report.allPassed) {
      onNotify('All Financial QA Assertions (Tests A–E) PASSED 100%.');
    } else {
      onError('One or more QA assertions failed — inspect results below.');
    }
  };

  const handleRunReconciliation = async () => {
    setRunningRecon(true);
    const res = await runFinancialMigrationAndReconciliation();
    setRunningRecon(false);
    if (res.success && res.report) {
      setReconReport(res.report);
      onNotify(
        `Reconciliation complete: ${res.report.usersScanned} users scanned, ${res.report.flags.length} discrepancies flagged.`
      );
    } else {
      onError(res.error || 'Reconciliation failed.');
    }
  };

  const filteredHostEarnings = useMemo(() => {
    const q = hostSearch.trim().toLowerCase();
    return hostEarnings.filter((h) => {
      if (!q) return true;
      const u = userMap.get(h.userId);
      return (
        h.userId.toLowerCase().includes(q) ||
        (u?.fullName || '').toLowerCase().includes(q) ||
        (u?.username || '').toLowerCase().includes(q) ||
        (u?.displayId || '').toLowerCase().includes(q)
      );
    });
  }, [hostEarnings, hostSearch, userMap]);

  const withdrawalComplianceMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof evaluateWithdrawalCompliance>>();
    withdrawals.forEach((w) => {
      const kycRec = kycMap.get(w.userId) || null;
      const uRec = userMap.get(w.userId) || null;
      map.set(
        w.id,
        evaluateWithdrawalCompliance(w.paymentMethod, w.paymentDetails, kycRec, {
          kycVerified: Boolean(uRec?.kycVerified),
          kycStatus: uRec?.kycStatus,
        })
      );
    });
    return map;
  }, [withdrawals, kycMap, userMap]);

  const withdrawalSessionStats = useMemo(() => {
    const totalRequestedCount = withdrawals.length;
    const totalRequestedDiamonds = withdrawals.reduce((s, w) => s + Number(w.coinsRequested || 0), 0);
    const totalRequestedPkr = roundPkr(withdrawals.reduce((s, w) => s + Number(w.finalPayablePkr || 0), 0));

    const pendingOnly = withdrawals.filter((w) => w.status === 'pending' || w.status === 'under_review');
    const remaining = withdrawals.filter(
      (w) => !['paid', 'objection', 'rejected', 'cancelled'].includes(w.status)
    );
    const approvedPaid = withdrawals.filter((w) => w.status === 'paid');
    const objectionsAndRejected = withdrawals.filter(
      (w) => w.status === 'objection' || w.status === 'rejected' || w.status === 'cancelled'
    );
    const withKycIssues = withdrawals.filter((w) => withdrawalComplianceMap.get(w.id)?.hasIssues);

    return {
      totalRequestedCount,
      totalRequestedDiamonds,
      totalRequestedPkr,
      pendingCount: pendingOnly.length,
      pendingDiamonds: pendingOnly.reduce((s, w) => s + Number(w.coinsRequested || 0), 0),
      remainingCount: remaining.length,
      remainingDiamonds: remaining.reduce((s, w) => s + Number(w.coinsRequested || 0), 0),
      remainingPkr: roundPkr(remaining.reduce((s, w) => s + Number(w.finalPayablePkr || 0), 0)),
      approvedPaidCount: approvedPaid.length,
      approvedPaidDiamonds: approvedPaid.reduce((s, w) => s + Number(w.coinsRequested || 0), 0),
      approvedPaidPkr: roundPkr(approvedPaid.reduce((s, w) => s + Number(w.finalPayablePkr || 0), 0)),
      objectionsCount: objectionsAndRejected.length,
      kycIssuesCount: withKycIssues.length,
    };
  }, [withdrawals, withdrawalComplianceMap]);

  const filteredWithdrawals = useMemo(() => {
    const q = wdSearch.trim().toLowerCase();
    return withdrawals.filter((w) => {
      if (wdFilter === 'remaining') {
        if (['paid', 'objection', 'rejected', 'cancelled'].includes(w.status)) return false;
      } else if (wdFilter === 'kyc_issues') {
        if (!withdrawalComplianceMap.get(w.id)?.hasIssues) return false;
      } else if (wdFilter !== 'all' && w.status !== wdFilter) {
        return false;
      }
      if (!q) return true;
      return (
        w.id.toLowerCase().includes(q) ||
        w.userId.toLowerCase().includes(q) ||
        w.userName.toLowerCase().includes(q) ||
        (w.userDisplayId || '').toLowerCase().includes(q) ||
        (w.paymentReference || '').toLowerCase().includes(q) ||
        (w.paymentDetails.accountNumber || '').toLowerCase().includes(q)
      );
    });
  }, [withdrawals, wdFilter, wdSearch, withdrawalComplianceMap]);

  const hostAgencies = useMemo(
    () => dualAgencies.filter((a) => a.agencyType === 'host_agency'),
    [dualAgencies]
  );

  const handleRunDryRunAudit = async () => {
    setRunningDryRun(true);
    try {
      const report = await auditEconomyResetDryRun();
      setDryRunReport(report);
      setResetLockStatus({
        alreadyExecuted: report.alreadyExecuted,
        lockRecord: report.existingLockRecord || null,
      });
      onNotify(
        `Dry-run audit complete: ${report.totalUsersScanned} users scanned (${report.usersWithNonZeroCoins} with Coins, ${report.usersWithNonZeroLevel} with Level > 0, ${report.usersWithActiveVip} with VIP).`
      );
    } catch (err: any) {
      onError(err?.message || 'Dry-run audit failed.');
    } finally {
      setRunningDryRun(false);
    }
  };

  const handleExportEconomyBackup = async () => {
    setExportingBackup(true);
    const res = await exportEconomyBackupSnapshot();
    setExportingBackup(false);
    if (res.success && res.backupId) {
      setVerifiedBackupId(res.backupId);
      setBackupFileInfo(
        `${res.fileName || res.backupId} (${res.recordCounts?.users || 0} users, ${res.recordCounts?.wallets || 0} wallets, ${res.recordCounts?.earnings || 0} earnings)`
      );
      onNotify(`Pre-reset JSON backup created and downloaded (ID: ${res.backupId}).`);
    } else {
      onError(res.error || 'Backup export failed.');
    }
  };

  const handleExecuteOneTimeReset = async () => {
    if (!isVerifiedSetToZeroAdminSession()) {
      onError('Access Restricted: Only the authorized owner admin can execute Set to Zero / Economy Reset.');
      return;
    }
    if (resetLockStatus.alreadyExecuted) {
      onError('One-time economy reset has already been completed and is permanently locked.');
      return;
    }
    if (!verifiedBackupId) {
      onError('Step 2 required: Export and download a full database backup before executing reset.');
      return;
    }
    if (resetPhraseInput.trim() !== ECONOMY_RESET_CONFIRMATION_PHRASE) {
      onError(`Type exact confirmation phrase: ${ECONOMY_RESET_CONFIRMATION_PHRASE}`);
      return;
    }
    setExecutingReset(true);
    const res = await executeOneTimeSuperAdminEconomyReset({
      confirmationPhrase: resetPhraseInput.trim(),
      backupId: verifiedBackupId,
      reason: resetReasonInput.trim() || 'Initial Lenzo Party Economy Reset v1',
    });
    setExecutingReset(false);
    if (res.success && res.report) {
      setResetLockStatus({ alreadyExecuted: true, lockRecord: res.report });
      setResetPhraseInput('');
      onNotify(
        `One-time Economy Reset completed and permanently locked! ${res.report.affectedUsersCount} users reset to Level 0 / VIP Disabled / 0 Coins. Host Diamonds & Withdrawals preserved.`
      );
    } else {
      onError(res.error || 'One-time economy reset failed.');
    }
  };

  const handleExecuteSetAllToZero = async () => {
    if (!isVerifiedSetToZeroAdminSession()) {
      onError('Access Restricted: Only the authorized owner admin can execute Set All Users to Zero.');
      return;
    }
    if (zeroPhraseInput.trim().toUpperCase() !== SET_TO_ZERO_CONFIRMATION_PHRASE) {
      onError(`Type exact confirmation phrase: ${SET_TO_ZERO_CONFIRMATION_PHRASE}`);
      return;
    }
    setExecutingZeroAll(true);
    const res = await executeAdminSetAllUsersToZero({
      confirmationPhrase: zeroPhraseInput.trim(),
      includeEarningsWallet: zeroIncludeEarnings,
      reason: zeroReasonInput.trim() || 'Super Admin Full Reset to Zero',
    });
    setExecutingZeroAll(false);
    if (res.success && res.report) {
      setLastZeroReport(res.report);
      setZeroPhraseInput('');
      onNotify(
        `Set All Users to Zero completed! ${res.report.affectedUsersCount} users reset to Level 0, Coins 0${
          res.report.includeEarningsWallet ? ', Earnings Diamonds 0' : ''
        }, VIP & Super VIP reversed. All permanent IDs & accounts preserved.`
      );
    } else {
      onError(res.error || 'Set All Users to Zero failed.');
    }
  };

  const handleZeroSingleUser = async (u: AdminUserRecord) => {
    if (!isVerifiedSetToZeroAdminSession()) {
      onError('Access Restricted: Only the authorized owner admin can execute Set to Zero.');
      return;
    }
    setZeroingSingleUid(u.uid);
    const res = await executeAdminSetSingleUserToZero({
      targetUid: u.uid,
      targetLabel: `${u.fullName || 'User'} (${u.displayId || u.uid.slice(0, 8)})`,
      includeEarningsWallet: zeroIncludeEarnings,
      reason: 'Admin Finance Audit single-user Set to Zero',
    });
    setZeroingSingleUid(null);
    if (res.success) {
      onNotify(
        `${u.fullName || 'User'} (${u.displayId || u.uid.slice(0, 8)}) reset to Level 0, Coins 0${
          zeroIncludeEarnings ? ', Earnings 0' : ''
        }, VIP & Super VIP reversed.`
      );
    } else {
      onError(res.error || 'Failed to reset user to zero.');
    }
  };

  const giftAuditStats = useMemo(() => {
    const totalCoinsSpent = giftTxs.reduce((s, g) => s + Number(g.coinAmount || 0), 0);
    const totalGiftsDelivered = giftTxs.reduce((s, g) => s + Number(g.quantity || 0), 0);
    const comboTxCount = giftTxs.filter(
      (g) => Boolean(g.isCombo) || Number(g.comboCount || 0) > 1 || Number(g.actualRoundsDelivered || 0) > 1
    ).length;
    const clampedComboCount = giftTxs.filter(
      (g) =>
        Boolean(g.comboStopped) ||
        (typeof g.requestedQuantity === 'number' &&
          typeof g.actualRoundsDelivered === 'number' &&
          g.actualRoundsDelivered < g.requestedQuantity)
    ).length;
    const totalCirculatingCoins = users.reduce((s, u) => s + Math.max(0, Number(u.coins || 0)), 0);
    const usersLevelGt0 = users.filter((u) => Number(u.level || 0) > 0).length;
    const usersVipActive = users.filter((u) => Boolean(u.isVIP) || Number(u.vipLevel || 0) > 0).length;
    return {
      totalCoinsSpent,
      totalGiftsDelivered,
      comboTxCount,
      clampedComboCount,
      failedGiftCount: failedGiftTxs.length,
      totalCirculatingCoins,
      usersLevelGt0,
      usersVipActive,
    };
  }, [giftTxs, failedGiftTxs, users]);

  const filteredAuditUsers = useMemo(() => {
    const q = userAuditSearch.trim().toLowerCase();
    return users
      .filter((u) => {
        if (!q) return true;
        return (
          u.uid.toLowerCase().includes(q) ||
          (u.fullName || '').toLowerCase().includes(q) ||
          (u.username || '').toLowerCase().includes(q) ||
          (u.displayId || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 60);
  }, [users, userAuditSearch]);

  const subTabs: Array<{ id: FinanceSubTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Analytics', icon: BarChart3 },
    ...(canAccessSetToZero
      ? [{ id: 'economy_audit' as FinanceSubTab, label: `Set to Zero & Reset (${failedGiftTxs.length})`, icon: Gift }]
      : []),
    { id: 'economy', label: 'Economy Settings', icon: Sliders },
    { id: 'packages', label: 'Coin Packages', icon: Coins },
    { id: 'hosts', label: 'Host Earnings', icon: Gem },
    { id: 'withdrawals', label: `Withdrawals (${analytics.pendingWithdrawalsCount})`, icon: Landmark },
    { id: 'agencies', label: 'Agency Comm', icon: Building2 },
    { id: 'ledger', label: 'Beans & Audit', icon: FileSpreadsheet },
  ];

  return (
    <div className="space-y-4">
      {/* Sub-Navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {subTabs.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1.5 shrink-0 border transition-all ${
                active
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                  : 'bg-[#160B2B] border-white/10 text-[#B9AECF] hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* ================================================================= */}
      {/* 1. FINANCIAL OVERVIEW ANALYTICS                                   */}
      {/* ================================================================= */}
      {subTab === 'overview' && (
        <div className="space-y-4">
          {/* Rate Summary Banner */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#1e1038] via-[#131d33] to-[#122620] border border-emerald-400/30 flex items-center justify-between flex-wrap gap-2 text-xs">
            <div className="space-y-0.5">
              <div className="text-[10px] font-black uppercase tracking-wider text-emerald-300">
                Active Economy Config v{economy.configVersion}
              </div>
              <div className="font-bold text-white">
                100k Coins = PKR {economy.coinPurchasePkrPer100k.toLocaleString()} · Split {economy.appSharePercent}% App / {economy.hostSharePercent}% Host · 100k 💎 = PKR {economy.diamondWithdrawalPkrPer100k.toLocaleString()}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {(['all', 'today', 'month'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setDateRangeFilter(r)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase ${
                    dateRangeFilter === r
                      ? 'bg-[#FFC84A] text-[#090611]'
                      : 'bg-white/10 text-[#C5B9DE] hover:text-white'
                  }`}
                >
                  {r}
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  downloadCsvReport(
                    `lenzo-financial-overview-${todayKey}.csv`,
                    ['TX_ID', 'Date', 'Sender', 'Receiver', 'Gross_Coins', 'App_Beans_40%', 'Host_Diamonds_60%', 'Host_Gross_PKR', 'Config_Ver'],
                    giftTxs.map((g) => [
                      g.id,
                      g.createdAt,
                      g.senderName,
                      g.receiverName,
                      g.coinAmount,
                      g.appBeansAmount,
                      g.hostDiamondsAmount,
                      g.hostGrossPkr,
                      g.configVersion,
                    ])
                  )
                }
                className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-black flex items-center gap-1"
              >
                <Download className="w-3 h-3" />
                CSV
              </button>
            </div>
          </div>

          {/* Three-Wallet KPI Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-2xl bg-[#160B2B] border border-amber-400/25">
              <span className="text-[10px] text-[#A59AB8] block">Total Coins Purchased</span>
              <span className="text-base font-black text-[#FFC84A] font-mono">{analytics.totalCoinsBought.toLocaleString()}</span>
              <span className="text-[10px] text-emerald-300 block font-mono">
                PKR {roundPkr(revenue.totalCoinPurchaseRevenuePkr).toLocaleString()}
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-[#160B2B] border border-rose-400/25">
              <span className="text-[10px] text-[#A59AB8] block">Total Coins Gifted</span>
              <span className="text-base font-black text-rose-300 font-mono">
                {(dateRangeFilter === 'all' ? revenue.totalGiftingCoinsProcessed : analytics.filteredGrossCoins).toLocaleString()}
              </span>
              <span className="text-[10px] text-[#B9AECF] block">{revenue.totalGiftCount.toLocaleString()} Gifts</span>
            </div>
            <div className="p-3 rounded-2xl bg-[#160B2B] border border-emerald-400/35">
              <span className="text-[10px] text-[#A59AB8] block">App Beans Revenue ({economy.appSharePercent}%)</span>
              <span className="text-base font-black text-emerald-300 font-mono">
                {(dateRangeFilter === 'all' ? revenue.totalBeansEarned : analytics.filteredBeansSum).toLocaleString()}
              </span>
              <span className="text-[10px] text-emerald-200/80 block font-mono">
                Today: {analytics.dailyBeans.toLocaleString()} · Mo: {analytics.monthlyBeans.toLocaleString()}
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-[#160B2B] border border-cyan-400/30">
              <span className="text-[10px] text-[#A59AB8] block">Host Diamonds Earned ({economy.hostSharePercent}%)</span>
              <span className="text-base font-black text-cyan-300 font-mono">
                {analytics.totalHostDiamondsEarned.toLocaleString()}
              </span>
              <span className="text-[10px] text-cyan-200/80 block">
                {analytics.activeHostsCount} Active Hosts
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-[#160B2B] border border-white/10">
              <span className="text-[10px] text-[#A59AB8] block">Diamonds Withdrawn</span>
              <span className="text-base font-black text-white font-mono">
                {analytics.totalHostDiamondsWithdrawn.toLocaleString()}
              </span>
              <span className="text-[10px] text-emerald-400 block font-mono">
                Paid PKR {roundPkr(revenue.totalWithdrawalsPaidPkr).toLocaleString()}
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-[#160B2B] border border-amber-400/30">
              <span className="text-[10px] text-[#A59AB8] block">Pending Withdrawals</span>
              <span className="text-base font-black text-amber-300 font-mono">
                PKR {analytics.pendingWithdrawalsPkr.toLocaleString()}
              </span>
              <span className="text-[10px] text-[#B9AECF] block">
                {analytics.pendingWithdrawalsCount} req · {analytics.pendingWithdrawalsDiamonds.toLocaleString()} 💎
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-[#160B2B] border border-purple-400/30">
              <span className="text-[10px] text-[#A59AB8] block">Agency Commissions</span>
              <span className="text-base font-black text-purple-300 font-mono">
                PKR {analytics.totalAgencyCommissionAccruedPkr.toLocaleString()}
              </span>
              <span className="text-[10px] text-[#B9AECF] block">{agencyCommissions.length} Records</span>
            </div>
            <div className="p-3 rounded-2xl bg-[#160B2B] border border-white/10">
              <span className="text-[10px] text-[#A59AB8] block">Tracked Bonus Coins</span>
              <span className="text-base font-black text-amber-200 font-mono">
                {revenue.totalBonusCoinsIssued.toLocaleString()}
              </span>
              <span className="text-[10px] text-[#B9AECF] block">Separate from Paid Coins</span>
            </div>
          </div>

          {/* Top Earning Hosts + Recent Gift Transactions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-2xl bg-[#160B2B] border border-white/10 space-y-2.5">
              <h4 className="text-xs font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5" /> Top Earning Hosts (Real-Time)
              </h4>
              {hostEarnings.slice(0, 6).length === 0 ? (
                <p className="text-xs text-[#A59AB8] py-4 text-center">No host diamond earnings recorded yet.</p>
              ) : (
                hostEarnings.slice(0, 6).map((h, idx) => {
                  const u = userMap.get(h.userId);
                  return (
                    <div
                      key={h.userId}
                      className="flex items-center justify-between text-xs p-2 rounded-xl bg-white/[0.03] border border-white/5"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">
                          #{idx + 1} {u?.fullName || h.userId.slice(0, 10)}{' '}
                          <span className="text-[10px] text-[#A59AB8] font-mono">{u?.displayId || ''}</span>
                        </div>
                        <div className="text-[10px] text-[#A59AB8]">
                          Available: 💎 {h.availableEarningsCoins.toLocaleString()} · Withdrawn: 💎 {h.totalWithdrawnCoins.toLocaleString()}
                        </div>
                      </div>
                      <div className="text-right shrink-0 ml-2">
                        <div className="font-mono font-black text-cyan-300">
                          💎 {(h.totalEarnedDiamonds || 0).toLocaleString()}
                        </div>
                        <div className="text-[10px] text-emerald-400 font-mono">
                          PKR {roundPkr((h.totalEarnedDiamonds || 0) * economy.diamondWithdrawalPkrPerDiamond).toLocaleString()}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-3.5 rounded-2xl bg-[#160B2B] border border-white/10 space-y-2.5">
              <h4 className="text-xs font-black uppercase tracking-wider text-[#FFC84A]">
                Recent Live Gift Splits ({giftTxs.length})
              </h4>
              {giftTxs.slice(0, 6).length === 0 ? (
                <p className="text-xs text-[#A59AB8] py-4 text-center">No gifts recorded in gift_transactions yet.</p>
              ) : (
                giftTxs.slice(0, 6).map((g) => (
                  <div
                    key={g.id}
                    className="p-2 rounded-xl bg-white/[0.03] border border-white/5 text-[11px] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate">
                        {g.senderName} → {g.receiverName} ({g.quantity}x {g.giftName})
                      </div>
                      <div className="text-[10px] text-[#A59AB8] font-mono">
                        Coins: {g.coinAmount.toLocaleString()} · App: {g.appBeansAmount.toLocaleString()} Beans · Host: {g.hostDiamondsAmount.toLocaleString()} 💎
                      </div>
                    </div>
                    <span className="text-[10px] font-mono text-emerald-300 shrink-0">
                      PKR {g.hostGrossPkr.toLocaleString()}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 2. ECONOMY SETTINGS (ALL 12 PARAMETERS + QA SUITE)                */}
      {/* ================================================================= */}
      {subTab === 'economy' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-[#160B2B] border border-[#FFC84A]/30 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h3 className="text-sm font-black text-white">
                  LENZO PARTY ADMIN → FINANCIAL MANAGEMENT → ECONOMY SETTINGS
                </h3>
                <p className="text-[11px] text-[#B9AECF]">
                  Config v{economy.configVersion} · Updates apply strictly to new transactions and are immutably audited.
                </p>
              </div>
              <button
                type="button"
                onClick={handleRunQaSuite}
                className="px-3 py-1.5 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-[11px] font-black flex items-center gap-1.5"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Run QA Tests A–E
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="text-[11px] font-bold text-[#C5B9DE]">1. Coin Purchase Rate (PKR / 100k Coins)</label>
                <input
                  type="number"
                  value={cfgPurchase100k}
                  onChange={(e) => setCfgPurchase100k(e.target.value)}
                  className="mt-1 w-full bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
                />
                <span className="text-[10px] text-[#A59AB8]">Default: PKR 3,000 / 100,000 Coins</span>
              </div>

              <div>
                <label className="text-[11px] font-bold text-[#C5B9DE]">2. App Revenue Share (%)</label>
                <input
                  type="number"
                  value={cfgAppShare}
                  onChange={(e) => {
                    setCfgAppShare(e.target.value);
                    const n = Number(e.target.value);
                    if (Number.isFinite(n) && n >= 0 && n <= 100) setCfgHostShare(String(100 - n));
                  }}
                  className="mt-1 w-full bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
                />
                <span className="text-[10px] text-[#A59AB8]">Default: 40% (App Beans Ledger)</span>
              </div>

              <div>
                <label className="text-[11px] font-bold text-[#C5B9DE]">3. Host Revenue Share (%)</label>
                <input
                  type="number"
                  value={cfgHostShare}
                  onChange={(e) => setCfgHostShare(e.target.value)}
                  className="mt-1 w-full bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
                />
                <span className="text-[10px] text-[#A59AB8]">Must satisfy App % + Host % = 100%</span>
              </div>

              <div>
                <label className="text-[11px] font-bold text-[#C5B9DE]">4. Diamond Conversion Ratio</label>
                <input
                  type="number"
                  step="0.01"
                  value={cfgDiamondRatio}
                  onChange={(e) => setCfgDiamondRatio(e.target.value)}
                  className="mt-1 w-full bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
                />
                <span className="text-[10px] text-[#A59AB8]">Default: 1.0 (100k Coins → 60k 💎)</span>
              </div>

              <div>
                <label className="text-[11px] font-bold text-[#C5B9DE]">5. Diamond Withdrawal Rate (PKR / 100k 💎)</label>
                <input
                  type="number"
                  value={cfgWithdraw100k}
                  onChange={(e) => setCfgWithdraw100k(e.target.value)}
                  className="mt-1 w-full bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
                />
                <span className="text-[10px] text-[#A59AB8]">Default: PKR 2,600 / 100,000 Diamonds</span>
              </div>

              <div>
                <label className="text-[11px] font-bold text-[#C5B9DE]">6. Minimum Withdrawal (Diamonds)</label>
                <input
                  type="number"
                  value={cfgMinWd}
                  onChange={(e) => setCfgMinWd(e.target.value)}
                  className="mt-1 w-full bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-[#C5B9DE]">7. Maximum Withdrawal (Diamonds)</label>
                <input
                  type="number"
                  value={cfgMaxWd}
                  onChange={(e) => setCfgMaxWd(e.target.value)}
                  className="mt-1 w-full bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-[#C5B9DE]">8. Default Agency Commission (%)</label>
                <input
                  type="number"
                  step="0.5"
                  value={cfgAgencyComm}
                  onChange={(e) => setCfgAgencyComm(e.target.value)}
                  className="mt-1 w-full bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
                />
                <span className="text-[10px] text-[#A59AB8]">Independent from 40/60 split (agency hosts only)</span>
              </div>

              <div>
                <label className="text-[11px] font-bold text-[#C5B9DE]">9. Withdrawal Processing Fee (%)</label>
                <input
                  type="number"
                  step="0.5"
                  value={cfgFeePct}
                  onChange={(e) => setCfgFeePct(e.target.value)}
                  className="mt-1 w-full bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
                />
                <span className="text-[10px] text-[#A59AB8]">0% = exact PKR 2,600 payable per 100k 💎</span>
              </div>

              <div>
                <label className="text-[11px] font-bold text-[#C5B9DE]">10. Max Promotional Bonus Coins (%)</label>
                <input
                  type="number"
                  value={cfgMaxBonusPct}
                  onChange={(e) => setCfgMaxBonusPct(e.target.value)}
                  className="mt-1 w-full bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
                />
              </div>

              <div className="flex items-center gap-2 pt-5">
                <input
                  id="bonusEnabledToggle"
                  type="checkbox"
                  checked={cfgBonusEnabled}
                  onChange={(e) => setCfgBonusEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#FFC84A]"
                />
                <label htmlFor="bonusEnabledToggle" className="text-xs font-bold text-white">
                  11. Enable Tracked Bonus Coins
                </label>
              </div>

              <div>
                <label className="text-[11px] font-bold text-[#C5B9DE]">12. Enabled Payout Methods</label>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {(['bank_transfer', 'easypaisa', 'jazzcash', 'cash_pickup'] as const).map((m) => {
                    const active = cfgMethods.includes(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() =>
                          setCfgMethods((prev) =>
                            prev.includes(m) ? (prev.length > 1 ? prev.filter((x) => x !== m) : prev) : [...prev, m]
                          )
                        }
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${
                          active
                            ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                            : 'bg-white/5 border-white/10 text-[#A59AB8]'
                        }`}
                      >
                        {m.replace('_', ' ')}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Live Impact Preview */}
            {!draftEconomyPreview.valid ? (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200 font-bold">
                Validation Error: {draftEconomyPreview.error}
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/30 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-[10px] font-black uppercase text-emerald-300 block">
                    Live Impact: 100,000 Gifted Coins
                  </span>
                  <div className="text-white font-mono">
                    App: {draftEconomyPreview.gift100k?.appBeansAmount.toLocaleString()} Beans · Host: {draftEconomyPreview.gift100k?.hostDiamondsAmount.toLocaleString()} 💎 (PKR {draftEconomyPreview.gift100k?.hostGrossPkrValue.toLocaleString()})
                  </div>
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase text-cyan-300 block">
                    Live Impact: 100,000 Diamonds Withdrawal
                  </span>
                  <div className="text-white font-mono">
                    Independent: PKR {draftEconomyPreview.wd100k?.netPayablePkr.toLocaleString()} · Agency Host: PKR {draftEconomyPreview.wd100kAgency?.netPayablePkr.toLocaleString()}
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={cfgReason}
                onChange={(e) => setCfgReason(e.target.value)}
                placeholder="Required Audit Reason (e.g. Verified official launch economy rates)"
                className="flex-1 bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2.5 text-xs text-white"
              />
              <button
                type="button"
                disabled={savingCfg || !draftEconomyPreview.valid}
                onClick={handleSaveEconomy}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FFC84A] to-[#F59E0B] text-[#090611] text-xs font-black disabled:opacity-50"
              >
                {savingCfg ? 'Saving...' : 'Save Economy Settings'}
              </button>
            </div>
          </div>

          {/* QA Verification Report */}
          {qaResults && (
            <div className="p-4 rounded-2xl bg-[#160B2B] border border-cyan-400/30 space-y-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-cyan-300">
                Production Financial QA Assertions (Tests A–E)
              </h4>
              {qaResults.map((r) => (
                <div
                  key={r.testId}
                  className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                    r.passed
                      ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-100'
                      : 'bg-rose-500/15 border-rose-400/40 text-rose-100'
                  }`}
                >
                  <div>
                    <div className="font-black">{r.testId}: {r.name}</div>
                    <div className="text-[11px] font-mono opacity-85">Actual: {r.actual}</div>
                  </div>
                  <span className="font-black text-[10px] uppercase px-2 py-0.5 rounded-md bg-black/30">
                    {r.passed ? 'PASS' : 'FAIL'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* 3. COIN PACKAGES & VERIFIED PURCHASE CREDITING                    */}
      {/* ================================================================= */}
      {subTab === 'packages' && (
        <div className="space-y-4">
          {/* Verified Coin Purchase Credit Tool */}
          <div className="p-4 rounded-2xl bg-[#160B2B] border border-emerald-400/30 space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <Wallet className="w-4 h-4" /> Credit Verified Coin Purchase (Tracks Paid vs Bonus Coins Separately)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <select
                value={buyTargetUid}
                onChange={(e) => setBuyTargetUid(e.target.value)}
                className="bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white"
              >
                <option value="">Select Verified Buyer Account...</option>
                {users.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.fullName} ({u.displayId || u.uid.slice(0, 8)}) — {u.coins.toLocaleString()} 🪙
                  </option>
                ))}
              </select>
              <input
                type="number"
                value={buyPaidCoins}
                onChange={(e) => setBuyPaidCoins(e.target.value)}
                placeholder="Paid Coins (e.g. 100000)"
                className="bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
              />
              <input
                type="number"
                value={buyBonusCoins}
                onChange={(e) => setBuyBonusCoins(e.target.value)}
                placeholder="Bonus Coins (Tracked Separately)"
                className="bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
              />
              <input
                type="text"
                value={buyMethod}
                onChange={(e) => setBuyMethod(e.target.value)}
                placeholder="Payment Method (Bank / EasyPaisa / JazzCash)"
                className="bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white"
              />
              <input
                type="text"
                value={buyRef}
                onChange={(e) => setBuyRef(e.target.value)}
                placeholder="Verified Payment Reference / Slip ID *"
                className="bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
              />
              <button
                type="button"
                disabled={creditingBuy}
                onClick={handleCreditVerifiedPurchase}
                className="py-2 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-[#041B10] font-black text-xs disabled:opacity-50"
              >
                {creditingBuy
                  ? 'Crediting...'
                  : `Credit (PKR ${calculateCoinPurchasePricePkr(Number(buyPaidCoins || 0), economy).pricePkr.toLocaleString()})`}
              </button>
            </div>
          </div>

          {/* Coin Package CRUD */}
          <div className="p-4 rounded-2xl bg-[#160B2B] border border-white/10 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-[#FFC84A]">
                Coin Package Catalog ({packages.length})
              </h4>
              <button
                type="button"
                onClick={async () => {
                  const res = await adminSeedOfficialCoinPackages();
                  if (res.success) onNotify('Official 100k = PKR 3,000 coin packages synced to Firestore.');
                  else onError(res.error || 'Failed to sync packages.');
                }}
                className="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-black"
              >
                Sync Official 100k = PKR 3,000 Packs
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <input
                type="number"
                value={pkgCoins}
                onChange={(e) => {
                  setPkgCoins(e.target.value);
                  const calc = calculateCoinPurchasePricePkr(Number(e.target.value || 0), economy);
                  setPkgPricePkr(String(calc.pricePkr));
                }}
                placeholder="Paid Coins"
                className="bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
              />
              <input
                type="number"
                value={pkgBonus}
                onChange={(e) => setPkgBonus(e.target.value)}
                placeholder="Bonus Coins"
                className="bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
              />
              <input
                type="number"
                value={pkgPricePkr}
                onChange={(e) => setPkgPricePkr(e.target.value)}
                placeholder="Price PKR"
                className="bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
              />
              <input
                type="text"
                value={pkgBadge}
                onChange={(e) => setPkgBadge(e.target.value)}
                placeholder="Promo Badge"
                className="bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white"
              />
              <select
                value={pkgVisibility}
                onChange={(e) => setPkgVisibility(e.target.value as any)}
                className="bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white"
              >
                <option value="public">Public</option>
                <option value="vip_only">VIP Only</option>
                <option value="hidden">Hidden</option>
              </select>
              <label className="flex items-center gap-1.5 text-white px-2">
                <input type="checkbox" checked={pkgPopular} onChange={(e) => setPkgPopular(e.target.checked)} />
                Popular
              </label>
              <label className="flex items-center gap-1.5 text-white px-2">
                <input type="checkbox" checked={pkgEnabled} onChange={(e) => setPkgEnabled(e.target.checked)} />
                Active
              </label>
              <button
                type="button"
                disabled={savingPkg}
                onClick={handleSavePkg}
                className="py-2 px-3 rounded-xl bg-[#FFC84A] text-[#090611] font-black flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                {pkgId ? 'Update Pack' : 'Save Pack'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2">
              {packages.map((p) => (
                <div
                  key={p.id}
                  className="p-3 rounded-2xl bg-[#0F071E] border border-white/10 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-black text-[#FFC84A] font-mono">
                      🪙 {p.coins.toLocaleString()} {p.bonusCoins > 0 ? `(+${p.bonusCoins.toLocaleString()} bonus)` : ''}
                    </div>
                    <div className="font-bold text-white font-mono">
                      PKR {p.pricePkr.toLocaleString()} · <span className="text-[10px] text-[#A59AB8]">{p.enabled ? 'ACTIVE' : 'DISABLED'}</span>
                    </div>
                    <div className="text-[10px] text-emerald-300 font-mono">
                      Sales: {p.purchaseCount || 0} · Rev: PKR {(p.totalRevenuePkr || 0).toLocaleString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setPkgId(p.id);
                        setPkgCoins(String(p.coins));
                        setPkgBonus(String(p.bonusCoins || 0));
                        setPkgPricePkr(String(p.pricePkr));
                        setPkgBadge(p.badge || '');
                        setPkgVisibility(p.visibility || 'public');
                        setPkgPopular(Boolean(p.isPopular));
                        setPkgPromo(Boolean(p.isPromotional));
                        setPkgEnabled(p.enabled);
                      }}
                      className="p-1.5 rounded-lg bg-white/10 text-white hover:bg-white/20"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await adminDeleteCoinPackage(p.id, 'Removed package from Admin Catalog');
                        if (res.success) onNotify(`Deleted ${p.id}`);
                        else onError(res.error || 'Delete failed');
                      }}
                      className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500/30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Verified Purchase History */}
          <div className="p-4 rounded-2xl bg-[#160B2B] border border-white/10 space-y-2">
            <h4 className="text-xs font-black uppercase tracking-wider text-white">
              Verified Coin Purchases ({coinPurchases.length})
            </h4>
            {coinPurchases.slice(0, 15).map((cp) => (
              <div
                key={cp.id}
                className="p-2.5 rounded-xl bg-white/[0.03] border border-white/5 flex items-center justify-between text-xs"
              >
                <div>
                  <div className="font-bold text-white">
                    {cp.userName} · +{cp.paidCoins.toLocaleString()} Paid
                    {cp.bonusCoins > 0 ? ` + ${cp.bonusCoins.toLocaleString()} Bonus` : ''} 🪙
                  </div>
                  <div className="text-[10px] text-[#A59AB8] font-mono">
                    Ref: {cp.paymentReference} · By: {cp.verifiedBy} · {cp.createdAt.slice(0, 16)}
                  </div>
                </div>
                <span className="font-mono font-black text-emerald-400">PKR {cp.amountPkr.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 4. HOST DIAMOND EARNINGS MANAGEMENT                               */}
      {/* ================================================================= */}
      {subTab === 'hosts' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-[#A59AB8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={hostSearch}
                onChange={(e) => setHostSearch(e.target.value)}
                placeholder="Search host by Name, Username, Lenzo ID, or UID..."
                className="w-full bg-[#160B2B] border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs text-white"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                downloadCsvReport(
                  `lenzo-host-earnings-${todayKey}.csv`,
                  ['UID', 'Name', 'DisplayID', 'Available_Diamonds', 'Pending_Diamonds', 'Withdrawn_Diamonds', 'Total_Earned', 'Daily', 'Monthly', 'Est_Available_PKR'],
                  filteredHostEarnings.map((h) => {
                    const u = userMap.get(h.userId);
                    return [
                      h.userId,
                      u?.fullName || '',
                      u?.displayId || '',
                      h.availableEarningsCoins,
                      h.pendingWithdrawalCoins,
                      h.totalWithdrawnCoins,
                      h.totalEarnedDiamonds || 0,
                      h.dailyEarnedDiamonds || 0,
                      h.monthlyEarnedDiamonds || 0,
                      roundPkr(h.availableEarningsCoins * economy.diamondWithdrawalPkrPerDiamond),
                    ];
                  })
                )
              }
              className="px-3 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-black flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Export Host Report
            </button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#160B2B]">
            <table className="w-full text-left text-xs">
              <thead className="bg-white/[0.06] text-[10px] uppercase tracking-wider text-[#C5B9DE]">
                <tr>
                  <th className="py-2.5 px-3">Host</th>
                  <th className="py-2.5 px-3">Available 💎</th>
                  <th className="py-2.5 px-3">Pending 💎</th>
                  <th className="py-2.5 px-3">Withdrawn 💎</th>
                  <th className="py-2.5 px-3">Today / Month</th>
                  <th className="py-2.5 px-3">Payout Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filteredHostEarnings.map((h) => {
                  const u = userMap.get(h.userId);
                  return (
                    <tr key={h.userId} className="hover:bg-white/[0.03]">
                      <td className="py-2 px-3">
                        <div className="font-bold text-white">{u?.fullName || h.userId.slice(0, 10)}</div>
                        <div className="text-[10px] text-[#A59AB8] font-mono">
                          {u?.username || ''} · ID: {u?.displayId || h.userId.slice(0, 8)}
                        </div>
                      </td>
                      <td className="py-2 px-3 font-mono font-bold text-cyan-300">
                        {h.availableEarningsCoins.toLocaleString()}
                      </td>
                      <td className="py-2 px-3 font-mono text-amber-300">
                        {h.pendingWithdrawalCoins.toLocaleString()}
                      </td>
                      <td className="py-2 px-3 font-mono text-emerald-400">
                        {h.totalWithdrawnCoins.toLocaleString()}
                      </td>
                      <td className="py-2 px-3 font-mono text-white">
                        {(h.dailyEarnedDiamonds || 0).toLocaleString()} / {(h.monthlyEarnedDiamonds || 0).toLocaleString()}
                      </td>
                      <td className="py-2 px-3 font-mono font-bold text-emerald-300">
                        PKR {roundPkr(h.availableEarningsCoins * economy.diamondWithdrawalPkrPerDiamond).toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 5. WITHDRAWAL MANAGEMENT (SESSION STATS + LIVE KYC + OBJECTIONS)  */}
      {/* ================================================================= */}
      {subTab === 'withdrawals' && (
        <div className="space-y-4">
          {/* 5-Card Withdrawal Session Summary Strip */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
            <div className="p-3 rounded-2xl bg-[#160B2B] border border-white/10">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#A59AB8]">
                Total Requested
              </div>
              <div className="text-xl font-black text-white font-mono tabular-nums mt-0.5">
                {withdrawalSessionStats.totalRequestedCount}
              </div>
              <div className="text-[10px] text-cyan-300 font-mono truncate">
                💎 {withdrawalSessionStats.totalRequestedDiamonds.toLocaleString()} · PKR {withdrawalSessionStats.totalRequestedPkr.toLocaleString()}
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-[#160B2B] border border-amber-400/30">
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                Pending Queue
              </div>
              <div className="text-xl font-black text-amber-300 font-mono tabular-nums mt-0.5">
                {withdrawalSessionStats.pendingCount}
              </div>
              <div className="text-[10px] text-amber-200/80 font-mono truncate">
                💎 {withdrawalSessionStats.pendingDiamonds.toLocaleString()} Held
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-[#160B2B] border border-purple-400/35">
              <div className="text-[10px] font-bold uppercase tracking-wider text-purple-300">
                Remaining Requests
              </div>
              <div className="text-xl font-black text-purple-200 font-mono tabular-nums mt-0.5">
                {withdrawalSessionStats.remainingCount}
              </div>
              <div className="text-[10px] text-purple-200/80 font-mono truncate">
                PKR {withdrawalSessionStats.remainingPkr.toLocaleString()} Actionable
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-[#160B2B] border border-emerald-500/35">
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                Approved & Paid
              </div>
              <div className="text-xl font-black text-emerald-400 font-mono tabular-nums mt-0.5">
                {withdrawalSessionStats.approvedPaidCount}
              </div>
              <div className="text-[10px] text-emerald-200/85 font-mono truncate">
                💎 {withdrawalSessionStats.approvedPaidDiamonds.toLocaleString()} · PKR {withdrawalSessionStats.approvedPaidPkr.toLocaleString()}
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-[#160B2B] border border-rose-500/35 col-span-2 md:col-span-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-rose-300">
                KYC Errors / Objections
              </div>
              <div className="text-xl font-black text-rose-300 font-mono tabular-nums mt-0.5">
                {withdrawalSessionStats.kycIssuesCount} / {withdrawalSessionStats.objectionsCount}
              </div>
              <div className="text-[10px] text-rose-200/80 truncate">
                {withdrawalSessionStats.kycIssuesCount} with KYC errors · {withdrawalSessionStats.objectionsCount} returned
              </div>
            </div>
          </div>

          {/* Quick Filter Bar */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { id: 'all', label: `All Requested (${withdrawalSessionStats.totalRequestedCount})` },
              { id: 'remaining', label: `Remaining (${withdrawalSessionStats.remainingCount})` },
              { id: 'pending', label: `Pending (${withdrawalSessionStats.pendingCount})` },
              { id: 'paid', label: `Approved / Paid (${withdrawalSessionStats.approvedPaidCount})` },
              { id: 'objection', label: `Objections (${withdrawals.filter((w) => w.status === 'objection').length})` },
              { id: 'kyc_issues', label: `KYC / Policy Errors (${withdrawalSessionStats.kycIssuesCount})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setWdFilter(tab.id as any)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-black transition-all ${
                  wdFilter === tab.id
                    ? 'bg-[#FFC84A] text-[#090611]'
                    : 'bg-[#160B2B] border border-white/10 text-[#C5B8DF] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <input
              type="text"
              value={wdSearch}
              onChange={(e) => setWdSearch(e.target.value)}
              placeholder="Search withdrawal ID, host name, account number, ref..."
              className="flex-1 min-w-[180px] bg-[#160B2B] border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
            />
            <select
              value={wdFilter}
              onChange={(e) => setWdFilter(e.target.value as any)}
              className="bg-[#160B2B] border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
            >
              <option value="all">All Statuses ({withdrawals.length})</option>
              <option value="remaining">REMAINING ({withdrawalSessionStats.remainingCount})</option>
              <option value="kyc_issues">KYC / POLICY ERRORS ({withdrawalSessionStats.kycIssuesCount})</option>
              {WITHDRAWAL_STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st.replace('_', ' ').toUpperCase()}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() =>
                downloadCsvReport(
                  `lenzo-withdrawals-${todayKey}.csv`,
                  [
                    'Withdrawal_ID',
                    'Host',
                    'Display_ID',
                    'Diamonds',
                    'Gross_PKR',
                    'Agency_Comm_PKR',
                    'Fee_PKR',
                    'Net_Payable_PKR',
                    'Method',
                    'Account_Title',
                    'Account_Number',
                    'KYC_Status',
                    'KYC_Errors',
                    'Status',
                    'Payment_Ref',
                  ],
                  filteredWithdrawals.map((w) => {
                    const comp = withdrawalComplianceMap.get(w.id);
                    return [
                      w.id,
                      w.userName,
                      w.userDisplayId || '',
                      w.coinsRequested,
                      w.grossAmountPkr,
                      w.agencyCommissionPkr || 0,
                      w.feeAmountPkr || 0,
                      w.finalPayablePkr,
                      w.paymentDetails.bankOrProviderName,
                      w.paymentDetails.accountTitle,
                      w.paymentDetails.accountNumber,
                      comp?.kycStatus || w.kycStatusAtSubmit || 'none',
                      (comp?.issues || w.complianceIssues || []).join(' | '),
                      w.status,
                      w.paymentReference || '',
                    ];
                  })
                )
              }
              className="px-3 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-black flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </button>
          </div>

          <div className="space-y-3">
            {filteredWithdrawals.length === 0 ? (
              <div className="p-8 text-center rounded-2xl bg-[#160B2B] border border-white/10 text-xs text-[#A59AB8]">
                No withdrawal requests match the current filter.
              </div>
            ) : (
              filteredWithdrawals.map((w) => {
                const isFinal = ['paid', 'objection', 'rejected', 'cancelled'].includes(w.status);
                const isOpen = selectedWd?.id === w.id;
                const isObjectionOpen = wdObjectionOpenId === w.id;
                const compliance = withdrawalComplianceMap.get(w.id);
                const kycRec = kycMap.get(w.userId);
                return (
                  <div
                    key={w.id}
                    className={`p-4 rounded-2xl bg-[#160B2B] border space-y-2.5 text-xs ${
                      compliance?.hasIssues && !isFinal
                        ? 'border-rose-500/45'
                        : w.status === 'paid'
                          ? 'border-emerald-500/30'
                          : w.status === 'objection'
                            ? 'border-amber-400/40'
                            : 'border-white/10'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div className="space-y-0.5">
                        <div className="font-black text-white flex items-center gap-2 flex-wrap">
                          <span>{w.userName}</span>
                          {w.userDisplayId && (
                            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-cyan-200">
                              ID: {w.userDisplayId}
                            </span>
                          )}
                          <span className="font-mono text-[10px] text-[#A59AB8]">
                            #{w.id.slice(-8).toUpperCase()}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#B9AECF]">
                          {w.paymentDetails.bankOrProviderName} · <strong>{w.paymentDetails.accountTitle}</strong> ·{' '}
                          <span className="font-mono text-white">{w.paymentDetails.accountNumber}</span>
                          {w.paymentDetails.phoneNumber ? ` · 📞 ${w.paymentDetails.phoneNumber}` : ''}
                        </div>
                        <div className="text-[10px] text-[#A59AB8] font-mono">
                          💎 {w.coinsRequested.toLocaleString()} → Gross PKR {w.grossAmountPkr.toLocaleString()}
                          {' '}− Agency PKR {(w.agencyCommissionPkr || 0).toLocaleString()}
                          {' '}− Fee PKR {(w.feeAmountPkr || 0).toLocaleString()}
                          {' '}= <strong className="text-emerald-400">Net PKR {w.finalPayablePkr.toLocaleString()}</strong>
                        </div>
                        <div className="text-[10px] text-[#8E83B0]">Requested: {w.requestedAt}</div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                            w.status === 'paid'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : w.status === 'objection'
                                ? 'bg-amber-500/25 text-amber-200 border border-amber-400/40'
                                : w.status === 'rejected' || w.status === 'cancelled'
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : 'bg-cyan-500/20 text-cyan-200'
                          }`}
                        >
                          {w.status === 'paid'
                            ? 'Approved & Paid'
                            : w.status === 'objection'
                              ? 'Objection Sent'
                              : w.status.replace('_', ' ')}
                        </span>
                        {!isFinal && (
                          <button
                            type="button"
                            onClick={() => {
                              if (isOpen) {
                                setSelectedWd(null);
                                setWdObjectionOpenId(null);
                              } else {
                                setSelectedWd(w);
                                setWdObjectionOpenId(null);
                                setWdRemarks(w.adminRemarks || '');
                                setWdPayRef(w.paymentReference || '');
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#FFC84A] text-[#090611] text-[10px] font-black"
                          >
                            {isOpen ? 'Close' : 'Review / Action'}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Live KYC & Policy Compliance Diagnostics */}
                    {compliance && (
                      <div
                        className={`p-2.5 rounded-xl border text-[11px] space-y-1 ${
                          compliance.hasIssues
                            ? 'bg-rose-950/30 border-rose-500/35 text-rose-100'
                            : 'bg-emerald-950/25 border-emerald-500/30 text-emerald-100'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="font-black flex items-center gap-1.5">
                            {compliance.hasIssues ? (
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                            ) : (
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            )}
                            <span>
                              {compliance.hasIssues
                                ? `KYC / Policy Issues Detected (${compliance.issues.length})`
                                : 'KYC Verified & Payout Account Matched ✅'}
                            </span>
                          </span>
                          <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-black/30">
                            KYC: {compliance.kycStatus}
                          </span>
                        </div>
                        {kycRec && (
                          <div className="text-[10px] text-white/80 font-mono">
                            KYC Profile: {kycRec.fullName} · Acc: {kycRec.accountNumber} · Phone: {kycRec.phoneNumber}
                          </div>
                        )}
                        {compliance.hasIssues && (
                          <ul className="list-disc pl-4 space-y-0.5 text-[10px] text-rose-200">
                            {compliance.issues.map((issue, idx) => (
                              <li key={idx}>{issue}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}

                    {/* Already Sent Objection Record */}
                    {w.status === 'objection' && (
                      <div className="p-2.5 rounded-xl bg-amber-950/30 border border-amber-400/35 space-y-1 text-[11px] text-amber-100">
                        <div className="font-black text-amber-300">
                          Objection Sent to User Inbox (Diamonds Returned)
                        </div>
                        {(w.objectionIssues || []).length > 0 && (
                          <ul className="list-disc pl-4 text-[10px] text-amber-100/90 space-y-0.5">
                            {(w.objectionIssues || []).map((item, idx) => (
                              <li key={idx}>{item}</li>
                            ))}
                          </ul>
                        )}
                        {(w.objectionMessage || w.adminRemarks) && (
                          <div className="text-[10px] text-white/85">
                            Note: {w.objectionMessage || w.adminRemarks}
                          </div>
                        )}
                      </div>
                    )}

                    {w.paymentReference && (
                      <div className="text-[10px] font-mono text-cyan-300">
                        Payment Ref: {w.paymentReference} {w.processedByAdmin ? `· Processed by ${w.processedByAdmin}` : ''}
                      </div>
                    )}

                    {isOpen && !isFinal && (
                      <div className="pt-2.5 border-t border-white/10 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={wdPayRef}
                            onChange={(e) => setWdPayRef(e.target.value)}
                            placeholder="Bank UTR / EasyPaisa / JazzCash TX ID (for Approval)"
                            className="bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
                          />
                          <input
                            type="text"
                            value={wdRemarks}
                            onChange={(e) => setWdRemarks(e.target.value)}
                            placeholder="Admin message / payout note / objection instructions"
                            className="bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white"
                          />
                        </div>

                        {/* Primary Decision Buttons */}
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={processingWd}
                            onClick={() => handleUpdateWithdrawal(w, 'paid')}
                            className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#041B10] text-[11px] font-black flex items-center gap-1.5 disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve & Cut Diamonds (Paid + Inbox DM)</span>
                          </button>

                          <button
                            type="button"
                            disabled={processingWd}
                            onClick={() => {
                              if (isObjectionOpen) {
                                setWdObjectionOpenId(null);
                              } else {
                                setWdObjectionOpenId(w.id);
                                setWdSelectedObjections(
                                  compliance && compliance.issues.length > 0 ? [...compliance.issues] : []
                                );
                              }
                            }}
                            className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-[11px] font-black flex items-center gap-1.5"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>{isObjectionOpen ? 'Hide Objection Builder' : 'Raise Objection (Return 💎 + Inbox)'}</span>
                          </button>

                          {(['under_review', 'processing', 'rejected'] as WithdrawalStatus[]).map((st) => (
                            <button
                              key={st}
                              type="button"
                              disabled={processingWd}
                              onClick={() => handleUpdateWithdrawal(w, st)}
                              className={`px-3 py-2 rounded-xl text-[10px] font-black uppercase disabled:opacity-50 ${
                                st === 'rejected'
                                  ? 'bg-rose-500/20 text-rose-200 border border-rose-400/40'
                                  : 'bg-white/10 text-white hover:bg-white/20'
                              }`}
                            >
                              {st === 'rejected' ? 'Reject (Refund 💎)' : `Mark ${st.replace('_', ' ')}`}
                            </button>
                          ))}
                        </div>

                        {/* Admin Objection Checklist Panel */}
                        {isObjectionOpen && (
                          <div className="p-3.5 rounded-2xl bg-[#100620] border border-amber-400/45 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-black text-amber-300">
                                Select Objections to Send to {w.userName}&apos;s Inbox
                              </span>
                              <span className="text-[10px] text-amber-200/80">
                                Held 💎 {w.coinsRequested.toLocaleString()} will be returned for resubmission
                              </span>
                            </div>

                            <div className="space-y-1.5">
                              {Array.from(
                                new Set([...(compliance?.issues || []), ...WITHDRAWAL_OBJECTION_PRESETS])
                              ).map((preset, idx) => {
                                const checked = wdSelectedObjections.includes(preset);
                                return (
                                  <label
                                    key={idx}
                                    className={`flex items-start gap-2 p-2 rounded-xl border cursor-pointer text-[11px] transition-colors ${
                                      checked
                                        ? 'bg-amber-500/15 border-amber-400/50 text-white'
                                        : 'bg-white/[0.03] border-white/10 text-[#C5B8DF] hover:bg-white/[0.06]'
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={(e) => {
                                        if (e.target.checked) {
                                          setWdSelectedObjections((prev) =>
                                            prev.includes(preset) ? prev : [...prev, preset]
                                          );
                                        } else {
                                          setWdSelectedObjections((prev) => prev.filter((x) => x !== preset));
                                        }
                                      }}
                                      className="mt-0.5 accent-amber-400"
                                    />
                                    <span>{preset}</span>
                                  </label>
                                );
                              })}
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => setWdObjectionOpenId(null)}
                                className="px-3 py-1.5 rounded-xl bg-white/10 text-white text-[11px] font-bold"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={processingWd}
                                onClick={() => handleUpdateWithdrawal(w, 'objection', wdSelectedObjections)}
                                className="px-4 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#1F1202] text-[11px] font-black disabled:opacity-50"
                              >
                                {processingWd ? 'Sending...' : 'Send Objection & Return Diamonds'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 6. AGENCY COMMISSION MANAGEMENT                                   */}
      {/* ================================================================= */}
      {subTab === 'agencies' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-[#160B2B] border border-purple-400/30 space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-purple-200">
              Host Agency Commission Rules (Independent from 40% App / 60% Host Split)
            </h4>
            <p className="text-[11px] text-[#B9AECF]">
              Agency commission is calculated ONLY once on Host withdrawal Gross PKR (Diamonds × {economy.diamondWithdrawalPkrPerDiamond}) and never deducted twice.
            </p>

            {hostAgencies.length === 0 ? (
              <p className="text-xs text-[#A59AB8] py-4 text-center">No active Host Agencies registered yet.</p>
            ) : (
              <div className="space-y-2">
                {hostAgencies.map((ag) => {
                  const rec = agencyRecords.find((r) => r.agencyId === ag.id);
                  const currentInput =
                    agencyOverrideInputs[ag.id] ??
                    (rec?.commissionPercentOverride !== undefined && rec?.commissionPercentOverride !== null
                      ? String(rec.commissionPercentOverride)
                      : String(economy.agencyCommissionPercent));
                  const preview = calculateWithdrawalWaterfall(100000, economy, {
                    hostHasActiveAgency: true,
                    agencyCommissionOverridePercent: Number(currentInput || 0),
                  });

                  return (
                    <div
                      key={ag.id}
                      className="p-3 rounded-xl bg-[#0F071E] border border-white/10 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div>
                          <div className="font-black text-white">
                            {ag.name} <span className="font-mono text-amber-300">({ag.agencyCode})</span>
                          </div>
                          <div className="text-[10px] text-[#A59AB8]">
                            Owner: {ag.ownerName} · Hosts: {ag.totalHosts || 0} · Earned Comm: PKR {(rec?.totalCommissionEarnedPkr || 0).toLocaleString()} · Pending: PKR {(rec?.pendingCommissionPkr || 0).toLocaleString()}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            max={50}
                            value={currentInput}
                            onChange={(e) =>
                              setAgencyOverrideInputs((prev) => ({ ...prev, [ag.id]: e.target.value }))
                            }
                            className="w-20 bg-[#160B2B] border border-white/15 rounded-lg px-2 py-1 text-white font-mono text-center"
                          />
                          <span className="text-[#A59AB8]">%</span>
                          <button
                            type="button"
                            onClick={async () => {
                              const pct = Number(currentInput);
                              const res = await adminUpdateAgencyCommissionOverride({
                                agencyId: ag.id,
                                agencyName: ag.name,
                                agencyOwnerUid: ag.ownerUid,
                                commissionPercentOverride: Number.isFinite(pct) ? pct : null,
                                reason: `Set ${ag.name} commission to ${pct}%`,
                              });
                              if (res.success) onNotify(`Updated ${ag.name} commission to ${pct}%.`);
                              else onError(res.error || 'Update failed.');
                            }}
                            className="px-3 py-1 rounded-lg bg-[#FFC84A] text-[#090611] font-black text-[10px]"
                          >
                            Apply
                          </button>
                        </div>
                      </div>
                      <div className="text-[10px] font-mono text-cyan-200">
                        Impact on 100k 💎 Withdrawal: Gross PKR {preview.grossAmountPkr.toLocaleString()} → Agency PKR {preview.agencyCommissionPkr.toLocaleString()} · Host Net PKR {preview.netPayablePkr.toLocaleString()}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Commission Payout History */}
          <div className="p-4 rounded-2xl bg-[#160B2B] border border-white/10 space-y-2">
            <h4 className="text-xs font-black uppercase tracking-wider text-white">
              Agency Commission Ledger ({agencyCommissions.length})
            </h4>
            {agencyCommissions.length === 0 ? (
              <p className="text-xs text-[#A59AB8] py-4 text-center">No agency commissions accrued yet.</p>
            ) : (
              agencyCommissions.map((c) => (
                <div
                  key={c.id}
                  className="p-2.5 rounded-xl bg-white/[0.03] border border-white/5 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-bold text-white">
                      {c.agencyName} ← {c.hostName} ({c.commissionPercent}%)
                    </div>
                    <div className="text-[10px] text-[#A59AB8] font-mono">
                      WD #{c.withdrawalId.slice(-6).toUpperCase()} · {c.diamondsWithdrawn.toLocaleString()} 💎 · {c.status.toUpperCase()}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-black text-purple-300">PKR {c.commissionPkr.toLocaleString()}</span>
                    {c.status === 'accrued' && (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await adminMarkAgencyCommissionPaid(c, `AG-${Date.now().toString().slice(-6)}`);
                          if (res.success) onNotify(`Marked agency commission PKR ${c.commissionPkr.toLocaleString()} PAID.`);
                          else onError(res.error || 'Failed to mark paid.');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500 text-[#041B10] text-[10px] font-black"
                      >
                        Mark Paid
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 7. APP BEANS LEDGER, AUDIT LOGS & NON-DESTRUCTIVE RECONCILIATION  */}
      {/* ================================================================= */}
      {subTab === 'ledger' && (
        <div className="space-y-4">
          {/* Non-Destructive Idempotent Migration & Balance Reconciliation */}
          <div className="p-4 rounded-2xl bg-[#160B2B] border border-cyan-400/30 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-cyan-300">
                  Idempotent Migration &amp; Balance Reconciliation
                </h4>
                <p className="text-[11px] text-[#B9AECF]">
                  Verifies all existing user Coin &amp; Diamond ledgers without ever resetting, overwriting, or inventing balances.
                </p>
              </div>
              <button
                type="button"
                disabled={runningRecon}
                onClick={handleRunReconciliation}
                className="px-3.5 py-2 rounded-xl bg-cyan-500 text-[#041B10] text-xs font-black flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${runningRecon ? 'animate-spin' : ''}`} />
                {runningRecon ? 'Scanning...' : 'Run Reconciliation Audit'}
              </button>
            </div>

            {reconReport && (
              <div className="p-3 rounded-xl bg-[#0F071E] border border-white/10 space-y-2 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
                  <div>Users Scanned: <strong className="text-white">{reconReport.usersScanned}</strong></div>
                  <div>Circulating Coins: <strong className="text-[#FFC84A]">{reconReport.totalCirculatingCoins.toLocaleString()}</strong></div>
                  <div>Host Diamonds: <strong className="text-cyan-300">{reconReport.totalAvailableDiamonds.toLocaleString()}</strong></div>
                  <div>Flags: <strong className={reconReport.flags.length ? 'text-amber-300' : 'text-emerald-400'}>{reconReport.flags.length}</strong></div>
                </div>
                {reconReport.flags.length > 0 && (
                  <div className="space-y-1 pt-2 border-t border-white/10">
                    {reconReport.flags.map((f, idx) => (
                      <div key={`${f.uid}_${f.field}_${idx}`} className="text-[11px] text-amber-200 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {f.userName} ({f.field}): profile={f.profileValue.toLocaleString()} vs ledger={f.ledgerValue.toLocaleString()} — {f.note}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* App Beans Revenue Ledger */}
          <div className="p-4 rounded-2xl bg-[#160B2B] border border-emerald-400/25 space-y-2">
            <h4 className="text-xs font-black uppercase tracking-wider text-emerald-300">
              App Beans / Platform Revenue Ledger ({beansLedger.length})
            </h4>
            {beansLedger.slice(0, 20).map((b) => (
              <div
                key={b.id}
                className="p-2.5 rounded-xl bg-white/[0.03] border border-white/5 flex items-center justify-between text-xs"
              >
                <div>
                  <div className="font-bold text-white">
                    +{b.beansAmount.toLocaleString()} App Beans ({b.appSharePercent}%) · {b.senderName} → {b.receiverName}
                  </div>
                  <div className="text-[10px] text-[#A59AB8] font-mono">
                    Gross: {b.grossCoins.toLocaleString()} 🪙 · Host: {b.hostDiamondsIssued.toLocaleString()} 💎 · v{b.configVersion} · {b.dayKey}
                  </div>
                </div>
                <span className="font-mono text-emerald-300 font-bold">
                  ≈ PKR {b.estimatedAppRevenuePkr.toLocaleString()}
                </span>
              </div>
            ))}
          </div>

          {/* Financial Audit Trail */}
          <div className="p-4 rounded-2xl bg-[#160B2B] border border-white/10 space-y-2">
            <h4 className="text-xs font-black uppercase tracking-wider text-[#FFC84A]">
              Financial Admin Audit Trail ({auditLogs.length})
            </h4>
            {auditLogs.slice(0, 25).map((log) => (
              <div
                key={log.id}
                className="p-2.5 rounded-xl bg-white/[0.03] border border-white/5 space-y-0.5 text-xs"
              >
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-black uppercase text-[#FFC84A]">{log.action}</span>
                  <span className="font-mono text-[#A59AB8]">{log.createdAt.slice(0, 19).replace('T', ' ')}</span>
                </div>
                <div className="font-bold text-white">{log.targetLabel}</div>
                <div className="text-[10px] font-mono text-[#B9AECF]">
                  Admin: {log.adminEmail} · Reason: {log.reason}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 8. GIFTS/COMBO AUDIT, FAILED REQUESTS & SET TO ZERO (OWNER ONLY)  */}
      {/* ================================================================= */}
      {subTab === 'economy_audit' && canAccessSetToZero && (
        <div className="space-y-4">
          {/* Live Gift, Combo & Wallet Enforcement KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <div className="p-3 rounded-2xl bg-[#160B2B] border border-amber-400/25">
              <span className="text-[10px] text-[#A59AB8] block">Gift Coins Deducted</span>
              <span className="text-base font-black text-[#FFC84A] font-mono">
                {giftAuditStats.totalCoinsSpent.toLocaleString()}
              </span>
              <span className="text-[10px] text-[#B9AECF] block">
                {giftAuditStats.totalGiftsDelivered.toLocaleString()} Gifts Sent
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-[#160B2B] border border-purple-400/30">
              <span className="text-[10px] text-[#A59AB8] block">Combo Transactions</span>
              <span className="text-base font-black text-purple-300 font-mono">
                {giftAuditStats.comboTxCount.toLocaleString()}
              </span>
              <span className="text-[10px] text-amber-300 block">
                {giftAuditStats.clampedComboCount} Auto-Stopped
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-[#160B2B] border border-rose-400/35">
              <span className="text-[10px] text-[#A59AB8] block">Rejected / Failed Gifts</span>
              <span className="text-base font-black text-rose-300 font-mono">
                {giftAuditStats.failedGiftCount.toLocaleString()}
              </span>
              <span className="text-[10px] text-rose-200/80 block">Zero Coins Deducted</span>
            </div>
            <div className="p-3 rounded-2xl bg-[#160B2B] border border-emerald-400/30">
              <span className="text-[10px] text-[#A59AB8] block">Circulating User Coins</span>
              <span className="text-base font-black text-emerald-300 font-mono">
                {giftAuditStats.totalCirculatingCoins.toLocaleString()}
              </span>
              <span className="text-[10px] text-[#B9AECF] block">{users.length} Registered Users</span>
            </div>
            <div className="p-3 rounded-2xl bg-[#160B2B] border border-cyan-400/30">
              <span className="text-[10px] text-[#A59AB8] block">Users Level &gt; 0</span>
              <span className="text-base font-black text-cyan-300 font-mono">
                {giftAuditStats.usersLevelGt0.toLocaleString()}
              </span>
              <span className="text-[10px] text-[#B9AECF] block">Spend-Backed Only</span>
            </div>
            <div className="p-3 rounded-2xl bg-[#160B2B] border border-white/15">
              <span className="text-[10px] text-[#A59AB8] block">Active VIP Accounts</span>
              <span className="text-base font-black text-white font-mono">
                {giftAuditStats.usersVipActive.toLocaleString()}
              </span>
              <span className="text-[10px] text-emerald-300 block">Decoupled from Level</span>
            </div>
          </div>

          {/* REPEATABLE SUPER ADMIN "SET ALL USERS TO ZERO" (GLITCH / FULL ECONOMY RESET) */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-[#2A0B2E] via-[#1B0A2B] to-[#160B2B] border-2 border-amber-400/60 space-y-3 shadow-lg shadow-amber-500/10">
            <div className="flex items-start justify-between flex-wrap gap-2">
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-[#FFC84A] flex items-center gap-1.5">
                  <RotateCcw className="w-4 h-4 text-[#FFC84A]" />
                  Super Admin — Set All Users to Zero (Glitch / Full Reset)
                </h4>
                <p className="text-[11px] text-[#D8CEE8] mt-0.5 leading-relaxed">
                  Resets <strong>EVERY registered user</strong> to <strong>Level 0</strong>, <strong>Coins Used 0</strong>,{' '}
                  <strong>VIP &amp; Super VIP Reversed (0 / Disabled)</strong>, <strong>Gifting Wallet 0</strong>, and{' '}
                  <strong>Earnings Wallet 0</strong> (optional toggle below). Strictly preserves ALL User IDs, accounts, profiles,
                  avatars, followers, reels, agencies, and gift assets. Reusable anytime if an app glitch occurs.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-amber-500/20 border border-amber-400/50 text-[#FFC84A]">
                REPEATABLE SUPER ADMIN CONTROL
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-black/35 border border-white/10">
              <label className="flex items-center gap-2 text-xs text-white font-bold cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={zeroIncludeEarnings}
                  onChange={(e) => setZeroIncludeEarnings(e.target.checked)}
                  className="w-4 h-4 accent-amber-400 rounded"
                />
                <span>Also Reset Earnings Wallet (Host Diamonds → 0)</span>
              </label>
              <button
                type="button"
                disabled={exportingBackup}
                onClick={handleExportEconomyBackup}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-amber-200 text-[11px] font-bold flex items-center gap-1.5 disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                {exportingBackup ? 'Exporting...' : 'Optional: Download JSON Backup First'}
              </button>
            </div>

            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-400/35 space-y-2">
              <div className="text-[11px] font-black text-rose-200">
                Type exact phrase <span className="font-mono text-[#FFC84A]">{SET_TO_ZERO_CONFIRMATION_PHRASE}</span> and push to reset all users:
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <input
                  type="text"
                  value={zeroPhraseInput}
                  onChange={(e) => setZeroPhraseInput(e.target.value)}
                  placeholder={SET_TO_ZERO_CONFIRMATION_PHRASE}
                  className="bg-[#0F071E] border border-amber-400/45 rounded-xl px-3 py-2 text-white font-mono uppercase"
                />
                <input
                  type="text"
                  value={zeroReasonInput}
                  onChange={(e) => setZeroReasonInput(e.target.value)}
                  placeholder="Audit reason (e.g. Glitch recovery)"
                  className="bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white"
                />
                <button
                  type="button"
                  disabled={
                    executingZeroAll ||
                    zeroPhraseInput.trim().toUpperCase() !== SET_TO_ZERO_CONFIRMATION_PHRASE
                  }
                  onClick={handleExecuteSetAllToZero}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-rose-500 via-pink-600 to-amber-500 text-white font-black text-xs shadow-lg disabled:opacity-40 active:scale-95 transition-transform"
                >
                  {executingZeroAll ? 'Resetting All Users...' : 'SET ALL USERS TO ZERO'}
                </button>
              </div>
            </div>

            {lastZeroReport && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/35 space-y-1.5 text-xs">
                <div className="font-black text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  Last Set-to-Zero Run Completed ({lastZeroReport.executedAt.slice(0, 19).replace('T', ' ')})
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
                  <div>Users Reset: <strong className="text-white">{lastZeroReport.affectedUsersCount}</strong></div>
                  <div>Gifting 🪙 Cleared: <strong className="text-[#FFC84A]">{lastZeroReport.totalWalletCoinsReset.toLocaleString()}</strong></div>
                  <div>Earnings 💎 Cleared: <strong className="text-cyan-300">{lastZeroReport.totalEarningsDiamondsReset.toLocaleString()}</strong></div>
                  <div>Coins Used Cleared: <strong className="text-purple-300">{lastZeroReport.totalQualifyingSpendReset.toLocaleString()}</strong></div>
                </div>
              </div>
            )}
          </div>

          {/* SUPER ADMIN ONE-TIME INITIAL ECONOMY RESET & BACKUP CONTROL */}
          <div className="p-4 rounded-2xl bg-[#160B2B] border border-rose-400/40 space-y-3">
            <div className="flex items-start justify-between flex-wrap gap-2">
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
                  {resetLockStatus.alreadyExecuted ? (
                    <Lock className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <RotateCcw className="w-4 h-4 text-rose-400" />
                  )}
                  Super Admin Controlled One-Time Economy Reset (v1)
                </h4>
                <p className="text-[11px] text-[#B9AECF] mt-0.5">
                  Resets existing users&apos; Coins, Level, and VIP status to 0 / Disabled ONCE. Permanently preserves all accounts, Firebase UIDs, Permanent User IDs, profiles, reels, followers, agencies, gift assets, Host Diamond earnings, and withdrawal records. Never auto-runs on boot or login.
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                  resetLockStatus.alreadyExecuted
                    ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-300'
                    : 'bg-amber-500/20 border border-amber-400/40 text-amber-200'
                }`}
              >
                {resetLockStatus.alreadyExecuted ? 'COMPLETED & PERMANENTLY LOCKED' : 'READY — SUPER ADMIN AUTH REQUIRED'}
              </span>
            </div>

            {resetLockStatus.alreadyExecuted && resetLockStatus.lockRecord ? (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/30 space-y-2 text-xs">
                <div className="font-black text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  One-Time Reset Report (Locked Permanently — Cannot Run Again)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
                  <div>Users Reset: <strong className="text-white">{resetLockStatus.lockRecord.affectedUsersCount}</strong></div>
                  <div>Wallet Coins Reset: <strong className="text-[#FFC84A]">{resetLockStatus.lockRecord.totalWalletCoinsReset.toLocaleString()}</strong></div>
                  <div>Qualifying Spend Reset: <strong className="text-purple-300">{resetLockStatus.lockRecord.totalQualifyingSpendReset.toLocaleString()}</strong></div>
                  <div>Host 💎 Preserved: <strong className="text-cyan-300">{resetLockStatus.lockRecord.preservedHostDiamondsTotal.toLocaleString()}</strong></div>
                </div>
                <div className="text-[10px] font-mono text-[#B9AECF]">
                  Backup ID: {resetLockStatus.lockRecord.backupId} · Executed By: {resetLockStatus.lockRecord.executedByEmail} · At: {resetLockStatus.lockRecord.executedAt}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Step 1 & Step 2 Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={runningDryRun}
                    onClick={handleRunDryRunAudit}
                    className="px-3.5 py-2 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-xs font-black flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${runningDryRun ? 'animate-spin' : ''}`} />
                    {runningDryRun ? 'Auditing...' : 'Step 1: Run Dry-Run Audit & Field Report'}
                  </button>
                  <button
                    type="button"
                    disabled={exportingBackup}
                    onClick={handleExportEconomyBackup}
                    className="px-3.5 py-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-black flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {exportingBackup ? 'Exporting Backup...' : 'Step 2: Export & Download Full JSON Backup'}
                  </button>
                  {verifiedBackupId && (
                    <span className="text-[10px] font-mono text-emerald-300">
                      ✓ Backup Verified: {backupFileInfo}
                    </span>
                  )}
                </div>

                {/* Dry-Run Audit Report */}
                {dryRunReport && (
                  <div className="p-3 rounded-xl bg-[#0F071E] border border-cyan-400/25 space-y-2.5 text-xs">
                    <div className="font-black text-cyan-300 text-[11px] uppercase">
                      Pre-Reset Dry-Run Audit Report (Read-Only — Zero Changes Applied)
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
                      <div>Users Scanned: <strong className="text-white">{dryRunReport.totalUsersScanned}</strong></div>
                      <div>Users w/ Coins: <strong className="text-[#FFC84A]">{dryRunReport.usersWithNonZeroCoins}</strong> ({dryRunReport.totalWalletCoinsToReset.toLocaleString()} 🪙)</div>
                      <div>Users w/ Level &gt; 0: <strong className="text-purple-300">{dryRunReport.usersWithNonZeroLevel}</strong></div>
                      <div>Users w/ VIP: <strong className="text-rose-300">{dryRunReport.usersWithActiveVip}</strong></div>
                      <div>Preserved Host 💎: <strong className="text-cyan-300">{dryRunReport.preservedHostDiamondsTotal.toLocaleString()}</strong></div>
                      <div>Preserved Withdrawals: <strong className="text-emerald-300">{dryRunReport.preservedWithdrawalRequestsCount}</strong></div>
                      <div>Profile Coins: <strong className="text-amber-200">{dryRunReport.totalProfileCoinsToReset.toLocaleString()}</strong></div>
                      <div>Qualifying Spend: <strong className="text-purple-200">{dryRunReport.totalQualifyingSpendToReset.toLocaleString()}</strong></div>
                    </div>
                    <div className="space-y-1.5 pt-2 border-t border-white/10">
                      {dryRunReport.fieldAudit.map((fa) => (
                        <div key={fa.collection} className="text-[10px] font-mono bg-white/[0.03] p-2 rounded-lg">
                          <div className="font-bold text-white">{fa.collection}</div>
                          <div className="text-rose-300">Reset: {fa.fieldsReset.join(', ')}</div>
                          <div className="text-emerald-300">Preserved: {fa.fieldsPreserved.join(', ')}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Step 3: Confirmation & Execution */}
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-400/30 space-y-2">
                  <div className="text-[11px] font-black text-rose-200">
                    Step 3: Super Admin Explicit Authorization (Type exact phrase:{' '}
                    <span className="font-mono text-[#FFC84A]">{ECONOMY_RESET_CONFIRMATION_PHRASE}</span>)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    <input
                      type="text"
                      value={resetPhraseInput}
                      onChange={(e) => setResetPhraseInput(e.target.value)}
                      placeholder={ECONOMY_RESET_CONFIRMATION_PHRASE}
                      className="bg-[#0F071E] border border-rose-400/40 rounded-xl px-3 py-2 text-white font-mono"
                    />
                    <input
                      type="text"
                      value={resetReasonInput}
                      onChange={(e) => setResetReasonInput(e.target.value)}
                      placeholder="Audit reason..."
                      className="bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white"
                    />
                    <button
                      type="button"
                      disabled={
                        executingReset ||
                        !verifiedBackupId ||
                        resetPhraseInput.trim() !== ECONOMY_RESET_CONFIRMATION_PHRASE
                      }
                      onClick={handleExecuteOneTimeReset}
                      className="px-4 py-2 rounded-xl bg-rose-500 text-white font-black text-xs disabled:opacity-40"
                    >
                      {executingReset ? 'Executing Reset...' : 'Execute One-Time Economy Reset'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Completed Gift/Combo Transactions + Failed/Rejected Gift Attempts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="p-4 rounded-2xl bg-[#160B2B] border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-black uppercase tracking-wider text-[#FFC84A]">
                  Verified Gift &amp; Combo Transactions ({giftTxs.length})
                </h4>
                <button
                  type="button"
                  onClick={() =>
                    downloadCsvReport(
                      `lenzo-gifts-combo-audit-${todayKey}.csv`,
                      ['TX_ID', 'Date', 'Sender', 'Receiver', 'Gift', 'Requested', 'Delivered', 'Coins_Deducted', 'Prev_Bal', 'Rem_Bal', 'Is_Combo', 'Combo_Stopped'],
                      giftTxs.map((g) => [
                        g.id,
                        g.createdAt,
                        g.senderName,
                        g.receiverName,
                        g.giftName,
                        g.requestedQuantity ?? g.quantity,
                        g.quantity,
                        g.coinAmount,
                        g.previousBalance ?? '',
                        g.remainingBalance ?? '',
                        g.isCombo ? 'YES' : 'NO',
                        g.comboStopped ? 'YES' : 'NO',
                      ])
                    )
                  }
                  className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-black flex items-center gap-1"
                >
                  <Download className="w-3 h-3" /> CSV
                </button>
              </div>
              <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                {giftTxs.length === 0 ? (
                  <p className="text-xs text-[#A59AB8] py-4 text-center">No completed gift transactions yet.</p>
                ) : (
                  giftTxs.slice(0, 30).map((g) => (
                    <div
                      key={g.id}
                      className="p-2.5 rounded-xl bg-white/[0.03] border border-white/5 text-[11px] space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-white truncate">
                          {g.senderName} → {g.receiverName} ({g.quantity}× {g.giftName})
                        </span>
                        <span className="font-mono font-black text-[#FFC84A] shrink-0">
                          -{g.coinAmount.toLocaleString()} 🪙
                        </span>
                      </div>
                      <div className="text-[10px] text-[#A59AB8] font-mono flex flex-wrap items-center gap-2">
                        {typeof g.previousBalance === 'number' && typeof g.remainingBalance === 'number' && (
                          <span>Bal: {g.previousBalance.toLocaleString()} → {g.remainingBalance.toLocaleString()}</span>
                        )}
                        {g.isCombo && (
                          <span className="px-1.5 py-0.5 rounded bg-purple-500/25 text-purple-200 font-bold">
                            COMBO{g.comboCount ? ` ×${g.comboCount}` : ''}
                          </span>
                        )}
                        {g.comboStopped && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-200 font-bold">
                            AUTO-STOPPED
                          </span>
                        )}
                        <span>Host: +{g.hostDiamondsAmount.toLocaleString()} 💎</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#160B2B] border border-rose-400/25 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-black uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
                  <XCircle className="w-3.5 h-3.5" /> Failed / Rejected Gift Requests ({failedGiftTxs.length})
                </h4>
                <button
                  type="button"
                  onClick={() =>
                    downloadCsvReport(
                      `lenzo-failed-gifts-${todayKey}.csv`,
                      ['ID', 'Date', 'Sender', 'Gift', 'Unit_Price', 'Req_Qty', 'Available_Coins', 'Required_Coins', 'Code', 'Reason'],
                      failedGiftTxs.map((f) => [
                        f.id,
                        f.createdAt,
                        f.senderName,
                        f.giftName,
                        f.unitPriceCoins,
                        f.requestedQuantity,
                        f.availableBalance,
                        f.requiredCoins,
                        f.errorCode,
                        f.reason,
                      ])
                    )
                  }
                  className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-400/40 text-rose-200 text-[10px] font-black flex items-center gap-1"
                >
                  <Download className="w-3 h-3" /> CSV
                </button>
              </div>
              <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                {failedGiftTxs.length === 0 ? (
                  <p className="text-xs text-[#A59AB8] py-4 text-center">No rejected or failed gift attempts logged.</p>
                ) : (
                  failedGiftTxs.slice(0, 30).map((f) => (
                    <div
                      key={f.id}
                      className="p-2.5 rounded-xl bg-rose-500/[0.06] border border-rose-400/20 text-[11px] space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-white truncate">
                          {f.senderName} · {f.requestedQuantity}× {f.giftName}
                        </span>
                        <span className="text-[10px] font-mono font-black text-rose-300 uppercase shrink-0">
                          {f.errorCode}
                        </span>
                      </div>
                      <div className="text-[10px] text-rose-200">{f.reason}</div>
                      <div className="text-[10px] font-mono text-[#A59AB8]">
                        Avail: {f.availableBalance.toLocaleString()} 🪙 vs Req: {f.requiredCoins.toLocaleString()} 🪙 · {f.createdAt.slice(0, 19).replace('T', ' ')}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Registered Users Balance, Level & VIP Audit Table */}
          <div className="p-4 rounded-2xl bg-[#160B2B] border border-white/10 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-white">
                User Coin Balances, Levels &amp; VIP Audit ({users.length})
              </h4>
              <div className="relative min-w-[220px]">
                <Search className="w-3.5 h-3.5 text-[#A59AB8] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userAuditSearch}
                  onChange={(e) => setUserAuditSearch(e.target.value)}
                  placeholder="Search user name, ID, UID..."
                  className="w-full bg-[#0F071E] border border-white/15 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white"
                />
              </div>
            </div>
            <div className="overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/[0.06] text-[10px] uppercase tracking-wider text-[#C5B9DE]">
                  <tr>
                    <th className="py-2 px-3">User / Permanent ID</th>
                    <th className="py-2 px-3">Gifting Coins</th>
                    <th className="py-2 px-3">User Level</th>
                    <th className="py-2 px-3">VIP / Super VIP</th>
                    <th className="py-2 px-3">Earnings 💎</th>
                    <th className="py-2 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filteredAuditUsers.map((u) => (
                    <tr key={u.uid} className="hover:bg-white/[0.03]">
                      <td className="py-2 px-3">
                        <div className="font-bold text-white">{u.fullName || 'User'}</div>
                        <div className="text-[10px] font-mono text-[#A59AB8]">
                          ID: {u.displayId || u.uid.slice(0, 8)} · {u.username || ''}
                        </div>
                      </td>
                      <td className="py-2 px-3 font-mono font-bold text-[#FFC84A]">
                        {Math.max(0, Number(u.coins || 0)).toLocaleString()}
                      </td>
                      <td className="py-2 px-3 font-mono font-bold text-cyan-300">
                        Lv.{Math.max(0, Number(u.level || 0))}
                      </td>
                      <td className="py-2 px-3 font-mono text-[11px]">
                        {u.isVIP || (u.vipLevel || 0) > 0 || (u.superVipLevel || 0) > 0 ? (
                          <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">
                            {u.vipLevel ? `VIP ${u.vipLevel}` : ''}{u.vipLevel && u.superVipLevel ? ' · ' : ''}{u.superVipLevel ? `SVIP ${u.superVipLevel}` : ''}
                          </span>
                        ) : (
                          <span className="text-[#A59AB8]">Disabled (0)</span>
                        )}
                      </td>
                      <td className="py-2 px-3 font-mono text-emerald-300">
                        💎 {Math.max(0, Number(u.diamonds || 0)).toLocaleString()}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          disabled={zeroingSingleUid === u.uid || executingZeroAll}
                          onClick={() => void handleZeroSingleUser(u)}
                          className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-rose-200 text-[10px] font-black disabled:opacity-40"
                        >
                          {zeroingSingleUid === u.uid ? 'Zeroing...' : 'Set to 0'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
