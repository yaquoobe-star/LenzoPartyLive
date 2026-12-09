import sunsetImg from '../assets/images/party_bg_sunset_1796800834956.jpg';
import lateNightImg from '../assets/images/party_bg_late_night_1796800835117.jpg';
import seaViewImg from '../assets/images/party_bg_sea_view_1796800837442.jpg';
import gardenImg from '../assets/images/party_bg_garden_1796800838560.jpg';
import buildingsImg from '../assets/images/party_bg_buildings_1796800837375.jpg';
import tajMahalImg from '../assets/images/party_bg_taj_mahal_1796800838143.jpg';

export type PartyThemeId =
  | 'sunset'
  | 'late_night'
  | 'sea_view'
  | 'garden'
  | 'buildings'
  | 'taj_mahal'
  | 'royal_violet'
  | 'aurora_sky'
  | 'desert_moon'
  | 'sakura_night'
  | 'custom';

export interface PartyRoomTheme {
  id: Exclude<PartyThemeId, 'custom'>;
  name: string;
  subtitle: string;
  image?: string;
  /** CSS background fallback & gradient for non-photo themes or while photo loads */
  backdropStyle: string;
  /** Contrast scrim over photo backgrounds to guarantee WCAG AA white text legibility */
  scrimClass: string;
  accentGlowClass: string;
}

export const DEFAULT_PARTY_THEME_ID: PartyThemeId = 'royal_violet';

export const PARTY_ROOM_THEMES: PartyRoomTheme[] = [
  {
    id: 'sunset',
    name: 'Sunset',
    subtitle: 'Golden horizon & lanterns',
    image: sunsetImg,
    backdropStyle:
      'radial-gradient(ellipse at top, rgba(251,146,60,0.42) 0%, rgba(124,45,18,0.88) 45%, rgba(18,7,28,1) 100%)',
    scrimClass: 'bg-gradient-to-b from-[#17091F]/65 via-[#14071A]/38 to-[#0B0414]/82',
    accentGlowClass: 'bg-amber-500/20',
  },
  {
    id: 'late_night',
    name: 'Late Night',
    subtitle: 'Starry moon & fireflies',
    image: lateNightImg,
    backdropStyle:
      'radial-gradient(ellipse at top, rgba(99,102,241,0.38) 0%, rgba(23,18,58,0.92) 48%, rgba(8,6,22,1) 100%)',
    scrimClass: 'bg-gradient-to-b from-[#08061A]/60 via-[#0E0926]/32 to-[#070414]/80',
    accentGlowClass: 'bg-indigo-500/20',
  },
  {
    id: 'sea_view',
    name: 'Sea View',
    subtitle: 'Moonlit ocean & pier',
    image: seaViewImg,
    backdropStyle:
      'radial-gradient(ellipse at top, rgba(14,165,233,0.36) 0%, rgba(12,45,72,0.90) 48%, rgba(6,15,32,1) 100%)',
    scrimClass: 'bg-gradient-to-b from-[#061326]/62 via-[#07182B]/34 to-[#050C1B]/82',
    accentGlowClass: 'bg-sky-500/20',
  },
  {
    id: 'garden',
    name: 'Garden',
    subtitle: 'Rose arch & warm lights',
    image: gardenImg,
    backdropStyle:
      'radial-gradient(ellipse at top, rgba(16,185,129,0.32) 0%, rgba(19,42,36,0.92) 48%, rgba(9,16,18,1) 100%)',
    scrimClass: 'bg-gradient-to-b from-[#081518]/60 via-[#0A181B]/34 to-[#070E12]/82',
    accentGlowClass: 'bg-emerald-500/20',
  },
  {
    id: 'buildings',
    name: 'Buildings',
    subtitle: 'Night city skyline',
    image: buildingsImg,
    backdropStyle:
      'radial-gradient(ellipse at top, rgba(245,158,11,0.28) 0%, rgba(24,20,46,0.92) 48%, rgba(9,9,18,1) 100%)',
    scrimClass: 'bg-gradient-to-b from-[#0A0A1A]/65 via-[#0E0D20]/36 to-[#070712]/84',
    accentGlowClass: 'bg-amber-400/18',
  },
  {
    id: 'taj_mahal',
    name: 'Taj Mahal',
    subtitle: 'Moonlit royal marble',
    image: tajMahalImg,
    backdropStyle:
      'radial-gradient(ellipse at top, rgba(251,191,36,0.30) 0%, rgba(30,27,75,0.92) 48%, rgba(11,9,28,1) 100%)',
    scrimClass: 'bg-gradient-to-b from-[#0C0B24]/60 via-[#120F2E]/34 to-[#080618]/82',
    accentGlowClass: 'bg-amber-400/20',
  },
  {
    id: 'royal_violet',
    name: 'Royal Violet',
    subtitle: 'Classic Lenzo lounge',
    backdropStyle:
      'radial-gradient(ellipse at top, rgba(139,92,246,0.38) 0%, rgba(37,15,74,0.94) 44%, rgba(11,5,24,1) 100%)',
    scrimClass: 'bg-gradient-to-b from-transparent via-transparent to-[#090416]/55',
    accentGlowClass: 'bg-purple-500/20',
  },
  {
    id: 'aurora_sky',
    name: 'Aurora Sky',
    subtitle: 'Northern lights glow',
    backdropStyle:
      'radial-gradient(ellipse at 25% 10%, rgba(45,212,191,0.36) 0%, transparent 50%), radial-gradient(ellipse at 80% 25%, rgba(168,85,247,0.34) 0%, transparent 52%), linear-gradient(180deg, #071926 0%, #0D1030 55%, #060614 100%)',
    scrimClass: 'bg-gradient-to-b from-black/20 via-transparent to-black/50',
    accentGlowClass: 'bg-teal-400/20',
  },
  {
    id: 'desert_moon',
    name: 'Desert Moon',
    subtitle: 'Arabian velvet gold',
    backdropStyle:
      'radial-gradient(ellipse at 50% 8%, rgba(251,191,36,0.32) 0%, transparent 45%), radial-gradient(ellipse at 20% 85%, rgba(180,83,9,0.35) 0%, transparent 55%), linear-gradient(180deg, #16102B 0%, #241428 52%, #120912 100%)',
    scrimClass: 'bg-gradient-to-b from-black/20 via-transparent to-black/55',
    accentGlowClass: 'bg-amber-400/20',
  },
  {
    id: 'sakura_night',
    name: 'Sakura Night',
    subtitle: 'Twilight rose petals',
    backdropStyle:
      'radial-gradient(ellipse at 75% 12%, rgba(244,114,182,0.38) 0%, transparent 48%), radial-gradient(ellipse at 20% 35%, rgba(192,132,252,0.28) 0%, transparent 50%), linear-gradient(180deg, #1E0B29 0%, #2B0F30 52%, #110618 100%)',
    scrimClass: 'bg-gradient-to-b from-black/20 via-transparent to-black/55',
    accentGlowClass: 'bg-pink-500/20',
  },
];

export function resolvePartyRoomTheme(
  themeId?: string | null,
  customBackgroundImage?: string | null
): {
  isCustom: boolean;
  theme: PartyRoomTheme;
  backgroundImageUrl: string | null;
} {
  const cleanCustom = typeof customBackgroundImage === 'string' ? customBackgroundImage.trim() : '';
  if (themeId === 'custom' && cleanCustom) {
    return {
      isCustom: true,
      theme: PARTY_ROOM_THEMES[6], // Royal Violet base metrics
      backgroundImageUrl: cleanCustom,
    };
  }
  const found =
    PARTY_ROOM_THEMES.find((t) => t.id === themeId) ||
    PARTY_ROOM_THEMES.find((t) => t.id === DEFAULT_PARTY_THEME_ID) ||
    PARTY_ROOM_THEMES[0];

  return {
    isCustom: false,
    theme: found,
    backgroundImageUrl: found.image || null,
  };
}
