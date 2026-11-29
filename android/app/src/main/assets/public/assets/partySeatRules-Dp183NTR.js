// src/utils/partySeatRules.ts
var PARTY_SEAT_TIERS = [
	{
		tierNumber: 1,
		tierLabel: "Level 1",
		maxSeats: 5,
		minLevel: 0,
		title: "5 Seats",
		shortLabel: "5 Seats",
		description: "Compact 5-seat party stage"
	},
	{
		tierNumber: 2,
		tierLabel: "Level 2",
		maxSeats: 8,
		minLevel: 0,
		title: "8 Seats",
		shortLabel: "8 Seats",
		description: "All 8 party seats unlocked by default"
	},
	{
		tierNumber: 3,
		tierLabel: "Level 3",
		maxSeats: 16,
		minLevel: 20,
		title: "16 Seats",
		shortLabel: "16 Seats",
		description: "Full 16-seat party stage (unlocks at Lv.20)"
	}
];
function sanitizeUserLevel(rawLevel) {
	if (typeof rawLevel !== "number" || !Number.isFinite(rawLevel)) return 0;
	return Math.max(0, Math.floor(rawLevel));
}
function getAllowedSeatTierForLevel(rawHostLevel) {
	const hostLevel = sanitizeUserLevel(rawHostLevel);
	const isCoHostSeatUnlocked = true;
	const canSelect8Seats = true;
	const canSelect16Seats = hostLevel >= 20;
	const unlockedOptions = [5, 8];
	if (canSelect16Seats) unlockedOptions.push(16);
	return {
		hostLevel,
		maxUnlockedSeats: canSelect16Seats ? 16 : 8,
		isCoHostSeatUnlocked,
		canSelect8Seats,
		canSelect16Seats,
		unlockedOptions
	};
}
function isSeatModeUnlockedForLevel(seats, rawHostLevel) {
	const hostLevel = sanitizeUserLevel(rawHostLevel);
	if (seats === 16) return hostLevel >= 20;
	if (seats === 8) return true;
	return true;
}
function clampPartyMaxSeatsForHostLevel(requestedSeats, rawHostLevel) {
	const hostLevel = sanitizeUserLevel(rawHostLevel);
	const num = Number(requestedSeats);
	if (num === 16 && hostLevel >= 20) return 16;
	if (num === 8) return 8;
	if (num === 5 || num === 4) return 5;
	return getAllowedSeatTierForLevel(hostLevel).maxUnlockedSeats;
}
/**
* Normalizes a party room's seat count.
* Whenever `hostLevel` is provided, clamps `maxSeats` to the host's unlocked tier:
* - Lv.0–19 => 5 or 8 seats (all 8 seats unlocked by default at Lv.0)
* - Lv.20+  => 5, 8, or 16 seats
*/
function normalizePartyMaxSeats(raw, hostLevel) {
	if (typeof hostLevel === "number" && Number.isFinite(hostLevel)) return clampPartyMaxSeatsForHostLevel(raw, hostLevel);
	const num = Number(raw);
	if (num === 16) return 16;
	if (num === 8) return 8;
	if (num === 5 || num === 4) return 5;
	return 8;
}
/**
* Seat #2 (index 1, directly beside the Host) is unlocked by default for all host levels.
*/
function isSeatLockedByHostLevel(_seatIndex, _rawHostLevel) {
	return false;
}
/**
* Checks whether a seat index is within the host's unlocked seat tier AND not level-locked.
*/
function isSeatIndexAllowedForRoom(seatIndex, maxSeats, rawHostLevel) {
	if (typeof seatIndex !== "number" || !Number.isInteger(seatIndex) || seatIndex < 0) return false;
	if (seatIndex >= clampPartyMaxSeatsForHostLevel(maxSeats, rawHostLevel)) return false;
	if (isSeatLockedByHostLevel(seatIndex, rawHostLevel)) return false;
	return true;
}
/**
* Deduplicates a seat array so every user ID occupies AT MOST ONE seat
* and every seat slot holds AT MOST ONE user (or null).
* When a user appears in multiple slots, keeps the preferred slot (earliest by default,
* or latest when `preferLatest` is true) and clears duplicates.
*/
function deduplicatePartySeats(rawSeats, targetLength, preferLatest = false) {
	const arr = Array.isArray(rawSeats) ? rawSeats : [];
	const len = typeof targetLength === "number" && targetLength > 0 ? targetLength : arr.length;
	const next = Array(len).fill(null);
	const seenIds = /* @__PURE__ */ new Set();
	if (preferLatest) for (let i = Math.min(len, arr.length) - 1; i >= 0; i--) {
		const seat = arr[i];
		if (!seat) continue;
		const uid = typeof seat === "object" && seat && "id" in seat ? String(seat.id || "").trim() : "";
		if (uid) {
			if (seenIds.has(uid)) continue;
			seenIds.add(uid);
		}
		next[i] = seat;
	}
	else for (let i = 0; i < Math.min(len, arr.length); i++) {
		const seat = arr[i];
		if (!seat) continue;
		const uid = typeof seat === "object" && seat && "id" in seat ? String(seat.id || "").trim() : "";
		if (uid) {
			if (seenIds.has(uid)) continue;
			seenIds.add(uid);
		}
		next[i] = seat;
	}
	return next;
}
/**
* Sanitizes a room's seat array so its length matches the host's clamped `maxSeats`,
* every user appears in at most one seat, and locked seats remain empty.
*/
function sanitizePartySeatsForHostLevel(rawSeats, maxSeats, rawHostLevel) {
	const safeMax = clampPartyMaxSeatsForHostLevel(maxSeats, rawHostLevel);
	const next = Array(safeMax).fill(null);
	const seenIds = /* @__PURE__ */ new Set();
	if (Array.isArray(rawSeats)) for (let i = 0; i < Math.min(safeMax, rawSeats.length); i++) {
		const occupant = rawSeats[i];
		if (occupant && !isSeatLockedByHostLevel(i, rawHostLevel)) {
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
* Counts currently occupied valid (non-level-locked, in-bounds) seats.
*/
function countActiveOccupiedSeats(rawSeats, maxSeats, rawHostLevel) {
	const safeMax = clampPartyMaxSeatsForHostLevel(maxSeats, rawHostLevel);
	if (!Array.isArray(rawSeats)) return 0;
	let count = 0;
	const seenIds = /* @__PURE__ */ new Set();
	for (let i = 0; i < Math.min(safeMax, rawSeats.length); i++) {
		const occupant = rawSeats[i];
		if (occupant && !isSeatLockedByHostLevel(i, rawHostLevel)) {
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
* Returns the number of usable (non-level-locked) seats in the room.
* All 5 base seats (including Seat #2) are available by default for all host levels.
*/
function getActiveSeatCapacity(maxSeats, rawHostLevel) {
	return clampPartyMaxSeatsForHostLevel(maxSeats, sanitizeUserLevel(rawHostLevel));
}
/**
* Enforces seat-tier clamping, deduplication, and locked-seat stripping on any PartyRoom object.
*/
function enforcePartyRoomSeatPolicy(room) {
	const hostLevel = sanitizeUserLevel(room?.host?.level);
	const storedValidMax = typeof room?.maxSeats === "number" && [
		5,
		8,
		16
	].includes(room.maxSeats) ? room.maxSeats : clampPartyMaxSeatsForHostLevel(room?.maxSeats, hostLevel);
	const rawSeats = Array.isArray(room?.seats) ? room.seats : void 0;
	const safeMaxSeats = Math.max(storedValidMax, rawSeats ? rawSeats.length : 0);
	const safeSeats = rawSeats ? deduplicatePartySeats(rawSeats, safeMaxSeats) : void 0;
	return {
		...room,
		maxSeats: safeMaxSeats,
		...safeSeats !== void 0 ? { seats: safeSeats } : {}
	};
}
export { enforcePartyRoomSeatPolicy as a, isSeatIndexAllowedForRoom as c, normalizePartyMaxSeats as d, sanitizePartySeatsForHostLevel as f, deduplicatePartySeats as i, isSeatLockedByHostLevel as l, clampPartyMaxSeatsForHostLevel as n, getActiveSeatCapacity as o, sanitizeUserLevel as p, countActiveOccupiedSeats as r, getAllowedSeatTierForLevel as s, PARTY_SEAT_TIERS as t, isSeatModeUnlockedForLevel as u };
