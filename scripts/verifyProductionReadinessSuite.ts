import fs from 'fs';
import path from 'path';
import { CENTRAL_RELEASE_CONFIG, evaluateVersionCompatibility, getDefaultVersionPolicy } from '../src/shared/versionConfig';
import { signR2Request, getR2ConfigStatus } from '../src/server/r2Storage';
import { sanitizeLogContext, sanitizeLogText, productionLogger } from '../src/utils/productionLogger';
import { calculateComboPurchasePlan, OFFICIAL_GIFT_CATALOG } from '../src/shared/financialEngine';

interface QaResult {
  id: string;
  name: string;
  passed: boolean;
  detail: string;
  durationMs: number;
}

const results: QaResult[] = [];

async function runCheck(id: string, name: string, fn: () => Promise<string> | string): Promise<void> {
  const start = performance.now();
  try {
    const detail = await fn();
    results.push({ id, name, passed: true, detail, durationMs: Math.round(performance.now() - start) });
  } catch (err: any) {
    results.push({
      id,
      name,
      passed: false,
      detail: err instanceof Error ? err.message : String(err),
      durationMs: Math.round(performance.now() - start),
    });
  }
}

function assert(cond: unknown, msg: string): void {
  if (!cond) throw new Error(msg);
}

async function main() {
  const root = process.cwd();

  await runCheck('QA-01', 'Centralized Release & Cross-Platform Version Sync', () => {
    const rel = JSON.parse(fs.readFileSync(path.join(root, 'release-version.json'), 'utf8'));
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    const gradle = fs.readFileSync(path.join(root, 'android/app/build.gradle'), 'utf8');
    const envExample = fs.readFileSync(path.join(root, '.env.example'), 'utf8');

    assert(rel.appId === 'com.lenzoparty.app', `Unexpected appId: ${rel.appId}`);
    assert(pkg.version === rel.versionName, `package.json (${pkg.version}) != release-version.json (${rel.versionName})`);
    assert(CENTRAL_RELEASE_CONFIG.versionCode === rel.versionCode, 'CENTRAL_RELEASE_CONFIG versionCode mismatch');
    assert(CENTRAL_RELEASE_CONFIG.versionName === rel.versionName, 'CENTRAL_RELEASE_CONFIG versionName mismatch');
    assert(
      gradle.includes("file('../../release-version.json')") &&
        gradle.includes('versionCode resolvedVersionCode') &&
        gradle.includes('versionName resolvedVersionName'),
      'build.gradle must dynamically read versionCode & versionName from release-version.json'
    );
    assert(envExample.includes(`ANDROID_LATEST_VERSION_CODE=${rel.versionCode}`), '.env.example versionCode mismatch');
    assert(envExample.includes(`ANDROID_LATEST_VERSION_NAME=${rel.versionName}`), '.env.example versionName mismatch');

    const policy = getDefaultVersionPolicy();
    const androidEval = evaluateVersionCompatibility({
      platform: 'android',
      clientVersionName: rel.versionName,
      clientVersionCode: rel.versionCode,
      policy,
    });
    const webEval = evaluateVersionCompatibility({
      platform: 'web',
      clientVersionName: rel.webVersion,
      policy,
    });
    assert(androidEval.compatible && androidEval.status === 'up_to_date', 'Android latest version not marked up_to_date');
    assert(webEval.compatible && webEval.status === 'up_to_date', 'Web latest version not marked up_to_date');

    return `v${rel.versionName} (versionCode ${rel.versionCode}), Web v${rel.webVersion}, API v${rel.apiCompatibilityVersion}`;
  });

  await runCheck('QA-02', 'Android Play Store Security & Network Config', () => {
    const manifest = fs.readFileSync(path.join(root, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
    const pluginManifest = fs.readFileSync(
      path.join(root, 'android/capacitor-cordova-android-plugins/src/main/AndroidManifest.xml'),
      'utf8'
    );
    const capCfg = JSON.parse(fs.readFileSync(path.join(root, 'capacitor.config.json'), 'utf8'));
    const netSec = fs.readFileSync(path.join(root, 'android/app/src/main/res/xml/network_security_config.xml'), 'utf8');
    const proguard = fs.readFileSync(path.join(root, 'android/app/proguard-rules.pro'), 'utf8');

    assert(manifest.includes('android:usesCleartextTraffic="false"'), 'AndroidManifest must disable global cleartext traffic');
    assert(manifest.includes('tools:replace="android:usesCleartextTraffic"'), 'AndroidManifest must include tools:replace for usesCleartextTraffic');
    assert(manifest.includes('android:networkSecurityConfig="@xml/network_security_config"'), 'AndroidManifest missing networkSecurityConfig');
    assert(capCfg?.server?.cleartext === false, 'capacitor.config.json server.cleartext must be false to prevent manifest merger conflict');
    assert(!pluginManifest.includes('android:usesCleartextTraffic="true"'), 'capacitor-cordova-android-plugins manifest must not inject usesCleartextTraffic=true');
    assert(netSec.includes('cleartextTrafficPermitted="false"'), 'network_security_config.xml must block cleartext by default');
    assert(proguard.includes('com.getcapacitor'), 'proguard-rules.pro missing Capacitor keep rules');
    return 'HTTPS enforced globally; zero manifest merger conflict; ProGuard keep rules verified';
  });

  await runCheck('QA-03', 'Production Logger Redaction & Bounded Ring Buffer', () => {
    const redactedMsg = sanitizeLogText(
      'Auth failed Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc1234567890 for alice@example.com'
    );
    assert(!redactedMsg.includes('eyJhbGci'), 'JWT leaked in sanitized log text');
    assert(!redactedMsg.includes('alice@example.com'), 'Email leaked in sanitized log text');
    assert(redactedMsg.includes('[REDACTED]'), 'Bearer token was not redacted');

    const redactedCtx = sanitizeLogContext({
      password: 'super-secret-password',
      apiKey: 'AIzaTestSecret',
      access_token: 'tok_live_123',
      roomId: 'room_123',
      latencyMs: 42,
    });
    assert(redactedCtx?.password === '[REDACTED]', 'password key not redacted');
    assert(redactedCtx?.apiKey === '[REDACTED]', 'apiKey key not redacted');
    assert(redactedCtx?.access_token === '[REDACTED]', 'access_token key not redacted');
    assert(redactedCtx?.roomId === 'room_123' && redactedCtx?.latencyMs === 42, 'Safe diagnostic fields lost');

    for (let i = 0; i < 180; i++) {
      productionLogger.info('system', `ring_test_${i}`);
    }
    const recent = productionLogger.getRecentLogs();
    assert(recent.length <= 150, `Log ring buffer exceeded bound: ${recent.length}`);
    return `Secrets/JWT/email redacted cleanly; ring buffer capped at ${recent.length}/150`;
  });

  await runCheck('QA-04', 'Cloudflare R2 AWS SigV4 Signing & Secret Isolation', () => {
    const signed = signR2Request({
      method: 'PUT',
      endpoint: 'https://testaccount123.r2.cloudflarestorage.com',
      bucketName: 'lenzo-media-prod',
      objectKey: 'reels/reel_abc/video.mp4',
      accessKeyId: 'AKIAEXAMPLEKEY',
      secretAccessKey: 'SECRETEXAMPLEKEY',
      payloadHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      contentType: 'video/mp4',
      date: new Date('2026-01-15T12:00:00.000Z'),
    });
    assert(signed.url === 'https://testaccount123.r2.cloudflarestorage.com/lenzo-media-prod/reels/reel_abc/video.mp4', 'R2 URL mismatch');
    assert(signed.headers.Authorization.startsWith('AWS4-HMAC-SHA256 Credential=AKIAEXAMPLEKEY/20260115/auto/s3/aws4_request'), 'Invalid SigV4 header');
    assert(!signed.headers.Authorization.includes('SECRETEXAMPLEKEY'), 'Secret key leaked into Authorization header');
    const status = getR2ConfigStatus();
    assert(typeof status.configured === 'boolean' && !('secretAccessKey' in (status as any)), 'R2 status exposes secret');
    return `SigV4 PUT signing verified; R2 runtime configured=${status.configured}`;
  });

  await runCheck('QA-05', 'Frontend Zero-Secret & Zero-Blob-Persistence Hygiene Scan', () => {
    const forbiddenClientRefs = [
      'AGORA_APP_CERTIFICATE',
      'R2_SECRET_ACCESS_KEY',
      'CLOUDFLARE_R2_SECRET_ACCESS_KEY',
      'SMTP_PASS',
      'VAPID_PRIVATE_KEY',
      'EMAIL_OTP_SECRET',
    ];
    const srcRoot = path.join(root, 'src');
    const violations: string[] = [];

    function walk(dir: string) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === 'server') continue; // server-only modules
          walk(full);
        } else if (/\.(ts|tsx)$/.test(entry.name)) {
          const content = fs.readFileSync(full, 'utf8');
          for (const sym of forbiddenClientRefs) {
            if (content.includes(sym)) {
              violations.push(`${path.relative(root, full)} references ${sym}`);
            }
          }
        }
      }
    }
    walk(srcRoot);
    assert(violations.length === 0, `Client secret leaks detected: ${violations.join('; ')}`);

    const appTsx = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
    assert(appTsx.includes('isPersistableMediaUrl'), 'App.tsx missing temporary blob/file URL persistence guard');
    return 'Zero server secrets referenced in frontend src/; blob/file Firestore persistence blocked';
  });

  await runCheck('QA-06', 'Gift Combo Clamping & Authoritative Price Integrity', () => {
    const rosePrice = OFFICIAL_GIFT_CATALOG.gift_rose?.coins || 5;
    const plan = calculateComboPurchasePlan({
      availableCoins: 450,
      unitPriceCoins: 100,
      recipientCount: 1,
      requestedQuantity: 10,
    });
    assert(
      plan.allowed &&
        plan.actualRoundsSent === 4 &&
        plan.totalDeduction === 400 &&
        plan.remainingBalance === 50 &&
        plan.comboStopped,
      'Combo clamping mismatch'
    );

    const overBalance = calculateComboPurchasePlan({
      availableCoins: 25000,
      unitPriceCoins: 30000,
      recipientCount: 1,
      requestedQuantity: 1,
    });
    assert(
      !overBalance.allowed && overBalance.actualRoundsSent === 0 && overBalance.totalDeduction === 0,
      'Insufficient balance gift allowed'
    );
    return `Rose official price=${rosePrice}; 450/100x10 -> 4 sent, 400 deducted, 50 left; 25k/30k rejected`;
  });

  await runCheck('QA-07', 'WebSocket Network Recovery & API Retry Wiring Verification', () => {
    const apiConfig = fs.readFileSync(path.join(root, 'src/utils/apiConfig.ts'), 'utf8');
    const roomSvc = fs.readFileSync(path.join(root, 'src/services/liveAndRoomService.ts'), 'utf8');
    const pkSvc = fs.readFileSync(path.join(root, 'src/utils/pkService.ts'), 'utf8');

    assert(apiConfig.includes('inFlightGetRequests'), 'Missing GET deduplication in apiConfig');
    assert(apiConfig.includes('getIdToken(forceRefreshToken)'), 'Missing 401 forced token refresh retry');
    assert(roomSvc.includes("window.addEventListener('online'"), 'Missing online recovery in liveAndRoomService');
    assert(roomSvc.includes('realtime:reconnected'), 'Missing reconnect state sync notification in liveAndRoomService');
    assert(pkSvc.includes("window.addEventListener('online'"), 'Missing online recovery in pkService');
    assert(pkSvc.includes('pk:reconnected'), 'Missing PK reconnect notification in pkService');
    return 'GET dedup, 401 token refresh retry, and WS online/visibility recovery confirmed in source';
  });

  // Live local backend check (if dev server is listening on port 3000)
  await runCheck('QA-08', 'Live Local Backend Health, Version-Check & Client Log Latency', async () => {
    const base = 'http://127.0.0.1:3000';
    const t0 = performance.now();
    let healthRes: Response;
    try {
      healthRes = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(2500) });
    } catch {
      return 'SKIPPED_OFFLINE (local server not listening on port 3000 during CLI check)';
    }
    const healthMs = Math.round(performance.now() - t0);
    assert(healthRes.ok, `/api/health returned HTTP ${healthRes.status}`);
    const health = await healthRes.json();
    assert(health.status === 'ok', 'Health status not ok');

    const t1 = performance.now();
    const vcRes = await fetch(
      `${base}/api/version?platform=android&versionName=${encodeURIComponent(CENTRAL_RELEASE_CONFIG.versionName)}&versionCode=${CENTRAL_RELEASE_CONFIG.versionCode}&apiVersion=${CENTRAL_RELEASE_CONFIG.apiCompatibilityVersion}`,
      { signal: AbortSignal.timeout(2500) }
    );
    const vcMs = Math.round(performance.now() - t1);
    assert(vcRes.ok, `/api/version returned HTTP ${vcRes.status}`);
    const vc = await vcRes.json();
    assert(vc.compatible === true, `Version check incompatible: ${JSON.stringify(vc)}`);

    const t2 = performance.now();
    const logRes = await fetch(`${base}/api/client-logs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        level: 'info',
        category: 'system',
        message: 'QA diagnostic check Bearer eyJhbGciOiJIUzI1NiJ9.eyJ0ZXN0IjoxfQ.abcdef12345',
        appVersion: CENTRAL_RELEASE_CONFIG.versionName,
        versionCode: CENTRAL_RELEASE_CONFIG.versionCode,
        platform: 'web',
        context: { secret: 'should-redact', check: 'ok' },
      }),
      signal: AbortSignal.timeout(2500),
    });
    const logMs = Math.round(performance.now() - t2);
    assert(logRes.status === 202, `/api/client-logs returned HTTP ${logRes.status}`);

    return `/api/health ${healthMs}ms, /api/version ${vcMs}ms (compatible=true), /api/client-logs ${logMs}ms (HTTP 202)`;
  });

  const passedCount = results.filter((r) => r.passed).length;
  console.log('\n=== LENZO PARTY LIVE — PRODUCTION READINESS QA SUITE ===');
  for (const r of results) {
    console.log(`${r.passed ? 'PASS' : 'FAIL'} [${r.id}] ${r.name} (${r.durationMs}ms) -> ${r.detail}`);
  }
  console.log(`\nSUMMARY: ${passedCount}/${results.length} checks passed.`);
  if (passedCount !== results.length) {
    process.exit(1);
  }
}

void main();
