/**
 * Automated End-to-End Regression Suite for Party Room Seat Persistence & Layout Stability.
 * Verifies:
 *  1. Host Seat #0 and seated Guests stay permanently seated across authoritative-state checks & other users entering/leaving.
 *  2. maxSeats (e.g. 16) NEVER shrinks/resizes when viewers join/leave or room settings (announcement/lock/theme) update.
 *  3. Explicit leave vacates ONLY the departing user's seat without touching Host or other seated guests.
 *  4. Source invariants guarantee zero background auto-eviction of seated speakers and full Agora live presence awareness.
 */
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';

let passed = 0;
let failed = 0;

function assert(cond: boolean, label: string, detail?: string) {
  if (cond) {
    passed++;
    console.log(`  [PASS] ${label}`);
  } else {
    failed++;
    console.error(`  [FAIL] ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

async function postJson(endpoint: string, body: Record<string, any>) {
  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function getJson(endpoint: string) {
  const res = await fetch(`${BASE_URL}${endpoint}`);
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function run() {
  console.log('=== LENZO PARTY LIVE — SEAT PERSISTENCE & LAYOUT STABILITY SUITE ===');

  const suffix = Date.now();
  const host = { id: `host_${suffix}`, name: 'Stability Host', username: '@shost', avatar: '', level: 12 };
  const guestA = { id: `guestA_${suffix}`, name: 'Guest Alpha', username: '@galpha', avatar: '', level: 5 };
  const guestB = { id: `guestB_${suffix}`, name: 'Guest Beta', username: '@gbeta', avatar: '', level: 3 };
  const viewerC = { id: `viewerC_${suffix}`, name: 'Viewer Gamma', username: '@vgamma', avatar: '', level: 1 };

  // 1. Create a 16-seat party room
  const created = await postJson('/api/rooms/create', {
    title: 'Stability QA Room',
    host,
    maxSeats: 16,
  });
  const roomId = String(created.data?.room?.id || '');
  assert(
    created.status === 200 && Boolean(roomId) && created.data?.room?.maxSeats === 16 && created.data?.room?.seats?.[0]?.id === host.id,
    '1. Created 16-seat Party Room with Host seated on Seat #0',
    JSON.stringify({ status: created.status, roomId, maxSeats: created.data?.room?.maxSeats, seat0: created.data?.room?.seats?.[0]?.id })
  );

  // 2. Join Guest A, Guest B, Viewer C and seat Guest A (#2) & Guest B (#5)
  await postJson(`/api/rooms/${roomId}/join`, { user: guestA });
  await postJson(`/api/rooms/${roomId}/join`, { user: guestB });
  await postJson(`/api/rooms/${roomId}/join`, { user: viewerC });

  const seatARes = await postJson(`/api/rooms/${roomId}/take_seat`, {
    user: guestA,
    seatIndex: 2,
    hostId: host.id,
  });
  const seatBRes = await postJson(`/api/rooms/${roomId}/take_seat`, {
    user: guestB,
    seatIndex: 5,
    hostId: host.id,
  });

  // Fallback to approve_seat if direct take_seat requires host approval
  if (seatARes.status !== 200 || seatARes.data?.room?.seats?.[2]?.id !== guestA.id) {
    await postJson(`/api/rooms/${roomId}/request_seat`, { user: guestA, seatIndex: 2 });
    await postJson(`/api/rooms/${roomId}/approve_seat`, { hostId: host.id, userId: guestA.id, seatIndex: 2 });
  }
  if (seatBRes.status !== 200 || seatBRes.data?.room?.seats?.[5]?.id !== guestB.id) {
    await postJson(`/api/rooms/${roomId}/request_seat`, { user: guestB, seatIndex: 5 });
    await postJson(`/api/rooms/${roomId}/approve_seat`, { hostId: host.id, userId: guestB.id, seatIndex: 5 });
  }

  // 3. Authoritative state preserves Host #0, Guest A #2, Guest B #5, and maxSeats = 16
  const auth1 = await getJson(`/api/rooms/${roomId}/authoritative-state`);
  assert(
    auth1.status === 200 &&
      auth1.data?.maxSeats === 16 &&
      auth1.data?.seats?.[0]?.id === host.id &&
      auth1.data?.seats?.[2]?.id === guestA.id &&
      auth1.data?.seats?.[5]?.id === guestB.id,
    '2. Authoritative state preserves Host (#0), Guest A (#2), Guest B (#5) & locked maxSeats=16',
    JSON.stringify({
      maxSeats: auth1.data?.maxSeats,
      s0: auth1.data?.seats?.[0]?.id,
      s2: auth1.data?.seats?.[2]?.id,
      s5: auth1.data?.seats?.[5]?.id,
    })
  );

  // 4. Viewer C enters & leaves — ZERO impact on seated users or maxSeats
  await postJson(`/api/rooms/${roomId}/leave`, { userId: viewerC.id });
  const auth2 = await getJson(`/api/rooms/${roomId}/authoritative-state`);
  assert(
    auth2.data?.maxSeats === 16 &&
      auth2.data?.seats?.[0]?.id === host.id &&
      auth2.data?.seats?.[2]?.id === guestA.id &&
      auth2.data?.seats?.[5]?.id === guestB.id,
    '3. Viewer Enter/Leave does not disturb Host, seated guests, or maxSeats',
    JSON.stringify({ maxSeats: auth2.data?.maxSeats })
  );

  // 5. Updating room settings (announcement/lock/theme) without maxSeats keeps maxSeats=16
  const settingsRes = await postJson(`/api/rooms/${roomId}/settings`, {
    hostId: host.id,
    announcement: 'Welcome everyone!',
    isLocked: false,
    seatTheme: 'gold',
  });
  assert(
    settingsRes.status === 200 &&
      settingsRes.data?.room?.maxSeats === 16 &&
      settingsRes.data?.room?.seats?.[0]?.id === host.id &&
      settingsRes.data?.room?.seats?.[2]?.id === guestA.id,
    '4. Room theme/announcement settings update never shrinks maxSeats or drops seats'
  );

  // 6. Explicit leave by Guest A vacates ONLY Seat #2; Host #0 and Guest B #5 stay intact
  await postJson(`/api/rooms/${roomId}/leave`, { userId: guestA.id });
  const auth3 = await getJson(`/api/rooms/${roomId}/authoritative-state`);
  assert(
    auth3.data?.seats?.[0]?.id === host.id &&
      auth3.data?.seats?.[2] === null &&
      auth3.data?.seats?.[5]?.id === guestB.id &&
      auth3.data?.maxSeats === 16,
    '5. Explicit leave by Guest A vacates ONLY Seat #2 while Host #0 and Guest B #5 stay seated'
  );

  // 7. Explicit leave by Host vacates Seat #0 cleanly
  await postJson(`/api/rooms/${roomId}/leave`, { userId: host.id });
  const auth4 = await getJson(`/api/rooms/${roomId}/authoritative-state`);
  assert(
    auth4.data?.seats?.[0] === null && auth4.data?.hostExplicitlyLeft === true && auth4.data?.seats?.[5]?.id === guestB.id,
    '6. Explicit Host leave sets hostExplicitlyLeft=true and vacates ONLY Seat #0'
  );

  // Clean up test room
  await postJson(`/api/rooms/${roomId}/end`, { hostId: host.id });

  // 8. Source code regression guards
  const serverSrc = fs.readFileSync(path.resolve('server.ts'), 'utf8');
  const audioRoomSrc = fs.readFileSync(path.resolve('src/components/screens/AudioRoomScreen.tsx'), 'utf8');

  assert(
    serverSrc.includes('if (isTransientDisconnect && (isHost || Boolean(seatedMatch)))'),
    '7. server.ts protects both Host and all seated guests from transient disconnect_timeout / heartbeat_timeout'
  );
  assert(
    !audioRoomSrc.includes('const staleSeatSweepInterval'),
    '8. AudioRoomScreen.tsx removed aggressive background staleSeatSweepInterval auto-eviction'
  );
  assert(
    audioRoomSrc.includes('const isUserConnectedInAgoraAudio') &&
      audioRoomSrc.includes('...(updatedMaxSeats !== undefined && isRoomHost ? { maxSeats: resolvedMaxSeats } : {})'),
    '9. AudioRoomScreen.tsx uses Agora live remote presence and locks maxSeats writes strictly to explicit Host seat-mode changes'
  );

  console.log(`\n=== SUMMARY: ${passed}/${passed + failed} PASSED ===`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Suite error:', err);
  process.exit(1);
});
