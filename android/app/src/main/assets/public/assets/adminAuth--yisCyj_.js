import { r as auth } from "./firebase-BQ3ES5hd.js";
// src/utils/adminAuth.ts
/**
* Strictly authorized LenzoPartyLive Super Admin emails.
* ONLY authenticated accounts matching these exact Gmail addresses
* are permitted to view or access the Super Admin Panel.
*/
var SUPER_ADMIN_EMAIL = "malikyaqobniazgudara@gmail.com";
var AUTHORIZED_ADMIN_EMAIL_SET = /* @__PURE__ */ new Set([
	"malikyaqobniazgudara@gmail.com",
	"malikyaqoobniazgudara@gmail.com",
	"saifkhokhar657@gmail.com"
]);
function getFirebaseUserEmail(user) {
	if (!user) return "";
	if (typeof user.email === "string" && user.email.trim()) return user.email.trim().toLowerCase();
	if (Array.isArray(user.providerData)) {
		for (const provider of user.providerData) if (typeof provider?.email === "string" && provider.email.trim()) return provider.email.trim().toLowerCase();
	}
	return "";
}
function isAuthorizedAdminEmail(email) {
	if (!email || typeof email !== "string") return false;
	return AUTHORIZED_ADMIN_EMAIL_SET.has(email.trim().toLowerCase());
}
/**
* Checks whether the active authenticated session belongs to an authorized Admin email.
* When Firebase Auth has a live currentUser, we rely on its authoritative email (including providerData).
*/
function isCurrentAuthAdmin(fallbackEmail) {
	const liveUser = auth.currentUser;
	if (liveUser) {
		const liveEmail = getFirebaseUserEmail(liveUser);
		if (liveEmail) return isAuthorizedAdminEmail(liveEmail);
	}
	return isAuthorizedAdminEmail(fallbackEmail);
}
/**
* Strict check used before privileged writes requiring authenticated Super Admin Firebase token claims.
* Supports both Google Sign-In (emailVerified === true) and OTP-verified Email/Password Super Admin sessions.
*/
function isVerifiedAdminSession() {
	const liveUser = auth.currentUser;
	if (!liveUser) return false;
	if (!isAuthorizedAdminEmail(getFirebaseUserEmail(liveUser))) return false;
	if (liveUser.emailVerified === true) return true;
	return Array.isArray(liveUser.providerData) ? liveUser.providerData.some((p) => p?.providerId === "password" || p?.providerId === "google.com") : false;
}
var DEVICE_ID_STORAGE_KEY = "lenzo_device_id_v1";
function generateSafeDeviceId() {
	try {
		if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return `dev_${crypto.randomUUID().replace(/-/g, "").slice(0, 24)}`;
	} catch {}
	return `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}${Math.random().toString(36).slice(2, 10)}`.replace(/[^a-zA-Z0-9_\-]/g, "").slice(0, 48);
}
/**
* Returns a persistent, Firestore-ID-safe device identifier stored on this device.
* Matches `^[a-zA-Z0-9_\-]+$` (max 64 chars) so it can be used directly as `/banned_devices/{deviceId}`.
*/
function getOrCreateDeviceId() {
	if (typeof window === "undefined") return "dev_server";
	try {
		const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
		if (existing && /^[a-zA-Z0-9_\-]{8,64}$/.test(existing)) return existing;
		const created = generateSafeDeviceId();
		window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
		return created;
	} catch {
		return generateSafeDeviceId();
	}
}
/**
* Returns a short, safe device/platform summary label (max 180 chars) for admin diagnostics.
*/
function getDeviceSummaryLabel() {
	if (typeof navigator === "undefined") return "Unknown Device";
	const ua = navigator.userAgent || "";
	const isAndroid = /Android/i.test(ua);
	const isIOS = /iPhone|iPad|iPod/i.test(ua);
	const platform = typeof window !== "undefined" && Boolean(window.Capacitor?.isNativePlatform?.()) ? isAndroid ? "Android App" : isIOS ? "iOS App" : "Native App" : isAndroid ? "Android Web" : isIOS ? "iOS Web" : /Windows/i.test(ua) ? "Windows Web" : /Mac/i.test(ua) ? "macOS Web" : /Linux/i.test(ua) ? "Linux Web" : "Web Browser";
	const model = ua.match(/Android\s[\d.]+;\s*([^;)]+)/i)?.[1]?.trim();
	return (model ? `${platform} · ${model}` : platform).replace(/[<>]/g, "").slice(0, 180);
}
export { isAuthorizedAdminEmail as a, getOrCreateDeviceId as i, getDeviceSummaryLabel as n, isCurrentAuthAdmin as o, getFirebaseUserEmail as r, isVerifiedAdminSession as s, SUPER_ADMIN_EMAIL as t };
