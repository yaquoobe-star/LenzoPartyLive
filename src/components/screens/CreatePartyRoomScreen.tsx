import React, { useState } from 'react';
import { ArrowLeft, Ban, Mic, Lock, Unlock, Loader2 } from 'lucide-react';
import type { PartyRoom, UserProfile } from '../../types';
import {
  SELECTABLE_PARTY_SEAT_COUNTS,
  getRequiredLevelForGuestSeats,
  isGuestSeatLayoutUnlocked,
  sanitizeUserLevel,
} from '../../utils/partySeatRules';
import { partyRoomService, type PartyRoomJoinPayload } from '../../services/partyRoomService';
import { DEFAULT_PARTY_THEME_ID, type PartyThemeId } from '../../config/partyRoomThemes';
import { PartyThemePicker } from '../party/PartyThemePicker';
import { formatBanCountdown } from '../../services/platformModerationService';

interface CreatePartyRoomScreenProps {
  currentUser: UserProfile;
  isAdmin?: boolean;
  onClose: () => void;
  onRoomCreated: (payload: PartyRoomJoinPayload) => void;
}

const CATEGORIES: PartyRoom['category'][] = [
  'Party',
  'Music',
  'Chat',
  'Game',
  'Friendship',
  'Dance',
];

export const CreatePartyRoomScreen: React.FC<CreatePartyRoomScreenProps> = ({
  currentUser,
  isAdmin = false,
  onClose,
  onRoomCreated,
}) => {
  const hostLevel = sanitizeUserLevel(currentUser.level);
  const [title, setTitle] = useState(`${currentUser.name}'s Party`);
  const [category, setCategory] = useState<PartyRoom['category']>('Party');
  const [guestSeatCount, setGuestSeatCount] = useState<4 | 8 | 12 | 16>(8);
  const [seatLockNotice, setSeatLockNotice] = useState<string | null>(null);
  const [allowJoin, setAllowJoin] = useState<boolean>(false);
  const [announcement, setAnnouncement] = useState('');
  const [themeId, setThemeId] = useState<PartyThemeId>(DEFAULT_PARTY_THEME_ID);
  const [customBackgroundImage, setCustomBackgroundImage] = useState<string>('');
  const [isCreating, setIsCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isPartyBanned = Boolean(
    currentUser.partyBannedUntil && currentUser.partyBannedUntil > Date.now()
  );
  const partyBanRemaining = isPartyBanned
    ? formatBanCountdown(currentUser.partyBannedUntil)
    : '';

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreating) return;
    if (currentUser.partyBannedUntil && currentUser.partyBannedUntil > Date.now()) {
      setErrorMsg(
        `Your Party Room is banned (${formatBanCountdown(currentUser.partyBannedUntil)}). ${
          currentUser.partyBanReason || 'Please wait until the ban expires.'
        }`
      );
      return;
    }
    if (!isGuestSeatLayoutUnlocked(guestSeatCount, hostLevel, isAdmin)) {
      const reqLvl = getRequiredLevelForGuestSeats(guestSeatCount);
      setErrorMsg(`${guestSeatCount} Guest Seats auto-unlocks at Level ${reqLvl} (Your Level: LV.${hostLevel}).`);
      return;
    }
    const cleanTitle = title.trim() || `${currentUser.name}'s Party`;
    setIsCreating(true);
    setErrorMsg(null);
    try {
      const payload = await partyRoomService.createRoom({
        host: currentUser,
        title: cleanTitle,
        category,
        guestSeatCount,
        maxSeats: guestSeatCount,
        allowJoin,
        announcement: announcement.trim(),
        coverImage: currentUser.avatar || '',
        themeId,
        customBackgroundImage: themeId === 'custom' ? customBackgroundImage : '',
      });
      onRoomCreated(payload);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not start Party Room. Please try again.');
      setIsCreating(false);
    }
  };

  return (
    <div className="min-h-dvh-screen w-full bg-gradient-to-b from-[#130826] via-[#0E061D] to-[#080312] text-white flex flex-col">
      {/* Compact Top App Bar */}
      <header className="sticky top-0 z-30 h-14 px-4 bg-[#120724]/85 backdrop-blur-md border-b border-purple-300/15 flex items-center justify-between">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors"
          aria-label="Back"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-base font-bold tracking-tight">Start Lenzo Party</h1>
        <div className="w-11" />
      </header>

      <form
        onSubmit={handleCreate}
        className="flex-1 w-full max-w-xl mx-auto px-4 pt-5 pb-28 space-y-6"
      >
        {isPartyBanned && (
          <div className="p-3.5 rounded-2xl bg-rose-950/75 border border-rose-500/50 text-rose-100 text-xs flex items-start gap-2.5">
            <Ban className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-1 min-w-0">
              <div className="font-extrabold text-rose-200">
                Party Room Temporarily Banned ({partyBanRemaining})
              </div>
              <p className="text-[11px] text-rose-100/85 leading-relaxed">
                {currentUser.partyBanReason || 'Your Party Room access was restricted by Lenzo Party Moderation for 24 hours.'}
              </p>
            </div>
          </div>
        )}

        {/* Host Identity Preview */}
        <div className="flex items-center gap-3.5 p-4 rounded-2xl bg-white/[0.06] backdrop-blur-md border border-purple-300/20">
          {currentUser.avatar ? (
            <img
              src={currentUser.avatar}
              alt={currentUser.name}
              className="w-14 h-14 rounded-2xl object-cover ring-2 ring-[#FA26A0]/60 shrink-0"
            />
          ) : (
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#8B20FF] to-[#FA26A0] flex items-center justify-center text-lg font-black shrink-0">
              {currentUser.name.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <label htmlFor="party-room-title" className="block text-[11px] font-semibold uppercase tracking-wider text-purple-200/70 mb-1">
              Room Title
            </label>
            <input
              id="party-room-title"
              type="text"
              maxLength={70}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Give your party room a title"
              className="w-full bg-transparent text-base font-bold text-white placeholder:text-white/35 focus:outline-none border-b border-purple-300/20 focus:border-[#C084FC] pb-1 transition-colors"
            />
          </div>
        </div>

        {/* Category Selection */}
        <section className="space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-purple-200/70">
            Category
          </h2>
          <div className="grid grid-cols-3 gap-2">
            {CATEGORIES.map((cat) => {
              const selected = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-[44px] px-3 rounded-xl text-xs font-bold border transition-colors ${
                    selected
                      ? 'bg-[#8B20FF]/80 border-[#C084FC] text-white shadow-[0_0_16px_rgba(139,32,255,0.35)]'
                      : 'bg-white/[0.05] border-purple-300/15 text-white/75 hover:bg-white/10'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </section>

        {/* Guest Seat Layout (Separate from Host & VIP cards; 12 @ LV.10, 16 @ LV.15) */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-purple-200/70">
              Guest Seats
            </h2>
            <span className="text-xs font-semibold text-purple-200/80 tabular-nums">
              Host + VIP + {guestSeatCount} Guests · LV.{hostLevel}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {SELECTABLE_PARTY_SEAT_COUNTS.map((count) => {
              const selected = guestSeatCount === count;
              const requiredLevel = getRequiredLevelForGuestSeats(count);
              const unlocked = isGuestSeatLayoutUnlocked(count, hostLevel, isAdmin);
              return (
                <button
                  key={count}
                  type="button"
                  data-testid={`create-seat-layout-${count}`}
                  onClick={() => {
                    if (!unlocked) {
                      setSeatLockNotice(
                        `${count} Guest Seats auto-unlocks at Level ${requiredLevel} (Your Level: LV.${hostLevel}).`
                      );
                      return;
                    }
                    setSeatLockNotice(null);
                    setGuestSeatCount(count);
                  }}
                  className={`relative min-h-[60px] rounded-xl border flex flex-col items-center justify-center transition-all ${
                    !unlocked
                      ? 'bg-white/[0.03] border-white/10 text-white/45 cursor-not-allowed'
                      : selected
                      ? 'bg-[#9333EA]/30 border-[#C084FC] text-white shadow-[0_0_16px_rgba(192,132,252,0.28)]'
                      : 'bg-white/[0.05] border-purple-300/15 text-white/75 hover:bg-white/10'
                  }`}
                >
                  {!unlocked && (
                    <span className="absolute -top-1.5 right-1 px-1.5 py-[1px] rounded-full bg-amber-500/25 border border-amber-400/50 text-[8px] font-black text-amber-200 flex items-center gap-0.5">
                      <Lock className="w-2 h-2" />
                      LV.{requiredLevel}
                    </span>
                  )}
                  <span className="text-sm font-black tabular-nums">{count}</span>
                  <span className="text-[10px] text-purple-200/70">
                    {unlocked ? 'Seats' : 'Locked'}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-purple-200/60">
            4 &amp; 8 Guest Seats are open for all hosts. 12 Seats auto-unlocks at <span className="text-amber-300 font-bold">LV.10</span>, 16 Seats at <span className="text-amber-300 font-bold">LV.15</span>.
          </p>
          {seatLockNotice && (
            <div className="px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-400/35 text-[11px] text-amber-200 flex items-center gap-2">
              <Lock className="w-3.5 h-3.5 shrink-0 text-amber-300" />
              <span>{seatLockNotice}</span>
            </div>
          )}
        </section>

        {/* Seat Access Mode */}
        <section className="space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#9E97AA]">
            Guest Seat Access
          </h2>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setAllowJoin(true)}
              className={`min-h-[56px] p-3 rounded-2xl border text-left flex items-center gap-3 transition-colors ${
                allowJoin
                  ? 'bg-emerald-500/15 border-emerald-400/70 text-white'
                  : 'bg-[#140D20] border-white/10 text-white/70'
              }`}
            >
              <Unlock className="w-5 h-5 text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold">Open Seats</div>
                <div className="text-[11px] text-white/55 truncate">Tap any seat to join</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setAllowJoin(false)}
              className={`min-h-[56px] p-3 rounded-2xl border text-left flex items-center gap-3 transition-colors ${
                !allowJoin
                  ? 'bg-amber-500/15 border-amber-400/70 text-white'
                  : 'bg-[#140D20] border-white/10 text-white/70'
              }`}
            >
              <Lock className="w-5 h-5 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold">Host Approval</div>
                <div className="text-[11px] text-white/55 truncate">Approve seat requests</div>
              </div>
            </button>
          </div>
        </section>

        {/* Room Theme & Background */}
        <section className="space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-purple-200/70">
            Room Theme &amp; Background
          </h2>
          <PartyThemePicker
            selectedThemeId={themeId}
            customBackgroundImage={customBackgroundImage}
            compact={true}
            onSelectTheme={(nextId, customUrl) => {
              setThemeId(nextId);
              setCustomBackgroundImage(nextId === 'custom' ? customUrl || '' : '');
            }}
          />
        </section>

        {/* Optional Announcement */}
        <section className="space-y-2">
          <label htmlFor="party-room-announcement" className="block text-xs font-semibold uppercase tracking-wider text-[#9E97AA]">
            Room Notice (Optional)
          </label>
          <textarea
            id="party-room-announcement"
            rows={2}
            maxLength={240}
            value={announcement}
            onChange={(e) => setAnnouncement(e.target.value)}
            placeholder="Welcome message or room rules..."
            className="w-full rounded-2xl bg-[#140D20] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#FA26A0] resize-none"
          />
        </section>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        {/* Sticky Bottom CTA */}
        <div className="fixed bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-[#090611] via-[#090611]/95 to-transparent">
          <div className="max-w-xl mx-auto">
            <button
              type="submit"
              disabled={isCreating || isPartyBanned}
              className="w-full h-12 rounded-2xl bg-gradient-to-r from-[#8B20FF] to-[#FA26A0] hover:brightness-110 active:scale-[0.98] disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#FA26A0]/25 transition-all"
            >
              {isPartyBanned ? (
                <>
                  <Ban className="w-4 h-4" />
                  <span>Party Banned ({partyBanRemaining})</span>
                </>
              ) : isCreating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Starting Party Room...</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4" />
                  <span>Start Party Room</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
