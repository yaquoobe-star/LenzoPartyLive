// src/utils/partySeatRules.ts
var VALID_PARTY_SEAT_COUNTS = [
	4,
	5,
	6,
	8,
	10,
	12,
	16
];
var PARTY_SEAT_TIERS = [
	{
		tierNumber: 1,
		tierLabel: "4 Seats",
		maxSeats: 4,
		minLevel: 0,
		title: "4 Seats",
		shortLabel: "4 Seats",
		description: "Intimate 4-seat VIP party stage"
	},
	{
		tierNumber: 2,
		tierLabel: "6 Seats",
		maxSeats: 6,
		minLevel: 0,
		title: "6 Seats",
		shortLabel: "6 Seats",
		description: "Balanced 6-seat party stage"
	},
	{
		tierNumber: 3,
		tierLabel: "8 Seats",
		maxSeats: 8,
		minLevel: 0,
		title: "8 Seats",
		shortLabel: "8 Seats",
		description: "Classic 8-seat party stage"
	},
	{
		tierNumber: 4,
		tierLabel: "16 Seats",
		maxSeats: 16,
		minLevel: 0,
		title: "16 Seats",
		shortLabel: "16 Seats",
		description: "Grand 16-seat mega party stage"
	}
];
function makeSeatId(seatIndex) {
	return `seat_${Math.max(0, Math.floor(seatIndex))}`;
}
function isValidPartySeatCount(value) {
	return typeof value === "number" && VALID_PARTY_SEAT_COUNTS.includes(value);
}
function sanitizeUserLevel(rawLevel) {
	if (typeof rawLevel !== "number" || !Number.isFinite(rawLevel)) return 0;
	return Math.max(0, Math.floor(rawLevel));
}
function getAllowedSeatTierForLevel(rawHostLevel) {
	return {
		hostLevel: sanitizeUserLevel(rawHostLevel),
		maxUnlockedSeats: 16,
		isCoHostSeatUnlocked: true,
		canSelect8Seats: true,
		canSelect16Seats: true,
		unlockedOptions: [
			4,
			6,
			8,
			16
		]
	};
}
/**
* Normalizes a requested seat count to a supported party room capacity (4, 5, 6, 8, 10, 12, or 16).
* CRITICAL: Never clamps 16 -> 8 or 4 -> 5 based on host level, so existing rooms and seated
* participants are NEVER truncated or dropped during synchronization.
*/
function clampPartyMaxSeatsForHostLevel(requestedSeats, _rawHostLevel) {
	const num = Number(requestedSeats);
	if (Number.isFinite(num)) {
		if (VALID_PARTY_SEAT_COUNTS.includes(num)) return num;
		if (num > 12) return 16;
		if (num > 10) return 12;
		if (num > 8) return 10;
		if (num > 6) return 8;
		if (num > 5) return 6;
		if (num === 5) return 5;
		if (num > 0 && num <= 4) return 4;
	}
	return 8;
}
function normalizePartyMaxSeats(raw, hostLevel) {
	return clampPartyMaxSeatsForHostLevel(raw, hostLevel);
}
/**
* Resolves a safe seat capacity that NEVER truncates any currently occupied seat.
*/
function resolveSafeMaxSeats(requestedSeats, rawSeats, fallback = 8) {
	const requested = isValidPartySeatCount(Number(requestedSeats)) ? Number(requestedSeats) : requestedSeats !== void 0 && requestedSeats !== null && Number.isFinite(Number(requestedSeats)) ? clampPartyMaxSeatsForHostLevel(Number(requestedSeats)) : fallback;
	let highestOccupiedIndex = -1;
	if (Array.isArray(rawSeats)) {
		for (let i = rawSeats.length - 1; i >= 0; i--) if (rawSeats[i]) {
			highestOccupiedIndex = i;
			break;
		}
	}
	const minRequired = highestOccupiedIndex + 1;
	if (requested >= minRequired) return requested;
	for (const tier of VALID_PARTY_SEAT_COUNTS) if (tier >= minRequired) return tier;
	return 16;
}
/**
* Seat #2 (index 1) and all non-host seats are unlocked by default.
*/
function isSeatLockedByHostLevel(_seatIndex, _rawHostLevel) {
	return false;
}
/**
* Checks whether a seat index is within the room's active capacity.
*/
function isSeatIndexAllowedForRoom(seatIndex, maxSeats, rawHostLevel) {
	if (typeof seatIndex !== "number" || !Number.isInteger(seatIndex) || seatIndex < 0) return false;
	return seatIndex < clampPartyMaxSeatsForHostLevel(maxSeats, rawHostLevel);
}
/**
* Returns deterministic responsive layout configuration for 4, 5, 6, 8, 10, 12, and 16 seats
* designed to fit cleanly inside the upper 70% Party Room viewport with zero overflow.
*/
function getSeatLayoutConfig(maxSeats) {
	switch (clampPartyMaxSeatsForHostLevel(maxSeats)) {
		case 4: return {
			maxSeats: 4,
			sizeTier: "4",
			heroCount: 2,
			gridCols: 2,
			rowCount: 1
		};
		case 5: return {
			maxSeats: 5,
			sizeTier: "5",
			heroCount: 2,
			gridCols: 3,
			rowCount: 1
		};
		case 6: return {
			maxSeats: 6,
			sizeTier: "6",
			heroCount: 2,
			gridCols: 4,
			rowCount: 1
		};
		case 8: return {
			maxSeats: 8,
			sizeTier: "8",
			heroCount: 2,
			gridCols: 3,
			rowCount: 2
		};
		case 10: return {
			maxSeats: 10,
			sizeTier: "10",
			heroCount: 2,
			gridCols: 4,
			rowCount: 2
		};
		case 12: return {
			maxSeats: 12,
			sizeTier: "12",
			heroCount: 2,
			gridCols: 5,
			rowCount: 2
		};
		default: return {
			maxSeats: 16,
			sizeTier: "16",
			heroCount: 2,
			gridCols: 5,
			rowCount: 3
		};
	}
}
/**
* Deduplicates a seat array so every user ID occupies AT MOST ONE seat
* and every seat slot holds AT MOST ONE user (or null).
* Seat #0 (Host Throne) is strictly preserved for `hostId` whenever `hostId` is provided.
*/
function deduplicatePartySeats(rawSeats, targetLength, preferLatest = false, hostId) {
	const arr = Array.isArray(rawSeats) ? rawSeats : [];
	const len = typeof targetLength === "number" && targetLength > 0 ? targetLength : arr.length;
	const next = Array(len).fill(null);
	const seenIds = /* @__PURE__ */ new Set();
	const cleanHostId = typeof hostId === "string" ? hostId.trim() : "";
	if (len > 0 && arr[0]) {
		const uid0 = typeof arr[0] === "object" && arr[0] && "id" in arr[0] ? String(arr[0].id || "").trim() : "";
		if (!cleanHostId || uid0 === cleanHostId) {
			if (uid0) seenIds.add(uid0);
			next[0] = arr[0];
		}
	}
	if (preferLatest) for (let i = Math.min(len, arr.length) - 1; i >= 0; i--) {
		if (i === 0 && next[0]) continue;
		const seat = arr[i];
		if (!seat) continue;
		const uid = typeof seat === "object" && seat && "id" in seat ? String(seat.id || "").trim() : "";
		if (i === 0 && cleanHostId && uid && uid !== cleanHostId) continue;
		if (uid) {
			if (seenIds.has(uid)) continue;
			seenIds.add(uid);
		}
		next[i] = seat;
	}
	else for (let i = 0; i < Math.min(len, arr.length); i++) {
		if (i === 0 && next[0]) continue;
		const seat = arr[i];
		if (!seat) continue;
		const uid = typeof seat === "object" && seat && "id" in seat ? String(seat.id || "").trim() : "";
		if (i === 0 && cleanHostId && uid && uid !== cleanHostId) continue;
		if (uid) {
			if (seenIds.has(uid)) continue;
			seenIds.add(uid);
		}
		next[i] = seat;
	}
	return next;
}
/**
* Builds persistent seat metadata keyed by stable seatId (`seat_0` .. `seat_N`),
* preserving `joinedAt` timestamps for unchanged occupants.
*/
function buildSeatMetadataMap(seats, hostId, mutedSeatIndices, previousMeta, now = Date.now()) {
	const mutedSet = new Set(Array.isArray(mutedSeatIndices) ? mutedSeatIndices : []);
	const meta = {};
	for (let idx = 0; idx < seats.length; idx++) {
		const seatId = makeSeatId(idx);
		const occupant = seats[idx];
		const uid = occupant && typeof occupant === "object" && "id" in occupant ? String(occupant.id || "").trim() || null : null;
		const prev = previousMeta?.[seatId];
		const sameOccupant = Boolean(uid && prev?.occupiedByUserId === uid);
		meta[seatId] = {
			seatId,
			seatPosition: idx,
			occupiedByUserId: uid,
			joinedAt: uid ? sameOccupant && typeof prev?.joinedAt === "number" ? prev.joinedAt : now : null,
			audioStatus: uid ? sameOccupant && prev?.audioStatus && prev.audioStatus !== "idle" ? prev.audioStatus : "connected" : "idle",
			isMicMuted: uid ? mutedSet.has(idx) : false,
			isHostSeat: idx === 0 || Boolean(hostId && uid && uid === hostId)
		};
	}
	return meta;
}
/**
* Pure atomic seat assignment engine:
* - Permanently reserves Seat #0 (`seat_0`) exclusively for `hostId`.
* - Never overwrites or displaces an already-occupied seat.
* - Never shifts or reorders existing participants.
* - If user already sits in a seat and `autoAssign` is requested, keeps them in place.
* - If no seats are vacant, returns `{ ok: false, full: true }` without mutating any seat.
*/
function assignSeatAtomically(params) {
	const { seats: rawSeats, maxSeats: rawMax, hostId, user, targetSeatIndex, autoAssign = false, mutedSeatIndices, existingMeta, now = Date.now() } = params;
	const cleanHostId = typeof hostId === "string" ? hostId.trim() : "";
	const safeMax = resolveSafeMaxSeats(rawMax, rawSeats);
	const nextSeats = deduplicatePartySeats(rawSeats, safeMax, false, cleanHostId);
	const isHostUser = Boolean(cleanHostId && user.id === cleanHostId);
	const existingIdx = nextSeats.findIndex((s) => s?.id === user.id);
	let chosenIdx = -1;
	if (typeof targetSeatIndex === "number" && Number.isInteger(targetSeatIndex)) {
		if (targetSeatIndex < 0 || targetSeatIndex >= safeMax) return {
			ok: false,
			assignedSeatIndex: -1,
			seats: nextSeats,
			seatMeta: buildSeatMetadataMap(nextSeats, cleanHostId, mutedSeatIndices, existingMeta, now),
			error: "Selected seat is outside this room layout."
		};
		if (targetSeatIndex === 0 && cleanHostId && !isHostUser) {
			if (!autoAssign) return {
				ok: false,
				conflict: true,
				assignedSeatIndex: -1,
				seats: nextSeats,
				seatMeta: buildSeatMetadataMap(nextSeats, cleanHostId, mutedSeatIndices, existingMeta, now),
				error: "Seat #1 is permanently reserved for the Room Host."
			};
		} else chosenIdx = targetSeatIndex;
	}
	if (chosenIdx >= 0) {
		const occupant = nextSeats[chosenIdx];
		if (occupant && occupant.id !== user.id) {
			if (!autoAssign) return {
				ok: false,
				conflict: true,
				assignedSeatIndex: -1,
				seats: nextSeats,
				seatMeta: buildSeatMetadataMap(nextSeats, cleanHostId, mutedSeatIndices, existingMeta, now),
				error: `Seat #${chosenIdx + 1} is already occupied.`
			};
			chosenIdx = -1;
		}
	}
	if (chosenIdx < 0) {
		if (existingIdx >= 0 && !(existingIdx === 0 && cleanHostId && !isHostUser)) chosenIdx = existingIdx;
		else if (isHostUser && (!nextSeats[0] || nextSeats[0]?.id === user.id)) chosenIdx = 0;
		else {
			const startIdx = cleanHostId && !isHostUser ? 1 : 0;
			for (let i = startIdx; i < safeMax; i++) if (!nextSeats[i]) {
				chosenIdx = i;
				break;
			}
		}
	}
	if (chosenIdx < 0) return {
		ok: false,
		full: true,
		assignedSeatIndex: -1,
		seats: nextSeats,
		seatMeta: buildSeatMetadataMap(nextSeats, cleanHostId, mutedSeatIndices, existingMeta, now),
		error: "All seats are currently full."
	};
	if (existingIdx >= 0 && existingIdx !== chosenIdx && nextSeats[existingIdx]?.id === user.id) nextSeats[existingIdx] = null;
	nextSeats[chosenIdx] = user;
	return {
		ok: true,
		assignedSeatIndex: chosenIdx,
		seats: nextSeats,
		seatMeta: buildSeatMetadataMap(nextSeats, cleanHostId, mutedSeatIndices, existingMeta, now)
	};
}
/**
* Pure atomic seat release:
* - Clears ONLY the seat(s) occupied by `targetUserId`.
* - Permanently protects `hostId` from being removed by any non-host actor.
* - Never shifts, reorders, or affects any other seated participant.
*/
function releaseSeatByUserId(params) {
	const { seats: rawSeats, maxSeats: rawMax, hostId, targetUserId, actorUserId, mutedSeatIndices = [], existingMeta, now = Date.now() } = params;
	const cleanHostId = typeof hostId === "string" ? hostId.trim() : "";
	const safeMax = resolveSafeMaxSeats(rawMax, rawSeats);
	const nextSeats = deduplicatePartySeats(rawSeats, safeMax, false, cleanHostId);
	if (cleanHostId && targetUserId === cleanHostId && actorUserId && actorUserId !== cleanHostId) return {
		ok: false,
		changed: false,
		clearedIndices: [],
		seats: nextSeats,
		mutedSeatIndices: [...mutedSeatIndices],
		seatMeta: buildSeatMetadataMap(nextSeats, cleanHostId, mutedSeatIndices, existingMeta, now),
		error: "The Room Host cannot be removed from the Host seat."
	};
	const clearedIndices = [];
	for (let i = 0; i < nextSeats.length; i++) if (nextSeats[i]?.id === targetUserId) {
		nextSeats[i] = null;
		clearedIndices.push(i);
	}
	const clearedSet = new Set(clearedIndices);
	const nextMuted = mutedSeatIndices.filter((idx) => !clearedSet.has(idx) && idx < safeMax);
	return {
		ok: true,
		changed: clearedIndices.length > 0,
		clearedIndices,
		seats: nextSeats,
		mutedSeatIndices: nextMuted,
		seatMeta: buildSeatMetadataMap(nextSeats, cleanHostId, nextMuted, existingMeta, now)
	};
}
/**
* Safely merges incoming seat snapshots without ever wiping, shifting, or displacing
* existing seated participants on stale/partial Express WebSocket broadcasts.
*
* When `incomingIsAuthoritative` is true (Firestore room doc snapshot or direct transaction return),
* it applies the exact authoritative seat array while still enforcing Seat #0 Host exclusivity
* and deduplication.
*
* When `incomingIsAuthoritative` is false (Express WS snapshot), it NEVER removes or shifts an
* already-seated user from `currentSeats` and only fills vacant slots or updates profile metadata
* in-place.
*/
function mergeAuthoritativeSeats(params) {
	const { currentSeats, incomingSeats, maxSeats: rawMax, hostId, hostProfile, incomingIsAuthoritative, hostExplicitlyLeft = false } = params;
	const cleanHostId = typeof hostId === "string" ? hostId.trim() : "";
	const safeMax = resolveSafeMaxSeats(rawMax, incomingIsAuthoritative ? incomingSeats : [...currentSeats || [], ...incomingSeats || []]);
	if (incomingIsAuthoritative) {
		const clean = deduplicatePartySeats(incomingSeats, safeMax, false, cleanHostId);
		if (cleanHostId && !hostExplicitlyLeft && !clean[0] && !clean.some((s) => s?.id === cleanHostId) && currentSeats?.[0]?.id === cleanHostId) clean[0] = hostProfile && hostProfile.id === cleanHostId ? hostProfile : currentSeats[0];
		return clean;
	}
	const base = deduplicatePartySeats(currentSeats, safeMax, false, cleanHostId);
	const incoming = deduplicatePartySeats(incomingSeats, safeMax, false, cleanHostId);
	const existingUserPositions = /* @__PURE__ */ new Map();
	base.forEach((s, idx) => {
		if (s?.id) existingUserPositions.set(s.id, idx);
	});
	const merged = [...base];
	for (let i = 0; i < safeMax; i++) {
		const inc = incoming[i];
		if (!inc?.id) continue;
		if (i === 0 && cleanHostId && inc.id !== cleanHostId) continue;
		const existingPos = existingUserPositions.get(inc.id);
		if (existingPos !== void 0) {
			merged[existingPos] = {
				...merged[existingPos],
				...inc
			};
			continue;
		}
		if (!merged[i]) {
			merged[i] = inc;
			existingUserPositions.set(inc.id, i);
		}
	}
	return merged;
}
/**
* Safely resizes a party room's seat layout without ever evicting an occupied seat.
*/
function resizePartySeatsSafely(currentSeats, requestedMaxSeats, hostId) {
	const safeMax = resolveSafeMaxSeats(requestedMaxSeats, currentSeats);
	return {
		maxSeats: safeMax,
		seats: deduplicatePartySeats(currentSeats, safeMax, false, hostId)
	};
}
/**
* Sanitizes a room's seat array so its length matches the resolved `maxSeats`
* and every user appears in at most one seat (preserving all occupied seats).
*/
function sanitizePartySeatsForHostLevel(rawSeats, maxSeats, _rawHostLevel) {
	const safeMax = resolveSafeMaxSeats(maxSeats, rawSeats);
	const next = Array(safeMax).fill(null);
	const seenIds = /* @__PURE__ */ new Set();
	if (Array.isArray(rawSeats)) for (let i = 0; i < Math.min(safeMax, rawSeats.length); i++) {
		const occupant = rawSeats[i];
		if (occupant) {
			const uid = typeof occupant === "object" && occupant && "id" in occupant ? String(occupant.id || "").trim() : "";
			if (uid) {
				if (seenIds.has(uid)) continue;
				seenIds.add(uid);
			}
			next[i] = occupant;
		}
	}
	return next;
}
/**
* Counts currently occupied valid (in-bounds, unique) seats.
*/
function countActiveOccupiedSeats(rawSeats, maxSeats, _rawHostLevel) {
	const safeMax = resolveSafeMaxSeats(maxSeats, rawSeats);
	if (!Array.isArray(rawSeats)) return 0;
	let count = 0;
	const seenIds = /* @__PURE__ */ new Set();
	for (let i = 0; i < Math.min(safeMax, rawSeats.length); i++) {
		const occupant = rawSeats[i];
		if (occupant) {
			const uid = typeof occupant === "object" && occupant && "id" in occupant ? String(occupant.id || "").trim() : "";
			if (uid) {
				if (seenIds.has(uid)) continue;
				seenIds.add(uid);
			}
			count++;
		}
	}
	return count;
}
/**
* Returns the usable seat capacity of the room.
*/
function getActiveSeatCapacity(maxSeats, _rawHostLevel) {
	return clampPartyMaxSeatsForHostLevel(maxSeats);
}
/**
* Enforces valid seat capacity (4, 5, 6, 8, 10, 12, 16), deduplication,
* and permanent Host Seat #0 protection on any PartyRoom object.
*/
function enforcePartyRoomSeatPolicy(room) {
	const rawSeats = Array.isArray(room?.seats) ? room.seats : void 0;
	const safeMaxSeats = resolveSafeMaxSeats(room?.maxSeats, rawSeats, 8);
	const safeSeats = rawSeats ? deduplicatePartySeats(rawSeats, safeMaxSeats, false, room?.host?.id) : void 0;
	return {
		...room,
		maxSeats: safeMaxSeats,
		...safeSeats !== void 0 ? { seats: safeSeats } : {}
	};
}
export { resizePartySeatsSafely as _, clampPartyMaxSeatsForHostLevel as a, sanitizeUserLevel as b, enforcePartyRoomSeatPolicy as c, getSeatLayoutConfig as d, isSeatIndexAllowedForRoom as f, releaseSeatByUserId as g, normalizePartyMaxSeats as h, buildSeatMetadataMap as i, getActiveSeatCapacity as l, mergeAuthoritativeSeats as m, VALID_PARTY_SEAT_COUNTS as n, countActiveOccupiedSeats as o, isSeatLockedByHostLevel as p, assignSeatAtomically as r, deduplicatePartySeats as s, PARTY_SEAT_TIERS as t, getAllowedSeatTierForLevel as u, resolveSafeMaxSeats as v, sanitizePartySeatsForHostLevel as y };
