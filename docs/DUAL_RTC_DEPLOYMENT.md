# Lenzo Party Live — Dual RTC Engine Deployment & Operations Guide

## 1. Architecture Overview

Lenzo Party Live supports **two independent RTC engines** behind a centralized **RTC Engine Manager**:

| Engine Identifier | Provider Product | Role | Transport |
|---|---|---|---|
| `AGORA` | **Agora RTC** | **Permanent Production Default** | Existing production Agora SDK & `/api/agora/token` |
| `CLOUDFLARE_SFU` | **Cloudflare Realtime SFU** (formerly Cloudflare Calls) | **Independent Secondary SFU** | Standard browser & Android Capacitor WebView `RTCPeerConnection` proxied through Lenzo backend `/api/rtc/cloudflare/*` |

> **Platform Compatibility Note:** Lenzo Party Live is built on **React + TypeScript + Vite + Capacitor Android** (not Flutter). Standard WebRTC (`RTCPeerConnection`) is natively supported in both modern web browsers and the Android Capacitor WebView, enabling real Cloudflare Realtime SFU media transport on both Web and Android APK without embedding any Cloudflare secrets or third-party native SDKs.

### Non-Negotiable Production Safeguards
- **Agora Default Lock:** On boot, unless manually changed by a verified Super Admin after passing live Cloudflare SFU health checks:
  - `activeEngine = AGORA`
  - `defaultEngine = AGORA`
  - `cloudflareEnabled = false`
  - `switchingMode = AGORA_ONLY`
- **Zero Disruption:** Existing Agora tokens, channels, host/speaker seats, reconnection logic, and active rooms remain completely untouched. Missing Cloudflare credentials or Cloudflare downtime **never** impacts Agora.
- **Sticky Room-Level Routing:** Every room persists `{ roomId, rtcEngine, rtcProvider, rtcStatus, createdAt }`. Switching the default engine applies **strictly to newly created rooms**. Active rooms and reconnecting participants always stay on their original engine.
- **Zero Client Secrets:** Cloudflare API tokens and App Secrets live **exclusively on the backend server**. Clients receive short-lived HMAC-SHA256 room authorization tokens (`15 min` TTL) and exchange SDP offers/answers via the authenticated backend proxy.

---

## 2. Backend Environment Variables (Server-Side Only)

Set these in your backend host (e.g., Railway / VPS / Node server `.env`). **NEVER** prefix Cloudflare secrets with `VITE_`.

```env
# Existing Agora RTC (Permanent Default)
AGORA_APP_ID=your_agora_app_id
AGORA_APP_CERTIFICATE=your_agora_app_certificate

# Cloudflare Realtime SFU (Server-Side Only)
CLOUDFLARE_ACCOUNT_ID=your_cloudflare_account_id
CLOUDFLARE_APP_ID=your_cloudflare_realtime_sfu_app_id
CLOUDFLARE_CLIENT_SECRET=your_cloudflare_realtime_sfu_app_secret
CLOUDFLARE_API_TOKEN=optional_cloudflare_api_token_fallback
CLOUDFLARE_SFU_ENDPOINT=https://rtc.live.cloudflare.com/v1

# Optional dedicated HMAC secret for short-lived room RTC session tokens
RTC_TOKEN_SIGNING_SECRET=generate_a_strong_32_byte_random_hex_secret

# Safe Production Defaults
RTC_DEFAULT_ENGINE=AGORA
RTC_ACTIVE_ENGINE=AGORA
RTC_CLOUDFLARE_ENABLED=false
RTC_SWITCHING_MODE=AGORA_ONLY
```

---

## 3. External Cloudflare Setup Steps Required Before Activation

Before enabling Cloudflare SFU in the Admin Panel, complete these external steps in your Cloudflare Dashboard:

1. Sign in to **Cloudflare Dashboard** → select your account and copy your **Account ID** (`CLOUDFLARE_ACCOUNT_ID`).
2. Navigate to **Calls / Realtime → Realtime SFU** and create a new **Realtime SFU App** (e.g., `lenzo-party-live-sfu`).
3. Copy the generated **App ID** → set as `CLOUDFLARE_APP_ID` on your backend server.
4. Copy the generated **App Secret (API Token)** → set as `CLOUDFLARE_CLIENT_SECRET` on your backend server.
5. Keep `CLOUDFLARE_SFU_ENDPOINT=https://rtc.live.cloudflare.com/v1` (backend enforces HTTPS + Cloudflare domain allowlist to block SSRF).
6. Redeploy/restart your backend server so environment variables load.
7. Open **Admin Panel → RTC Engine Management** and click **Cloudflare Health Check** and **Test Cloudflare RTC** to verify live SFU session handshakes.

---

## 4. Backend API Reference

### Admin Endpoints (Verified Super Admin + Rate Limited + Audit Logged)
Mounted at both `/api/admin/rtc/*` and `/admin/rtc/*`:
- `GET /api/admin/rtc/config` — Current RTC engine configuration
- `PUT /api/admin/rtc/config` — Update configuration, maintenance mode, and automatic failover thresholds
- `GET /api/admin/rtc/status` — Live engine health, runtime room/participant metrics, rollout stage, and quota visibility
- `POST /api/admin/rtc/health-check` — Run live server health check against Agora and/or Cloudflare Realtime SFU
- `POST /api/admin/rtc/test-connection` — Perform real credential/session handshake test (no mocks)
- `POST /api/admin/rtc/activate-engine` — Activate `AGORA` or `CLOUDFLARE_SFU` (or `AUTOMATIC` switching)
- `POST /api/admin/rtc/disable-engine` — Disable `CLOUDFLARE_SFU` and lock production to `AGORA_ONLY`
- `GET /api/admin/rtc/analytics` — Engine usage split, active sticky room bindings, and persistent audit logs
- `POST /api/admin/rtc/test-rooms` — Create isolated admin-only Cloudflare SFU test room (hidden from public feed)
- `DELETE /api/admin/rtc/test-rooms/:roomId` — End and clean up isolated test room

### Room-Level & Cloudflare SFU Proxy Endpoints
- `POST /api/rtc/rooms` — Create server-authoritative sticky RTC room binding
- `GET /api/rtc/rooms/:roomId/engine` — Resolve sticky engine for an existing room
- `POST /api/rtc/rooms/:roomId/join` — Join room on its sticky engine
- `POST /api/rtc/rooms/:roomId/leave` — Leave room and record tracked participant-minutes
- `POST /api/rtc/rooms/:roomId/token` — Mint Agora RTC token or signed Cloudflare SFU room session token
- `POST /api/rtc/rooms/:roomId/reconnect` — Reconnect participant strictly on room's original engine
- `POST /api/rtc/rooms/:roomId/telemetry` — Report live WebRTC/Agora RTT, quality score, and failure counters
- `POST /api/rtc/cloudflare/sessions` — Backend proxy to Cloudflare `POST /sessions/new`
- `POST /api/rtc/cloudflare/sessions/:sessionId/tracks` — Backend proxy to Cloudflare `POST /sessions/:id/tracks/new`
- `PUT /api/rtc/cloudflare/sessions/:sessionId/renegotiate` — Backend proxy to Cloudflare `PUT /sessions/:id/renegotiate`
- `GET /api/rtc/rooms/:roomId/cloudflare-tracks` — Live room published track directory for remote subscriptions

---

## 5. Eight-Stage Safe Rollout & Rollback Plan

1. **Stage 1 — Baseline Verified (Completed):** Agora RTC operates normally as default production engine.
2. **Stage 2 — Infrastructure Deployed (Completed):** Dual RTC Engine backend, client Cloudflare SFU service, and Admin Panel controls deployed with `cloudflareEnabled=false` and `AGORA_ONLY`.
3. **Stage 3 — Configure Server Credentials:** Add Cloudflare Realtime SFU environment variables on backend server (production stays 100% Agora).
4. **Stage 4 — Live Health & Handshake Check:** Run **Cloudflare Health Check** and **Test Cloudflare RTC** in Admin Panel until status is `HEALTHY`.
5. **Stage 5 — Isolated Multi-Device Testing:** Use **Isolated Cloudflare Testing Console** inside Admin Panel to verify audio, video, host/audience roles, latency, packet loss, and **Test Reconnect Recovery** across two devices.
6. **Stage 6 — Enable Automatic Standby Failover:** Click **Activate Automatic** so Agora stays primary while new rooms fail over cleanly to Cloudflare SFU if Agora reaches configured concurrency/minute limits or goes offline.
7. **Stage 7 — Optional Manual Cloudflare Default:** Only after sustained validation, optionally click **Set Cloudflare as Default** to route newly created rooms to Cloudflare SFU while active Agora rooms finish cleanly.
8. **Stage 8 — Instant Zero-Downtime Rollback:** At any time, click **Return to Agora** (or **Disable Cloudflare**). All new rooms immediately return to Agora RTC while existing rooms complete cleanly without interruption.
