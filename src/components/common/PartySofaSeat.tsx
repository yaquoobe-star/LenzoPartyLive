import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Gift, Lock, Mic, MicOff, Plus, ShieldCheck } from 'lucide-react';
import { PartySeatDesign, PartySofaTheme, UserProfile } from '../../types';

export type PartySofaVariant = 'host' | 'cohost' | 'guest';

function formatCompactSeatCoins(coins: number): string {
  const safe = Math.max(0, Math.floor(Number(coins || 0)));
  if (safe < 1000) return safe.toLocaleString();
  if (safe < 1_000_000) {
    const val = safe / 1000;
    return `${val >= 100 || safe % 1000 === 0 ? Math.floor(val) : val.toFixed(1)}K`;
  }
  const val = safe / 1_000_000;
  return `${val >= 100 || safe % 1_000_000 === 0 ? Math.floor(val) : val.toFixed(1)}M`;
}

interface PartySofaSeatProps {
  seatIndex: number;
  variant: PartySofaVariant;
  occupant: UserProfile | null;
  isSpeaking: boolean;
  isMuted: boolean;
  isLocked: boolean;
  isLevelLocked?: boolean;
  levelLockText?: string;
  badgeText?: string;
  isModerator?: boolean;
  label: string;
  compact?: boolean;
  seatTheme?: PartySofaTheme;
  seatDesign?: PartySeatDesign;
  receivedCoins?: number;
  onGiftClick?: () => void;
  onClick: () => void;
}

interface CelestialPalette {
  primaryLight: string;
  primaryMid: string;
  primaryDeep: string;
  cavityTop: string;
  cavityBottom: string;
  rimHighlight: string;
  accentSparkle: string;
  glowColor: string;
  floorGlow: string;
  avatarRingClass: string;
}

function getCelestialPalette(
  design: 'moon' | 'sun',
  seatTheme: PartySofaTheme,
  isSpeaking: boolean
): CelestialPalette {
  if (design === 'moon') {
    if (seatTheme === 'gold') {
      return {
        primaryLight: '#FFFDF0',
        primaryMid: '#FDE047',
        primaryDeep: '#B45309',
        cavityTop: '#2E1C06',
        cavityBottom: '#140B02',
        rimHighlight: '#FFF7C2',
        accentSparkle: '#FEF9C3',
        glowColor: isSpeaking ? 'rgba(52, 211, 153, 0.72)' : 'rgba(250, 204, 21, 0.52)',
        floorGlow: isSpeaking
          ? 'radial-gradient(ellipse at center, rgba(52,211,153,0.6) 0%, rgba(250,204,21,0.34) 48%, transparent 76%)'
          : 'radial-gradient(ellipse at center, rgba(250,204,21,0.48) 0%, rgba(180,83,9,0.22) 52%, transparent 76%)',
        avatarRingClass: isSpeaking
          ? 'bg-gradient-to-tr from-emerald-400 via-yellow-200 to-amber-300 shadow-[0_0_16px_rgba(52,211,153,0.62)]'
          : 'bg-gradient-to-tr from-[#B45309] via-[#FDE047] to-[#FFFBEB] shadow-[0_0_16px_rgba(250,204,21,0.48)]',
      };
    }
    if (seatTheme === 'green') {
      return {
        primaryLight: '#F0FDF4',
        primaryMid: '#6EE7B7',
        primaryDeep: '#047857',
        cavityTop: '#0B2F25',
        cavityBottom: '#041712',
        rimHighlight: '#DCFCE7',
        accentSparkle: '#A7F3D0',
        glowColor: isSpeaking ? 'rgba(52, 211, 153, 0.78)' : 'rgba(110, 231, 183, 0.5)',
        floorGlow: isSpeaking
          ? 'radial-gradient(ellipse at center, rgba(52,211,153,0.62) 0%, rgba(16,185,129,0.32) 48%, transparent 76%)'
          : 'radial-gradient(ellipse at center, rgba(110,231,183,0.46) 0%, rgba(5,150,105,0.22) 52%, transparent 76%)',
        avatarRingClass: isSpeaking
          ? 'bg-gradient-to-tr from-emerald-300 via-teal-200 to-cyan-200 shadow-[0_0_16px_rgba(52,211,153,0.65)]'
          : 'bg-gradient-to-tr from-[#047857] via-[#6EE7B7] to-[#ECFDF5] shadow-[0_0_16px_rgba(110,231,183,0.48)]',
      };
    }
    return {
      primaryLight: '#F8FAFC',
      primaryMid: '#93C5FD',
      primaryDeep: '#4338CA',
      cavityTop: '#16113D',
      cavityBottom: '#09061E',
      rimHighlight: '#E0F2FE',
      accentSparkle: '#FEF08A',
      glowColor: isSpeaking ? 'rgba(52, 211, 153, 0.72)' : 'rgba(129, 140, 248, 0.55)',
      floorGlow: isSpeaking
        ? 'radial-gradient(ellipse at center, rgba(52,211,153,0.6) 0%, rgba(99,102,241,0.32) 48%, transparent 76%)'
        : 'radial-gradient(ellipse at center, rgba(147,197,253,0.48) 0%, rgba(79,70,229,0.26) 50%, transparent 76%)',
      avatarRingClass: isSpeaking
        ? 'bg-gradient-to-tr from-emerald-400 via-sky-200 to-indigo-300 shadow-[0_0_16px_rgba(52,211,153,0.62)]'
        : 'bg-gradient-to-tr from-[#4338CA] via-[#93C5FD] to-[#F8FAFC] shadow-[0_0_16px_rgba(147,197,253,0.52)]',
    };
  }

  // Sun design
  if (seatTheme === 'green') {
    return {
      primaryLight: '#ECFDF5',
      primaryMid: '#6EE7B7',
      primaryDeep: '#059669',
      cavityTop: '#0F3D2E',
      cavityBottom: '#051D15',
      rimHighlight: '#D1FAE5',
      accentSparkle: '#FEF08A',
      glowColor: isSpeaking ? 'rgba(52, 211, 153, 0.8)' : 'rgba(52, 211, 153, 0.55)',
      floorGlow: isSpeaking
        ? 'radial-gradient(ellipse at center, rgba(52,211,153,0.66) 0%, rgba(16,185,129,0.34) 48%, transparent 76%)'
        : 'radial-gradient(ellipse at center, rgba(110,231,183,0.52) 0%, rgba(16,185,129,0.24) 50%, transparent 76%)',
      avatarRingClass: isSpeaking
        ? 'bg-gradient-to-tr from-emerald-300 via-yellow-200 to-teal-300 shadow-[0_0_18px_rgba(52,211,153,0.68)]'
        : 'bg-gradient-to-tr from-[#059669] via-[#6EE7B7] to-[#FEF08A] shadow-[0_0_16px_rgba(110,231,183,0.52)]',
    };
  }
  if (seatTheme === 'gold') {
    return {
      primaryLight: '#FFFFFF',
      primaryMid: '#FFD700',
      primaryDeep: '#B45309',
      cavityTop: '#422006',
      cavityBottom: '#1C0D02',
      rimHighlight: '#FFFBEB',
      accentSparkle: '#FFF7C2',
      glowColor: isSpeaking ? 'rgba(52, 211, 153, 0.72)' : 'rgba(255, 215, 0, 0.65)',
      floorGlow: isSpeaking
        ? 'radial-gradient(ellipse at center, rgba(52,211,153,0.6) 0%, rgba(255,215,0,0.38) 48%, transparent 76%)'
        : 'radial-gradient(ellipse at center, rgba(255,215,0,0.58) 0%, rgba(217,119,6,0.28) 50%, transparent 76%)',
      avatarRingClass: isSpeaking
        ? 'bg-gradient-to-tr from-emerald-400 via-yellow-300 to-amber-300 shadow-[0_0_18px_rgba(52,211,153,0.65)]'
        : 'bg-gradient-to-tr from-[#B45309] via-[#FFD700] to-[#FFFBEB] shadow-[0_0_18px_rgba(255,215,0,0.6)]',
    };
  }
  return {
    primaryLight: '#FFFBEB',
    primaryMid: '#FACC15',
    primaryDeep: '#EA580C',
    cavityTop: '#451A03',
    cavityBottom: '#1F0A02',
    rimHighlight: '#FEF08A',
    accentSparkle: '#FFFFFF',
    glowColor: isSpeaking ? 'rgba(52, 211, 153, 0.72)' : 'rgba(251, 146, 60, 0.62)',
    floorGlow: isSpeaking
      ? 'radial-gradient(ellipse at center, rgba(52,211,153,0.6) 0%, rgba(251,146,60,0.36) 48%, transparent 76%)'
      : 'radial-gradient(ellipse at center, rgba(250,204,21,0.55) 0%, rgba(234,88,12,0.28) 50%, transparent 76%)',
    avatarRingClass: isSpeaking
      ? 'bg-gradient-to-tr from-emerald-400 via-amber-300 to-yellow-200 shadow-[0_0_18px_rgba(52,211,153,0.65)]'
      : 'bg-gradient-to-tr from-[#EA580C] via-[#FACC15] to-[#FFFBEB] shadow-[0_0_18px_rgba(251,146,60,0.58)]',
  };
}

const SUN_PRIMARY_ANGLES = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];
const SUN_SECONDARY_ANGLES = [15, 45, 75, 105, 135, 165, 195, 225, 255, 285, 315, 345];

interface SofaPalette {
  backTop: string;
  backMid: string;
  backBottom: string;
  cushionTop: string;
  cushionBottom: string;
  armTop: string;
  armBottom: string;
  trimStart: string;
  trimMid: string;
  trimEnd: string;
  glowColor: string;
  floorGlow: string;
  puffColor: string;
  avatarRingClass: string;
  emptyIconColor: string;
  badgeClass: string;
}

function getSofaPalette(
  variant: PartySofaVariant,
  occupied: boolean,
  isSpeaking: boolean,
  isLevelLocked: boolean,
  seatTheme: PartySofaTheme = 'default'
): SofaPalette {
  if (seatTheme === 'gold') {
    if (isLevelLocked && variant === 'cohost') {
      return {
        backTop: '#5C4212',
        backMid: '#3C2A0A',
        backBottom: '#1F1504',
        cushionTop: '#6E5018',
        cushionBottom: '#2B1D06',
        armTop: '#563D11',
        armBottom: '#1D1304',
        trimStart: '#FEF08A',
        trimMid: '#D4AF37',
        trimEnd: '#854D0E',
        glowColor: 'rgba(250, 204, 21, 0.38)',
        floorGlow:
          'radial-gradient(ellipse at center, rgba(250,204,21,0.34) 0%, rgba(180,83,9,0.18) 52%, transparent 76%)',
        puffColor: 'rgba(250, 204, 21, 0.45)',
        avatarRingClass:
          'bg-gradient-to-tr from-[#78350F] via-[#FACC15] to-[#FEF08A] shadow-[0_0_14px_rgba(250,204,21,0.35)]',
        emptyIconColor: 'text-amber-200',
        badgeClass:
          'bg-gradient-to-r from-[#4A320A] to-[#6E4C10] border border-amber-300/60 text-amber-100',
      };
    }

    const isHeroSeat = variant === 'host' || variant === 'cohost';
    return {
      backTop: isHeroSeat ? '#A16207' : occupied ? '#8F5808' : '#6B4208',
      backMid: isHeroSeat ? '#713F12' : occupied ? '#5C3608' : '#452806',
      backBottom: '#261403',
      cushionTop: isHeroSeat ? '#CA8A04' : occupied ? '#B4760A' : '#85530A',
      cushionBottom: '#3D2205',
      armTop: isHeroSeat ? '#B47A0B' : '#7C4D09',
      armBottom: '#2C1804',
      trimStart: isSpeaking ? '#A7F3D0' : '#FFF7C2',
      trimMid: isSpeaking ? '#34D399' : '#FFD700',
      trimEnd: isSpeaking ? '#059669' : '#B45309',
      glowColor: isSpeaking ? 'rgba(52, 211, 153, 0.65)' : 'rgba(255, 215, 0, 0.52)',
      floorGlow: isSpeaking
        ? 'radial-gradient(ellipse at center, rgba(52,211,153,0.58) 0%, rgba(255,215,0,0.34) 48%, transparent 76%)'
        : 'radial-gradient(ellipse at center, rgba(255,215,0,0.52) 0%, rgba(217,119,6,0.24) 50%, transparent 76%)',
      puffColor: 'rgba(255, 215, 0, 0.6)',
      avatarRingClass: isSpeaking
        ? 'bg-gradient-to-tr from-emerald-400 via-yellow-300 to-amber-300 shadow-[0_0_16px_rgba(52,211,153,0.55)]'
        : 'bg-gradient-to-tr from-[#92400E] via-[#FFD700] to-[#FFF7C2] shadow-[0_0_18px_rgba(255,215,0,0.52)]',
      emptyIconColor: 'text-[#FEF08A]',
      badgeClass:
        variant === 'host'
          ? 'bg-gradient-to-r from-[#FFF099] via-[#FFD700] to-[#F59E0B] text-[#221202]'
          : variant === 'cohost'
          ? 'bg-gradient-to-r from-[#F59E0B] to-[#D97706] text-white'
          : 'bg-[#3D2205]/90 border border-amber-400/40 text-amber-100',
    };
  }

  if (seatTheme === 'green') {
    if (isLevelLocked && variant === 'cohost') {
      return {
        backTop: '#164E3F',
        backMid: '#0F362B',
        backBottom: '#071F18',
        cushionTop: '#1D5E4C',
        cushionBottom: '#0B2A21',
        armTop: '#14473A',
        armBottom: '#081F19',
        trimStart: '#BBF7D0',
        trimMid: '#6EE7B7',
        trimEnd: '#10B981',
        glowColor: 'rgba(110, 231, 183, 0.38)',
        floorGlow:
          'radial-gradient(ellipse at center, rgba(110,231,183,0.34) 0%, rgba(16,185,129,0.16) 52%, transparent 76%)',
        puffColor: 'rgba(110, 231, 183, 0.45)',
        avatarRingClass:
          'bg-gradient-to-tr from-[#065F46] via-[#6EE7B7] to-[#D1FAE5] shadow-[0_0_14px_rgba(110,231,183,0.36)]',
        emptyIconColor: 'text-emerald-200',
        badgeClass:
          'bg-gradient-to-r from-[#0F3D30] to-[#175B48] border border-emerald-300/60 text-emerald-100',
      };
    }

    const isHeroSeat = variant === 'host' || variant === 'cohost';
    return {
      backTop: isHeroSeat ? '#1E7A5D' : occupied ? '#1A6B52' : '#145340',
      backMid: isHeroSeat ? '#125440' : occupied ? '#104937' : '#0D3B2D',
      backBottom: '#062018',
      cushionTop: isHeroSeat ? '#289974' : occupied ? '#228666' : '#1B6E54',
      cushionBottom: '#0A3024',
      armTop: isHeroSeat ? '#218766' : '#18634C',
      armBottom: '#08251C',
      trimStart: '#DCFCE7',
      trimMid: isSpeaking ? '#34D399' : '#6EE7B7',
      trimEnd: '#10B981',
      glowColor: isSpeaking ? 'rgba(52, 211, 153, 0.7)' : 'rgba(110, 231, 183, 0.48)',
      floorGlow: isSpeaking
        ? 'radial-gradient(ellipse at center, rgba(52,211,153,0.62) 0%, rgba(110,231,183,0.32) 48%, transparent 76%)'
        : 'radial-gradient(ellipse at center, rgba(110,231,183,0.48) 0%, rgba(16,185,129,0.22) 50%, transparent 76%)',
      puffColor: 'rgba(110, 231, 183, 0.58)',
      avatarRingClass: isSpeaking
        ? 'bg-gradient-to-tr from-emerald-300 via-teal-200 to-green-300 shadow-[0_0_18px_rgba(110,231,183,0.65)]'
        : 'bg-gradient-to-tr from-[#047857] via-[#6EE7B7] to-[#D1FAE5] shadow-[0_0_16px_rgba(110,231,183,0.48)]',
      emptyIconColor: 'text-[#A7F3D0]',
      badgeClass:
        variant === 'host'
          ? 'bg-gradient-to-r from-[#BBF7D0] via-[#6EE7B7] to-[#34D399] text-[#052319]'
          : variant === 'cohost'
          ? 'bg-gradient-to-r from-[#34D399] to-[#10B981] text-[#052319]'
          : 'bg-[#0B3327]/90 border border-emerald-300/40 text-emerald-100',
    };
  }

  if (variant === 'host') {
    return {
      backTop: '#5E1B89',
      backMid: '#370E5C',
      backBottom: '#1B0632',
      cushionTop: '#7B25A8',
      cushionBottom: '#2B0A4B',
      armTop: '#6A1E96',
      armBottom: '#22083B',
      trimStart: '#FFE878',
      trimMid: '#FFB703',
      trimEnd: '#C98507',
      glowColor: isSpeaking ? 'rgba(52, 211, 153, 0.65)' : 'rgba(255, 215, 0, 0.45)',
      floorGlow: isSpeaking
        ? 'radial-gradient(ellipse at center, rgba(52,211,153,0.58) 0%, rgba(255,215,0,0.28) 45%, transparent 75%)'
        : 'radial-gradient(ellipse at center, rgba(255,215,0,0.48) 0%, rgba(168,85,247,0.24) 48%, transparent 76%)',
      puffColor: 'rgba(255, 223, 0, 0.55)',
      avatarRingClass:
        'bg-gradient-to-tr from-[#9B7110] via-[#FFDF00] to-[#FFF099] shadow-[0_0_18px_rgba(255,223,0,0.5)]',
      emptyIconColor: 'text-[#FFE266]',
      badgeClass: 'bg-gradient-to-r from-[#FFD700] to-[#FFA500] text-black',
    };
  }

  if (variant === 'cohost') {
    if (isLevelLocked) {
      return {
        backTop: '#331F4C',
        backMid: '#211234',
        backBottom: '#120820',
        cushionTop: '#3D255B',
        cushionBottom: '#190C29',
        armTop: '#2E1A46',
        armBottom: '#130921',
        trimStart: '#B794F4',
        trimMid: '#7C4DB8',
        trimEnd: '#4C2B7A',
        glowColor: 'rgba(139, 92, 246, 0.32)',
        floorGlow:
          'radial-gradient(ellipse at center, rgba(168,85,247,0.34) 0%, rgba(245,158,11,0.12) 50%, transparent 76%)',
        puffColor: 'rgba(168, 85, 247, 0.4)',
        avatarRingClass:
          'bg-gradient-to-tr from-[#3B2654] via-[#6B4696] to-[#2B1740] shadow-[0_0_14px_rgba(139,32,255,0.28)]',
        emptyIconColor: 'text-amber-300',
        badgeClass:
          'bg-gradient-to-r from-[#3B2654] to-[#523073] border border-amber-400/50 text-amber-200',
      };
    }
    return {
      backTop: '#7E1256',
      backMid: '#4A0C3C',
      backBottom: '#210625',
      cushionTop: '#9D1B6A',
      cushionBottom: '#350931',
      armTop: '#88165D',
      armBottom: '#280728',
      trimStart: '#FF9AD5',
      trimMid: '#FA26A0',
      trimEnd: '#A8126C',
      glowColor: isSpeaking ? 'rgba(52, 211, 153, 0.65)' : 'rgba(250, 38, 160, 0.45)',
      floorGlow: isSpeaking
        ? 'radial-gradient(ellipse at center, rgba(52,211,153,0.58) 0%, rgba(250,38,160,0.28) 45%, transparent 75%)'
        : 'radial-gradient(ellipse at center, rgba(250,38,160,0.48) 0%, rgba(139,32,255,0.22) 48%, transparent 76%)',
      puffColor: 'rgba(250, 38, 160, 0.55)',
      avatarRingClass:
        'bg-gradient-to-tr from-[#B5179E] via-[#FA26A0] to-[#FF85C8] shadow-[0_0_18px_rgba(250,38,160,0.48)]',
      emptyIconColor: 'text-[#FFB3DE]',
      badgeClass: 'bg-gradient-to-r from-[#FA26A0] to-[#FF007A] text-white',
    };
  }

  // Guest Sofas
  if (occupied) {
    return {
      backTop: '#4E1D7A',
      backMid: '#2D104F',
      backBottom: '#16062C',
      cushionTop: '#64249A',
      cushionBottom: '#230B3F',
      armTop: '#562086',
      armBottom: '#1A0733',
      trimStart: isSpeaking ? '#6EE7B7' : '#FFE885',
      trimMid: isSpeaking ? '#10B981' : '#F59E0B',
      trimEnd: isSpeaking ? '#059669' : '#B45309',
      glowColor: isSpeaking ? 'rgba(52, 211, 153, 0.65)' : 'rgba(255, 200, 74, 0.42)',
      floorGlow: isSpeaking
        ? 'radial-gradient(ellipse at center, rgba(52,211,153,0.6) 0%, rgba(16,185,129,0.22) 48%, transparent 76%)'
        : 'radial-gradient(ellipse at center, rgba(255,200,74,0.38) 0%, rgba(168,85,247,0.24) 50%, transparent 76%)',
      puffColor: 'rgba(255, 215, 90, 0.52)',
      avatarRingClass: isSpeaking
        ? 'bg-gradient-to-tr from-emerald-400 via-teal-300 to-cyan-300 shadow-[0_0_14px_rgba(52,211,153,0.55)]'
        : 'bg-gradient-to-tr from-[#D4AF37] via-[#FFDF00] to-[#AA7C11] shadow-[0_0_12px_rgba(255,223,0,0.35)]',
      emptyIconColor: 'text-white/85',
      badgeClass: 'bg-[#1D0B36]/90 text-white',
    };
  }

  return {
    backTop: '#262057',
    backMid: '#18113C',
    backBottom: '#0E0724',
    cushionTop: '#312A6D',
    cushionBottom: '#140D33',
    armTop: '#2A235F',
    armBottom: '#10092A',
    trimStart: '#67E8F9',
    trimMid: '#22D3EE',
    trimEnd: '#7C3AED',
    glowColor: 'rgba(56, 189, 248, 0.34)',
    floorGlow:
      'radial-gradient(ellipse at center, rgba(34,211,238,0.32) 0%, rgba(139,92,246,0.2) 48%, transparent 76%)',
    puffColor: 'rgba(56, 189, 248, 0.45)',
    avatarRingClass: 'bg-gradient-to-tr from-[#0096C7] via-[#22D3EE] to-[#A855F7]',
    emptyIconColor: 'text-cyan-200/90',
    badgeClass: 'bg-[#170A2E]/90 text-white/80',
  };
}

export const PartySofaSeat: React.FC<PartySofaSeatProps> = ({
  seatIndex,
  variant,
  occupant,
  isSpeaking,
  isMuted,
  isLocked,
  isLevelLocked = false,
  levelLockText = 'Lv.5',
  badgeText,
  isModerator = false,
  label,
  compact = false,
  seatTheme = 'default',
  seatDesign = 'sofa',
  receivedCoins = 0,
  onGiftClick,
  onClick,
}) => {
  const isHero = variant === 'host' || variant === 'cohost';
  const occupied = Boolean(occupant) && !isLevelLocked;
  const activeSpeaking = Boolean(isSpeaking && occupied && !isMuted);
  const palette = getSofaPalette(variant, occupied, false, isLevelLocked, seatTheme);
  const isCelestial = seatDesign === 'moon' || seatDesign === 'sun';
  const celestialPalette = isCelestial
    ? getCelestialPalette(seatDesign, seatTheme, false)
    : null;

  // Unique SVG gradient IDs per seat so multiple seats never collide
  const uid = `seat_${seatDesign}_${seatIndex}_${variant}`;

  // Sizing tuned cleanly for Hero thrones, standard 5/8-seat grid, and 16-seat compact grid
  const stageBoxClass = isHero
    ? 'w-[106px] h-[94px] sm:w-[116px] sm:h-[102px]'
    : compact
    ? 'w-[72px] h-[66px] sm:w-[82px] sm:h-[74px]'
    : 'w-[86px] h-[78px] sm:w-[96px] sm:h-[84px]';

  const avatarOuterClass = isHero
    ? 'w-[58px] h-[58px] sm:w-[64px] sm:h-[64px]'
    : compact
    ? 'w-[40px] h-[40px] sm:w-[44px] sm:h-[44px]'
    : 'w-[48px] h-[48px] sm:w-[52px] sm:h-[52px]';

  const avatarOffsetClass = isCelestial
    ? isHero
      ? 'top-[14px] sm:top-[15px]'
      : compact
      ? 'top-[10px] sm:top-[11px]'
      : 'top-[12px] sm:top-[13px]'
    : isHero
    ? 'top-[9px] sm:top-[10px]'
    : compact
    ? 'top-[6px] sm:top-[7px]'
    : 'top-[7px] sm:top-[8px]';

  const effectiveFloorGlow = celestialPalette ? celestialPalette.floorGlow : palette.floorGlow;
  const effectiveAvatarRing = celestialPalette ? celestialPalette.avatarRingClass : palette.avatarRingClass;

  return (
    <div
      data-seat-interactive="true"
      onClick={onClick}
      className="flex flex-col items-center cursor-pointer group select-none"
    >
      <div className={`relative flex items-center justify-center ${stageBoxClass}`}>
        {/* Stationary Crown for Host Throne */}
        {variant === 'host' && (
          <div
            className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-30 text-base sm:text-lg drop-shadow-[0_0_8px_rgba(255,215,0,0.85)] pointer-events-none"
            aria-hidden="true"
          >
            👑
          </div>
        )}

        {/* Stationary Under-Seat Stage Floor Aura (Zero breathing/scaling) */}
        <div
          className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-[92%] h-5 rounded-full blur-md pointer-events-none z-0 opacity-75"
          style={{
            background: effectiveFloorGlow,
          }}
        />

        {/* Completely Stationary Seat Wrapper (No breathing, no scaling of seat body) */}
        <div className="relative w-full h-full flex items-center justify-center">
          <div className="relative w-full h-full flex items-center justify-center">
            {/* BACK LAYER SVG: Classic Sofa OR Animated Moon OR Animated Sun */}
            {seatDesign === 'moon' && celestialPalette ? (
              <svg
                viewBox="0 0 120 100"
                className="absolute inset-0 w-full h-full overflow-visible pointer-events-none z-0"
                style={{
                  filter: `drop-shadow(0 6px 10px rgba(4, 1, 14, 0.72)) drop-shadow(0 0 12px ${celestialPalette.glowColor})`,
                }}
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id={`${uid}_moon_body`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor={celestialPalette.primaryLight} />
                    <stop offset="52%" stopColor={celestialPalette.primaryMid} />
                    <stop offset="100%" stopColor={celestialPalette.primaryDeep} />
                  </linearGradient>
                  <radialGradient id={`${uid}_moon_cavity`} cx="50%" cy="42%" r="58%">
                    <stop offset="0%" stopColor={celestialPalette.cavityTop} stopOpacity="0.92" />
                    <stop offset="100%" stopColor={celestialPalette.cavityBottom} stopOpacity="0.96" />
                  </radialGradient>
                  <radialGradient id={`${uid}_moon_halo`} cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor={celestialPalette.primaryMid} stopOpacity="0.34" />
                    <stop offset="68%" stopColor={celestialPalette.primaryDeep} stopOpacity="0.12" />
                    <stop offset="100%" stopColor={celestialPalette.primaryDeep} stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Shimmering Lunar Aura */}
                <circle
                  cx="60"
                  cy="49"
                  r="48"
                  fill={`url(#${uid}_moon_halo)`}
                  className="animate-celestial-shimmer"
                />

                {/* Smoothly Orbiting Lunar Stardust Ring */}
                <g
                  style={{ transformOrigin: '60px 49px' }}
                  className="animate-moon-orbit-spin"
                >
                  <circle
                    cx="60"
                    cy="49"
                    r="44"
                    fill="none"
                    stroke={celestialPalette.rimHighlight}
                    strokeWidth="0.9"
                    strokeDasharray="3 6"
                    strokeOpacity="0.55"
                  />
                  <circle cx="60" cy="5" r="2.1" fill={celestialPalette.accentSparkle} opacity="0.95" />
                  <circle cx="104" cy="49" r="1.5" fill={celestialPalette.rimHighlight} opacity="0.8" />
                  <circle cx="29" cy="80" r="1.7" fill={celestialPalette.accentSparkle} opacity="0.85" />
                </g>

                {/* Stationary Night-Sky Seat Cavity Backing */}
                <circle
                  cx="60"
                  cy="49"
                  r="31"
                  fill={`url(#${uid}_moon_cavity)`}
                  stroke={celestialPalette.primaryMid}
                  strokeWidth="1.2"
                  strokeOpacity="0.45"
                />

                {/* Sculpted Crescent Moon Throne Cradle */}
                <path
                  d="M 46 8 C 19 13, 6 39, 13 65 C 21 89, 51 98, 79 91 C 96 87, 108 74, 111 57 C 102 70, 85 78, 66 76 C 42 74, 27 56, 30 33 C 32 21, 38 13, 46 8 Z"
                  fill={`url(#${uid}_moon_body)`}
                  stroke={celestialPalette.rimHighlight}
                  strokeWidth="1.6"
                />

                {/* Soft Lunar Craters along the Crescent Spine */}
                <g opacity="0.28">
                  <circle cx="23" cy="44" r="3.4" fill={celestialPalette.primaryDeep} />
                  <circle cx="21" cy="58" r="2.2" fill={celestialPalette.primaryDeep} />
                  <circle cx="32" cy="73" r="2.8" fill={celestialPalette.primaryDeep} />
                </g>

                {/* Shimmering Inner Crescent Rim Highlight */}
                <path
                  d="M 40 14 C 24 22, 16 42, 22 61 C 28 79, 49 88, 73 84"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                  strokeOpacity="0.65"
                  className="animate-celestial-shimmer"
                />

                {/* Twinkling Celestial 4-Point Stars around the Crescent Moon */}
                <path
                  d="M 94 12 L 95.8 16.2 L 100 18 L 95.8 19.8 L 94 24 L 92.2 19.8 L 88 18 L 92.2 16.2 Z"
                  fill={celestialPalette.accentSparkle}
                  className="animate-moon-star-twinkle"
                  style={{ transformOrigin: '94px 18px', animationDelay: '0s' }}
                />
                <path
                  d="M 106 30 L 107.2 32.8 L 110 34 L 107.2 35.2 L 106 38 L 104.8 35.2 L 102 34 L 104.8 32.8 Z"
                  fill={celestialPalette.rimHighlight}
                  className="animate-moon-star-twinkle"
                  style={{ transformOrigin: '106px 34px', animationDelay: '0.65s' }}
                />
                <path
                  d="M 14 18 L 15.1 20.6 L 17.8 21.7 L 15.1 22.8 L 14 25.4 L 12.9 22.8 L 10.2 21.7 L 12.9 20.6 Z"
                  fill={celestialPalette.accentSparkle}
                  className="animate-moon-star-twinkle"
                  style={{ transformOrigin: '14px 21.7px', animationDelay: '1.2s' }}
                />
                <path
                  d="M 81 9 L 81.9 11.1 L 84 12 L 81.9 12.9 L 81 15 L 80.1 12.9 L 78 12 L 80.1 11.1 Z"
                  fill="#FFFFFF"
                  className="animate-moon-star-twinkle"
                  style={{ transformOrigin: '81px 12px', animationDelay: '1.75s' }}
                />
              </svg>
            ) : seatDesign === 'sun' && celestialPalette ? (
              <svg
                viewBox="0 0 120 100"
                className="absolute inset-0 w-full h-full overflow-visible pointer-events-none z-0"
                style={{
                  filter: `drop-shadow(0 6px 10px rgba(4, 1, 14, 0.72)) drop-shadow(0 0 13px ${celestialPalette.glowColor})`,
                }}
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id={`${uid}_sun_ray`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={celestialPalette.primaryLight} />
                    <stop offset="55%" stopColor={celestialPalette.primaryMid} />
                    <stop offset="100%" stopColor={celestialPalette.primaryDeep} />
                  </linearGradient>
                  <radialGradient id={`${uid}_sun_orb`} cx="50%" cy="40%" r="58%">
                    <stop offset="0%" stopColor={celestialPalette.cavityTop} stopOpacity="0.94" />
                    <stop offset="100%" stopColor={celestialPalette.cavityBottom} stopOpacity="0.98" />
                  </radialGradient>
                  <radialGradient id={`${uid}_sun_corona`} cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor={celestialPalette.primaryMid} stopOpacity="0.46" />
                    <stop offset="62%" stopColor={celestialPalette.primaryDeep} stopOpacity="0.18" />
                    <stop offset="100%" stopColor={celestialPalette.primaryDeep} stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Pulsing Radiant Solar Corona Glow (Opacity-only, zero geometry scaling) */}
                <circle
                  cx="60"
                  cy="49"
                  r="52"
                  fill={`url(#${uid}_sun_corona)`}
                  className="animate-sun-corona-glow"
                />

                {/* Smoothly Rotating 12-Point Primary Golden Sunbeams */}
                <g
                  style={{ transformOrigin: '60px 49px' }}
                  className="animate-sun-rays-spin"
                >
                  {SUN_PRIMARY_ANGLES.map((angle) => (
                    <polygon
                      key={`ray_p_${angle}`}
                      points="55.5,18 60,1 64.5,18"
                      fill={`url(#${uid}_sun_ray)`}
                      stroke={celestialPalette.rimHighlight}
                      strokeWidth="0.6"
                      transform={`rotate(${angle} 60 49)`}
                    />
                  ))}
                </g>

                {/* Counter-Rotating 12-Point Inner Filigree Solar Rays */}
                <g
                  style={{ transformOrigin: '60px 49px' }}
                  className="animate-sun-rays-reverse"
                >
                  {SUN_SECONDARY_ANGLES.map((angle) => (
                    <polygon
                      key={`ray_s_${angle}`}
                      points="57.2,21 60,7 62.8,21"
                      fill={celestialPalette.primaryLight}
                      opacity="0.72"
                      transform={`rotate(${angle} 60 49)`}
                    />
                  ))}
                </g>

                {/* Stationary Sculpted Golden Solar Bezel & Cradle */}
                <circle
                  cx="60"
                  cy="49"
                  r="35.5"
                  fill={`url(#${uid}_sun_ray)`}
                  stroke={celestialPalette.rimHighlight}
                  strokeWidth="1.6"
                />
                <circle
                  cx="60"
                  cy="49"
                  r="31.5"
                  fill={`url(#${uid}_sun_orb)`}
                  stroke={celestialPalette.primaryMid}
                  strokeWidth="1.2"
                  strokeOpacity="0.85"
                />
              </svg>
            ) : (
              <svg
                viewBox="0 0 120 100"
                className="absolute inset-0 w-full h-full overflow-visible pointer-events-none z-0"
                style={{
                  filter: `drop-shadow(0 6px 10px rgba(4, 1, 14, 0.72)) drop-shadow(0 0 10px ${palette.glowColor})`,
                }}
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id={`${uid}_back`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={palette.backTop} stopOpacity="0.96" />
                    <stop offset="55%" stopColor={palette.backMid} stopOpacity="0.94" />
                    <stop offset="100%" stopColor={palette.backBottom} stopOpacity="0.98" />
                  </linearGradient>
                  <linearGradient id={`${uid}_cushion`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={palette.cushionTop} stopOpacity="0.95" />
                    <stop offset="100%" stopColor={palette.cushionBottom} stopOpacity="0.98" />
                  </linearGradient>
                  <linearGradient id={`${uid}_arm`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor={palette.armTop} stopOpacity="0.98" />
                    <stop offset="100%" stopColor={palette.armBottom} stopOpacity="0.98" />
                  </linearGradient>
                  <linearGradient id={`${uid}_trim`} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor={palette.trimStart} />
                    <stop offset="50%" stopColor={palette.trimMid} />
                    <stop offset="100%" stopColor={palette.trimEnd} />
                  </linearGradient>
                  <radialGradient id={`${uid}_sheen`} cx="50%" cy="18%" r="60%">
                    <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
                    <stop offset="60%" stopColor="#FFFFFF" stopOpacity="0.06" />
                    <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Sculpted Throne/Lounge Backrest */}
                <path
                  d={
                    isHero
                      ? 'M 22 66 C 18 38, 25 14, 60 11 C 95 14, 102 38, 98 66 Z'
                      : 'M 23 68 C 20 42, 27 19, 60 17 C 93 19, 100 42, 97 68 Z'
                  }
                  fill={`url(#${uid}_back)`}
                  stroke={`url(#${uid}_trim)`}
                  strokeWidth={isHero ? '2.2' : '1.8'}
                />

                {/* Soft Velvet Specular Sheen on Backrest */}
                <path
                  d={
                    isHero
                      ? 'M 26 60 C 23 38, 30 18, 60 15 C 90 18, 97 38, 94 60 Z'
                      : 'M 27 62 C 25 42, 32 23, 60 21 C 88 23, 95 42, 93 62 Z'
                  }
                  fill={`url(#${uid}_sheen)`}
                />

                {/* Stationary Velvet Rim Highlight */}
                <g opacity={occupied ? 0.48 : 0.7}>
                  <path
                    d={isHero ? 'M 33 22 Q 60 13 87 22' : 'M 35 26 Q 60 19 85 26'}
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                    strokeOpacity="0.4"
                  />
                </g>

                {/* Subtle Royal Tufting Buttons on Backrest */}
                <g opacity={occupied ? 0.25 : 0.65}>
                  <circle cx="46" cy="36" r="1.6" fill={palette.trimStart} />
                  <circle cx="60" cy="31" r="1.8" fill={palette.trimStart} />
                  <circle cx="74" cy="36" r="1.6" fill={palette.trimStart} />
                  <path
                    d="M 46 36 L 60 31 L 74 36"
                    fill="none"
                    stroke={palette.trimMid}
                    strokeWidth="0.6"
                    strokeOpacity="0.45"
                  />
                </g>

                {/* Seat Base Cushion */}
                <rect
                  x="21"
                  y="60"
                  width="78"
                  height="20"
                  rx="10"
                  fill={`url(#${uid}_cushion)`}
                  stroke={`url(#${uid}_trim)`}
                  strokeWidth="1.2"
                  strokeOpacity="0.7"
                />

                {/* Left Rolled Armrest */}
                <path
                  d="M 11 52 C 11 41, 27 41, 27 53 L 26 78 C 26 83, 13 83, 12 76 Z"
                  fill={`url(#${uid}_arm)`}
                  stroke={`url(#${uid}_trim)`}
                  strokeWidth="1.6"
                />

                {/* Right Rolled Armrest */}
                <path
                  d="M 109 52 C 109 41, 93 41, 93 53 L 94 78 C 94 83, 107 83, 108 76 Z"
                  fill={`url(#${uid}_arm)`}
                  stroke={`url(#${uid}_trim)`}
                  strokeWidth="1.6"
                />

                {/* Metallic Feet Under Sofa */}
                <path
                  d="M 22 83 L 25 91 L 30 91 L 31 84 Z M 98 83 L 95 91 L 90 91 L 89 84 Z"
                  fill={`url(#${uid}_trim)`}
                  opacity="0.9"
                />
              </svg>
            )}

            {/* MIDDLE LAYER: Seated Avatar + Active-Speaker-Only Expanding Voice Waves */}
            <div className={`absolute left-1/2 -translate-x-1/2 ${avatarOffsetClass} ${avatarOuterClass} z-10`}>
              {activeSpeaking && (
                <>
                  <span
                    className="absolute -inset-1 rounded-full border-2 border-emerald-400/90 animate-speaker-wave-ring pointer-events-none"
                    style={{ boxShadow: '0 0 14px rgba(52,211,153,0.65)' }}
                    aria-hidden="true"
                  />
                  <span
                    className="absolute -inset-1 rounded-full border-2 border-cyan-300/75 animate-speaker-wave-ring pointer-events-none"
                    style={{ animationDelay: '0.45s', boxShadow: '0 0 12px rgba(34,211,238,0.5)' }}
                    aria-hidden="true"
                  />
                </>
              )}
              <AnimatePresence initial={false}>
                {occupied && occupant ? (
                  <motion.div
                    key={`seated_${occupant.id}`}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.16 } }}
                    transition={{ duration: 0.18, ease: 'easeOut' }}
                    className={`absolute inset-0 rounded-full p-[2.5px] ${effectiveAvatarRing}`}
                  >
                    <div className="w-full h-full rounded-full overflow-hidden bg-[#140826] border border-white/25 flex items-center justify-center">
                      {occupant.avatar ? (
                        <img
                          src={occupant.avatar}
                          alt={occupant.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className={`${isHero ? 'text-lg' : 'text-xs'} font-black text-white`}>
                          {(occupant.name || 'U').charAt(0).toUpperCase()}
                        </span>
                      )}
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key={`empty_${seatIndex}_${isLevelLocked ? 'lv' : isLocked ? 'lock' : 'open'}`}
                    initial={{ opacity: 0, scale: 0.55, y: 6 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{
                      opacity: 0,
                      scale: 0.5,
                      y: 8,
                      transition: { duration: 0.16, ease: 'easeIn' },
                    }}
                    transition={{
                      type: 'spring',
                      stiffness: 380,
                      damping: 17,
                      delay: 0.06,
                    }}
                    className="absolute inset-0 rounded-full flex flex-col items-center justify-center transition-transform duration-200 group-hover:scale-105"
                  >
                    {isLevelLocked ? (
                      <div className="flex flex-col items-center justify-center bg-[#180A2D]/75 border border-amber-400/45 rounded-full w-full h-full backdrop-blur-[2px]">
                        <Lock className={`${isHero ? 'w-4 h-4' : 'w-3.5 h-3.5'} text-amber-300`} />
                        <span className="text-[8px] font-black text-amber-200 mt-0.5 leading-none">
                          {levelLockText}
                        </span>
                      </div>
                    ) : isLocked ? (
                      <div className="flex items-center justify-center w-8 h-8 rounded-full bg-black/35 border border-white/15">
                        <Lock className="w-3.5 h-3.5 text-white/55" />
                      </div>
                    ) : (
                      <div
                        className={`flex items-center justify-center rounded-full bg-white/[0.08] border border-white/20 backdrop-blur-[1px] shadow-inner ${
                          isHero ? 'w-9 h-9' : compact ? 'w-6 h-6' : 'w-7 h-7'
                        }`}
                      >
                        <Plus
                          className={`${isHero ? 'w-5 h-5' : compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} ${palette.emptyIconColor} transition-transform group-hover:rotate-90 duration-200`}
                        />
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* FRONT LAYER SVG: Moon Rim OR Sun Rim OR Classic Sofa Front Cushion */}
            {seatDesign === 'moon' && celestialPalette ? (
              <svg
                viewBox="0 0 120 100"
                className="absolute inset-0 w-full h-full overflow-visible pointer-events-none z-20"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id={`${uid}_moon_front`} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor={celestialPalette.primaryLight} />
                    <stop offset="50%" stopColor={celestialPalette.primaryMid} />
                    <stop offset="100%" stopColor={celestialPalette.primaryDeep} />
                  </linearGradient>
                </defs>
                {/* Lower Crescent Moon Lip Overlapping Bottom Edge of Avatar */}
                <path
                  d="M 18 71 C 32 88, 63 95, 88 86 C 98 82, 106 72, 110 60 C 101 72, 85 80, 64 79 C 45 78, 29 76, 18 71 Z"
                  fill={`url(#${uid}_moon_front)`}
                  stroke={celestialPalette.rimHighlight}
                  strokeWidth="1.3"
                />
                <path
                  d="M 27 78 C 46 86, 73 87, 94 77"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                  strokeOpacity="0.82"
                  className="animate-celestial-shimmer"
                />
                <path
                  d="M 96 77 L 97 79.4 L 99.4 80.4 L 97 81.4 L 96 83.8 L 95 81.4 L 92.6 80.4 L 95 79.4 Z"
                  fill={celestialPalette.accentSparkle}
                  className="animate-moon-star-twinkle"
                  style={{ transformOrigin: '96px 80.4px', animationDelay: '0.9s' }}
                />
              </svg>
            ) : seatDesign === 'sun' && celestialPalette ? (
              <svg
                viewBox="0 0 120 100"
                className="absolute inset-0 w-full h-full overflow-visible pointer-events-none z-20"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id={`${uid}_sun_front`} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor={celestialPalette.primaryDeep} />
                    <stop offset="50%" stopColor={celestialPalette.primaryMid} />
                    <stop offset="100%" stopColor={celestialPalette.primaryDeep} />
                  </linearGradient>
                </defs>
                {/* Sculpted Golden Solar Throne Rim Cradling Lower Edge of Avatar */}
                <path
                  d="M 25 69 Q 60 87 95 69 Q 84 89 60 91 Q 36 89 25 69 Z"
                  fill={`url(#${uid}_sun_front)`}
                  stroke={celestialPalette.rimHighlight}
                  strokeWidth="1.3"
                />
                <path
                  d="M 34 77 Q 60 88 86 77"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                  strokeOpacity="0.85"
                  className="animate-celestial-shimmer"
                />
                {/* Solar Center Crest Jewel */}
                <polygon
                  points="60,78.5 63.2,83 60,87.5 56.8,83"
                  fill={celestialPalette.primaryLight}
                  stroke={celestialPalette.primaryDeep}
                  strokeWidth="0.9"
                />
              </svg>
            ) : (
              <svg
                viewBox="0 0 120 100"
                className="absolute inset-0 w-full h-full overflow-visible pointer-events-none z-20"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id={`${uid}_front_cushion`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={palette.cushionTop} stopOpacity="0.96" />
                    <stop offset="100%" stopColor={palette.cushionBottom} stopOpacity="0.99" />
                  </linearGradient>
                  <linearGradient id={`${uid}_front_arm`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor={palette.armTop} stopOpacity="0.98" />
                    <stop offset="100%" stopColor={palette.armBottom} stopOpacity="0.99" />
                  </linearGradient>
                  <linearGradient id={`${uid}_front_trim`} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor={palette.trimStart} />
                    <stop offset="50%" stopColor={palette.trimMid} />
                    <stop offset="100%" stopColor={palette.trimEnd} />
                  </linearGradient>
                </defs>

                {/* Front Cushion Rim Overlapping Lower Edge of Avatar so User Looks Truly Seated */}
                <path
                  d="M 19 71 Q 60 77 101 71 L 99 81 Q 60 87 21 81 Z"
                  fill={`url(#${uid}_front_cushion)`}
                  stroke={`url(#${uid}_front_trim)`}
                  strokeWidth="1.5"
                />
                {/* Front Armrest Caps */}
                <ellipse
                  cx="19"
                  cy="67"
                  rx="6.2"
                  ry="7.8"
                  fill={`url(#${uid}_front_arm)`}
                  stroke={`url(#${uid}_front_trim)`}
                  strokeWidth="1.4"
                />
                <ellipse
                  cx="101"
                  cy="67"
                  rx="6.2"
                  ry="7.8"
                  fill={`url(#${uid}_front_arm)`}
                  stroke={`url(#${uid}_front_trim)`}
                  strokeWidth="1.4"
                />
                {/* Specular Front Piped Edge */}
                <path
                  d="M 27 74.5 Q 60 79.5 93 74.5"
                  fill="none"
                  stroke={palette.trimStart}
                  strokeWidth="1.2"
                  strokeLinecap="round"
                  strokeOpacity="0.85"
                />
              </svg>
            )}

            {/* Mic Status Indicator Anchored Cleanly on Right Armrest */}
            <AnimatePresence>
              {occupied && (
                <motion.div
                  key="mic_indicator"
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0, opacity: 0, transition: { duration: 0.14 } }}
                  transition={{ duration: 0.16 }}
                  className={`absolute z-30 ${
                    isHero
                      ? 'bottom-[14px] right-[9px] w-5 h-5'
                      : compact
                      ? 'bottom-[9px] right-[4px] w-4 h-4'
                      : 'bottom-[11px] right-[6px] w-4 h-4'
                  } rounded-full border border-white/80 flex items-center justify-center shadow-md ${
                    isMuted
                      ? 'bg-rose-600'
                      : activeSpeaking
                      ? 'bg-emerald-500 shadow-[0_0_10px_rgba(52,211,153,0.85)]'
                      : 'bg-[#120724]'
                  }`}
                >
                  {isMuted ? (
                    <MicOff className={`${isHero ? 'w-3 h-3' : 'w-2.5 h-2.5'} text-white`} />
                  ) : (
                    <Mic
                      className={`${isHero ? 'w-3 h-3' : 'w-2.5 h-2.5'} ${
                        activeSpeaking ? 'text-white' : 'text-emerald-300'
                      }`}
                    />
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Optional Hero Pill Badge (Host / Seat 2 / Lv.5 Lock) */}
      {badgeText && (
        <div
          className={`relative z-30 -mt-2 px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase shadow ${palette.badgeClass}`}
        >
          {badgeText}
        </div>
      )}

      {/* Participant Name or Seat Number (Smooth Crossfade on Join/Leave) */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={label}
          initial={{ opacity: 0, y: 4, scale: 0.92 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -3, scale: 0.92 }}
          transition={{ type: 'spring', stiffness: 420, damping: 22 }}
          className={`${badgeText ? 'mt-0.5' : '-mt-0.5'} ${
            isHero
              ? 'text-xs font-black max-w-[98px]'
              : compact
              ? 'text-[9px] sm:text-[10px] font-bold max-w-[66px]'
              : 'text-[10px] sm:text-[11px] font-bold max-w-[78px]'
          } text-white/95 truncate text-center drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]`}
        >
          {label}
        </motion.span>
      </AnimatePresence>

      {/* Lifetime Moderator Tag right below name on seat */}
      {occupied && isModerator && (
        <div className="mt-0.5 inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded-full bg-gradient-to-r from-cyan-500/95 via-sky-500/95 to-indigo-500/95 border border-cyan-200/50 shadow-[0_0_8px_rgba(34,211,238,0.45)]">
          <ShieldCheck className="w-2.5 h-2.5 text-white shrink-0" />
          <span className="text-[7.5px] sm:text-[8px] font-black uppercase tracking-wider text-white leading-none">
            Moderator
          </span>
        </div>
      )}

      {/* Gift Box + Live Coins Received Counter under every occupied Party Room seat */}
      {occupied && occupant && (
        <motion.button
          key={`seat_coins_${occupant.id}_${receivedCoins}`}
          type="button"
          initial={receivedCoins > 0 ? { scale: 1.18 } : false}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 460, damping: 20 }}
          onClick={(e) => {
            e.stopPropagation();
            if (onGiftClick) {
              onGiftClick();
            } else {
              onClick();
            }
          }}
          title={`${receivedCoins.toLocaleString()} Coins gifted to ${occupant.name} — tap to send a gift`}
          aria-label={`Gift box for ${occupant.name}: ${receivedCoins.toLocaleString()} coins received`}
          className={`mt-1 inline-flex items-center justify-center gap-1 rounded-full border backdrop-blur-md transition-all active:scale-95 ${
            compact
              ? 'px-1.5 py-[2px] text-[8.5px]'
              : isHero
              ? 'px-2.5 py-[3px] text-[10px]'
              : 'px-2 py-[2.5px] text-[9.5px]'
          } ${
            receivedCoins > 0
              ? 'bg-gradient-to-r from-[#2D1405]/90 via-[#3D1C08]/90 to-[#240B38]/90 border-amber-400/55 text-amber-200 shadow-[0_2px_10px_rgba(245,158,11,0.3)] hover:border-amber-300'
              : 'bg-[#120724]/80 border-white/15 text-white/80 hover:border-amber-400/45 hover:text-amber-200'
          }`}
        >
          <Gift
            className={`${
              compact ? 'w-2.5 h-2.5' : isHero ? 'w-3 h-3' : 'w-2.5 h-2.5'
            } shrink-0 ${receivedCoins > 0 ? 'text-amber-400' : 'text-pink-300'}`}
          />
          <span className="font-mono font-black tabular-nums leading-none whitespace-nowrap">
            {formatCompactSeatCoins(receivedCoins)}
          </span>
        </motion.button>
      )}
    </div>
  );
};
