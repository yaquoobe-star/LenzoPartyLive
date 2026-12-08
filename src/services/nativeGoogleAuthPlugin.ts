import { registerPlugin } from '@capacitor/core';

export interface NativeGoogleAuthDiagnostics {
  packageName?: string;
  versionName?: string;
  versionCode?: number;
  webClientIdSource?: string;
  webClientIdMasked?: string;
  installedSigningSha1?: string;
  installedSigningSha256?: string;
}

export interface NativeGoogleAuthPlugin {
  signIn(options?: { webClientId?: string }): Promise<{
    idToken: string;
    email?: string;
    displayName?: string;
    photoUrl?: string;
    diagnostics?: NativeGoogleAuthDiagnostics;
  }>;
  getSigningDiagnostics?(options?: { webClientId?: string }): Promise<NativeGoogleAuthDiagnostics>;
  signOut(options?: { webClientId?: string }): Promise<void>;
}

/**
 * Single shared Capacitor registration for NativeGoogleAuth.
 * Prevents Capacitor's runtime warning:
 * "Capacitor plugin 'NativeGoogleAuth' already registered. Cannot register plugins twice."
 */
export const NativeGoogleAuth = registerPlugin<NativeGoogleAuthPlugin>('NativeGoogleAuth');
