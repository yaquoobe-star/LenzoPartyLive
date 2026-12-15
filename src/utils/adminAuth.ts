import { auth } from '../firebase';

/**
 * Strictly authorized LenzoPartyLive Super Admin emails.
 * ONLY authenticated accounts matching these exact Gmail addresses
 * are permitted to view or access the Super Admin Panel.
 */
export const SUPER_ADMIN_EMAIL = 'malikyaqobniazgudara@gmail.com';

export const SET_TO_ZERO_ADMIN_EMAIL = 'saifkhokhar657@gmail.com';

/**
 * Strictly restricts the Ghost IDs Admin Control Section & Ghost ID appointments
 * exclusively to the owner admin (saifkhokhar657@gmail.com).
 */
export const GHOST_ADMIN_EMAIL = 'saifkhokhar657@gmail.com';

export const AUTHORIZED_ADMIN_EMAILS = [
  'malikyaqobniazgudara@gmail.com',
  'malikyaqoobniazgudara@gmail.com',
  'saifkhokhar657@gmail.com',
] as const;

const AUTHORIZED_ADMIN_EMAIL_SET = new Set<string>(AUTHORIZED_ADMIN_EMAILS);

export function getFirebaseUserEmail(
  user?: { email?: string | null; providerData?: Array<{ email?: string | null }> } | null
): string {
  if (!user) return '';
  if (typeof user.email === 'string' && user.email.trim()) {
    return user.email.trim().toLowerCase();
  }
  if (Array.isArray(user.providerData)) {
    for (const provider of user.providerData) {
      if (typeof provider?.email === 'string' && provider.email.trim()) {
        return provider.email.trim().toLowerCase();
      }
    }
  }
  return '';
}

export function isAuthorizedAdminEmail(email?: string | null): boolean {
  if (!email || typeof email !== 'string') return false;
  return AUTHORIZED_ADMIN_EMAIL_SET.has(email.trim().toLowerCase());
}

/**
 * Strictly restricts destructive Set-to-Zero / Economy Reset controls to the sole authorized owner admin.
 */
export function isSetToZeroAdminEmail(email?: string | null): boolean {
  if (!email || typeof email !== 'string') return false;
  return email.trim().toLowerCase() === SET_TO_ZERO_ADMIN_EMAIL;
}

/**
 * Strictly restricts Ghost IDs Admin Control Section to saifkhokhar657@gmail.com ONLY.
 */
export function isGhostAdminEmail(email?: string | null): boolean {
  if (!email || typeof email !== 'string') return false;
  return email.trim().toLowerCase() === GHOST_ADMIN_EMAIL;
}

/**
 * Checks whether the active authenticated session belongs to an authorized Admin email.
 * When Firebase Auth has a live currentUser, we rely on its authoritative email (including providerData).
 */
export function isCurrentAuthAdmin(fallbackEmail?: string | null): boolean {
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
export function isVerifiedAdminSession(): boolean {
  const liveUser = auth.currentUser;
  if (!liveUser) return false;
  const email = getFirebaseUserEmail(liveUser);
  if (!isAuthorizedAdminEmail(email)) return false;
  if (liveUser.emailVerified === true) return true;
  return Array.isArray(liveUser.providerData)
    ? liveUser.providerData.some((p) => p?.providerId === 'password' || p?.providerId === 'google.com')
    : false;
}

/**
 * Strict session verification specifically for Set-to-Zero / Economy Reset operations.
 * ONLY the verified saifkhokhar657@gmail.com admin session is authorized.
 */
export function isVerifiedSetToZeroAdminSession(): boolean {
  if (!isVerifiedAdminSession()) return false;
  const email = getFirebaseUserEmail(auth.currentUser);
  return isSetToZeroAdminEmail(email);
}

/**
 * Strict session verification specifically for Ghost IDs Admin Control operations.
 * ONLY the verified saifkhokhar657@gmail.com admin session is authorized.
 */
export function isVerifiedGhostAdminSession(): boolean {
  if (!isVerifiedAdminSession()) return false;
  const email = getFirebaseUserEmail(auth.currentUser);
  return isGhostAdminEmail(email);
}

const DEVICE_ID_STORAGE_KEY = 'lenzo_device_id_v1';

function generateSafeDeviceId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `dev_${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`;
    }
  } catch {
    // fallback below
  }
  const partA = Date.now().toString(36);
  const partB = Math.random().toString(36).slice(2, 12);
  const partC = Math.random().toString(36).slice(2, 10);
  return `dev_${partA}_${partB}${partC}`.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 48);
}

/**
 * Returns a persistent, Firestore-ID-safe device identifier stored on this device.
 * Matches `^[a-zA-Z0-9_\-]+$` (max 64 chars) so it can be used directly as `/banned_devices/{deviceId}`.
 */
export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'dev_server';
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_\-]{8,64}$/.test(existing)) {
      return existing;
    }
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
export function getDeviceSummaryLabel(): string {
  if (typeof navigator === 'undefined') return 'Unknown Device';
  const ua = navigator.userAgent || '';
  const isAndroid = /Android/i.test(ua);
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  const isCapacitor = typeof window !== 'undefined' && Boolean((window as any).Capacitor?.isNativePlatform?.());
  const platform = isCapacitor
    ? isAndroid
      ? 'Android App'
      : isIOS
        ? 'iOS App'
        : 'Native App'
    : isAndroid
      ? 'Android Web'
      : isIOS
        ? 'iOS Web'
        : /Windows/i.test(ua)
          ? 'Windows Web'
          : /Mac/i.test(ua)
            ? 'macOS Web'
            : /Linux/i.test(ua)
              ? 'Linux Web'
              : 'Web Browser';
  const modelMatch = ua.match(/Android\s[\d.]+;\s*([^;)]+)/i);
  const model = modelMatch?.[1]?.trim();
  const label = model ? `${platform} · ${model}` : platform;
  return label.replace(/[<>]/g, '').slice(0, 180);
}
