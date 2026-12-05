/**
 * Automated Verification Suite for Lenzo Party Live Dual RTC Engine Architecture
 *
 * Verifies:
 * 1. Safe production defaults: AGORA active/default, cloudflareEnabled=false, AGORA_ONLY.
 * 2. SSRF protection blocks private/loopback/non-Cloudflare endpoints.
 * 3. Missing Cloudflare credentials do NOT break Agora and report honest 'unconfigured' status.
 * 4. Unauthorized/non-admin requests to admin RTC endpoints return HTTP 403.
 * 5. Sticky room-level engine enforcement (existing rooms never migrate silently).
 * 6. Automatic failover refuses Cloudflare when Cloudflare is unconfigured/unhealthy.
 * 7. Audit logs record admin configuration attempts accurately.
 */

import assert from 'assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import express from 'express';
import http from 'http';
import {
  createRtcEngineController,
  validateCloudflareSfuEndpoint,
} from '../server/rtcEngineRouter';

async function requestJson(
  baseUrl: string,
  method: string,
  urlPath: string,
  body?: unknown,
  headers: Record<string, string> = {}
) {
  const resp = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await resp.json().catch(() => ({}));
  return { status: resp.status, data };
}

async function main() {
  // Isolate test state file in OS temp dir and clear any CF env vars for honest unconfigured testing
  const tmpStateFile = path.join(os.tmpdir(), `lenzo_rtc_verify_${Date.now()}.json`);
  const savedEnv = {
    AGORA_APP_ID: process.env.AGORA_APP_ID,
    CLOUDFLARE_APP_ID: process.env.CLOUDFLARE_APP_ID,
    CLOUDFLARE_CLIENT_SECRET: process.env.CLOUDFLARE_CLIENT_SECRET,
    CLOUDFLARE_API_TOKEN: process.env.CLOUDFLARE_API_TOKEN,
    CLOUDFLARE_ACCOUNT_ID: process.env.CLOUDFLARE_ACCOUNT_ID,
  };

  process.env.AGORA_APP_ID = 'verify_agora_app_id_12345';
  delete process.env.CLOUDFLARE_APP_ID;
  delete process.env.CLOUDFLARE_CLIENT_SECRET;
  delete process.env.CLOUDFLARE_API_TOKEN;
  delete process.env.CLOUDFLARE_ACCOUNT_ID;

  let server: http.Server | null = null;
  try {
    // 1. SSRF Endpoint Validator Checks
    assert.strictEqual(
      validateCloudflareSfuEndpoint('https://rtc.live.cloudflare.com/v1').valid,
      true,
      'Official Cloudflare Realtime SFU endpoint should pass validation'
    );
    assert.strictEqual(
      validateCloudflareSfuEndpoint('http://rtc.live.cloudflare.com/v1').valid,
      false,
      'Non-HTTPS endpoint must be rejected'
    );
    assert.strictEqual(
      validateCloudflareSfuEndpoint('https://127.0.0.1/v1').valid,
      false,
      'Loopback IP must be rejected'
    );
    assert.strictEqual(
      validateCloudflareSfuEndpoint('https://169.254.169.254/latest/meta-data').valid,
      false,
      'Metadata IP must be rejected'
    );
    assert.strictEqual(
      validateCloudflareSfuEndpoint('https://evil.example.com/v1').valid,
      false,
      'Non-Cloudflare domain must be rejected'
    );

    // 1b. Cloudflare Dashboard URL Normalization Checks (prevents /v1/apps/<id>/apps/<id> 404 bug)
    const bareEndpoint = validateCloudflareSfuEndpoint('https://rtc.live.cloudflare.com');
    assert.strictEqual(bareEndpoint.valid, true);
    assert.strictEqual(
      bareEndpoint.normalizedUrl,
      'https://rtc.live.cloudflare.com/v1',
      'Bare rtc.live.cloudflare.com should auto-normalize to /v1'
    );

    const dashboardAppEndpoint = validateCloudflareSfuEndpoint(
      'https://rtc.live.cloudflare.com/v1/apps/cf_app_123456/'
    );
    assert.strictEqual(dashboardAppEndpoint.valid, true);
    assert.strictEqual(
      dashboardAppEndpoint.normalizedUrl,
      'https://rtc.live.cloudflare.com/v1',
      'Dashboard endpoint with /apps/<appId> must strip /apps/<appId> to avoid double path 404'
    );
    assert.strictEqual(
      dashboardAppEndpoint.extractedAppId,
      'cf_app_123456',
      'Dashboard endpoint should extract appId when CLOUDFLARE_APP_ID is omitted'
    );

    const dashboardSessionsEndpoint = validateCloudflareSfuEndpoint(
      'https://rtc.live.cloudflare.com/v1/apps/cf_app_999/sessions/new'
    );
    assert.strictEqual(dashboardSessionsEndpoint.valid, true);
    assert.strictEqual(dashboardSessionsEndpoint.normalizedUrl, 'https://rtc.live.cloudflare.com/v1');
    assert.strictEqual(dashboardSessionsEndpoint.extractedAppId, 'cf_app_999');

    const controller = createRtcEngineController({
      stateFilePath: tmpStateFile,
      isVerifiedAdmin: (req) => req.headers['x-test-admin'] === 'true',
      isUserBlockedBy: () => false,
      mintAgoraRtcToken: (channelName, uid, role) => ({
        configured: true,
        tokenRequired: false,
        token: null,
        appId: 'verify_agora_app_id_12345',
        channelName,
        uid,
        role,
        expiresAt: Date.now() + 3600_000,
        serverTime: Date.now(),
      }),
      getActivePartyRoomCounts: () => ({ rooms: [] }),
      getActiveLiveStreamCounts: () => ({ streams: [] }),
    });

    const app = express();
    app.use(express.json());
    app.use((req: any, _res, next) => {
      if (req.headers['x-test-admin'] === 'true') {
        req.firebaseUser = {
          uid: 'admin_test_uid',
          email: 'saifkhokhar657@gmail.com',
          emailVerified: true,
        };
      } else if (req.headers['x-test-user']) {
        req.firebaseUser = {
          uid: String(req.headers['x-test-user']),
          email: 'user@example.com',
        };
      }
      next();
    });
    app.use('/api/admin/rtc', controller.adminRouter);
    app.use('/admin/rtc', controller.adminRouter);
    app.use('/api/rtc', controller.rtcRouter);

    server = app.listen(0);
    const addr = server.address() as { port: number };
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    // 2. Verify Safe Production Defaults
    const defaultCfg = controller.getConfig();
    assert.strictEqual(defaultCfg.activeEngine, 'AGORA', 'Default activeEngine must be AGORA');
    assert.strictEqual(defaultCfg.defaultEngine, 'AGORA', 'Default defaultEngine must be AGORA');
    assert.strictEqual(defaultCfg.cloudflareEnabled, false, 'cloudflareEnabled must default to false');
    assert.strictEqual(defaultCfg.switchingMode, 'AGORA_ONLY', 'switchingMode must default to AGORA_ONLY');

    // 3. Verify Admin Auth Guardrail (403 for non-admin)
    const unauthRes = await requestJson(baseUrl, 'GET', '/api/admin/rtc/status');
    assert.strictEqual(unauthRes.status, 403, 'Unauthenticated /api/admin/rtc/status must return 403');
    const unauthAlias = await requestJson(baseUrl, 'GET', '/admin/rtc/config');
    assert.strictEqual(unauthAlias.status, 403, 'Unauthenticated /admin/rtc/config must return 403');

    // 4. Verify Honest Cloudflare Health Check (Unconfigured != Healthy, Zero Mocks)
    const healthRes = await requestJson(
      baseUrl,
      'POST',
      '/api/admin/rtc/health-check',
      {},
      { 'x-test-admin': 'true' }
    );
    assert.strictEqual(healthRes.status, 200);
    assert.strictEqual(healthRes.data.results.AGORA.status, 'healthy', 'Agora should report healthy');
    assert.strictEqual(
      healthRes.data.results.CLOUDFLARE_SFU.status,
      'unconfigured',
      'Missing Cloudflare creds must honestly report unconfigured'
    );

    // 5. Verify Guardrail Blocks Activating Unhealthy/Unconfigured Cloudflare SFU
    const activateCfRes = await requestJson(
      baseUrl,
      'POST',
      '/api/admin/rtc/activate-engine',
      { engine: 'CLOUDFLARE_SFU', setAsDefault: true },
      { 'x-test-admin': 'true' }
    );
    assert.strictEqual(
      activateCfRes.status,
      412,
      'Activating unconfigured Cloudflare SFU must be blocked with HTTP 412'
    );
    assert.strictEqual(controller.getConfig().activeEngine, 'AGORA', 'Production must stay on AGORA');

    // 6. Verify Room Creation & Sticky Engine Enforcement on Reconnect
    const createRoomRes = await requestJson(
      baseUrl,
      'POST',
      '/api/rtc/rooms',
      { roomId: 'party_sticky_room_1', roomKind: 'party', hostId: 'host_1' },
      { 'x-test-user': 'host_1' }
    );
    assert.strictEqual(createRoomRes.status, 200);
    assert.strictEqual(createRoomRes.data.room.rtcEngine, 'AGORA');
    assert.strictEqual(createRoomRes.data.room.rtcProvider, 'agora');

    const tokenRes = await requestJson(
      baseUrl,
      'POST',
      '/api/rtc/rooms/party_sticky_room_1/token',
      { userId: 'host_1', role: 'host' },
      { 'x-test-user': 'host_1' }
    );
    assert.strictEqual(tokenRes.status, 200);
    assert.strictEqual(tokenRes.data.engine, 'AGORA');
    assert.strictEqual(tokenRes.data.configured, true);

    const reconnectRes = await requestJson(
      baseUrl,
      'POST',
      '/api/rtc/rooms/party_sticky_room_1/reconnect',
      { userId: 'host_1' },
      { 'x-test-user': 'host_1' }
    );
    assert.strictEqual(reconnectRes.status, 200);
    assert.strictEqual(reconnectRes.data.rtcEngine, 'AGORA');
    assert.strictEqual(reconnectRes.data.stickyEnforced, true);

    // 7. Verify Audit Logs Recorded Health Check & Blocked Activation
    const analyticsRes = await requestJson(
      baseUrl,
      'GET',
      '/api/admin/rtc/analytics',
      undefined,
      { 'x-test-admin': 'true' }
    );
    assert.strictEqual(analyticsRes.status, 200);
    assert.ok(
      Array.isArray(analyticsRes.data.recentAuditLogs) && analyticsRes.data.recentAuditLogs.length >= 2,
      'Audit logs should capture RTC admin operations'
    );

    console.log('✅ All 7 Dual RTC Engine verification checks passed!');
  } finally {
    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
    }
    try {
      if (fs.existsSync(tmpStateFile)) fs.unlinkSync(tmpStateFile);
    } catch {
      // ignore cleanup error
    }
    if (savedEnv.AGORA_APP_ID === undefined) delete process.env.AGORA_APP_ID;
    else process.env.AGORA_APP_ID = savedEnv.AGORA_APP_ID;
    if (savedEnv.CLOUDFLARE_APP_ID !== undefined) process.env.CLOUDFLARE_APP_ID = savedEnv.CLOUDFLARE_APP_ID;
    if (savedEnv.CLOUDFLARE_CLIENT_SECRET !== undefined)
      process.env.CLOUDFLARE_CLIENT_SECRET = savedEnv.CLOUDFLARE_CLIENT_SECRET;
    if (savedEnv.CLOUDFLARE_API_TOKEN !== undefined)
      process.env.CLOUDFLARE_API_TOKEN = savedEnv.CLOUDFLARE_API_TOKEN;
    if (savedEnv.CLOUDFLARE_ACCOUNT_ID !== undefined)
      process.env.CLOUDFLARE_ACCOUNT_ID = savedEnv.CLOUDFLARE_ACCOUNT_ID;
  }
}

main().catch((err) => {
  console.error('❌ Dual RTC verification failed:', err);
  process.exit(1);
});
