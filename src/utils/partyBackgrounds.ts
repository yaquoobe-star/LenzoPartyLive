import { PartyRoom } from '../types';
import { apiUrl } from './apiConfig';

import partyBgCastle from '../assets/images/party_bg_castle_1795966826559.jpg';
import partyBgMoonNight from '../assets/images/party_bg_moon_night_1795966827918.jpg';
import partyBgRomanticRose from '../assets/images/party_bg_romantic_rose_1795966830088.jpg';
import partyBgStarlightRomance from '../assets/images/party_bg_starlight_romance_1795966830840.jpg';
import partyBgGoldenPalace from '../assets/images/party_bg_golden_palace_1795966851300.jpg';
import partyBgAuroraPalace from '../assets/images/party_bg_aurora_palace_1795966850471.jpg';

export type PartyBackgroundType = 'preset' | 'host_dp' | 'custom';

export interface PartyBackgroundPreset {
  id: string;
  name: string;
  tag: string;
  /** Primary CSS background gradient (also acts as instant placeholder/fallback) */
  gradient: string;
  /** Secondary radial stage glow overlay */
  glow: string;
  /** High-resolution vertical scenic stage artwork */
  imageUrl?: string;
  /** Accent border/chip color for picker cards */
  accent: string;
}

export const DEFAULT_PARTY_BACKGROUND_ID = 'royal_castle';

export const PARTY_BACKGROUND_PRESETS: PartyBackgroundPreset[] = [
  {
    id: 'royal_castle',
    name: 'Royal Castle',
    tag: 'Castle',
    gradient:
      'radial-gradient(ellipse at top, #312E81 0%, #17123B 50%, #050312 100%)',
    glow:
      'radial-gradient(ellipse at top, rgba(250, 204, 21, 0.34) 0%, rgba(129, 140, 248, 0.22) 48%, transparent 76%)',
    imageUrl: partyBgCastle,
    accent: '#FDE047',
  },
  {
    id: 'moon_night',
    name: 'Moon Night',
    tag: 'Moonlight',
    gradient:
      'radial-gradient(ellipse at top, #1D4ED8 0%, #0F172A 52%, #04081A 100%)',
    glow:
      'radial-gradient(ellipse at top, rgba(147, 197, 253, 0.38) 0%, rgba(56, 189, 248, 0.22) 48%, transparent 76%)',
    imageUrl: partyBgMoonNight,
    accent: '#7DD3FC',
  },
  {
    id: 'romantic_rose',
    name: 'Romantic Rose',
    tag: 'Romantic',
    gradient:
      'radial-gradient(ellipse at top, #881337 0%, #3B0726 52%, #0B020E 100%)',
    glow:
      'radial-gradient(ellipse at top, rgba(251, 113, 133, 0.38) 0%, rgba(251, 191, 36, 0.2) 50%, transparent 76%)',
    imageUrl: partyBgRomanticRose,
    accent: '#FDA4AF',
  },
  {
    id: 'starlight_romance',
    name: 'Love Pavilion',
    tag: 'Romance',
    gradient:
      'radial-gradient(ellipse at top, #701A75 0%, #2E1065 50%, #090418 100%)',
    glow:
      'radial-gradient(ellipse at top, rgba(244, 114, 182, 0.36) 0%, rgba(251, 191, 36, 0.22) 50%, transparent 76%)',
    imageUrl: partyBgStarlightRomance,
    accent: '#F472B6',
  },
  {
    id: 'golden_vip',
    name: 'Golden Palace',
    tag: 'VIP Palace',
    gradient:
      'radial-gradient(ellipse at top, #78350F 0%, #2C1208 48%, #09040A 100%)',
    glow:
      'radial-gradient(ellipse at top, rgba(255, 215, 0, 0.4) 0%, rgba(245, 158, 11, 0.2) 50%, transparent 76%)',
    imageUrl: partyBgGoldenPalace,
    accent: '#FACC15',
  },
  {
    id: 'aurora_castle',
    name: 'Aurora Castle',
    tag: 'Fantasy',
    gradient:
      'radial-gradient(ellipse at top, #065F46 0%, #1E1B4B 50%, #040716 100%)',
    glow:
      'radial-gradient(ellipse at top, rgba(52, 211, 153, 0.36) 0%, rgba(56, 189, 248, 0.22) 48%, transparent 76%)',
    imageUrl: partyBgAuroraPalace,
    accent: '#34D399',
  },
];

const LEGACY_BACKGROUND_ID_MAP: Record<string, string> = {
  royal_neon: 'royal_castle',
  galaxy_aurora: 'moon_night',
  velvet_rose: 'romantic_rose',
  sunset_rooftop: 'starlight_romance',
  midnight_concert: 'romantic_rose',
  cyberpunk_tokyo: 'moon_night',
  emerald_aura: 'aurora_castle',
};

export function getPartyBackgroundPreset(id?: string | null): PartyBackgroundPreset {
  if (id) {
    const mappedId = LEGACY_BACKGROUND_ID_MAP[id] || id;
    const found = PARTY_BACKGROUND_PRESETS.find((p) => p.id === mappedId);
    if (found) return found;
  }
  return PARTY_BACKGROUND_PRESETS[0];
}

/**
 * Safely resolve relative backend media URLs (e.g. /api/media/...) into full cross-platform URLs
 * so both Web and native Capacitor Android clients render custom backgrounds reliably.
 */
export function resolvePartyBackgroundImageUrl(rawUrl?: string | null): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/api/')) {
    return apiUrl(trimmed);
  }
  return trimmed;
}

export function normalizePartyBackgroundType(raw?: unknown): PartyBackgroundType {
  if (raw === 'host_dp' || raw === 'custom' || raw === 'preset') {
    return raw;
  }
  return 'preset';
}

export interface ResolvedPartyBackground {
  type: PartyBackgroundType;
  preset: PartyBackgroundPreset;
  imageUrl: string;
  label: string;
  useSoftBlur: boolean;
}

export function resolvePartyRoomBackground(params: {
  backgroundType?: PartyBackgroundType | string | null;
  backgroundId?: string | null;
  backgroundImage?: string | null;
  hostAvatar?: string | null;
}): ResolvedPartyBackground {
  const type = normalizePartyBackgroundType(params.backgroundType);
  const preset = getPartyBackgroundPreset(params.backgroundId);

  if (type === 'host_dp') {
    const dpUrl = resolvePartyBackgroundImageUrl(params.hostAvatar || params.backgroundImage);
    return {
      type: 'host_dp',
      preset,
      imageUrl: dpUrl,
      label: 'Host DP',
      useSoftBlur: true,
    };
  }

  if (type === 'custom') {
    const customUrl = resolvePartyBackgroundImageUrl(params.backgroundImage);
    if (customUrl) {
      return {
        type: 'custom',
        preset,
        imageUrl: customUrl,
        label: 'Gallery Photo',
        useSoftBlur: false,
      };
    }
  }

  return {
    type: 'preset',
    preset,
    imageUrl: preset.imageUrl || '',
    label: preset.name,
    useSoftBlur: false,
  };
}

export function extractRoomBackgroundConfig(room?: Partial<PartyRoom> | null): {
  backgroundType: PartyBackgroundType;
  backgroundId: string;
  backgroundImage: string;
} {
  return {
    backgroundType: normalizePartyBackgroundType(room?.backgroundType),
    backgroundId:
      typeof room?.backgroundId === 'string' && room.backgroundId.trim()
        ? room.backgroundId.trim()
        : DEFAULT_PARTY_BACKGROUND_ID,
    backgroundImage: typeof room?.backgroundImage === 'string' ? room.backgroundImage : '',
  };
}
