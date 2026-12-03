import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {
  CENTRAL_RELEASE_CONFIG,
  compareSemver,
  evaluateVersionCompatibility,
  getDefaultVersionPolicy,
  incrementSemverPatch,
} from '../src/shared/versionConfig';
import {
  CURRENT_ROOM_SCHEMA_VERSION,
  RoomSeatPresenceSignal,
  migratePartyRoomSchema,
  reconcileAuthoritativeRoomSeats,
} from '../src/shared/roomSchemaMigration';
import { prepareNextRelease, validateReleaseConfiguration } from './releaseManager';
import type { PartyRoom, UserProfile } from '../src/types';

const ROOT = process.cwd();

function makeUser(id: string, name: string, level = 5): UserProfile {
  return {
    id,
    displayId: `ID${id.slice(-4)}`,
    name,
    username: name.toLowerCase().replace(/\s+/g, '_'),
    avatar: '',
    bio: '',
    level,
    fansCount: '0',
    followersCount: 0,
    followingCount: 0,
    likesCount: '0',
    coins: 0,
    diamonds: 0,
    isVIP: false,
    vipLevel: 0,
    superVipLevel: 0,
  };
}

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`  [PASS] ${name}`);
  } catch (err: any) {
    console.error(`  [FAIL] ${name}`);
    console.error('        ', err?.message || err);
    process.exitCode = 1;
  }
}

console.log('\n=== Lenzo Party Version, Release & Party Seat Synchronization Verification Suite (15 Cases) ===\n');

const basePolicy = getDefaultVersionPolicy();

// 1. Current APK version matches backend
test('1. Current Android APK (v1.1.1 / 16843296) matches backend policy with zero mismatch', () => {
  const res = evaluateVersionCompatibility({
    platform: 'android',
    clientVersionName: CENTRAL_RELEASE_CONFIG.versionName,
    clientVersionCode: CENTRAL_RELEASE_CONFIG.versionCode,
    policy: basePolicy,
  });
  assert.equal(res.status, 'up_to_date');
  assert.equal(res.compatible, true);
  assert.equal(res.updateMandatory, false);
  assert.equal(res.updateRecommended, false);
  assert.ok(!res.message.toLowerCase().includes('not matching'));
});

// 2. Older supported version behaves as configured
test('2. Older supported Android build (16843295 >= min 16843293) allows entry + optional update banner', () => {
  const res = evaluateVersionCompatibility({
    platform: 'android',
    clientVersionName: '1.1.0',
    clientVersionCode: CENTRAL_RELEASE_CONFIG.versionCode - 1,
    policy: basePolicy,
  });
  assert.equal(res.status, 'update_available');
  assert.equal(res.compatible, true);
  assert.equal(res.updateRecommended, true);
  assert.equal(res.updateMandatory, false);
});

// 3. Version below minimum triggers mandatory update
test('3. Android build below minSupportedVersionCode triggers mandatory_update', () => {
  const res = evaluateVersionCompatibility({
    platform: 'android',
    clientVersionName: '1.0.8',
    clientVersionCode: CENTRAL_RELEASE_CONFIG.minSupportedVersionCode - 1,
    policy: basePolicy,
  });
  assert.equal(res.status, 'mandatory_update');
  assert.equal(res.compatible, false);
  assert.equal(res.updateMandatory, true);
});

// 4. Newer forward-compatible APK is NEVER blocked
test('4. Newer forward-compatible Android APK (versionCode + 1) is never blocked', () => {
  const res = evaluateVersionCompatibility({
    platform: 'android',
    clientVersionName: incrementSemverPatch(CENTRAL_RELEASE_CONFIG.versionName),
    clientVersionCode: CENTRAL_RELEASE_CONFIG.versionCode + 1,
    policy: basePolicy,
  });
  assert.equal(res.status, 'forward_compatible');
  assert.equal(res.compatible, true);
  assert.equal(res.updateMandatory, false);
  assert.equal(res.updateRecommended, false);
});

// 5. Version code increases by exactly +1
test('5. Version code increments by exactly +1 (history 16843295 -> 16843296 & isolated prepare 16843296 -> 16843297)', () => {
  const hist = CENTRAL_RELEASE_CONFIG.releaseHistory;
  assert.ok(hist.length >= 2, 'releaseHistory should contain previous and current releases');
  const curr = hist[hist.length - 1];
  assert.ok(curr.versionCode > curr.previousVersionCode, 'Latest release versionCode must strictly increase');
  assert.equal(curr.versionCode, CENTRAL_RELEASE_CONFIG.versionCode);
  assert.equal(curr.versionName, CENTRAL_RELEASE_CONFIG.versionName);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lenzo-rel-test-'));
  try {
    const tmpCfgPath = path.join(tmpDir, 'release-version.json');
    fs.copyFileSync(path.join(ROOT, 'release-version.json'), tmpCfgPath);

    const first = prepareNextRelease({
      configPath: tmpCfgPath,
      releaseId: 'verify-inc-1',
      changes: ['Test +1 increment'],
    });
    assert.equal(first.skippedDuplicate, false);
    assert.equal(first.previousVersionCode, CENTRAL_RELEASE_CONFIG.versionCode);
    assert.equal(first.versionCode, CENTRAL_RELEASE_CONFIG.versionCode + 1);
    assert.equal(first.versionName, incrementSemverPatch(CENTRAL_RELEASE_CONFIG.versionName));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// 6. Repeated release preparation does NOT create duplicate increments
test('6. Repeated release preparation with same releaseId is idempotent and never double-increments', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lenzo-rel-idem-'));
  try {
    const tmpCfgPath = path.join(tmpDir, 'release-version.json');
    fs.copyFileSync(path.join(ROOT, 'release-version.json'), tmpCfgPath);

    const first = prepareNextRelease({
      configPath: tmpCfgPath,
      releaseId: 'release-idempotent-check',
    });
    const second = prepareNextRelease({
      configPath: tmpCfgPath,
      releaseId: 'release-idempotent-check',
    });

    assert.equal(first.skippedDuplicate, false);
    assert.equal(second.skippedDuplicate, true);
    assert.equal(second.versionCode, first.versionCode);
    assert.equal(second.versionName, first.versionName);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// 7. Play Store / Android Gradle / package.json / CI / UI metadata synchronization
test('7. Android build.gradle, package.json, CI workflow, and SettingsScreen stay synced to release-version.json', () => {
  const validation = validateReleaseConfiguration();
  assert.equal(validation.ok, true, `Validation errors: ${validation.errors.join('; ')}`);

  const ci = fs.readFileSync(path.join(ROOT, '.github/workflows/main.yml'), 'utf8');
  assert.ok(ci.includes('release-version.json'), 'CI workflow must validate against release-version.json');
  assert.ok(!ci.includes('16843295'), 'CI workflow must not hardcode old versionCode 16843295');

  const settingsUi = fs.readFileSync(path.join(ROOT, 'src/components/screens/SettingsScreen.tsx'), 'utf8');
  assert.ok(!settingsUi.includes('16843295'), 'SettingsScreen must not hardcode old versionCode 16843295');
  assert.ok(settingsUi.includes('getDisplayVersionLabel'), 'SettingsScreen must use centralized versionService');
});

// 8. Web version checks are separate from Android versionCode & use numeric semver
test('8. Web version comparison is separated from Android versionCode and uses numeric semver (1.10.0 > 1.2.0)', () => {
  assert.equal(compareSemver('1.10.0', '1.2.0'), 1, 'Numeric semver must treat 1.10.0 > 1.2.0');
  assert.equal(compareSemver('1.1.1', '1.1.1'), 0);

  const webCurrent = evaluateVersionCompatibility({
    platform: 'web',
    clientVersionName: CENTRAL_RELEASE_CONFIG.webVersion,
    clientVersionCode: null,
    policy: basePolicy,
  });
  assert.equal(webCurrent.status, 'up_to_date');
  assert.equal(webCurrent.compatible, true);

  const webForward = evaluateVersionCompatibility({
    platform: 'web',
    clientVersionName: '2.0.0',
    clientVersionCode: null,
    policy: basePolicy,
  });
  assert.equal(webForward.status, 'forward_compatible');
  assert.equal(webForward.compatible, true);

  const webTooOld = evaluateVersionCompatibility({
    platform: 'web',
    clientVersionName: '0.9.0',
    clientVersionCode: null,
    policy: basePolicy,
  });
  assert.equal(webTooOld.status, 'mandatory_update');
  assert.equal(webTooOld.compatible, false);
});

// 9. Firebase configuration, package name, and Auth remain intact
test('9. Firebase config, Google Services, and package identity com.lenzoparty.app remain intact', () => {
  const fbCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase-applet-config.json'), 'utf8'));
  assert.ok(fbCfg.projectId && fbCfg.apiKey && fbCfg.firestoreDatabaseId);

  const capCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'capacitor.config.json'), 'utf8'));
  assert.equal(capCfg.appId, 'com.lenzoparty.app');
  assert.equal(CENTRAL_RELEASE_CONFIG.appId, 'com.lenzoparty.app');

  assert.ok(fs.existsSync(path.join(ROOT, 'android/app/google-services.json')), 'google-services.json must exist');
});

// 10. Active party room seats are preserved
test('10. Active party room seats (Host #0 and live speaking guest #2) are preserved', () => {
  const now = Date.now();
  const host = makeUser('host_1', 'Host Queen', 12);
  const speaker = makeUser('guest_active', 'Live Speaker', 8);
  const seats: (UserProfile | null)[] = [host, null, speaker, null, null, null, null, null];

  const presence = new Map<string, RoomSeatPresenceSignal>([
    [host.id, { userId: host.id, lastSeen: now - 2_000, isSpeaker: true, connected: true }],
    [speaker.id, { userId: speaker.id, lastSeen: now - 3_000, isSpeaker: true, connected: true }],
  ]);

  const result = reconcileAuthoritativeRoomSeats({
    authoritativeSeats: seats,
    maxSeats: 8,
    hostId: host.id,
    participantPresence: presence,
    backendConnectedUserIds: new Set([host.id, speaker.id]),
    activeAudioUserIds: new Set([speaker.id]),
    currentUserId: host.id,
    currentUserProfile: host,
    serverNowMs: now,
    hasAuthoritativePresenceSnapshot: true,
  });

  assert.equal(result.seats[0]?.id, host.id);
  assert.equal(result.seats[2]?.id, speaker.id);
  assert.equal(result.removedStaleSeats.length, 0);
});

// 11. Stale/orphaned seats are reconciled and removed without harming active speakers
test('11. Stale/orphaned ghost seat is removed while active speakers remain untouched', () => {
  const now = Date.now();
  const host = makeUser('host_1', 'Host Queen', 12);
  const activeGuest = makeUser('guest_live', 'Active Guest', 5);
  const ghostGuest = makeUser('guest_ghost', 'Expired Ghost', 4);

  const presence = new Map<string, RoomSeatPresenceSignal>([
    [host.id, { userId: host.id, lastSeen: now - 2_000, isSpeaker: true, connected: true }],
    [activeGuest.id, { userId: activeGuest.id, lastSeen: now - 4_000, isSpeaker: true, connected: true }],
    [ghostGuest.id, { userId: ghostGuest.id, lastSeen: now - 240_000, isSpeaker: true, connected: false }],
  ]);

  const result = reconcileAuthoritativeRoomSeats({
    authoritativeSeats: [host, null, activeGuest, null, ghostGuest, null, null, null],
    maxSeats: 8,
    hostId: host.id,
    participantPresence: presence,
    backendConnectedUserIds: new Set([host.id, activeGuest.id]),
    activeAudioUserIds: new Set([activeGuest.id]),
    currentUserId: host.id,
    currentUserProfile: host,
    serverNowMs: now,
    hasAuthoritativePresenceSnapshot: true,
  });

  assert.equal(result.seats[0]?.id, host.id);
  assert.equal(result.seats[2]?.id, activeGuest.id);
  assert.equal(result.seats[4], null, 'Expired ghost seat must be cleared');
  assert.equal(result.removedStaleSeats.length, 1);
  assert.equal(result.removedStaleSeats[0].userId, 'guest_ghost');
  assert.equal(result.removedStaleSeats[0].reason, 'heartbeat_expired');
});

// 12. No duplicate seat occupancy occurs
test('12. Duplicate seat occupancy for the same userId is deduplicated cleanly', () => {
  const now = Date.now();
  const host = makeUser('host_1', 'Host Queen', 12);
  const guest = makeUser('guest_dup', 'Duplicate Guest', 6);

  const presence = new Map<string, RoomSeatPresenceSignal>([
    [host.id, { userId: host.id, lastSeen: now - 1_000, isSpeaker: true, connected: true }],
    [guest.id, { userId: guest.id, lastSeen: now - 2_000, isSpeaker: true, connected: true }],
  ]);

  const result = reconcileAuthoritativeRoomSeats({
    authoritativeSeats: [host, guest, null, null, guest, null, null, null],
    maxSeats: 8,
    hostId: host.id,
    participantPresence: presence,
    backendConnectedUserIds: new Set([host.id, guest.id]),
    currentUserId: host.id,
    currentUserProfile: host,
    serverNowMs: now,
    hasAuthoritativePresenceSnapshot: true,
  });

  const matchingIndices = result.seats
    .map((s, idx) => (s?.id === guest.id ? idx : -1))
    .filter((idx) => idx !== -1);
  assert.deepEqual(matchingIndices, [1], 'User must only occupy a single seat');
  assert.ok(result.removedStaleSeats.some((e) => e.userId === guest.id && e.reason === 'duplicate_seat'));
});

// 13. Refresh / re-entry does NOT restore expired seats
test('13. Refreshing/re-entering room does not restore previously expired seats', () => {
  const now = Date.now();
  const host = makeUser('host_1', 'Host Queen', 12);
  const viewer = makeUser('viewer_1', 'Fresh Viewer', 2);
  const staleUser = makeUser('stale_old', 'Old App Ghost', 3);

  const firstPresence = new Map<string, RoomSeatPresenceSignal>([
    [host.id, { userId: host.id, lastSeen: now - 2_000, isSpeaker: true, connected: true }],
  ]);

  const firstPass = reconcileAuthoritativeRoomSeats({
    authoritativeSeats: [host, staleUser, null, null, null, null, null, null],
    maxSeats: 8,
    hostId: host.id,
    participantPresence: firstPresence,
    backendConnectedUserIds: new Set([host.id, viewer.id]),
    currentUserId: viewer.id,
    currentUserProfile: viewer,
    roomUpdatedAt: now - 180_000,
    serverNowMs: now,
    hasAuthoritativePresenceSnapshot: true,
  });
  assert.equal(firstPass.seats[1], null);

  const secondPresence = new Map<string, RoomSeatPresenceSignal>([
    [host.id, { userId: host.id, lastSeen: now + 5_000, isSpeaker: true, connected: true }],
    [viewer.id, { userId: viewer.id, lastSeen: now + 5_000, isSpeaker: false, connected: true }],
  ]);

  const secondPass = reconcileAuthoritativeRoomSeats({
    authoritativeSeats: firstPass.seats,
    maxSeats: 8,
    hostId: host.id,
    participantPresence: secondPresence,
    backendConnectedUserIds: new Set([host.id, viewer.id]),
    currentUserId: viewer.id,
    currentUserProfile: viewer,
    serverNowMs: now + 6_000,
    hasAuthoritativePresenceSnapshot: true,
  });
  assert.equal(secondPass.seats[1], null);
  assert.equal(secondPass.seats[0]?.id, host.id);
});

// 14. Network reconnect restores valid seated user without corrupting room
test('14. Network reconnect restores valid seated user on their seat without disturbing others', () => {
  const now = Date.now();
  const host = makeUser('host_1', 'Host Queen', 12);
  const peer = makeUser('peer_1', 'Seat 2 Peer', 7);
  const reconnectingMe = makeUser('me_user', 'Reconnecting Speaker', 9);

  const presence = new Map<string, RoomSeatPresenceSignal>([
    [host.id, { userId: host.id, lastSeen: now - 1_500, isSpeaker: true, connected: true }],
    [peer.id, { userId: peer.id, lastSeen: now - 1_500, isSpeaker: true, connected: true }],
    [reconnectingMe.id, { userId: reconnectingMe.id, lastSeen: now - 500, isSpeaker: true, connected: true }],
  ]);

  const result = reconcileAuthoritativeRoomSeats({
    authoritativeSeats: [host, null, peer, null, null, null, null, null],
    maxSeats: 8,
    hostId: host.id,
    participantPresence: presence,
    backendConnectedUserIds: new Set([host.id, peer.id, reconnectingMe.id]),
    currentUserId: reconnectingMe.id,
    currentUserProfile: reconnectingMe,
    preferredReconnectSeatIndex: 3,
    allowReconnectRestore: true,
    serverNowMs: now,
    hasAuthoritativePresenceSnapshot: true,
  });

  assert.equal(result.seats[0]?.id, host.id);
  assert.equal(result.seats[2]?.id, peer.id);
  assert.equal(result.seats[3]?.id, reconnectingMe.id);
  assert.equal(result.restoredCurrentUserSeatIndex, 3);
});

// 15. Legacy v1 room schema migrates cleanly to v2 without breaking existing rooms
test('15. Legacy v1 party room migrates cleanly to v2 preserving active users and metadata', () => {
  const host = makeUser('host_legacy', 'Legacy Host', 10);
  const guest = makeUser('guest_legacy', 'Legacy Guest', 4);
  const legacyV1Room = {
    id: 'room_legacy_101',
    displayId: '884422',
    title: 'Old Classic Room',
    category: 'Music',
    host,
    maxSeats: 8,
    seats: [host, guest, null, guest],
    participantCount: '2',
    numericParticipants: 2,
    isLocked: false,
    allowJoin: true,
    status: 'active',
    hostPresent: true,
  } as unknown as PartyRoom;

  const { room: migrated, previousSchemaVersion, migrated: didMigrate, deduplicatedCount } =
    migratePartyRoomSchema(legacyV1Room);
  assert.equal(previousSchemaVersion, 1);
  assert.equal(didMigrate, true);
  assert.equal(deduplicatedCount, 1);
  assert.equal(migrated.roomSchemaVersion, CURRENT_ROOM_SCHEMA_VERSION);
  assert.equal(migrated.seats.length, 8);
  assert.equal(migrated.seats[0]?.id, host.id);
  assert.equal(migrated.seats[1]?.id, guest.id);
  assert.equal(migrated.seats[3], null, 'Duplicate legacy seat must be removed during v1->v2 migration');
  assert.equal(migrated.title, 'Old Classic Room');
  assert.equal(migrated.displayId, '884422');
  assert.ok(migrated.seatMeta && typeof migrated.seatMeta === 'object');
});

console.log(`\nSummary: ${passed}/15 checks passed.\n`);
if (process.exitCode && process.exitCode !== 0) {
  process.exit(process.exitCode);
}
