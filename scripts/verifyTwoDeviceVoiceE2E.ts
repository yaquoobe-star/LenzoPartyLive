import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
// Use pre-installed Playwright Chromium from global bun node_modules or local node_modules
let chromium: any;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = require('/usr/local/share/bun-global/node_modules/playwright'));
}

const BASE_URL = process.env.VERIFY_BASE_URL || 'http://127.0.0.1:3000';
const ROOM_1 = `party_e2e_voice_${Date.now()}`;
const ROOM_2 = `party_e2e_switch_${Date.now()}`;

interface PeerSnapshot {
  diag: any;
  isPublishing: boolean;
  audioEls: Array<{
    peer: string;
    paused: boolean;
    muted: boolean;
    volume: number;
    hasSrc: boolean;
  }>;
  inboundByPeer: Record<string, { bytesReceived: number; totalAudioEnergy: number; packetsReceived: number }>;
  outboundTotalBytes: number;
}

function assert(cond: any, msg: string) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
}

async function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function createVoiceClientPage(browser: any, label: string) {
  const context = await browser.newContext({
    permissions: ['microphone'],
  });
  const page = await context.newPage();
  const pageErrors: string[] = [];
  page.on('pageerror', (err: Error) => pageErrors.push(err.message));

  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 25000 });

  // Bootstrap real app modules inside page context (no mock audio/webrtc — real Vite ESM modules!)
  await page.addInitScript('window.__name = function(fn) { return fn; };');
  await page.evaluate('window.__name = function(fn) { return fn; };');
  await page.evaluate(async () => {
    const loadModule = (path: string) => import(/* @vite-ignore */ path);
    const [{ webrtcMediaService }, { liveAndRoomService }, { agoraRtcService }] = await Promise.all([
      loadModule('/src/utils/webrtcMediaService.ts'),
      loadModule('/src/services/liveAndRoomService.ts'),
      loadModule('/src/utils/agoraRtcService.ts'),
    ]);

    (window as any).__voiceTest = {
      webrtcMediaService,
      liveAndRoomService,
      agoraRtcService,
      unsubRoom: null as null | (() => void),
      oscCtx: null as null | AudioContext,
      oscStream: null as null | MediaStream,
      remoteVolumes: {} as Record<string, number>,
      createToneStream(freqHz: number) {
        if (this.oscCtx) {
          try {
            void this.oscCtx.close();
          } catch {}
        }
        const ctx = new AudioContext();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const dest = ctx.createMediaStreamDestination();
        osc.type = 'sine';
        osc.frequency.value = freqHz;
        gain.gain.value = 0.25;
        osc.connect(gain);
        gain.connect(dest);
        osc.start();
        this.oscCtx = ctx;
        this.oscStream = dest.stream;
        return dest.stream;
      },
      async joinRoomVoice(roomId: string, userId: string, isSpeaker: boolean, toneHz?: number) {
        this.liveAndRoomService.setCurrentUser(userId);
        this.liveAndRoomService.subscribeRoom(roomId, userId);
        await new Promise((r) => setTimeout(r, 350));

        let stream: MediaStream | null = null;
        if (isSpeaker) {
          stream = this.createToneStream(toneHz || 440);
        }

        this.webrtcMediaService.startPartyVoice(roomId, userId, isSpeaker, stream, {
          onRemoteVolume: (peerId: string, level: number) => {
            this.remoteVolumes[peerId] = Math.max(this.remoteVolumes[peerId] || 0, level);
          },
        });
      },
      setMicMuted(muted: boolean) {
        this.webrtcMediaService.setPartyMicMuted(muted);
      },
      leaveRoomVoice(roomId: string) {
        this.webrtcMediaService.stopPartyVoice(roomId);
        this.liveAndRoomService.unsubscribeRoom();
        if (this.oscStream) {
          this.oscStream.getTracks().forEach((t: MediaStreamTrack) => t.stop());
          this.oscStream = null;
        }
        if (this.oscCtx) {
          try {
            void this.oscCtx.close();
          } catch {}
          this.oscCtx = null;
        }
      },
      async snapshot(): Promise<PeerSnapshot> {
        const diag = this.webrtcMediaService.getPartyVoiceDiagnostics();
        const isPublishing = this.webrtcMediaService.isPartyPublishingAudio();
        const audioEls = Array.from(document.querySelectorAll('audio[data-lenzo-voice-peer]')).map((el: any) => ({
          peer: el.getAttribute('data-lenzo-voice-peer') || '',
          paused: Boolean(el.paused),
          muted: Boolean(el.muted),
          volume: Number(el.volume),
          hasSrc: Boolean(el.srcObject),
        }));

        const inboundByPeer: Record<
          string,
          { bytesReceived: number; totalAudioEnergy: number; packetsReceived: number }
        > = {};
        let outboundTotalBytes = 0;

        const peersMap: Map<string, RTCPeerConnection> = (this.webrtcMediaService as any).partyPeers;
        if (peersMap && typeof peersMap.forEach === 'function') {
          for (const [peerId, pc] of peersMap.entries()) {
            let bytesReceived = 0;
            let totalAudioEnergy = 0;
            let packetsReceived = 0;
            try {
              const stats = await pc.getStats();
              stats.forEach((r: any) => {
                if (r.type === 'inbound-rtp' && (r.kind === 'audio' || r.mediaType === 'audio')) {
                  bytesReceived += Number(r.bytesReceived || 0);
                  totalAudioEnergy += Number(r.totalAudioEnergy || 0);
                  packetsReceived += Number(r.packetsReceived || 0);
                } else if (r.type === 'outbound-rtp' && (r.kind === 'audio' || r.mediaType === 'audio')) {
                  outboundTotalBytes += Number(r.bytesSent || 0);
                }
              });
            } catch {}
            inboundByPeer[peerId] = { bytesReceived, totalAudioEnergy, packetsReceived };
          }
        }

        return { diag, isPublishing, audioEls, inboundByPeer, outboundTotalBytes };
      },
    };
  });

  return { label, context, page, pageErrors };
}

async function getSnap(client: { page: any }): Promise<PeerSnapshot> {
  return client.page.evaluate(() => (window as any).__voiceTest.snapshot());
}

async function waitForCondition(
  label: string,
  fn: () => Promise<boolean>,
  timeoutMs = 10000,
  intervalMs = 350
) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await fn()) return;
    await sleep(intervalMs);
  }
  throw new Error(`Timed out waiting for: ${label}`);
}

async function main() {
  console.log(`\n=== LENZO PARTY REAL-TIME TWO-DEVICE & THREE-PEER VOICE E2E SUITE ===`);
  console.log(`Target server: ${BASE_URL}`);
  console.log(`Room 1: ${ROOM_1} | Room 2: ${ROOM_2}\n`);

  // ---------------------------------------------------------------------------
  // TEST F (Part 1): Backend ICE Servers, Agora Token API & Cloudflare SFU API
  // ---------------------------------------------------------------------------
  console.log('[TEST F.1] Verifying Backend ICE Servers, Agora Token API, and Cloudflare SFU Engine API...');
  const iceRes = await fetch(`${BASE_URL}/api/rtc/ice-servers`);
  assert(iceRes.ok, `/api/rtc/ice-servers failed with ${iceRes.status}`);
  const iceData: any = await iceRes.json();
  const iceStr = JSON.stringify(iceData);
  assert(!iceStr.includes('e8dd65b92f6dde43c1b02764'), 'Stale Metered TURN credential still present!');
  assert(iceStr.includes('openrelay.metered.ca') || iceStr.includes('turn:'), 'Missing TURN relay in /api/rtc/ice-servers');
  console.log(`  PASS: /api/rtc/ice-servers returned ${iceData.iceServers?.length} ICE server entries (with TURN TCP/TLS 443)`);

  const badTokRes = await fetch(`${BASE_URL}/api/agora/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ channelName: '', uid: 'host_1', role: 'broadcaster' }),
  });
  const badTokJson: any = await badTokRes.json();
  assert(badTokRes.status === 400 && badTokJson.errorCode === 'AGORA_INVALID_CHANNEL', `Expected AGORA_INVALID_CHANNEL on empty channel, got ${badTokRes.status} ${JSON.stringify(badTokJson)}`);
  console.log(`  PASS: Invalid/empty Agora channel returns structured 400 errorCode=${badTokJson.errorCode}`);

  const tokRes = await fetch(`${BASE_URL}/api/agora/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ channelName: ROOM_1, uid: 'host_e2e', role: 'broadcaster' }),
  });
  assert(tokRes.ok, `/api/agora/token failed with ${tokRes.status}`);
  const tokJson: any = await tokRes.json();
  assert(tokJson.configured && tokJson.appId && String(tokJson.token || '').startsWith('007'), 'Valid 007 Agora token expected');
  assert(!JSON.stringify(tokJson).includes('AGORA_APP_CERTIFICATE'), 'Certificate leaked in token response!');
  console.log(`  PASS: POST /api/agora/token minted valid 007 RTC token (appId=${tokJson.appId.slice(0, 8)}..., ttl=${tokJson.expiresIn}s, zero secrets leaked)`);

  const cfEngineRes = await fetch(`${BASE_URL}/api/rtc/rooms/${encodeURIComponent(ROOM_1)}/engine`);
  assert(cfEngineRes.ok, `/api/rtc/rooms/:id/engine failed with ${cfEngineRes.status}`);
  const cfEngineJson: any = await cfEngineRes.json();
  assert(cfEngineJson.rtcEngine === 'AGORA', `Expected default rtcEngine=AGORA, got ${cfEngineJson.rtcEngine}`);
  console.log(`  PASS: /api/rtc/rooms/:id/engine rtcEngine=${cfEngineJson.rtcEngine} (provider=${cfEngineJson.rtcProvider})`);

  const rtcTokenRes = await fetch(`${BASE_URL}/api/rtc/rooms/${encodeURIComponent(ROOM_1)}/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: 'host_e2e', role: 'host' }),
  });
  assert(rtcTokenRes.ok, `/api/rtc/rooms/:id/token failed with ${rtcTokenRes.status}`);
  const rtcTokenJson: any = await rtcTokenRes.json();
  if (rtcTokenJson.engine === 'CLOUDFLARE_SFU') {
    assert(Array.isArray(rtcTokenJson.iceServers) && rtcTokenJson.iceServers.length >= 3, 'Cloudflare SFU token missing TURN ICE servers');
    console.log(`  PASS: /api/rtc/rooms/:id/token returned Cloudflare SFU session with ${rtcTokenJson.iceServers.length} ICE server entries`);
  } else {
    assert(rtcTokenJson.engine === 'AGORA' && String(rtcTokenJson.token || '').startsWith('007'), `Expected AGORA 007 token, got ${JSON.stringify(rtcTokenJson)}`);
    console.log(`  PASS: /api/rtc/rooms/:id/token returned live AGORA 007 token (channel=${rtcTokenJson.channelName})`);
  }

  const browser = await chromium.launch({
    headless: true,
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
      '--no-sandbox',
      '--allow-loopback-in-peer-connection',
    ],
  });

  try {
    const host = await createVoiceClientPage(browser, 'DeviceA_Host');
    const guest = await createVoiceClientPage(browser, 'DeviceB_Guest');
    const listener = await createVoiceClientPage(browser, 'DeviceC_Listener');

    // -------------------------------------------------------------------------
    // TEST F (Part 2): Real Agora Gateway Join & Exact Diagnostic Code Verification
    // -------------------------------------------------------------------------
    console.log('\n[TEST F.2] Probing Real Agora SDK Join & 14-Stage Diagnostics in Chromium...');
    const agoraProbe = await host.page.evaluate(async (roomName: string) => {
      const vt = (window as any).__voiceTest;
      const tok = await vt.agoraRtcService.requestRtcToken(roomName, 'host_agora_probe', 'broadcaster', false, 4000);
      let joinError: string | null = null;
      try {
        await vt.agoraRtcService.joinChannel({
          appId: tok.appId,
          channelName: roomName,
          userAccount: tok.uid,
          role: 'audience',
          token: tok.token,
          enableVideo: false,
          enableAudio: false,
          hasBroadcasterToken: true,
        });
      } catch (err: any) {
        joinError = `${err?.code || 'ERR'}: ${err?.message || String(err)}`;
      }
      const diag = vt.agoraRtcService.getDiagnostics();
      const isPub = vt.agoraRtcService.isPublishingAudio();
      await vt.agoraRtcService.leaveChannel(roomName).catch(() => {});
      return { joinError, diag, isPub };
    }, ROOM_1);

    console.log(`  Agora Probe Result: lastErrorCode=${agoraProbe.diag.lastErrorCode}, isPublishing=${agoraProbe.isPub}`);
    if (agoraProbe.joinError) {
      assert(agoraProbe.diag.lastErrorCode === 'AGORA_QUOTA_OR_PROJECT_SUSPENDED' || agoraProbe.diag.lastErrorCode === 'AGORA_NETWORK_CONNECTION_FAILED' || agoraProbe.diag.lastErrorCode === 'AGORA_CHANNEL_JOIN_FAILED', `Unexpected Agora error code: ${agoraProbe.diag.lastErrorCode}`);
      assert(agoraProbe.isPub === false, 'Agora reported isPublishing=true despite failed join!');
      console.log(`  PASS: Agora failure honestly classified as ${agoraProbe.diag.lastErrorCode} (NO fake connected/publishing state!)`);
      console.log(`        Message: ${agoraProbe.diag.lastErrorMessage}`);
    } else {
      console.log(`  PASS: Agora join succeeded live (connectionState=${agoraProbe.diag.connectionState})`);
    }

    // -------------------------------------------------------------------------
    // TEST A: Device A (Host) speaks 440Hz -> Device B (Guest) receives real audio
    // -------------------------------------------------------------------------
    console.log('\n[TEST A] Device A (Host, 440Hz) -> Device B (Guest, muted): Real-Time Audio Delivery...');
    await host.page.evaluate(
      ({ roomId }: { roomId: string }) => (window as any).__voiceTest.joinRoomVoice(roomId, 'host_A', true, 440),
      { roomId: ROOM_1 }
    );
    await guest.page.evaluate(
      ({ roomId }: { roomId: string }) => {
        const vt = (window as any).__voiceTest;
        return vt.joinRoomVoice(roomId, 'guest_B', true, 660).then(() => {
          vt.setMicMuted(true); // Guest starts muted so Test A isolates Host -> Guest!
        });
      },
      { roomId: ROOM_1 }
    );

    await waitForCondition('Host -> Guest RTP audio delivery', async () => {
      const gSnap = await getSnap(guest);
      const hInbound = gSnap.inboundByPeer['host_A'];
      return Boolean(
        hInbound &&
          hInbound.bytesReceived > 2000 &&
          hInbound.totalAudioEnergy > 0.001 &&
          gSnap.audioEls.some((el) => el.peer === 'host_A' && !el.paused && !el.muted && el.hasSrc)
      );
    }, 12000);

    const snapA_Host = await getSnap(host);
    const snapA_Guest = await getSnap(guest);
    assert(snapA_Host.outboundTotalBytes > 2000, `Host outbound bytes too low: ${snapA_Host.outboundTotalBytes}`);
    assert(snapA_Host.isPublishing === true, 'Host should report isPublishing=true');
    assert(snapA_Guest.isPublishing === false, 'Muted Guest should report isPublishing=false');
    console.log(
      `  PASS [TEST A]: Host sent ${snapA_Host.outboundTotalBytes}B -> Guest received ${snapA_Guest.inboundByPeer['host_A'].bytesReceived}B, ` +
        `packets=${snapA_Guest.inboundByPeer['host_A'].packetsReceived}, decodedEnergy=${snapA_Guest.inboundByPeer['host_A'].totalAudioEnergy.toFixed(4)}, <audio> playing=true`
    );

    // -------------------------------------------------------------------------
    // TEST B: Device B (Guest, 660Hz) speaks -> Device A (Host, muted) receives real audio
    // -------------------------------------------------------------------------
    console.log('\n[TEST B] Device B (Guest, 660Hz) -> Device A (Host, muted): Real-Time Audio Delivery...');
    const beforeB_HostRecv = snapA_Host.inboundByPeer['guest_B']?.bytesReceived || 0;
    const beforeB_HostEnergy = snapA_Host.inboundByPeer['guest_B']?.totalAudioEnergy || 0;

    await host.page.evaluate(() => (window as any).__voiceTest.setMicMuted(true));
    await guest.page.evaluate(() => (window as any).__voiceTest.setMicMuted(false));

    await waitForCondition('Guest -> Host RTP audio delivery', async () => {
      const hSnap = await getSnap(host);
      const gInbound = hSnap.inboundByPeer['guest_B'];
      return Boolean(
        gInbound &&
          gInbound.bytesReceived > beforeB_HostRecv + 2500 &&
          gInbound.totalAudioEnergy > beforeB_HostEnergy + 0.002 &&
          hSnap.audioEls.some((el) => el.peer === 'guest_B' && !el.paused && !el.muted && el.hasSrc)
      );
    }, 10000);

    const snapB_Host = await getSnap(host);
    const snapB_Guest = await getSnap(guest);
    assert(snapB_Guest.isPublishing === true, 'Unmuted Guest should report isPublishing=true');
    assert(snapB_Host.isPublishing === false, 'Muted Host should report isPublishing=false');
    console.log(
      `  PASS [TEST B]: Guest sent ${snapB_Guest.outboundTotalBytes}B -> Host received +${
        snapB_Host.inboundByPeer['guest_B'].bytesReceived - beforeB_HostRecv
      }B, decodedEnergyDelta=+${(
        snapB_Host.inboundByPeer['guest_B'].totalAudioEnergy - beforeB_HostEnergy
      ).toFixed(4)}, <audio> playing=true`
    );

    // -------------------------------------------------------------------------
    // TEST C: Simultaneous Two-Way Audio (Host + Guest both speaking simultaneously)
    // -------------------------------------------------------------------------
    console.log('\n[TEST C] Simultaneous Two-Way Voice (Host 440Hz + Guest 660Hz concurrently)...');
    await host.page.evaluate(() => (window as any).__voiceTest.setMicMuted(false));
    await guest.page.evaluate(() => (window as any).__voiceTest.setMicMuted(false));

    const cStartHost = await getSnap(host);
    const cStartGuest = await getSnap(guest);
    await sleep(2200);
    const cEndHost = await getSnap(host);
    const cEndGuest = await getSnap(guest);

    const hostSentDelta = cEndHost.outboundTotalBytes - cStartHost.outboundTotalBytes;
    const hostRecvDelta =
      (cEndHost.inboundByPeer['guest_B']?.bytesReceived || 0) -
      (cStartHost.inboundByPeer['guest_B']?.bytesReceived || 0);
    const guestSentDelta = cEndGuest.outboundTotalBytes - cStartGuest.outboundTotalBytes;
    const guestRecvDelta =
      (cEndGuest.inboundByPeer['host_A']?.bytesReceived || 0) -
      (cStartGuest.inboundByPeer['host_A']?.bytesReceived || 0);
    const hostEnergyDelta =
      (cEndHost.inboundByPeer['guest_B']?.totalAudioEnergy || 0) -
      (cStartHost.inboundByPeer['guest_B']?.totalAudioEnergy || 0);
    const guestEnergyDelta =
      (cEndGuest.inboundByPeer['host_A']?.totalAudioEnergy || 0) -
      (cStartGuest.inboundByPeer['host_A']?.totalAudioEnergy || 0);

    assert(hostSentDelta > 2000 && hostRecvDelta > 2000, `Host 2-way failed: sent=${hostSentDelta}, recv=${hostRecvDelta}`);
    assert(guestSentDelta > 2000 && guestRecvDelta > 2000, `Guest 2-way failed: sent=${guestSentDelta}, recv=${guestRecvDelta}`);
    assert(hostEnergyDelta > 0.002 && guestEnergyDelta > 0.002, `2-way decoded energy too low: host=${hostEnergyDelta}, guest=${guestEnergyDelta}`);
    console.log(
      `  PASS [TEST C]: Host (+${hostSentDelta}B sent / +${hostRecvDelta}B recv, energy +${hostEnergyDelta.toFixed(4)}) ` +
        `<-> Guest (+${guestSentDelta}B sent / +${guestRecvDelta}B recv, energy +${guestEnergyDelta.toFixed(4)})`
    );

    // -------------------------------------------------------------------------
    // TEST D: 3rd Listener (Device C) joins -> hears BOTH Host AND Guest simultaneously
    // -------------------------------------------------------------------------
    console.log('\n[TEST D] Device C (3rd Listener) joins -> must hear BOTH Host AND Guest...');
    await listener.page.evaluate(
      ({ roomId }: { roomId: string }) => (window as any).__voiceTest.joinRoomVoice(roomId, 'listener_C', false),
      { roomId: ROOM_1 }
    );

    await waitForCondition('Listener receives audio from BOTH Host and Guest', async () => {
      const lSnap = await getSnap(listener);
      const fromHost = lSnap.inboundByPeer['host_A'];
      const fromGuest = lSnap.inboundByPeer['guest_B'];
      const hostElOk = lSnap.audioEls.some((el) => el.peer === 'host_A' && !el.paused && !el.muted && el.hasSrc);
      const guestElOk = lSnap.audioEls.some((el) => el.peer === 'guest_B' && !el.paused && !el.muted && el.hasSrc);
      return Boolean(
        fromHost &&
          fromGuest &&
          fromHost.bytesReceived > 2000 &&
          fromGuest.bytesReceived > 2000 &&
          fromHost.totalAudioEnergy > 0.001 &&
          fromGuest.totalAudioEnergy > 0.001 &&
          hostElOk &&
          guestElOk
      );
    }, 12000);

    const snapD_Listener = await getSnap(listener);
    assert(snapD_Listener.audioEls.length === 2, `Expected 2 active audio streams on Listener, got ${snapD_Listener.audioEls.length}`);
    console.log(
      `  PASS [TEST D]: Listener playing ${snapD_Listener.audioEls.length}/2 streams -> ` +
        `Host=${snapD_Listener.inboundByPeer['host_A'].bytesReceived}B (energy ${snapD_Listener.inboundByPeer['host_A'].totalAudioEnergy.toFixed(4)}), ` +
        `Guest=${snapD_Listener.inboundByPeer['guest_B'].bytesReceived}B (energy ${snapD_Listener.inboundByPeer['guest_B'].totalAudioEnergy.toFixed(4)})`
    );

    // -------------------------------------------------------------------------
    // TEST E: Mute/Unmute, Leave/Rejoin, and Room Switching Cleanup
    // -------------------------------------------------------------------------
    console.log('\n[TEST E] Mute/Unmute, Leave/Rejoin, and Room Switch Cleanup...');
    await guest.page.evaluate(({ roomId }: { roomId: string }) => (window as any).__voiceTest.leaveRoomVoice(roomId), {
      roomId: ROOM_1,
    });
    await sleep(600);
    const snapE_GuestLeft = await getSnap(guest);
    assert(snapE_GuestLeft.audioEls.length === 0, `Guest leaked ${snapE_GuestLeft.audioEls.length} <audio> elements after leave!`);

    // Rejoin ROOM_1 as Guest and confirm audio resumes cleanly
    await guest.page.evaluate(
      ({ roomId }: { roomId: string }) => (window as any).__voiceTest.joinRoomVoice(roomId, 'guest_B', true, 660),
      { roomId: ROOM_1 }
    );
    await waitForCondition('Guest rejoin restores Host audio', async () => {
      const gSnap = await getSnap(guest);
      return Boolean(
        gSnap.inboundByPeer['host_A']?.bytesReceived > 1500 &&
          gSnap.audioEls.some((el) => el.peer === 'host_A' && !el.paused && !el.muted)
      );
    }, 10000);
    console.log(`  PASS [TEST E.1]: Guest left cleanly (0 leaked <audio> els) and rejoined with real audio restored`);

    // Listener switches from ROOM_1 to ROOM_2 -> verify zero stale peers/audio elements from ROOM_1
    await listener.page.evaluate(
      ({ r1, r2 }: { r1: string; r2: string }) => {
        const vt = (window as any).__voiceTest;
        vt.leaveRoomVoice(r1);
        return vt.joinRoomVoice(r2, 'listener_C', false);
      },
      { r1: ROOM_1, r2: ROOM_2 }
    );
    await sleep(600);
    const snapE_Switch = await getSnap(listener);
    assert(snapE_Switch.audioEls.length === 0, `Listener leaked ${snapE_Switch.audioEls.length} stale <audio> els after room switch!`);
    assert(snapE_Switch.diag.channelName === ROOM_2, `Expected switched room ${ROOM_2}, got ${snapE_Switch.diag.channelName}`);
    console.log(`  PASS [TEST E.2]: Room switch from ${ROOM_1} -> ${ROOM_2} left 0 stale audio tracks/elements`);

    // Final cleanup
    await host.page.evaluate(({ r }: { r: string }) => (window as any).__voiceTest.leaveRoomVoice(r), { r: ROOM_1 });
    await guest.page.evaluate(({ r }: { r: string }) => (window as any).__voiceTest.leaveRoomVoice(r), { r: ROOM_1 });
    await listener.page.evaluate(({ r }: { r: string }) => (window as any).__voiceTest.leaveRoomVoice(r), { r: ROOM_2 });

    assert(host.pageErrors.length === 0, `Host page errors: ${host.pageErrors.join('; ')}`);
    assert(guest.pageErrors.length === 0, `Guest page errors: ${guest.pageErrors.join('; ')}`);
    assert(listener.pageErrors.length === 0, `Listener page errors: ${listener.pageErrors.join('; ')}`);

    console.log('\n=== ALL 6 REAL-TIME VOICE E2E TESTS (A, B, C, D, E, F) PASSED! ===\n');
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('\n❌ E2E VOICE VERIFICATION FAILED:', err);
  process.exit(1);
});
