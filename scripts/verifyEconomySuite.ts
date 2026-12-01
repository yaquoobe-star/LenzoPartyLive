/**
 * Lenzo Party Live — Automated Economy, Wallet, Combo, Level, VIP, Concurrency & One-Time Reset Verification Suite
 * Run via: npx tsx scripts/verifyEconomySuite.ts
 */
import assert from 'node:assert/strict';
import {
  INSUFFICIENT_COINS_COMBO_STOPPED_MESSAGE,
  OFFICIAL_ECONOMY_DEFAULTS,
  calculateComboPurchasePlan,
  calculateGiftSplit,
  runFinancialQaAssertions,
  validateNoNegativeBalance,
} from '../src/shared/financialEngine';
import {
  TOTAL_PROGRESSION_COINS_EXACT,
  calculateProgressionState,
  detectMilestoneUnlocks,
  getProgressionMathAudit,
} from '../src/shared/progressionEngine';

interface TestResult {
  name: string;
  passed: boolean;
  detail: string;
}

const results: TestResult[] = [];

async function runCase(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    results.push({ name, passed: true, detail: 'PASS' });
    console.log(`  [PASS] ${name}`);
  } catch (err: any) {
    results.push({ name, passed: false, detail: err?.message || String(err) });
    console.error(`  [FAIL] ${name} -> ${err?.message || err}`);
  }
}

// Local serialized queue matching walletService.enqueueSenderGiftOperation
const testQueues = new Map<string, Promise<any>>();
function enqueueOp<T>(key: string, op: () => Promise<T>): Promise<T> {
  const prev = testQueues.get(key) || Promise.resolve();
  const next = prev.catch(() => {}).then(() => op());
  const tracked = next.finally(() => {
    if (testQueues.get(key) === tracked) testQueues.delete(key);
  });
  testQueues.set(key, tracked);
  return next;
}

async function main() {
  console.log('\n=== LENZO PARTY LIVE — AUTOMATED ECONOMY VERIFICATION SUITE ===\n');

  // 1. Built-in Financial QA & Progression Math Audit
  await runCase('1. Built-in Financial QA Assertions (Tests A–F4)', () => {
    const qa = runFinancialQaAssertions();
    for (const r of qa.results) {
      assert.equal(r.passed, true, `${r.testId} (${r.name}) failed: actual=${r.actual}`);
    }
    assert.equal(qa.allPassed, true);
  });

  await runCase('2. Progression 101-Level (0–100) Monotonic Math Audit', () => {
    const audit = getProgressionMathAudit();
    assert.equal(audit.totalLevels, 101);
    assert.equal(audit.grandTotalCoins, TOTAL_PROGRESSION_COINS_EXACT);
    assert.equal(audit.isExact, true);
  });

  // 2. Wallet Deduction & Zero Negative Balance Tests
  await runCase('3. Exact Wallet Deduction (100,000 - 100 = 99,900; - 1,000 = 98,900)', () => {
    let balance = 100_000;
    const p1 = calculateComboPurchasePlan({ availableCoins: balance, unitPriceCoins: 100, requestedQuantity: 1 });
    assert.equal(p1.allowed, true);
    assert.equal(p1.totalDeduction, 100);
    balance = p1.remainingBalance;
    assert.equal(balance, 99_900);

    const p2 = calculateComboPurchasePlan({ availableCoins: balance, unitPriceCoins: 1_000, requestedQuantity: 1 });
    assert.equal(p2.allowed, true);
    assert.equal(p2.totalDeduction, 1_000);
    balance = p2.remainingBalance;
    assert.equal(balance, 98_900);

    const negCheck = validateNoNegativeBalance(50, 100);
    assert.equal(negCheck.valid, false);
  });

  // 3. Combo Clamping & Auto-Stop Tests
  await runCase('4. Combo Exact Exhaustion: 500 Coins, 100-Coin gift, x10 -> 5 sent, 500 deducted, 0 rem, auto-stop', () => {
    const plan = calculateComboPurchasePlan({ availableCoins: 500, unitPriceCoins: 100, requestedQuantity: 10 });
    assert.equal(plan.allowed, true);
    assert.equal(plan.actualRoundsSent, 5);
    assert.equal(plan.actualGiftsSent, 5);
    assert.equal(plan.totalDeduction, 500);
    assert.equal(plan.remainingBalance, 0);
    assert.equal(plan.comboStopped, true);
    assert.equal(plan.stopReason, INSUFFICIENT_COINS_COMBO_STOPPED_MESSAGE);
  });

  await runCase('5. Combo Partial Remainder: 450 Coins, 100-Coin gift, x10 -> 4 sent, 400 deducted, 50 rem, 5th blocked', () => {
    const plan = calculateComboPurchasePlan({ availableCoins: 450, unitPriceCoins: 100, requestedQuantity: 10 });
    assert.equal(plan.allowed, true);
    assert.equal(plan.actualRoundsSent, 4);
    assert.equal(plan.totalDeduction, 400);
    assert.equal(plan.remainingBalance, 50);
    assert.equal(plan.comboStopped, true);

    // Verify 5th gift attempt against remaining 50 Coins is blocked with 0 deduction
    const nextAttempt = calculateComboPurchasePlan({
      availableCoins: plan.remainingBalance,
      unitPriceCoins: 100,
      requestedQuantity: 1,
    });
    assert.equal(nextAttempt.allowed, false);
    assert.equal(nextAttempt.actualGiftsSent, 0);
    assert.equal(nextAttempt.totalDeduction, 0);
    assert.equal(nextAttempt.remainingBalance, 50);
  });

  await runCase('6. Combo High-Value: 2,500 Coins, 1,000-Coin gift, x5 -> 2 sent, 2,000 deducted, 500 rem, 3rd blocked', () => {
    const plan = calculateComboPurchasePlan({ availableCoins: 2_500, unitPriceCoins: 1_000, requestedQuantity: 5 });
    assert.equal(plan.allowed, true);
    assert.equal(plan.actualRoundsSent, 2);
    assert.equal(plan.totalDeduction, 2_000);
    assert.equal(plan.remainingBalance, 500);
    assert.equal(plan.comboStopped, true);
  });

  await runCase('7. Unaffordable Single Gift: 25,000 Coins, 30,000-Coin gift -> rejected, 0 sent, 0 deducted, 25,000 rem', () => {
    const plan = calculateComboPurchasePlan({ availableCoins: 25_000, unitPriceCoins: 30_000, requestedQuantity: 1 });
    assert.equal(plan.allowed, false);
    assert.equal(plan.actualRoundsSent, 0);
    assert.equal(plan.actualGiftsSent, 0);
    assert.equal(plan.totalDeduction, 0);
    assert.equal(plan.remainingBalance, 25_000);
    assert.equal(plan.comboStopped, true);
  });

  await runCase('8. Multi-Recipient Combo Clamping: 1,000 Coins, 100-Coin gift, 5 recipients, x3 -> 2 rounds (10 gifts, 1,000 Coins), 0 rem', () => {
    const plan5 = calculateComboPurchasePlan({
      availableCoins: 1_000,
      unitPriceCoins: 100,
      requestedQuantity: 3,
      recipientCount: 5,
    });
    assert.equal(plan5.allowed, true);
    assert.equal(plan5.actualRoundsSent, 2);
    assert.equal(plan5.actualGiftsSent, 10);
    assert.equal(plan5.totalDeduction, 1_000);
    assert.equal(plan5.remainingBalance, 0);
    assert.equal(plan5.comboStopped, true);

    const plan3 = calculateComboPurchasePlan({
      availableCoins: 1_000,
      unitPriceCoins: 100,
      requestedQuantity: 5,
      recipientCount: 3,
    });
    assert.equal(plan3.allowed, true);
    assert.equal(plan3.actualRoundsSent, 3);
    assert.equal(plan3.actualGiftsSent, 9);
    assert.equal(plan3.totalDeduction, 900);
    assert.equal(plan3.remainingBalance, 100);
    assert.equal(plan3.comboStopped, true);
  });

  await runCase('8b. Real Spending Sum Check: 100 + 500 + 1,000 Coins = 1,600 Qualifying Spend (Level 0 progress)', () => {
    const spendSum = 100 + 500 + 1_000;
    assert.equal(spendSum, 1_600);
    const st = calculateProgressionState(spendSum);
    assert.equal(st.totalQualifyingCoinsSpent, 1_600);
    assert.equal(st.currentLevel, 0);
    assert.equal(st.remainingCoinsNeeded, 50_000 - 1_600);
    assert.equal(st.highestUnlockedVipTier, 0);
  });

  // 4. Level Progression (Real Spend Only) & Strict VIP Separation
  await runCase('9. Level Progression Strictly From Real Spend & VIP Completely Decoupled', () => {
    const processedTxIds = new Set<string>();
    let qualifyingSpend = 0;

    const recordSpend = (coins: number, txId: string, reason: string) => {
      const r = reason.toLowerCase();
      if (
        coins <= 0 ||
        !txId ||
        r.includes('admin_credit') ||
        r.includes('agency_credit') ||
        r.includes('refund') ||
        r.includes('failed') ||
        processedTxIds.has(txId)
      ) {
        return;
      }
      processedTxIds.add(txId);
      qualifyingSpend += coins;
    };

    // Admin & Agency credits MUST NOT increase level
    recordSpend(10_000, 'tx_admin_1', 'admin_credit');
    recordSpend(10_000, 'tx_agency_1', 'agency_credit');
    assert.equal(qualifyingSpend, 0);

    // Failed gift MUST NOT increase level
    recordSpend(500, 'tx_fail_1', 'failed_gift');
    assert.equal(qualifyingSpend, 0);

    // Real 100-Coin gift -> +100
    recordSpend(100, 'tx_gift_1', 'gift:Rose');
    assert.equal(qualifyingSpend, 100);

    // Duplicate replay of same txId -> 0 extra
    recordSpend(100, 'tx_gift_1', 'gift:Rose');
    assert.equal(qualifyingSpend, 100);

    // 10x 100-Coin gifts -> +1,000
    for (let i = 0; i < 10; i++) {
      recordSpend(100, `tx_combo_${i}`, 'gift:Rose');
    }
    assert.equal(qualifyingSpend, 1_100);

    // Reach 50,000 Coins -> Level 1, VIP remains 0/disabled
    recordSpend(48_900, 'tx_lvl1', 'gift:SportsCar');
    assert.equal(qualifyingSpend, 50_000);
    const st1 = calculateProgressionState(qualifyingSpend);
    assert.equal(st1.currentLevel, 1);
    assert.equal(st1.highestUnlockedVipTier, 0);
    assert.deepEqual(st1.unlockedVipTiers, []);
    assert.equal(st1.highestUnlockedSuperVipTier, 0);
    assert.deepEqual(st1.unlockedSuperVipTiers, []);

    // Even at 50,000,000 Coins (high level), VIP stays 0 unless Admin-granted!
    const stHigh = calculateProgressionState(50_000_000);
    assert.ok(stHigh.currentLevel > 12, 'High spend should advance User Level');
    assert.equal(stHigh.highestUnlockedVipTier, 0, 'VIP must remain 0 without explicit Admin grant');
    assert.deepEqual(stHigh.unlockedVipTiers, []);
    assert.equal(stHigh.highestUnlockedSuperVipTier, 0);

    const unlockDiff = detectMilestoneUnlocks(0, 50_000_000);
    assert.equal(unlockDiff.leveledUp, true);
    assert.deepEqual(unlockDiff.newlyUnlockedVipTiers, []);
    assert.deepEqual(unlockDiff.newlyUnlockedSuperVipTiers, []);
  });

  // 5. One-Time Controlled Economy Reset & New User Defaults
  await runCase('10. One-Time Reset Preserves Identities/Diamonds/Withdrawals & Locks Permanently', () => {
    const dbState = {
      users: [
        {
          uid: 'u_001',
          displayId: 'LZ-100001',
          fullName: 'Ali Khan',
          email: 'ali@example.com',
          profileImage: 'https://cdn.lenzo/ali.jpg',
          followersCount: 420,
          videosCount: 15,
          coins: 125_000,
          level: 18,
          totalQualifyingCoinsSpent: 9_500_000,
          vipLevel: 2,
          isVIP: true,
          superVipLevel: 1,
          isSuperVIP: true,
          diamonds: 84_000,
        },
      ],
      wallets: [{ userId: 'u_001', walletPurchasedCoins: 125_000, bonusCoinsBalance: 5_000 }],
      earnings: [{ userId: 'u_001', availableEarningsCoins: 84_000 }],
      withdrawals: [{ id: 'wd_001', userId: 'u_001', coinsRequested: 50_000, status: 'pending' }],
      migrationLock: null as null | { migrationId: string; completed: boolean; backupId: string },
    };

    // Backup snapshot before reset
    const backupSnapshot = JSON.parse(JSON.stringify(dbState));
    assert.equal(backupSnapshot.users[0].coins, 125_000);

    const runOneTimeReset = (phrase: string, backupId: string) => {
      if (phrase !== 'RESET LENZO ECONOMY V1') return { ok: false, error: 'phrase_mismatch' };
      if (!backupId) return { ok: false, error: 'backup_required' };
      if (dbState.migrationLock?.completed) return { ok: false, error: 'already_locked' };

      dbState.users = dbState.users.map((u) => ({
        ...u,
        coins: 0,
        level: 0,
        totalQualifyingCoinsSpent: 0,
        vipLevel: 0,
        isVIP: false,
        superVipLevel: 0,
        isSuperVIP: false,
      }));
      dbState.wallets = dbState.wallets.map((w) => ({
        ...w,
        walletPurchasedCoins: 0,
        bonusCoinsBalance: 0,
      }));
      dbState.migrationLock = { migrationId: 'initial_economy_reset_v1', completed: true, backupId };
      return { ok: true };
    };

    // Reject wrong confirmation phrase
    assert.equal(runOneTimeReset('WRONG', 'bkp_1').ok, false);
    // Execute valid one-time reset
    assert.equal(runOneTimeReset('RESET LENZO ECONOMY V1', 'bkp_1').ok, true);

    // Verify reset fields
    assert.equal(dbState.users[0].coins, 0);
    assert.equal(dbState.users[0].level, 0);
    assert.equal(dbState.users[0].totalQualifyingCoinsSpent, 0);
    assert.equal(dbState.users[0].vipLevel, 0);
    assert.equal(dbState.users[0].isVIP, false);
    assert.equal(dbState.users[0].superVipLevel, 0);
    assert.equal(dbState.users[0].isSuperVIP, false);
    assert.equal(dbState.wallets[0].walletPurchasedCoins, 0);
    assert.equal(dbState.wallets[0].bonusCoinsBalance, 0);

    // Verify preserved fields
    assert.equal(dbState.users[0].uid, 'u_001');
    assert.equal(dbState.users[0].displayId, 'LZ-100001');
    assert.equal(dbState.users[0].fullName, 'Ali Khan');
    assert.equal(dbState.users[0].email, 'ali@example.com');
    assert.equal(dbState.users[0].followersCount, 420);
    assert.equal(dbState.users[0].videosCount, 15);
    assert.equal(dbState.users[0].diamonds, 84_000);
    assert.equal(dbState.earnings[0].availableEarningsCoins, 84_000);
    assert.equal(dbState.withdrawals.length, 1);

    // Verify second reset is permanently blocked
    const secondRun = runOneTimeReset('RESET LENZO ECONOMY V1', 'bkp_2');
    assert.equal(secondRun.ok, false);
    assert.equal(secondRun.error, 'already_locked');
  });

  // 6. Concurrency, Race Condition & Idempotency Stress Test
  await runCase('11. Concurrency (10 parallel 100-Coin gifts on 500-Coin wallet) & Idempotency Reconciliation', async () => {
    const ledger = {
      senderCoins: 500,
      senderTotalSpent: 0,
      hostDiamonds: 0,
      appBeans: 0,
      completedTxs: new Map<string, { coins: number; diamonds: number; beans: number }>(),
      failedTxs: [] as string[],
    };

    const sendAtomicGift = (idempotencyKey: string, unitPrice: number) =>
      enqueueOp('sender_stress_1', async () => {
        // Simulate async network/tx jitter
        await new Promise((r) => setTimeout(r, Math.floor(Math.random() * 10)));

        if (ledger.completedTxs.has(idempotencyKey)) {
          return { success: true, duplicate: true, deducted: 0, remaining: ledger.senderCoins };
        }

        const plan = calculateComboPurchasePlan({
          availableCoins: ledger.senderCoins,
          unitPriceCoins: unitPrice,
          requestedQuantity: 1,
        });
        if (!plan.allowed || plan.totalDeduction <= 0 || plan.remainingBalance < 0) {
          ledger.failedTxs.push(idempotencyKey);
          return { success: false, duplicate: false, deducted: 0, remaining: ledger.senderCoins };
        }

        const split = calculateGiftSplit(plan.totalDeduction, OFFICIAL_ECONOMY_DEFAULTS);
        ledger.senderCoins = plan.remainingBalance;
        ledger.senderTotalSpent += plan.totalDeduction;
        ledger.hostDiamonds += split.hostDiamondsAmount;
        ledger.appBeans += split.appBeansAmount;
        ledger.completedTxs.set(idempotencyKey, {
          coins: plan.totalDeduction,
          diamonds: split.hostDiamondsAmount,
          beans: split.appBeansAmount,
        });
        return { success: true, duplicate: false, deducted: plan.totalDeduction, remaining: ledger.senderCoins };
      });

    // Fire 10 simultaneous requests against a 500-Coin balance
    const parallelOutcomes = await Promise.all(
      Array.from({ length: 10 }, (_, idx) => sendAtomicGift(`stress_tx_${idx}`, 100))
    );

    const succeeded = parallelOutcomes.filter((o) => o.success && !o.duplicate);
    const rejected = parallelOutcomes.filter((o) => !o.success);

    assert.equal(succeeded.length, 5, 'Exactly 5 gifts must succeed');
    assert.equal(rejected.length, 5, 'Exactly 5 gifts must be rejected');
    assert.equal(ledger.senderCoins, 0, 'Balance must be exactly 0 and NEVER negative');
    assert.equal(ledger.senderTotalSpent, 500);
    assert.equal(ledger.hostDiamonds, 300, '60% Host Diamonds = 300');
    assert.equal(ledger.appBeans, 200, '40% App Beans = 200');
    assert.equal(ledger.hostDiamonds + ledger.appBeans, ledger.senderTotalSpent, 'Exact 100% accounting reconciliation');
    assert.equal(ledger.failedTxs.length, 5);

    // Retry an already-completed idempotencyKey -> must NOT double-deduct or fail
    const retryRes = await sendAtomicGift('stress_tx_0', 100);
    assert.equal(retryRes.success, true);
    assert.equal(retryRes.duplicate, true);
    assert.equal(retryRes.deducted, 0);
    assert.equal(ledger.senderCoins, 0);
    assert.equal(ledger.completedTxs.size, 5);
  });

  const failed = results.filter((r) => !r.passed);
  console.log(`\n=== SUMMARY: ${results.length - failed.length}/${results.length} PASSED ===\n`);
  if (failed.length > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
