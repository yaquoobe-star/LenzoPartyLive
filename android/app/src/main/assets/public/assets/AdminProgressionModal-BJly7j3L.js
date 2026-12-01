import { a as __toESM } from "./rolldown-runtime-DQp2zzRu.js";
import { $ as PowerOff, A as Sparkles, At as Layers, B as ShieldCheck, Bt as Headphones, Dn as Check, Et as LoaderCircle, Ft as IdCard, G as Search, Jn as Activity, Jt as Flag, K as Save, Kn as ArrowLeft, Kt as FolderPlus, L as ShoppingBag, Lt as History, M as Smartphone, Nn as Building2, O as Star, P as SlidersVertical, Pt as Image, Q as Radio, Qt as FileClock, R as Shield, S as Trash2, Sn as CircleAlert, T as Tag, Tt as LockOpen, U as Settings, Un as ArrowUpRight, Ut as Gift, V as ShieldAlert, Vn as Award, W as Send, Wt as Gem, X as RefreshCw, Yn as require_react, Yt as Film, Zt as FileSpreadsheet, _ as Upload, _t as MessageCircle, a as Wifi, b as TriangleAlert, bn as CircleCheck, c as VolumeX, en as Eye, et as Plus, f as Users, ft as Minus, g as UserCheck, gn as Clock, h as UserPlus, hn as Coins, i as X, jt as Landmark, kn as ChartColumn, kt as LayoutDashboard, l as Volume2, ln as Database, m as UserX, mt as Mic, ot as PenLine, q as RotateCcw, rt as Phone, s as Wallet, sn as Download, st as Pause, tn as EyeOff, tt as Play, un as Crown, v as Tv, vn as CircleX, vt as Menu, wt as Lock, x as TrendingUp, yn as CirclePause, yt as Megaphone, zn as Ban } from "./vendor-icons-BXssHoVP.js";
import { C as setDoc, D as writeBatch, I as increment, N as doc, R as serverTimestamp, S as runTransaction, Y as onAuthStateChanged, _ as limit, b as orderBy, f as deleteDoc, h as getDocs, j as collection, p as getDoc, x as query, y as onSnapshot } from "./vendor-firebase-52HFyML4.js";
import { i as db, r as auth } from "./firebase-Bpdf8-0e.js";
import { a as isAuthorizedAdminEmail, r as getFirebaseUserEmail, s as isVerifiedAdminSession } from "./adminAuth-D9WlsKCQ.js";
import { $ as subscribeGiftCategories, A as adminDeleteAppAnnouncement, B as adminToggleAppAnnouncement, Bt as getDayKey, C as SuperVipTierBadge, D as getRuntimeClientVersion, Dn as isSvgaAssetUrl, Dt as subscribeFailedGiftTransactions, E as getDisplayVersionLabel, En as detectGiftAnimationFormat, F as adminEndPartyRoom, Ft as OFFICIAL_DEFAULT_COIN_PACKAGES, G as fetchUserTransactionHistory, Gt as validateEconomySettings, H as adminUpdateReportStatus, Ht as normalizeEconomyConfig, I as adminSaveAppBanner, It as OFFICIAL_ECONOMY_DEFAULTS, J as subscribeAllAgencyHostRequestsForAdmin, K as subscribeActiveLiveStreamsForAdmin, Kt as liveAndRoomService, L as adminSaveAppSettings, Lt as calculateCoinPurchasePricePkr, M as adminDeleteGiftCatalogItem, N as adminDeleteGiftCategory, O as updateAdminBackendVersionConfig, P as adminEndLiveStream, Q as subscribeGiftCatalogOverrides, R as adminSaveGiftCatalogItem, Rt as calculateGiftSplit, T as fetchAdminBackendVersionConfig, Tn as ALL_500_GIFTS, Tt as subscribeCoinPackages, U as adminUploadGiftAsset, Ut as roundPkr, V as adminUpdateAgencyHostMembership, Vt as getMonthKey, W as fetchBackendLiveOverview, Wt as runFinancialQaAssertions, X as subscribeAllAppBannersForAdmin, Y as subscribeAllAnnouncementsForAdmin, Z as subscribeAppSettings, at as adminSendSystemCoinsToAgency, b as LevelBadge, ct as adminUnbanDevice, dt as subscribeBannedDevicesForAdmin, et as subscribeReportsForAdmin, f as VerifiedTick, g as buildWhatsAppUrl, h as adminSetAgencyStatus, hn as ALL_100_LEVELS, in as uploadReelVideoAndThumbnail, it as adminEditUserProfileAndProgression, j as adminDeleteAppBanner, k as DEFAULT_APP_SETTINGS, lt as subscribeAdminAuditLogs, m as adminReviewAgencyApplication, nn as uploadMediaDataUrlWithProgress, nt as adminAdjustUserCoins, ot as adminSetUserBlockStatus, q as subscribeActivePartyRoomsForAdmin, rt as adminBanDevice, st as adminSetUserSuspension, tt as verifySuperAdminBackendAccess, ut as subscribeAllUsersForAdmin, v as subscribeAllAgenciesForAdmin, vt as adminUpdateWithdrawalStatus, w as VipTierBadge, wn as FullScreenGiftOverlay, wt as subscribeAllWithdrawalRequests, x as LevelEmblemBadge, y as subscribeAllAgencyApplications, z as adminSaveGiftCategory, zt as calculateWithdrawalWaterfall } from "./index-Byujsvrw.js";
import { l as CENTRAL_RELEASE_CONFIG, n as apiFetch, r as apiUrl } from "./apiConfig-CLSqpEud.js";
import { m as sendPushNotification, p as sendAdminGlobalPushBroadcast } from "./pushNotificationService-yFkEdO2f.js";
import { r as require_jsx_runtime } from "./vendor-motion-CEJgnENi.js";
import { f as STORE_ANIMATION_PRESET_OPTIONS, i as adminSeedDefaultStoreCatalog, n as adminDeleteStoreProduct, r as adminSaveStoreProduct, s as subscribeStoreProducts, t as StoreAssetPreview, u as DEFAULT_STORE_CATEGORIES } from "./StoreAssetPreview-CkQ9kPRV.js";
// src/services/financialService.ts
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
function makeId(prefix) {
	return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`.replace(/[^a-zA-Z0-9_-]/g, "");
}
async function getAdminHeaders() {
	const headers = { "Content-Type": "application/json" };
	try {
		const token = await auth.currentUser?.getIdToken();
		if (token) headers.Authorization = `Bearer ${token}`;
	} catch {}
	return headers;
}
var EMPTY_PLATFORM_REVENUE = {
	id: "global",
	totalBeansEarned: 0,
	totalGiftingCoinsProcessed: 0,
	totalHostDiamondsIssued: 0,
	totalGiftCount: 0,
	totalCoinPurchaseRevenuePkr: 0,
	totalCoinsSoldPaid: 0,
	totalBonusCoinsIssued: 0,
	totalWithdrawalsPaidPkr: 0,
	totalDiamondsWithdrawn: 0,
	totalAgencyCommissionPkr: 0,
	dailyBeansEarned: 0,
	dailyGiftingCoins: 0,
	dailyDayKey: getDayKey(),
	monthlyBeansEarned: 0,
	monthlyGiftingCoins: 0,
	monthlyMonthKey: getMonthKey(),
	updatedAt: (/* @__PURE__ */ new Date()).toISOString()
};
/**
* 1. PLATFORM ECONOMY SETTINGS (Real-time + Audited Save)
*/
function subscribePlatformFinancialSettings(onUpdate) {
	return onSnapshot(doc(db, "platform_financial_settings", "global"), (snap) => {
		if (snap.exists()) onUpdate(normalizeEconomyConfig(snap.data()));
		else onUpdate({ ...OFFICIAL_ECONOMY_DEFAULTS });
	}, () => onUpdate({ ...OFFICIAL_ECONOMY_DEFAULTS }));
}
async function adminSaveEconomySettings(nextInput, reason) {
	try {
		if (!isVerifiedAdminSession()) return {
			success: false,
			error: "Unauthorized: Only authorized Super Admins can modify financial settings."
		};
		const trimmedReason = reason.trim();
		if (!trimmedReason) return {
			success: false,
			error: "Please provide a reason for this economy setting change."
		};
		const canonicalRef = doc(db, "platform_financial_settings", "global");
		const legacyRef = doc(db, "wallet_settings", "global");
		const currentSnap = await getDoc(canonicalRef);
		const previousConfig = currentSnap.exists() ? normalizeEconomyConfig(currentSnap.data()) : { ...OFFICIAL_ECONOMY_DEFAULTS };
		const validation = validateEconomySettings({
			...previousConfig,
			...nextInput
		});
		if (!validation.valid || !validation.normalized) return {
			success: false,
			error: validation.error || "Invalid economy settings."
		};
		const nowMillis = Date.now();
		const nowIso = new Date(nowMillis).toISOString();
		const adminUid = auth.currentUser?.uid || "";
		const adminEmail = auth.currentUser?.email || "";
		const nextConfig = {
			...validation.normalized,
			configVersion: previousConfig.configVersion + 1,
			updatedAt: nowIso,
			updatedByUid: adminUid,
			updatedByEmail: adminEmail,
			lastChangeReason: trimmedReason
		};
		await runTransaction(db, async (tx) => {
			tx.set(canonicalRef, nextConfig, { merge: true });
			tx.set(legacyRef, {
				configVersion: nextConfig.configVersion,
				commissionPolicyVersion: nextConfig.policyVersion,
				coinPurchasePkrPer100k: nextConfig.coinPurchasePkrPer100k,
				coinPurchasePkrPerCoin: nextConfig.coinPurchasePkrPerCoin,
				commissionRatePercent: nextConfig.appSharePercent,
				hostSharePercent: nextConfig.hostSharePercent,
				diamondConversionRatio: nextConfig.diamondConversionRatio,
				diamondWithdrawalPkrPer100k: nextConfig.diamondWithdrawalPkrPer100k,
				exchangeRatePkrPerCoin: nextConfig.diamondWithdrawalPkrPerDiamond,
				minWithdrawalCoins: nextConfig.minWithdrawalDiamonds,
				maxWithdrawalCoins: nextConfig.maxWithdrawalDiamonds,
				agencyCommissionPercent: nextConfig.agencyCommissionPercent,
				withdrawalFeePercent: nextConfig.withdrawalProcessingFeePercent,
				bonusCoinsEnabled: nextConfig.bonusCoinsEnabled,
				maxBonusCoinPercent: nextConfig.maxBonusCoinPercent,
				enabledPaymentMethods: nextConfig.enabledPaymentMethods,
				earningsToWalletConversionRate: 1,
				updatedAt: serverTimestamp(),
				updatedByEmail: adminEmail,
				lastChangeReason: trimmedReason
			}, { merge: true });
			const auditId = makeId("faudit_cfg");
			tx.set(doc(db, "financial_audit_logs", auditId), {
				id: auditId,
				adminUid,
				adminEmail,
				action: "economy_settings_update",
				targetId: "platform_financial_settings/global",
				targetLabel: `Economy Settings v${nextConfig.configVersion}`,
				previousValue: {
					coinPurchasePkrPer100k: previousConfig.coinPurchasePkrPer100k,
					appSharePercent: previousConfig.appSharePercent,
					hostSharePercent: previousConfig.hostSharePercent,
					diamondWithdrawalPkrPer100k: previousConfig.diamondWithdrawalPkrPer100k,
					minWithdrawalDiamonds: previousConfig.minWithdrawalDiamonds,
					maxWithdrawalDiamonds: previousConfig.maxWithdrawalDiamonds,
					agencyCommissionPercent: previousConfig.agencyCommissionPercent,
					withdrawalProcessingFeePercent: previousConfig.withdrawalProcessingFeePercent
				},
				newValue: {
					coinPurchasePkrPer100k: nextConfig.coinPurchasePkrPer100k,
					appSharePercent: nextConfig.appSharePercent,
					hostSharePercent: nextConfig.hostSharePercent,
					diamondWithdrawalPkrPer100k: nextConfig.diamondWithdrawalPkrPer100k,
					minWithdrawalDiamonds: nextConfig.minWithdrawalDiamonds,
					maxWithdrawalDiamonds: nextConfig.maxWithdrawalDiamonds,
					agencyCommissionPercent: nextConfig.agencyCommissionPercent,
					withdrawalProcessingFeePercent: nextConfig.withdrawalProcessingFeePercent
				},
				reason: trimmedReason,
				createdAt: nowIso,
				createdAtMillis: nowMillis
			});
		});
		try {
			const headers = await getAdminHeaders();
			await fetch(apiUrl("/api/finance/admin/settings"), {
				method: "POST",
				headers,
				body: JSON.stringify({
					settings: nextConfig,
					reason: trimmedReason
				})
			});
		} catch {}
		return {
			success: true,
			config: nextConfig
		};
	} catch (err) {
		return {
			success: false,
			error: err?.message || "Failed to save economy settings."
		};
	}
}
/**
* 2. APP BEANS / REVENUE WALLET & LEDGER LISTENERS (Admin-Only)
*/
function subscribePlatformRevenue(onUpdate) {
	return onSnapshot(doc(db, "platform_revenue", "global"), (snap) => {
		if (snap.exists()) {
			const d = snap.data();
			onUpdate({
				...EMPTY_PLATFORM_REVENUE,
				...d,
				totalBeansEarned: Number(d.totalBeansEarned || 0),
				totalGiftingCoinsProcessed: Number(d.totalGiftingCoinsProcessed || 0),
				totalHostDiamondsIssued: Number(d.totalHostDiamondsIssued || 0),
				totalGiftCount: Number(d.totalGiftCount || 0),
				totalCoinPurchaseRevenuePkr: Number(d.totalCoinPurchaseRevenuePkr || 0),
				totalCoinsSoldPaid: Number(d.totalCoinsSoldPaid || 0),
				totalBonusCoinsIssued: Number(d.totalBonusCoinsIssued || 0),
				totalWithdrawalsPaidPkr: Number(d.totalWithdrawalsPaidPkr || 0),
				totalDiamondsWithdrawn: Number(d.totalDiamondsWithdrawn || 0),
				totalAgencyCommissionPkr: Number(d.totalAgencyCommissionPkr || 0)
			});
		} else onUpdate(EMPTY_PLATFORM_REVENUE);
	}, () => onUpdate(EMPTY_PLATFORM_REVENUE));
}
function subscribePlatformBeansLedger(onUpdate) {
	const q = query(collection(db, "platform_beans_ledger"), orderBy("createdAtMillis", "desc"), limit(250));
	return onSnapshot(q, (snap) => {
		onUpdate(snap.docs.map((d) => ({
			id: d.id,
			...d.data()
		})));
	}, () => onUpdate([]));
}
function subscribeGiftTransactions(onUpdate) {
	const q = query(collection(db, "gift_transactions"), orderBy("createdAtMillis", "desc"), limit(250));
	return onSnapshot(q, (snap) => {
		onUpdate(snap.docs.map((d) => ({
			id: d.id,
			...d.data()
		})));
	}, () => onUpdate([]));
}
function subscribeCoinPurchases(onUpdate) {
	const q = query(collection(db, "coin_purchases"), orderBy("createdAtMillis", "desc"), limit(200));
	return onSnapshot(q, (snap) => {
		onUpdate(snap.docs.map((d) => ({
			id: d.id,
			...d.data()
		})));
	}, () => onUpdate([]));
}
function subscribeAllHostEarnings(onUpdate) {
	return onSnapshot(collection(db, "earnings"), (snap) => {
		const todayKey = getDayKey();
		const monthKey = getMonthKey();
		const rows = snap.docs.map((d) => {
			const data = d.data();
			const available = Number(data.availableEarningsCoins || 0);
			const pending = Number(data.pendingWithdrawalCoins || 0);
			const withdrawn = Number(data.totalWithdrawnCoins || 0);
			return {
				userId: d.id,
				availableEarningsCoins: available,
				pendingWithdrawalCoins: pending,
				totalWithdrawnCoins: withdrawn,
				totalEarnedDiamonds: Math.max(Number(data.totalEarnedDiamonds || 0), available + pending + withdrawn),
				dailyEarnedDiamonds: data.lastEarnedDayKey === todayKey ? Number(data.dailyEarnedDiamonds || 0) : 0,
				monthlyEarnedDiamonds: data.lastEarnedMonthKey === monthKey ? Number(data.monthlyEarnedDiamonds || 0) : 0,
				lastEarnedDayKey: data.lastEarnedDayKey || todayKey,
				lastEarnedMonthKey: data.lastEarnedMonthKey || monthKey,
				grossGiftCoinsReceived: Number(data.grossGiftCoinsReceived || 0),
				totalCommissionDeducted: Number(data.totalCommissionDeducted || 0),
				totalConvertedToWallet: Number(data.totalConvertedToWallet || 0),
				totalGiftsCount: Number(data.totalGiftsCount || 0),
				updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : ""
			};
		});
		rows.sort((a, b) => (b.totalEarnedDiamonds || 0) - (a.totalEarnedDiamonds || 0));
		onUpdate(rows);
	}, () => onUpdate([]));
}
function subscribeAgencyCommissions(onUpdate) {
	const q = query(collection(db, "agency_commissions"), orderBy("createdAtMillis", "desc"), limit(200));
	return onSnapshot(q, (snap) => {
		onUpdate(snap.docs.map((d) => ({
			id: d.id,
			...d.data()
		})));
	}, () => onUpdate([]));
}
function subscribeAgencyFinancialRecords(onUpdate) {
	return onSnapshot(collection(db, "agency_financial_records"), (snap) => {
		onUpdate(snap.docs.map((d) => ({
			id: d.id,
			...d.data()
		})));
	}, () => onUpdate([]));
}
function subscribeFinancialAuditLogs(onUpdate) {
	const q = query(collection(db, "financial_audit_logs"), orderBy("createdAtMillis", "desc"), limit(200));
	return onSnapshot(q, (snap) => {
		onUpdate(snap.docs.map((d) => ({
			id: d.id,
			...d.data()
		})));
	}, () => onUpdate([]));
}
/**
* 3. COIN PACKAGE MANAGEMENT (CRUD + Official Rate Reset + Audit)
*/
async function adminSaveCoinPackage(pkg, reason) {
	try {
		if (!isVerifiedAdminSession()) return {
			success: false,
			error: "Unauthorized."
		};
		const cleanId = pkg.id.trim().replace(/[^a-zA-Z0-9_-]/g, "_");
		if (!cleanId || pkg.coins <= 0 || pkg.pricePkr <= 0) return {
			success: false,
			error: "Package ID, paid coins, and PKR price must be positive."
		};
		const nowMillis = Date.now();
		const nowIso = new Date(nowMillis).toISOString();
		const pkgRef = doc(db, "coin_packages", cleanId);
		const prevSnap = await getDoc(pkgRef);
		const payload = {
			...pkg,
			id: cleanId,
			coins: Math.floor(pkg.coins),
			bonusCoins: Math.max(0, Math.floor(pkg.bonusCoins || 0)),
			pricePkr: roundPkr(pkg.pricePkr),
			displayPrice: `PKR ${roundPkr(pkg.pricePkr).toLocaleString()}`,
			visibility: pkg.visibility || "public",
			updatedAt: nowIso
		};
		await setDoc(pkgRef, payload, { merge: true });
		const auditId = makeId("faudit_pkg");
		await setDoc(doc(db, "financial_audit_logs", auditId), {
			id: auditId,
			adminUid: auth.currentUser?.uid || "",
			adminEmail: auth.currentUser?.email || "",
			action: "coin_package_save",
			targetId: cleanId,
			targetLabel: `${payload.coins.toLocaleString()} Coins (+${payload.bonusCoins.toLocaleString()} Bonus) = ${payload.displayPrice}`,
			previousValue: prevSnap.exists() ? prevSnap.data() : null,
			newValue: payload,
			reason: reason.trim() || "Saved coin package",
			createdAt: nowIso,
			createdAtMillis: nowMillis
		});
		return { success: true };
	} catch (err) {
		return {
			success: false,
			error: err?.message || "Failed to save coin package."
		};
	}
}
async function adminDeleteCoinPackage(pkgId, reason) {
	try {
		if (!isVerifiedAdminSession()) return {
			success: false,
			error: "Unauthorized."
		};
		const nowMillis = Date.now();
		const nowIso = new Date(nowMillis).toISOString();
		await deleteDoc(doc(db, "coin_packages", pkgId));
		const auditId = makeId("faudit_pkgdel");
		await setDoc(doc(db, "financial_audit_logs", auditId), {
			id: auditId,
			adminUid: auth.currentUser?.uid || "",
			adminEmail: auth.currentUser?.email || "",
			action: "coin_package_delete",
			targetId: pkgId,
			targetLabel: `Deleted Coin Package ${pkgId}`,
			reason: reason.trim() || "Removed coin package",
			createdAt: nowIso,
			createdAtMillis: nowMillis
		});
		return { success: true };
	} catch (err) {
		return {
			success: false,
			error: err?.message || "Failed to delete coin package."
		};
	}
}
async function adminSeedOfficialCoinPackages() {
	try {
		if (!isVerifiedAdminSession()) return {
			success: false,
			error: "Unauthorized."
		};
		const existing = await getDocs(collection(db, "coin_packages"));
		for (const d of existing.docs) if (d.id === "pack_1000" || d.id === "pack_5000" || d.id === "pack_25000") await deleteDoc(d.ref);
		for (const pkg of OFFICIAL_DEFAULT_COIN_PACKAGES) await setDoc(doc(db, "coin_packages", pkg.id), {
			...pkg,
			updatedAt: (/* @__PURE__ */ new Date()).toISOString()
		}, { merge: true });
		return { success: true };
	} catch (err) {
		return {
			success: false,
			error: err?.message || "Failed to sync official coin packages."
		};
	}
}
/**
* 4. VERIFIED COIN PURCHASE FULFILLMENT (Separates Paid Coins & Bonus Coins + Idempotency)
*/
async function adminCreditVerifiedCoinPurchase(params) {
	try {
		if (!isVerifiedAdminSession()) return {
			success: false,
			error: "Unauthorized: Super Admin required."
		};
		const paidCoins = Math.floor(Number(params.paidCoins || 0));
		const bonusCoins = Math.max(0, Math.floor(Number(params.bonusCoins || 0)));
		const totalCoins = paidCoins + bonusCoins;
		if (!params.targetUid.trim() || paidCoins <= 0 || !params.paymentReference.trim()) return {
			success: false,
			error: "Target user, positive paid coins, and payment reference are required."
		};
		const cfg = params.economyConfig || OFFICIAL_ECONOMY_DEFAULTS;
		const priceInfo = calculateCoinPurchasePricePkr(paidCoins, cfg);
		const purchaseId = params.idempotencyKey || makeId(`buy_${params.targetUid.slice(0, 6)}`);
		try {
			const headers = await getAdminHeaders();
			if ((await fetch(apiUrl("/api/finance/verify-purchase"), {
				method: "POST",
				headers,
				body: JSON.stringify({
					userId: params.targetUid.trim(),
					paidCoins,
					bonusCoins,
					paymentReference: params.paymentReference.trim(),
					idempotencyKey: purchaseId
				})
			})).status === 409) return {
				success: false,
				error: "Duplicate payment reference / idempotency key rejected."
			};
		} catch {}
		const nowMillis = Date.now();
		const nowIso = new Date(nowMillis).toISOString();
		const nowDisplay = new Date(nowMillis).toLocaleString();
		const adminUid = auth.currentUser?.uid || "";
		const adminEmail = auth.currentUser?.email || "";
		const purchaseRef = doc(db, "coin_purchases", purchaseId);
		const walletRef = doc(db, "wallets", params.targetUid.trim());
		const userRef = doc(db, "users", params.targetUid.trim());
		const platformRevenueRef = doc(db, "platform_revenue", "global");
		await runTransaction(db, async (tx) => {
			if ((await tx.get(purchaseRef)).exists()) throw new Error("This coin purchase has already been credited.");
			const walletSnap = await tx.get(walletRef);
			const userSnap = await tx.get(userRef);
			const currentCoins = walletSnap.exists() ? Number(walletSnap.data().walletPurchasedCoins || 0) : userSnap.exists() ? Number(userSnap.data().coins || 0) : 0;
			const currentBonusBal = walletSnap.exists() ? Number(walletSnap.data().bonusCoinsBalance || 0) : 0;
			const prevPurchased = walletSnap.exists() ? Number(walletSnap.data().totalCoinsPurchased || 0) : 0;
			const prevBonusTotal = walletSnap.exists() ? Number(walletSnap.data().totalBonusCoinsReceived || 0) : 0;
			const nextCoins = currentCoins + totalCoins;
			tx.set(walletRef, {
				userId: params.targetUid.trim(),
				walletPurchasedCoins: nextCoins,
				bonusCoinsBalance: currentBonusBal + bonusCoins,
				totalCoinsPurchased: prevPurchased + paidCoins,
				totalBonusCoinsReceived: prevBonusTotal + bonusCoins,
				updatedAt: serverTimestamp()
			}, { merge: true });
			tx.set(userRef, { coins: nextCoins }, { merge: true });
			tx.set(purchaseRef, {
				id: purchaseId,
				idempotencyKey: purchaseId,
				userId: params.targetUid.trim(),
				userName: params.targetName || "Lenzo User",
				userDisplayId: params.targetDisplayId || "",
				packageId: params.packageId || "custom_verified",
				paidCoins,
				bonusCoins,
				totalCoinsCredited: totalCoins,
				amountPkr: priceInfo.pricePkr,
				coinPurchaseRatePkr: priceInfo.ratePkrPerCoin,
				paymentMethod: params.paymentMethod.trim() || "Verified Bank/Wallet",
				paymentReference: params.paymentReference.trim(),
				verifiedBy: adminEmail,
				status: "completed",
				configVersion: cfg.configVersion,
				createdAt: nowIso,
				createdAtMillis: nowMillis
			});
			if (params.packageId && params.packageId !== "custom_verified") tx.set(doc(db, "coin_packages", params.packageId), {
				purchaseCount: increment(1),
				totalRevenuePkr: increment(priceInfo.pricePkr)
			}, { merge: true });
			tx.set(platformRevenueRef, {
				id: "global",
				totalCoinPurchaseRevenuePkr: increment(priceInfo.pricePkr),
				totalCoinsSoldPaid: increment(paidCoins),
				totalBonusCoinsIssued: increment(bonusCoins),
				updatedAt: nowIso
			}, { merge: true });
			const txId = `${purchaseId}_wtx`;
			const txPayload = {
				id: txId,
				userId: params.targetUid.trim(),
				category: "coin_purchase",
				balanceType: "wallet",
				amount: totalCoins,
				paidCoins,
				bonusCoins,
				pkrAmount: priceInfo.pricePkr,
				status: "completed",
				description: `Verified Coin Purchase: +${paidCoins.toLocaleString()} Paid${bonusCoins > 0 ? ` + ${bonusCoins.toLocaleString()} Bonus` : ""} Coins (PKR ${priceInfo.pricePkr.toLocaleString()} • Ref: ${params.paymentReference.trim()})`,
				timestamp: nowDisplay,
				timestampMillis: nowMillis,
				referenceId: purchaseId,
				idempotencyKey: purchaseId,
				configVersion: cfg.configVersion
			};
			tx.set(doc(db, "wallet_transactions", txId), txPayload);
			tx.set(doc(db, "users", params.targetUid.trim(), "coin_transactions", txId), txPayload);
			const auditId = makeId("faudit_buy");
			tx.set(doc(db, "financial_audit_logs", auditId), {
				id: auditId,
				adminUid,
				adminEmail,
				action: "coin_purchase_verified",
				targetId: params.targetUid.trim(),
				targetLabel: `${params.targetName} (+${paidCoins.toLocaleString()} Paid / +${bonusCoins.toLocaleString()} Bonus Coins = PKR ${priceInfo.pricePkr.toLocaleString()})`,
				newValue: {
					paidCoins,
					bonusCoins,
					amountPkr: priceInfo.pricePkr,
					paymentReference: params.paymentReference.trim()
				},
				reason: `Verified payment ref ${params.paymentReference.trim()} via ${params.paymentMethod}`,
				createdAt: nowIso,
				createdAtMillis: nowMillis
			});
		});
		sendPushNotification({
			targetUserId: params.targetUid.trim(),
			type: "wallet",
			title: `🪙 +${(paidCoins + bonusCoins).toLocaleString()} Coins Credited!`,
			message: `Your verified purchase of ${paidCoins.toLocaleString()} Coins${bonusCoins > 0 ? ` + ${bonusCoins.toLocaleString()} Bonus Coins` : ""} (PKR ${priceInfo.pricePkr.toLocaleString()}) is now in your wallet.`,
			actionType: "open_wallet",
			targetId: purchaseId,
			priority: "high",
			allowSelf: true,
			eventKey: "coin_purchase"
		});
		return {
			success: true,
			purchaseId
		};
	} catch (err) {
		return {
			success: false,
			error: err?.message || "Failed to verify and credit coin purchase."
		};
	}
}
/**
* 5. AGENCY COMMISSION RULE & PAYOUT MANAGEMENT
*/
async function adminUpdateAgencyCommissionOverride(params) {
	try {
		if (!isVerifiedAdminSession()) return {
			success: false,
			error: "Unauthorized."
		};
		if (params.commissionPercentOverride !== null && (params.commissionPercentOverride < 0 || params.commissionPercentOverride > 50)) return {
			success: false,
			error: "Agency commission override must be between 0% and 50%."
		};
		const nowMillis = Date.now();
		const nowIso = new Date(nowMillis).toISOString();
		const finRef = doc(db, "agency_financial_records", params.agencyId);
		const prevSnap = await getDoc(finRef);
		await setDoc(finRef, {
			id: params.agencyId,
			agencyId: params.agencyId,
			agencyName: params.agencyName,
			agencyOwnerUid: params.agencyOwnerUid,
			commissionPercentOverride: params.commissionPercentOverride,
			updatedAt: nowIso
		}, { merge: true });
		const auditId = makeId("faudit_agrule");
		await setDoc(doc(db, "financial_audit_logs", auditId), {
			id: auditId,
			adminUid: auth.currentUser?.uid || "",
			adminEmail: auth.currentUser?.email || "",
			action: "agency_commission_update",
			targetId: params.agencyId,
			targetLabel: `Agency ${params.agencyName} commission rule`,
			previousValue: prevSnap.exists() ? { commissionPercentOverride: prevSnap.data().commissionPercentOverride ?? null } : null,
			newValue: { commissionPercentOverride: params.commissionPercentOverride },
			reason: params.reason.trim() || "Updated agency commission percentage",
			createdAt: nowIso,
			createdAtMillis: nowMillis
		});
		return { success: true };
	} catch (err) {
		return {
			success: false,
			error: err?.message || "Failed to update agency commission rule."
		};
	}
}
async function adminMarkAgencyCommissionPaid(commission, paymentReference) {
	try {
		if (!isVerifiedAdminSession()) return {
			success: false,
			error: "Unauthorized."
		};
		const nowMillis = Date.now();
		const nowIso = new Date(nowMillis).toISOString();
		const commRef = doc(db, "agency_commissions", commission.id);
		const finRef = doc(db, "agency_financial_records", commission.agencyId);
		await runTransaction(db, async (tx) => {
			const snap = await tx.get(commRef);
			if (!snap.exists()) throw new Error("Agency commission record not found.");
			if (snap.data().status === "paid") throw new Error("Agency commission already marked as paid.");
			const finSnap = await tx.get(finRef);
			const prevPaid = finSnap.exists() ? Number(finSnap.data().totalCommissionPaidPkr || 0) : 0;
			const prevPending = finSnap.exists() ? Number(finSnap.data().pendingCommissionPkr || 0) : 0;
			tx.update(commRef, {
				status: "paid",
				paymentReference: paymentReference.trim() || `AGPAY-${nowMillis.toString().slice(-6)}`,
				paidAt: nowIso
			});
			tx.set(finRef, {
				id: commission.agencyId,
				agencyId: commission.agencyId,
				agencyName: commission.agencyName,
				agencyOwnerUid: commission.agencyOwnerUid,
				totalCommissionPaidPkr: roundPkr(prevPaid + commission.commissionPkr),
				pendingCommissionPkr: Math.max(0, roundPkr(prevPending - commission.commissionPkr)),
				updatedAt: nowIso
			}, { merge: true });
			const auditId = makeId("faudit_agpay");
			tx.set(doc(db, "financial_audit_logs", auditId), {
				id: auditId,
				adminUid: auth.currentUser?.uid || "",
				adminEmail: auth.currentUser?.email || "",
				action: "agency_commission_payout",
				targetId: commission.id,
				targetLabel: `${commission.agencyName} (PKR ${commission.commissionPkr.toLocaleString()})`,
				previousValue: { status: commission.status },
				newValue: {
					status: "paid",
					paymentReference: paymentReference.trim()
				},
				reason: `Paid agency commission for withdrawal ${commission.withdrawalId}`,
				createdAt: nowIso,
				createdAtMillis: nowMillis
			});
		});
		if (commission.agencyOwnerUid) sendPushNotification({
			targetUserId: commission.agencyOwnerUid,
			type: "agency",
			title: `💵 Agency Commission Paid: PKR ${commission.commissionPkr.toLocaleString()}`,
			message: `Commission for ${commission.agencyName} has been settled.${paymentReference ? ` Ref: ${paymentReference}` : ""}`,
			actionType: "open_agency",
			targetId: commission.id,
			priority: "high",
			allowSelf: true,
			eventKey: "ag_comm_paid"
		});
		return { success: true };
	} catch (err) {
		return {
			success: false,
			error: err?.message || "Failed to mark agency commission as paid."
		};
	}
}
async function runFinancialMigrationAndReconciliation() {
	try {
		if (!isVerifiedAdminSession()) return {
			success: false,
			error: "Unauthorized: Super Admin required."
		};
		const [usersSnap, walletsSnap, earningsSnap] = await Promise.all([
			getDocs(collection(db, "users")),
			getDocs(collection(db, "wallets")),
			getDocs(collection(db, "earnings"))
		]);
		const walletMap = /* @__PURE__ */ new Map();
		walletsSnap.docs.forEach((d) => walletMap.set(d.id, d.data()));
		const earningsMap = /* @__PURE__ */ new Map();
		earningsSnap.docs.forEach((d) => earningsMap.set(d.id, d.data()));
		let walletsSynchronized = 0;
		let earningsSynchronized = 0;
		let totalCirculatingCoins = 0;
		let totalAvailableDiamonds = 0;
		let totalPendingDiamonds = 0;
		let totalWithdrawnDiamonds = 0;
		const flags = [];
		const nowIso = (/* @__PURE__ */ new Date()).toISOString();
		for (const uDoc of usersSnap.docs) {
			const uid = uDoc.id;
			const u = uDoc.data();
			const userName = String(u.fullName || u.name || u.username || uid.slice(0, 8));
			const profileCoins = Number(u.coins || 0);
			const profileDiamonds = Number(u.diamonds || 0);
			const w = walletMap.get(uid);
			if (!w) {
				await setDoc(doc(db, "wallets", uid), {
					userId: uid,
					walletPurchasedCoins: profileCoins,
					bonusCoinsBalance: 0,
					totalCoinsPurchased: profileCoins,
					totalBonusCoinsReceived: 0,
					totalCoinsSpent: 0,
					totalRefundedCoins: 0,
					updatedAt: serverTimestamp()
				}, { merge: true });
				walletsSynchronized += 1;
				totalCirculatingCoins += profileCoins;
			} else {
				const wCoins = Number(w.walletPurchasedCoins || 0);
				totalCirculatingCoins += wCoins;
				if (Math.abs(profileCoins - wCoins) > 0) flags.push({
					uid,
					userName,
					field: "coins",
					profileValue: profileCoins,
					ledgerValue: wCoins,
					delta: wCoins - profileCoins,
					note: "Profile coins differs from wallets/{uid} ledger — preserved without overwrite; review before syncing."
				});
			}
			const e = earningsMap.get(uid);
			if (!e) {
				await setDoc(doc(db, "earnings", uid), {
					userId: uid,
					availableEarningsCoins: profileDiamonds,
					pendingWithdrawalCoins: 0,
					totalWithdrawnCoins: 0,
					totalEarnedDiamonds: profileDiamonds,
					dailyEarnedDiamonds: 0,
					monthlyEarnedDiamonds: 0,
					lastEarnedDayKey: getDayKey(),
					lastEarnedMonthKey: getMonthKey(),
					grossGiftCoinsReceived: 0,
					totalCommissionDeducted: 0,
					totalConvertedToWallet: 0,
					totalGiftsCount: 0,
					updatedAt: serverTimestamp()
				}, { merge: true });
				earningsSynchronized += 1;
				totalAvailableDiamonds += profileDiamonds;
			} else {
				const eDia = Number(e.availableEarningsCoins || 0);
				const ePend = Number(e.pendingWithdrawalCoins || 0);
				const eWith = Number(e.totalWithdrawnCoins || 0);
				totalAvailableDiamonds += eDia;
				totalPendingDiamonds += ePend;
				totalWithdrawnDiamonds += eWith;
				if (Math.abs(profileDiamonds - eDia) > 0) flags.push({
					uid,
					userName,
					field: "diamonds",
					profileValue: profileDiamonds,
					ledgerValue: eDia,
					delta: eDia - profileDiamonds,
					note: "Profile diamonds differs from earnings/{uid} ledger — preserved without overwrite; review before syncing."
				});
			}
		}
		if (!(await getDoc(doc(db, "platform_financial_settings", "global"))).exists()) await setDoc(doc(db, "platform_financial_settings", "global"), {
			...OFFICIAL_ECONOMY_DEFAULTS,
			updatedAt: nowIso,
			updatedByEmail: auth.currentUser?.email || ""
		}, { merge: true });
		if (!(await getDoc(doc(db, "platform_revenue", "global"))).exists()) await setDoc(doc(db, "platform_revenue", "global"), {
			...EMPTY_PLATFORM_REVENUE,
			updatedAt: nowIso
		}, { merge: true });
		const report = {
			executedAt: nowIso,
			usersScanned: usersSnap.size,
			walletsSynchronized,
			earningsSynchronized,
			totalCirculatingCoins,
			totalAvailableDiamonds,
			totalPendingDiamonds,
			totalWithdrawnDiamonds,
			flags
		};
		const auditId = makeId("faudit_recon");
		await setDoc(doc(db, "financial_audit_logs", auditId), {
			id: auditId,
			adminUid: auth.currentUser?.uid || "",
			adminEmail: auth.currentUser?.email || "",
			action: "balance_reconciliation",
			targetId: "platform_wide",
			targetLabel: `Scanned ${report.usersScanned} users · ${flags.length} discrepancies flagged`,
			newValue: {
				walletsSynchronized,
				earningsSynchronized,
				totalCirculatingCoins,
				totalAvailableDiamonds,
				flagsCount: flags.length
			},
			reason: "Idempotent non-destructive migration & financial balance reconciliation",
			createdAt: nowIso,
			createdAtMillis: Date.now()
		});
		return {
			success: true,
			report
		};
	} catch (err) {
		return {
			success: false,
			error: err?.message || "Reconciliation failed."
		};
	}
}
/**
* 7. CSV REPORT EXPORTER (Zero external deps)
*/
function downloadCsvReport(filename, headers, rows) {
	const escapeCell = (val) => {
		const s = String(val ?? "");
		if (/[",\n]/.test(s)) return `"${s.replace(/"/g, "\"\"")}"`;
		return s;
	};
	const csv = [headers.map(escapeCell).join(","), ...rows.map((r) => r.map(escapeCell).join(","))].join("\n");
	const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
	const url = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = url;
	link.setAttribute("download", filename);
	document.body.appendChild(link);
	link.click();
	document.body.removeChild(link);
	URL.revokeObjectURL(url);
}
// src/components/admin/AdminOverviewSection.tsx
var import_jsx_runtime = require_jsx_runtime();
function parseIsoMs(value) {
	if (!value) return 0;
	const ms = Date.parse(value);
	return Number.isFinite(ms) ? ms : 0;
}
function formatCompact(n) {
	if (!Number.isFinite(n)) return "0";
	if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
	if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
	if (n >= 1e4) return `${(n / 1e3).toFixed(1)}K`;
	return Math.floor(n).toLocaleString();
}
var AdminOverviewSection = ({ users, activeRooms, activeStreams, giftTxs, coinPurchases, agencies, reports, auditLogs, backendLive, loading, onNavigate }) => {
	const [period, setPeriod] = (0, import_react.useState)("daily");
	const kpis = (0, import_react.useMemo)(() => {
		const now = /* @__PURE__ */ new Date();
		const startOfTodayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
		let onlineUsersFirestore = 0;
		let totalCoinsInCirculation = 0;
		let newUsersToday = 0;
		let suspendedOrBlocked = 0;
		for (const u of users) {
			if (u.isOnline) onlineUsersFirestore += 1;
			totalCoinsInCirculation += Math.max(0, u.coins || 0);
			if (parseIsoMs(u.createdAt) >= startOfTodayMs) newUsersToday += 1;
			if (u.isBlocked || u.accountStatus === "suspended" || u.accountStatus === "blocked") suspendedOrBlocked += 1;
		}
		const totalGiftCoins = giftTxs.reduce((acc, g) => acc + Math.max(0, Number(g.coinAmount || 0)), 0);
		const totalAgencyCoins = agencies.reduce((acc, a) => acc + Math.max(0, Number(a.coinBalance || 0)), 0);
		const activeAgencies = agencies.filter((a) => a.status === "active").length;
		const openReports = reports.filter((r) => r.status === "open" || r.status === "reviewing").length;
		const onlineUsers = Math.max(onlineUsersFirestore, backendLive?.onlineSocketUsers || 0);
		return {
			totalUsers: users.length,
			onlineUsers,
			liveStreamers: activeStreams.length,
			activeRooms: activeRooms.length,
			totalCoinsInCirculation: totalCoinsInCirculation + totalAgencyCoins,
			userWalletCoins: totalCoinsInCirculation,
			agencyStockCoins: totalAgencyCoins,
			giftsCount: giftTxs.length,
			totalGiftCoins,
			totalAgencies: agencies.length,
			activeAgencies,
			newUsersToday,
			openReports,
			suspendedOrBlocked,
			activeSockets: backendLive?.activeWebSocketClients || 0
		};
	}, [
		users,
		activeRooms,
		activeStreams,
		giftTxs,
		agencies,
		reports,
		backendLive
	]);
	const chartBuckets = (0, import_react.useMemo)(() => {
		const now = /* @__PURE__ */ new Date();
		const buckets = [];
		if (period === "daily") for (let i = 6; i >= 0; i--) {
			const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
			const startMs = d.getTime();
			const endMs = startMs + 864e5;
			buckets.push({
				key: d.toISOString().slice(0, 10),
				label: d.toLocaleDateString(void 0, {
					weekday: "short",
					day: "numeric"
				}),
				startMs,
				endMs,
				newUsers: 0,
				giftsCount: 0,
				giftCoins: 0,
				purchasedCoins: 0
			});
		}
		else if (period === "weekly") {
			const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
			for (let i = 5; i >= 0; i--) {
				const endMs = todayEnd - i * 7 * 864e5;
				const startMs = endMs - 6048e5;
				const startDate = new Date(startMs);
				buckets.push({
					key: `w_${i}`,
					label: `${startDate.toLocaleDateString(void 0, {
						month: "short",
						day: "numeric"
					})}`,
					startMs,
					endMs,
					newUsers: 0,
					giftsCount: 0,
					giftCoins: 0,
					purchasedCoins: 0
				});
			}
		} else for (let i = 5; i >= 0; i--) {
			const startDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
			const endDate = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
			buckets.push({
				key: `${startDate.getFullYear()}-${startDate.getMonth() + 1}`,
				label: startDate.toLocaleDateString(void 0, {
					month: "short",
					year: "2-digit"
				}),
				startMs: startDate.getTime(),
				endMs: endDate.getTime(),
				newUsers: 0,
				giftsCount: 0,
				giftCoins: 0,
				purchasedCoins: 0
			});
		}
		for (const u of users) {
			const ms = parseIsoMs(u.createdAt);
			if (!ms) continue;
			const b = buckets.find((x) => ms >= x.startMs && ms < x.endMs);
			if (b) b.newUsers += 1;
		}
		for (const g of giftTxs) {
			const ms = parseIsoMs(g.createdAt);
			if (!ms) continue;
			const b = buckets.find((x) => ms >= x.startMs && ms < x.endMs);
			if (b) {
				b.giftsCount += 1;
				b.giftCoins += Math.max(0, Number(g.coinAmount || 0));
			}
		}
		for (const p of coinPurchases) {
			const ms = parseIsoMs(p.createdAt);
			if (!ms) continue;
			const b = buckets.find((x) => ms >= x.startMs && ms < x.endMs);
			if (b) b.purchasedCoins += Math.max(0, Number(p.totalCoinsCredited || 0));
		}
		return buckets;
	}, [
		period,
		users,
		giftTxs,
		coinPurchases
	]);
	const maxUsersInBucket = Math.max(1, ...chartBuckets.map((b) => b.newUsers));
	const maxGiftCoinsInBucket = Math.max(1, ...chartBuckets.map((b) => b.giftCoins));
	const periodTotals = (0, import_react.useMemo)(() => chartBuckets.reduce((acc, b) => ({
		newUsers: acc.newUsers + b.newUsers,
		giftsCount: acc.giftsCount + b.giftsCount,
		giftCoins: acc.giftCoins + b.giftCoins,
		purchasedCoins: acc.purchasedCoins + b.purchasedCoins
	}), {
		newUsers: 0,
		giftsCount: 0,
		giftCoins: 0,
		purchasedCoins: 0
	}), [chartBuckets]);
	const statCards = [
		{
			label: "Total Registered Users",
			value: kpis.totalUsers.toLocaleString(),
			subtext: `${kpis.suspendedOrBlocked} restricted accounts`,
			icon: Users,
			accent: "text-sky-400",
			target: "users"
		},
		{
			label: "Online Users",
			value: kpis.onlineUsers.toLocaleString(),
			subtext: `${kpis.activeSockets} active WebSocket connections`,
			icon: Wifi,
			accent: "text-emerald-400",
			target: "users"
		},
		{
			label: "Live Streamers",
			value: kpis.liveStreamers.toLocaleString(),
			subtext: "Solo video broadcasts live now",
			icon: Tv,
			accent: "text-rose-400",
			target: "rooms"
		},
		{
			label: "Active Party Rooms",
			value: kpis.activeRooms.toLocaleString(),
			subtext: "Voice & multi-seat rooms open",
			icon: Radio,
			accent: "text-violet-400",
			target: "rooms"
		},
		{
			label: "Coins in Circulation",
			value: formatCompact(kpis.totalCoinsInCirculation),
			subtext: `${formatCompact(kpis.userWalletCoins)} users · ${formatCompact(kpis.agencyStockCoins)} agencies`,
			icon: Coins,
			accent: "text-[#FFC84A]",
			target: "coins_gifts"
		},
		{
			label: "Gifts Sent & Received",
			value: kpis.giftsCount.toLocaleString(),
			subtext: `${formatCompact(kpis.totalGiftCoins)} total coins gifted`,
			icon: Gift,
			accent: "text-fuchsia-400",
			target: "coins_gifts"
		},
		{
			label: "Total Agency Accounts",
			value: kpis.totalAgencies.toLocaleString(),
			subtext: `${kpis.activeAgencies} active verified agencies`,
			icon: Building2,
			accent: "text-amber-400",
			target: "agencies"
		},
		{
			label: "New Users Today",
			value: kpis.newUsersToday.toLocaleString(),
			subtext: `${kpis.openReports} open moderation reports`,
			icon: UserPlus,
			accent: "text-teal-400",
			target: kpis.openReports > 0 ? "moderation" : "users"
		}
	];
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-6",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5",
				children: statCards.map((card) => {
					const Icon = card.icon;
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => card.target && onNavigate(card.target),
						className: "group text-left p-4 rounded-xl bg-[#130E24] border border-[#261E40] hover:border-[#FFC84A]/50 transition-colors",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between gap-2 mb-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-xs font-semibold text-[#A59BC4] truncate",
									children: card.label
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { className: `w-4 h-4 shrink-0 ${card.accent}` })]
							}),
							loading ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-7 w-24 rounded bg-white/10 animate-pulse mb-2" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-2xl font-bold text-white font-mono tabular-nums tracking-tight",
								children: card.value
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mt-1.5 flex items-center justify-between gap-2 text-[11px] text-[#8E83B0]",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "truncate",
									children: card.subtext
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ArrowUpRight, { className: "w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-[#FFC84A] shrink-0 transition-opacity" })]
							})
						]
					}, card.label);
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl bg-[#130E24] border border-[#261E40] p-4 sm:p-5",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#241C3C]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
							className: "text-sm font-bold text-white flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Activity, { className: "w-4 h-4 text-[#FFC84A]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Platform Growth & Gift Economy Statistics" })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs text-[#988DB9] mt-0.5",
							children: "Computed in real time from Firestore registrations, gift ledger, and verified coin purchases."
						})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "inline-flex items-center rounded-lg bg-[#0B0716] border border-[#261E40] p-0.5 self-start sm:self-auto",
							children: [
								"daily",
								"weekly",
								"monthly"
							].map((p) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setPeriod(p),
								className: `px-3 py-1.5 rounded-md text-xs font-semibold capitalize whitespace-nowrap transition-colors ${period === p ? "bg-[#FFC84A] text-[#0B0716]" : "text-[#A59BC4] hover:text-white"}`,
								children: p
							}, p))
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-2 lg:grid-cols-4 gap-3 py-4 border-b border-[#241C3C]",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[11px] text-[#8E83B0] uppercase tracking-wider",
								children: "Period Registrations"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-lg font-bold text-white font-mono tabular-nums mt-0.5",
								children: periodTotals.newUsers.toLocaleString()
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[11px] text-[#8E83B0] uppercase tracking-wider",
								children: "Gifts Transferred"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-lg font-bold text-white font-mono tabular-nums mt-0.5",
								children: periodTotals.giftsCount.toLocaleString()
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[11px] text-[#8E83B0] uppercase tracking-wider",
								children: "Gift Coin Volume"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-lg font-bold text-[#FFC84A] font-mono tabular-nums mt-0.5",
								children: formatCompact(periodTotals.giftCoins)
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[11px] text-[#8E83B0] uppercase tracking-wider",
								children: "Verified Coin Purchases"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-lg font-bold text-emerald-400 font-mono tabular-nums mt-0.5",
								children: formatCompact(periodTotals.purchasedCoins)
							})] })
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 lg:grid-cols-2 gap-6 pt-5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between mb-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-xs font-semibold text-[#D6CFE9]",
								children: "New Registered Users"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "text-[11px] font-mono text-sky-400",
								children: ["Peak: ", maxUsersInBucket]
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "h-44 flex items-end gap-2 sm:gap-3 pt-4 pb-1 px-2 rounded-lg bg-[#0B0716] border border-[#221A38]",
							children: chartBuckets.map((b) => {
								const pct = Math.max(4, Math.round(b.newUsers / maxUsersInBucket * 100));
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex-1 flex flex-col items-center justify-end h-full min-w-0",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-[10px] font-mono tabular-nums text-[#B4A9D1] mb-1",
											children: b.newUsers
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "w-full flex items-end justify-center h-28",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "w-full max-w-[34px] rounded-t bg-gradient-to-t from-sky-600 to-sky-400 transition-all",
												style: { height: `${b.newUsers === 0 ? 4 : pct}%` },
												title: `${b.label}: ${b.newUsers} new users`
											})
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-[10px] text-[#8E83B0] mt-2 truncate w-full text-center",
											children: b.label
										})
									]
								}, b.key);
							})
						})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between mb-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-xs font-semibold text-[#D6CFE9]",
								children: "Gift Coins Volume"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "text-[11px] font-mono text-[#FFC84A]",
								children: ["Peak: ", formatCompact(maxGiftCoinsInBucket)]
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "h-44 flex items-end gap-2 sm:gap-3 pt-4 pb-1 px-2 rounded-lg bg-[#0B0716] border border-[#221A38]",
							children: chartBuckets.map((b) => {
								const pct = Math.max(4, Math.round(b.giftCoins / maxGiftCoinsInBucket * 100));
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex-1 flex flex-col items-center justify-end h-full min-w-0",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-[10px] font-mono tabular-nums text-[#E9D79E] mb-1",
											children: formatCompact(b.giftCoins)
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "w-full flex items-end justify-center h-28",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "w-full max-w-[34px] rounded-t bg-gradient-to-t from-amber-500 to-[#FFC84A] transition-all",
												style: { height: `${b.giftCoins === 0 ? 4 : pct}%` },
												title: `${b.label}: ${b.giftCoins.toLocaleString()} coins`
											})
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-[10px] text-[#8E83B0] mt-2 truncate w-full text-center",
											children: b.label
										})
									]
								}, b.key);
							})
						})] })]
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-1 xl:grid-cols-2 gap-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-xl bg-[#130E24] border border-[#261E40] overflow-hidden",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "px-4 py-3.5 border-b border-[#241C3C] flex items-center justify-between gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
							className: "text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Radio, { className: "w-4 h-4 text-violet-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Live Sessions Right Now" })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => onNavigate("rooms"),
							className: "text-xs font-semibold text-[#FFC84A] hover:underline whitespace-nowrap",
							children: "Manage All"
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "divide-y divide-[#211A36]",
						children: activeRooms.length === 0 && activeStreams.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "p-6 text-center text-xs text-[#8E83B0]",
							children: "No live party rooms or solo streams are active at this moment."
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [activeRooms.slice(0, 4).map((room) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "px-4 py-3 flex items-center justify-between gap-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-xs font-semibold text-white truncate",
									children: room.title
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-[11px] text-[#988DB9] truncate",
									children: [
										"Audio Room · Host: ",
										room.hostName,
										" · ID: ",
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "font-mono",
											children: room.displayId
										})
									]
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "text-right shrink-0 font-mono tabular-nums",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-xs font-semibold text-emerald-400",
									children: [room.participantsCount, " live"]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-[10px] text-[#8E83B0]",
									children: [
										"Seats ",
										room.occupiedSeats,
										"/",
										room.maxSeats
									]
								})]
							})]
						}, room.id)), activeStreams.slice(0, 3).map((stream) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "px-4 py-3 flex items-center justify-between gap-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-xs font-semibold text-white truncate",
									children: stream.title
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-[11px] text-[#988DB9] truncate",
									children: ["Solo Video · Host: ", stream.hostName]
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "text-right shrink-0 font-mono tabular-nums",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-xs font-semibold text-rose-400",
									children: [stream.viewersCount, " viewers"]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-[10px] text-[#8E83B0]",
									children: [formatCompact(stream.giftsCoinValue), " coins"]
								})]
							})]
						}, stream.id))] })
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-xl bg-[#130E24] border border-[#261E40] overflow-hidden",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "px-4 py-3.5 border-b border-[#241C3C] flex items-center justify-between gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
								className: "text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(FileClock, { className: "w-4 h-4 text-[#FFC84A]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Recent Super Admin Activity" })]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => onNavigate("moderation"),
								className: "text-xs font-semibold text-[#FFC84A] hover:underline whitespace-nowrap",
								children: "Moderation & Logs"
							})]
						}),
						kpis.openReports > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => onNavigate("moderation"),
							className: "w-full px-4 py-2.5 bg-amber-500/10 border-b border-amber-500/25 flex items-center justify-between text-xs text-amber-200 hover:bg-amber-500/15 transition-colors",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "flex items-center gap-2 font-semibold",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "w-4 h-4 text-amber-400 shrink-0" }),
									kpis.openReports,
									" open report",
									kpis.openReports === 1 ? "" : "s",
									" awaiting review"
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "font-semibold text-[#FFC84A]",
								children: "Review →"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "divide-y divide-[#211A36]",
							children: auditLogs.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "p-6 text-center text-xs text-[#8E83B0]",
								children: "No admin actions recorded yet. Every moderation or configuration change is logged here."
							}) : auditLogs.slice(0, 6).map((log) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "px-4 py-2.5 flex items-start justify-between gap-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "min-w-0",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-xs font-medium text-white truncate",
										children: log.summary || log.action
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "text-[11px] text-[#8E83B0] truncate",
										children: [
											log.action,
											" · by ",
											log.adminEmail
										]
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[10px] font-mono tabular-nums text-[#8E83B0] shrink-0",
									children: log.createdAt ? new Date(log.createdAt).toLocaleTimeString([], {
										hour: "2-digit",
										minute: "2-digit"
									}) : ""
								})]
							}, log.id))
						})
					]
				})]
			})
		]
	});
};
// src/components/screens/AdminUsersControlTab.tsx
var QUICK_COIN_PRESETS = [
	1e4,
	5e4,
	1e5,
	5e5,
	1e6,
	5e6
];
var SUSPEND_DURATIONS = [
	{
		label: "24 Hours",
		hours: 24
	},
	{
		label: "7 Days",
		hours: 168
	},
	{
		label: "30 Days",
		hours: 720
	},
	{
		label: "Permanent",
		hours: 0
	}
];
var AdminUsersControlTab = ({ onNotify, onError }) => {
	const [users, setUsers] = (0, import_react.useState)([]);
	const [loading, setLoading] = (0, import_react.useState)(true);
	const [searchQuery, setSearchQuery] = (0, import_react.useState)("");
	const [statusFilter, setStatusFilter] = (0, import_react.useState)("all");
	const [selectedUid, setSelectedUid] = (0, import_react.useState)(null);
	const [busyAction, setBusyAction] = (0, import_react.useState)(null);
	const [coinAmountInput, setCoinAmountInput] = (0, import_react.useState)("50000");
	const [coinReason, setCoinReason] = (0, import_react.useState)("Direct Admin Coin Grant");
	const [editName, setEditName] = (0, import_react.useState)("");
	const [editUsername, setEditUsername] = (0, import_react.useState)("");
	const [editLevel, setEditLevel] = (0, import_react.useState)("0");
	const [editVipLevel, setEditVipLevel] = (0, import_react.useState)("0");
	const [editSuperVipLevel, setEditSuperVipLevel] = (0, import_react.useState)("0");
	const [editVerificationTier, setEditVerificationTier] = (0, import_react.useState)("none");
	const [editVerifiedTag, setEditVerifiedTag] = (0, import_react.useState)("");
	const [enforcementReason, setEnforcementReason] = (0, import_react.useState)("");
	const [suspendHours, setSuspendHours] = (0, import_react.useState)(24);
	const [manualDeviceIdInput, setManualDeviceIdInput] = (0, import_react.useState)("");
	(0, import_react.useEffect)(() => {
		setLoading(true);
		const unsub = subscribeAllUsersForAdmin((list) => {
			setUsers(list);
			setLoading(false);
		}, (errMsg) => {
			setLoading(false);
			onError(errMsg);
		});
		return () => unsub();
	}, [onError]);
	const selectedUser = (0, import_react.useMemo)(() => users.find((u) => u.uid === selectedUid) || null, [users, selectedUid]);
	(0, import_react.useEffect)(() => {
		if (!selectedUser) return;
		setEditName(selectedUser.fullName);
		setEditUsername(selectedUser.username.replace(/^@/, ""));
		setEditLevel(String(selectedUser.level));
		setEditVipLevel(String(selectedUser.vipLevel));
		setEditSuperVipLevel(String(selectedUser.superVipLevel));
		setEditVerificationTier(selectedUser.verificationTier);
		setEditVerifiedTag(selectedUser.verifiedTag);
		setEnforcementReason(selectedUser.blockReason || selectedUser.suspendReason || "");
		setManualDeviceIdInput(selectedUser.lastDeviceId || "");
	}, [selectedUser?.uid]);
	const stats = (0, import_react.useMemo)(() => {
		const now = Date.now();
		let online = 0;
		let blocked = 0;
		let suspended = 0;
		let deviceBanned = 0;
		let vip = 0;
		users.forEach((u) => {
			if (u.isOnline) online += 1;
			if (u.isBlocked || u.accountStatus === "blocked") blocked += 1;
			if (u.accountStatus === "suspended" && (!u.suspendedUntil || u.suspendedUntil > now)) suspended += 1;
			if (u.isDeviceBanned) deviceBanned += 1;
			if (u.vipLevel > 0 || u.superVipLevel > 0) vip += 1;
		});
		return {
			total: users.length,
			online,
			blocked,
			suspended,
			deviceBanned,
			vip
		};
	}, [users]);
	const filteredUsers = (0, import_react.useMemo)(() => {
		const q = searchQuery.trim().toLowerCase();
		const now = Date.now();
		return users.filter((u) => {
			if (statusFilter === "active") {
				if (u.isBlocked || u.accountStatus === "blocked" || u.accountStatus === "suspended" || u.isDeviceBanned) return false;
			} else if (statusFilter === "blocked") {
				if (!u.isBlocked && u.accountStatus !== "blocked") return false;
			} else if (statusFilter === "suspended") {
				if (u.accountStatus !== "suspended" || u.suspendedUntil > 0 && u.suspendedUntil <= now) return false;
			} else if (statusFilter === "device_banned") {
				if (!u.isDeviceBanned) return false;
			} else if (statusFilter === "vip") {
				if (u.vipLevel <= 0 && u.superVipLevel <= 0) return false;
			}
			if (!q) return true;
			return u.fullName.toLowerCase().includes(q) || u.username.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || u.displayId.toLowerCase().includes(q) || u.uid.toLowerCase().includes(q) || u.lastDeviceId.toLowerCase().includes(q);
		});
	}, [
		users,
		searchQuery,
		statusFilter
	]);
	const handleCoinAction = async (mode) => {
		if (!selectedUser) return;
		const amt = Math.trunc(Number(coinAmountInput));
		if (!Number.isFinite(amt) || mode !== "set" && amt <= 0 || amt < 0) {
			onError("Please enter a valid coin amount.");
			return;
		}
		setBusyAction(`coins_${mode}`);
		const res = await adminAdjustUserCoins({
			targetUid: selectedUser.uid,
			amount: amt,
			mode,
			reason: coinReason
		});
		setBusyAction(null);
		if (res.success) onNotify(`${selectedUser.fullName}: Coin balance updated to ${(res.newBalance ?? 0).toLocaleString()} coins.`);
		else onError(res.error || "Failed to adjust coins.");
	};
	const handleSaveProfileAndProgression = async (e) => {
		e.preventDefault();
		if (!selectedUser) return;
		setBusyAction("save_profile");
		const res = await adminEditUserProfileAndProgression({
			targetUid: selectedUser.uid,
			fullName: editName,
			username: editUsername,
			level: Number(editLevel),
			vipLevel: Number(editVipLevel),
			superVipLevel: Number(editSuperVipLevel),
			verificationTier: editVerificationTier,
			verifiedTag: editVerifiedTag,
			reason: "Admin direct profile, level & VIP update"
		});
		setBusyAction(null);
		if (res.success) onNotify(`Saved ${editName.trim()} (@${editUsername.replace(/^@/, "")}) · Lv.${editLevel} · VIP ${editVipLevel}`);
		else onError(res.error || "Failed to update user profile.");
	};
	const handleToggleBlock = async (blocked) => {
		if (!selectedUser) return;
		setBusyAction("block");
		const res = await adminSetUserBlockStatus({
			targetUid: selectedUser.uid,
			targetName: selectedUser.fullName,
			blocked,
			reason: enforcementReason || (blocked ? "Blocked by Lenzo Administration" : "Unblocked by Administration")
		});
		setBusyAction(null);
		if (res.success) onNotify(blocked ? `Blocked ${selectedUser.fullName}.` : `Unblocked ${selectedUser.fullName}.`);
		else onError(res.error || "Failed to update block status.");
	};
	const handleToggleSuspend = async (suspended) => {
		if (!selectedUser) return;
		setBusyAction("suspend");
		const res = await adminSetUserSuspension({
			targetUid: selectedUser.uid,
			targetName: selectedUser.fullName,
			suspended,
			durationHours: suspendHours,
			reason: enforcementReason || (suspended ? "ID Suspended by Lenzo Administration" : "Suspension lifted")
		});
		setBusyAction(null);
		if (res.success) onNotify(suspended ? `Suspended ${selectedUser.fullName} (${suspendHours === 0 ? "Permanent" : `${suspendHours}h`}).` : `Restored ${selectedUser.fullName} from suspension.`);
		else onError(res.error || "Failed to update suspension status.");
	};
	const handleBanOrUnbanDevice = async (ban) => {
		if (!selectedUser) return;
		const deviceId = (manualDeviceIdInput || selectedUser.lastDeviceId || "").trim();
		if (!deviceId) {
			onError("No Device ID recorded yet for this account. Enter a Device ID manually or wait for user sign-in.");
			return;
		}
		setBusyAction("device_ban");
		const res = ban ? await adminBanDevice({
			deviceId,
			targetUid: selectedUser.uid,
			targetUserName: selectedUser.fullName,
			targetUserEmail: selectedUser.email,
			reason: enforcementReason || "Device permanently banned by Lenzo Administration"
		}) : await adminUnbanDevice({
			deviceId,
			targetUid: selectedUser.uid,
			targetUserName: selectedUser.fullName
		});
		setBusyAction(null);
		if (res.success) onNotify(ban ? `Device ${deviceId} banned immediately.` : `Device ${deviceId} unbanned.`);
		else onError(res.error || "Device ban action failed.");
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-4",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "grid grid-cols-3 sm:grid-cols-6 gap-2",
				children: [
					{
						label: "Total IDs",
						value: stats.total,
						color: "text-white",
						bg: "bg-white/[0.04]"
					},
					{
						label: "Online",
						value: stats.online,
						color: "text-emerald-300",
						bg: "bg-emerald-500/10"
					},
					{
						label: "VIP Users",
						value: stats.vip,
						color: "text-[#FFC84A]",
						bg: "bg-amber-500/10"
					},
					{
						label: "Blocked",
						value: stats.blocked,
						color: "text-rose-300",
						bg: "bg-rose-500/10"
					},
					{
						label: "Suspended",
						value: stats.suspended,
						color: "text-orange-300",
						bg: "bg-orange-500/10"
					},
					{
						label: "Device Ban",
						value: stats.deviceBanned,
						color: "text-fuchsia-300",
						bg: "bg-fuchsia-500/10"
					}
				].map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: `p-2.5 rounded-xl border border-white/10 ${item.bg} text-center`,
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: `text-base font-black font-mono tabular-nums ${item.color}`,
						children: item.value.toLocaleString()
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "text-[10px] font-bold text-[#B9AECF] uppercase tracking-wider",
						children: item.label
					})]
				}, item.label))
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-2.5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "relative",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "w-4 h-4 text-[#B9AECF] absolute left-3.5 top-1/2 -translate-y-1/2" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "text",
							value: searchQuery,
							onChange: (e) => setSearchQuery(e.target.value),
							placeholder: "Search by Name, @username, Email, Lenzo ID (LP...), UID or Device ID...",
							className: "w-full pl-10 pr-9 py-2.5 rounded-xl bg-black/45 border border-white/15 text-xs text-white placeholder:text-[#9A8DB5] focus:outline-none focus:border-[#FFC84A]/60"
						}),
						searchQuery && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => setSearchQuery(""),
							className: "absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#B9AECF] hover:text-white",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-3.5 h-3.5" })
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5",
					children: [
						{
							id: "all",
							label: `All IDs (${stats.total})`
						},
						{
							id: "active",
							label: "Active"
						},
						{
							id: "vip",
							label: `VIP (${stats.vip})`
						},
						{
							id: "blocked",
							label: `Blocked (${stats.blocked})`
						},
						{
							id: "suspended",
							label: `Suspended (${stats.suspended})`
						},
						{
							id: "device_banned",
							label: `Device Banned (${stats.deviceBanned})`
						}
					].map((f) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => setStatusFilter(f.id),
						className: `px-3 py-1.5 rounded-xl text-[11px] font-extrabold whitespace-nowrap transition-all ${statusFilter === f.id ? "bg-[#FFC84A] text-[#090611]" : "bg-white/[0.06] text-[#C5B9DE] hover:text-white"}`,
						children: f.label
					}, f.id))
				})]
			}),
			loading ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "py-12 flex flex-col items-center gap-2 text-xs text-[#B9AECF]",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: "w-6 h-6 animate-spin text-[#FFC84A]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Streaming all user accounts in real time..." })]
			}) : filteredUsers.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "py-12 text-center rounded-2xl bg-white/[0.03] border border-white/10 space-y-1.5",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Users, { className: "w-8 h-8 text-[#B9AECF]/50 mx-auto" }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-xs font-bold text-white",
						children: "No matching user accounts found"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-[11px] text-[#B9AECF]",
						children: "Try clearing your search or status filter."
					})
				]
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "space-y-2.5",
				children: filteredUsers.map((u) => {
					const isSuspendedActive = u.accountStatus === "suspended" && (!u.suspendedUntil || u.suspendedUntil > Date.now());
					const isSelected = selectedUid === u.uid;
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: `p-3.5 rounded-2xl border transition-all ${isSelected ? "bg-[#21103C] border-[#FFC84A]/60 shadow-[0_0_24px_rgba(255,200,74,0.12)]" : "bg-[#160B2B] border-white/10 hover:border-white/20"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-start justify-between gap-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-start gap-3 min-w-0 flex-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "relative shrink-0",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
										src: u.profileImage || "https://api.dicebear.com/7.x/avataaars/svg?seed=" + u.uid,
										alt: u.fullName,
										className: "w-11 h-11 rounded-full object-cover border border-white/15 bg-black/40"
									}), u.isOnline && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#160B2B] absolute -bottom-0.5 -right-0.5" })]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "min-w-0 flex-1 space-y-1",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center gap-1.5 flex-wrap",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "text-sm font-black text-white truncate max-w-[180px]",
													children: u.fullName
												}),
												u.verificationTier === "gold" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(VerifiedTick, {
													tier: "gold",
													size: "xs"
												}),
												u.verificationTier === "blue" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(VerifiedTick, {
													tier: "blue",
													size: "xs"
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LevelBadge, {
													level: u.level,
													size: "xs"
												}),
												u.vipLevel > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(VipTierBadge, {
													tier: u.vipLevel,
													size: "xs"
												}),
												u.superVipLevel > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SuperVipTierBadge, {
													tier: u.superVipLevel,
													size: "xs"
												})
											]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center gap-2 flex-wrap text-[11px] text-[#C5B9DE]",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "font-semibold text-[#E8DEFA]",
													children: u.username
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "·" }),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "font-mono text-[#FFC84A]",
													children: u.displayId
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "·" }),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "truncate max-w-[190px]",
													children: u.email || "No email"
												})
											]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center gap-2 flex-wrap text-[11px]",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-400/25 text-[#FFC84A] font-mono font-bold tabular-nums",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Coins, { className: "w-3 h-3" }), u.coins.toLocaleString()]
												}),
												u.lastDeviceId && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/[0.06] text-[#B9AECF] font-mono text-[10px]",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Smartphone, { className: "w-3 h-3 text-sky-400" }), u.lastDeviceId.slice(0, 14)]
												}),
												u.isBlocked && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "px-2 py-0.5 rounded-lg bg-rose-500/20 border border-rose-400/40 text-rose-200 text-[10px] font-black uppercase",
													children: "BLOCKED"
												}),
												isSuspendedActive && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "px-2 py-0.5 rounded-lg bg-orange-500/20 border border-orange-400/40 text-orange-200 text-[10px] font-black uppercase",
													children: "SUSPENDED"
												}),
												u.isDeviceBanned && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "px-2 py-0.5 rounded-lg bg-fuchsia-500/25 border border-fuchsia-400/45 text-fuchsia-200 text-[10px] font-black uppercase",
													children: "DEVICE BANNED"
												})
											]
										})
									]
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => setSelectedUid(isSelected ? null : u.uid),
								className: `px-3 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 shrink-0 transition-all ${isSelected ? "bg-white/15 text-white" : "bg-gradient-to-r from-[#FFC84A] to-[#F59E0B] text-[#090611] hover:brightness-110"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(PenLine, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isSelected ? "Close" : "Control" })]
							})]
						}), isSelected && selectedUser && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mt-4 pt-4 border-t border-white/10 space-y-4",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "grid grid-cols-1 sm:grid-cols-2 gap-2 p-2.5 rounded-xl bg-black/40 border border-white/[0.07] text-[10px] font-mono text-[#B9AECF]",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "truncate",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "text-[#8E81AA]",
												children: "UID:"
											}),
											" ",
											selectedUser.uid
										]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "truncate",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "text-[#8E81AA]",
												children: "Device:"
											}),
											" ",
											selectedUser.lastDeviceId ? `${selectedUser.lastDeviceId} (${selectedUser.lastDeviceInfo || "Registered"})` : "Not recorded yet"
										]
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "p-3.5 rounded-2xl bg-black/35 border border-amber-400/25 space-y-2.5",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center justify-between gap-2 flex-wrap",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
												className: "text-xs font-black text-[#FFC84A] uppercase tracking-wider flex items-center gap-1.5",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Coins, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Direct User Coins Control" })]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
												className: "text-xs font-mono font-black text-white tabular-nums",
												children: [
													"Balance: ",
													selectedUser.coins.toLocaleString(),
													" coins"
												]
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "flex items-center gap-1.5 flex-wrap",
											children: QUICK_COIN_PRESETS.map((preset) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
												type: "button",
												onClick: () => setCoinAmountInput(String(preset)),
												className: "px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-[11px] font-mono font-bold text-[#FFC84A]",
												children: ["+", preset >= 1e6 ? `${preset / 1e6}M` : `${preset / 1e3}K`]
											}, preset))
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "grid grid-cols-1 sm:grid-cols-2 gap-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												type: "number",
												min: "0",
												value: coinAmountInput,
												onChange: (e) => setCoinAmountInput(e.target.value),
												placeholder: "Enter coins amount",
												className: "px-3 py-2 rounded-xl bg-black/55 border border-white/15 text-xs text-white font-mono"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												type: "text",
												value: coinReason,
												onChange: (e) => setCoinReason(e.target.value),
												placeholder: "Reason / Note",
												className: "px-3 py-2 rounded-xl bg-black/55 border border-white/15 text-xs text-white"
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center gap-2 flex-wrap",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
													type: "button",
													disabled: busyAction !== null,
													onClick: () => void handleCoinAction("add"),
													className: "flex-1 min-w-[110px] py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-black flex items-center justify-center gap-1.5 disabled:opacity-50",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: busyAction === "coins_add" ? "Adding..." : "Add Coins" })]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													disabled: busyAction !== null,
													onClick: () => void handleCoinAction("deduct"),
													className: "px-3.5 py-2 rounded-xl bg-rose-600/30 hover:bg-rose-600/45 border border-rose-400/35 text-rose-200 text-xs font-black disabled:opacity-50",
													children: busyAction === "coins_deduct" ? "..." : "Deduct"
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													disabled: busyAction !== null,
													onClick: () => void handleCoinAction("set"),
													className: "px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold disabled:opacity-50",
													children: busyAction === "coins_set" ? "..." : "Set Exact"
												})
											]
										})
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
									onSubmit: handleSaveProfileAndProgression,
									className: "p-3.5 rounded-2xl bg-black/35 border border-fuchsia-400/25 space-y-3",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
											className: "text-xs font-black text-fuchsia-300 uppercase tracking-wider flex items-center gap-1.5",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Crown, { className: "w-4 h-4 text-[#FFC84A]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Edit Name, Username, Level (0–100) & VIP" })]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "grid grid-cols-1 sm:grid-cols-2 gap-2.5",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
													className: "text-[10px] font-bold text-[#B9AECF] block mb-1",
													children: "Display Name"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													type: "text",
													value: editName,
													onChange: (e) => setEditName(e.target.value),
													maxLength: 60,
													className: "w-full px-3 py-2 rounded-xl bg-black/55 border border-white/15 text-xs text-white"
												})] }),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
													className: "text-[10px] font-bold text-[#B9AECF] block mb-1",
													children: "Username (without @)"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "relative",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
														className: "absolute left-3 top-1/2 -translate-y-1/2 text-xs text-[#9A8DB5]",
														children: "@"
													}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
														type: "text",
														value: editUsername,
														onChange: (e) => setEditUsername(e.target.value.replace(/^@+/, "")),
														maxLength: 36,
														className: "w-full pl-7 pr-3 py-2 rounded-xl bg-black/55 border border-white/15 text-xs text-white"
													})]
												})] }),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
													className: "text-[10px] font-bold text-[#B9AECF] block mb-1",
													children: "Level (0 – 100)"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													type: "number",
													min: 0,
													max: 100,
													value: editLevel,
													onChange: (e) => setEditLevel(e.target.value),
													className: "w-full px-3 py-2 rounded-xl bg-black/55 border border-white/15 text-xs text-white font-mono"
												})] }),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "grid grid-cols-2 gap-2",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
														className: "text-[10px] font-bold text-[#B9AECF] block mb-1",
														children: "VIP (0–12)"
													}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
														value: editVipLevel,
														onChange: (e) => setEditVipLevel(e.target.value),
														className: "w-full px-2.5 py-2 rounded-xl bg-black/70 border border-white/15 text-xs text-white",
														children: Array.from({ length: 13 }, (_, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
															value: i,
															children: i === 0 ? "No VIP" : `VIP ${i}`
														}, i))
													})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
														className: "text-[10px] font-bold text-[#B9AECF] block mb-1",
														children: "Super VIP (0–6)"
													}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
														value: editSuperVipLevel,
														onChange: (e) => setEditSuperVipLevel(e.target.value),
														className: "w-full px-2.5 py-2 rounded-xl bg-black/70 border border-white/15 text-xs text-white",
														children: Array.from({ length: 7 }, (_, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
															value: i,
															children: i === 0 ? "None" : `SVIP ${i}`
														}, i))
													})] })]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
													className: "text-[10px] font-bold text-[#B9AECF] block mb-1",
													children: "Verification Tick"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
													value: editVerificationTier,
													onChange: (e) => setEditVerificationTier(e.target.value),
													className: "w-full px-3 py-2 rounded-xl bg-black/70 border border-white/15 text-xs text-white",
													children: [
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
															value: "none",
															children: "None / Standard"
														}),
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
															value: "blue",
															children: "Blue Tick — Respect"
														}),
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
															value: "gold",
															children: "Golden Tick — Legend"
														})
													]
												})] }),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
													className: "text-[10px] font-bold text-[#B9AECF] block mb-1",
													children: "Custom Verified Tag (Optional)"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													type: "text",
													value: editVerifiedTag,
													onChange: (e) => setEditVerifiedTag(e.target.value),
													maxLength: 32,
													placeholder: "e.g. Official, Legend",
													className: "w-full px-3 py-2 rounded-xl bg-black/55 border border-white/15 text-xs text-white"
												})] })
											]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "submit",
											disabled: busyAction !== null,
											className: "w-full py-2.5 rounded-xl bg-gradient-to-r from-[#8B20FF] to-[#F328D5] hover:brightness-110 text-white text-xs font-black flex items-center justify-center gap-1.5 disabled:opacity-50",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Save, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: busyAction === "save_profile" ? "Saving Live Changes..." : "Save Profile, Level & VIP (Real-Time)" })]
										})
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "p-3.5 rounded-2xl bg-black/35 border border-rose-500/25 space-y-3",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
											className: "text-xs font-black text-rose-300 uppercase tracking-wider flex items-center gap-1.5",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldAlert, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Block User, Suspend ID & Device Ban" })]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "text",
											value: enforcementReason,
											onChange: (e) => setEnforcementReason(e.target.value),
											placeholder: "Enforcement reason shown to user (e.g. Policy violation, Spam, Fraud)...",
											className: "w-full px-3 py-2 rounded-xl bg-black/55 border border-white/15 text-xs text-white"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center gap-1.5 flex-wrap",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "text-[10px] font-bold text-[#B9AECF] mr-1",
												children: "Suspend Duration:"
											}), SUSPEND_DURATIONS.map((opt) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												onClick: () => setSuspendHours(opt.hours),
												className: `px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${suspendHours === opt.hours ? "bg-orange-500 text-black" : "bg-white/[0.07] text-[#C5B9DE] hover:text-white"}`,
												children: opt.label
											}, opt.label))]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "grid grid-cols-1 sm:grid-cols-2 gap-2",
											children: [selectedUser.isBlocked ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
												type: "button",
												disabled: busyAction !== null,
												onClick: () => void handleToggleBlock(false),
												className: "py-2.5 px-3 rounded-xl bg-emerald-600/25 hover:bg-emerald-600/35 border border-emerald-400/40 text-emerald-200 text-xs font-black flex items-center justify-center gap-1.5",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LockOpen, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Unblock User" })]
											}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
												type: "button",
												disabled: busyAction !== null,
												onClick: () => void handleToggleBlock(true),
												className: "py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black flex items-center justify-center gap-1.5",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Ban, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Block User Permanently" })]
											}), selectedUser.accountStatus === "suspended" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
												type: "button",
												disabled: busyAction !== null,
												onClick: () => void handleToggleSuspend(false),
												className: "py-2.5 px-3 rounded-xl bg-emerald-600/25 hover:bg-emerald-600/35 border border-emerald-400/40 text-emerald-200 text-xs font-black flex items-center justify-center gap-1.5",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Unsuspend ID" })]
											}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
												type: "button",
												disabled: busyAction !== null,
												onClick: () => void handleToggleSuspend(true),
												className: "py-2.5 px-3 rounded-xl bg-orange-500/25 hover:bg-orange-500/35 border border-orange-400/45 text-orange-200 text-xs font-black flex items-center justify-center gap-1.5",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CirclePause, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
													"Suspend ID (",
													suspendHours === 0 ? "Permanent" : `${suspendHours >= 24 ? `${Math.round(suspendHours / 24)}d` : `${suspendHours}h`}`,
													")"
												] })]
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "pt-2 border-t border-white/10 space-y-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex items-center gap-2",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													type: "text",
													value: manualDeviceIdInput,
													onChange: (e) => setManualDeviceIdInput(e.target.value),
													placeholder: "User Device ID (auto-filled on login)",
													className: "flex-1 min-w-0 px-3 py-2 rounded-xl bg-black/55 border border-white/15 text-xs text-white font-mono"
												}), selectedUser.isDeviceBanned ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
													type: "button",
													disabled: busyAction !== null,
													onClick: () => void handleBanOrUnbanDevice(false),
													className: "px-3.5 py-2 rounded-xl bg-emerald-600/25 hover:bg-emerald-600/35 border border-emerald-400/40 text-emerald-200 text-xs font-black flex items-center gap-1.5 shrink-0",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Unban Device" })]
												}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
													type: "button",
													disabled: busyAction !== null,
													onClick: () => void handleBanOrUnbanDevice(true),
													className: "px-3.5 py-2 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-xs font-black flex items-center gap-1.5 shrink-0",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Smartphone, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Ban Device" })]
												})]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
												className: "text-[10px] text-[#A59AB8]",
												children: "Device Ban immediately locks out this device across all accounts in real time until unbanned."
											})]
										})
									]
								})
							]
						})]
					}, u.uid);
				})
			})
		]
	});
};
// src/components/admin/AdminUsersAndActivitySection.tsx
var AdminUsersAndActivitySection = ({ users, onNotify, onError }) => {
	const [view, setView] = (0, import_react.useState)("directory");
	const [lookupQuery, setLookupQuery] = (0, import_react.useState)("");
	const [inspectedUser, setInspectedUser] = (0, import_react.useState)(null);
	const [history, setHistory] = (0, import_react.useState)(null);
	const [loadingHistory, setLoadingHistory] = (0, import_react.useState)(false);
	const matchingUsers = (0, import_react.useMemo)(() => {
		const q = lookupQuery.trim().toLowerCase();
		if (!q) return users.slice(0, 20);
		return users.filter((u) => u.uid.toLowerCase().includes(q) || u.displayId.toLowerCase().includes(q) || u.fullName.toLowerCase().includes(q) || u.username.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)).slice(0, 20);
	}, [users, lookupQuery]);
	const handleInspectUser = async (user) => {
		setInspectedUser(user);
		setLoadingHistory(true);
		try {
			const data = await fetchUserTransactionHistory(user.uid);
			setHistory(data);
		} catch (err) {
			onError(err?.message || "Unable to load user transaction history.");
			setHistory({
				walletTransactions: [],
				giftTransactions: [],
				reportsAgainst: []
			});
		} finally {
			setLoadingHistory(false);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-4",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "inline-flex rounded-lg bg-[#0B0716] border border-[#261E40] p-0.5",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				type: "button",
				onClick: () => setView("directory"),
				className: `px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${view === "directory" ? "bg-[#FFC84A] text-[#0B0716]" : "text-[#A59BC4] hover:text-white"}`,
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Users, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
					"Users Control (",
					users.length,
					")"
				] })]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				type: "button",
				onClick: () => setView("activity_inspector"),
				className: `px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${view === "activity_inspector" ? "bg-[#FFC84A] text-[#0B0716]" : "text-[#A59BC4] hover:text-white"}`,
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(History, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Activity & Transaction History" })]
			})]
		}), view === "directory" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AdminUsersControlTab, {
			onNotify,
			onError
		}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "grid grid-cols-1 lg:grid-cols-12 gap-4",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "lg:col-span-4 rounded-xl bg-[#130E24] border border-[#261E40] overflow-hidden flex flex-col max-h-[680px]",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "p-3 border-b border-[#241C3C]",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "relative",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "w-3.5 h-3.5 text-[#8E83B0] absolute left-3 top-1/2 -translate-y-1/2" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "text",
							value: lookupQuery,
							onChange: (e) => setLookupQuery(e.target.value),
							placeholder: "Find user by UID, name, username...",
							className: "w-full pl-8 pr-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white placeholder-[#7C719D] focus:outline-none focus:border-[#FFC84A]"
						})]
					})
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "divide-y divide-[#211A36] overflow-y-auto flex-1",
					children: matchingUsers.map((u) => {
						const active = inspectedUser?.uid === u.uid;
						return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => handleInspectUser(u),
							className: `w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors ${active ? "bg-[#FFC84A]/15 border-l-2 border-[#FFC84A]" : "hover:bg-white/[0.03]"}`,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-xs font-semibold text-white truncate",
									children: u.fullName
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-[11px] font-mono text-[#8E83B0] truncate",
									children: [
										u.username,
										" · ",
										u.displayId
									]
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "text-right shrink-0 font-mono tabular-nums",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[11px] text-[#FFC84A]",
									children: u.coins.toLocaleString()
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-[10px] text-[#8E83B0]",
									children: ["Lv.", u.level]
								})]
							})]
						}, u.uid);
					})
				})]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "lg:col-span-8 space-y-4",
				children: !inspectedUser ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "p-10 rounded-xl bg-[#130E24] border border-[#261E40] text-center text-xs text-[#8E83B0]",
					children: "Select any registered user from the left to inspect their live wallet transactions, gift history, and moderation reports."
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "p-4 rounded-xl bg-[#130E24] border border-[#261E40] flex flex-wrap items-center justify-between gap-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-sm font-bold text-white",
							children: inspectedUser.fullName
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "text-xs font-mono text-[#988DB9]",
							children: [
								"UID: ",
								inspectedUser.uid,
								" · ",
								inspectedUser.email
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "text-[11px] text-[#8E83B0] mt-1",
							children: [
								"Registered:",
								" ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "font-mono",
									children: inspectedUser.createdAt ? new Date(inspectedUser.createdAt).toLocaleDateString() : "Unknown"
								}),
								" ",
								"· Status:",
								" ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "uppercase font-semibold text-[#FFC84A]",
									children: inspectedUser.accountStatus
								})
							]
						})
					] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-4 font-mono tabular-nums text-xs",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[10px] text-[#8E83B0]",
								children: "COINS"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-sm font-bold text-[#FFC84A]",
								children: inspectedUser.coins.toLocaleString()
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[10px] text-[#8E83B0]",
								children: "DIAMONDS"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-sm font-bold text-sky-400",
								children: inspectedUser.diamonds.toLocaleString()
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[10px] text-[#8E83B0]",
								children: "LEVEL"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "text-sm font-bold text-white",
								children: ["Lv.", inspectedUser.level]
							})] })
						]
					})]
				}), loadingHistory ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "p-8 rounded-xl bg-[#130E24] border border-[#261E40] text-center text-xs text-[#8E83B0]",
					children: "Loading Firestore transaction & moderation records..."
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl bg-[#130E24] border border-[#261E40] overflow-hidden",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "px-4 py-2.5 border-b border-[#241C3C] text-xs font-bold text-white flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Wallet, { className: "w-3.5 h-3.5 text-[#FFC84A]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
								"Wallet Transactions (",
								history?.walletTransactions.length || 0,
								")"
							] })]
						}), !history?.walletTransactions.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "p-5 text-center text-xs text-[#8E83B0]",
							children: "No wallet transactions found."
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "divide-y divide-[#211A36] max-h-60 overflow-y-auto text-xs",
							children: history.walletTransactions.map((tx) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "px-4 py-2.5 flex items-center justify-between gap-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "min-w-0",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-white font-medium truncate",
										children: tx.description || tx.category
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "text-[10px] font-mono text-[#8E83B0]",
										children: [
											tx.category,
											" · ",
											tx.createdAt ? new Date(tx.createdAt).toLocaleString() : ""
										]
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-right font-mono tabular-nums shrink-0",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: tx.amount >= 0 ? "text-emerald-400 font-semibold" : "text-rose-400 font-semibold",
										children: [tx.amount >= 0 ? "+" : "", tx.amount.toLocaleString()]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "text-[10px] text-[#8E83B0]",
										children: ["Bal: ", tx.balanceAfter.toLocaleString()]
									})]
								})]
							}, tx.id))
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl bg-[#130E24] border border-[#261E40] overflow-hidden",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "px-4 py-2.5 border-b border-[#241C3C] text-xs font-bold text-white flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Gift, { className: "w-3.5 h-3.5 text-fuchsia-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
								"Gift Activity (",
								history?.giftTransactions.length || 0,
								")"
							] })]
						}), !history?.giftTransactions.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "p-5 text-center text-xs text-[#8E83B0]",
							children: "No gift activity found."
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "divide-y divide-[#211A36] max-h-60 overflow-y-auto text-xs",
							children: history.giftTransactions.map((g) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "px-4 py-2.5 flex items-center justify-between gap-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "min-w-0",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "text-white font-medium",
										children: [
											g.direction === "sent" ? "Sent" : "Received",
											" ",
											g.giftName
										]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "text-[10px] font-mono text-[#8E83B0] truncate",
										children: [
											g.direction === "sent" ? "To" : "From",
											": ",
											g.counterpartyId
										]
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-right font-mono tabular-nums shrink-0",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "text-[#FFC84A] font-semibold",
										children: [g.coinAmount.toLocaleString(), " coins"]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-[10px] text-[#8E83B0]",
										children: g.createdAt ? new Date(g.createdAt).toLocaleDateString() : ""
									})]
								})]
							}, g.id))
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl bg-[#130E24] border border-[#261E40] overflow-hidden",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "px-4 py-2.5 border-b border-[#241C3C] text-xs font-bold text-white flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldAlert, { className: "w-3.5 h-3.5 text-amber-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
								"Moderation Reports Targeting User (",
								history?.reportsAgainst.length || 0,
								")"
							] })]
						}), !history?.reportsAgainst.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "p-5 text-center text-xs text-[#8E83B0]",
							children: "No reports filed against this user."
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "divide-y divide-[#211A36] text-xs",
							children: history.reportsAgainst.map((r) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "px-4 py-2.5 flex items-center justify-between gap-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "min-w-0",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-white font-medium",
										children: r.reason
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-[11px] text-[#8E83B0] truncate",
										children: r.details || r.actionTaken
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[11px] font-mono uppercase text-amber-400 shrink-0",
									children: r.status
								})]
							}, r.id))
						})]
					})
				] })] })
			})]
		})]
	});
};
// src/components/admin/AdminLiveRoomsSection.tsx
var AdminLiveRoomsSection = ({ activeRooms, activeStreams, reports, onRefreshBackend, onNotify, onError }) => {
	const [filter, setFilter] = (0, import_react.useState)("all");
	const [searchQuery, setSearchQuery] = (0, import_react.useState)("");
	const [endingTarget, setEndingTarget] = (0, import_react.useState)(null);
	const [endReason, setEndReason] = (0, import_react.useState)("Ended by Super Admin for policy / safety moderation.");
	const [busyId, setBusyId] = (0, import_react.useState)(null);
	const openReportsByTarget = (0, import_react.useMemo)(() => {
		const map = /* @__PURE__ */ new Map();
		for (const r of reports) {
			if (r.status === "resolved" || r.status === "dismissed") continue;
			if (r.targetType === "room" || r.targetType === "stream") {
				const list = map.get(r.targetId) || [];
				list.push(r);
				map.set(r.targetId, list);
			}
		}
		return map;
	}, [reports]);
	const filteredRooms = (0, import_react.useMemo)(() => {
		if (filter === "live_streams") return [];
		const q = searchQuery.trim().toLowerCase();
		return activeRooms.filter((r) => {
			if (filter === "reported" && !openReportsByTarget.has(r.id)) return false;
			if (!q) return true;
			return r.id.toLowerCase().includes(q) || r.displayId.toLowerCase().includes(q) || r.title.toLowerCase().includes(q) || r.hostName.toLowerCase().includes(q) || r.hostId.toLowerCase().includes(q) || r.category.toLowerCase().includes(q);
		});
	}, [
		activeRooms,
		filter,
		searchQuery,
		openReportsByTarget
	]);
	const filteredStreams = (0, import_react.useMemo)(() => {
		if (filter === "party_rooms") return [];
		const q = searchQuery.trim().toLowerCase();
		return activeStreams.filter((s) => {
			if (filter === "reported" && !openReportsByTarget.has(s.id)) return false;
			if (!q) return true;
			return s.id.toLowerCase().includes(q) || s.title.toLowerCase().includes(q) || s.hostName.toLowerCase().includes(q) || s.hostId.toLowerCase().includes(q) || s.category.toLowerCase().includes(q);
		});
	}, [
		activeStreams,
		filter,
		searchQuery,
		openReportsByTarget
	]);
	const totalParticipants = (0, import_react.useMemo)(() => activeRooms.reduce((sum, r) => sum + (r.participantsCount || 0), 0) + activeStreams.reduce((sum, s) => sum + (s.viewersCount || 0), 0), [activeRooms, activeStreams]);
	const handleConfirmEnd = async () => {
		if (!endingTarget) return;
		setBusyId(endingTarget.id);
		const res = endingTarget.kind === "room" ? await adminEndPartyRoom({
			roomId: endingTarget.id,
			roomTitle: endingTarget.title,
			reason: endReason
		}) : await adminEndLiveStream({
			streamId: endingTarget.id,
			streamTitle: endingTarget.title,
			reason: endReason
		});
		setBusyId(null);
		if (res.success) {
			onNotify(`${endingTarget.kind === "room" ? "Party Room" : "Live Stream"} "${endingTarget.title}" ended immediately.`);
			setEndingTarget(null);
			onRefreshBackend();
		} else onError(res.error || "Failed to terminate session.");
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-5",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-2 lg:grid-cols-4 gap-3",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "p-3.5 rounded-xl bg-[#130E24] border border-[#261E40]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-[11px] text-[#988DB9]",
							children: "Active Party Rooms"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-xl font-bold text-white font-mono tabular-nums mt-1",
							children: activeRooms.length
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "p-3.5 rounded-xl bg-[#130E24] border border-[#261E40]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-[11px] text-[#988DB9]",
							children: "Active Live Streams"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-xl font-bold text-rose-400 font-mono tabular-nums mt-1",
							children: activeStreams.length
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "p-3.5 rounded-xl bg-[#130E24] border border-[#261E40]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-[11px] text-[#988DB9]",
							children: "Live Audience Total"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-xl font-bold text-emerald-400 font-mono tabular-nums mt-1",
							children: totalParticipants.toLocaleString()
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "p-3.5 rounded-xl bg-[#130E24] border border-[#261E40]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-[11px] text-[#988DB9]",
							children: "Reported Sessions"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-xl font-bold text-amber-400 font-mono tabular-nums mt-1",
							children: openReportsByTarget.size
						})]
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-col md:flex-row md:items-center justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "relative flex-1 max-w-md",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "w-4 h-4 text-[#8E83B0] absolute left-3 top-1/2 -translate-y-1/2" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						type: "text",
						value: searchQuery,
						onChange: (e) => setSearchQuery(e.target.value),
						placeholder: "Search by Room ID, title, category, or owner...",
						className: "w-full pl-9 pr-3 py-2 rounded-lg bg-[#130E24] border border-[#261E40] text-xs text-white placeholder-[#7C719D] focus:outline-none focus:border-[#FFC84A]"
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-center gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "inline-flex rounded-lg bg-[#0B0716] border border-[#261E40] p-0.5",
						children: [
							{
								id: "all",
								label: "All Live"
							},
							{
								id: "party_rooms",
								label: `Rooms (${activeRooms.length})`
							},
							{
								id: "live_streams",
								label: `Streams (${activeStreams.length})`
							},
							{
								id: "reported",
								label: `Reported (${openReportsByTarget.size})`
							}
						].map((opt) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => setFilter(opt.id),
							className: `px-2.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors ${filter === opt.id ? "bg-[#FFC84A] text-[#0B0716]" : "text-[#A59BC4] hover:text-white"}`,
							children: opt.label
						}, opt.id))
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: onRefreshBackend,
						className: "px-3 py-2 rounded-lg bg-[#1A1330] border border-[#2B2248] hover:border-[#FFC84A]/50 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Sync Live" })]
					})]
				})]
			}),
			endingTarget && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "p-4 rounded-xl bg-rose-950/40 border border-rose-500/40 space-y-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "flex items-start justify-between gap-3",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
						className: "text-sm font-bold text-rose-200 flex items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(PowerOff, { className: "w-4 h-4 text-rose-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
							"Force-End ",
							endingTarget.kind === "room" ? "Party Room" : "Live Stream",
							": “",
							endingTarget.title,
							"”"
						] })]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-xs text-rose-200/80 mt-0.5",
						children: "This will immediately disconnect participants, close the session on the backend server & Firestore, and log the action."
					})] })
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-col sm:flex-row gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						type: "text",
						value: endReason,
						onChange: (e) => setEndReason(e.target.value),
						placeholder: "Moderation reason...",
						className: "flex-1 px-3 py-2 rounded-lg bg-[#0B0716] border border-rose-500/30 text-xs text-white focus:outline-none focus:border-rose-400"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-2 shrink-0",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							disabled: busyId === endingTarget.id,
							onClick: handleConfirmEnd,
							className: "px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white whitespace-nowrap disabled:opacity-50",
							children: busyId === endingTarget.id ? "Ending..." : "Confirm End Session"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => setEndingTarget(null),
							className: "px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white whitespace-nowrap",
							children: "Cancel"
						})]
					})]
				})]
			}),
			(filter === "all" || filter === "party_rooms" || filter === "reported") && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl bg-[#130E24] border border-[#261E40] overflow-hidden",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "px-4 py-3 border-b border-[#241C3C] flex items-center justify-between",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
						className: "text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Mic, { className: "w-4 h-4 text-violet-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
							"Active Audio Party Rooms (",
							filteredRooms.length,
							")"
						] })]
					})
				}), filteredRooms.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "p-8 text-center text-xs text-[#8E83B0]",
					children: "No matching active party rooms right now."
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "overflow-x-auto",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
						className: "w-full text-left border-collapse",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
							className: "border-b border-[#241C3C] text-[11px] text-[#8E83B0] uppercase",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-4 font-semibold",
									children: "Room & ID"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-4 font-semibold",
									children: "Owner"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-4 font-semibold text-right",
									children: "Seats"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-4 font-semibold text-right",
									children: "Participants"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-4 font-semibold",
									children: "Status"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-4 font-semibold text-right",
									children: "Moderation"
								})
							]
						}) }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", {
							className: "divide-y divide-[#211A36] text-xs",
							children: filteredRooms.map((room) => {
								const roomReports = openReportsByTarget.get(room.id) || [];
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
									className: "hover:bg-white/[0.02]",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
											className: "py-3 px-4",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "font-semibold text-white flex items-center gap-1.5",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: room.title }), room.isLocked && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Lock, { className: "w-3 h-3 text-amber-400" })]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "text-[11px] font-mono text-[#8E83B0]",
												children: [
													room.displayId,
													" · ",
													room.category
												]
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
											className: "py-3 px-4",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-white font-medium",
												children: room.hostName
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-[11px] font-mono text-[#8E83B0] truncate max-w-[160px]",
												children: room.hostId
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
											className: "py-3 px-4 text-right font-mono tabular-nums text-[#D6CFE9]",
											children: [
												room.occupiedSeats,
												" / ",
												room.maxSeats
											]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "py-3 px-4 text-right font-mono tabular-nums text-emerald-400 font-semibold",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
												className: "inline-flex items-center gap-1",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Users, { className: "w-3.5 h-3.5" }), room.participantsCount]
											})
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "py-3 px-4",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex flex-col gap-0.5",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: `text-[11px] font-semibold ${room.status === "active" ? "text-emerald-400" : "text-amber-400"}`,
													children: [room.status === "active" ? "Live Audio" : room.status, room.hostPresent ? "" : " (Host Away)"]
												}), roomReports.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "text-[11px] font-semibold text-rose-400 flex items-center gap-1",
													children: [
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "w-3 h-3" }),
														roomReports.length,
														" open report",
														roomReports.length > 1 ? "s" : ""
													]
												})]
											})
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "py-3 px-4 text-right",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												disabled: busyId === room.id,
												onClick: () => setEndingTarget({
													kind: "room",
													id: room.id,
													title: room.title
												}),
												className: "px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600 border border-rose-500/40 text-rose-200 hover:text-white text-xs font-semibold whitespace-nowrap transition-colors",
												children: "End Room"
											})
										})
									]
								}, room.id);
							})
						})]
					})
				})]
			}),
			(filter === "all" || filter === "live_streams" || filter === "reported") && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl bg-[#130E24] border border-[#261E40] overflow-hidden",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "px-4 py-3 border-b border-[#241C3C] flex items-center justify-between",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
						className: "text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Tv, { className: "w-4 h-4 text-rose-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
							"Active Solo Video Live Streams (",
							filteredStreams.length,
							")"
						] })]
					})
				}), filteredStreams.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "p-8 text-center text-xs text-[#8E83B0]",
					children: "No matching active live video streams right now."
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "overflow-x-auto",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
						className: "w-full text-left border-collapse",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
							className: "border-b border-[#241C3C] text-[11px] text-[#8E83B0] uppercase",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-4 font-semibold",
									children: "Stream & ID"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-4 font-semibold",
									children: "Broadcaster"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-4 font-semibold text-right",
									children: "Viewers"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-4 font-semibold text-right",
									children: "Gifts Value"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-4 font-semibold",
									children: "Status"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-4 font-semibold text-right",
									children: "Moderation"
								})
							]
						}) }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", {
							className: "divide-y divide-[#211A36] text-xs",
							children: filteredStreams.map((stream) => {
								const streamReports = openReportsByTarget.get(stream.id) || [];
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
									className: "hover:bg-white/[0.02]",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
											className: "py-3 px-4",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "font-semibold text-white",
												children: stream.title
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "text-[11px] font-mono text-[#8E83B0]",
												children: [
													stream.id,
													" · ",
													stream.category
												]
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
											className: "py-3 px-4",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-white font-medium",
												children: stream.hostName
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-[11px] font-mono text-[#8E83B0] truncate max-w-[160px]",
												children: stream.hostId
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "py-3 px-4 text-right font-mono tabular-nums text-rose-400 font-semibold",
											children: stream.viewersCount.toLocaleString()
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "py-3 px-4 text-right font-mono tabular-nums text-[#FFC84A]",
											children: stream.giftsCoinValue.toLocaleString()
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "py-3 px-4",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex flex-col gap-0.5",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "text-[11px] font-semibold text-emerald-400 flex items-center gap-1",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Radio, { className: "w-3 h-3" }), stream.isPrivate ? "Private Video" : "Live Video"]
												}), streamReports.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "text-[11px] font-semibold text-rose-400 flex items-center gap-1",
													children: [
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "w-3 h-3" }),
														streamReports.length,
														" open report",
														streamReports.length > 1 ? "s" : ""
													]
												})]
											})
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "py-3 px-4 text-right",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												disabled: busyId === stream.id,
												onClick: () => setEndingTarget({
													kind: "stream",
													id: stream.id,
													title: stream.title
												}),
												className: "px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600 border border-rose-500/40 text-rose-200 hover:text-white text-xs font-semibold whitespace-nowrap transition-colors",
												children: "End Stream"
											})
										})
									]
								}, stream.id);
							})
						})]
					})
				})]
			})
		]
	});
};
// src/services/economyResetService.ts
var ECONOMY_RESET_MIGRATION_ID = "initial_economy_reset_v1";
var ECONOMY_RESET_CONFIRMATION_PHRASE = "RESET LENZO ECONOMY V1";
var RESET_FIELD_AUDIT = [
	{
		collection: "users/{uid}",
		fieldsReset: [
			"coins -> 0",
			"level -> 0",
			"totalQualifyingCoinsSpent -> 0",
			"vipLevel -> 0",
			"isVIP -> false",
			"superVipLevel -> 0",
			"isSuperVIP -> false",
			"activeFrameType -> \"none\"",
			"equippedVipFrame -> 0",
			"equippedSuperVipFrame -> 0",
			"unlockedVipTiers -> []",
			"unlockedSuperVipTiers -> []"
		],
		fieldsPreserved: [
			"uid",
			"displayId (Permanent User ID)",
			"fullName",
			"username",
			"email",
			"profileImage",
			"coverImage",
			"bio",
			"diamonds",
			"followersCount",
			"followingCount",
			"agencyId / agencyStatus",
			"createdAt / accountStatus"
		]
	},
	{
		collection: "wallets/{uid}",
		fieldsReset: [
			"walletPurchasedCoins -> 0",
			"bonusCoinsBalance -> 0",
			"totalCoinsPurchased -> 0",
			"totalBonusCoinsReceived -> 0",
			"totalCoinsSpent -> 0",
			"totalRefundedCoins -> 0"
		],
		fieldsPreserved: ["userId"]
	},
	{
		collection: "user_levels/{uid}",
		fieldsReset: [
			"currentLevel -> 0",
			"currentTier -> \"bronze\"",
			"totalQualifyingCoinsSpent -> 0",
			"vipLevel -> 0",
			"superVipLevel -> 0",
			"isVIP -> false",
			"isSuperVIP -> false",
			"activeFrameType -> \"none\"",
			"equippedVipFrame -> 0",
			"equippedSuperVipFrame -> 0",
			"unlockedVipTiers -> []",
			"unlockedSuperVipTiers -> []",
			"levelUpTimestamps -> {}",
			"levelHistory -> []"
		],
		fieldsPreserved: [
			"userId",
			"earnedAchievements",
			"equippedAchievementBadges"
		]
	},
	{
		collection: "public_profiles/{uid}",
		fieldsReset: ["level -> 0", "vipLevel -> 0"],
		fieldsPreserved: [
			"uid",
			"displayId",
			"name",
			"username",
			"avatar"
		]
	},
	{
		collection: "earnings/{uid} & withdrawal_requests & posts/reels & agencies & gift_catalog",
		fieldsReset: ["NONE (100% Untouched)"],
		fieldsPreserved: [
			"Host Diamond earnings balances",
			"Withdrawal request records & history",
			"Uploaded videos/reels & social follows",
			"Approved Agencies & Gift catalog/assets"
		]
	}
];
function assertSuperAdminAuth() {
	if (!isVerifiedAdminSession() || !auth.currentUser) throw new Error("Forbidden: Verified Super Admin authorization is required.");
	return {
		uid: auth.currentUser.uid,
		email: auth.currentUser.email || "super_admin"
	};
}
/**
* Checks whether the one-time initial economy reset has already been completed.
*/
async function getEconomyResetLockStatus() {
	try {
		const snap = await getDoc(doc(db, "system_migrations", ECONOMY_RESET_MIGRATION_ID));
		if (snap.exists()) {
			const data = snap.data();
			return {
				alreadyExecuted: Boolean(data.completed),
				lockRecord: data
			};
		}
		return {
			alreadyExecuted: false,
			lockRecord: null
		};
	} catch {
		return {
			alreadyExecuted: false,
			lockRecord: null
		};
	}
}
/**
* STEP 1 (READ-ONLY): Audits all user, wallet, level, VIP, Diamond, and withdrawal records
* and generates a complete pre-reset dry-run report WITHOUT modifying any document.
*/
async function auditEconomyResetDryRun() {
	assertSuperAdminAuth();
	const [lockStatus, usersSnap, walletsSnap, levelsSnap, earningsSnap, withdrawalsSnap] = await Promise.all([
		getEconomyResetLockStatus(),
		getDocs(collection(db, "users")),
		getDocs(collection(db, "wallets")),
		getDocs(collection(db, "user_levels")),
		getDocs(collection(db, "earnings")),
		getDocs(collection(db, "withdrawal_requests"))
	]);
	const walletByUid = /* @__PURE__ */ new Map();
	let totalWalletCoinsToReset = 0;
	let totalBonusCoinsToReset = 0;
	walletsSnap.forEach((d) => {
		const data = d.data();
		walletByUid.set(d.id, data);
		totalWalletCoinsToReset += Math.max(0, Math.floor(Number(data.walletPurchasedCoins || 0)));
		totalBonusCoinsToReset += Math.max(0, Math.floor(Number(data.bonusCoinsBalance || 0)));
	});
	const levelByUid = /* @__PURE__ */ new Map();
	levelsSnap.forEach((d) => {
		levelByUid.set(d.id, d.data());
	});
	const earningsByUid = /* @__PURE__ */ new Map();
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
	const affectedUserSamples = [];
	usersSnap.forEach((d) => {
		const u = d.data();
		const w = walletByUid.get(d.id);
		const l = levelByUid.get(d.id);
		const profileCoins = Math.max(0, Math.floor(Number(u.coins || 0)));
		const walletCoins = Math.max(0, Math.floor(Number(w?.walletPurchasedCoins || 0)));
		const level = Math.max(0, Math.floor(Number(l?.currentLevel ?? u.level ?? 0)));
		const vipLevel = Math.max(0, Math.floor(Number(l?.vipLevel ?? u.vipLevel ?? 0)));
		const superVipLevel = Math.max(0, Math.floor(Number(l?.superVipLevel ?? u.superVipLevel ?? 0)));
		const isVIP = Boolean(u.isVIP || l?.isVIP || vipLevel > 0 || superVipLevel > 0);
		const qualifying = Math.max(0, Math.floor(Number(l?.totalQualifyingCoinsSpent ?? u.totalQualifyingCoinsSpent ?? 0)));
		const diamondsPreserved = Math.max(earningsByUid.get(d.id) ?? 0, Math.max(0, Math.floor(Number(u.diamonds || 0))));
		totalProfileCoinsToReset += profileCoins;
		totalQualifyingSpendToReset += qualifying;
		if (profileCoins > 0 || walletCoins > 0) usersWithNonZeroCoins++;
		if (level > 0 || qualifying > 0) usersWithNonZeroLevel++;
		if (isVIP) usersWithActiveVip++;
		if (affectedUserSamples.length < 30 && (profileCoins > 0 || walletCoins > 0 || level > 0 || isVIP)) affectedUserSamples.push({
			uid: d.id,
			displayId: String(u.displayId || d.id.slice(0, 6).toUpperCase()),
			fullName: String(u.fullName || u.name || "User"),
			profileCoins,
			walletCoins,
			level,
			vipLevel,
			isVIP,
			diamondsPreserved
		});
	});
	return {
		generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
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
		affectedUserSamples
	};
}
/**
* STEP 2: Creates a complete pre-reset database backup snapshot JSON, stores metadata in
* `migration_backups/{backupId}`, logs an audit entry, and triggers a local JSON file download.
*/
async function exportEconomyBackupSnapshot() {
	try {
		const admin = assertSuperAdminAuth();
		const nowMillis = Date.now();
		const nowIso = new Date(nowMillis).toISOString();
		const backupId = `backup_economy_v1_${nowMillis}`;
		const [usersSnap, walletsSnap, levelsSnap, earningsSnap, withdrawalsSnap] = await Promise.all([
			getDocs(collection(db, "users")),
			getDocs(collection(db, "wallets")),
			getDocs(collection(db, "user_levels")),
			getDocs(collection(db, "earnings")),
			getDocs(collection(db, "withdrawal_requests"))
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
				withdrawals: withdrawalsSnap.size
			},
			users: usersSnap.docs.map((d) => ({
				id: d.id,
				...d.data()
			})),
			wallets: walletsSnap.docs.map((d) => ({
				id: d.id,
				...d.data()
			})),
			user_levels: levelsSnap.docs.map((d) => ({
				id: d.id,
				...d.data()
			})),
			earnings: earningsSnap.docs.map((d) => ({
				id: d.id,
				...d.data()
			})),
			withdrawal_requests: withdrawalsSnap.docs.map((d) => ({
				id: d.id,
				...d.data()
			}))
		};
		await setDoc(doc(db, "migration_backups", backupId), {
			id: backupId,
			migrationId: ECONOMY_RESET_MIGRATION_ID,
			createdByUid: admin.uid,
			createdByEmail: admin.email,
			counts: snapshot.counts,
			createdAt: nowIso,
			createdAtMillis: nowMillis
		});
		await setDoc(doc(db, "financial_audit_logs", `faudit_${backupId}`), {
			id: `faudit_${backupId}`,
			adminUid: admin.uid,
			adminEmail: admin.email,
			action: "economy_reset_backup",
			targetId: backupId,
			targetLabel: `Pre-Reset Database Backup (${usersSnap.size} users)`,
			newValue: snapshot.counts,
			reason: "Mandatory pre-reset full backup export before one-time economy reset",
			createdAt: nowIso,
			createdAtMillis: nowMillis
		});
		const fileName = `lenzo_economy_backup_${nowIso.slice(0, 19).replace(/[:T]/g, "-")}.json`;
		if (typeof window !== "undefined" && typeof document !== "undefined") {
			const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json;charset=utf-8" });
			const url = URL.createObjectURL(blob);
			const a = document.createElement("a");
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
			recordCounts: snapshot.counts
		};
	} catch (err) {
		return {
			success: false,
			error: err?.message || "Failed to generate pre-reset database backup."
		};
	}
}
/**
* Helper to commit Firestore batch writes in safe chunks of <= 350 operations.
*/
async function commitInChunks(operations) {
	const CHUNK_SIZE = 350;
	for (let i = 0; i < operations.length; i += CHUNK_SIZE) {
		const batch = writeBatch(db);
		const slice = operations.slice(i, i + CHUNK_SIZE);
		for (const op of slice) op(batch);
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
async function executeOneTimeSuperAdminEconomyReset(params) {
	try {
		const admin = assertSuperAdminAuth();
		if ((params.confirmationPhrase || "").trim() !== "RESET LENZO ECONOMY V1") return {
			success: false,
			error: `Confirmation phrase mismatch. Type exact phrase: ${ECONOMY_RESET_CONFIRMATION_PHRASE}`
		};
		const cleanBackupId = (params.backupId || "").trim();
		if (!cleanBackupId) return {
			success: false,
			error: "You must create and download a full database backup before executing the reset."
		};
		const [lockSnap, backupSnap] = await Promise.all([getDoc(doc(db, "system_migrations", ECONOMY_RESET_MIGRATION_ID)), getDoc(doc(db, "migration_backups", cleanBackupId))]);
		if (lockSnap.exists() && lockSnap.data()?.completed === true) return {
			success: false,
			error: "This one-time economy reset has ALREADY been executed and is permanently locked."
		};
		if (!backupSnap.exists()) return {
			success: false,
			error: "Verified backup record not found. Please export a fresh backup first."
		};
		const dryRun = await auditEconomyResetDryRun();
		const [usersSnap, walletsSnap, levelsSnap, publicProfilesSnap] = await Promise.all([
			getDocs(collection(db, "users")),
			getDocs(collection(db, "wallets")),
			getDocs(collection(db, "user_levels")),
			getDocs(collection(db, "public_profiles"))
		]);
		const ops = [];
		usersSnap.forEach((d) => {
			ops.push((batch) => {
				batch.set(doc(db, "users", d.id), {
					coins: 0,
					level: 0,
					totalQualifyingCoinsSpent: 0,
					vipLevel: 0,
					isVIP: false,
					superVipLevel: 0,
					isSuperVIP: false,
					activeFrameType: "none",
					equippedVipFrame: 0,
					equippedSuperVipFrame: 0,
					unlockedVipTiers: [],
					unlockedSuperVipTiers: []
				}, { merge: true });
			});
		});
		const walletIds = /* @__PURE__ */ new Set();
		walletsSnap.forEach((d) => {
			walletIds.add(d.id);
			ops.push((batch) => {
				batch.set(doc(db, "wallets", d.id), {
					userId: d.id,
					walletPurchasedCoins: 0,
					bonusCoinsBalance: 0,
					totalCoinsPurchased: 0,
					totalBonusCoinsReceived: 0,
					totalCoinsSpent: 0,
					totalRefundedCoins: 0,
					updatedAt: serverTimestamp()
				}, { merge: true });
			});
		});
		usersSnap.forEach((d) => {
			if (!walletIds.has(d.id)) ops.push((batch) => {
				batch.set(doc(db, "wallets", d.id), {
					userId: d.id,
					walletPurchasedCoins: 0,
					bonusCoinsBalance: 0,
					totalCoinsPurchased: 0,
					totalBonusCoinsReceived: 0,
					totalCoinsSpent: 0,
					totalRefundedCoins: 0,
					updatedAt: serverTimestamp()
				}, { merge: true });
			});
		});
		const levelIds = /* @__PURE__ */ new Set();
		levelsSnap.forEach((d) => {
			levelIds.add(d.id);
			ops.push((batch) => {
				batch.set(doc(db, "user_levels", d.id), {
					userId: d.id,
					currentLevel: 0,
					currentTier: "bronze",
					totalQualifyingCoinsSpent: 0,
					vipLevel: 0,
					superVipLevel: 0,
					isVIP: false,
					isSuperVIP: false,
					activeFrameType: "none",
					equippedVipFrame: 0,
					equippedSuperVipFrame: 0,
					unlockedVipTiers: [],
					unlockedSuperVipTiers: [],
					levelUpTimestamps: {},
					levelHistory: [],
					updatedAt: serverTimestamp()
				}, { merge: true });
			});
		});
		usersSnap.forEach((d) => {
			if (!levelIds.has(d.id)) ops.push((batch) => {
				batch.set(doc(db, "user_levels", d.id), {
					userId: d.id,
					currentLevel: 0,
					currentTier: "bronze",
					totalQualifyingCoinsSpent: 0,
					vipLevel: 0,
					superVipLevel: 0,
					isVIP: false,
					isSuperVIP: false,
					activeFrameType: "none",
					equippedVipFrame: 0,
					equippedSuperVipFrame: 0,
					unlockedVipTiers: [],
					unlockedSuperVipTiers: [],
					levelUpTimestamps: {},
					levelHistory: [],
					updatedAt: serverTimestamp()
				}, { merge: true });
			});
		});
		publicProfilesSnap.forEach((d) => {
			ops.push((batch) => {
				batch.set(doc(db, "public_profiles", d.id), {
					level: 0,
					vipLevel: 0
				}, { merge: true });
			});
		});
		await commitInChunks(ops);
		try {
			const token = await auth.currentUser?.getIdToken();
			await apiFetch("/api/admin/economy/reset-progression-store", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					...token ? { Authorization: `Bearer ${token}` } : {}
				},
				body: JSON.stringify({
					confirmationPhrase: ECONOMY_RESET_CONFIRMATION_PHRASE,
					backupId: cleanBackupId,
					reason: params.reason?.trim() || "Super Admin Initial Economy Reset v1"
				})
			});
		} catch {}
		const nowMillis = Date.now();
		const nowIso = new Date(nowMillis).toISOString();
		const report = {
			migrationId: ECONOMY_RESET_MIGRATION_ID,
			completed: true,
			backupId: cleanBackupId,
			executedByUid: admin.uid,
			executedByEmail: admin.email,
			reason: params.reason?.trim() || "Initial Lenzo Party Economy Reset v1",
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
			executedAtMillis: nowMillis
		};
		await setDoc(doc(db, "system_migrations", ECONOMY_RESET_MIGRATION_ID), report);
		await setDoc(doc(db, "financial_audit_logs", `faudit_reset_${nowMillis}`), {
			id: `faudit_reset_${nowMillis}`,
			adminUid: admin.uid,
			adminEmail: admin.email,
			action: "economy_one_time_reset",
			targetId: ECONOMY_RESET_MIGRATION_ID,
			targetLabel: `One-Time Economy Reset (${report.affectedUsersCount} users)`,
			previousValue: {
				totalWalletCoins: dryRun.totalWalletCoinsToReset,
				totalBonusCoins: dryRun.totalBonusCoinsToReset,
				totalProfileCoins: dryRun.totalProfileCoinsToReset,
				totalQualifyingSpend: dryRun.totalQualifyingSpendToReset,
				usersWithActiveVip: dryRun.usersWithActiveVip
			},
			newValue: {
				coins: 0,
				level: 0,
				vipLevel: 0,
				isVIP: false,
				preservedHostDiamondsTotal: report.preservedHostDiamondsTotal,
				preservedWithdrawalsCount: report.preservedWithdrawalsCount
			},
			reason: report.reason,
			createdAt: nowIso,
			createdAtMillis: nowMillis
		});
		return {
			success: true,
			report
		};
	} catch (err) {
		return {
			success: false,
			error: err?.message || "One-time economy reset failed."
		};
	}
}
// src/components/screens/AdminFinanceTab.tsx
var WITHDRAWAL_STATUS_OPTIONS = [
	"pending",
	"under_review",
	"approved",
	"processing",
	"paid",
	"rejected",
	"cancelled"
];
var AdminFinanceTab = ({ onNotify, onError }) => {
	const [subTab, setSubTab] = (0, import_react.useState)("overview");
	const [economy, setEconomy] = (0, import_react.useState)(OFFICIAL_ECONOMY_DEFAULTS);
	const [revenue, setRevenue] = (0, import_react.useState)(EMPTY_PLATFORM_REVENUE);
	const [beansLedger, setBeansLedger] = (0, import_react.useState)([]);
	const [giftTxs, setGiftTxs] = (0, import_react.useState)([]);
	const [coinPurchases, setCoinPurchases] = (0, import_react.useState)([]);
	const [packages, setPackages] = (0, import_react.useState)([]);
	const [hostEarnings, setHostEarnings] = (0, import_react.useState)([]);
	const [withdrawals, setWithdrawals] = (0, import_react.useState)([]);
	const [agencyCommissions, setAgencyCommissions] = (0, import_react.useState)([]);
	const [agencyRecords, setAgencyRecords] = (0, import_react.useState)([]);
	const [auditLogs, setAuditLogs] = (0, import_react.useState)([]);
	const [users, setUsers] = (0, import_react.useState)([]);
	const [dualAgencies, setDualAgencies] = (0, import_react.useState)([]);
	const [cfgPurchase100k, setCfgPurchase100k] = (0, import_react.useState)("3000");
	const [cfgAppShare, setCfgAppShare] = (0, import_react.useState)("40");
	const [cfgHostShare, setCfgHostShare] = (0, import_react.useState)("60");
	const [cfgDiamondRatio, setCfgDiamondRatio] = (0, import_react.useState)("1");
	const [cfgWithdraw100k, setCfgWithdraw100k] = (0, import_react.useState)("2600");
	const [cfgMinWd, setCfgMinWd] = (0, import_react.useState)("10000");
	const [cfgMaxWd, setCfgMaxWd] = (0, import_react.useState)("10000000");
	const [cfgAgencyComm, setCfgAgencyComm] = (0, import_react.useState)("0");
	const [cfgFeePct, setCfgFeePct] = (0, import_react.useState)("0");
	const [cfgBonusEnabled, setCfgBonusEnabled] = (0, import_react.useState)(true);
	const [cfgMaxBonusPct, setCfgMaxBonusPct] = (0, import_react.useState)("25");
	const [cfgMethods, setCfgMethods] = (0, import_react.useState)([
		"bank_transfer",
		"easypaisa",
		"jazzcash"
	]);
	const [cfgReason, setCfgReason] = (0, import_react.useState)("");
	const [savingCfg, setSavingCfg] = (0, import_react.useState)(false);
	const [pkgId, setPkgId] = (0, import_react.useState)("");
	const [pkgCoins, setPkgCoins] = (0, import_react.useState)("100000");
	const [pkgBonus, setPkgBonus] = (0, import_react.useState)("0");
	const [pkgPricePkr, setPkgPricePkr] = (0, import_react.useState)("3000");
	const [pkgBadge, setPkgBadge] = (0, import_react.useState)("OFFICIAL");
	const [pkgVisibility, setPkgVisibility] = (0, import_react.useState)("public");
	const [pkgPopular, setPkgPopular] = (0, import_react.useState)(false);
	const [pkgPromo, setPkgPromo] = (0, import_react.useState)(false);
	const [pkgEnabled, setPkgEnabled] = (0, import_react.useState)(true);
	const [savingPkg, setSavingPkg] = (0, import_react.useState)(false);
	const [buyTargetUid, setBuyTargetUid] = (0, import_react.useState)("");
	const [buyPaidCoins, setBuyPaidCoins] = (0, import_react.useState)("100000");
	const [buyBonusCoins, setBuyBonusCoins] = (0, import_react.useState)("0");
	const [buyMethod, setBuyMethod] = (0, import_react.useState)("Bank Transfer");
	const [buyRef, setBuyRef] = (0, import_react.useState)("");
	const [creditingBuy, setCreditingBuy] = (0, import_react.useState)(false);
	const [dateRangeFilter, setDateRangeFilter] = (0, import_react.useState)("all");
	const [hostSearch, setHostSearch] = (0, import_react.useState)("");
	const [wdFilter, setWdFilter] = (0, import_react.useState)("all");
	const [wdSearch, setWdSearch] = (0, import_react.useState)("");
	const [selectedWd, setSelectedWd] = (0, import_react.useState)(null);
	const [wdRemarks, setWdRemarks] = (0, import_react.useState)("");
	const [wdPayRef, setWdPayRef] = (0, import_react.useState)("");
	const [processingWd, setProcessingWd] = (0, import_react.useState)(false);
	const [agencyOverrideInputs, setAgencyOverrideInputs] = (0, import_react.useState)({});
	const [qaResults, setQaResults] = (0, import_react.useState)(null);
	const [reconReport, setReconReport] = (0, import_react.useState)(null);
	const [runningRecon, setRunningRecon] = (0, import_react.useState)(false);
	const [failedGiftTxs, setFailedGiftTxs] = (0, import_react.useState)([]);
	const [userAuditSearch, setUserAuditSearch] = (0, import_react.useState)("");
	const [resetLockStatus, setResetLockStatus] = (0, import_react.useState)({
		alreadyExecuted: false,
		lockRecord: null
	});
	const [dryRunReport, setDryRunReport] = (0, import_react.useState)(null);
	const [runningDryRun, setRunningDryRun] = (0, import_react.useState)(false);
	const [exportingBackup, setExportingBackup] = (0, import_react.useState)(false);
	const [verifiedBackupId, setVerifiedBackupId] = (0, import_react.useState)("");
	const [backupFileInfo, setBackupFileInfo] = (0, import_react.useState)("");
	const [resetPhraseInput, setResetPhraseInput] = (0, import_react.useState)("");
	const [resetReasonInput, setResetReasonInput] = (0, import_react.useState)("Initial Lenzo Party Economy Reset v1");
	const [executingReset, setExecutingReset] = (0, import_react.useState)(false);
	(0, import_react.useEffect)(() => {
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
			subscribeAllAgenciesForAdmin(setDualAgencies)
		];
		getEconomyResetLockStatus().then(setResetLockStatus);
		return () => unsubs.forEach((u) => u());
	}, []);
	const userMap = (0, import_react.useMemo)(() => {
		const map = /* @__PURE__ */ new Map();
		users.forEach((u) => map.set(u.uid, u));
		return map;
	}, [users]);
	const todayKey = getDayKey();
	const monthKey = getMonthKey();
	const analytics = (0, import_react.useMemo)(() => {
		const filteredBeans = beansLedger.filter((entry) => {
			if (dateRangeFilter === "today") return entry.dayKey === todayKey;
			if (dateRangeFilter === "month") return entry.monthKey === monthKey;
			return true;
		});
		const dailyBeans = beansLedger.filter((e) => e.dayKey === todayKey).reduce((sum, e) => sum + Number(e.beansAmount || 0), 0);
		const monthlyBeans = beansLedger.filter((e) => e.monthKey === monthKey).reduce((sum, e) => sum + Number(e.beansAmount || 0), 0);
		const filteredBeansSum = filteredBeans.reduce((sum, e) => sum + Number(e.beansAmount || 0), 0);
		const filteredGrossCoins = filteredBeans.reduce((sum, e) => sum + Number(e.grossCoins || 0), 0);
		const pendingWithdrawals = withdrawals.filter((w) => ![
			"paid",
			"rejected",
			"cancelled"
		].includes(w.status));
		const pendingWithdrawalsPkr = pendingWithdrawals.reduce((sum, w) => sum + Number(w.finalPayablePkr || 0), 0);
		const pendingWithdrawalsDiamonds = pendingWithdrawals.reduce((sum, w) => sum + Number(w.coinsRequested || 0), 0);
		const totalHostDiamondsAvailable = hostEarnings.reduce((s, h) => s + Number(h.availableEarningsCoins || 0), 0);
		const totalHostDiamondsEarned = hostEarnings.reduce((s, h) => s + Number(h.totalEarnedDiamonds || 0), 0);
		const totalHostDiamondsWithdrawn = hostEarnings.reduce((s, h) => s + Number(h.totalWithdrawnCoins || 0), 0);
		const activeHostsCount = hostEarnings.filter((h) => (h.totalEarnedDiamonds || 0) > 0).length;
		const totalAgencyCommissionAccruedPkr = agencyCommissions.reduce((s, c) => s + Number(c.commissionPkr || 0), 0);
		const totalCoinsBought = revenue.totalCoinsSoldPaid > 0 ? revenue.totalCoinsSoldPaid : coinPurchases.reduce((s, c) => s + Number(c.paidCoins || 0), 0);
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
			totalCoinsBought
		};
	}, [
		beansLedger,
		withdrawals,
		hostEarnings,
		agencyCommissions,
		coinPurchases,
		revenue,
		dateRangeFilter,
		todayKey,
		monthKey
	]);
	const draftEconomyPreview = (0, import_react.useMemo)(() => {
		const candidate = {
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
			enabledPaymentMethods: cfgMethods
		};
		const check = validateEconomySettings(candidate);
		if (!check.valid || !check.normalized) return {
			valid: false,
			error: check.error,
			gift100k: null,
			wd100k: null,
			wd100kAgency: null
		};
		return {
			valid: true,
			error: null,
			gift100k: calculateGiftSplit(1e5, check.normalized),
			wd100k: calculateWithdrawalWaterfall(1e5, check.normalized, { hostHasActiveAgency: false }),
			wd100kAgency: calculateWithdrawalWaterfall(1e5, check.normalized, { hostHasActiveAgency: true })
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
		cfgMethods
	]);
	const handleSaveEconomy = async () => {
		if (!draftEconomyPreview.valid) {
			onError(draftEconomyPreview.error || "Please fix economy validation errors.");
			return;
		}
		if (!cfgReason.trim()) {
			onError("Please enter a Change Reason for the immutable financial audit log.");
			return;
		}
		setSavingCfg(true);
		const res = await adminSaveEconomySettings({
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
			enabledPaymentMethods: cfgMethods
		}, cfgReason);
		setSavingCfg(false);
		if (res.success) {
			setCfgReason("");
			onNotify(`Economy Settings saved (v${res.config?.configVersion}) and logged to audit trail.`);
		} else onError(res.error || "Failed to update economy settings.");
	};
	const handleSavePkg = async () => {
		const coinsNum = parseInt(pkgCoins, 10);
		const bonusNum = parseInt(pkgBonus || "0", 10);
		const priceNum = parseFloat(pkgPricePkr);
		if (!Number.isFinite(coinsNum) || coinsNum <= 0 || !Number.isFinite(priceNum) || priceNum <= 0) {
			onError("Enter valid positive Coin quantity and PKR price.");
			return;
		}
		setSavingPkg(true);
		const id = pkgId.trim() || `pack_${coinsNum}`;
		const res = await adminSaveCoinPackage({
			id,
			coins: coinsNum,
			bonusCoins: Math.max(0, bonusNum || 0),
			pricePkr: priceNum,
			displayPrice: `PKR ${priceNum.toLocaleString()}`,
			badge: pkgBadge.trim() || void 0,
			visibility: pkgVisibility,
			isPopular: pkgPopular,
			isPromotional: pkgPromo,
			enabled: pkgEnabled
		}, pkgId ? `Updated coin package ${id}` : `Created coin package ${id}`);
		setSavingPkg(false);
		if (res.success) {
			onNotify(`Saved Coin Package ${id} (${coinsNum.toLocaleString()} Coins = PKR ${priceNum.toLocaleString()}).`);
			setPkgId("");
		} else onError(res.error || "Failed to save package.");
	};
	const handleCreditVerifiedPurchase = async () => {
		const uid = buyTargetUid.trim();
		const paid = parseInt(buyPaidCoins, 10);
		const bonus = parseInt(buyBonusCoins || "0", 10);
		if (!uid || !Number.isFinite(paid) || paid <= 0 || !buyRef.trim()) {
			onError("Select/enter User UID, positive Paid Coins, and Payment Reference.");
			return;
		}
		const targetUser = userMap.get(uid);
		setCreditingBuy(true);
		const res = await adminCreditVerifiedCoinPurchase({
			targetUid: uid,
			targetName: targetUser?.fullName || uid.slice(0, 10),
			targetDisplayId: targetUser?.displayId || "",
			paidCoins: paid,
			bonusCoins: Math.max(0, bonus || 0),
			paymentMethod: buyMethod,
			paymentReference: buyRef.trim(),
			economyConfig: economy
		});
		setCreditingBuy(false);
		if (res.success) {
			onNotify(`Credited ${paid.toLocaleString()} Paid + ${Math.max(0, bonus || 0).toLocaleString()} Bonus Coins (TX ${res.purchaseId?.slice(-6).toUpperCase()}).`);
			setBuyRef("");
		} else onError(res.error || "Failed to credit verified coin purchase.");
	};
	const handleUpdateWithdrawal = async (req, status) => {
		setProcessingWd(true);
		const res = await adminUpdateWithdrawalStatus(req, status, wdRemarks, wdPayRef);
		setProcessingWd(false);
		if (res.success) {
			onNotify(`Withdrawal #${req.id.slice(-6).toUpperCase()} updated to ${status.toUpperCase()}.`);
			setSelectedWd(null);
			setWdRemarks("");
			setWdPayRef("");
		} else onError(res.error || "Failed to update withdrawal.");
	};
	const handleRunQaSuite = () => {
		const report = runFinancialQaAssertions();
		setQaResults(report.results);
		if (report.allPassed) onNotify("All Financial QA Assertions (Tests A–E) PASSED 100%.");
		else onError("One or more QA assertions failed — inspect results below.");
	};
	const handleRunReconciliation = async () => {
		setRunningRecon(true);
		const res = await runFinancialMigrationAndReconciliation();
		setRunningRecon(false);
		if (res.success && res.report) {
			setReconReport(res.report);
			onNotify(`Reconciliation complete: ${res.report.usersScanned} users scanned, ${res.report.flags.length} discrepancies flagged.`);
		} else onError(res.error || "Reconciliation failed.");
	};
	const filteredHostEarnings = (0, import_react.useMemo)(() => {
		const q = hostSearch.trim().toLowerCase();
		return hostEarnings.filter((h) => {
			if (!q) return true;
			const u = userMap.get(h.userId);
			return h.userId.toLowerCase().includes(q) || (u?.fullName || "").toLowerCase().includes(q) || (u?.username || "").toLowerCase().includes(q) || (u?.displayId || "").toLowerCase().includes(q);
		});
	}, [
		hostEarnings,
		hostSearch,
		userMap
	]);
	const filteredWithdrawals = (0, import_react.useMemo)(() => {
		const q = wdSearch.trim().toLowerCase();
		return withdrawals.filter((w) => {
			if (wdFilter !== "all" && w.status !== wdFilter) return false;
			if (!q) return true;
			return w.id.toLowerCase().includes(q) || w.userId.toLowerCase().includes(q) || w.userName.toLowerCase().includes(q) || (w.userDisplayId || "").toLowerCase().includes(q) || (w.paymentReference || "").toLowerCase().includes(q);
		});
	}, [
		withdrawals,
		wdFilter,
		wdSearch
	]);
	const hostAgencies = (0, import_react.useMemo)(() => dualAgencies.filter((a) => a.agencyType === "host_agency"), [dualAgencies]);
	const handleRunDryRunAudit = async () => {
		setRunningDryRun(true);
		try {
			const report = await auditEconomyResetDryRun();
			setDryRunReport(report);
			setResetLockStatus({
				alreadyExecuted: report.alreadyExecuted,
				lockRecord: report.existingLockRecord || null
			});
			onNotify(`Dry-run audit complete: ${report.totalUsersScanned} users scanned (${report.usersWithNonZeroCoins} with Coins, ${report.usersWithNonZeroLevel} with Level > 0, ${report.usersWithActiveVip} with VIP).`);
		} catch (err) {
			onError(err?.message || "Dry-run audit failed.");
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
			setBackupFileInfo(`${res.fileName || res.backupId} (${res.recordCounts?.users || 0} users, ${res.recordCounts?.wallets || 0} wallets, ${res.recordCounts?.earnings || 0} earnings)`);
			onNotify(`Pre-reset JSON backup created and downloaded (ID: ${res.backupId}).`);
		} else onError(res.error || "Backup export failed.");
	};
	const handleExecuteOneTimeReset = async () => {
		if (resetLockStatus.alreadyExecuted) {
			onError("One-time economy reset has already been completed and is permanently locked.");
			return;
		}
		if (!verifiedBackupId) {
			onError("Step 2 required: Export and download a full database backup before executing reset.");
			return;
		}
		if (resetPhraseInput.trim() !== "RESET LENZO ECONOMY V1") {
			onError(`Type exact confirmation phrase: ${ECONOMY_RESET_CONFIRMATION_PHRASE}`);
			return;
		}
		setExecutingReset(true);
		const res = await executeOneTimeSuperAdminEconomyReset({
			confirmationPhrase: resetPhraseInput.trim(),
			backupId: verifiedBackupId,
			reason: resetReasonInput.trim() || "Initial Lenzo Party Economy Reset v1"
		});
		setExecutingReset(false);
		if (res.success && res.report) {
			setResetLockStatus({
				alreadyExecuted: true,
				lockRecord: res.report
			});
			setResetPhraseInput("");
			onNotify(`One-time Economy Reset completed and permanently locked! ${res.report.affectedUsersCount} users reset to Level 0 / VIP Disabled / 0 Coins. Host Diamonds & Withdrawals preserved.`);
		} else onError(res.error || "One-time economy reset failed.");
	};
	const giftAuditStats = (0, import_react.useMemo)(() => {
		const totalCoinsSpent = giftTxs.reduce((s, g) => s + Number(g.coinAmount || 0), 0);
		const totalGiftsDelivered = giftTxs.reduce((s, g) => s + Number(g.quantity || 0), 0);
		const comboTxCount = giftTxs.filter((g) => Boolean(g.isCombo) || Number(g.comboCount || 0) > 1 || Number(g.actualRoundsDelivered || 0) > 1).length;
		const clampedComboCount = giftTxs.filter((g) => Boolean(g.comboStopped) || typeof g.requestedQuantity === "number" && typeof g.actualRoundsDelivered === "number" && g.actualRoundsDelivered < g.requestedQuantity).length;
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
			usersVipActive
		};
	}, [
		giftTxs,
		failedGiftTxs,
		users
	]);
	const filteredAuditUsers = (0, import_react.useMemo)(() => {
		const q = userAuditSearch.trim().toLowerCase();
		return users.filter((u) => {
			if (!q) return true;
			return u.uid.toLowerCase().includes(q) || (u.fullName || "").toLowerCase().includes(q) || (u.username || "").toLowerCase().includes(q) || (u.displayId || "").toLowerCase().includes(q);
		}).slice(0, 60);
	}, [users, userAuditSearch]);
	const subTabs = [
		{
			id: "overview",
			label: "Analytics",
			icon: ChartColumn
		},
		{
			id: "economy_audit",
			label: `Gifts & Reset (${failedGiftTxs.length})`,
			icon: Gift
		},
		{
			id: "economy",
			label: "Economy Settings",
			icon: SlidersVertical
		},
		{
			id: "packages",
			label: "Coin Packages",
			icon: Coins
		},
		{
			id: "hosts",
			label: "Host Earnings",
			icon: Gem
		},
		{
			id: "withdrawals",
			label: `Withdrawals (${analytics.pendingWithdrawalsCount})`,
			icon: Landmark
		},
		{
			id: "agencies",
			label: "Agency Comm",
			icon: Building2
		},
		{
			id: "ledger",
			label: "Beans & Audit",
			icon: FileSpreadsheet
		}
	];
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-4",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1",
				children: subTabs.map((t) => {
					const Icon = t.icon;
					const active = subTab === t.id;
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setSubTab(t.id),
						className: `px-3 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1.5 shrink-0 border transition-all ${active ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-200" : "bg-[#160B2B] border-white/10 text-[#B9AECF] hover:text-white"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.label })]
					}, t.id);
				})
			}),
			subTab === "overview" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-4",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "p-3.5 rounded-2xl bg-gradient-to-r from-[#1e1038] via-[#131d33] to-[#122620] border border-emerald-400/30 flex items-center justify-between flex-wrap gap-2 text-xs",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-0.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "text-[10px] font-black uppercase tracking-wider text-emerald-300",
								children: ["Active Economy Config v", economy.configVersion]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "font-bold text-white",
								children: [
									"100k Coins = PKR ",
									economy.coinPurchasePkrPer100k.toLocaleString(),
									" · Split ",
									economy.appSharePercent,
									"% App / ",
									economy.hostSharePercent,
									"% Host · 100k 💎 = PKR ",
									economy.diamondWithdrawalPkrPer100k.toLocaleString()
								]
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-1.5",
							children: [[
								"all",
								"today",
								"month"
							].map((r) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setDateRangeFilter(r),
								className: `px-2.5 py-1 rounded-lg text-[10px] font-black uppercase ${dateRangeFilter === r ? "bg-[#FFC84A] text-[#090611]" : "bg-white/10 text-[#C5B9DE] hover:text-white"}`,
								children: r
							}, r)), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => downloadCsvReport(`lenzo-financial-overview-${todayKey}.csv`, [
									"TX_ID",
									"Date",
									"Sender",
									"Receiver",
									"Gross_Coins",
									"App_Beans_40%",
									"Host_Diamonds_60%",
									"Host_Gross_PKR",
									"Config_Ver"
								], giftTxs.map((g) => [
									g.id,
									g.createdAt,
									g.senderName,
									g.receiverName,
									g.coinAmount,
									g.appBeansAmount,
									g.hostDiamondsAmount,
									g.hostGrossPkr,
									g.configVersion
								])),
								className: "px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-black flex items-center gap-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "w-3 h-3" }), "CSV"]
							})]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-2 sm:grid-cols-4 gap-2.5",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "p-3 rounded-2xl bg-[#160B2B] border border-amber-400/25",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[10px] text-[#A59AB8] block",
										children: "Total Coins Purchased"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-base font-black text-[#FFC84A] font-mono",
										children: analytics.totalCoinsBought.toLocaleString()
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-[10px] text-emerald-300 block font-mono",
										children: ["PKR ", roundPkr(revenue.totalCoinPurchaseRevenuePkr).toLocaleString()]
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "p-3 rounded-2xl bg-[#160B2B] border border-rose-400/25",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[10px] text-[#A59AB8] block",
										children: "Total Coins Gifted"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-base font-black text-rose-300 font-mono",
										children: (dateRangeFilter === "all" ? revenue.totalGiftingCoinsProcessed : analytics.filteredGrossCoins).toLocaleString()
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-[10px] text-[#B9AECF] block",
										children: [revenue.totalGiftCount.toLocaleString(), " Gifts"]
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "p-3 rounded-2xl bg-[#160B2B] border border-emerald-400/35",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-[10px] text-[#A59AB8] block",
										children: [
											"App Beans Revenue (",
											economy.appSharePercent,
											"%)"
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-base font-black text-emerald-300 font-mono",
										children: (dateRangeFilter === "all" ? revenue.totalBeansEarned : analytics.filteredBeansSum).toLocaleString()
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-[10px] text-emerald-200/80 block font-mono",
										children: [
											"Today: ",
											analytics.dailyBeans.toLocaleString(),
											" · Mo: ",
											analytics.monthlyBeans.toLocaleString()
										]
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "p-3 rounded-2xl bg-[#160B2B] border border-cyan-400/30",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-[10px] text-[#A59AB8] block",
										children: [
											"Host Diamonds Earned (",
											economy.hostSharePercent,
											"%)"
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-base font-black text-cyan-300 font-mono",
										children: analytics.totalHostDiamondsEarned.toLocaleString()
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-[10px] text-cyan-200/80 block",
										children: [analytics.activeHostsCount, " Active Hosts"]
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "p-3 rounded-2xl bg-[#160B2B] border border-white/10",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[10px] text-[#A59AB8] block",
										children: "Diamonds Withdrawn"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-base font-black text-white font-mono",
										children: analytics.totalHostDiamondsWithdrawn.toLocaleString()
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-[10px] text-emerald-400 block font-mono",
										children: ["Paid PKR ", roundPkr(revenue.totalWithdrawalsPaidPkr).toLocaleString()]
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "p-3 rounded-2xl bg-[#160B2B] border border-amber-400/30",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[10px] text-[#A59AB8] block",
										children: "Pending Withdrawals"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-base font-black text-amber-300 font-mono",
										children: ["PKR ", analytics.pendingWithdrawalsPkr.toLocaleString()]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-[10px] text-[#B9AECF] block",
										children: [
											analytics.pendingWithdrawalsCount,
											" req · ",
											analytics.pendingWithdrawalsDiamonds.toLocaleString(),
											" 💎"
										]
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "p-3 rounded-2xl bg-[#160B2B] border border-purple-400/30",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[10px] text-[#A59AB8] block",
										children: "Agency Commissions"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-base font-black text-purple-300 font-mono",
										children: ["PKR ", analytics.totalAgencyCommissionAccruedPkr.toLocaleString()]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-[10px] text-[#B9AECF] block",
										children: [agencyCommissions.length, " Records"]
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "p-3 rounded-2xl bg-[#160B2B] border border-white/10",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[10px] text-[#A59AB8] block",
										children: "Tracked Bonus Coins"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-base font-black text-amber-200 font-mono",
										children: revenue.totalBonusCoinsIssued.toLocaleString()
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[10px] text-[#B9AECF] block",
										children: "Separate from Paid Coins"
									})
								]
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 lg:grid-cols-2 gap-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "p-3.5 rounded-2xl bg-[#160B2B] border border-white/10 space-y-2.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
								className: "text-xs font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TrendingUp, { className: "w-3.5 h-3.5" }), " Top Earning Hosts (Real-Time)"]
							}), hostEarnings.slice(0, 6).length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-xs text-[#A59AB8] py-4 text-center",
								children: "No host diamond earnings recorded yet."
							}) : hostEarnings.slice(0, 6).map((h, idx) => {
								const u = userMap.get(h.userId);
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between text-xs p-2 rounded-xl bg-white/[0.03] border border-white/5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "min-w-0",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "font-bold text-white truncate",
											children: [
												"#",
												idx + 1,
												" ",
												u?.fullName || h.userId.slice(0, 10),
												" ",
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "text-[10px] text-[#A59AB8] font-mono",
													children: u?.displayId || ""
												})
											]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "text-[10px] text-[#A59AB8]",
											children: [
												"Available: 💎 ",
												h.availableEarningsCoins.toLocaleString(),
												" · Withdrawn: 💎 ",
												h.totalWithdrawnCoins.toLocaleString()
											]
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "text-right shrink-0 ml-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "font-mono font-black text-cyan-300",
											children: ["💎 ", (h.totalEarnedDiamonds || 0).toLocaleString()]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "text-[10px] text-emerald-400 font-mono",
											children: ["PKR ", roundPkr((h.totalEarnedDiamonds || 0) * economy.diamondWithdrawalPkrPerDiamond).toLocaleString()]
										})]
									})]
								}, h.userId);
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "p-3.5 rounded-2xl bg-[#160B2B] border border-white/10 space-y-2.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
								className: "text-xs font-black uppercase tracking-wider text-[#FFC84A]",
								children: [
									"Recent Live Gift Splits (",
									giftTxs.length,
									")"
								]
							}), giftTxs.slice(0, 6).length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-xs text-[#A59AB8] py-4 text-center",
								children: "No gifts recorded in gift_transactions yet."
							}) : giftTxs.slice(0, 6).map((g) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "p-2 rounded-xl bg-white/[0.03] border border-white/5 text-[11px] flex items-center justify-between gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "min-w-0",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "font-bold text-white truncate",
										children: [
											g.senderName,
											" → ",
											g.receiverName,
											" (",
											g.quantity,
											"x ",
											g.giftName,
											")"
										]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "text-[10px] text-[#A59AB8] font-mono",
										children: [
											"Coins: ",
											g.coinAmount.toLocaleString(),
											" · App: ",
											g.appBeansAmount.toLocaleString(),
											" Beans · Host: ",
											g.hostDiamondsAmount.toLocaleString(),
											" 💎"
										]
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "text-[10px] font-mono text-emerald-300 shrink-0",
									children: ["PKR ", g.hostGrossPkr.toLocaleString()]
								})]
							}, g.id))]
						})]
					})
				]
			}),
			subTab === "economy" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "p-4 rounded-2xl bg-[#160B2B] border border-[#FFC84A]/30 space-y-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between flex-wrap gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
								className: "text-sm font-black text-white",
								children: "LENZO PARTY ADMIN → FINANCIAL MANAGEMENT → ECONOMY SETTINGS"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "text-[11px] text-[#B9AECF]",
								children: [
									"Config v",
									economy.configVersion,
									" · Updates apply strictly to new transactions and are immutably audited."
								]
							})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: handleRunQaSuite,
								className: "px-3 py-1.5 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-[11px] font-black flex items-center gap-1.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "w-3.5 h-3.5" }), "Run QA Tests A–E"]
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "text-[11px] font-bold text-[#C5B9DE]",
										children: "1. Coin Purchase Rate (PKR / 100k Coins)"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "number",
										value: cfgPurchase100k,
										onChange: (e) => setCfgPurchase100k(e.target.value),
										className: "mt-1 w-full bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[10px] text-[#A59AB8]",
										children: "Default: PKR 3,000 / 100,000 Coins"
									})
								] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "text-[11px] font-bold text-[#C5B9DE]",
										children: "2. App Revenue Share (%)"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "number",
										value: cfgAppShare,
										onChange: (e) => {
											setCfgAppShare(e.target.value);
											const n = Number(e.target.value);
											if (Number.isFinite(n) && n >= 0 && n <= 100) setCfgHostShare(String(100 - n));
										},
										className: "mt-1 w-full bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[10px] text-[#A59AB8]",
										children: "Default: 40% (App Beans Ledger)"
									})
								] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "text-[11px] font-bold text-[#C5B9DE]",
										children: "3. Host Revenue Share (%)"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "number",
										value: cfgHostShare,
										onChange: (e) => setCfgHostShare(e.target.value),
										className: "mt-1 w-full bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[10px] text-[#A59AB8]",
										children: "Must satisfy App % + Host % = 100%"
									})
								] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "text-[11px] font-bold text-[#C5B9DE]",
										children: "4. Diamond Conversion Ratio"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "number",
										step: "0.01",
										value: cfgDiamondRatio,
										onChange: (e) => setCfgDiamondRatio(e.target.value),
										className: "mt-1 w-full bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[10px] text-[#A59AB8]",
										children: "Default: 1.0 (100k Coins → 60k 💎)"
									})
								] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "text-[11px] font-bold text-[#C5B9DE]",
										children: "5. Diamond Withdrawal Rate (PKR / 100k 💎)"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "number",
										value: cfgWithdraw100k,
										onChange: (e) => setCfgWithdraw100k(e.target.value),
										className: "mt-1 w-full bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[10px] text-[#A59AB8]",
										children: "Default: PKR 2,600 / 100,000 Diamonds"
									})
								] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "text-[11px] font-bold text-[#C5B9DE]",
									children: "6. Minimum Withdrawal (Diamonds)"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "number",
									value: cfgMinWd,
									onChange: (e) => setCfgMinWd(e.target.value),
									className: "mt-1 w-full bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "text-[11px] font-bold text-[#C5B9DE]",
									children: "7. Maximum Withdrawal (Diamonds)"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "number",
									value: cfgMaxWd,
									onChange: (e) => setCfgMaxWd(e.target.value),
									className: "mt-1 w-full bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "text-[11px] font-bold text-[#C5B9DE]",
										children: "8. Default Agency Commission (%)"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "number",
										step: "0.5",
										value: cfgAgencyComm,
										onChange: (e) => setCfgAgencyComm(e.target.value),
										className: "mt-1 w-full bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[10px] text-[#A59AB8]",
										children: "Independent from 40/60 split (agency hosts only)"
									})
								] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "text-[11px] font-bold text-[#C5B9DE]",
										children: "9. Withdrawal Processing Fee (%)"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "number",
										step: "0.5",
										value: cfgFeePct,
										onChange: (e) => setCfgFeePct(e.target.value),
										className: "mt-1 w-full bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[10px] text-[#A59AB8]",
										children: "0% = exact PKR 2,600 payable per 100k 💎"
									})
								] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "text-[11px] font-bold text-[#C5B9DE]",
									children: "10. Max Promotional Bonus Coins (%)"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "number",
									value: cfgMaxBonusPct,
									onChange: (e) => setCfgMaxBonusPct(e.target.value),
									className: "mt-1 w-full bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-2 pt-5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										id: "bonusEnabledToggle",
										type: "checkbox",
										checked: cfgBonusEnabled,
										onChange: (e) => setCfgBonusEnabled(e.target.checked),
										className: "w-4 h-4 accent-[#FFC84A]"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										htmlFor: "bonusEnabledToggle",
										className: "text-xs font-bold text-white",
										children: "11. Enable Tracked Bonus Coins"
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "text-[11px] font-bold text-[#C5B9DE]",
									children: "12. Enabled Payout Methods"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "flex flex-wrap gap-1.5 mt-1.5",
									children: [
										"bank_transfer",
										"easypaisa",
										"jazzcash",
										"cash_pickup"
									].map((m) => {
										const active = cfgMethods.includes(m);
										return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => setCfgMethods((prev) => prev.includes(m) ? prev.length > 1 ? prev.filter((x) => x !== m) : prev : [...prev, m]),
											className: `px-2 py-1 rounded-lg text-[10px] font-bold border ${active ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-200" : "bg-white/5 border-white/10 text-[#A59AB8]"}`,
											children: m.replace("_", " ")
										}, m);
									})
								})] })
							]
						}),
						!draftEconomyPreview.valid ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200 font-bold",
							children: ["Validation Error: ", draftEconomyPreview.error]
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/30 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-[10px] font-black uppercase text-emerald-300 block",
								children: "Live Impact: 100,000 Gifted Coins"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "text-white font-mono",
								children: [
									"App: ",
									draftEconomyPreview.gift100k?.appBeansAmount.toLocaleString(),
									" Beans · Host: ",
									draftEconomyPreview.gift100k?.hostDiamondsAmount.toLocaleString(),
									" 💎 (PKR ",
									draftEconomyPreview.gift100k?.hostGrossPkrValue.toLocaleString(),
									")"
								]
							})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-[10px] font-black uppercase text-cyan-300 block",
								children: "Live Impact: 100,000 Diamonds Withdrawal"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "text-white font-mono",
								children: [
									"Independent: PKR ",
									draftEconomyPreview.wd100k?.netPayablePkr.toLocaleString(),
									" · Agency Host: PKR ",
									draftEconomyPreview.wd100kAgency?.netPayablePkr.toLocaleString()
								]
							})] })]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-col sm:flex-row gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: cfgReason,
								onChange: (e) => setCfgReason(e.target.value),
								placeholder: "Required Audit Reason (e.g. Verified official launch economy rates)",
								className: "flex-1 bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2.5 text-xs text-white"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								disabled: savingCfg || !draftEconomyPreview.valid,
								onClick: handleSaveEconomy,
								className: "px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FFC84A] to-[#F59E0B] text-[#090611] text-xs font-black disabled:opacity-50",
								children: savingCfg ? "Saving..." : "Save Economy Settings"
							})]
						})
					]
				}), qaResults && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "p-4 rounded-2xl bg-[#160B2B] border border-cyan-400/30 space-y-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
						className: "text-xs font-black uppercase tracking-wider text-cyan-300",
						children: "Production Financial QA Assertions (Tests A–E)"
					}), qaResults.map((r) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: `p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${r.passed ? "bg-emerald-500/10 border-emerald-400/30 text-emerald-100" : "bg-rose-500/15 border-rose-400/40 text-rose-100"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "font-black",
							children: [
								r.testId,
								": ",
								r.name
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "text-[11px] font-mono opacity-85",
							children: ["Actual: ", r.actual]
						})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "font-black text-[10px] uppercase px-2 py-0.5 rounded-md bg-black/30",
							children: r.passed ? "PASS" : "FAIL"
						})]
					}, r.testId))]
				})]
			}),
			subTab === "packages" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-4",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "p-4 rounded-2xl bg-[#160B2B] border border-emerald-400/30 space-y-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
							className: "text-xs font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Wallet, { className: "w-4 h-4" }), " Credit Verified Coin Purchase (Tracks Paid vs Bonus Coins Separately)"]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
									value: buyTargetUid,
									onChange: (e) => setBuyTargetUid(e.target.value),
									className: "bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "",
										children: "Select Verified Buyer Account..."
									}), users.map((u) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", {
										value: u.uid,
										children: [
											u.fullName,
											" (",
											u.displayId || u.uid.slice(0, 8),
											") — ",
											u.coins.toLocaleString(),
											" 🪙"
										]
									}, u.uid))]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "number",
									value: buyPaidCoins,
									onChange: (e) => setBuyPaidCoins(e.target.value),
									placeholder: "Paid Coins (e.g. 100000)",
									className: "bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "number",
									value: buyBonusCoins,
									onChange: (e) => setBuyBonusCoins(e.target.value),
									placeholder: "Bonus Coins (Tracked Separately)",
									className: "bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "text",
									value: buyMethod,
									onChange: (e) => setBuyMethod(e.target.value),
									placeholder: "Payment Method (Bank / EasyPaisa / JazzCash)",
									className: "bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "text",
									value: buyRef,
									onChange: (e) => setBuyRef(e.target.value),
									placeholder: "Verified Payment Reference / Slip ID *",
									className: "bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									disabled: creditingBuy,
									onClick: handleCreditVerifiedPurchase,
									className: "py-2 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-[#041B10] font-black text-xs disabled:opacity-50",
									children: creditingBuy ? "Crediting..." : `Credit (PKR ${calculateCoinPurchasePricePkr(Number(buyPaidCoins || 0), economy).pricePkr.toLocaleString()})`
								})
							]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "p-4 rounded-2xl bg-[#160B2B] border border-white/10 space-y-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between flex-wrap gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
									className: "text-xs font-black uppercase tracking-wider text-[#FFC84A]",
									children: [
										"Coin Package Catalog (",
										packages.length,
										")"
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: async () => {
										const res = await adminSeedOfficialCoinPackages();
										if (res.success) onNotify("Official 100k = PKR 3,000 coin packages synced to Firestore.");
										else onError(res.error || "Failed to sync packages.");
									},
									className: "px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-black",
									children: "Sync Official 100k = PKR 3,000 Packs"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "number",
										value: pkgCoins,
										onChange: (e) => {
											setPkgCoins(e.target.value);
											const calc = calculateCoinPurchasePricePkr(Number(e.target.value || 0), economy);
											setPkgPricePkr(String(calc.pricePkr));
										},
										placeholder: "Paid Coins",
										className: "bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "number",
										value: pkgBonus,
										onChange: (e) => setPkgBonus(e.target.value),
										placeholder: "Bonus Coins",
										className: "bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "number",
										value: pkgPricePkr,
										onChange: (e) => setPkgPricePkr(e.target.value),
										placeholder: "Price PKR",
										className: "bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "text",
										value: pkgBadge,
										onChange: (e) => setPkgBadge(e.target.value),
										placeholder: "Promo Badge",
										className: "bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
										value: pkgVisibility,
										onChange: (e) => setPkgVisibility(e.target.value),
										className: "bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
												value: "public",
												children: "Public"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
												value: "vip_only",
												children: "VIP Only"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
												value: "hidden",
												children: "Hidden"
											})
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
										className: "flex items-center gap-1.5 text-white px-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "checkbox",
											checked: pkgPopular,
											onChange: (e) => setPkgPopular(e.target.checked)
										}), "Popular"]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
										className: "flex items-center gap-1.5 text-white px-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "checkbox",
											checked: pkgEnabled,
											onChange: (e) => setPkgEnabled(e.target.checked)
										}), "Active"]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										disabled: savingPkg,
										onClick: handleSavePkg,
										className: "py-2 px-3 rounded-xl bg-[#FFC84A] text-[#090611] font-black flex items-center justify-center gap-1",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "w-3.5 h-3.5" }), pkgId ? "Update Pack" : "Save Pack"]
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2",
								children: packages.map((p) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "p-3 rounded-2xl bg-[#0F071E] border border-white/10 flex items-center justify-between gap-2 text-xs",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "font-black text-[#FFC84A] font-mono",
											children: [
												"🪙 ",
												p.coins.toLocaleString(),
												" ",
												p.bonusCoins > 0 ? `(+${p.bonusCoins.toLocaleString()} bonus)` : ""
											]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "font-bold text-white font-mono",
											children: [
												"PKR ",
												p.pricePkr.toLocaleString(),
												" · ",
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "text-[10px] text-[#A59AB8]",
													children: p.enabled ? "ACTIVE" : "DISABLED"
												})
											]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "text-[10px] text-emerald-300 font-mono",
											children: [
												"Sales: ",
												p.purchaseCount || 0,
												" · Rev: PKR ",
												(p.totalRevenuePkr || 0).toLocaleString()
											]
										})
									] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-1",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => {
												setPkgId(p.id);
												setPkgCoins(String(p.coins));
												setPkgBonus(String(p.bonusCoins || 0));
												setPkgPricePkr(String(p.pricePkr));
												setPkgBadge(p.badge || "");
												setPkgVisibility(p.visibility || "public");
												setPkgPopular(Boolean(p.isPopular));
												setPkgPromo(Boolean(p.isPromotional));
												setPkgEnabled(p.enabled);
											},
											className: "p-1.5 rounded-lg bg-white/10 text-white hover:bg-white/20",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PenLine, { className: "w-3.5 h-3.5" })
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: async () => {
												const res = await adminDeleteCoinPackage(p.id, "Removed package from Admin Catalog");
												if (res.success) onNotify(`Deleted ${p.id}`);
												else onError(res.error || "Delete failed");
											},
											className: "p-1.5 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500/30",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "w-3.5 h-3.5" })
										})]
									})]
								}, p.id))
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "p-4 rounded-2xl bg-[#160B2B] border border-white/10 space-y-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
							className: "text-xs font-black uppercase tracking-wider text-white",
							children: [
								"Verified Coin Purchases (",
								coinPurchases.length,
								")"
							]
						}), coinPurchases.slice(0, 15).map((cp) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "p-2.5 rounded-xl bg-white/[0.03] border border-white/5 flex items-center justify-between text-xs",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "font-bold text-white",
								children: [
									cp.userName,
									" · +",
									cp.paidCoins.toLocaleString(),
									" Paid",
									cp.bonusCoins > 0 ? ` + ${cp.bonusCoins.toLocaleString()} Bonus` : "",
									" 🪙"
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "text-[10px] text-[#A59AB8] font-mono",
								children: [
									"Ref: ",
									cp.paymentReference,
									" · By: ",
									cp.verifiedBy,
									" · ",
									cp.createdAt.slice(0, 16)
								]
							})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "font-mono font-black text-emerald-400",
								children: ["PKR ", cp.amountPkr.toLocaleString()]
							})]
						}, cp.id))]
					})
				]
			}),
			subTab === "hosts" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-2 flex-wrap",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "relative flex-1 min-w-[200px]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "w-4 h-4 text-[#A59AB8] absolute left-3 top-1/2 -translate-y-1/2" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "text",
							value: hostSearch,
							onChange: (e) => setHostSearch(e.target.value),
							placeholder: "Search host by Name, Username, Lenzo ID, or UID...",
							className: "w-full bg-[#160B2B] border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs text-white"
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => downloadCsvReport(`lenzo-host-earnings-${todayKey}.csv`, [
							"UID",
							"Name",
							"DisplayID",
							"Available_Diamonds",
							"Pending_Diamonds",
							"Withdrawn_Diamonds",
							"Total_Earned",
							"Daily",
							"Monthly",
							"Est_Available_PKR"
						], filteredHostEarnings.map((h) => {
							const u = userMap.get(h.userId);
							return [
								h.userId,
								u?.fullName || "",
								u?.displayId || "",
								h.availableEarningsCoins,
								h.pendingWithdrawalCoins,
								h.totalWithdrawnCoins,
								h.totalEarnedDiamonds || 0,
								h.dailyEarnedDiamonds || 0,
								h.monthlyEarnedDiamonds || 0,
								roundPkr(h.availableEarningsCoins * economy.diamondWithdrawalPkrPerDiamond)
							];
						})),
						className: "px-3 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-black flex items-center gap-1.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "w-3.5 h-3.5" }), " Export Host Report"]
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "overflow-x-auto rounded-2xl border border-white/10 bg-[#160B2B]",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
						className: "w-full text-left text-xs",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", {
							className: "bg-white/[0.06] text-[10px] uppercase tracking-wider text-[#C5B9DE]",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-3",
									children: "Host"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-3",
									children: "Available 💎"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-3",
									children: "Pending 💎"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-3",
									children: "Withdrawn 💎"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-3",
									children: "Today / Month"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-3",
									children: "Payout Value"
								})
							] })
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", {
							className: "divide-y divide-white/[0.06]",
							children: filteredHostEarnings.map((h) => {
								const u = userMap.get(h.userId);
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
									className: "hover:bg-white/[0.03]",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
											className: "py-2 px-3",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "font-bold text-white",
												children: u?.fullName || h.userId.slice(0, 10)
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "text-[10px] text-[#A59AB8] font-mono",
												children: [
													u?.username || "",
													" · ID: ",
													u?.displayId || h.userId.slice(0, 8)
												]
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "py-2 px-3 font-mono font-bold text-cyan-300",
											children: h.availableEarningsCoins.toLocaleString()
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "py-2 px-3 font-mono text-amber-300",
											children: h.pendingWithdrawalCoins.toLocaleString()
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "py-2 px-3 font-mono text-emerald-400",
											children: h.totalWithdrawnCoins.toLocaleString()
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
											className: "py-2 px-3 font-mono text-white",
											children: [
												(h.dailyEarnedDiamonds || 0).toLocaleString(),
												" / ",
												(h.monthlyEarnedDiamonds || 0).toLocaleString()
											]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
											className: "py-2 px-3 font-mono font-bold text-emerald-300",
											children: ["PKR ", roundPkr(h.availableEarningsCoins * economy.diamondWithdrawalPkrPerDiamond).toLocaleString()]
										})
									]
								}, h.userId);
							})
						})]
					})
				})]
			}),
			subTab === "withdrawals" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-2 flex-wrap",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "text",
							value: wdSearch,
							onChange: (e) => setWdSearch(e.target.value),
							placeholder: "Search withdrawal ID, host name, ref...",
							className: "flex-1 min-w-[180px] bg-[#160B2B] border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
							value: wdFilter,
							onChange: (e) => setWdFilter(e.target.value),
							className: "bg-[#160B2B] border border-white/10 rounded-xl px-3 py-2 text-xs text-white",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", {
								value: "all",
								children: [
									"All Statuses (",
									withdrawals.length,
									")"
								]
							}), WITHDRAWAL_STATUS_OPTIONS.map((st) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: st,
								children: st.replace("_", " ").toUpperCase()
							}, st))]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => downloadCsvReport(`lenzo-withdrawals-${todayKey}.csv`, [
								"Withdrawal_ID",
								"Host",
								"Diamonds",
								"Gross_PKR",
								"Agency_Comm_PKR",
								"Fee_PKR",
								"Net_Payable_PKR",
								"Method",
								"Account",
								"Status",
								"Payment_Ref"
							], filteredWithdrawals.map((w) => [
								w.id,
								w.userName,
								w.coinsRequested,
								w.grossAmountPkr,
								w.agencyCommissionPkr || 0,
								w.feeAmountPkr || 0,
								w.finalPayablePkr,
								w.paymentDetails.bankOrProviderName,
								w.paymentDetails.accountNumber,
								w.status,
								w.paymentReference || ""
							])),
							className: "px-3 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-black flex items-center gap-1",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "w-3.5 h-3.5" }), " CSV"]
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "space-y-2.5",
					children: filteredWithdrawals.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "p-8 text-center rounded-2xl bg-[#160B2B] border border-white/10 text-xs text-[#A59AB8]",
						children: "No withdrawal requests match the current filter."
					}) : filteredWithdrawals.map((w) => {
						const isFinal = [
							"paid",
							"rejected",
							"cancelled"
						].includes(w.status);
						const isOpen = selectedWd?.id === w.id;
						return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "p-3.5 rounded-2xl bg-[#160B2B] border border-white/10 space-y-2 text-xs",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-start justify-between gap-2 flex-wrap",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "font-black text-white",
											children: [
												w.userName,
												" ",
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "font-mono text-[10px] text-[#A59AB8]",
													children: ["#", w.id.slice(-8).toUpperCase()]
												})
											]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "text-[11px] text-[#B9AECF]",
											children: [
												w.paymentDetails.bankOrProviderName,
												" · ",
												w.paymentDetails.accountTitle,
												" ·",
												" ",
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "font-mono text-white",
													children: w.paymentDetails.accountNumber
												})
											]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "text-[10px] text-[#A59AB8] font-mono",
											children: [
												"💎 ",
												w.coinsRequested.toLocaleString(),
												" → Gross PKR ",
												w.grossAmountPkr.toLocaleString(),
												" ",
												"− Agency PKR ",
												(w.agencyCommissionPkr || 0).toLocaleString(),
												" ",
												"− Fee PKR ",
												(w.feeAmountPkr || 0).toLocaleString(),
												" ",
												"= ",
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", {
													className: "text-emerald-400",
													children: ["Net PKR ", w.finalPayablePkr.toLocaleString()]
												})
											]
										})
									] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: `px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${w.status === "paid" ? "bg-emerald-500/20 text-emerald-300" : w.status === "rejected" || w.status === "cancelled" ? "bg-rose-500/20 text-rose-300" : "bg-amber-500/20 text-amber-300"}`,
											children: w.status.replace("_", " ")
										}), !isFinal && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => {
												setSelectedWd(isOpen ? null : w);
												setWdRemarks(w.adminRemarks || "");
												setWdPayRef(w.paymentReference || "");
											},
											className: "px-3 py-1 rounded-lg bg-[#FFC84A] text-[#090611] text-[10px] font-black",
											children: isOpen ? "Close" : "Process"
										})]
									})]
								}),
								w.paymentReference && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-[10px] font-mono text-cyan-300",
									children: [
										"Payment Ref: ",
										w.paymentReference,
										" ",
										w.processedByAdmin ? `· Processed by ${w.processedByAdmin}` : ""
									]
								}),
								isOpen && !isFinal && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "pt-2 border-t border-white/10 space-y-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "grid grid-cols-1 sm:grid-cols-2 gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "text",
											value: wdPayRef,
											onChange: (e) => setWdPayRef(e.target.value),
											placeholder: "Bank UTR / EasyPaisa / JazzCash TX ID",
											className: "bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "text",
											value: wdRemarks,
											onChange: (e) => setWdRemarks(e.target.value),
											placeholder: "Admin remarks / verification note",
											className: "bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white"
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "flex flex-wrap gap-1.5",
										children: [
											"under_review",
											"approved",
											"processing",
											"paid",
											"rejected",
											"cancelled"
										].map((st) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											disabled: processingWd,
											onClick: () => handleUpdateWithdrawal(w, st),
											className: `px-3 py-1.5 rounded-xl text-[10px] font-black uppercase ${st === "paid" ? "bg-emerald-500 text-[#041B10]" : st === "rejected" || st === "cancelled" ? "bg-rose-500/25 text-rose-200 border border-rose-400/40" : "bg-white/10 text-white hover:bg-white/20"}`,
											children: ["Mark ", st.replace("_", " ")]
										}, st))
									})]
								})
							]
						}, w.id);
					})
				})]
			}),
			subTab === "agencies" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "p-4 rounded-2xl bg-[#160B2B] border border-purple-400/30 space-y-3",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
							className: "text-xs font-black uppercase tracking-wider text-purple-200",
							children: "Host Agency Commission Rules (Independent from 40% App / 60% Host Split)"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "text-[11px] text-[#B9AECF]",
							children: [
								"Agency commission is calculated ONLY once on Host withdrawal Gross PKR (Diamonds × ",
								economy.diamondWithdrawalPkrPerDiamond,
								") and never deducted twice."
							]
						}),
						hostAgencies.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs text-[#A59AB8] py-4 text-center",
							children: "No active Host Agencies registered yet."
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "space-y-2",
							children: hostAgencies.map((ag) => {
								const rec = agencyRecords.find((r) => r.agencyId === ag.id);
								const currentInput = agencyOverrideInputs[ag.id] ?? (rec?.commissionPercentOverride !== void 0 && rec?.commissionPercentOverride !== null ? String(rec.commissionPercentOverride) : String(economy.agencyCommissionPercent));
								const preview = calculateWithdrawalWaterfall(1e5, economy, {
									hostHasActiveAgency: true,
									agencyCommissionOverridePercent: Number(currentInput || 0)
								});
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "p-3 rounded-xl bg-[#0F071E] border border-white/10 space-y-2 text-xs",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center justify-between flex-wrap gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "font-black text-white",
											children: [
												ag.name,
												" ",
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "font-mono text-amber-300",
													children: [
														"(",
														ag.agencyCode,
														")"
													]
												})
											]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "text-[10px] text-[#A59AB8]",
											children: [
												"Owner: ",
												ag.ownerName,
												" · Hosts: ",
												ag.totalHosts || 0,
												" · Earned Comm: PKR ",
												(rec?.totalCommissionEarnedPkr || 0).toLocaleString(),
												" · Pending: PKR ",
												(rec?.pendingCommissionPkr || 0).toLocaleString()
											]
										})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center gap-2",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													type: "number",
													step: "0.5",
													min: 0,
													max: 50,
													value: currentInput,
													onChange: (e) => setAgencyOverrideInputs((prev) => ({
														...prev,
														[ag.id]: e.target.value
													})),
													className: "w-20 bg-[#160B2B] border border-white/15 rounded-lg px-2 py-1 text-white font-mono text-center"
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "text-[#A59AB8]",
													children: "%"
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													onClick: async () => {
														const pct = Number(currentInput);
														const res = await adminUpdateAgencyCommissionOverride({
															agencyId: ag.id,
															agencyName: ag.name,
															agencyOwnerUid: ag.ownerUid,
															commissionPercentOverride: Number.isFinite(pct) ? pct : null,
															reason: `Set ${ag.name} commission to ${pct}%`
														});
														if (res.success) onNotify(`Updated ${ag.name} commission to ${pct}%.`);
														else onError(res.error || "Update failed.");
													},
													className: "px-3 py-1 rounded-lg bg-[#FFC84A] text-[#090611] font-black text-[10px]",
													children: "Apply"
												})
											]
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "text-[10px] font-mono text-cyan-200",
										children: [
											"Impact on 100k 💎 Withdrawal: Gross PKR ",
											preview.grossAmountPkr.toLocaleString(),
											" → Agency PKR ",
											preview.agencyCommissionPkr.toLocaleString(),
											" · Host Net PKR ",
											preview.netPayablePkr.toLocaleString()
										]
									})]
								}, ag.id);
							})
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "p-4 rounded-2xl bg-[#160B2B] border border-white/10 space-y-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
						className: "text-xs font-black uppercase tracking-wider text-white",
						children: [
							"Agency Commission Ledger (",
							agencyCommissions.length,
							")"
						]
					}), agencyCommissions.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-xs text-[#A59AB8] py-4 text-center",
						children: "No agency commissions accrued yet."
					}) : agencyCommissions.map((c) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "p-2.5 rounded-xl bg-white/[0.03] border border-white/5 flex items-center justify-between gap-2 text-xs",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "font-bold text-white",
							children: [
								c.agencyName,
								" ← ",
								c.hostName,
								" (",
								c.commissionPercent,
								"%)"
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "text-[10px] text-[#A59AB8] font-mono",
							children: [
								"WD #",
								c.withdrawalId.slice(-6).toUpperCase(),
								" · ",
								c.diamondsWithdrawn.toLocaleString(),
								" 💎 · ",
								c.status.toUpperCase()
							]
						})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "font-mono font-black text-purple-300",
								children: ["PKR ", c.commissionPkr.toLocaleString()]
							}), c.status === "accrued" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: async () => {
									const res = await adminMarkAgencyCommissionPaid(c, `AG-${Date.now().toString().slice(-6)}`);
									if (res.success) onNotify(`Marked agency commission PKR ${c.commissionPkr.toLocaleString()} PAID.`);
									else onError(res.error || "Failed to mark paid.");
								},
								className: "px-2.5 py-1 rounded-lg bg-emerald-500 text-[#041B10] text-[10px] font-black",
								children: "Mark Paid"
							})]
						})]
					}, c.id))]
				})]
			}),
			subTab === "ledger" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-4",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "p-4 rounded-2xl bg-[#160B2B] border border-cyan-400/30 space-y-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between flex-wrap gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
								className: "text-xs font-black uppercase tracking-wider text-cyan-300",
								children: "Idempotent Migration & Balance Reconciliation"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-[11px] text-[#B9AECF]",
								children: "Verifies all existing user Coin & Diamond ledgers without ever resetting, overwriting, or inventing balances."
							})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								disabled: runningRecon,
								onClick: handleRunReconciliation,
								className: "px-3.5 py-2 rounded-xl bg-cyan-500 text-[#041B10] text-xs font-black flex items-center gap-1.5 disabled:opacity-50",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: `w-3.5 h-3.5 ${runningRecon ? "animate-spin" : ""}` }), runningRecon ? "Scanning..." : "Run Reconciliation Audit"]
							})]
						}), reconReport && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "p-3 rounded-xl bg-[#0F071E] border border-white/10 space-y-2 text-xs",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: ["Users Scanned: ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
										className: "text-white",
										children: reconReport.usersScanned
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: ["Circulating Coins: ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
										className: "text-[#FFC84A]",
										children: reconReport.totalCirculatingCoins.toLocaleString()
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: ["Host Diamonds: ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
										className: "text-cyan-300",
										children: reconReport.totalAvailableDiamonds.toLocaleString()
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: ["Flags: ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
										className: reconReport.flags.length ? "text-amber-300" : "text-emerald-400",
										children: reconReport.flags.length
									})] })
								]
							}), reconReport.flags.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "space-y-1 pt-2 border-t border-white/10",
								children: reconReport.flags.map((f, idx) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-[11px] text-amber-200 flex items-center gap-1.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "w-3.5 h-3.5 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
										f.userName,
										" (",
										f.field,
										"): profile=",
										f.profileValue.toLocaleString(),
										" vs ledger=",
										f.ledgerValue.toLocaleString(),
										" — ",
										f.note
									] })]
								}, `${f.uid}_${f.field}_${idx}`))
							})]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "p-4 rounded-2xl bg-[#160B2B] border border-emerald-400/25 space-y-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
							className: "text-xs font-black uppercase tracking-wider text-emerald-300",
							children: [
								"App Beans / Platform Revenue Ledger (",
								beansLedger.length,
								")"
							]
						}), beansLedger.slice(0, 20).map((b) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "p-2.5 rounded-xl bg-white/[0.03] border border-white/5 flex items-center justify-between text-xs",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "font-bold text-white",
								children: [
									"+",
									b.beansAmount.toLocaleString(),
									" App Beans (",
									b.appSharePercent,
									"%) · ",
									b.senderName,
									" → ",
									b.receiverName
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "text-[10px] text-[#A59AB8] font-mono",
								children: [
									"Gross: ",
									b.grossCoins.toLocaleString(),
									" 🪙 · Host: ",
									b.hostDiamondsIssued.toLocaleString(),
									" 💎 · v",
									b.configVersion,
									" · ",
									b.dayKey
								]
							})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "font-mono text-emerald-300 font-bold",
								children: ["≈ PKR ", b.estimatedAppRevenuePkr.toLocaleString()]
							})]
						}, b.id))]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "p-4 rounded-2xl bg-[#160B2B] border border-white/10 space-y-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
							className: "text-xs font-black uppercase tracking-wider text-[#FFC84A]",
							children: [
								"Financial Admin Audit Trail (",
								auditLogs.length,
								")"
							]
						}), auditLogs.slice(0, 25).map((log) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "p-2.5 rounded-xl bg-white/[0.03] border border-white/5 space-y-0.5 text-xs",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between text-[10px]",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-black uppercase text-[#FFC84A]",
										children: log.action
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-mono text-[#A59AB8]",
										children: log.createdAt.slice(0, 19).replace("T", " ")
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "font-bold text-white",
									children: log.targetLabel
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-[10px] font-mono text-[#B9AECF]",
									children: [
										"Admin: ",
										log.adminEmail,
										" · Reason: ",
										log.reason
									]
								})
							]
						}, log.id))]
					})
				]
			}),
			subTab === "economy_audit" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-4",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "p-3 rounded-2xl bg-[#160B2B] border border-amber-400/25",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[10px] text-[#A59AB8] block",
										children: "Gift Coins Deducted"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-base font-black text-[#FFC84A] font-mono",
										children: giftAuditStats.totalCoinsSpent.toLocaleString()
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-[10px] text-[#B9AECF] block",
										children: [giftAuditStats.totalGiftsDelivered.toLocaleString(), " Gifts Sent"]
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "p-3 rounded-2xl bg-[#160B2B] border border-purple-400/30",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[10px] text-[#A59AB8] block",
										children: "Combo Transactions"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-base font-black text-purple-300 font-mono",
										children: giftAuditStats.comboTxCount.toLocaleString()
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-[10px] text-amber-300 block",
										children: [giftAuditStats.clampedComboCount, " Auto-Stopped"]
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "p-3 rounded-2xl bg-[#160B2B] border border-rose-400/35",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[10px] text-[#A59AB8] block",
										children: "Rejected / Failed Gifts"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-base font-black text-rose-300 font-mono",
										children: giftAuditStats.failedGiftCount.toLocaleString()
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[10px] text-rose-200/80 block",
										children: "Zero Coins Deducted"
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "p-3 rounded-2xl bg-[#160B2B] border border-emerald-400/30",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[10px] text-[#A59AB8] block",
										children: "Circulating User Coins"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-base font-black text-emerald-300 font-mono",
										children: giftAuditStats.totalCirculatingCoins.toLocaleString()
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-[10px] text-[#B9AECF] block",
										children: [users.length, " Registered Users"]
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "p-3 rounded-2xl bg-[#160B2B] border border-cyan-400/30",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[10px] text-[#A59AB8] block",
										children: "Users Level > 0"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-base font-black text-cyan-300 font-mono",
										children: giftAuditStats.usersLevelGt0.toLocaleString()
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[10px] text-[#B9AECF] block",
										children: "Spend-Backed Only"
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "p-3 rounded-2xl bg-[#160B2B] border border-white/15",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[10px] text-[#A59AB8] block",
										children: "Active VIP Accounts"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-base font-black text-white font-mono",
										children: giftAuditStats.usersVipActive.toLocaleString()
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[10px] text-emerald-300 block",
										children: "Decoupled from Level"
									})
								]
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "p-4 rounded-2xl bg-[#160B2B] border border-rose-400/40 space-y-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-start justify-between flex-wrap gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
								className: "text-xs font-black uppercase tracking-wider text-rose-300 flex items-center gap-1.5",
								children: [resetLockStatus.alreadyExecuted ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Lock, { className: "w-4 h-4 text-emerald-400" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCcw, { className: "w-4 h-4 text-rose-400" }), "Super Admin Controlled One-Time Economy Reset (v1)"]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-[11px] text-[#B9AECF] mt-0.5",
								children: "Resets existing users' Coins, Level, and VIP status to 0 / Disabled ONCE. Permanently preserves all accounts, Firebase UIDs, Permanent User IDs, profiles, reels, followers, agencies, gift assets, Host Diamond earnings, and withdrawal records. Never auto-runs on boot or login."
							})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: `px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${resetLockStatus.alreadyExecuted ? "bg-emerald-500/20 border border-emerald-400/40 text-emerald-300" : "bg-amber-500/20 border border-amber-400/40 text-amber-200"}`,
								children: resetLockStatus.alreadyExecuted ? "COMPLETED & PERMANENTLY LOCKED" : "READY — SUPER ADMIN AUTH REQUIRED"
							})]
						}), resetLockStatus.alreadyExecuted && resetLockStatus.lockRecord ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/30 space-y-2 text-xs",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "font-black text-emerald-300 flex items-center gap-1.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "w-4 h-4" }), "One-Time Reset Report (Locked Permanently — Cannot Run Again)"]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: ["Users Reset: ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
											className: "text-white",
											children: resetLockStatus.lockRecord.affectedUsersCount
										})] }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: ["Wallet Coins Reset: ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
											className: "text-[#FFC84A]",
											children: resetLockStatus.lockRecord.totalWalletCoinsReset.toLocaleString()
										})] }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: ["Qualifying Spend Reset: ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
											className: "text-purple-300",
											children: resetLockStatus.lockRecord.totalQualifyingSpendReset.toLocaleString()
										})] }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: ["Host 💎 Preserved: ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
											className: "text-cyan-300",
											children: resetLockStatus.lockRecord.preservedHostDiamondsTotal.toLocaleString()
										})] })
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-[10px] font-mono text-[#B9AECF]",
									children: [
										"Backup ID: ",
										resetLockStatus.lockRecord.backupId,
										" · Executed By: ",
										resetLockStatus.lockRecord.executedByEmail,
										" · At: ",
										resetLockStatus.lockRecord.executedAt
									]
								})
							]
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-3",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex flex-wrap items-center gap-2",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											disabled: runningDryRun,
											onClick: handleRunDryRunAudit,
											className: "px-3.5 py-2 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-xs font-black flex items-center gap-1.5 disabled:opacity-50",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: `w-3.5 h-3.5 ${runningDryRun ? "animate-spin" : ""}` }), runningDryRun ? "Auditing..." : "Step 1: Run Dry-Run Audit & Field Report"]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											disabled: exportingBackup,
											onClick: handleExportEconomyBackup,
											className: "px-3.5 py-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-black flex items-center gap-1.5 disabled:opacity-50",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "w-3.5 h-3.5" }), exportingBackup ? "Exporting Backup..." : "Step 2: Export & Download Full JSON Backup"]
										}),
										verifiedBackupId && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "text-[10px] font-mono text-emerald-300",
											children: ["✓ Backup Verified: ", backupFileInfo]
										})
									]
								}),
								dryRunReport && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "p-3 rounded-xl bg-[#0F071E] border border-cyan-400/25 space-y-2.5 text-xs",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "font-black text-cyan-300 text-[11px] uppercase",
											children: "Pre-Reset Dry-Run Audit Report (Read-Only — Zero Changes Applied)"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: ["Users Scanned: ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
													className: "text-white",
													children: dryRunReport.totalUsersScanned
												})] }),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
													"Users w/ Coins: ",
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
														className: "text-[#FFC84A]",
														children: dryRunReport.usersWithNonZeroCoins
													}),
													" (",
													dryRunReport.totalWalletCoinsToReset.toLocaleString(),
													" 🪙)"
												] }),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: ["Users w/ Level > 0: ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
													className: "text-purple-300",
													children: dryRunReport.usersWithNonZeroLevel
												})] }),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: ["Users w/ VIP: ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
													className: "text-rose-300",
													children: dryRunReport.usersWithActiveVip
												})] }),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: ["Preserved Host 💎: ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
													className: "text-cyan-300",
													children: dryRunReport.preservedHostDiamondsTotal.toLocaleString()
												})] }),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: ["Preserved Withdrawals: ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
													className: "text-emerald-300",
													children: dryRunReport.preservedWithdrawalRequestsCount
												})] }),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: ["Profile Coins: ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
													className: "text-amber-200",
													children: dryRunReport.totalProfileCoinsToReset.toLocaleString()
												})] }),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: ["Qualifying Spend: ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
													className: "text-purple-200",
													children: dryRunReport.totalQualifyingSpendToReset.toLocaleString()
												})] })
											]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "space-y-1.5 pt-2 border-t border-white/10",
											children: dryRunReport.fieldAudit.map((fa) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "text-[10px] font-mono bg-white/[0.03] p-2 rounded-lg",
												children: [
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
														className: "font-bold text-white",
														children: fa.collection
													}),
													/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
														className: "text-rose-300",
														children: ["Reset: ", fa.fieldsReset.join(", ")]
													}),
													/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
														className: "text-emerald-300",
														children: ["Preserved: ", fa.fieldsPreserved.join(", ")]
													})
												]
											}, fa.collection))
										})
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "p-3 rounded-xl bg-rose-500/10 border border-rose-400/30 space-y-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "text-[11px] font-black text-rose-200",
										children: [
											"Step 3: Super Admin Explicit Authorization (Type exact phrase:",
											" ",
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "font-mono text-[#FFC84A]",
												children: "RESET LENZO ECONOMY V1"
											}),
											")"
										]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												type: "text",
												value: resetPhraseInput,
												onChange: (e) => setResetPhraseInput(e.target.value),
												placeholder: "RESET LENZO ECONOMY V1",
												className: "bg-[#0F071E] border border-rose-400/40 rounded-xl px-3 py-2 text-white font-mono"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												type: "text",
												value: resetReasonInput,
												onChange: (e) => setResetReasonInput(e.target.value),
												placeholder: "Audit reason...",
												className: "bg-[#0F071E] border border-white/15 rounded-xl px-3 py-2 text-white"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												disabled: executingReset || !verifiedBackupId || resetPhraseInput.trim() !== "RESET LENZO ECONOMY V1",
												onClick: handleExecuteOneTimeReset,
												className: "px-4 py-2 rounded-xl bg-rose-500 text-white font-black text-xs disabled:opacity-40",
												children: executingReset ? "Executing Reset..." : "Execute One-Time Economy Reset"
											})
										]
									})]
								})
							]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 lg:grid-cols-2 gap-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "p-4 rounded-2xl bg-[#160B2B] border border-white/10 space-y-2.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
									className: "text-xs font-black uppercase tracking-wider text-[#FFC84A]",
									children: [
										"Verified Gift & Combo Transactions (",
										giftTxs.length,
										")"
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: () => downloadCsvReport(`lenzo-gifts-combo-audit-${todayKey}.csv`, [
										"TX_ID",
										"Date",
										"Sender",
										"Receiver",
										"Gift",
										"Requested",
										"Delivered",
										"Coins_Deducted",
										"Prev_Bal",
										"Rem_Bal",
										"Is_Combo",
										"Combo_Stopped"
									], giftTxs.map((g) => [
										g.id,
										g.createdAt,
										g.senderName,
										g.receiverName,
										g.giftName,
										g.requestedQuantity ?? g.quantity,
										g.quantity,
										g.coinAmount,
										g.previousBalance ?? "",
										g.remainingBalance ?? "",
										g.isCombo ? "YES" : "NO",
										g.comboStopped ? "YES" : "NO"
									])),
									className: "px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-black flex items-center gap-1",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "w-3 h-3" }), " CSV"]
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "space-y-1.5 max-h-80 overflow-y-auto pr-1",
								children: giftTxs.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-xs text-[#A59AB8] py-4 text-center",
									children: "No completed gift transactions yet."
								}) : giftTxs.slice(0, 30).map((g) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "p-2.5 rounded-xl bg-white/[0.03] border border-white/5 text-[11px] space-y-0.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center justify-between gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "font-bold text-white truncate",
											children: [
												g.senderName,
												" → ",
												g.receiverName,
												" (",
												g.quantity,
												"× ",
												g.giftName,
												")"
											]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "font-mono font-black text-[#FFC84A] shrink-0",
											children: [
												"-",
												g.coinAmount.toLocaleString(),
												" 🪙"
											]
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "text-[10px] text-[#A59AB8] font-mono flex flex-wrap items-center gap-2",
										children: [
											typeof g.previousBalance === "number" && typeof g.remainingBalance === "number" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
												"Bal: ",
												g.previousBalance.toLocaleString(),
												" → ",
												g.remainingBalance.toLocaleString()
											] }),
											g.isCombo && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
												className: "px-1.5 py-0.5 rounded bg-purple-500/25 text-purple-200 font-bold",
												children: ["COMBO", g.comboCount ? ` ×${g.comboCount}` : ""]
											}),
											g.comboStopped && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-200 font-bold",
												children: "AUTO-STOPPED"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
												"Host: +",
												g.hostDiamondsAmount.toLocaleString(),
												" 💎"
											] })
										]
									})]
								}, g.id))
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "p-4 rounded-2xl bg-[#160B2B] border border-rose-400/25 space-y-2.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
									className: "text-xs font-black uppercase tracking-wider text-rose-300 flex items-center gap-1.5",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleX, { className: "w-3.5 h-3.5" }),
										" Failed / Rejected Gift Requests (",
										failedGiftTxs.length,
										")"
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: () => downloadCsvReport(`lenzo-failed-gifts-${todayKey}.csv`, [
										"ID",
										"Date",
										"Sender",
										"Gift",
										"Unit_Price",
										"Req_Qty",
										"Available_Coins",
										"Required_Coins",
										"Code",
										"Reason"
									], failedGiftTxs.map((f) => [
										f.id,
										f.createdAt,
										f.senderName,
										f.giftName,
										f.unitPriceCoins,
										f.requestedQuantity,
										f.availableBalance,
										f.requiredCoins,
										f.errorCode,
										f.reason
									])),
									className: "px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-400/40 text-rose-200 text-[10px] font-black flex items-center gap-1",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "w-3 h-3" }), " CSV"]
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "space-y-1.5 max-h-80 overflow-y-auto pr-1",
								children: failedGiftTxs.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-xs text-[#A59AB8] py-4 text-center",
									children: "No rejected or failed gift attempts logged."
								}) : failedGiftTxs.slice(0, 30).map((f) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "p-2.5 rounded-xl bg-rose-500/[0.06] border border-rose-400/20 text-[11px] space-y-0.5",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center justify-between gap-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
												className: "font-bold text-white truncate",
												children: [
													f.senderName,
													" · ",
													f.requestedQuantity,
													"× ",
													f.giftName
												]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "text-[10px] font-mono font-black text-rose-300 uppercase shrink-0",
												children: f.errorCode
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[10px] text-rose-200",
											children: f.reason
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "text-[10px] font-mono text-[#A59AB8]",
											children: [
												"Avail: ",
												f.availableBalance.toLocaleString(),
												" 🪙 vs Req: ",
												f.requiredCoins.toLocaleString(),
												" 🪙 · ",
												f.createdAt.slice(0, 19).replace("T", " ")
											]
										})
									]
								}, f.id))
							})]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "p-4 rounded-2xl bg-[#160B2B] border border-white/10 space-y-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between flex-wrap gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
								className: "text-xs font-black uppercase tracking-wider text-white",
								children: [
									"User Coin Balances, Levels & VIP Audit (",
									users.length,
									")"
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "relative min-w-[220px]",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "w-3.5 h-3.5 text-[#A59AB8] absolute left-3 top-1/2 -translate-y-1/2" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "text",
									value: userAuditSearch,
									onChange: (e) => setUserAuditSearch(e.target.value),
									placeholder: "Search user name, ID, UID...",
									className: "w-full bg-[#0F071E] border border-white/15 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white"
								})]
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "overflow-x-auto rounded-xl border border-white/10",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
								className: "w-full text-left text-xs",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", {
									className: "bg-white/[0.06] text-[10px] uppercase tracking-wider text-[#C5B9DE]",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
											className: "py-2 px-3",
											children: "User / Permanent ID"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
											className: "py-2 px-3",
											children: "Gifting Coins"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
											className: "py-2 px-3",
											children: "User Level"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
											className: "py-2 px-3",
											children: "VIP Status"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
											className: "py-2 px-3",
											children: "Preserved 💎"
										})
									] })
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", {
									className: "divide-y divide-white/[0.06]",
									children: filteredAuditUsers.map((u) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
										className: "hover:bg-white/[0.03]",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
												className: "py-2 px-3",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "font-bold text-white",
													children: u.fullName || "User"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "text-[10px] font-mono text-[#A59AB8]",
													children: [
														"ID: ",
														u.displayId || u.uid.slice(0, 8),
														" · ",
														u.username || ""
													]
												})]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
												className: "py-2 px-3 font-mono font-bold text-[#FFC84A]",
												children: Math.max(0, Number(u.coins || 0)).toLocaleString()
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
												className: "py-2 px-3 font-mono font-bold text-cyan-300",
												children: ["Lv.", Math.max(0, Number(u.level || 0))]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
												className: "py-2 px-3 font-mono text-[11px]",
												children: u.isVIP || (u.vipLevel || 0) > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold",
													children: ["VIP ", u.vipLevel || 1]
												}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "text-[#A59AB8]",
													children: "Disabled (0)"
												})
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
												className: "py-2 px-3 font-mono text-emerald-300",
												children: ["💎 ", Math.max(0, Number(u.diamonds || 0)).toLocaleString()]
											})
										]
									}, u.uid))
								})]
							})
						})]
					})
				]
			})
		]
	});
};
// src/components/admin/AdminGiftsAndCoinsSection.tsx
var ANIMATION_OPTIONS = [
	"pop",
	"glow",
	"float",
	"blast"
];
var BLEND_MODE_OPTIONS = [
	{
		value: "normal",
		label: "Normal (Semi-Transparent)"
	},
	{
		value: "screen",
		label: "Screen (Dark BG Transparent)"
	},
	{
		value: "lighten",
		label: "Lighten (Bright Glow Blend)"
	}
];
var GRADIENT_PRESETS = [
	{
		label: "Violet Pink",
		value: "from-[#8B20FF] to-[#F328D5]"
	},
	{
		label: "Royal Gold",
		value: "from-amber-400 to-yellow-600"
	},
	{
		label: "Crimson Rose",
		value: "from-rose-500 to-red-600"
	},
	{
		label: "Ocean Cyan",
		value: "from-cyan-400 to-blue-600"
	},
	{
		label: "Emerald Mint",
		value: "from-emerald-400 to-teal-600"
	}
];
var AdminGiftsAndCoinsSection = ({ giftOverrides, giftCategories, giftTxs, onNotify, onError }) => {
	const [subTab, setSubTab] = (0, import_react.useState)("catalog");
	const [catalogSearch, setCatalogSearch] = (0, import_react.useState)("");
	const [catalogFilter, setCatalogFilter] = (0, import_react.useState)("all");
	const [historySearch, setHistorySearch] = (0, import_react.useState)("");
	const [editingGift, setEditingGift] = (0, import_react.useState)(null);
	const [savingGift, setSavingGift] = (0, import_react.useState)(false);
	const [uploadingThumb, setUploadingThumb] = (0, import_react.useState)(false);
	const [thumbUploadPct, setThumbUploadPct] = (0, import_react.useState)(0);
	const [uploadingAnim, setUploadingAnim] = (0, import_react.useState)(false);
	const [animUploadPct, setAnimUploadPct] = (0, import_react.useState)(0);
	const thumbFileInputRef = (0, import_react.useRef)(null);
	const animFileInputRef = (0, import_react.useRef)(null);
	const [editingCategory, setEditingCategory] = (0, import_react.useState)(null);
	const [savingCategory, setSavingCategory] = (0, import_react.useState)(false);
	const [previewGift, setPreviewGift] = (0, import_react.useState)(null);
	const [savingPreview, setSavingPreview] = (0, import_react.useState)(false);
	const overrideMap = (0, import_react.useMemo)(() => {
		const map = /* @__PURE__ */ new Map();
		giftOverrides.forEach((g) => map.set(g.id, g));
		return map;
	}, [giftOverrides]);
	const categorySelectOptions = (0, import_react.useMemo)(() => {
		const names = /* @__PURE__ */ new Set(["Animated"]);
		giftCategories.forEach((c) => {
			if (c.name.trim()) names.add(c.name.trim());
		});
		if (editingGift?.category?.trim()) names.add(editingGift.category.trim());
		return Array.from(names);
	}, [giftCategories, editingGift?.category]);
	const combinedCatalog = (0, import_react.useMemo)(() => {
		const baseIds = new Set(ALL_500_GIFTS.map((g) => g.id));
		const list = [];
		giftOverrides.filter((ov) => !baseIds.has(ov.id)).forEach((ov) => {
			const rawSvga = ov.svgaUrl || (isSvgaAssetUrl(ov.videoUrl || ov.animationUrl) ? ov.videoUrl || ov.animationUrl || "" : "");
			const rawVideo = rawSvga ? "" : ov.videoUrl || ov.animationUrl || "";
			const format = detectGiftAnimationFormat(rawVideo, rawSvga, ov.animationFormat);
			list.push({
				id: ov.id,
				name: ov.name,
				category: ov.category || "Animated",
				coins: ov.coins,
				levelValue: typeof ov.levelValue === "number" ? ov.levelValue : ov.coins,
				icon: ov.icon,
				thumbnailUrl: ov.thumbnailUrl || ov.iconUrl || "",
				imageColor: ov.imageColor,
				animationType: ov.animationType,
				animationFormat: format,
				videoUrl: rawVideo,
				svgaUrl: rawSvga,
				isFullScreenVideo: Boolean(ov.isFullScreenVideo || rawVideo || rawSvga),
				opacity: ov.opacity ?? .84,
				blendMode: ov.blendMode ?? "normal",
				featherEdges: ov.featherEdges ?? true,
				soundEnabled: ov.soundEnabled ?? true,
				volume: ov.volume ?? .85,
				hasNativeAlpha: ov.hasNativeAlpha ?? false,
				hasNativeAudio: ov.hasNativeAudio ?? Boolean(rawVideo && !rawSvga),
				enabled: ov.enabled,
				sortOrder: ov.sortOrder,
				isCustom: true,
				isOverridden: true
			});
		});
		ALL_500_GIFTS.forEach((base, idx) => {
			const ov = overrideMap.get(base.id);
			const rawSvga = ov?.svgaUrl || (isSvgaAssetUrl(ov?.videoUrl || ov?.animationUrl) ? ov?.videoUrl || ov?.animationUrl || "" : "");
			const rawVideo = rawSvga ? "" : ov?.videoUrl || ov?.animationUrl || base.videoUrl || "";
			const thumbnailUrl = ov?.thumbnailUrl || ov?.iconUrl || base.thumbnailUrl || "";
			const coins = ov?.coins ?? base.coins;
			const format = detectGiftAnimationFormat(rawVideo, rawSvga, ov?.animationFormat || base.animationFormat);
			list.push({
				id: base.id,
				name: ov?.name ?? base.name,
				category: ov?.category ?? base.category,
				coins,
				levelValue: typeof ov?.levelValue === "number" ? ov.levelValue : base.levelValue ?? coins,
				icon: ov?.icon ?? base.icon,
				thumbnailUrl,
				imageColor: ov?.imageColor ?? base.imageColor,
				animationType: ov?.animationType ?? base.animationType,
				animationFormat: format,
				videoUrl: rawVideo,
				svgaUrl: rawSvga,
				isFullScreenVideo: Boolean(ov?.isFullScreenVideo ?? base.isFullScreenVideo ?? (rawVideo || rawSvga)),
				opacity: ov?.opacity ?? base.opacity ?? .84,
				blendMode: ov?.blendMode ?? base.blendMode ?? "normal",
				featherEdges: ov?.featherEdges ?? base.featherEdges ?? true,
				soundEnabled: ov?.soundEnabled ?? base.soundEnabled ?? true,
				volume: ov?.volume ?? base.volume ?? .85,
				hasNativeAlpha: ov?.hasNativeAlpha ?? base.hasNativeAlpha ?? false,
				hasNativeAudio: ov?.hasNativeAudio ?? base.hasNativeAudio ?? false,
				enabled: ov ? ov.enabled : true,
				sortOrder: ov?.sortOrder ?? idx + 1,
				isCustom: false,
				isOverridden: Boolean(ov)
			});
		});
		const q = catalogSearch.trim().toLowerCase();
		return list.filter((item) => {
			if (catalogFilter === "animated" && !item.videoUrl && !item.svgaUrl) return false;
			if (catalogFilter === "custom_or_edited" && !item.isOverridden) return false;
			if (catalogFilter === "disabled" && item.enabled) return false;
			if (!q) return true;
			return item.name.toLowerCase().includes(q) || item.id.toLowerCase().includes(q) || item.category.toLowerCase().includes(q) || String(item.coins).includes(q) || item.animationFormat.toLowerCase().includes(q);
		});
	}, [
		giftOverrides,
		overrideMap,
		catalogSearch,
		catalogFilter
	]);
	const totalAnimatedCount = (0, import_react.useMemo)(() => {
		const baseIds = new Set(ALL_500_GIFTS.map((g) => g.id));
		const customAnimated = giftOverrides.filter((g) => !baseIds.has(g.id) && Boolean(g.videoUrl || g.svgaUrl || g.animationUrl)).length;
		return ALL_500_GIFTS.length + customAnimated;
	}, [giftOverrides]);
	const filteredGiftHistory = (0, import_react.useMemo)(() => {
		const q = historySearch.trim().toLowerCase();
		if (!q) return giftTxs.slice(0, 120);
		return giftTxs.filter((tx) => (tx.giftName || "").toLowerCase().includes(q) || (tx.senderId || "").toLowerCase().includes(q) || (tx.receiverId || "").toLowerCase().includes(q) || (tx.id || "").toLowerCase().includes(q)).slice(0, 120);
	}, [giftTxs, historySearch]);
	const toEditableState = (item) => ({
		id: item.id,
		name: item.name,
		category: item.category,
		coins: String(item.coins),
		levelValue: String(item.levelValue),
		levelValueTouched: true,
		icon: item.icon,
		thumbnailUrl: item.thumbnailUrl,
		imageColor: item.imageColor,
		animationType: item.animationType,
		animationFormat: item.animationFormat,
		videoUrl: item.videoUrl,
		svgaUrl: item.svgaUrl,
		isFullScreenVideo: item.isFullScreenVideo,
		opacity: item.opacity,
		blendMode: item.blendMode,
		featherEdges: item.featherEdges,
		soundEnabled: item.soundEnabled,
		volume: item.volume,
		hasNativeAlpha: item.hasNativeAlpha,
		hasNativeAudio: item.hasNativeAudio,
		enabled: item.enabled,
		sortOrder: String(item.sortOrder),
		isCustom: item.isCustom
	});
	const openNewGiftModal = () => {
		const defaultCat = giftCategories.find((c) => c.enabled)?.name || "Animated";
		setSubTab("catalog");
		setEditingGift({
			id: `custom_${Date.now().toString(36)}`,
			name: "",
			category: defaultCat,
			coins: "1000",
			levelValue: "1000",
			levelValueTouched: false,
			icon: "👑",
			thumbnailUrl: "",
			imageColor: GRADIENT_PRESETS[1].value,
			animationType: "blast",
			animationFormat: "webm",
			videoUrl: "",
			svgaUrl: "",
			isFullScreenVideo: true,
			opacity: .85,
			blendMode: "normal",
			featherEdges: true,
			soundEnabled: true,
			volume: .85,
			hasNativeAlpha: false,
			hasNativeAudio: true,
			enabled: true,
			sortOrder: "1",
			isCustom: true
		});
	};
	const openNewCategoryModal = () => {
		setEditingCategory({
			name: "",
			icon: "✨",
			sortOrder: String((giftCategories.length + 1) * 10),
			enabled: true
		});
	};
	const handleUploadThumbnailFile = async (e) => {
		const file = e.target.files?.[0];
		e.target.value = "";
		if (!file || !editingGift) return;
		setUploadingThumb(true);
		setThumbUploadPct(10);
		const res = await adminUploadGiftAsset(file, "thumbnail", (pct) => setThumbUploadPct(pct));
		setUploadingThumb(false);
		if (res.success && res.url) {
			setEditingGift((prev) => prev ? {
				...prev,
				thumbnailUrl: res.url
			} : prev);
			onNotify(`Thumbnail "${file.name}" uploaded & optimized (WebP/PNG). Click Save Gift to publish.`);
		} else onError(res.error || "Failed to upload thumbnail image.");
	};
	const handleUploadAnimationFile = async (e) => {
		const file = e.target.files?.[0];
		e.target.value = "";
		if (!file || !editingGift) return;
		setUploadingAnim(true);
		setAnimUploadPct(5);
		const res = await adminUploadGiftAsset(file, "animation", (pct) => setAnimUploadPct(pct));
		setUploadingAnim(false);
		if (res.success && res.url) {
			const fmt = res.format || detectGiftAnimationFormat(res.url, void 0);
			setEditingGift((prev) => prev ? {
				...prev,
				animationFormat: fmt,
				svgaUrl: fmt === "svga" ? res.url : "",
				videoUrl: fmt === "svga" ? "" : res.url,
				isFullScreenVideo: true,
				hasNativeAudio: fmt === "webm" || fmt === "mp4"
			} : prev);
			onNotify(`Animation "${file.name}" (${fmt.toUpperCase()}) uploaded permanently. Click Save Gift to publish.`);
		} else onError(res.error || "Failed to upload animation file.");
	};
	const persistGiftState = async (state) => {
		const cleanThumb = state.thumbnailUrl.trim();
		const rawSvga = state.svgaUrl.trim() || (isSvgaAssetUrl(state.videoUrl) ? state.videoUrl.trim() : "");
		const cleanVideo = rawSvga ? "" : state.videoUrl.trim();
		const format = detectGiftAnimationFormat(cleanVideo, rawSvga, state.animationFormat);
		const parsedCoins = Math.max(1, Math.floor(Number(state.coins || 1)));
		const parsedLevelValue = state.levelValue.trim() !== "" && Number.isFinite(Number(state.levelValue)) ? Math.max(0, Math.floor(Number(state.levelValue))) : parsedCoins;
		return adminSaveGiftCatalogItem({
			id: state.id,
			name: state.name,
			category: state.category || "Animated",
			coins: parsedCoins,
			levelValue: parsedLevelValue,
			icon: state.icon || "🎁",
			iconUrl: cleanThumb || void 0,
			thumbnailUrl: cleanThumb || void 0,
			imageColor: state.imageColor,
			animationType: state.animationType,
			animationFormat: format,
			animationUrl: rawSvga || cleanVideo || void 0,
			videoUrl: cleanVideo || void 0,
			svgaUrl: rawSvga || void 0,
			isFullScreenVideo: Boolean(cleanVideo || rawSvga || state.isFullScreenVideo),
			opacity: state.opacity,
			blendMode: state.blendMode,
			featherEdges: state.featherEdges,
			soundEnabled: state.soundEnabled,
			volume: state.volume,
			hasNativeAlpha: state.hasNativeAlpha,
			hasNativeAudio: state.hasNativeAudio,
			enabled: state.enabled,
			sortOrder: Math.max(0, Math.floor(Number(state.sortOrder || 10))),
			isCustom: state.isCustom
		});
	};
	const handleSaveGift = async (e) => {
		e.preventDefault();
		if (!editingGift) return;
		if (uploadingThumb || uploadingAnim) {
			onError("Please wait for the file upload to finish before saving.");
			return;
		}
		setSavingGift(true);
		const res = await persistGiftState(editingGift);
		setSavingGift(false);
		if (res.success) {
			onNotify(`Gift "${editingGift.name}" saved permanently and is now live in the Gift Drawer across all rooms & streams.`);
			setEditingGift(null);
		} else onError(res.error || "Failed to save gift.");
	};
	const handleSaveCategory = async (e) => {
		e.preventDefault();
		if (!editingCategory) return;
		setSavingCategory(true);
		const res = await adminSaveGiftCategory({
			id: editingCategory.id,
			name: editingCategory.name,
			icon: editingCategory.icon,
			sortOrder: Math.max(0, Math.floor(Number(editingCategory.sortOrder || 10))),
			enabled: editingCategory.enabled
		});
		setSavingCategory(false);
		if (res.success) {
			const savedName = editingCategory.name.trim();
			if (editingGift && savedName) setEditingGift((prev) => prev ? {
				...prev,
				category: savedName
			} : prev);
			onNotify(`Gift Category "${savedName}" saved and synced live to the Gift Drawer.`);
			setEditingCategory(null);
		} else onError(res.error || "Failed to save gift category.");
	};
	const handleDeleteCategory = async (cat) => {
		const res = await adminDeleteGiftCategory(cat.id, cat.name);
		if (res.success) onNotify(`Gift Category "${cat.name}" deleted.`);
		else onError(res.error || "Failed to delete gift category.");
	};
	const handleToggleCategory = async (cat) => {
		const res = await adminSaveGiftCategory({
			id: cat.id,
			name: cat.name,
			icon: cat.icon || "✨",
			sortOrder: cat.sortOrder,
			enabled: !cat.enabled
		});
		if (res.success) onNotify(`Category "${cat.name}" is now ${!cat.enabled ? "visible" : "hidden"} in Gift Drawer.`);
		else onError(res.error || "Failed to update category status.");
	};
	const handleSaveFromPreview = async () => {
		if (!previewGift) return;
		setSavingPreview(true);
		const res = await persistGiftState(previewGift);
		setSavingPreview(false);
		if (res.success) {
			onNotify(`Updated "${previewGift.name}" (${Number(previewGift.coins).toLocaleString()} coins, ${Math.round(previewGift.opacity * 100)}% opacity, ${previewGift.blendMode}).`);
			setPreviewGift(null);
		} else onError(res.error || "Failed to save gift animation settings.");
	};
	const handleToggleAvailability = async (item) => {
		const nextState = toEditableState(item);
		nextState.enabled = !item.enabled;
		const res = await persistGiftState(nextState);
		if (res.success) onNotify(`Gift "${item.name}" is now ${!item.enabled ? "active in Gift Drawer" : "disabled"}.`);
		else onError(res.error || "Failed to update gift availability.");
	};
	const handleRemoveOverride = async (id, name, isCustom) => {
		const res = await adminDeleteGiftCatalogItem(id, name);
		if (res.success) onNotify(isCustom ? `Custom gift "${name}" deleted.` : `Gift "${name}" restored to default catalog values.`);
		else onError(res.error || "Failed to delete gift override.");
	};
	const previewOverlayEvent = (0, import_react.useMemo)(() => {
		if (!previewGift) return null;
		const rawSvga = previewGift.svgaUrl.trim() || (isSvgaAssetUrl(previewGift.videoUrl) ? previewGift.videoUrl.trim() : "");
		const cleanVideo = rawSvga ? void 0 : previewGift.videoUrl.trim() || void 0;
		const giftObj = {
			id: previewGift.id,
			name: previewGift.name || "Preview Gift",
			category: previewGift.category || "Animated",
			coins: Math.max(1, Math.floor(Number(previewGift.coins || 1))),
			levelValue: Math.max(0, Math.floor(Number(previewGift.levelValue || previewGift.coins || 1))),
			icon: previewGift.icon || "🎁",
			imageColor: previewGift.imageColor,
			animationType: previewGift.animationType,
			animationFormat: detectGiftAnimationFormat(cleanVideo, rawSvga || void 0, previewGift.animationFormat),
			thumbnailUrl: previewGift.thumbnailUrl || void 0,
			videoUrl: cleanVideo,
			svgaUrl: rawSvga || void 0,
			isFullScreenVideo: Boolean(cleanVideo || rawSvga),
			opacity: previewGift.opacity,
			blendMode: previewGift.blendMode,
			featherEdges: previewGift.featherEdges,
			soundEnabled: previewGift.soundEnabled,
			volume: previewGift.volume,
			hasNativeAlpha: previewGift.hasNativeAlpha,
			hasNativeAudio: previewGift.hasNativeAudio
		};
		return {
			id: `admin_preview_${previewGift.id}`,
			gift: giftObj,
			sender: "Super Admin",
			recipient: "Room Host",
			quantity: 1
		};
	}, [previewGift]);
	const activeAnimUrl = editingGift ? editingGift.svgaUrl || editingGift.videoUrl : "";
	const activeAnimFormat = editingGift ? detectGiftAnimationFormat(editingGift.videoUrl, editingGift.svgaUrl, editingGift.animationFormat) : "webm";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-5",
		children: [
			editingCategory && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				onClick: () => setEditingCategory(null),
				className: "fixed inset-0 z-[95] bg-black/80 backdrop-blur-md flex items-center justify-center p-4",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
					onClick: (e) => e.stopPropagation(),
					onSubmit: handleSaveCategory,
					className: "w-full max-w-md rounded-2xl bg-[#16102A] border border-[#FFC84A]/40 p-5 space-y-4 shadow-2xl",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between gap-2 pb-3 border-b border-[#271F42]",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
								className: "text-sm font-bold text-white flex items-center gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(FolderPlus, { className: "w-4 h-4 text-[#FFC84A]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: editingCategory.id ? "Edit Gift Category" : "Create Gift Category" })]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setEditingCategory(null),
								className: "p-1.5 rounded-lg text-[#988DB9] hover:text-white hover:bg-white/10",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-4 h-4" })
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-3",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
									children: "Category Name"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "text",
									required: true,
									maxLength: 40,
									value: editingCategory.name,
									onChange: (e) => setEditingCategory({
										...editingCategory,
										name: e.target.value
									}),
									placeholder: "e.g. Royal VIP, Luxury Cars, Event",
									className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white focus:outline-none focus:border-[#FFC84A]"
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "grid grid-cols-2 gap-3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
										children: "Tab Icon (Emoji)"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "text",
										maxLength: 8,
										value: editingCategory.icon,
										onChange: (e) => setEditingCategory({
											...editingCategory,
											icon: e.target.value
										}),
										placeholder: "👑",
										className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-sm text-white focus:outline-none focus:border-[#FFC84A]"
									})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
										children: "Sort Order"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "number",
										min: 0,
										max: 1e4,
										value: editingCategory.sortOrder,
										onChange: (e) => setEditingCategory({
											...editingCategory,
											sortOrder: e.target.value
										}),
										className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs font-mono text-white focus:outline-none focus:border-[#FFC84A]"
									})] })]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
									className: "inline-flex items-center gap-2 cursor-pointer text-xs text-white pt-1",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "checkbox",
										checked: editingCategory.enabled,
										onChange: (e) => setEditingCategory({
											...editingCategory,
											enabled: e.target.checked
										}),
										className: "rounded border-white/20 bg-[#0B0716]"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Show this category tab in the Gift Drawer" })]
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-end gap-2 pt-2 border-t border-[#271F42]",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setEditingCategory(null),
								className: "px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white",
								children: "Cancel"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "submit",
								disabled: savingCategory,
								className: "px-4 py-2 rounded-lg bg-[#FFC84A] hover:bg-[#f5bc38] text-[#0B0716] text-xs font-bold flex items-center gap-1.5 disabled:opacity-50",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Save, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: savingCategory ? "Saving..." : "Save Category" })]
							})]
						})
					]
				})
			}),
			previewGift && previewOverlayEvent && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				onClick: () => setPreviewGift(null),
				className: "fixed inset-0 z-[90] bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					onClick: (e) => e.stopPropagation(),
					className: "w-full max-w-4xl bg-[#140E26] border border-[#322656] rounded-2xl overflow-hidden shadow-2xl grid grid-cols-1 md:grid-cols-[320px_1fr]",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "relative h-[540px] sm:h-[580px] bg-gradient-to-b from-[#1A0836] via-[#0E0521] to-[#060212] overflow-hidden border-b md:border-b-0 md:border-r border-[#2A2049]",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "relative z-10 p-3 flex items-center justify-between border-b border-white/10 bg-black/25",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "w-7 h-7 rounded-full bg-gradient-to-br from-[#8B20FF] to-[#F328D5]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-[11px] font-bold text-white",
										children: "VIP Party Room Stage"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-[9px] text-[#B9AECF]",
										children: "24 online · Live Audio"
									})] })]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[9px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30",
									children: previewOverlayEvent.gift.animationFormat?.toUpperCase() || "PREVIEW"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "relative z-10 grid grid-cols-4 gap-3 px-4 pt-28",
								children: Array.from({ length: 8 }).map((_, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex flex-col items-center gap-1",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "w-12 h-12 rounded-full bg-[#241242]/90 border border-white/20 flex items-center justify-center text-xs font-bold text-white/80",
										children: i === 0 ? "👑" : `S${i + 1}`
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-[9px] text-white/70",
										children: ["Seat ", i + 1]
									})]
								}, i))
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "absolute bottom-3 inset-x-3 z-10 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-black/50 border border-white/10",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[10px] text-white/70",
									children: "Say something..."
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-1.5 text-xs",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "🎙️" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "🎁" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "💖" })
									]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(FullScreenGiftOverlay, {
								previewEvent: previewOverlayEvent,
								loopPreview: true,
								positionMode: "absolute"
							})
						]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "p-5 flex flex-col justify-between gap-4",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-4",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-start justify-between gap-2 pb-3 border-b border-[#271F42]",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
										className: "text-base font-bold text-white flex items-center gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Film, { className: "w-4 h-4 text-[#FFC84A]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: previewGift.name })]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "text-[11px] text-[#988DB9] mt-0.5",
										children: "Live Party Room overlay preview — adjust transparency, edge blending, and price."
									})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => setPreviewGift(null),
										className: "p-1.5 rounded-lg text-[#988DB9] hover:text-white hover:bg-white/10",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-4 h-4" })
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "grid grid-cols-1 sm:grid-cols-2 gap-3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
										children: "Coin Price"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "number",
										min: 1,
										max: 1e8,
										value: previewGift.coins,
										onChange: (e) => setPreviewGift({
											...previewGift,
											coins: e.target.value
										}),
										className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs font-mono text-[#FFC84A] focus:outline-none focus:border-[#FFC84A]"
									})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
										children: "Blend Mode"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
										value: previewGift.blendMode,
										onChange: (e) => setPreviewGift({
											...previewGift,
											blendMode: e.target.value
										}),
										className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white focus:outline-none focus:border-[#FFC84A]",
										children: BLEND_MODE_OPTIONS.map((opt) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: opt.value,
											children: opt.label
										}, opt.value))
									})] })]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between text-[11px] mb-1",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-semibold text-[#A59BC4]",
										children: "Semi-Transparent Opacity"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "font-mono font-bold text-[#FFC84A]",
										children: [Math.round(previewGift.opacity * 100), "%"]
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "range",
									min: .35,
									max: 1,
									step: .02,
									value: previewGift.opacity,
									onChange: (e) => setPreviewGift({
										...previewGift,
										opacity: Number(e.target.value)
									}),
									className: "w-full accent-[#FFC84A]"
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between text-[11px] mb-1",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "font-semibold text-[#A59BC4] flex items-center gap-1.5",
										children: [previewGift.soundEnabled ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Volume2, { className: "w-3.5 h-3.5 text-emerald-400" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(VolumeX, { className: "w-3.5 h-3.5 text-rose-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Gift Audio Volume" })]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "font-mono font-bold text-white",
										children: [Math.round(previewGift.volume * 100), "%"]
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "range",
									min: 0,
									max: 1,
									step: .05,
									value: previewGift.volume,
									onChange: (e) => setPreviewGift({
										...previewGift,
										volume: Number(e.target.value)
									}),
									className: "w-full accent-[#F328D5]"
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex flex-wrap items-center gap-4 pt-1",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
											className: "inline-flex items-center gap-2 cursor-pointer text-xs text-white",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												type: "checkbox",
												checked: previewGift.featherEdges,
												onChange: (e) => setPreviewGift({
													...previewGift,
													featherEdges: e.target.checked
												}),
												className: "rounded border-white/20 bg-[#0B0716]"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Soft Feathered Edges" })]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
											className: "inline-flex items-center gap-2 cursor-pointer text-xs text-white",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												type: "checkbox",
												checked: previewGift.soundEnabled,
												onChange: (e) => setPreviewGift({
													...previewGift,
													soundEnabled: e.target.checked
												}),
												className: "rounded border-white/20 bg-[#0B0716]"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Audio Enabled" })]
										}),
										previewGift.videoUrl && !previewGift.svgaUrl && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
											className: "inline-flex items-center gap-2 cursor-pointer text-xs text-white",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												type: "checkbox",
												checked: previewGift.hasNativeAudio,
												onChange: (e) => setPreviewGift({
													...previewGift,
													hasNativeAudio: e.target.checked
												}),
												className: "rounded border-white/20 bg-[#0B0716]"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Video Native Sound" })]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
											className: "inline-flex items-center gap-2 cursor-pointer text-xs text-white",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												type: "checkbox",
												checked: previewGift.enabled,
												onChange: (e) => setPreviewGift({
													...previewGift,
													enabled: e.target.checked
												}),
												className: "rounded border-white/20 bg-[#0B0716]"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Active in Gift Drawer" })]
										})
									]
								})
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-end gap-2 pt-3 border-t border-[#271F42]",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setPreviewGift(null),
								className: "px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white",
								children: "Close Preview"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								disabled: savingPreview,
								onClick: handleSaveFromPreview,
								className: "px-4 py-2 rounded-lg bg-[#FFC84A] hover:bg-[#f5bc38] text-[#0B0716] text-xs font-bold flex items-center gap-1.5 disabled:opacity-50",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Save, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: savingPreview ? "Saving..." : "Save Live Settings" })]
							})]
						})]
					})]
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-center justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "inline-flex rounded-lg bg-[#0B0716] border border-[#261E40] p-0.5 overflow-x-auto max-w-full",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => setSubTab("catalog"),
							className: `px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${subTab === "catalog" ? "bg-[#FFC84A] text-[#0B0716]" : "text-[#A59BC4] hover:text-white"}`,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Gift, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
								"Gift Management (",
								combinedCatalog.length,
								")"
							] })]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => setSubTab("categories"),
							className: `px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${subTab === "categories" ? "bg-[#FFC84A] text-[#0B0716]" : "text-[#A59BC4] hover:text-white"}`,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Layers, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
								"Categories (",
								giftCategories.length,
								")"
							] })]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => setSubTab("gift_history"),
							className: `px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${subTab === "gift_history" ? "bg-[#FFC84A] text-[#0B0716]" : "text-[#A59BC4] hover:text-white"}`,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(History, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
								"Gift History (",
								giftTxs.length,
								")"
							] })]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => setSubTab("finance_economy"),
							className: `px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${subTab === "finance_economy" ? "bg-[#FFC84A] text-[#0B0716]" : "text-[#A59BC4] hover:text-white"}`,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Coins, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Coins & Economy" })]
						})
					]
				}), (subTab === "catalog" || subTab === "categories") && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-center gap-2 shrink-0",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: openNewCategoryModal,
						className: "px-3 py-2 rounded-lg bg-[#1B1333] hover:bg-[#271B4A] border border-[#3B2C66] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(FolderPlus, { className: "w-3.5 h-3.5 text-[#FFC84A]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Create Gift Category" })]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: openNewGiftModal,
						className: "px-3.5 py-2 rounded-lg bg-[#FFC84A] hover:bg-[#f5bc38] text-[#0B0716] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Create New Gift" })]
					})]
				})]
			}),
			subTab === "catalog" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-4",
				children: [
					editingGift && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
						onSubmit: handleSaveGift,
						className: "p-4 sm:p-5 rounded-xl bg-[#16102A] border border-[#FFC84A]/45 space-y-4 shadow-xl",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between gap-2 pb-3 border-b border-[#271F42]",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
									className: "text-sm font-bold text-white flex items-center gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, { className: "w-4 h-4 text-[#FFC84A]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: editingGift.isCustom ? "Create / Edit Custom Gift" : `Edit Gift — ${editingGift.name || editingGift.id}` })]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => setEditingGift(null),
									className: "p-1.5 rounded-lg text-[#988DB9] hover:text-white hover:bg-white/10",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-4 h-4" })
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								ref: thumbFileInputRef,
								type: "file",
								accept: "image/webp,image/png,image/jpeg,.webp,.png,.jpg,.jpeg",
								className: "hidden",
								onChange: handleUploadThumbnailFile
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								ref: animFileInputRef,
								type: "file",
								accept: ".webm,.svga,.mp4,.webp,.gif,video/webm,video/mp4,image/webp,image/gif,application/octet-stream",
								className: "hidden",
								onChange: handleUploadAnimationFile
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
										children: "Gift Name *"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "text",
										required: true,
										maxLength: 80,
										value: editingGift.name,
										onChange: (e) => setEditingGift({
											...editingGift,
											name: e.target.value
										}),
										placeholder: "e.g. Golden Dragon",
										className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white focus:outline-none focus:border-[#FFC84A]"
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
										children: "Price (Coins) *"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "number",
										min: 1,
										max: 1e8,
										required: true,
										value: editingGift.coins,
										onChange: (e) => {
											const nextCoins = e.target.value;
											setEditingGift((prev) => prev ? {
												...prev,
												coins: nextCoins,
												levelValue: prev.levelValueTouched ? prev.levelValue : nextCoins
											} : prev);
										},
										className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs font-mono tabular-nums text-[#FFC84A] focus:outline-none focus:border-[#FFC84A]"
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
										children: "Gift Level Value (EXP) *"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "number",
										min: 0,
										max: 1e8,
										required: true,
										value: editingGift.levelValue,
										onChange: (e) => setEditingGift({
											...editingGift,
											levelValue: e.target.value,
											levelValueTouched: true
										}),
										placeholder: "EXP value for Level/VIP",
										className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs font-mono tabular-nums text-emerald-300 focus:outline-none focus:border-[#FFC84A]"
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center justify-between mb-1",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
											className: "text-[11px] font-semibold text-[#A59BC4]",
											children: "Category"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: openNewCategoryModal,
											className: "text-[10px] font-semibold text-[#FFC84A] hover:underline",
											children: "+ New Category"
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
										value: editingGift.category,
										onChange: (e) => setEditingGift({
											...editingGift,
											category: e.target.value
										}),
										className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white focus:outline-none focus:border-[#FFC84A]",
										children: categorySelectOptions.map((c) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: c,
											children: c
										}, c))
									})] })
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-1 lg:grid-cols-2 gap-3.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "p-3.5 rounded-xl bg-[#0D081B] border border-[#281F45] space-y-2.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center justify-between gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "text-xs font-bold text-white flex items-center gap-1.5",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Image, { className: "w-3.5 h-3.5 text-[#FFC84A]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Gift Thumbnail (WebP / PNG)" })]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											disabled: uploadingThumb,
											onClick: () => thumbFileInputRef.current?.click(),
											className: "px-2.5 py-1.5 rounded-lg bg-[#8B20FF]/25 hover:bg-[#8B20FF]/40 border border-[#8B20FF]/50 text-[11px] font-semibold text-white flex items-center gap-1.5 disabled:opacity-50",
											children: [uploadingThumb ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "w-3.5 h-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Upload, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: uploadingThumb ? `Optimizing ${thumbUploadPct}%` : "Upload WebP / PNG" })]
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-3",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: `w-16 h-16 rounded-xl bg-gradient-to-br ${editingGift.imageColor} border border-white/15 flex items-center justify-center overflow-hidden shrink-0`,
											children: editingGift.thumbnailUrl ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
												src: editingGift.thumbnailUrl,
												alt: editingGift.name || "Gift thumbnail",
												className: "w-full h-full object-cover object-top"
											}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "text-2xl",
												children: editingGift.icon || "🎁"
											})
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex-1 min-w-0 space-y-1.5",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												type: "text",
												value: editingGift.thumbnailUrl.startsWith("data:image/") ? "[Uploaded WebP/PNG saved inside Firestore]" : editingGift.thumbnailUrl,
												readOnly: editingGift.thumbnailUrl.startsWith("data:image/"),
												onChange: (e) => setEditingGift({
													...editingGift,
													thumbnailUrl: e.target.value
												}),
												placeholder: "Upload WebP/PNG or paste image URL...",
												className: "w-full px-2.5 py-1.5 rounded-lg bg-[#150E2A] border border-[#2B2248] text-[11px] text-white focus:outline-none focus:border-[#FFC84A]"
											}), editingGift.thumbnailUrl && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												onClick: () => setEditingGift({
													...editingGift,
													thumbnailUrl: ""
												}),
												className: "text-[10px] text-rose-300 hover:underline",
												children: "Remove thumbnail"
											})]
										})]
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "p-3.5 rounded-xl bg-[#0D081B] border border-[#281F45] space-y-2.5",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center justify-between gap-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
												className: "text-xs font-bold text-white flex items-center gap-1.5",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Film, { className: "w-3.5 h-3.5 text-[#F328D5]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Gift Animation (WebM / SVGA)" })]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
												type: "button",
												disabled: uploadingAnim,
												onClick: () => animFileInputRef.current?.click(),
												className: "px-2.5 py-1.5 rounded-lg bg-[#F328D5]/25 hover:bg-[#F328D5]/40 border border-[#F328D5]/50 text-[11px] font-semibold text-white flex items-center gap-1.5 disabled:opacity-50",
												children: [uploadingAnim ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "w-3.5 h-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Upload, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: uploadingAnim ? `Uploading ${animUploadPct}%` : "Upload WebM / SVGA" })]
											})]
										}),
										uploadingAnim && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "w-full h-1.5 rounded-full bg-white/10 overflow-hidden",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "h-full bg-gradient-to-r from-[#8B20FF] to-[#F328D5] transition-all duration-150",
												style: { width: `${animUploadPct}%` }
											})
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "space-y-1.5",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex items-center gap-2",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "px-2 py-1 rounded bg-white/10 text-[10px] font-mono font-bold text-[#FFC84A] uppercase shrink-0",
													children: activeAnimUrl ? activeAnimFormat : "NONE"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													type: "text",
													value: activeAnimUrl.startsWith("firestore_gift_media://") ? `[Uploaded ${activeAnimFormat.toUpperCase()} saved permanently in Cloud]` : activeAnimUrl,
													readOnly: activeAnimUrl.startsWith("firestore_gift_media://"),
													onChange: (e) => {
														const val = e.target.value;
														const isSvga = isSvgaAssetUrl(val);
														const nextFmt = detectGiftAnimationFormat(isSvga ? "" : val, isSvga ? val : "");
														setEditingGift({
															...editingGift,
															videoUrl: isSvga ? "" : val,
															svgaUrl: isSvga ? val : "",
															animationFormat: nextFmt,
															isFullScreenVideo: Boolean(val.trim())
														});
													},
													placeholder: "Upload .webm or .svga file (or paste URL)",
													className: "flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[#150E2A] border border-[#2B2248] text-[11px] text-white focus:outline-none focus:border-[#FFC84A]"
												})]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex items-center justify-between text-[10px] text-[#8E83B0]",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Supports .webm, .svga, and .mp4 up to 35MB" }), activeAnimUrl && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													onClick: () => setEditingGift({
														...editingGift,
														videoUrl: "",
														svgaUrl: "",
														animationFormat: "emoji",
														isFullScreenVideo: false
													}),
													className: "text-rose-300 hover:underline",
													children: "Clear animation"
												})]
											})]
										})
									]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
										children: "Fallback Icon (Emoji)"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "text",
										required: true,
										value: editingGift.icon,
										onChange: (e) => setEditingGift({
											...editingGift,
											icon: e.target.value
										}),
										placeholder: "👑",
										className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-sm text-white focus:outline-none focus:border-[#FFC84A]"
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
										children: "Blend Mode"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
										value: editingGift.blendMode,
										onChange: (e) => setEditingGift({
											...editingGift,
											blendMode: e.target.value
										}),
										className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white focus:outline-none focus:border-[#FFC84A]",
										children: BLEND_MODE_OPTIONS.map((opt) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: opt.value,
											children: opt.label
										}, opt.value))
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
										className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
										children: [
											"Opacity (",
											Math.round(editingGift.opacity * 100),
											"%)"
										]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "range",
										min: .35,
										max: 1,
										step: .02,
										value: editingGift.opacity,
										onChange: (e) => setEditingGift({
											...editingGift,
											opacity: Number(e.target.value)
										}),
										className: "w-full accent-[#FFC84A] mt-2"
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
										className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
										children: [
											"Audio Volume (",
											Math.round(editingGift.volume * 100),
											"%)"
										]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "range",
										min: 0,
										max: 1,
										step: .05,
										value: editingGift.volume,
										onChange: (e) => setEditingGift({
											...editingGift,
											volume: Number(e.target.value)
										}),
										className: "w-full accent-[#F328D5] mt-2"
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
										children: "Animation Effect"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
										value: editingGift.animationType,
										onChange: (e) => setEditingGift({
											...editingGift,
											animationType: e.target.value
										}),
										className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white focus:outline-none focus:border-[#FFC84A]",
										children: ANIMATION_OPTIONS.map((a) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: a,
											children: a.toUpperCase()
										}, a))
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
										children: "Accent Color"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
										value: editingGift.imageColor,
										onChange: (e) => setEditingGift({
											...editingGift,
											imageColor: e.target.value
										}),
										className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white focus:outline-none focus:border-[#FFC84A]",
										children: GRADIENT_PRESETS.map((p) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: p.value,
											children: p.label
										}, p.value))
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
										children: "Sort Order"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "number",
										min: 0,
										max: 1e4,
										value: editingGift.sortOrder,
										onChange: (e) => setEditingGift({
											...editingGift,
											sortOrder: e.target.value
										}),
										className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs font-mono text-white focus:outline-none focus:border-[#FFC84A]"
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex flex-col justify-end gap-1.5 pb-1",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
											className: "inline-flex items-center gap-2 cursor-pointer text-xs text-white font-medium",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												type: "checkbox",
												checked: editingGift.featherEdges,
												onChange: (e) => setEditingGift({
													...editingGift,
													featherEdges: e.target.checked
												}),
												className: "rounded border-white/20 bg-[#0B0716]"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Soft Feathered Edges" })]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
											className: "inline-flex items-center gap-2 cursor-pointer text-xs text-white font-medium",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												type: "checkbox",
												checked: editingGift.enabled,
												onChange: (e) => setEditingGift({
													...editingGift,
													enabled: e.target.checked
												}),
												className: "rounded border-white/20 bg-[#0B0716]"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Show in Gift Drawer" })]
										})]
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#271F42]",
								children: [
									activeAnimUrl && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: () => setPreviewGift(editingGift),
										className: "px-3.5 py-2 rounded-lg bg-[#8B20FF]/25 hover:bg-[#8B20FF]/40 border border-[#8B20FF]/50 text-xs font-semibold text-white flex items-center gap-1.5",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Eye, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Preview Full-Screen" })]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => setEditingGift(null),
										className: "px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white",
										children: "Cancel"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "submit",
										disabled: savingGift || uploadingThumb || uploadingAnim,
										className: "px-4 py-2 rounded-lg bg-[#FFC84A] hover:bg-[#f5bc38] text-[#0B0716] text-xs font-bold flex items-center gap-1.5 disabled:opacity-50",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Save, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: savingGift ? "Saving..." : "Save Gift" })]
									})
								]
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-col sm:flex-row sm:items-center justify-between gap-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "relative flex-1 max-w-md",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "w-4 h-4 text-[#8E83B0] absolute left-3 top-1/2 -translate-y-1/2" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: catalogSearch,
								onChange: (e) => setCatalogSearch(e.target.value),
								placeholder: "Search gift by name, category, format (WebM/SVGA), or price...",
								className: "w-full pl-9 pr-3 py-2 rounded-lg bg-[#130E24] border border-[#261E40] text-xs text-white placeholder-[#7C719D] focus:outline-none focus:border-[#FFC84A]"
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "inline-flex rounded-lg bg-[#0B0716] border border-[#261E40] p-0.5 self-start sm:self-auto overflow-x-auto max-w-full",
							children: [
								{
									id: "all",
									label: `All Gifts (${combinedCatalog.length})`
								},
								{
									id: "animated",
									label: `WebM / SVGA (${totalAnimatedCount})`
								},
								{
									id: "custom_or_edited",
									label: `Edited / Custom (${giftOverrides.length})`
								},
								{
									id: "disabled",
									label: "Disabled"
								}
							].map((f) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setCatalogFilter(f.id),
								className: `px-2.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap ${catalogFilter === f.id ? "bg-[#FFC84A] text-[#0B0716]" : "text-[#A59BC4] hover:text-white"}`,
								children: f.label
							}, f.id))
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "rounded-xl bg-[#130E24] border border-[#261E40] overflow-hidden",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "overflow-x-auto",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
								className: "w-full text-left border-collapse",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
									className: "border-b border-[#241C3C] text-[11px] text-[#8E83B0] uppercase",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
											className: "py-2.5 px-4 font-semibold",
											children: "Gift"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
											className: "py-2.5 px-4 font-semibold",
											children: "Category"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
											className: "py-2.5 px-4 font-semibold text-right",
											children: "Price (Coins)"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
											className: "py-2.5 px-4 font-semibold text-right",
											children: "Level Value"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
											className: "py-2.5 px-4 font-semibold",
											children: "Animation"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
											className: "py-2.5 px-4 font-semibold",
											children: "Status"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
											className: "py-2.5 px-4 font-semibold text-right",
											children: "Actions"
										})
									]
								}) }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", {
									className: "divide-y divide-[#211A36] text-xs",
									children: combinedCatalog.map((item) => {
										const hasFullAnim = Boolean(item.videoUrl || item.svgaUrl);
										return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
											className: "hover:bg-white/[0.02]",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
													className: "py-2.5 px-4",
													children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
														className: "flex items-center gap-2.5",
														children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
															className: `w-10 h-10 rounded-lg bg-gradient-to-br ${item.imageColor} flex items-center justify-center text-base shrink-0 overflow-hidden border border-white/10`,
															children: item.thumbnailUrl ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
																src: item.thumbnailUrl,
																alt: item.name,
																className: "w-full h-[115%] object-cover object-top"
															}) : item.icon
														}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
															className: "min-w-0",
															children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
																className: "font-semibold text-white truncate flex items-center gap-1.5",
																children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: item.name }), hasFullAnim && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
																	className: `px-1.5 py-0.5 rounded text-[9px] font-mono uppercase ${item.animationFormat === "svga" ? "bg-cyan-500/20 border border-cyan-400/40 text-cyan-200" : "bg-[#8B20FF]/25 border border-[#8B20FF]/40 text-[#E2C2FF]"}`,
																	children: item.animationFormat
																})]
															}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
																className: "text-[10px] font-mono text-[#8E83B0]",
																children: [
																	item.id,
																	" ",
																	item.isCustom ? "· Custom" : item.isOverridden ? "· Edited" : "· Default"
																]
															})]
														})]
													})
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
													className: "py-2.5 px-4 text-[#C5B9DE]",
													children: item.category
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
													className: "py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#FFC84A]",
													children: item.coins.toLocaleString()
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
													className: "py-2.5 px-4 text-right font-mono tabular-nums text-emerald-300",
													children: ["+", item.levelValue.toLocaleString()]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
													className: "py-2.5 px-4 text-[11px] font-mono text-[#A59BC4]",
													children: hasFullAnim ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
														Math.round(item.opacity * 100),
														"% · ",
														item.blendMode
													] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
														className: "uppercase",
														children: item.animationType
													})
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
													className: "py-2.5 px-4",
													children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
														type: "button",
														onClick: () => handleToggleAvailability(item),
														className: `text-xs font-semibold ${item.enabled ? "text-emerald-400" : "text-rose-400"}`,
														children: item.enabled ? "Active" : "Disabled"
													})
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
													className: "py-2.5 px-4 text-right",
													children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
														className: "inline-flex items-center gap-1.5",
														children: [
															hasFullAnim && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
																type: "button",
																onClick: () => setPreviewGift(toEditableState(item)),
																className: "px-2 py-1.5 rounded-md bg-[#8B20FF]/20 hover:bg-[#8B20FF]/35 border border-[#8B20FF]/40 text-[#E2C2FF] text-[11px] font-semibold inline-flex items-center gap-1",
																title: "Preview & Tune Full-Screen Animation",
																children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Eye, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Preview" })]
															}),
															/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
																type: "button",
																onClick: () => setEditingGift(toEditableState(item)),
																className: "px-2 py-1.5 rounded-md bg-white/5 hover:bg-white/15 text-[#D6CFE9] text-[11px] font-semibold inline-flex items-center gap-1",
																title: "Edit Name, Price, Thumbnail & Animation",
																children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(PenLine, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Edit" })]
															}),
															item.isOverridden && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
																type: "button",
																onClick: () => handleRemoveOverride(item.id, item.name, item.isCustom),
																className: "p-1.5 rounded-md bg-rose-500/15 hover:bg-rose-500/30 text-rose-300",
																title: item.isCustom ? "Delete Custom Gift" : "Reset to Default",
																children: item.isCustom ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "w-3.5 h-3.5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCcw, { className: "w-3.5 h-3.5" })
															})
														]
													})
												})
											]
										}, item.id);
									})
								})]
							})
						})
					})
				]
			}),
			subTab === "categories" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "space-y-4",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-xl bg-[#130E24] border border-[#261E40] overflow-hidden",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "px-4 py-3 border-b border-[#241C3C] flex items-center justify-between gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
							className: "text-xs font-bold text-white flex items-center gap-1.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Tag, { className: "w-3.5 h-3.5 text-[#FFC84A]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Gift Drawer Categories" })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-[11px] text-[#8E83B0] mt-0.5",
							children: "“All” is always displayed first. Every enabled category below appears live as a filter tab in the Gift Drawer."
						})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: openNewCategoryModal,
							className: "px-3 py-1.5 rounded-lg bg-[#FFC84A] hover:bg-[#f5bc38] text-[#0B0716] text-xs font-bold flex items-center gap-1.5 shrink-0",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "New Category" })]
						})]
					}), giftCategories.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "p-8 text-center space-y-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs text-[#C5B9DE]",
							children: "No custom categories created yet — Gift Drawer currently shows only the “All” tab."
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: openNewCategoryModal,
							className: "px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(FolderPlus, { className: "w-3.5 h-3.5 text-[#FFC84A]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Create Your First Gift Category" })]
						})]
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "overflow-x-auto",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
							className: "w-full text-left border-collapse",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
								className: "border-b border-[#241C3C] text-[11px] text-[#8E83B0] uppercase",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "py-2.5 px-4 font-semibold",
										children: "Category"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "py-2.5 px-4 font-semibold text-right",
										children: "Order"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "py-2.5 px-4 font-semibold",
										children: "Status"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "py-2.5 px-4 font-semibold text-right",
										children: "Actions"
									})
								]
							}) }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", {
								className: "divide-y divide-[#211A36] text-xs",
								children: giftCategories.map((cat) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
									className: "hover:bg-white/[0.02]",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "py-2.5 px-4",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex items-center gap-2",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "text-base",
													children: cat.icon || "✨"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "font-semibold text-white",
													children: cat.name
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "text-[10px] font-mono text-[#8E83B0]",
													children: cat.id
												})] })]
											})
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "py-2.5 px-4 text-right font-mono tabular-nums text-[#C5B9DE]",
											children: cat.sortOrder
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "py-2.5 px-4",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												onClick: () => handleToggleCategory(cat),
												className: `text-xs font-semibold ${cat.enabled ? "text-emerald-400" : "text-rose-400"}`,
												children: cat.enabled ? "Visible" : "Hidden"
											})
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "py-2.5 px-4 text-right",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "inline-flex items-center gap-1.5",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													onClick: () => setEditingCategory({
														id: cat.id,
														name: cat.name,
														icon: cat.icon || "✨",
														sortOrder: String(cat.sortOrder),
														enabled: cat.enabled
													}),
													className: "p-1.5 rounded-md bg-white/5 hover:bg-white/15 text-[#D6CFE9]",
													title: "Edit Category",
													children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PenLine, { className: "w-3.5 h-3.5" })
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													onClick: () => handleDeleteCategory(cat),
													className: "p-1.5 rounded-md bg-rose-500/15 hover:bg-rose-500/30 text-rose-300",
													title: "Delete Category",
													children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "w-3.5 h-3.5" })
												})]
											})
										})
									]
								}, cat.id))
							})]
						})
					})]
				})
			}),
			subTab === "gift_history" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "relative max-w-md",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "w-4 h-4 text-[#8E83B0] absolute left-3 top-1/2 -translate-y-1/2" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						type: "text",
						value: historySearch,
						onChange: (e) => setHistorySearch(e.target.value),
						placeholder: "Search gift history by gift name, sender UID, receiver UID, or TX ID...",
						className: "w-full pl-9 pr-3 py-2 rounded-lg bg-[#130E24] border border-[#261E40] text-xs text-white placeholder-[#7C719D] focus:outline-none focus:border-[#FFC84A]"
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "rounded-xl bg-[#130E24] border border-[#261E40] overflow-hidden",
					children: filteredGiftHistory.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "p-8 text-center text-xs text-[#8E83B0]",
						children: "No gift transactions found matching your query."
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "overflow-x-auto",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
							className: "w-full text-left border-collapse",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
								className: "border-b border-[#241C3C] text-[11px] text-[#8E83B0] uppercase",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "py-2.5 px-4 font-semibold",
										children: "Gift"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "py-2.5 px-4 font-semibold",
										children: "Sender UID"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "py-2.5 px-4 font-semibold",
										children: "Receiver UID"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "py-2.5 px-4 font-semibold text-right",
										children: "Coins"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "py-2.5 px-4 font-semibold text-right",
										children: "App Beans"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "py-2.5 px-4 font-semibold text-right",
										children: "Host Diamonds"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "py-2.5 px-4 font-semibold text-right",
										children: "Time"
									})
								]
							}) }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", {
								className: "divide-y divide-[#211A36] text-xs",
								children: filteredGiftHistory.map((tx) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
									className: "hover:bg-white/[0.02]",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
											className: "py-2.5 px-4",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "font-semibold text-white",
												children: tx.giftName || tx.giftId
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-[10px] font-mono text-[#8E83B0] truncate max-w-[140px]",
												children: tx.id
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "py-2.5 px-4 font-mono text-[11px] text-[#C5B9DE] truncate max-w-[130px]",
											children: tx.senderId
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "py-2.5 px-4 font-mono text-[11px] text-[#C5B9DE] truncate max-w-[130px]",
											children: tx.receiverId
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#FFC84A]",
											children: Number(tx.coinAmount || 0).toLocaleString()
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "py-2.5 px-4 text-right font-mono tabular-nums text-emerald-400",
											children: Number(tx.appBeansAmount || 0).toLocaleString()
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "py-2.5 px-4 text-right font-mono tabular-nums text-sky-400",
											children: Number(tx.hostDiamondsAmount || 0).toLocaleString()
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "py-2.5 px-4 text-right font-mono tabular-nums text-[11px] text-[#8E83B0] whitespace-nowrap",
											children: tx.createdAt ? new Date(tx.createdAt).toLocaleString([], {
												month: "short",
												day: "numeric",
												hour: "2-digit",
												minute: "2-digit"
											}) : "—"
										})
									]
								}, tx.id))
							})]
						})
					})
				})]
			}),
			subTab === "finance_economy" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AdminFinanceTab, {
				onNotify,
				onError
			})
		]
	});
};
// src/components/screens/AdminAgenciesTab.tsx
var AGENCY_COIN_PRESETS = [
	5e4,
	1e5,
	5e5,
	1e6,
	5e6
];
var AdminAgenciesTab = ({ onNotify, onError }) => {
	const [applications, setApplications] = (0, import_react.useState)([]);
	const [agencies, setAgencies] = (0, import_react.useState)([]);
	const [subTab, setSubTab] = (0, import_react.useState)("active");
	const [typeFilter, setTypeFilter] = (0, import_react.useState)("all");
	const [busyId, setBusyId] = (0, import_react.useState)(null);
	const [initialCoinsMap, setInitialCoinsMap] = (0, import_react.useState)({});
	const [adminNotesMap, setAdminNotesMap] = (0, import_react.useState)({});
	const [adjustAmountMap, setAdjustAmountMap] = (0, import_react.useState)({});
	(0, import_react.useEffect)(() => {
		const unsubApps = subscribeAllAgencyApplications((list) => setApplications(list));
		const unsubAgencies = subscribeAllAgenciesForAdmin((list) => setAgencies(list));
		return () => {
			unsubApps();
			unsubAgencies();
		};
	}, []);
	const pendingCount = (0, import_react.useMemo)(() => applications.filter((a) => a.status === "pending").length, [applications]);
	const filteredApps = (0, import_react.useMemo)(() => applications.filter((a) => typeFilter === "all" ? true : a.agencyType === typeFilter), [applications, typeFilter]);
	const filteredAgencies = (0, import_react.useMemo)(() => agencies.filter((a) => typeFilter === "all" ? true : a.agencyType === typeFilter), [agencies, typeFilter]);
	const handleReview = async (app, decision) => {
		setBusyId(app.id);
		const initialCoins = Number(initialCoinsMap[app.id] || 0);
		const note = adminNotesMap[app.id] || "";
		const res = await adminReviewAgencyApplication({
			application: app,
			decision,
			adminNote: note,
			initialCoinBalance: app.agencyType === "coin_seller" ? initialCoins : 0
		});
		setBusyId(null);
		if (res.success) onNotify(decision === "approved" ? `${app.agencyName} (${app.agencyType === "coin_seller" ? "Coin Seller" : "Host Agency"}) approved & activated!` : `Application for ${app.agencyName} rejected.`);
		else onError(res.error || "Failed to review application.");
	};
	const handleAdjustBalance = async (agency, sign) => {
		const raw = Number(adjustAmountMap[agency.id] || 0);
		if (!Number.isFinite(raw) || raw <= 0) {
			onError("Enter a positive coin amount first.");
			return;
		}
		setBusyId(agency.id);
		const res = await adminSendSystemCoinsToAgency({
			agencyId: agency.id,
			amount: Math.floor(raw),
			direction: sign,
			note: sign > 0 ? "System-Generated Coins Sent by Admin" : "Admin Agency Coin Deduction"
		});
		setBusyId(null);
		if (res.success) {
			onNotify(`${sign > 0 ? "Sent" : "Deducted"} ${Math.floor(raw).toLocaleString()} system coins (${agency.name}). New balance: ${(res.newBalance ?? 0).toLocaleString()} coins.`);
			setAdjustAmountMap((prev) => ({
				...prev,
				[agency.id]: ""
			}));
		} else onError(res.error || "Failed to update agency coin balance.");
	};
	const handleToggleStatus = async (agency) => {
		setBusyId(agency.id);
		const nextStatus = agency.status === "active" ? "suspended" : "active";
		const res = await adminSetAgencyStatus(agency.id, nextStatus);
		setBusyId(null);
		if (res.success) onNotify(`${agency.name} is now ${nextStatus.toUpperCase()}.`);
		else onError(res.error || "Failed to update agency status.");
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-4",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-center justify-between gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-1.5 bg-white/[0.05] p-1 rounded-xl border border-white/10",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setSubTab("applications"),
						className: `px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition-all ${subTab === "applications" ? "bg-[#FFC84A] text-black" : "text-[#C5B9DE] hover:text-white"}`,
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Clock, { className: "w-3.5 h-3.5" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Applications" }),
							pendingCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black leading-none",
								children: pendingCount
							})
						]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setSubTab("active"),
						className: `px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition-all ${subTab === "active" ? "bg-[#FFC84A] text-black" : "text-[#C5B9DE] hover:text-white"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Building2, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
							"Active Agencies (",
							agencies.length,
							")"
						] })]
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "flex items-center gap-1",
					children: [
						{
							id: "all",
							label: "All Types"
						},
						{
							id: "coin_seller",
							label: "Coin Seller"
						},
						{
							id: "host_agency",
							label: "Host Agency"
						}
					].map((f) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => setTypeFilter(f.id),
						className: `px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all ${typeFilter === f.id ? "bg-[#8B20FF] text-white" : "bg-white/[0.06] text-[#B9AECF] hover:text-white"}`,
						children: f.label
					}, f.id))
				})]
			}),
			subTab === "applications" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "space-y-3",
				children: filteredApps.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "py-12 text-center rounded-2xl bg-white/[0.03] border border-white/10 space-y-1.5",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Building2, { className: "w-8 h-8 text-[#B9AECF]/50 mx-auto" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs font-bold text-white",
							children: "No agency applications found"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-[11px] text-[#B9AECF]",
							children: "Coin Seller and Host Agency applications submitted by users appear here live."
						})
					]
				}) : filteredApps.map((app) => {
					const isCoinSeller = app.agencyType === "coin_seller";
					const waUrl = buildWhatsAppUrl(app.whatsappNumber, `Hello ${app.fullName}, this is Lenzo Party Admin regarding your ${isCoinSeller ? "Coin Seller Agency" : "Host Agency"} application (${app.agencyName}).`);
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "p-4 rounded-2xl bg-[#160B2B] border border-white/10 space-y-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-start justify-between gap-2 flex-wrap",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "min-w-0",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center gap-2 flex-wrap",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: `px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${isCoinSeller ? "bg-amber-500/20 text-amber-300 border border-amber-400/35" : "bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-400/35"}`,
												children: isCoinSeller ? "Coin Seller Agency" : "Host Agency"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: `px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${app.status === "pending" ? "bg-sky-500/20 text-sky-300" : app.status === "approved" ? "bg-emerald-500/20 text-emerald-300" : "bg-rose-500/20 text-rose-300"}`,
												children: app.status
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
											className: "text-sm font-black text-white mt-1",
											children: app.agencyName
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
											className: "text-[11px] text-[#C5B9DE]",
											children: [
												"Applicant: ",
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
													className: "text-white",
													children: app.fullName
												}),
												" (",
												app.username,
												") · ID:",
												" ",
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "font-mono text-[#FFC84A]",
													children: app.applicantDisplayId
												})
											]
										})
									]
								}), waUrl && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("a", {
									href: waUrl,
									target: "_blank",
									rel: "noopener noreferrer",
									className: "px-3 py-1.5 rounded-xl bg-emerald-600/25 hover:bg-emerald-600/35 border border-emerald-400/40 text-emerald-200 text-[11px] font-extrabold flex items-center gap-1.5 shrink-0",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(MessageCircle, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "WhatsApp" })]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-1 sm:grid-cols-3 gap-2 p-3 rounded-xl bg-black/35 border border-white/[0.07] text-[11px]",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-1.5 min-w-0",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Phone, { className: "w-3.5 h-3.5 text-sky-400 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "min-w-0",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "text-[10px] text-[#A59AB8] block",
												children: "Phone / WhatsApp"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
												className: "font-mono text-white block truncate",
												children: [app.phoneNumber, app.whatsappNumber !== app.phoneNumber ? ` / ${app.whatsappNumber}` : ""]
											})]
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-1.5 min-w-0",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(IdCard, { className: "w-3.5 h-3.5 text-amber-400 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "min-w-0",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "text-[10px] text-[#A59AB8] block",
												children: "ID Card / CNIC"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "font-mono text-white block truncate",
												children: app.idCardNumber
											})]
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "min-w-0",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-[10px] text-[#A59AB8] block",
											children: "Firebase UID"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "font-mono text-[#C5B9DE] block truncate",
											children: app.applicantUid
										})]
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-xs text-[#D5CBE8] bg-white/[0.03] rounded-xl p-2.5 border border-white/5 leading-relaxed",
								children: app.description
							}),
							app.status === "pending" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "pt-1 space-y-2.5 border-t border-white/10",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "grid grid-cols-1 sm:grid-cols-2 gap-2",
									children: [isCoinSeller && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "text-[10px] font-bold text-[#FFC84A] block mb-1",
										children: "Initial Agency Coin Balance (Optional)"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "number",
										min: "0",
										value: initialCoinsMap[app.id] ?? "",
										onChange: (e) => setInitialCoinsMap((prev) => ({
											...prev,
											[app.id]: e.target.value
										})),
										placeholder: "e.g. 50000",
										className: "w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white font-mono"
									})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: isCoinSeller ? "" : "sm:col-span-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
											className: "text-[10px] font-bold text-[#C5B9DE] block mb-1",
											children: "Admin Review Note (Optional)"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "text",
											value: adminNotesMap[app.id] ?? "",
											onChange: (e) => setAdminNotesMap((prev) => ({
												...prev,
												[app.id]: e.target.value
											})),
											placeholder: "Approval welcome note or rejection reason...",
											className: "w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
										})]
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										disabled: busyId === app.id,
										onClick: () => void handleReview(app, "approved"),
										className: "flex-1 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-black text-xs font-black flex items-center justify-center gap-1.5 disabled:opacity-50",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: busyId === app.id ? "Processing..." : "Approve & Activate" })]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										disabled: busyId === app.id,
										onClick: () => void handleReview(app, "rejected"),
										className: "px-4 py-2.5 rounded-xl bg-rose-600/25 hover:bg-rose-600/40 border border-rose-500/40 text-rose-200 text-xs font-black flex items-center justify-center gap-1.5 disabled:opacity-50",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleX, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Reject" })]
									})]
								})]
							}) : app.adminNote && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "text-[11px] text-[#A59AB8]",
								children: ["Admin Note: ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-white",
									children: app.adminNote
								})]
							})
						]
					}, app.id);
				})
			}),
			subTab === "active" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "space-y-3",
				children: filteredAgencies.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "py-12 text-center rounded-2xl bg-white/[0.03] border border-white/10 space-y-1.5",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "w-8 h-8 text-[#B9AECF]/50 mx-auto" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs font-bold text-white",
							children: "No approved agencies yet"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-[11px] text-[#B9AECF]",
							children: "Approve pending applications to activate Coin Seller or Host Agencies."
						})
					]
				}) : filteredAgencies.map((agency) => {
					const isCoinSeller = agency.agencyType === "coin_seller";
					const waUrl = buildWhatsAppUrl(agency.whatsappNumber, `Hello ${agency.ownerName} (${agency.name}), this is Lenzo Party Admin.`);
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "p-4 rounded-2xl bg-[#160B2B] border border-white/10 space-y-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-start justify-between gap-2 flex-wrap",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-2 flex-wrap",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: `px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${isCoinSeller ? "bg-amber-500/20 text-amber-300 border border-amber-400/35" : "bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-400/35"}`,
												children: isCoinSeller ? "Coin Seller" : "Host Agency"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "text-[10px] font-mono text-[#FFC84A] bg-white/[0.06] px-2 py-0.5 rounded",
												children: agency.agencyCode
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: `px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${agency.status === "active" ? "bg-emerald-500/20 text-emerald-300" : "bg-rose-500/20 text-rose-300"}`,
												children: agency.status
											})
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
										className: "text-sm font-black text-white mt-1",
										children: agency.name
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
										className: "text-[11px] text-[#C5B9DE]",
										children: [
											"Owner: ",
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
												className: "text-white",
												children: agency.ownerName
											}),
											" (",
											agency.ownerUsername,
											") · WhatsApp:",
											" ",
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "font-mono text-emerald-300",
												children: agency.whatsappNumber
											})
										]
									})
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-1.5 shrink-0",
								children: [waUrl && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("a", {
									href: waUrl,
									target: "_blank",
									rel: "noopener noreferrer",
									className: "px-2.5 py-1.5 rounded-lg bg-emerald-600/25 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold flex items-center gap-1",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(MessageCircle, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "WA" })]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									disabled: busyId === agency.id,
									onClick: () => void handleToggleStatus(agency),
									className: `px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 ${agency.status === "active" ? "bg-rose-500/20 text-rose-300 hover:bg-rose-500/30" : "bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30"}`,
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Ban, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: agency.status === "active" ? "Suspend" : "Activate" })]
								})]
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "p-3 rounded-xl bg-black/35 border border-amber-400/20 space-y-2.5",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between gap-2 flex-wrap text-xs",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-2",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Coins, { className: "w-4 h-4 text-[#FFC84A]" }),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "text-[#C5B9DE]",
												children: "Agency Coin Balance:"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "font-mono font-black text-base text-[#FFC84A] tabular-nums",
												children: (agency.coinBalance || 0).toLocaleString()
											})
										]
									}), isCoinSeller ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-[11px] text-[#A59AB8] font-mono tabular-nums",
										children: [
											"Sent: ",
											(agency.totalTransferredCoins || 0).toLocaleString(),
											" · PIN:",
											" ",
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
												className: agency.hasPin ? "text-emerald-300" : "text-amber-300",
												children: agency.hasPin ? "Set" : "Not Set"
											})
										]
									}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-[11px] text-fuchsia-300 font-semibold flex items-center gap-1",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Users, { className: "w-3.5 h-3.5" }),
											"Hosts: ",
											agency.totalHosts || 0,
											" · ",
											agency.isOnline ? "Accepting" : "Away"
										]
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "flex items-center gap-1.5 flex-wrap",
									children: AGENCY_COIN_PRESETS.map((preset) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: () => setAdjustAmountMap((prev) => ({
											...prev,
											[agency.id]: String(preset)
										})),
										className: "px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-[10px] font-mono font-bold text-[#FFC84A]",
										children: ["+", preset >= 1e6 ? `${preset / 1e6}M` : `${preset / 1e3}K`]
									}, preset))
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-2",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "number",
											min: "1",
											value: adjustAmountMap[agency.id] ?? "",
											onChange: (e) => setAdjustAmountMap((prev) => ({
												...prev,
												[agency.id]: e.target.value
											})),
											placeholder: "System-generated coins (e.g. 500000)",
											className: "flex-1 min-w-0 px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white font-mono"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											disabled: busyId === agency.id,
											onClick: () => void handleAdjustBalance(agency, 1),
											className: "px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-black flex items-center gap-1 shrink-0 disabled:opacity-50",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Send Coins" })]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											disabled: busyId === agency.id,
											onClick: () => void handleAdjustBalance(agency, -1),
											className: "px-3 py-2 rounded-xl bg-rose-600/30 hover:bg-rose-600/45 border border-rose-400/35 text-rose-200 text-xs font-black flex items-center gap-1 shrink-0 disabled:opacity-50",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Minus, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Deduct" })]
										})
									]
								})
							]
						})]
					}, agency.id);
				})
			})
		]
	});
};
// src/components/admin/AdminAgenciesAndHostsSection.tsx
var AdminAgenciesAndHostsSection = ({ onNotify, onError }) => {
	const [subTab, setSubTab] = (0, import_react.useState)("directory");
	const [hostMemberships, setHostMemberships] = (0, import_react.useState)([]);
	const [commissions, setCommissions] = (0, import_react.useState)([]);
	const [busyId, setBusyId] = (0, import_react.useState)(null);
	(0, import_react.useEffect)(() => {
		const unsubHosts = subscribeAllAgencyHostRequestsForAdmin((items) => setHostMemberships(items), (err) => onError(err));
		const unsubComm = subscribeAgencyCommissions((items) => setCommissions(items));
		return () => {
			unsubHosts();
			unsubComm();
		};
	}, [onError]);
	const activeHostsCount = hostMemberships.filter((h) => h.status === "accepted").length;
	const unpaidCommissionsCount = commissions.filter((c) => c.status !== "paid").length;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-5",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "inline-flex flex-wrap rounded-lg bg-[#0B0716] border border-[#261E40] p-0.5 gap-0.5",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setSubTab("directory"),
						className: `px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${subTab === "directory" ? "bg-[#FFC84A] text-[#0B0716]" : "text-[#A59BC4] hover:text-white"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Building2, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Agencies & Applications" })]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setSubTab("hosts"),
						className: `px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${subTab === "hosts" ? "bg-[#FFC84A] text-[#0B0716]" : "text-[#A59BC4] hover:text-white"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Users, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
							"Host Memberships (",
							activeHostsCount,
							" active)"
						] })]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setSubTab("settlements"),
						className: `px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${subTab === "settlements" ? "bg-[#FFC84A] text-[#0B0716]" : "text-[#A59BC4] hover:text-white"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Landmark, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
							"Commission Settlements (",
							unpaidCommissionsCount,
							" pending)"
						] })]
					})
				]
			}),
			subTab === "directory" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AdminAgenciesTab, {
				onNotify,
				onError
			}),
			subTab === "hosts" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl bg-[#130E24] border border-[#261E40] overflow-hidden",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "px-4 py-3 border-b border-[#241C3C] flex items-center justify-between",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
						className: "text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(UserCheck, { className: "w-4 h-4 text-[#FFC84A]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
							"Agency Host Contracts & Memberships (",
							hostMemberships.length,
							")"
						] })]
					})
				}), hostMemberships.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "p-8 text-center text-xs text-[#8E83B0]",
					children: "No host agency membership requests or active host contracts found yet."
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "overflow-x-auto",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
						className: "w-full text-left border-collapse text-xs",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
							className: "border-b border-[#241C3C] text-[11px] text-[#8E83B0] uppercase",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-4",
									children: "Host"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-4",
									children: "Agency"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-4 text-right",
									children: "Commission"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-4 text-right",
									children: "Target Coins / Hrs"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-4",
									children: "Status"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-4 text-right",
									children: "Actions"
								})
							]
						}) }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", {
							className: "divide-y divide-[#211A36]",
							children: hostMemberships.map((m) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
								className: "hover:bg-white/[0.02]",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
										className: "py-3 px-4",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "font-semibold text-white",
											children: m.hostName
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[11px] font-mono text-[#8E83B0]",
											children: m.hostDisplayId || m.hostUid.slice(0, 10)
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
										className: "py-3 px-4",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-white",
											children: m.agencyName
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[11px] font-mono text-[#8E83B0]",
											children: m.agencyId
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
										className: "py-3 px-4 text-right font-mono tabular-nums text-[#FFC84A]",
										children: [m.dealCommissionPercent, "%"]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
										className: "py-3 px-4 text-right font-mono tabular-nums text-[#C5B9DE]",
										children: [
											m.dealTargetCoins.toLocaleString(),
											" / ",
											m.dealTargetHours,
											"h"
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "py-3 px-4 uppercase font-semibold text-[11px]",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: m.status === "accepted" ? "text-emerald-400" : m.status === "pending" ? "text-amber-400" : "text-[#8E83B0]",
											children: m.status
										})
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "py-3 px-4 text-right",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "inline-flex items-center gap-1.5",
											children: [m.status !== "accepted" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												disabled: busyId === m.id,
												onClick: async () => {
													setBusyId(m.id);
													const res = await adminUpdateAgencyHostMembership({
														request: m,
														status: "accepted"
													});
													setBusyId(null);
													if (res.success) onNotify(`Host ${m.hostName} approved for ${m.agencyName}.`);
													else onError(res.error || "Action failed.");
												},
												className: "px-2.5 py-1 rounded bg-emerald-600/20 hover:bg-emerald-600 border border-emerald-500/40 text-emerald-200 hover:text-white font-semibold",
												children: "Approve"
											}), m.status === "accepted" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												disabled: busyId === m.id,
												onClick: async () => {
													setBusyId(m.id);
													const res = await adminUpdateAgencyHostMembership({
														request: m,
														status: "removed"
													});
													setBusyId(null);
													if (res.success) onNotify(`Removed ${m.hostName} from ${m.agencyName}.`);
													else onError(res.error || "Action failed.");
												},
												className: "px-2.5 py-1 rounded bg-rose-600/20 hover:bg-rose-600 border border-rose-500/40 text-rose-200 hover:text-white font-semibold",
												children: "Remove"
											})]
										})
									})
								]
							}, m.id))
						})]
					})
				})]
			}),
			subTab === "settlements" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl bg-[#130E24] border border-[#261E40] overflow-hidden",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "px-4 py-3 border-b border-[#241C3C] flex items-center justify-between",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
						className: "text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Coins, { className: "w-4 h-4 text-[#FFC84A]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
							"Agency Commission & Settlement Ledger (",
							commissions.length,
							")"
						] })]
					})
				}), commissions.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "p-8 text-center text-xs text-[#8E83B0]",
					children: "No agency commission settlement records generated yet."
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "overflow-x-auto",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
						className: "w-full text-left border-collapse text-xs",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
							className: "border-b border-[#241C3C] text-[11px] text-[#8E83B0] uppercase",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-4",
									children: "Agency / Period"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-4",
									children: "Host"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-4 text-right",
									children: "Commission %"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-4 text-right",
									children: "Payout (PKR)"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-4",
									children: "Status"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-4 text-right",
									children: "Settlement"
								})
							]
						}) }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", {
							className: "divide-y divide-[#211A36]",
							children: commissions.map((c) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
								className: "hover:bg-white/[0.02]",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
										className: "py-3 px-4",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "font-semibold text-white",
											children: c.agencyName || c.agencyId
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[11px] font-mono text-[#8E83B0]",
											children: c.createdAt ? new Date(c.createdAt).toLocaleDateString() : c.id
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "py-3 px-4 text-[#C5B9DE] font-mono text-[11px]",
										children: c.hostName || c.hostUid
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
										className: "py-3 px-4 text-right font-mono tabular-nums text-[#FFC84A]",
										children: [Number(c.commissionPercent || 0), "%"]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
										className: "py-3 px-4 text-right font-mono tabular-nums text-emerald-400 font-semibold",
										children: ["Rs. ", Number(c.commissionPkr || 0).toLocaleString()]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "py-3 px-4 uppercase font-semibold text-[11px]",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: c.status === "paid" ? "text-emerald-400" : "text-amber-400",
											children: c.status
										})
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "py-3 px-4 text-right",
										children: c.status !== "paid" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											disabled: busyId === c.id,
											onClick: async () => {
												setBusyId(c.id);
												const res = await adminMarkAgencyCommissionPaid(c, `SUPERADMIN-${Date.now()}`);
												setBusyId(null);
												if (res.success) onNotify(`Commission ${c.id} marked paid with audit record.`);
												else onError(res.error || "Settlement failed.");
											},
											className: "px-3 py-1 rounded bg-emerald-600/20 hover:bg-emerald-600 border border-emerald-500/40 text-emerald-200 hover:text-white font-semibold inline-flex items-center gap-1",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Mark Paid" })]
										}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-[11px] text-[#8E83B0]",
											children: "Settled"
										})
									})
								]
							}, c.id))
						})]
					})
				})]
			})
		]
	});
};
// src/components/screens/AdminDeviceBansTab.tsx
var AdminDeviceBansTab = ({ onNotify, onError }) => {
	const [devices, setDevices] = (0, import_react.useState)([]);
	const [loading, setLoading] = (0, import_react.useState)(true);
	const [deviceIdInput, setDeviceIdInput] = (0, import_react.useState)("");
	const [reasonInput, setReasonInput] = (0, import_react.useState)("Permanent Device Ban by Lenzo Administration");
	const [busyId, setBusyId] = (0, import_react.useState)(null);
	(0, import_react.useEffect)(() => {
		setLoading(true);
		const unsub = subscribeBannedDevicesForAdmin((list) => {
			setDevices(list);
			setLoading(false);
		}, (err) => {
			setLoading(false);
			onError(err);
		});
		return () => unsub();
	}, [onError]);
	const handleManualBan = async (e) => {
		e.preventDefault();
		if (!deviceIdInput.trim()) {
			onError("Enter a valid Device ID to ban.");
			return;
		}
		setBusyId("manual");
		const res = await adminBanDevice({
			deviceId: deviceIdInput.trim(),
			reason: reasonInput.trim() || "Banned by Administration"
		});
		setBusyId(null);
		if (res.success) {
			onNotify(`Device ${deviceIdInput.trim()} added to permanent Device Ban registry.`);
			setDeviceIdInput("");
		} else onError(res.error || "Failed to ban device.");
	};
	const handleUnban = async (rec) => {
		setBusyId(rec.deviceId);
		const res = await adminUnbanDevice({
			deviceId: rec.deviceId,
			targetUid: rec.targetUid || void 0,
			targetUserName: rec.targetUserName || void 0
		});
		setBusyId(null);
		if (res.success) onNotify(`Device ${rec.deviceId} unbanned.`);
		else onError(res.error || "Failed to unban device.");
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-4",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
			onSubmit: handleManualBan,
			className: "p-4 rounded-2xl bg-[#160B2B] border border-fuchsia-400/25 space-y-2.5",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
					className: "text-xs font-black uppercase tracking-wider text-fuchsia-300 flex items-center gap-1.5",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Smartphone, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Ban Device ID Manually" })]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "grid grid-cols-1 sm:grid-cols-2 gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						type: "text",
						value: deviceIdInput,
						onChange: (e) => setDeviceIdInput(e.target.value),
						placeholder: "Device ID (e.g. dev_a1b2c3d4...)",
						className: "px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white font-mono"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						type: "text",
						value: reasonInput,
						onChange: (e) => setReasonInput(e.target.value),
						placeholder: "Reason for Device Ban",
						className: "px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "submit",
					disabled: busyId === "manual",
					className: "px-4 py-2 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-xs font-black flex items-center gap-1.5 disabled:opacity-50",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Ban, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: busyId === "manual" ? "Banning..." : "Ban Device Immediately" })]
				})
			]
		}), loading ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "py-10 flex flex-col items-center gap-2 text-xs text-[#B9AECF]",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: "w-5 h-5 animate-spin text-[#FFC84A]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Loading banned devices registry..." })]
		}) : devices.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "py-12 text-center rounded-2xl bg-white/[0.03] border border-white/10 space-y-1.5",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "w-8 h-8 text-emerald-400/60 mx-auto" }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-xs font-bold text-white",
					children: "No Banned Devices"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-[11px] text-[#B9AECF]",
					children: "You can ban any user's device from the Users tab or enter a Device ID above."
				})
			]
		}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "space-y-2.5",
			children: devices.map((rec) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "p-3.5 rounded-2xl bg-[#160B2B] border border-white/10 flex items-center justify-between gap-3 flex-wrap",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "min-w-0 space-y-1",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2 flex-wrap",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "px-2 py-0.5 rounded-lg bg-fuchsia-500/20 border border-fuchsia-400/40 text-fuchsia-200 font-mono text-xs font-bold",
									children: rec.deviceId
								}),
								rec.targetUserName && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-xs font-black text-white",
									children: rec.targetUserName
								}),
								rec.targetUserEmail && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[11px] text-[#C5B9DE]",
									children: rec.targetUserEmail
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs text-rose-200",
							children: rec.reason
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "text-[10px] font-mono text-[#A59AB8]",
							children: [
								"Banned by ",
								rec.bannedBy || "Admin",
								" ·",
								" ",
								rec.bannedAt ? new Date(rec.bannedAt).toLocaleString() : "Active"
							]
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					disabled: busyId === rec.deviceId,
					onClick: () => void handleUnban(rec),
					className: "px-3.5 py-2 rounded-xl bg-emerald-600/25 hover:bg-emerald-600/35 border border-emerald-400/40 text-emerald-200 text-xs font-black flex items-center gap-1.5 shrink-0 disabled:opacity-50",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LockOpen, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: busyId === rec.deviceId ? "Unbanning..." : "Unban Device" })]
				})]
			}, rec.deviceId))
		})]
	});
};
// src/components/admin/AdminModerationSection.tsx
var AdminModerationSection = ({ reports, auditLogs, onNotify, onError }) => {
	const [subTab, setSubTab] = (0, import_react.useState)("reports");
	const [reportStatusFilter, setReportStatusFilter] = (0, import_react.useState)("all");
	const [reportTypeFilter, setReportTypeFilter] = (0, import_react.useState)("all");
	const [selectedReportId, setSelectedReportId] = (0, import_react.useState)(null);
	const [adminNote, setAdminNote] = (0, import_react.useState)("");
	const [busyReportId, setBusyReportId] = (0, import_react.useState)(null);
	const [logSearch, setLogSearch] = (0, import_react.useState)("");
	const openCount = (0, import_react.useMemo)(() => reports.filter((r) => r.status === "open" || r.status === "reviewing").length, [reports]);
	const filteredReports = (0, import_react.useMemo)(() => {
		return reports.filter((r) => {
			if (reportStatusFilter !== "all" && r.status !== reportStatusFilter) return false;
			if (reportTypeFilter !== "all" && r.targetType !== reportTypeFilter) return false;
			return true;
		});
	}, [
		reports,
		reportStatusFilter,
		reportTypeFilter
	]);
	const selectedReport = (0, import_react.useMemo)(() => reports.find((r) => r.id === selectedReportId) || null, [reports, selectedReportId]);
	const filteredLogs = (0, import_react.useMemo)(() => {
		const q = logSearch.trim().toLowerCase();
		if (!q) return auditLogs;
		return auditLogs.filter((l) => l.action.toLowerCase().includes(q) || l.summary.toLowerCase().includes(q) || l.reason.toLowerCase().includes(q) || l.targetLabel.toLowerCase().includes(q) || l.adminEmail.toLowerCase().includes(q));
	}, [auditLogs, logSearch]);
	const handleReportDecision = async (report, status, actionTaken) => {
		setBusyReportId(report.id);
		const res = await adminUpdateReportStatus({
			reportId: report.id,
			status,
			adminNote: adminNote.trim() || report.adminNote,
			actionTaken: actionTaken || report.actionTaken || `Marked as ${status}`
		});
		setBusyReportId(null);
		if (res.success) {
			onNotify(`Report ${report.id} updated to "${status}".`);
			setAdminNote("");
		} else onError(res.error || "Failed to update report status.");
	};
	const handleSuspendReportedAccount = async (report) => {
		const targetUid = report.targetOwnerUid || (report.targetType === "user" ? report.targetId : "");
		if (!targetUid) {
			onError("No target user UID associated with this report.");
			return;
		}
		setBusyReportId(report.id);
		const susp = await adminSetUserSuspension({
			targetUid,
			targetName: report.targetLabel || targetUid,
			suspended: true,
			durationHours: 168,
			reason: `Report #${report.id}: ${report.reason}`
		});
		if (susp.success) {
			await adminUpdateReportStatus({
				reportId: report.id,
				status: "resolved",
				adminNote: adminNote.trim() || `Suspended target user (${targetUid}) for 7 days.`,
				actionTaken: "Account Suspended (7 days)"
			});
			onNotify(`Suspended user ${targetUid} (7 days) and resolved report.`);
		} else onError(susp.error || "Failed to suspend user.");
		setBusyReportId(null);
	};
	const handleEndReportedSession = async (report) => {
		if (report.targetType !== "room" && report.targetType !== "stream") return;
		setBusyReportId(report.id);
		const res = report.targetType === "room" ? await adminEndPartyRoom({
			roomId: report.targetId,
			roomTitle: report.targetLabel,
			reason: `Ended due to report: ${report.reason}`
		}) : await adminEndLiveStream({
			streamId: report.targetId,
			streamTitle: report.targetLabel,
			reason: `Ended due to report: ${report.reason}`
		});
		if (res.success) {
			await adminUpdateReportStatus({
				reportId: report.id,
				status: "resolved",
				adminNote: adminNote.trim() || `Terminated reported ${report.targetType}.`,
				actionTaken: report.targetType === "room" ? "Party Room Force-Ended" : "Live Stream Force-Ended"
			});
			onNotify(`Ended reported ${report.targetType} and marked report resolved.`);
		} else onError(res.error || "Failed to end reported session.");
		setBusyReportId(null);
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-5",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "inline-flex rounded-lg bg-[#0B0716] border border-[#261E40] p-0.5 overflow-x-auto",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setSubTab("reports"),
						className: `px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${subTab === "reports" ? "bg-[#FFC84A] text-[#0B0716]" : "text-[#A59BC4] hover:text-white"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Flag, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
							"Reports Queue (",
							openCount,
							" open)"
						] })]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setSubTab("activity_log"),
						className: `px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${subTab === "activity_log" ? "bg-[#FFC84A] text-[#0B0716]" : "text-[#A59BC4] hover:text-white"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(FileClock, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
							"Admin Activity Log (",
							auditLogs.length,
							")"
						] })]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setSubTab("device_bans"),
						className: `px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${subTab === "device_bans" ? "bg-[#FFC84A] text-[#0B0716]" : "text-[#A59BC4] hover:text-white"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Smartphone, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Device Bans" })]
					})
				]
			}),
			subTab === "reports" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-4",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "inline-flex rounded-lg bg-[#0B0716] border border-[#261E40] p-0.5",
							children: [
								"all",
								"open",
								"reviewing",
								"resolved",
								"dismissed"
							].map((s) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setReportStatusFilter(s),
								className: `px-2.5 py-1.5 rounded-md text-xs font-semibold capitalize whitespace-nowrap ${reportStatusFilter === s ? "bg-[#FFC84A] text-[#0B0716]" : "text-[#A59BC4] hover:text-white"}`,
								children: s
							}, s))
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
							value: reportTypeFilter,
							onChange: (e) => setReportTypeFilter(e.target.value),
							className: "px-3 py-1.5 rounded-lg bg-[#130E24] border border-[#261E40] text-xs text-white focus:outline-none focus:border-[#FFC84A]",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "all",
									children: "All Target Types"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "user",
									children: "User Reports"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "room",
									children: "Party Room Reports"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "stream",
									children: "Live Stream Reports"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "reel",
									children: "Reel Reports"
								})
							]
						})]
					}),
					selectedReport && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "p-4 sm:p-5 rounded-xl bg-[#16102A] border border-[#FFC84A]/40 space-y-4",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#271F42]",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-xs font-mono text-[#FFC84A] uppercase",
									children: [
										selectedReport.targetType,
										" Report · #",
										selectedReport.id
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
									className: "text-sm font-bold text-white mt-0.5",
									children: selectedReport.reason
								})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => setSelectedReportId(null),
									className: "text-xs text-[#988DB9] hover:text-white",
									children: "Close Review"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "p-3 rounded-lg bg-[#0B0716] border border-[#241C3C]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[10px] text-[#8E83B0] uppercase",
											children: "Reporter"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-white font-mono mt-1 truncate",
											children: selectedReport.reporterUid
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "p-3 rounded-lg bg-[#0B0716] border border-[#241C3C]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[10px] text-[#8E83B0] uppercase",
											children: "Target ID"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-white font-mono mt-1 truncate",
											children: selectedReport.targetId
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "p-3 rounded-lg bg-[#0B0716] border border-[#241C3C]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[10px] text-[#8E83B0] uppercase",
											children: "Current Status"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[#FFC84A] font-semibold uppercase mt-1",
											children: selectedReport.status
										})]
									})
								]
							}),
							selectedReport.details && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "p-3 rounded-lg bg-[#0B0716] border border-[#241C3C] text-xs text-[#D6CFE9]",
								children: selectedReport.details
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
								children: "Moderation Note"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: adminNote,
								onChange: (e) => setAdminNote(e.target.value),
								placeholder: "Enter internal moderation decision note...",
								className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white focus:outline-none focus:border-[#FFC84A]"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap items-center gap-2",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										disabled: busyReportId === selectedReport.id,
										onClick: () => handleReportDecision(selectedReport, "reviewing", "Under Admin Review"),
										className: "px-3 py-1.5 rounded-lg bg-sky-600/20 hover:bg-sky-600 border border-sky-500/40 text-sky-200 hover:text-white text-xs font-semibold",
										children: "Mark Reviewing"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										disabled: busyReportId === selectedReport.id,
										onClick: () => handleReportDecision(selectedReport, "resolved", "Resolved by Super Admin"),
										className: "px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600 border border-emerald-500/40 text-emerald-200 hover:text-white text-xs font-semibold flex items-center gap-1",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Resolve" })]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										disabled: busyReportId === selectedReport.id,
										onClick: () => handleReportDecision(selectedReport, "dismissed", "No Violation Found"),
										className: "px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white flex items-center gap-1",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleX, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Dismiss" })]
									}),
									(selectedReport.targetOwnerUid || selectedReport.targetType === "user") && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										disabled: busyReportId === selectedReport.id,
										onClick: () => handleSuspendReportedAccount(selectedReport),
										className: "px-3 py-1.5 rounded-lg bg-amber-600/25 hover:bg-amber-600 border border-amber-500/40 text-amber-200 hover:text-white text-xs font-semibold flex items-center gap-1",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(UserX, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Suspend User (7d)" })]
									}),
									(selectedReport.targetType === "room" || selectedReport.targetType === "stream") && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										disabled: busyReportId === selectedReport.id,
										onClick: () => handleEndReportedSession(selectedReport),
										className: "px-3 py-1.5 rounded-lg bg-rose-600/25 hover:bg-rose-600 border border-rose-500/40 text-rose-200 hover:text-white text-xs font-semibold flex items-center gap-1",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(PowerOff, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["End Reported ", selectedReport.targetType === "room" ? "Room" : "Stream"] })]
									})
								]
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "rounded-xl bg-[#130E24] border border-[#261E40] overflow-hidden",
						children: filteredReports.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "p-8 text-center text-xs text-[#8E83B0]",
							children: "No reports match the current filter. User, room, stream, and reel complaints submitted in the app appear here in real time."
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "overflow-x-auto",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
								className: "w-full text-left border-collapse",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
									className: "border-b border-[#241C3C] text-[11px] text-[#8E83B0] uppercase",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
											className: "py-2.5 px-4 font-semibold",
											children: "Type & Target"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
											className: "py-2.5 px-4 font-semibold",
											children: "Reason"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
											className: "py-2.5 px-4 font-semibold",
											children: "Status"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
											className: "py-2.5 px-4 font-semibold",
											children: "Action Taken"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
											className: "py-2.5 px-4 font-semibold text-right",
											children: "Review"
										})
									]
								}) }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", {
									className: "divide-y divide-[#211A36] text-xs",
									children: filteredReports.map((r) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
										className: "hover:bg-white/[0.02]",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
												className: "py-3 px-4",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "font-semibold text-white uppercase text-[11px]",
													children: r.targetType
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "text-[11px] font-mono text-[#8E83B0] truncate max-w-[160px]",
													children: r.targetId
												})]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
												className: "py-3 px-4",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "text-white font-medium",
													children: r.reason
												}), r.details && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "text-[11px] text-[#8E83B0] truncate max-w-[240px]",
													children: r.details
												})]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
												className: "py-3 px-4",
												children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: `text-xs font-semibold uppercase ${r.status === "open" ? "text-rose-400" : r.status === "reviewing" ? "text-amber-400" : r.status === "resolved" ? "text-emerald-400" : "text-[#8E83B0]"}`,
													children: r.status
												})
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
												className: "py-3 px-4 text-[#C5B9DE]",
												children: r.actionTaken || "—"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
												className: "py-3 px-4 text-right",
												children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													onClick: () => {
														setSelectedReportId(r.id);
														setAdminNote(r.adminNote || "");
													},
													className: "px-3 py-1.5 rounded-lg bg-white/10 hover:bg-[#FFC84A] hover:text-[#0B0716] text-xs font-semibold text-white whitespace-nowrap transition-colors",
													children: "Inspect"
												})
											})
										]
									}, r.id))
								})]
							})
						})
					})
				]
			}),
			subTab === "activity_log" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "relative max-w-md",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "w-4 h-4 text-[#8E83B0] absolute left-3 top-1/2 -translate-y-1/2" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						type: "text",
						value: logSearch,
						onChange: (e) => setLogSearch(e.target.value),
						placeholder: "Filter activity log by action, target, reason, or admin...",
						className: "w-full pl-9 pr-3 py-2 rounded-lg bg-[#130E24] border border-[#261E40] text-xs text-white placeholder-[#7C719D] focus:outline-none focus:border-[#FFC84A]"
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "rounded-xl bg-[#130E24] border border-[#261E40] overflow-hidden",
					children: filteredLogs.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "p-8 text-center text-xs text-[#8E83B0]",
						children: "No admin audit logs recorded yet."
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "overflow-x-auto",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
							className: "w-full text-left border-collapse",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
								className: "border-b border-[#241C3C] text-[11px] text-[#8E83B0] uppercase",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "py-2.5 px-4 font-semibold",
										children: "Timestamp"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "py-2.5 px-4 font-semibold",
										children: "Action"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "py-2.5 px-4 font-semibold",
										children: "Summary & Reason"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "py-2.5 px-4 font-semibold",
										children: "Admin"
									})
								]
							}) }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", {
								className: "divide-y divide-[#211A36] text-xs",
								children: filteredLogs.map((log) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
									className: "hover:bg-white/[0.02]",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "py-2.5 px-4 font-mono tabular-nums text-[11px] text-[#8E83B0] whitespace-nowrap",
											children: log.createdAt ? new Date(log.createdAt).toLocaleString() : "—"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "py-2.5 px-4 font-mono text-[11px] text-[#FFC84A] whitespace-nowrap",
											children: log.action
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
											className: "py-2.5 px-4",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-white",
												children: log.summary
											}), log.reason && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-[11px] text-[#8E83B0]",
												children: log.reason
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "py-2.5 px-4 font-mono text-[11px] text-[#C5B9DE]",
											children: log.adminEmail
										})
									]
								}, log.id))
							})]
						})
					})
				})]
			}),
			subTab === "device_bans" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl bg-[#130E24] border border-[#261E40] p-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mb-3 flex items-center gap-2 text-xs text-[#A59BC4]",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldAlert, { className: "w-4 h-4 text-rose-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Hardware & browser device bans take effect immediately across active sessions." })]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AdminDeviceBansTab, {
					onNotify,
					onError
				})]
			})
		]
	});
};
// src/components/admin/AdminSettingsSection.tsx
var BANNER_GRADIENTS = [
	{
		label: "Lenzo Royal Violet",
		value: "from-[#8B20FF] via-[#D946EF] to-[#FFC84A]"
	},
	{
		label: "Imperial Gold",
		value: "from-[#F59E0B] via-[#D97706] to-[#78350F]"
	},
	{
		label: "Midnight Emerald",
		value: "from-[#059669] via-[#0D9488] to-[#0F172A]"
	},
	{
		label: "Crimson Spotlight",
		value: "from-[#E11D48] via-[#9333EA] to-[#1E1B4B]"
	}
];
var AdminSettingsSection = ({ settings, announcements, banners, onNotify, onError }) => {
	const [subTab, setSubTab] = (0, import_react.useState)("announcements");
	const [annTitle, setAnnTitle] = (0, import_react.useState)("");
	const [annMessage, setAnnMessage] = (0, import_react.useState)("");
	const [annCategory, setAnnCategory] = (0, import_react.useState)("system");
	const [annPriority, setAnnPriority] = (0, import_react.useState)("high");
	const [sendingAnn, setSendingAnn] = (0, import_react.useState)(false);
	const [bannerDraft, setBannerDraft] = (0, import_react.useState)({
		id: "",
		title: "",
		subtitle: "",
		badgeText: "EVENT",
		imageUrl: "",
		ctaLabel: "Explore Now",
		ctaAction: "open_store",
		accentGradient: BANNER_GRADIENTS[0].value,
		priority: "10",
		active: true,
		startsAt: "",
		endsAt: ""
	});
	const [savingBanner, setSavingBanner] = (0, import_react.useState)(false);
	const [packages, setPackages] = (0, import_react.useState)([]);
	const [pkgDraft, setPkgDraft] = (0, import_react.useState)({
		id: "",
		coins: "10000",
		bonusCoins: "500",
		pricePkr: "290",
		displayPrice: "Rs. 290",
		badge: "",
		enabled: true
	});
	const [savingPkg, setSavingPkg] = (0, import_react.useState)(false);
	const [cfgDraft, setCfgDraft] = (0, import_react.useState)({
		maintenanceMode: settings.maintenanceMode,
		maintenanceMessage: settings.maintenanceMessage,
		minAppVersion: settings.minAppVersion,
		latestAndroidVersionName: settings.latestAndroidVersionName,
		latestAndroidVersionCode: settings.latestAndroidVersionCode,
		minSupportedAndroidVersionName: settings.minSupportedAndroidVersionName,
		minSupportedAndroidVersionCode: settings.minSupportedAndroidVersionCode,
		latestWebVersion: settings.latestWebVersion,
		minSupportedWebVersion: settings.minSupportedWebVersion,
		releaseChannel: settings.releaseChannel,
		apiCompatibilityVersion: settings.apiCompatibilityVersion,
		updateMessage: settings.updateMessage,
		mandatoryUpdateMessage: settings.mandatoryUpdateMessage,
		playStoreUrl: settings.playStoreUrl,
		welcomeMessage: settings.welcomeMessage,
		supportEmail: settings.supportEmail,
		supportWhatsapp: settings.supportWhatsapp,
		supportTelegram: settings.supportTelegram,
		websiteUrl: settings.websiteUrl,
		privacyPolicyUrl: settings.privacyPolicyUrl,
		termsUrl: settings.termsUrl,
		giftingEnabled: settings.giftingEnabled,
		partyRoomsEnabled: settings.partyRoomsEnabled,
		liveStreamsEnabled: settings.liveStreamsEnabled,
		reelsEnabled: settings.reelsEnabled,
		agencyApplicationsEnabled: settings.agencyApplicationsEnabled,
		registrationsEnabled: settings.registrationsEnabled
	});
	const [savingSettings, setSavingSettings] = (0, import_react.useState)(false);
	const [runtimeClientVersion, setRuntimeClientVersion] = (0, import_react.useState)(null);
	const [backendVersionPolicy, setBackendVersionPolicy] = (0, import_react.useState)(null);
	const [releaseHistory, setReleaseHistory] = (0, import_react.useState)(CENTRAL_RELEASE_CONFIG.releaseHistory);
	const [loadingBackendVersion, setLoadingBackendVersion] = (0, import_react.useState)(false);
	const [backendVersionError, setBackendVersionError] = (0, import_react.useState)(null);
	const [confirmMinVersionChange, setConfirmMinVersionChange] = (0, import_react.useState)(false);
	const [savingVersionPolicy, setSavingVersionPolicy] = (0, import_react.useState)(false);
	(0, import_react.useEffect)(() => {
		setCfgDraft({
			maintenanceMode: settings.maintenanceMode,
			maintenanceMessage: settings.maintenanceMessage,
			minAppVersion: settings.minAppVersion,
			latestAndroidVersionName: settings.latestAndroidVersionName,
			latestAndroidVersionCode: settings.latestAndroidVersionCode,
			minSupportedAndroidVersionName: settings.minSupportedAndroidVersionName,
			minSupportedAndroidVersionCode: settings.minSupportedAndroidVersionCode,
			latestWebVersion: settings.latestWebVersion,
			minSupportedWebVersion: settings.minSupportedWebVersion,
			releaseChannel: settings.releaseChannel,
			apiCompatibilityVersion: settings.apiCompatibilityVersion,
			updateMessage: settings.updateMessage,
			mandatoryUpdateMessage: settings.mandatoryUpdateMessage,
			playStoreUrl: settings.playStoreUrl,
			welcomeMessage: settings.welcomeMessage,
			supportEmail: settings.supportEmail,
			supportWhatsapp: settings.supportWhatsapp,
			supportTelegram: settings.supportTelegram,
			websiteUrl: settings.websiteUrl,
			privacyPolicyUrl: settings.privacyPolicyUrl,
			termsUrl: settings.termsUrl,
			giftingEnabled: settings.giftingEnabled,
			partyRoomsEnabled: settings.partyRoomsEnabled,
			liveStreamsEnabled: settings.liveStreamsEnabled,
			reelsEnabled: settings.reelsEnabled,
			agencyApplicationsEnabled: settings.agencyApplicationsEnabled,
			registrationsEnabled: settings.registrationsEnabled
		});
		setConfirmMinVersionChange(false);
	}, [settings]);
	const loadBackendVersionPolicy = async () => {
		setLoadingBackendVersion(true);
		setBackendVersionError(null);
		const res = await fetchAdminBackendVersionConfig();
		setLoadingBackendVersion(false);
		if (res.ok && res.policy) {
			setBackendVersionPolicy(res.policy);
			if (res.releaseHistory && res.releaseHistory.length > 0) setReleaseHistory(res.releaseHistory);
		} else setBackendVersionError(res.error || "Backend version API temporarily unavailable.");
	};
	(0, import_react.useEffect)(() => {
		getRuntimeClientVersion().then(setRuntimeClientVersion).catch(() => {});
	}, []);
	(0, import_react.useEffect)(() => {
		if (subTab === "versions") loadBackendVersionPolicy();
	}, [subTab]);
	(0, import_react.useEffect)(() => {
		const unsub = subscribeCoinPackages((list) => setPackages(list));
		return () => unsub();
	}, []);
	const handlePublishAnnouncement = async (e) => {
		e.preventDefault();
		if (!annTitle.trim() || !annMessage.trim()) {
			onError("Enter both announcement title and message.");
			return;
		}
		setSendingAnn(true);
		try {
			const result = await sendAdminGlobalPushBroadcast({
				title: annTitle.trim(),
				message: annMessage.trim(),
				category: annCategory,
				priority: annPriority
			});
			onNotify(`Announcement published live! (${result.activeWebSocketClients} live sockets · ${result.webPushSent} push endpoints)`);
			setAnnTitle("");
			setAnnMessage("");
		} catch (err) {
			onError(err?.message || "Failed to publish announcement.");
		} finally {
			setSendingAnn(false);
		}
	};
	const handleSaveBanner = async (e) => {
		e.preventDefault();
		if (!bannerDraft.title.trim()) {
			onError("Banner title is required.");
			return;
		}
		setSavingBanner(true);
		const res = await adminSaveAppBanner({
			id: bannerDraft.id || `bnr_${Date.now().toString(36)}`,
			title: bannerDraft.title,
			subtitle: bannerDraft.subtitle,
			badgeText: bannerDraft.badgeText,
			imageUrl: bannerDraft.imageUrl,
			ctaLabel: bannerDraft.ctaLabel,
			ctaAction: bannerDraft.ctaAction,
			accentGradient: bannerDraft.accentGradient,
			priority: Math.max(0, Math.floor(Number(bannerDraft.priority || 10))),
			active: bannerDraft.active,
			startsAt: bannerDraft.startsAt,
			endsAt: bannerDraft.endsAt
		});
		setSavingBanner(false);
		if (res.success) {
			onNotify(`Event banner "${bannerDraft.title}" saved to Firestore.`);
			setBannerDraft({
				id: "",
				title: "",
				subtitle: "",
				badgeText: "EVENT",
				imageUrl: "",
				ctaLabel: "Explore Now",
				ctaAction: "open_store",
				accentGradient: BANNER_GRADIENTS[0].value,
				priority: "10",
				active: true,
				startsAt: "",
				endsAt: ""
			});
		} else onError(res.error || "Failed to save event banner.");
	};
	const handleSaveCoinPackage = async (e) => {
		e.preventDefault();
		const coins = Math.max(100, Math.floor(Number(pkgDraft.coins || 0)));
		const bonusCoins = Math.max(0, Math.floor(Number(pkgDraft.bonusCoins || 0)));
		const pricePkr = Math.max(1, Number(pkgDraft.pricePkr || 0));
		const displayPrice = pkgDraft.displayPrice.trim() || `Rs. ${pricePkr.toLocaleString()}`;
		setSavingPkg(true);
		const res = await adminSaveCoinPackage({
			id: pkgDraft.id || `pkg_${coins}_${Date.now().toString(36)}`,
			coins,
			bonusCoins,
			pricePkr,
			displayPrice,
			badge: pkgDraft.badge.trim() || void 0,
			enabled: pkgDraft.enabled
		}, "Saved via Super Admin Panel");
		setSavingPkg(false);
		if (res.success) {
			onNotify(`Coin package (${coins.toLocaleString()} coins) saved.`);
			setPkgDraft({
				id: "",
				coins: "10000",
				bonusCoins: "500",
				pricePkr: "290",
				displayPrice: "Rs. 290",
				badge: "",
				enabled: true
			});
		} else onError(res.error || "Failed to save coin package.");
	};
	const handleSaveSettings = async (e) => {
		e.preventDefault();
		setSavingSettings(true);
		const res = await adminSaveAppSettings(cfgDraft);
		setSavingSettings(false);
		if (res.success) onNotify("App settings & support information saved to Firestore.");
		else onError(res.error || "Failed to save app settings.");
	};
	const isMinVersionModified = cfgDraft.minSupportedAndroidVersionCode !== (backendVersionPolicy?.minSupportedVersionCode ?? settings.minSupportedAndroidVersionCode) || cfgDraft.minSupportedAndroidVersionName.trim() !== (backendVersionPolicy?.minSupportedVersionName ?? settings.minSupportedAndroidVersionName).trim() || cfgDraft.minSupportedWebVersion.trim() !== (backendVersionPolicy?.minSupportedWebVersion ?? settings.minSupportedWebVersion).trim();
	const handleSaveVersionPolicy = async (e) => {
		e.preventDefault();
		const latestCode = Math.floor(Number(cfgDraft.latestAndroidVersionCode));
		const minCode = Math.floor(Number(cfgDraft.minSupportedAndroidVersionCode));
		if (!Number.isInteger(latestCode) || latestCode < 1 || !Number.isInteger(minCode) || minCode < 1) {
			onError("Android versionCode values must be valid positive integers.");
			return;
		}
		if (minCode > latestCode) {
			onError("Minimum supported Android versionCode cannot exceed the latest Android versionCode.");
			return;
		}
		if (isMinVersionModified && !confirmMinVersionChange) {
			onError("Warning: Please check the confirmation box acknowledging that changing minimum supported versions may require older users to update.");
			return;
		}
		setSavingVersionPolicy(true);
		try {
			const normalizedDraft = {
				...cfgDraft,
				minAppVersion: cfgDraft.minSupportedAndroidVersionName.trim() || cfgDraft.minAppVersion,
				latestAndroidVersionCode: latestCode,
				minSupportedAndroidVersionCode: minCode
			};
			const [fsRes, apiRes] = await Promise.all([adminSaveAppSettings(normalizedDraft), updateAdminBackendVersionConfig({
				latestVersionName: normalizedDraft.latestAndroidVersionName.trim(),
				latestVersionCode: latestCode,
				minSupportedVersionName: normalizedDraft.minSupportedAndroidVersionName.trim(),
				minSupportedVersionCode: minCode,
				latestWebVersion: normalizedDraft.latestWebVersion.trim(),
				minSupportedWebVersion: normalizedDraft.minSupportedWebVersion.trim(),
				releaseChannel: normalizedDraft.releaseChannel.trim(),
				apiCompatibilityVersion: normalizedDraft.apiCompatibilityVersion.trim(),
				updateMessage: normalizedDraft.updateMessage.trim(),
				mandatoryUpdateMessage: normalizedDraft.mandatoryUpdateMessage.trim(),
				playStoreUrl: normalizedDraft.playStoreUrl.trim()
			})]);
			if (fsRes.success && apiRes.ok) {
				if (apiRes.policy) setBackendVersionPolicy(apiRes.policy);
				setConfirmMinVersionChange(false);
				onNotify(`Production version policy synced across Firestore & Backend API (Android v${normalizedDraft.latestAndroidVersionName} [${latestCode}] · Min ${minCode}).`);
			} else if (fsRes.success && !apiRes.ok) {
				setConfirmMinVersionChange(false);
				onNotify(`Saved to Firestore (/app_settings/global). Backend API sync note: ${apiRes.error || "Unavailable"}`);
			} else onError(fsRes.error || apiRes.error || "Failed to update version policy.");
		} finally {
			setSavingVersionPolicy(false);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-5",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "inline-flex flex-wrap rounded-lg bg-[#0B0716] border border-[#261E40] p-0.5 gap-0.5",
				children: [
					{
						id: "announcements",
						label: `Announcements (${announcements.length})`,
						icon: Megaphone
					},
					{
						id: "banners",
						label: `Events & Banners (${banners.length})`,
						icon: Image
					},
					{
						id: "coin_packages",
						label: `Coin Packages (${packages.length})`,
						icon: Coins
					},
					{
						id: "versions",
						label: "Versions & Releases",
						icon: Smartphone
					},
					{
						id: "app_config",
						label: "App Configuration",
						icon: SlidersVertical
					},
					{
						id: "support",
						label: "Support & Contact",
						icon: Headphones
					}
				].map((tab) => {
					const Icon = tab.icon;
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setSubTab(tab.id),
						className: `px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${subTab === tab.id ? "bg-[#FFC84A] text-[#0B0716]" : "text-[#A59BC4] hover:text-white"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: tab.label })]
					}, tab.id);
				})
			}),
			subTab === "announcements" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-1 lg:grid-cols-12 gap-5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
					onSubmit: handlePublishAnnouncement,
					className: "lg:col-span-5 p-4 sm:p-5 rounded-xl bg-[#130E24] border border-[#261E40] space-y-3.5 self-start",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
							className: "text-sm font-bold text-white flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Megaphone, { className: "w-4 h-4 text-[#FFC84A]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Broadcast Global Announcement" })]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs text-[#988DB9]",
							children: "Saves to Firestore and pushes live to connected users and mobile/web push subscribers."
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
							children: "Headline"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "text",
							required: true,
							maxLength: 140,
							value: annTitle,
							onChange: (e) => setAnnTitle(e.target.value),
							placeholder: "e.g. Weekend PK Championship Live!",
							className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white focus:outline-none focus:border-[#FFC84A]"
						})] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
							children: "Message"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
							rows: 4,
							required: true,
							maxLength: 500,
							value: annMessage,
							onChange: (e) => setAnnMessage(e.target.value),
							placeholder: "Write the official announcement shown to all users...",
							className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white focus:outline-none focus:border-[#FFC84A]"
						})] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-2 gap-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
								children: "Category"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
								value: annCategory,
								onChange: (e) => setAnnCategory(e.target.value),
								className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "system",
										children: "System"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "rooms",
										children: "Rooms & Events"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "gifts",
										children: "Gifts & Rewards"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "wallet",
										children: "Wallet & Coins"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "agency",
										children: "Agency Update"
									})
								]
							})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
								children: "Priority"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
								value: annPriority,
								onChange: (e) => setAnnPriority(e.target.value),
								className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "normal",
										children: "Normal"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "high",
										children: "High"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "urgent",
										children: "Urgent"
									})
								]
							})] })]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "submit",
							disabled: sendingAnn,
							className: "w-full py-2.5 rounded-lg bg-[#FFC84A] hover:bg-[#f5bc38] text-[#0B0716] text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Send, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: sendingAnn ? "Publishing..." : "Publish Announcement" })]
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "lg:col-span-7 rounded-xl bg-[#130E24] border border-[#261E40] overflow-hidden",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "px-4 py-3 border-b border-[#241C3C] text-xs font-bold text-white uppercase tracking-wider",
						children: [
							"Published Announcements (",
							announcements.length,
							")"
						]
					}), announcements.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "p-8 text-center text-xs text-[#8E83B0]",
						children: "No global announcements published yet."
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "divide-y divide-[#211A36]",
						children: announcements.map((a) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "p-4 flex items-start justify-between gap-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-xs font-bold text-white",
											children: a.title
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: `text-[10px] font-mono uppercase font-semibold ${a.active ? "text-emerald-400" : "text-[#8E83B0]"}`,
											children: a.active ? "Active" : "Paused"
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "text-xs text-[#B4A9D1] mt-1",
										children: a.message
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "text-[10px] font-mono text-[#8E83B0] mt-1.5",
										children: [
											a.category,
											" · ",
											a.priority,
											" · ",
											a.createdAt ? new Date(a.createdAt).toLocaleString() : ""
										]
									})
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-1.5 shrink-0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: async () => {
										const res = await adminToggleAppAnnouncement(a.id, !a.active);
										if (res.success) onNotify(`Announcement ${!a.active ? "activated" : "paused"}.`);
										else onError(res.error || "Update failed.");
									},
									className: "p-1.5 rounded-md bg-white/5 hover:bg-white/15 text-[#D6CFE9]",
									title: a.active ? "Pause" : "Activate",
									children: a.active ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Pause, { className: "w-3.5 h-3.5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, { className: "w-3.5 h-3.5" })
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: async () => {
										const res = await adminDeleteAppAnnouncement(a.id);
										if (res.success) onNotify("Announcement deleted.");
										else onError(res.error || "Delete failed.");
									},
									className: "p-1.5 rounded-md bg-rose-500/15 hover:bg-rose-500/30 text-rose-300",
									title: "Delete",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "w-3.5 h-3.5" })
								})]
							})]
						}, a.id))
					})]
				})]
			}),
			subTab === "banners" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-1 lg:grid-cols-12 gap-5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
					onSubmit: handleSaveBanner,
					className: "lg:col-span-5 p-4 sm:p-5 rounded-xl bg-[#130E24] border border-[#261E40] space-y-3 self-start",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
							className: "text-sm font-bold text-white flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Image, { className: "w-4 h-4 text-[#FFC84A]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: bannerDraft.id ? "Edit Event Banner" : "Create Event Banner" })]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
							children: "Banner Title"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "text",
							required: true,
							value: bannerDraft.title,
							onChange: (e) => setBannerDraft({
								...bannerDraft,
								title: e.target.value
							}),
							placeholder: "e.g. Grand Ramzan Gifting Gala",
							className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white"
						})] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
							children: "Subtitle"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "text",
							value: bannerDraft.subtitle,
							onChange: (e) => setBannerDraft({
								...bannerDraft,
								subtitle: e.target.value
							}),
							placeholder: "Win exclusive VIP frames & bonus coins",
							className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white"
						})] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-2 gap-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
								children: "Tag Label"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: bannerDraft.badgeText,
								onChange: (e) => setBannerDraft({
									...bannerDraft,
									badgeText: e.target.value
								}),
								placeholder: "EVENT",
								className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white"
							})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
								children: "Priority Order"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "number",
								min: 0,
								value: bannerDraft.priority,
								onChange: (e) => setBannerDraft({
									...bannerDraft,
									priority: e.target.value
								}),
								className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs font-mono text-white"
							})] })]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-2 gap-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
								children: "CTA Button"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: bannerDraft.ctaLabel,
								onChange: (e) => setBannerDraft({
									...bannerDraft,
									ctaLabel: e.target.value
								}),
								placeholder: "Explore Now",
								className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white"
							})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
								children: "Gradient Theme"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
								value: bannerDraft.accentGradient,
								onChange: (e) => setBannerDraft({
									...bannerDraft,
									accentGradient: e.target.value
								}),
								className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white",
								children: BANNER_GRADIENTS.map((g) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: g.value,
									children: g.label
								}, g.value))
							})] })]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
							children: "Background Image URL (Optional)"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "url",
							value: bannerDraft.imageUrl,
							onChange: (e) => setBannerDraft({
								...bannerDraft,
								imageUrl: e.target.value
							}),
							placeholder: "https://...",
							className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white"
						})] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: "inline-flex items-center gap-2 text-xs text-white cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "checkbox",
								checked: bannerDraft.active,
								onChange: (e) => setBannerDraft({
									...bannerDraft,
									active: e.target.checked
								})
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Banner Active & Visible" })]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "submit",
							disabled: savingBanner,
							className: "w-full py-2.5 rounded-lg bg-[#FFC84A] hover:bg-[#f5bc38] text-[#0B0716] text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Save, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: savingBanner ? "Saving..." : "Save Event Banner" })]
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "lg:col-span-7 space-y-3",
					children: banners.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "p-8 rounded-xl bg-[#130E24] border border-[#261E40] text-center text-xs text-[#8E83B0]",
						children: "No event banners created yet. Add one on the left to display live events across the platform."
					}) : banners.map((b) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl bg-[#130E24] border border-[#261E40] overflow-hidden",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: `p-4 bg-gradient-to-r ${b.accentGradient} text-white`,
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[10px] font-mono font-bold uppercase tracking-wider bg-black/30 px-2 py-0.5 rounded",
										children: b.badgeText
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-[10px] font-mono uppercase bg-black/30 px-2 py-0.5 rounded",
										children: [
											b.active ? "ACTIVE" : "PAUSED",
											" · #",
											b.priority
										]
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
									className: "text-base font-bold mt-2",
									children: b.title
								}),
								b.subtitle && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-xs text-white/90 mt-0.5",
									children: b.subtitle
								})
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "px-4 py-2.5 flex items-center justify-between text-xs",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "text-[11px] font-mono text-[#8E83B0]",
								children: ["ID: ", b.id]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => setBannerDraft({
										id: b.id,
										title: b.title,
										subtitle: b.subtitle,
										badgeText: b.badgeText,
										imageUrl: b.imageUrl,
										ctaLabel: b.ctaLabel,
										ctaAction: b.ctaAction,
										accentGradient: b.accentGradient,
										priority: String(b.priority),
										active: b.active,
										startsAt: b.startsAt,
										endsAt: b.endsAt
									}),
									className: "px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-white font-semibold",
									children: "Edit"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: async () => {
										const res = await adminDeleteAppBanner(b.id, b.title);
										if (res.success) onNotify(`Banner "${b.title}" deleted.`);
										else onError(res.error || "Delete failed.");
									},
									className: "px-2.5 py-1 rounded bg-rose-500/20 hover:bg-rose-600 text-rose-200 hover:text-white font-semibold",
									children: "Delete"
								})]
							})]
						})]
					}, b.id))
				})]
			}),
			subTab === "coin_packages" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-1 lg:grid-cols-12 gap-5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
					onSubmit: handleSaveCoinPackage,
					className: "lg:col-span-5 p-4 sm:p-5 rounded-xl bg-[#130E24] border border-[#261E40] space-y-3 self-start",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
								className: "text-sm font-bold text-white flex items-center gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Coins, { className: "w-4 h-4 text-[#FFC84A]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: pkgDraft.id ? "Edit Coin Package" : "Add Coin Package" })]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: async () => {
									const res = await adminSeedOfficialCoinPackages();
									if (res.success) onNotify("Official coin packages seeded into Firestore.");
									else onError(res.error || "Seed failed.");
								},
								className: "text-[11px] font-semibold text-[#FFC84A] hover:underline",
								children: "Seed Defaults"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-2 gap-3",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
									children: "Coins"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "number",
									required: true,
									min: 100,
									value: pkgDraft.coins,
									onChange: (e) => setPkgDraft({
										...pkgDraft,
										coins: e.target.value
									}),
									className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs font-mono text-white"
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
									children: "Bonus Coins"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "number",
									min: 0,
									value: pkgDraft.bonusCoins,
									onChange: (e) => setPkgDraft({
										...pkgDraft,
										bonusCoins: e.target.value
									}),
									className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs font-mono text-white"
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
									children: "Price (PKR)"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "number",
									required: true,
									min: 1,
									step: "0.01",
									value: pkgDraft.pricePkr,
									onChange: (e) => setPkgDraft({
										...pkgDraft,
										pricePkr: e.target.value
									}),
									className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs font-mono text-white"
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
									children: "Display Price"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "text",
									value: pkgDraft.displayPrice,
									onChange: (e) => setPkgDraft({
										...pkgDraft,
										displayPrice: e.target.value
									}),
									placeholder: "Rs. 290",
									className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs font-mono text-white"
								})] })
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
							children: "Highlight Label (Optional)"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "text",
							value: pkgDraft.badge,
							onChange: (e) => setPkgDraft({
								...pkgDraft,
								badge: e.target.value
							}),
							placeholder: "e.g. BEST VALUE",
							className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white"
						})] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: "inline-flex items-center gap-2 text-xs text-white cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "checkbox",
								checked: pkgDraft.enabled,
								onChange: (e) => setPkgDraft({
									...pkgDraft,
									enabled: e.target.checked
								})
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Available for Purchase" })]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "submit",
							disabled: savingPkg,
							className: "w-full py-2.5 rounded-lg bg-[#FFC84A] hover:bg-[#f5bc38] text-[#0B0716] text-xs font-bold flex items-center justify-center gap-1.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: savingPkg ? "Saving..." : "Save Coin Package" })]
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "lg:col-span-7 rounded-xl bg-[#130E24] border border-[#261E40] overflow-hidden",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "px-4 py-3 border-b border-[#241C3C] text-xs font-bold text-white uppercase tracking-wider",
						children: [
							"Active Coin Packages (",
							packages.length,
							")"
						]
					}), packages.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "p-8 text-center text-xs text-[#8E83B0]",
						children: "No custom packages in Firestore yet. Click “Seed Defaults” or create one."
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "overflow-x-auto",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
							className: "w-full text-left border-collapse text-xs",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
								className: "border-b border-[#241C3C] text-[11px] text-[#8E83B0] uppercase",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "py-2.5 px-4",
										children: "Coins"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "py-2.5 px-4 text-right",
										children: "Bonus"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "py-2.5 px-4 text-right",
										children: "PKR"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "py-2.5 px-4",
										children: "Status"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "py-2.5 px-4 text-right",
										children: "Actions"
									})
								]
							}) }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", {
								className: "divide-y divide-[#211A36]",
								children: packages.map((p) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
									className: "hover:bg-white/[0.02]",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "py-2.5 px-4 font-mono font-bold text-[#FFC84A]",
											children: Number(p.coins || 0).toLocaleString()
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
											className: "py-2.5 px-4 text-right font-mono text-emerald-400",
											children: ["+", Number(p.bonusCoins || 0).toLocaleString()]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
											className: "py-2.5 px-4 text-right font-mono text-white",
											children: ["Rs. ", Number(p.pricePkr || 0).toLocaleString()]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "py-2.5 px-4",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: p.enabled !== false ? "text-emerald-400 font-semibold" : "text-rose-400",
												children: p.enabled !== false ? "Enabled" : "Disabled"
											})
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "py-2.5 px-4 text-right",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "inline-flex items-center gap-1.5",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													onClick: () => setPkgDraft({
														id: p.id,
														coins: String(p.coins),
														bonusCoins: String(p.bonusCoins || 0),
														pricePkr: String(p.pricePkr),
														displayPrice: p.displayPrice || `Rs. ${p.pricePkr}`,
														badge: p.badge || "",
														enabled: p.enabled !== false
													}),
													className: "px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-white",
													children: "Edit"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													onClick: async () => {
														const res = await adminDeleteCoinPackage(p.id, "Removed via Super Admin Panel");
														if (res.success) onNotify("Coin package deleted.");
														else onError(res.error || "Delete failed.");
													},
													className: "px-2 py-1 rounded bg-rose-500/20 hover:bg-rose-600 text-rose-200 hover:text-white",
													children: "Delete"
												})]
											})
										})
									]
								}, p.id))
							})]
						})
					})]
				})]
			}),
			subTab === "versions" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "p-4 rounded-xl bg-[#130E24] border border-[#261E40]",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[11px] uppercase tracking-wider text-[#988DB9] font-semibold",
									children: "Current Android Release"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-lg font-black text-white font-mono mt-1",
									children: ["v", CENTRAL_RELEASE_CONFIG.versionName]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-[11px] text-[#FFC84A] font-mono mt-0.5",
									children: ["versionCode: ", CENTRAL_RELEASE_CONFIG.versionCode]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[10px] text-[#8E83B0] mt-1 font-mono",
									children: CENTRAL_RELEASE_CONFIG.appId
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "p-4 rounded-xl bg-[#130E24] border border-[#261E40]",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[11px] uppercase tracking-wider text-[#988DB9] font-semibold",
									children: "Backend Supported Range"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-lg font-black text-emerald-400 font-mono mt-1",
									children: ["v", backendVersionPolicy?.latestVersionName || settings.latestAndroidVersionName]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-[11px] text-[#D6CFE9] font-mono mt-0.5",
									children: [
										"Min Code: ",
										backendVersionPolicy?.minSupportedVersionCode ?? settings.minSupportedAndroidVersionCode,
										" (v",
										backendVersionPolicy?.minSupportedVersionName || settings.minSupportedAndroidVersionName,
										")"
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[10px] text-[#8E83B0] mt-1",
									children: "Forward-compatible builds always allowed"
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "p-4 rounded-xl bg-[#130E24] border border-[#261E40]",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[11px] uppercase tracking-wider text-[#988DB9] font-semibold",
									children: "Web & API Compatibility"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-lg font-black text-sky-300 font-mono mt-1",
									children: ["Web v", backendVersionPolicy?.latestWebVersion || settings.latestWebVersion]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-[11px] text-[#D6CFE9] font-mono mt-0.5",
									children: ["Min Web: v", backendVersionPolicy?.minSupportedWebVersion || settings.minSupportedWebVersion]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-[10px] text-[#8E83B0] mt-1 font-mono",
									children: [
										"API v",
										backendVersionPolicy?.apiCompatibilityVersion || settings.apiCompatibilityVersion,
										" · Room Schema v",
										CENTRAL_RELEASE_CONFIG.roomSchemaVersion
									]
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "p-4 rounded-xl bg-[#130E24] border border-[#261E40]",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-[11px] uppercase tracking-wider text-[#988DB9] font-semibold",
										children: "Backend Sync Status"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => void loadBackendVersionPolicy(),
										disabled: loadingBackendVersion,
										className: "p-1 rounded bg-white/5 hover:bg-white/15 text-[#FFC84A]",
										title: "Refresh live backend policy",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: `w-3.5 h-3.5 ${loadingBackendVersion ? "animate-spin" : ""}` })
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "mt-1.5 flex items-center gap-1.5 text-xs font-bold",
									children: backendVersionError ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-amber-300 flex items-center gap-1",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "w-3.5 h-3.5 shrink-0" }), "Firestore Fallback"]
									}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-emerald-400 flex items-center gap-1",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "w-3.5 h-3.5 shrink-0" }), "Live API Synced"]
									})
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-[11px] text-[#B4A9D1] mt-1 truncate",
									children: ["This device: ", getDisplayVersionLabel(runtimeClientVersion)]
								}),
								backendVersionError && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[10px] text-amber-300/90 mt-0.5 truncate",
									children: backendVersionError
								})
							]
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "grid grid-cols-1 lg:grid-cols-12 gap-5",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
						onSubmit: handleSaveVersionPolicy,
						className: "lg:col-span-7 p-5 rounded-xl bg-[#130E24] border border-[#261E40] space-y-4",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-start justify-between gap-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
									className: "text-sm font-bold text-white flex items-center gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "w-4 h-4 text-[#FFC84A]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Super Admin Version Policy Control" })]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "text-xs text-[#988DB9] mt-0.5",
									children: [
										"Updates both ",
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
											className: "font-mono text-[#FFC84A]",
											children: "/app_settings/global"
										}),
										" and live",
										" ",
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
											className: "font-mono text-[#FFC84A]",
											children: "/api/version"
										}),
										". Android compares numeric",
										" ",
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
											className: "font-mono",
											children: "versionCode"
										}),
										"; Web compares semver independently."
									]
								})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "px-2 py-0.5 rounded bg-purple-500/20 border border-purple-400/30 text-[10px] font-bold uppercase text-purple-200 shrink-0",
									children: "Super Admin Only"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-1 sm:grid-cols-2 gap-3.5",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
										children: "Latest Android versionName"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "text",
										required: true,
										value: cfgDraft.latestAndroidVersionName,
										onChange: (e) => setCfgDraft({
											...cfgDraft,
											latestAndroidVersionName: e.target.value
										}),
										className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs font-mono text-white"
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
										children: "Latest Android versionCode"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "number",
										required: true,
										min: 1,
										value: cfgDraft.latestAndroidVersionCode,
										onChange: (e) => setCfgDraft({
											...cfgDraft,
											latestAndroidVersionCode: Math.max(1, Math.floor(Number(e.target.value || 1)))
										}),
										className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs font-mono text-white"
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-[11px] font-semibold text-amber-300 mb-1",
										children: "Min Supported Android versionName"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "text",
										required: true,
										value: cfgDraft.minSupportedAndroidVersionName,
										onChange: (e) => setCfgDraft({
											...cfgDraft,
											minSupportedAndroidVersionName: e.target.value,
											minAppVersion: e.target.value
										}),
										className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-amber-500/40 text-xs font-mono text-white"
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-[11px] font-semibold text-amber-300 mb-1",
										children: "Min Supported Android versionCode"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "number",
										required: true,
										min: 1,
										value: cfgDraft.minSupportedAndroidVersionCode,
										onChange: (e) => setCfgDraft({
											...cfgDraft,
											minSupportedAndroidVersionCode: Math.max(1, Math.floor(Number(e.target.value || 1)))
										}),
										className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-amber-500/40 text-xs font-mono text-white"
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
										children: "Latest Web Version"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "text",
										required: true,
										value: cfgDraft.latestWebVersion,
										onChange: (e) => setCfgDraft({
											...cfgDraft,
											latestWebVersion: e.target.value
										}),
										className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs font-mono text-white"
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-[11px] font-semibold text-amber-300 mb-1",
										children: "Min Supported Web Version"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "text",
										required: true,
										value: cfgDraft.minSupportedWebVersion,
										onChange: (e) => setCfgDraft({
											...cfgDraft,
											minSupportedWebVersion: e.target.value
										}),
										className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-amber-500/40 text-xs font-mono text-white"
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
										children: "Release Channel"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
										value: cfgDraft.releaseChannel,
										onChange: (e) => setCfgDraft({
											...cfgDraft,
											releaseChannel: e.target.value
										}),
										className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
												value: "production",
												children: "production"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
												value: "beta",
												children: "beta"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
												value: "internal",
												children: "internal"
											})
										]
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
										children: "API Compatibility Version"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "text",
										required: true,
										value: cfgDraft.apiCompatibilityVersion,
										onChange: (e) => setCfgDraft({
											...cfgDraft,
											apiCompatibilityVersion: e.target.value
										}),
										className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs font-mono text-white"
									})] })
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
								children: "Optional Update Banner Message"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								maxLength: 260,
								value: cfgDraft.updateMessage,
								onChange: (e) => setCfgDraft({
									...cfgDraft,
									updateMessage: e.target.value
								}),
								className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
								children: "Mandatory Update Modal Message"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								maxLength: 260,
								value: cfgDraft.mandatoryUpdateMessage,
								onChange: (e) => setCfgDraft({
									...cfgDraft,
									mandatoryUpdateMessage: e.target.value
								}),
								className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
								children: "Google Play Store Update URL"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "url",
								value: cfgDraft.playStoreUrl,
								onChange: (e) => setCfgDraft({
									...cfgDraft,
									playStoreUrl: e.target.value
								}),
								className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs font-mono text-white"
							})] }),
							isMinVersionModified && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "p-3.5 rounded-xl bg-amber-500/10 border border-amber-400/40 space-y-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-start gap-2 text-xs text-amber-200 font-semibold",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "w-4 h-4 text-amber-400 shrink-0 mt-0.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
										"Warning: You are modifying minimum supported app versions. Users running older Play Store builds below versionCode ",
										cfgDraft.minSupportedAndroidVersionCode,
										" will be shown a mandatory update screen until they update. Ensure the new release is live on Google Play before raising this floor."
									] })]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
									className: "inline-flex items-center gap-2 text-xs text-white cursor-pointer",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "checkbox",
										checked: confirmMinVersionChange,
										onChange: (e) => setConfirmMinVersionChange(e.target.checked)
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "I confirm this minimum version change is intentional for production users." })]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "flex justify-end pt-1",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "submit",
									disabled: savingVersionPolicy || isMinVersionModified && !confirmMinVersionChange,
									className: "px-5 py-2.5 rounded-lg bg-[#FFC84A] hover:bg-[#f5bc38] text-[#0B0716] text-xs font-bold flex items-center gap-1.5 disabled:opacity-45",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Save, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: savingVersionPolicy ? "Syncing Policy..." : "Save Production Version Policy" })]
								})
							})
						]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "lg:col-span-5 rounded-xl bg-[#130E24] border border-[#261E40] overflow-hidden self-start",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "px-4 py-3 border-b border-[#241C3C] flex items-center justify-between",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(History, { className: "w-3.5 h-3.5 text-[#FFC84A]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
									"Release History (",
									releaseHistory.length,
									")"
								] })]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-[10px] font-mono text-[#8E83B0]",
								children: "release-version.json"
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "divide-y divide-[#211A36] max-h-[520px] overflow-y-auto",
							children: [...releaseHistory].reverse().map((rel, idx) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "p-3.5 space-y-1",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center justify-between gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "text-xs font-bold text-white font-mono",
											children: [
												"v",
												rel.versionName,
												" ",
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "text-[#FFC84A]",
													children: [
														"(",
														rel.versionCode,
														")"
													]
												})
											]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-white/5 text-[#B4A9D1]",
											children: rel.releaseChannel
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-[11px] text-[#B4A9D1]",
										children: Array.isArray(rel.changes) && rel.changes.length > 0 ? rel.changes.join(" · ") : `Release v${rel.versionName}`
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "text-[10px] font-mono text-[#8E83B0] flex flex-wrap gap-x-3 gap-y-0.5",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
												"From v",
												rel.previousVersionName,
												" (",
												rel.previousVersionCode,
												")"
											] }),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["API v", rel.apiCompatibilityVersion] }),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: rel.buildStatus }),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: rel.releaseDate || "" })
										]
									})
								]
							}, `${rel.versionCode}_${idx}`))
						})]
					})]
				})]
			}),
			subTab === "app_config" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
				onSubmit: handleSaveSettings,
				className: "p-5 rounded-xl bg-[#130E24] border border-[#261E40] space-y-5 max-w-3xl",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
						className: "text-sm font-bold text-white flex items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Settings, { className: "w-4 h-4 text-[#FFC84A]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Global App Configuration & Feature Controls" })]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "text-xs text-[#988DB9] mt-0.5",
						children: [
							"Changes are saved to Firestore ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
								className: "font-mono text-[#FFC84A]",
								children: "/app_settings/global"
							}),
							"."
						]
					})] }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 sm:grid-cols-2 gap-4",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
							children: "Minimum App Version"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "text",
							value: cfgDraft.minAppVersion,
							onChange: (e) => setCfgDraft({
								...cfgDraft,
								minAppVersion: e.target.value
							}),
							className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs font-mono text-white"
						})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "flex items-end pb-1",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "inline-flex items-center gap-2.5 text-xs font-semibold text-amber-300 cursor-pointer",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "checkbox",
									checked: cfgDraft.maintenanceMode,
									onChange: (e) => setCfgDraft({
										...cfgDraft,
										maintenanceMode: e.target.checked
									})
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Enable Maintenance Mode" })]
							})
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
						className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
						children: "Maintenance Notice Message"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						type: "text",
						value: cfgDraft.maintenanceMessage,
						onChange: (e) => setCfgDraft({
							...cfgDraft,
							maintenanceMessage: e.target.value
						}),
						className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white"
					})] }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
						className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
						children: "Welcome Banner Copy"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						type: "text",
						value: cfgDraft.welcomeMessage,
						onChange: (e) => setCfgDraft({
							...cfgDraft,
							welcomeMessage: e.target.value
						}),
						className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white"
					})] }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "pt-2 border-t border-[#241C3C]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-xs font-bold text-white mb-3",
							children: "Platform Feature Switches"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs text-[#D6CFE9]",
							children: [
								["giftingEnabled", "Virtual Gifting System"],
								["partyRoomsEnabled", "Audio Party Rooms"],
								["liveStreamsEnabled", "Solo Video Streams"],
								["reelsEnabled", "Short Video Reels"],
								["agencyApplicationsEnabled", "Agency Applications"],
								["registrationsEnabled", "New User Sign-Ups"]
							].map(([key, label]) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "flex items-center gap-2.5 p-2.5 rounded-lg bg-[#0B0716] border border-[#241C3C] cursor-pointer",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "checkbox",
									checked: cfgDraft[key],
									onChange: (e) => setCfgDraft({
										...cfgDraft,
										[key]: e.target.checked
									})
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: label })]
							}, key))
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "flex justify-end",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "submit",
							disabled: savingSettings,
							className: "px-5 py-2.5 rounded-lg bg-[#FFC84A] hover:bg-[#f5bc38] text-[#0B0716] text-xs font-bold flex items-center gap-1.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Save, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: savingSettings ? "Saving..." : "Save Configuration" })]
						})
					})
				]
			}),
			subTab === "support" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
				onSubmit: handleSaveSettings,
				className: "p-5 rounded-xl bg-[#130E24] border border-[#261E40] space-y-4 max-w-3xl",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
						className: "text-sm font-bold text-white flex items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Headphones, { className: "w-4 h-4 text-[#FFC84A]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Official Support & Contact Information" })]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-xs text-[#988DB9] mt-0.5",
						children: "Displayed to users for help desk inquiries, legal policies, and official agency verification."
					})] }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 sm:grid-cols-2 gap-4",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
								children: "Support Email"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "email",
								required: true,
								value: cfgDraft.supportEmail,
								onChange: (e) => setCfgDraft({
									...cfgDraft,
									supportEmail: e.target.value
								}),
								className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
								children: "WhatsApp Support Number"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: cfgDraft.supportWhatsapp,
								onChange: (e) => setCfgDraft({
									...cfgDraft,
									supportWhatsapp: e.target.value
								}),
								placeholder: "+92 300 0000000",
								className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs font-mono text-white"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
								children: "Telegram / Community Link"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "url",
								value: cfgDraft.supportTelegram,
								onChange: (e) => setCfgDraft({
									...cfgDraft,
									supportTelegram: e.target.value
								}),
								placeholder: "https://t.me/lenzopartylive",
								className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
								children: "Official Website URL"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "url",
								value: cfgDraft.websiteUrl,
								onChange: (e) => setCfgDraft({
									...cfgDraft,
									websiteUrl: e.target.value
								}),
								placeholder: "https://lenzoparty.com",
								className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
								children: "Privacy Policy URL"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "url",
								value: cfgDraft.privacyPolicyUrl,
								onChange: (e) => setCfgDraft({
									...cfgDraft,
									privacyPolicyUrl: e.target.value
								}),
								className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
								children: "Terms of Service URL"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "url",
								value: cfgDraft.termsUrl,
								onChange: (e) => setCfgDraft({
									...cfgDraft,
									termsUrl: e.target.value
								}),
								className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs text-white"
							})] })
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "flex justify-end pt-2",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "submit",
							disabled: savingSettings,
							className: "px-5 py-2.5 rounded-lg bg-[#FFC84A] hover:bg-[#f5bc38] text-[#0B0716] text-xs font-bold flex items-center gap-1.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Save, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: savingSettings ? "Saving..." : "Save Support Details" })]
						})
					})
				]
			})
		]
	});
};
// src/components/screens/AdminStoreTab.tsx
var DEFAULT_COLORS_BY_CATEGORY = {
	vip_frames: {
		primaryColor: "#FF8A00",
		secondaryColor: "#FFC84A",
		accentColor: "#FFE082",
		glowColor: "rgba(255, 160, 24, 0.75)",
		preset: "royal_flame"
	},
	special_entry: {
		primaryColor: "#F59E0B",
		secondaryColor: "#9333EA",
		accentColor: "#FEF08A",
		glowColor: "rgba(245, 158, 11, 0.78)",
		preset: "imperial_carpet"
	},
	custom_gift: {
		primaryColor: "#9333EA",
		secondaryColor: "#FFC84A",
		accentColor: "#F472B6",
		glowColor: "rgba(168, 85, 247, 0.8)",
		preset: "velvet_gift_box"
	},
	premium_assets: {
		primaryColor: "#A855F7",
		secondaryColor: "#EC4899",
		accentColor: "#F5D0FE",
		glowColor: "rgba(168, 85, 247, 0.82)",
		preset: "amethyst_prism"
	}
};
function createEmptyDraft(categoryId = "vip_frames") {
	const palette = DEFAULT_COLORS_BY_CATEGORY[categoryId];
	return {
		id: "",
		name: "",
		categoryId,
		priceCoins: 2500,
		description: "",
		imageUrl: "",
		animationUrl: "",
		animationPreset: palette.preset,
		primaryColor: palette.primaryColor,
		secondaryColor: palette.secondaryColor,
		accentColor: palette.accentColor,
		glowColor: palette.glowColor,
		badgeText: "",
		durationDays: 0,
		isFeatured: false,
		enabled: true,
		sortOrder: 10
	};
}
var AdminStoreTab = ({ onNotify, onError }) => {
	const [products, setProducts] = (0, import_react.useState)([]);
	const [filterCat, setFilterCat] = (0, import_react.useState)("all");
	const [editing, setEditing] = (0, import_react.useState)(null);
	const [saving, setSaving] = (0, import_react.useState)(false);
	const [uploadingField, setUploadingField] = (0, import_react.useState)(null);
	const [uploadPercent, setUploadPercent] = (0, import_react.useState)(0);
	const [confirmDeleteId, setConfirmDeleteId] = (0, import_react.useState)(null);
	const [seeding, setSeeding] = (0, import_react.useState)(false);
	(0, import_react.useEffect)(() => {
		const unsub = subscribeStoreProducts(setProducts, { includeDisabled: true });
		return () => unsub();
	}, []);
	const filteredProducts = (0, import_react.useMemo)(() => {
		if (filterCat === "all") return products;
		return products.filter((p) => p.categoryId === filterCat);
	}, [products, filterCat]);
	const handleUploadAsset = async (file, field) => {
		if (!editing) return;
		setUploadingField(field);
		setUploadPercent(0);
		try {
			if ((file.type || "").toLowerCase().startsWith("video/") || /\.(mp4|webm|mov|m4v|ogv|3gp|mkv)$/i.test(file.name || "")) {
				const assetId = `store_vid_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
				const uploaded = await uploadReelVideoAndThumbnail({
					reelId: assetId,
					videoFile: file,
					onProgress: (pct) => {
						setUploadPercent(Math.max(0, Math.min(100, Math.round(pct))));
					}
				});
				setUploadPercent(100);
				setEditing((prev) => prev ? {
					...prev,
					[field]: uploaded.videoUrl
				} : null);
				onNotify("Uploaded animated video asset!");
				return;
			}
			const dataUrl = await new Promise((resolve, reject) => {
				const reader = new FileReader();
				reader.onprogress = (ev) => {
					if (ev.lengthComputable && ev.total > 0) setUploadPercent(Math.min(20, Math.round(ev.loaded / ev.total * 20)));
				};
				reader.onload = () => resolve(String(reader.result || ""));
				reader.onerror = () => reject(/* @__PURE__ */ new Error("Failed to read file"));
				reader.readAsDataURL(file);
			});
			const res = await uploadMediaDataUrlWithProgress({
				dataUrl,
				filename: file.name,
				folder: "store_assets",
				onProgress: (pct) => {
					setUploadPercent(Math.min(100, Math.max(20, Math.round(20 + pct * .8))));
				}
			});
			if (res.ok && res.url) {
				setUploadPercent(100);
				setEditing((prev) => prev ? {
					...prev,
					[field]: res.url
				} : null);
				onNotify(`Uploaded ${field === "imageUrl" ? "product image" : "animation asset"}!`);
			} else if (file.size < 45e4) {
				setUploadPercent(100);
				setEditing((prev) => prev ? {
					...prev,
					[field]: dataUrl
				} : null);
				onNotify("Asset attached directly to product.");
			} else onError(res.error || "Upload failed. Try a smaller file or paste an HTTPS URL.");
		} catch (err) {
			onError(err instanceof Error ? err.message : "Asset upload failed.");
		} finally {
			setUploadingField(null);
			setUploadPercent(0);
		}
	};
	const handleSave = async () => {
		if (!editing) return;
		if (!editing.name.trim()) {
			onError("Product name is required.");
			return;
		}
		if (!editing.priceCoins || editing.priceCoins < 1) {
			onError("Coin price must be greater than 0.");
			return;
		}
		setSaving(true);
		const res = await adminSaveStoreProduct(editing);
		setSaving(false);
		if (!res.success) {
			onError(res.error || "Failed to save product.");
			return;
		}
		setEditing(null);
		onNotify(`Saved "${editing.name}" — Store updated live!`);
	};
	const handleQuickToggle = async (product, patch, label) => {
		const res = await adminSaveStoreProduct({
			...product,
			...patch
		});
		if (res.success) onNotify(`${product.name}: ${label}`);
		else onError(res.error || "Failed to update product.");
	};
	const handleDelete = async (productId, productName) => {
		const res = await adminDeleteStoreProduct(productId);
		setConfirmDeleteId(null);
		if (res.success) onNotify(`Deleted "${productName}" from Lenzo Store.`);
		else onError(res.error || "Failed to delete product.");
	};
	const handleSeedDefaults = async () => {
		setSeeding(true);
		const res = await adminSeedDefaultStoreCatalog();
		setSeeding(false);
		if (res.success) onNotify(`Synced ${res.count} official Lenzo Store products to Firestore!`);
		else onError(res.error || "Failed to seed catalog.");
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-4",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-center justify-between gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
					className: "text-xs font-black uppercase tracking-wider text-[#FFC84A]",
					children: [
						"Lenzo Store Catalog Manager (",
						products.length,
						" Products)"
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-[11px] text-[#B9AECF]",
					children: "Add, edit, price, enable/disable, or upload animated assets. Changes sync live to Store."
				})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						disabled: seeding,
						onClick: () => void handleSeedDefaults(),
						className: "px-3 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-[11px] font-bold text-purple-200 flex items-center gap-1.5 disabled:opacity-50",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Database, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: seeding ? "Syncing..." : "Sync Default Catalog" })]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setEditing(createEmptyDraft(filterCat === "all" ? "vip_frames" : filterCat)),
						className: "px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#FFC84A] to-[#F59E0B] text-[#090611] text-xs font-black flex items-center gap-1.5 shadow",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "w-3.5 h-3.5 stroke-[3]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Add Product" })]
					})]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					onClick: () => setFilterCat("all"),
					className: `px-3 py-1.5 rounded-lg text-[11px] font-extrabold shrink-0 ${filterCat === "all" ? "bg-purple-600 text-white" : "bg-white/[0.05] text-[#C5B9DE] hover:text-white"}`,
					children: [
						"All (",
						products.length,
						")"
					]
				}), DEFAULT_STORE_CATEGORIES.map((cat) => {
					const count = products.filter((p) => p.categoryId === cat.id).length;
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setFilterCat(cat.id),
						className: `px-3 py-1.5 rounded-lg text-[11px] font-extrabold shrink-0 ${filterCat === cat.id ? "bg-purple-600 text-white" : "bg-white/[0.05] text-[#C5B9DE] hover:text-white"}`,
						children: [
							cat.title,
							" (",
							count,
							")"
						]
					}, cat.id);
				})]
			}),
			editing && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-2xl border border-[#FFC84A]/45 bg-[#180A32] p-4 space-y-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center justify-between",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
						className: "text-xs font-black uppercase tracking-wider text-[#FFC84A]",
						children: editing.id ? `Edit Store Product (${editing.id})` : "Create New Store Product"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => setEditing(null),
						className: "w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-4 h-4" })
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "grid grid-cols-1 md:grid-cols-3 gap-4",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-2xl bg-[#0C041A] border border-purple-500/30 p-4 flex flex-col items-center justify-center text-center",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-[10px] font-black uppercase tracking-widest text-purple-300 mb-3",
								children: "Live Store Preview"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(StoreAssetPreview, {
								product: editing,
								size: "lg",
								isPlaying: true
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "mt-3 text-sm font-black text-white",
								children: editing.name || "Product Name"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "text-xs font-bold text-amber-300",
								children: [(editing.priceCoins || 0).toLocaleString(), " Coins"]
							})
						]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "text-[10px] font-bold text-[#B9AECF] uppercase block mb-1",
								children: "Product Name"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								value: editing.name,
								onChange: (e) => setEditing({
									...editing,
									name: e.target.value
								}),
								placeholder: "e.g. Royal Flame",
								className: "w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "text-[10px] font-bold text-[#B9AECF] uppercase block mb-1",
								children: "Store Category"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
								value: editing.categoryId,
								onChange: (e) => {
									const nextCat = e.target.value;
									const defaults = DEFAULT_COLORS_BY_CATEGORY[nextCat];
									setEditing({
										...editing,
										categoryId: nextCat,
										animationPreset: defaults.preset,
										primaryColor: defaults.primaryColor,
										secondaryColor: defaults.secondaryColor,
										accentColor: defaults.accentColor,
										glowColor: defaults.glowColor
									});
								},
								className: "w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white",
								children: DEFAULT_STORE_CATEGORIES.map((c) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: c.id,
									className: "bg-[#140A24]",
									children: c.title
								}, c.id))
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "text-[10px] font-bold text-[#B9AECF] uppercase block mb-1",
								children: "Coin Price"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "number",
								min: 1,
								value: editing.priceCoins,
								onChange: (e) => setEditing({
									...editing,
									priceCoins: Math.max(0, Number(e.target.value))
								}),
								className: "w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-amber-300 font-bold"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "text-[10px] font-bold text-[#B9AECF] uppercase block mb-1",
								children: "Animation Preset FX"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
								value: editing.animationPreset,
								onChange: (e) => setEditing({
									...editing,
									animationPreset: e.target.value
								}),
								className: "w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white",
								children: STORE_ANIMATION_PRESET_OPTIONS.map((opt) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: opt.value,
									className: "bg-[#140A24]",
									children: opt.label
								}, opt.value))
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "text-[10px] font-bold text-[#B9AECF] uppercase block mb-1",
								children: "Badge Label (Optional)"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								value: editing.badgeText || "",
								onChange: (e) => setEditing({
									...editing,
									badgeText: e.target.value
								}),
								placeholder: "POPULAR / HOT / ROYAL",
								className: "w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "text-[10px] font-bold text-[#B9AECF] uppercase block mb-1",
								children: "Sort Order"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "number",
								min: 0,
								value: editing.sortOrder,
								onChange: (e) => setEditing({
									...editing,
									sortOrder: Number(e.target.value) || 0
								}),
								className: "w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "text-[10px] font-bold text-[#B9AECF] uppercase block mb-1",
									children: "Custom Image URL (Optional)"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex gap-1.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										value: editing.imageUrl || "",
										onChange: (e) => setEditing({
											...editing,
											imageUrl: e.target.value
										}),
										placeholder: "https://... or upload",
										className: "flex-1 min-w-0 px-2.5 py-2 rounded-xl bg-black/40 border border-white/15 text-white"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
										className: "px-2.5 py-2 rounded-xl bg-purple-600/35 hover:bg-purple-600/55 border border-purple-400/40 text-white cursor-pointer flex items-center gap-1 shrink-0",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Upload, { className: "w-3.5 h-3.5" }),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "font-mono tabular-nums",
												children: uploadingField === "imageUrl" ? `${uploadPercent}%` : "Up"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												type: "file",
												accept: "image/*",
												disabled: uploadingField !== null,
												className: "hidden",
												onChange: (e) => {
													const file = e.target.files?.[0];
													if (file) handleUploadAsset(file, "imageUrl");
												}
											})
										]
									})]
								}),
								uploadingField === "imageUrl" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									role: "progressbar",
									"aria-valuenow": uploadPercent,
									"aria-valuemin": 0,
									"aria-valuemax": 100,
									className: "mt-1.5 w-full h-1.5 rounded-full bg-white/10 overflow-hidden",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "h-full w-full origin-left bg-[#FA26A0] transition-transform duration-150",
										style: { transform: `scaleX(${Math.max(.02, uploadPercent / 100)})` }
									})
								})
							] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "text-[10px] font-bold text-[#B9AECF] uppercase block mb-1",
									children: "Animation Asset URL (GIF/WebM/MP4)"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex gap-1.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										value: editing.animationUrl || "",
										onChange: (e) => setEditing({
											...editing,
											animationUrl: e.target.value
										}),
										placeholder: "https://... or upload",
										className: "flex-1 min-w-0 px-2.5 py-2 rounded-xl bg-black/40 border border-white/15 text-white"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
										className: "px-2.5 py-2 rounded-xl bg-purple-600/35 hover:bg-purple-600/55 border border-purple-400/40 text-white cursor-pointer flex items-center gap-1 shrink-0",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Upload, { className: "w-3.5 h-3.5" }),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "font-mono tabular-nums",
												children: uploadingField === "animationUrl" ? `${uploadPercent}%` : "Up"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												type: "file",
												accept: "image/gif,image/webp,video/mp4,video/webm",
												disabled: uploadingField !== null,
												className: "hidden",
												onChange: (e) => {
													const file = e.target.files?.[0];
													if (file) handleUploadAsset(file, "animationUrl");
												}
											})
										]
									})]
								}),
								uploadingField === "animationUrl" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									role: "progressbar",
									"aria-valuenow": uploadPercent,
									"aria-valuemin": 0,
									"aria-valuemax": 100,
									className: "mt-1.5 w-full h-1.5 rounded-full bg-white/10 overflow-hidden",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "h-full w-full origin-left bg-[#FA26A0] transition-transform duration-150",
										style: { transform: `scaleX(${Math.max(.02, uploadPercent / 100)})` }
									})
								})
							] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "sm:col-span-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "text-[10px] font-bold text-[#B9AECF] uppercase block mb-1",
									children: "Description"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
									rows: 2,
									value: editing.description,
									onChange: (e) => setEditing({
										...editing,
										description: e.target.value
									}),
									placeholder: "Describe the luxury visual effect and animation...",
									className: "w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white resize-none"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-4",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
										className: "flex items-center gap-2 cursor-pointer text-xs font-bold text-white",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "checkbox",
											checked: editing.enabled,
											onChange: (e) => setEditing({
												...editing,
												enabled: e.target.checked
											}),
											className: "accent-emerald-400 w-4 h-4"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Enabled in Store" })]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
										className: "flex items-center gap-2 cursor-pointer text-xs font-bold text-amber-200",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "checkbox",
											checked: editing.isFeatured,
											onChange: (e) => setEditing({
												...editing,
												isFeatured: e.target.checked
											}),
											className: "accent-amber-400 w-4 h-4"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Featured Product" })]
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => setEditing(null),
										className: "px-3.5 py-2 rounded-xl bg-white/10 text-xs font-bold text-white",
										children: "Cancel"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										disabled: saving,
										onClick: () => void handleSave(),
										className: "px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#07140E] text-xs font-black flex items-center gap-1.5 disabled:opacity-50",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Save, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: saving ? "Saving..." : "Save Product" })]
									})]
								})]
							})
						]
					})]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "grid grid-cols-1 sm:grid-cols-2 gap-3",
				children: filteredProducts.map((prod) => {
					const catTitle = DEFAULT_STORE_CATEGORIES.find((c) => c.id === prod.categoryId)?.title || prod.categoryId;
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: `p-3.5 rounded-2xl border flex items-center gap-3 transition-all ${prod.enabled ? "bg-white/[0.04] border-white/10" : "bg-white/[0.02] border-rose-500/25 opacity-65"}`,
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(StoreAssetPreview, {
								product: prod,
								size: "sm",
								isPlaying: false
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex-1 min-w-0",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-1.5 flex-wrap",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-purple-500/25 text-purple-200",
												children: catTitle
											}),
											prod.isFeatured && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
												className: "text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-400/25 text-amber-200 flex items-center gap-0.5",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Star, { className: "w-2.5 h-2.5 fill-current" }), "Featured"]
											}),
											!prod.enabled && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-200",
												children: "Disabled"
											})
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "mt-1 text-sm font-black text-white truncate",
										children: prod.name
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "text-xs font-extrabold text-amber-300 tabular-nums",
										children: [prod.priceCoins.toLocaleString(), " Coins"]
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "flex flex-col gap-1.5 shrink-0",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-1",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											title: prod.isFeatured ? "Unmark Featured" : "Mark Featured",
											onClick: () => void handleQuickToggle(prod, { isFeatured: !prod.isFeatured }, prod.isFeatured ? "Removed featured badge" : "Marked as Featured"),
											className: `p-1.5 rounded-lg border ${prod.isFeatured ? "bg-amber-400/25 border-amber-300/50 text-amber-200" : "bg-white/5 border-white/10 text-[#B9AECF] hover:text-white"}`,
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, { className: "w-3.5 h-3.5" })
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											title: prod.enabled ? "Disable Product" : "Enable Product",
											onClick: () => void handleQuickToggle(prod, { enabled: !prod.enabled }, prod.enabled ? "Disabled in Store" : "Enabled in Store"),
											className: `p-1.5 rounded-lg border ${prod.enabled ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-300" : "bg-rose-500/20 border-rose-400/40 text-rose-300"}`,
											children: prod.enabled ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Eye, { className: "w-3.5 h-3.5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(EyeOff, { className: "w-3.5 h-3.5" })
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											title: "Edit Product",
											onClick: () => setEditing({ ...prod }),
											className: "p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PenLine, { className: "w-3.5 h-3.5" })
										}),
										confirmDeleteId === prod.id ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											title: "Confirm Delete",
											onClick: () => void handleDelete(prod.id, prod.name),
											className: "px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-black flex items-center gap-0.5",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "w-3 h-3" }), "Del"]
										}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											title: "Delete Product",
											onClick: () => setConfirmDeleteId(prod.id),
											className: "p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "w-3.5 h-3.5" })
										})
									]
								})
							})
						]
					}, prod.id);
				})
			})
		]
	});
};
// src/components/admin/AdminStoreAndProgressionSection.tsx
var AdminStoreAndProgressionSection = ({ onNotify, onError }) => {
	const [subTab, setSubTab] = (0, import_react.useState)("store");
	const [weights, setWeights] = (0, import_react.useState)({
		giftValueWeight: 1,
		uniqueViewerWeight: 2,
		engagementWeight: 1,
		activeLiveBoost: 150
	});
	const [savingWeights, setSavingWeights] = (0, import_react.useState)(false);
	(0, import_react.useEffect)(() => {
		if (subTab !== "rankings") return;
		liveAndRoomService.fetchAdminRankingConfig().then((cfg) => {
			if (cfg) setWeights(cfg);
		});
	}, [subTab]);
	const handleSaveWeights = async (e) => {
		e.preventDefault();
		setSavingWeights(true);
		try {
			const updated = await liveAndRoomService.updateRankingConfig(weights);
			setWeights(updated);
			onNotify("Broadcaster ranking weights saved and broadcast live.");
		} catch (err) {
			onError(err?.message || "Failed to update ranking weights.");
		} finally {
			setSavingWeights(false);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-5",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "inline-flex rounded-lg bg-[#0B0716] border border-[#261E40] p-0.5",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setSubTab("store"),
						className: `px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${subTab === "store" ? "bg-[#FFC84A] text-[#0B0716]" : "text-[#A59BC4] hover:text-white"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShoppingBag, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Lenzo Party Store" })]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setSubTab("levels"),
						className: `px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${subTab === "levels" ? "bg-[#FFC84A] text-[#0B0716]" : "text-[#A59BC4] hover:text-white"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Layers, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Levels 0–100 & VIP" })]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setSubTab("rankings"),
						className: `px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${subTab === "rankings" ? "bg-[#FFC84A] text-[#0B0716]" : "text-[#A59BC4] hover:text-white"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Award, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Ranking Weights" })]
					})
				]
			}),
			subTab === "store" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AdminStoreTab, {
				onNotify,
				onError
			}),
			subTab === "levels" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl bg-[#130E24] border border-[#261E40] p-4 space-y-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-center justify-between gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
						className: "text-sm font-bold text-white",
						children: "100-Level & VIP / Super VIP Matrix"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-xs text-[#988DB9]",
						children: "Reference thresholds across all 101 progression levels (0 to 2,000,000,000 qualifying coins)."
					})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(VipTierBadge, {
							tier: 12,
							size: "xs"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SuperVipTierBadge, {
							tier: 6,
							size: "xs"
						})]
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "overflow-x-auto max-h-[520px] overflow-y-auto border border-[#241C3C] rounded-lg",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
						className: "w-full text-left border-collapse text-xs",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", {
							className: "sticky top-0 bg-[#0B0716]",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
								className: "border-b border-[#241C3C] text-[11px] text-[#8E83B0] uppercase",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "py-2 px-3",
										children: "Level"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "py-2 px-3",
										children: "Tier"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "py-2 px-3 text-right",
										children: "Cumulative Coins"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "py-2 px-3 text-right",
										children: "VIP / SVIP"
									})
								]
							})
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", {
							className: "divide-y divide-[#211A36]",
							children: ALL_100_LEVELS.map((lv) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
								className: "hover:bg-white/[0.02]",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "py-2 px-3",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center gap-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LevelEmblemBadge, {
												level: lv.level,
												size: "xs"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LevelBadge, {
												level: lv.level,
												size: "xs"
											})]
										})
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "py-2 px-3 text-[#C5B9DE] font-medium",
										children: lv.tierName
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "py-2 px-3 text-right font-mono tabular-nums text-[#FFC84A]",
										children: lv.cumulativeCoins.toLocaleString()
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
										className: "py-2 px-3 text-right font-mono text-[11px] text-[#988DB9]",
										children: [lv.vipUnlockTier ? `VIP ${lv.vipUnlockTier}` : "—", lv.superVipUnlockTier ? ` · SVIP ${lv.superVipUnlockTier}` : ""]
									})
								]
							}, lv.level))
						})]
					})
				})]
			}),
			subTab === "rankings" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
				onSubmit: handleSaveWeights,
				className: "p-5 rounded-xl bg-[#130E24] border border-[#261E40] space-y-4 max-w-xl",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
						className: "text-sm font-bold text-white",
						children: "Broadcaster Ranking Algorithm Weights"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "text-xs text-[#988DB9] mt-0.5",
						children: [
							"Enforced server-side via ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
								className: "font-mono text-[#FFC84A]",
								children: "PUT /api/admin/ranking-config"
							}),
							"."
						]
					})] }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 sm:grid-cols-2 gap-4",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
								children: "Gift Value Weight"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "number",
								step: "0.1",
								min: 0,
								value: weights.giftValueWeight,
								onChange: (e) => setWeights({
									...weights,
									giftValueWeight: Number(e.target.value)
								}),
								className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs font-mono text-white"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
								children: "Unique Viewer Weight"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "number",
								step: "0.1",
								min: 0,
								value: weights.uniqueViewerWeight,
								onChange: (e) => setWeights({
									...weights,
									uniqueViewerWeight: Number(e.target.value)
								}),
								className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs font-mono text-white"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
								children: "Engagement Weight"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "number",
								step: "0.1",
								min: 0,
								value: weights.engagementWeight,
								onChange: (e) => setWeights({
									...weights,
									engagementWeight: Number(e.target.value)
								}),
								className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs font-mono text-white"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] font-semibold text-[#A59BC4] mb-1",
								children: "Active Live Boost"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "number",
								min: 0,
								value: weights.activeLiveBoost,
								onChange: (e) => setWeights({
									...weights,
									activeLiveBoost: Number(e.target.value)
								}),
								className: "w-full px-3 py-2 rounded-lg bg-[#0B0716] border border-[#2B2248] text-xs font-mono text-white"
							})] })
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "flex justify-end",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "submit",
							disabled: savingWeights,
							className: "px-4 py-2 rounded-lg bg-[#FFC84A] hover:bg-[#f5bc38] text-[#0B0716] text-xs font-bold flex items-center gap-1.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Save, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: savingWeights ? "Saving..." : "Save Ranking Weights" })]
						})
					})
				]
			})
		]
	});
};
// src/components/admin/SuperAdminPanel.tsx
var NAV_ITEMS = [
	{
		id: "overview",
		label: "Dashboard Overview",
		description: "Live platform metrics & growth trends",
		icon: LayoutDashboard
	},
	{
		id: "users",
		label: "User Management",
		description: "Accounts, status, coins & history",
		icon: Users
	},
	{
		id: "rooms",
		label: "Live Rooms & Streams",
		description: "Real-time audio/video monitoring",
		icon: Radio
	},
	{
		id: "coins_gifts",
		label: "Gift Management & Coins",
		description: "Gifts, categories, thumbnails, animations & economy",
		icon: Gift
	},
	{
		id: "agencies",
		label: "Agencies & Hosts",
		description: "Agencies, hosts & settlements",
		icon: Building2
	},
	{
		id: "moderation",
		label: "Reports & Moderation",
		description: "Complaints, audit log & bans",
		icon: Flag
	},
	{
		id: "settings",
		label: "App Settings",
		description: "Announcements, banners & config",
		icon: Settings
	},
	{
		id: "store_progression",
		label: "Store & Rankings",
		description: "Store items, VIP & rankings",
		icon: ShoppingBag
	}
];
var SuperAdminPanel = ({ isOpen, onClose, currentUserEmail }) => {
	const [activeSection, setActiveSection] = (0, import_react.useState)("overview");
	const [mobileMenuOpen, setMobileMenuOpen] = (0, import_react.useState)(false);
	const [statusMsg, setStatusMsg] = (0, import_react.useState)(null);
	const [errorMsg, setErrorMsg] = (0, import_react.useState)(null);
	const [backendAuthState, setBackendAuthState] = (0, import_react.useState)("checking");
	const [loading, setLoading] = (0, import_react.useState)(true);
	const [users, setUsers] = (0, import_react.useState)([]);
	const [firestoreRooms, setFirestoreRooms] = (0, import_react.useState)([]);
	const [firestoreStreams, setFirestoreStreams] = (0, import_react.useState)([]);
	const [backendLive, setBackendLive] = (0, import_react.useState)(null);
	const [giftTxs, setGiftTxs] = (0, import_react.useState)([]);
	const [coinPurchases, setCoinPurchases] = (0, import_react.useState)([]);
	const [agencies, setAgencies] = (0, import_react.useState)([]);
	const [reports, setReports] = (0, import_react.useState)([]);
	const [auditLogs, setAuditLogs] = (0, import_react.useState)([]);
	const [giftOverrides, setGiftOverrides] = (0, import_react.useState)([]);
	const [giftCategories, setGiftCategories] = (0, import_react.useState)([]);
	const [appSettings, setAppSettings] = (0, import_react.useState)(DEFAULT_APP_SETTINGS);
	const [announcements, setAnnouncements] = (0, import_react.useState)([]);
	const [banners, setBanners] = (0, import_react.useState)([]);
	const [refreshingLive, setRefreshingLive] = (0, import_react.useState)(false);
	const [liveAuthUser, setLiveAuthUser] = (0, import_react.useState)(() => auth.currentUser);
	(0, import_react.useEffect)(() => {
		const unsub = onAuthStateChanged(auth, (u) => {
			setLiveAuthUser(u);
		});
		return () => unsub();
	}, []);
	const activeEmail = (getFirebaseUserEmail(liveAuthUser) || currentUserEmail || "").trim().toLowerCase();
	const isAuthorized = Boolean(liveAuthUser && isAuthorizedAdminEmail(activeEmail));
	const isSessionWriteReady = Boolean(liveAuthUser && isVerifiedAdminSession());
	const notify = (0, import_react.useCallback)((msg) => {
		setErrorMsg(null);
		setStatusMsg(msg);
		setTimeout(() => setStatusMsg((prev) => prev === msg ? null : prev), 4e3);
	}, []);
	const reportError = (0, import_react.useCallback)((msg) => {
		setErrorMsg(msg);
		setTimeout(() => setErrorMsg((prev) => prev === msg ? null : prev), 6e3);
	}, []);
	const refreshBackendLive = (0, import_react.useCallback)(async () => {
		if (!isAuthorized) return;
		setRefreshingLive(true);
		try {
			const overview = await fetchBackendLiveOverview();
			if (overview) setBackendLive(overview);
		} finally {
			setRefreshingLive(false);
		}
	}, [isAuthorized]);
	(0, import_react.useEffect)(() => {
		if (!isOpen || !isAuthorized) {
			setBackendAuthState("denied");
			return;
		}
		let cancelled = false;
		setLoading(true);
		setBackendAuthState("checking");
		verifySuperAdminBackendAccess().then((res) => {
			if (cancelled) return;
			if (res.authorized) setBackendAuthState("verified");
			else {
				setBackendAuthState("denied");
				if (res.error) reportError(res.error);
			}
		});
		refreshBackendLive();
		const livePollTimer = window.setInterval(() => {
			refreshBackendLive();
		}, 2e4);
		const unsubUsers = subscribeAllUsersForAdmin((list) => {
			setUsers(list);
			setLoading(false);
		}, (err) => {
			setLoading(false);
			reportError(err);
		});
		const unsubRooms = subscribeActivePartyRoomsForAdmin((list) => setFirestoreRooms(list));
		const unsubStreams = subscribeActiveLiveStreamsForAdmin((list) => setFirestoreStreams(list));
		const unsubGifts = subscribeGiftTransactions((list) => setGiftTxs(list));
		const unsubPurchases = subscribeCoinPurchases((list) => setCoinPurchases(list));
		const unsubAgencies = subscribeAllAgenciesForAdmin((list) => setAgencies(list));
		const unsubReports = subscribeReportsForAdmin((list) => setReports(list));
		const unsubAudit = subscribeAdminAuditLogs((list) => setAuditLogs(list));
		const unsubGiftCatalog = subscribeGiftCatalogOverrides((list) => setGiftOverrides(list));
		const unsubGiftCategories = subscribeGiftCategories((list) => setGiftCategories(list));
		const unsubSettings = subscribeAppSettings((cfg) => setAppSettings(cfg));
		const unsubAnnouncements = subscribeAllAnnouncementsForAdmin((list) => setAnnouncements(list));
		const unsubBanners = subscribeAllAppBannersForAdmin((list) => setBanners(list));
		return () => {
			cancelled = true;
			window.clearInterval(livePollTimer);
			unsubUsers();
			unsubRooms();
			unsubStreams();
			unsubGifts();
			unsubPurchases();
			unsubAgencies();
			unsubReports();
			unsubAudit();
			unsubGiftCatalog();
			unsubGiftCategories();
			unsubSettings();
			unsubAnnouncements();
			unsubBanners();
		};
	}, [
		isOpen,
		isAuthorized,
		refreshBackendLive,
		reportError
	]);
	const mergedActiveRooms = (0, import_react.useMemo)(() => {
		const map = /* @__PURE__ */ new Map();
		firestoreRooms.forEach((r) => map.set(r.id, r));
		(backendLive?.activePartyRooms || []).forEach((srv) => {
			const existing = map.get(srv.id);
			map.set(srv.id, {
				...existing || srv,
				...srv,
				participantsCount: Math.max(srv.participantsCount, existing?.participantsCount || 0),
				occupiedSeats: Math.max(srv.occupiedSeats, existing?.occupiedSeats || 0),
				source: existing ? "merged" : "server_live"
			});
		});
		return Array.from(map.values()).sort((a, b) => b.participantsCount - a.participantsCount);
	}, [firestoreRooms, backendLive]);
	const mergedActiveStreams = (0, import_react.useMemo)(() => {
		const map = /* @__PURE__ */ new Map();
		firestoreStreams.forEach((s) => map.set(s.id, s));
		(backendLive?.activeLiveStreams || []).forEach((srv) => {
			const existing = map.get(srv.id);
			map.set(srv.id, {
				...existing || srv,
				...srv,
				viewersCount: Math.max(srv.viewersCount, existing?.viewersCount || 0),
				source: existing ? "merged" : "server_live"
			});
		});
		return Array.from(map.values()).sort((a, b) => b.viewersCount - a.viewersCount);
	}, [firestoreStreams, backendLive]);
	const openReportsCount = (0, import_react.useMemo)(() => reports.filter((r) => r.status === "open" || r.status === "reviewing").length, [reports]);
	if (!isOpen) return null;
	const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeSection) || NAV_ITEMS[0];
	const handleSelectNav = (id) => {
		setActiveSection(id);
		setMobileMenuOpen(false);
	};
	if (!isAuthorized) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "fixed inset-0 z-[100] bg-[#090612] flex items-center justify-center p-6",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "max-w-md w-full rounded-2xl bg-[#130E24] border border-rose-500/40 p-7 text-center space-y-4",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "w-12 h-12 mx-auto rounded-xl bg-rose-500/15 border border-rose-500/35 flex items-center justify-center",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Shield, { className: "w-6 h-6 text-rose-400" })
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
					className: "text-base font-bold text-white",
					children: "Super Admin Access Denied"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-xs text-[#A59BC4] leading-relaxed",
					children: "This panel is strictly restricted to the verified LenzoPartyLive Super Admin account. Unauthorized access attempts are blocked at both the server and database layers."
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: onClose,
					className: "w-full py-2.5 rounded-lg bg-[#FFC84A] text-[#0B0716] text-xs font-bold",
					children: "Return to LenzoPartyLive"
				})
			]
		})
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "fixed inset-0 z-[100] bg-[#090612] text-white flex overflow-hidden",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", {
				className: "hidden lg:flex w-64 shrink-0 flex-col bg-[#0D091A] border-r border-[#221A3A]",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "h-16 px-4 border-b border-[#221A3A] flex items-center gap-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "w-9 h-9 rounded-xl bg-gradient-to-br from-[#FFC84A] to-[#D97706] text-[#090612] flex items-center justify-center shrink-0",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Shield, { className: "w-5 h-5" })
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "min-w-0",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-sm font-bold text-white tracking-tight truncate",
								children: "LenzoPartyLive"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[11px] font-medium text-[#FFC84A] truncate",
								children: "Super Admin Panel"
							})]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("nav", {
						className: "flex-1 overflow-y-auto p-3 space-y-1",
						children: NAV_ITEMS.map((item) => {
							const Icon = item.icon;
							const active = activeSection === item.id;
							const badgeCount = item.id === "rooms" ? mergedActiveRooms.length + mergedActiveStreams.length : item.id === "moderation" ? openReportsCount : 0;
							return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => handleSelectNav(item.id),
								className: `w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-left transition-colors ${active ? "bg-[#FFC84A] text-[#0B0716] font-bold" : "text-[#B4A9D1] hover:bg-white/[0.05] hover:text-white font-medium"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "flex items-center gap-2.5 min-w-0",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { className: "w-4 h-4 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-xs truncate",
										children: item.label
									})]
								}), badgeCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: `text-[10px] font-mono tabular-nums font-bold px-1.5 py-0.5 rounded ${active ? "bg-[#0B0716]/15 text-[#0B0716]" : "bg-white/10 text-white"}`,
									children: badgeCount
								})]
							}, item.id);
						})
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "p-3.5 border-t border-[#221A3A] space-y-2.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "px-2.5 py-2 rounded-lg bg-[#130E24] border border-[#261E40]",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[10px] uppercase tracking-wider text-[#8E83B0]",
									children: "Verified Super Admin"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[11px] font-mono text-[#FFC84A] truncate mt-0.5",
									title: activeEmail,
									children: activeEmail
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[10px] mt-1 font-medium text-emerald-400",
									children: backendAuthState === "verified" ? "Server & Firestore Verified" : backendAuthState === "checking" ? "Verifying token..." : "Verify Email Required"
								})
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: onClose,
							className: "w-full py-2 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-colors",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ArrowLeft, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Back to App" })]
						})]
					})
				]
			}),
			mobileMenuOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-[110] lg:hidden bg-black/70 backdrop-blur-xs flex",
				onClick: () => setMobileMenuOpen(false),
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-72 max-w-[85vw] h-full bg-[#0D091A] border-r border-[#241C3C] flex flex-col",
					onClick: (e) => e.stopPropagation(),
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "h-14 px-4 border-b border-[#221A3A] flex items-center justify-between",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-2.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "w-8 h-8 rounded-lg bg-[#FFC84A] text-[#090612] flex items-center justify-center",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Shield, { className: "w-4 h-4" })
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-sm font-bold text-white",
									children: "Super Admin"
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setMobileMenuOpen(false),
								className: "p-1.5 rounded-lg text-[#A59BC4] hover:text-white",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-5 h-5" })
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("nav", {
							className: "flex-1 overflow-y-auto p-3 space-y-1",
							children: NAV_ITEMS.map((item) => {
								const Icon = item.icon;
								const active = activeSection === item.id;
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: () => handleSelectNav(item.id),
									className: `w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left text-xs ${active ? "bg-[#FFC84A] text-[#0B0716] font-bold" : "text-[#B4A9D1] hover:bg-white/[0.05] hover:text-white font-medium"}`,
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { className: "w-4 h-4 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "truncate",
										children: item.label
									})]
								}, item.id);
							})
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "p-3 border-t border-[#221A3A]",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[11px] font-mono text-[#FFC84A] truncate mb-2",
								children: activeEmail
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: onClose,
								className: "w-full py-2 rounded-lg bg-white/10 text-xs font-semibold text-white flex items-center justify-center gap-1.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ArrowLeft, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Back to App" })]
							})]
						})
					]
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex-1 flex flex-col min-w-0 overflow-hidden",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
					className: "h-14 sm:h-16 px-4 sm:px-6 bg-[#0D091A] border-b border-[#221A3A] flex items-center justify-between gap-3 shrink-0",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-3 min-w-0",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => setMobileMenuOpen(true),
							className: "lg:hidden p-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-white shrink-0",
							"aria-label": "Open navigation menu",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Menu, { className: "w-4 h-4" })
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "min-w-0",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-1.5 text-xs text-[#8E83B0]",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "hidden sm:inline",
										children: "Super Admin"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "hidden sm:inline",
										children: "/"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-white font-bold text-sm truncate",
										children: activeNavMeta.label
									})
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "hidden sm:block text-[11px] text-[#8E83B0] truncate",
								children: activeNavMeta.description
							})]
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-2 shrink-0",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => void refreshBackendLive(),
							disabled: refreshingLive,
							className: "px-3 py-1.5 rounded-lg bg-[#16102A] border border-[#282046] hover:border-[#FFC84A]/50 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: `w-3.5 h-3.5 ${refreshingLive ? "animate-spin" : ""}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "hidden sm:inline",
								children: "Refresh Live"
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: onClose,
							className: "px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white whitespace-nowrap shrink-0",
							children: "Exit Admin"
						})]
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", {
					className: "flex-1 overflow-y-auto p-4 sm:p-6",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "max-w-7xl mx-auto space-y-4",
						children: [
							!isSessionWriteReady && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "px-4 py-3 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs flex items-center gap-2.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleAlert, { className: "w-4 h-4 shrink-0 text-amber-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
									"Your Super Admin email (",
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-mono",
										children: activeEmail || "malikyaqobniazgudara@gmail.com"
									}),
									") is not yet marked verified in Firebase Authentication. Sign in with Google or Email & Password to unlock live Firestore & backend admin writes."
								] })]
							}),
							statusMsg && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "px-4 py-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs font-semibold flex items-center gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "w-4 h-4 shrink-0 text-emerald-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: statusMsg })]
							}),
							errorMsg && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "px-4 py-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-semibold flex items-center gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleAlert, { className: "w-4 h-4 shrink-0 text-rose-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: errorMsg })]
							}),
							activeSection === "overview" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AdminOverviewSection, {
								users,
								activeRooms: mergedActiveRooms,
								activeStreams: mergedActiveStreams,
								giftTxs,
								coinPurchases,
								agencies,
								reports,
								auditLogs,
								backendLive,
								loading,
								onNavigate: setActiveSection
							}),
							activeSection === "users" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AdminUsersAndActivitySection, {
								users,
								onNotify: notify,
								onError: reportError
							}),
							activeSection === "rooms" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AdminLiveRoomsSection, {
								activeRooms: mergedActiveRooms,
								activeStreams: mergedActiveStreams,
								reports,
								onRefreshBackend: () => void refreshBackendLive(),
								onNotify: notify,
								onError: reportError
							}),
							activeSection === "coins_gifts" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AdminGiftsAndCoinsSection, {
								giftOverrides,
								giftCategories,
								giftTxs,
								onNotify: notify,
								onError: reportError
							}),
							activeSection === "agencies" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AdminAgenciesAndHostsSection, {
								onNotify: notify,
								onError: reportError
							}),
							activeSection === "moderation" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AdminModerationSection, {
								reports,
								auditLogs,
								onNotify: notify,
								onError: reportError
							}),
							activeSection === "settings" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AdminSettingsSection, {
								settings: appSettings,
								announcements,
								banners,
								onNotify: notify,
								onError: reportError
							}),
							activeSection === "store_progression" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AdminStoreAndProgressionSection, {
								onNotify: notify,
								onError: reportError
							})
						]
					})
				})]
			})
		]
	});
};
// src/components/screens/AdminProgressionModal.tsx
/**
* Unified Super Admin Panel entry wrapper preserving all existing admin triggers
* across HomeScreen, ProfileScreen, SettingsScreen, and LevelAndVIPModal.
*/
var AdminProgressionModal = ({ isOpen, onClose, currentUserEmail }) => {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SuperAdminPanel, {
		isOpen,
		onClose,
		currentUserEmail
	});
};
export { AdminProgressionModal };
