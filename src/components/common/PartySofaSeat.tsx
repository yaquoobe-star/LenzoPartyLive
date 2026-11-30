import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Gift, Lock, Mic, MicOff, Plus, ShieldCheck } from 'lucide-react';
import { PartySeatDesign, PartySofaTheme, UserProfile } from '../../types';
import type { PartySeatSizeTier } from '../../utils/partySeatRules';

import seatNeonPulseImg from '../../assets/images/seat_neon_pulse.png';
import seatRoyalThroneImg from '../../assets/images/seat_royal_throne.png';
import seatCrystalWingsImg from '../../assets/images/seat_crystal_wings.png';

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
  seatId?: string;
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
  sizeTier?: PartySeatSizeTier;
  seatTheme?: PartySofaTheme;
  seatDesign?: PartySeatDesign;
  receivedCoins?: number;
  onGiftClick?: () => void;
  onClick?: () => void;
  onSeatClick?: (seatIndex: number) => void;
  onSeatGiftClick?: (occupant: UserProfile) => void;
}

interface SeatStyleConfig {
  image: string;
  aspectClass: string;
  holeTopPct: string;
  holeWidthPct: string;
  floorGlow: string;
  emptyIconColor: string;
  badgeClass: string;
}

function getResponsiveSeatDimensions(isHero: boolean, sizeTier: PartySeatSizeTier | undefined, compact: boolean): {
  boxClass: string;
  micClass: string;
  micIconClass: string;
  plusWrapClass: string;
  plusIconClass: string;
  nameClass: string;
  badgeClass: string;
  giftBtnClass: string;
  giftIconClass: string;
} {
  const tier: PartySeatSizeTier = sizeTier || (compact ? '16' : '8');

  if (isHero) {
    switch (tier) {
      case '4':
        return {
          boxClass: 'w-[clamp(80px,12.5dvh,118px)] h-[clamp(80px,12.5dvh,118px)]',
          micClass: 'bottom-[10px] right-[7px] w-5 h-5',
          micIconClass: 'w-3 h-3',
          plusWrapClass: 'w-8 h-8',
          plusIconClass: 'w-4 h-4',
          nameClass: 'text-[11px] sm:text-xs font-black max-w-[96px]',
          badgeClass: '-mt-1.5 px-2.5 py-0.5 text-[9px]',
          giftBtnClass: 'mt-0.5 px-2.5 py-[2.5px] text-[9.5px]',
          giftIconClass: 'w-3 h-3',
        };
      case '5':
      case '6':
        return {
          boxClass: 'w-[clamp(74px,11.2dvh,110px)] h-[clamp(74px,11.2dvh,110px)]',
          micClass: 'bottom-[9px] right-[6px] w-5 h-5',
          micIconClass: 'w-3 h-3',
          plusWrapClass: 'w-7 h-7',
          plusIconClass: 'w-4 h-4',
          nameClass: 'text-[11px] sm:text-xs font-black max-w-[92px]',
          badgeClass: '-mt-1.5 px-2 py-0.5 text-[8.5px]',
          giftBtnClass: 'mt-0.5 px-2 py-[2px] text-[9px]',
          giftIconClass: 'w-2.5 h-2.5',
        };
      case '8':
        return {
          boxClass: 'w-[clamp(66px,10dvh,100px)] h-[clamp(66px,10dvh,100px)]',
          micClass: 'bottom-[8px] right-[5px] w-4 h-4',
          micIconClass: 'w-2.5 h-2.5',
          plusWrapClass: 'w-7 h-7',
          plusIconClass: 'w-3.5 h-3.5',
          nameClass: 'text-[10.5px] sm:text-xs font-black max-w-[88px]',
          badgeClass: '-mt-1.5 px-2 py-[1.5px] text-[8.5px]',
          giftBtnClass: 'mt-0.5 px-2 py-[2px] text-[8.5px]',
          giftIconClass: 'w-2.5 h-2.5',
        };
      case '10':
      case '12':
        return {
          boxClass: 'w-[clamp(58px,8.6dvh,88px)] h-[clamp(58px,8.6dvh,88px)]',
          micClass: 'bottom-[6px] right-[4px] w-4 h-4',
          micIconClass: 'w-2.5 h-2.5',
          plusWrapClass: 'w-6 h-6',
          plusIconClass: 'w-3 h-3',
          nameClass: 'text-[10px] font-black max-w-[82px]',
          badgeClass: '-mt-1 px-1.5 py-[1px] text-[8px]',
          giftBtnClass: 'mt-0.5 px-1.5 py-[1.5px] text-[8px]',
          giftIconClass: 'w-2.5 h-2.5',
        };
      case '16':
      default:
        return {
          boxClass: 'w-[clamp(54px,7.8dvh,80px)] h-[clamp(54px,7.8dvh,80px)]',
          micClass: 'bottom-[5px] right-[3px] w-3.5 h-3.5',
          micIconClass: 'w-2 h-2',
          plusWrapClass: 'w-5 h-5',
          plusIconClass: 'w-3 h-3',
          nameClass: 'text-[9.5px] font-black max-w-[78px]',
          badgeClass: '-mt-1 px-1.5 py-[1px] text-[7.5px]',
          giftBtnClass: 'mt-0.5 px-1.5 py-[1px] text-[7.5px]',
          giftIconClass: 'w-2 h-2',
        };
    }
  }

  // Guest seats scaled cleanly to fit strictly within the 70% upper party stage
  switch (tier) {
    case '4':
      return {
        boxClass: 'w-[clamp(74px,11.5dvh,108px)] h-[clamp(74px,11.5dvh,108px)]',
        micClass: 'bottom-[8px] right-[5px] w-4 h-4',
        micIconClass: 'w-2.5 h-2.5',
        plusWrapClass: 'w-6 h-6',
        plusIconClass: 'w-3.5 h-3.5',
        nameClass: 'text-[10.5px] sm:text-[11px] font-bold max-w-[84px]',
        badgeClass: '-mt-1 px-2 py-[1px] text-[8px]',
        giftBtnClass: 'mt-0.5 px-2 py-[2px] text-[9px]',
        giftIconClass: 'w-2.5 h-2.5',
      };
    case '5':
    case '6':
      return {
        boxClass: 'w-[clamp(64px,9.8dvh,94px)] h-[clamp(64px,9.8dvh,94px)]',
        micClass: 'bottom-[7px] right-[5px] w-4 h-4',
        micIconClass: 'w-2.5 h-2.5',
        plusWrapClass: 'w-6 h-6',
        plusIconClass: 'w-3.5 h-3.5',
        nameClass: 'text-[10px] font-bold max-w-[74px]',
        badgeClass: '-mt-1 px-1.5 py-[1px] text-[8px]',
        giftBtnClass: 'mt-0.5 px-1.5 py-[1.5px] text-[8.5px]',
        giftIconClass: 'w-2.5 h-2.5',
      };
    case '8':
      return {
        boxClass: 'w-[clamp(58px,8.5dvh,86px)] h-[clamp(58px,8.5dvh,86px)]',
        micClass: 'bottom-[6px] right-[4px] w-4 h-4',
        micIconClass: 'w-2.5 h-2.5',
        plusWrapClass: 'w-5 h-5',
        plusIconClass: 'w-3 h-3',
        nameClass: 'text-[9.5px] sm:text-[10px] font-bold max-w-[70px]',
        badgeClass: '-mt-1 px-1.5 py-[1px] text-[7.5px]',
        giftBtnClass: 'mt-0.5 px-1.5 py-[1.5px] text-[8px]',
        giftIconClass: 'w-2.5 h-2.5',
      };
    case '10':
    case '12':
      return {
        boxClass: 'w-[clamp(50px,7.5dvh,74px)] h-[clamp(50px,7.5dvh,74px)]',
        micClass: 'bottom-[5px] right-[3px] w-3.5 h-3.5',
        micIconClass: 'w-2 h-2',
        plusWrapClass: 'w-5 h-5',
        plusIconClass: 'w-2.5 h-2.5',
        nameClass: 'text-[8.5px] sm:text-[9px] font-bold max-w-[60px]',
        badgeClass: '-mt-1 px-1 py-[1px] text-[7px]',
        giftBtnClass: 'mt-0.5 px-1.5 py-[1px] text-[7.5px]',
        giftIconClass: 'w-2 h-2',
      };
    case '16':
    default:
      return {
        boxClass: 'w-[clamp(44px,6.3dvh,64px)] h-[clamp(44px,6.3dvh,64px)]',
        micClass: 'bottom-[3px] right-[2px] w-3.5 h-3.5',
        micIconClass: 'w-2 h-2',
        plusWrapClass: 'w-4 h-4',
        plusIconClass: 'w-2.5 h-2.5',
        nameClass: 'text-[8px] sm:text-[8.5px] font-bold max-w-[54px]',
        badgeClass: '-mt-0.5 px-1 py-[1px] text-[7px]',
        giftBtnClass: 'mt-[1px] px-1 py-[1px] text-[7px]',
        giftIconClass: 'w-2 h-2',
      };
  }
}

function getSeatStyleConfig(
  design: PartySeatDesign,
  variant: PartySofaVariant,
  seatTheme: PartySofaTheme,
  isLevelLocked: boolean
): SeatStyleConfig {
  const badgeClass =
    seatTheme === 'gold'
      ? variant === 'host'
        ? 'bg-gradient-to-r from-[#FFF099] via-[#FFD700] to-[#F59E0B] text-[#221202]'
        : variant === 'cohost'
        ? isLevelLocked
          ? 'bg-gradient-to-r from-[#4A320A] to-[#6E4C10] border border-amber-300/60 text-amber-100'
          : 'bg-gradient-to-r from-[#F59E0B] to-[#D97706] text-white'
        : 'bg-[#3D2205]/90 border border-amber-400/40 text-amber-100'
      : seatTheme === 'green'
      ? variant === 'host'
        ? 'bg-gradient-to-r from-[#BBF7D0] via-[#6EE7B7] to-[#34D399] text-[#052319]'
        : variant === 'cohost'
        ? isLevelLocked
          ? 'bg-gradient-to-r from-[#0F3D30] to-[#175B48] border border-emerald-300/60 text-emerald-100'
          : 'bg-gradient-to-r from-[#34D399] to-[#10B981] text-[#052319]'
        : 'bg-[#0B3327]/90 border border-emerald-300/40 text-emerald-100'
      : variant === 'host'
      ? 'bg-gradient-to-r from-[#FFD700] to-[#FFA500] text-black'
      : variant === 'cohost'
      ? isLevelLocked
        ? 'bg-gradient-to-r from-[#3B2654] to-[#523073] border border-amber-400/50 text-amber-200'
        : 'bg-gradient-to-r from-[#FA26A0] to-[#FF007A] text-white'
      : 'bg-[#1D0B36]/90 text-white';

  if (design === 'cyber') {
    return {
      image: seatNeonPulseImg,
      aspectClass: 'w-full h-full aspect-square',
      holeTopPct: '50%',
      holeWidthPct: '63.5%',
      floorGlow:
        seatTheme === 'gold'
          ? 'radial-gradient(ellipse at center, rgba(250,204,21,0.5) 0%, rgba(217,119,6,0.22) 52%, transparent 76%)'
          : seatTheme === 'green'
          ? 'radial-gradient(ellipse at center, rgba(52,211,153,0.52) 0%, rgba(16,185,129,0.22) 52%, transparent 76%)'
          : 'radial-gradient(ellipse at center, rgba(192,38,211,0.55) 0%, rgba(124,58,237,0.28) 52%, transparent 76%)',
      emptyIconColor:
        seatTheme === 'gold'
          ? 'text-amber-200'
          : seatTheme === 'green'
          ? 'text-emerald-200'
          : 'text-fuchsia-200',
      badgeClass,
    };
  }

  if (design === 'crystal') {
    return {
      image: seatCrystalWingsImg,
      aspectClass: 'h-full aspect-[532/540]',
      holeTopPct: '49.4%',
      holeWidthPct: '55%',
      floorGlow:
        seatTheme === 'gold'
          ? 'radial-gradient(ellipse at center, rgba(253,224,71,0.5) 0%, rgba(245,158,11,0.22) 52%, transparent 76%)'
          : seatTheme === 'green'
          ? 'radial-gradient(ellipse at center, rgba(52,211,153,0.5) 0%, rgba(45,212,191,0.22) 52%, transparent 76%)'
          : 'radial-gradient(ellipse at center, rgba(232,121,249,0.52) 0%, rgba(167,139,250,0.26) 52%, transparent 76%)',
      emptyIconColor:
        seatTheme === 'gold'
          ? 'text-amber-200'
          : seatTheme === 'green'
          ? 'text-teal-200'
          : 'text-pink-200',
      badgeClass,
    };
  }

  // Default: Royal Crown Throne ('throne')
  return {
    image: seatRoyalThroneImg,
    aspectClass: 'h-full aspect-[520/580]',
    holeTopPct: '47.6%',
    holeWidthPct: '56%',
    floorGlow:
      seatTheme === 'gold'
        ? 'radial-gradient(ellipse at center, rgba(255,215,0,0.56) 0%, rgba(217,119,6,0.26) 52%, transparent 76%)'
        : seatTheme === 'green'
        ? 'radial-gradient(ellipse at center, rgba(52,211,153,0.52) 0%, rgba(5,150,105,0.24) 52%, transparent 76%)'
        : 'radial-gradient(ellipse at center, rgba(255,215,0,0.48) 0%, rgba(168,85,247,0.32) 52%, transparent 76%)',
    emptyIconColor:
      seatTheme === 'gold'
        ? 'text-amber-200'
        : seatTheme === 'green'
        ? 'text-emerald-200'
        : 'text-[#FFE266]',
    badgeClass,
  };
}

function getSeatFrameFilter(design: PartySeatDesign, seatTheme: PartySofaTheme): string {
  if (seatTheme === 'gold') {
    if (design === 'cyber') {
      return 'hue-rotate(112deg) saturate(1.15) brightness(1.06) drop-shadow(0 4px 10px rgba(250,204,21,0.42))';
    }
    if (design === 'crystal') {
      return 'hue-rotate(92deg) saturate(1.08) brightness(1.06) drop-shadow(0 4px 10px rgba(250,204,21,0.38))';
    }
    return 'saturate(1.12) brightness(1.05) drop-shadow(0 5px 12px rgba(255,215,0,0.45))';
  }
  if (seatTheme === 'green') {
    if (design === 'cyber') {
      return 'hue-rotate(-135deg) saturate(1.12) brightness(1.05) drop-shadow(0 4px 10px rgba(52,211,153,0.45))';
    }
    if (design === 'crystal') {
      return 'hue-rotate(-145deg) saturate(1.08) brightness(1.05) drop-shadow(0 4px 10px rgba(52,211,153,0.42))';
    }
    return 'hue-rotate(85deg) saturate(1.05) brightness(1.04) drop-shadow(0 5px 12px rgba(52,211,153,0.42))';
  }
  if (design === 'cyber') {
    return 'drop-shadow(0 4px 12px rgba(192,38,211,0.52))';
  }
  if (design === 'crystal') {
    return 'drop-shadow(0 5px 12px rgba(232,121,249,0.46))';
  }
  return 'drop-shadow(0 6px 12px rgba(250,204,21,0.36))';
}

const PartySofaSeatInner: React.FC<PartySofaSeatProps> = ({
  seatIndex,
  seatId,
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
  sizeTier,
  seatTheme = 'default',
  seatDesign = 'throne',
  receivedCoins = 0,
  onGiftClick,
  onClick,
  onSeatClick,
  onSeatGiftClick,
}) => {
  const isHero = variant === 'host' || variant === 'cohost';
  const occupied = Boolean(occupant) && !isLevelLocked;
  const activeSpeaking = Boolean(isSpeaking && occupied && !isMuted);

  const normalizedDesign: PartySeatDesign =
    seatDesign === 'crystal' || seatDesign === 'cyber' ? seatDesign : 'throne';

  const config = getSeatStyleConfig(normalizedDesign, variant, seatTheme, isLevelLocked);
  const frameFilter = getSeatFrameFilter(normalizedDesign, seatTheme);
  const dims = getResponsiveSeatDimensions(isHero, sizeTier, compact);

  const handleSeatTap = () => {
    if (onSeatClick) {
      onSeatClick(seatIndex);
    } else if (onClick) {
      onClick();
    }
  };

  return (
    <div
      data-seat-interactive="true"
      data-seat-id={seatId || `seat_${seatIndex}`}
      data-seat-index={seatIndex}
      onClick={handleSeatTap}
      className="flex flex-col items-center cursor-pointer group select-none min-w-0"
    >
      <div className={`relative flex items-center justify-center ${dims.boxClass}`}>
        {/* Host Crown emblem ONLY on Neon Pulse (Royal Throne & Angel Wings already have sculpted crowns) */}
        {variant === 'host' && normalizedDesign === 'cyber' && (
          <div
            className="absolute -top-2 left-1/2 -translate-x-1/2 z-30 text-xs sm:text-sm drop-shadow-[0_0_8px_rgba(255,215,0,0.85)] pointer-events-none"
            aria-hidden="true"
          >
            👑
          </div>
        )}

        {/* Stationary Under-Seat Stage Aura (Zero breathing/scaling) */}
        <div
          className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-[88%] h-3.5 rounded-full blur-md pointer-events-none z-0 opacity-80"
          style={{ background: config.floorGlow }}
        />

        {/* Completely Stationary Seat Frame Container */}
        <div className={`relative flex items-center justify-center ${config.aspectClass}`}>
          {/* LAYER 1 (z-10): Circular Avatar Window Seated Inside the Frame */}
          <div
            className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 aspect-square rounded-full z-10"
            style={{
              top: config.holeTopPct,
              width: config.holeWidthPct,
            }}
          >
            <div className="absolute inset-0 rounded-full bg-[#120526]/88 shadow-inner" />

            <AnimatePresence initial={false}>
              {occupied && occupant ? (
                <motion.div
                  key={`seated_${occupant.id}`}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.16 } }}
                  transition={{ duration: 0.18, ease: 'easeOut' }}
                  className="absolute inset-0 rounded-full overflow-hidden flex items-center justify-center bg-[#140826]"
                >
                  {occupant.avatar ? (
                    <img
                      src={occupant.avatar}
                      alt={occupant.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className={`${isHero ? 'text-base' : 'text-[11px]'} font-black text-white`}>
                      {(occupant.name || 'U').charAt(0).toUpperCase()}
                    </span>
                  )}
                </motion.div>
              ) : (
                <motion.div
                  key={`empty_${seatIndex}_${isLevelLocked ? 'lv' : isLocked ? 'lock' : 'open'}`}
                  initial={{ opacity: 0, scale: 0.6 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.6, transition: { duration: 0.14 } }}
                  transition={{ duration: 0.18, ease: 'easeOut' }}
                  className="absolute inset-0 rounded-full flex flex-col items-center justify-center transition-transform duration-200 group-hover:scale-105"
                >
                  {isLevelLocked ? (
                    <div className="flex flex-col items-center justify-center bg-[#180A2D]/80 border border-amber-400/45 rounded-full w-full h-full backdrop-blur-[2px]">
                      <Lock className={`${isHero ? 'w-3.5 h-3.5' : 'w-3 h-3'} text-amber-300`} />
                      <span className="text-[7.5px] font-black text-amber-200 mt-0.5 leading-none">
                        {levelLockText}
                      </span>
                    </div>
                  ) : isLocked ? (
                    <div className="flex items-center justify-center w-6 h-6 rounded-full bg-black/40 border border-white/15">
                      <Lock className="w-3 h-3 text-white/60" />
                    </div>
                  ) : (
                    <div
                      className={`flex items-center justify-center rounded-full bg-white/[0.08] border border-white/20 backdrop-blur-[1px] shadow-inner ${dims.plusWrapClass}`}
                    >
                      <Plus
                        className={`${dims.plusIconClass} ${config.emptyIconColor} transition-transform group-hover:rotate-90 duration-200`}
                      />
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* LAYER 2 (z-20): Crisp Extracted 3D Luxury Seat Artwork */}
          <img
            src={config.image}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="relative z-20 w-full h-full object-contain pointer-events-none select-none"
            style={{ filter: frameFilter }}
          />

          {/* LAYER 3 (z-25): Stationary-Geometry GPU Light Animations per Seat Style */}
          {normalizedDesign === 'cyber' && (
            <svg
              viewBox="0 0 100 100"
              className="absolute inset-0 w-full h-full overflow-visible pointer-events-none z-20"
              aria-hidden="true"
            >
              <g style={{ transformOrigin: '50px 50px' }} className="animate-cyber-turbine-cw">
                <circle
                  cx="50"
                  cy="50"
                  r="33.5"
                  fill="none"
                  stroke="#F5D0FE"
                  strokeWidth="0.9"
                  strokeDasharray="8 24"
                  strokeLinecap="round"
                  strokeOpacity="0.82"
                />
                <circle cx="50" cy="16.5" r="1.9" fill="#FFFFFF" opacity="0.95" />
                <circle cx="50" cy="83.5" r="1.6" fill="#E879F9" opacity="0.9" />
              </g>
              <g className="animate-seat-gleam">
                <line x1="2" y1="50" x2="15" y2="50" stroke="#FFFFFF" strokeWidth="1" strokeOpacity="0.7" />
                <line x1="85" y1="50" x2="98" y2="50" stroke="#FFFFFF" strokeWidth="1" strokeOpacity="0.7" />
              </g>
            </svg>
          )}

          {normalizedDesign === 'throne' && (
            <svg
              viewBox="0 0 100 112"
              className="absolute inset-0 w-full h-full overflow-visible pointer-events-none z-20"
              aria-hidden="true"
            >
              <path
                d="M 50 7 L 51.4 10.6 L 55 12 L 51.4 13.4 L 50 17 L 48.6 13.4 L 45 12 L 48.6 10.6 Z"
                fill="#FFFFFF"
                className="animate-crystal-sparkle"
                style={{ transformOrigin: '50px 12px', animationDelay: '0s' }}
              />
              <path
                d="M 50 93 L 51.1 95.7 L 53.8 96.8 L 51.1 97.9 L 50 100.6 L 48.9 97.9 L 46.2 96.8 L 48.9 95.7 Z"
                fill="#FEF08A"
                className="animate-crystal-sparkle"
                style={{ transformOrigin: '50px 96.8px', animationDelay: '1.05s' }}
              />
              <g className="animate-throne-ember" style={{ animationDelay: '0.2s' }}>
                <circle cx="15" cy="46" r="1.3" fill="#FEF08A" />
              </g>
              <g className="animate-throne-ember" style={{ animationDelay: '1.3s' }}>
                <circle cx="85" cy="44" r="1.3" fill="#FFFFFF" />
              </g>
            </svg>
          )}

          {normalizedDesign === 'crystal' && (
            <svg
              viewBox="0 0 100 102"
              className="absolute inset-0 w-full h-full overflow-visible pointer-events-none z-20"
              aria-hidden="true"
            >
              <path
                d="M 50 8 L 51.5 11.8 L 55.3 13.3 L 51.5 14.8 L 50 18.6 L 48.5 14.8 L 44.7 13.3 L 48.5 11.8 Z"
                fill="#FFFFFF"
                className="animate-crystal-sparkle"
                style={{ transformOrigin: '50px 13.3px', animationDelay: '0s' }}
              />
              <path
                d="M 80 41 L 81.4 44.4 L 84.8 45.8 L 81.4 47.2 L 80 50.6 L 78.6 47.2 L 75.2 45.8 L 78.6 44.4 Z"
                fill="#FBCFE8"
                className="animate-crystal-sparkle"
                style={{ transformOrigin: '80px 45.8px', animationDelay: '0.7s' }}
              />
              <path
                d="M 50 78 L 51.2 81 L 54.2 82.2 L 51.2 83.4 L 50 86.4 L 48.8 83.4 L 45.8 82.2 L 48.8 81 Z"
                fill="#FFFFFF"
                className="animate-crystal-sparkle"
                style={{ transformOrigin: '50px 82.2px', animationDelay: '1.35s' }}
              />
              <g className="animate-throne-ember" style={{ animationDelay: '0.4s' }}>
                <circle cx="14" cy="40" r="1.2" fill="#E0F2FE" />
              </g>
              <g className="animate-throne-ember" style={{ animationDelay: '1.5s' }}>
                <circle cx="87" cy="36" r="1.2" fill="#F5D0FE" />
              </g>
            </svg>
          )}

          {/* LAYER 4 (z-30): Active-Speaker-Only Expanding Voice Waves Around Avatar Circle */}
          {activeSpeaking && (
            <div
              className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 aspect-square rounded-full pointer-events-none z-30"
              style={{
                top: config.holeTopPct,
                width: config.holeWidthPct,
              }}
              aria-hidden="true"
            >
              <span
                className="absolute -inset-1 rounded-full border-2 border-emerald-400/90 animate-speaker-wave-ring"
                style={{ boxShadow: '0 0 14px rgba(52,211,153,0.65)' }}
              />
              <span
                className="absolute -inset-1 rounded-full border-2 border-cyan-300/75 animate-speaker-wave-ring"
                style={{ animationDelay: '0.45s', boxShadow: '0 0 12px rgba(34,211,238,0.5)' }}
              />
            </div>
          )}

          {/* LAYER 5 (z-30): Mic Status Indicator Anchored Cleanly on Lower-Right */}
          <AnimatePresence>
            {occupied && (
              <motion.div
                key="mic_indicator"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0, opacity: 0, transition: { duration: 0.14 } }}
                transition={{ duration: 0.16 }}
                className={`absolute z-30 ${dims.micClass} rounded-full border border-white/80 flex items-center justify-center shadow-md ${
                  isMuted
                    ? 'bg-rose-600'
                    : activeSpeaking
                    ? 'bg-emerald-500 shadow-[0_0_10px_rgba(52,211,153,0.85)]'
                    : 'bg-[#120724]'
                }`}
              >
                {isMuted ? (
                  <MicOff className={`${dims.micIconClass} text-white`} />
                ) : (
                  <Mic
                    className={`${dims.micIconClass} ${
                      activeSpeaking ? 'text-white' : 'text-emerald-300'
                    }`}
                  />
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Optional Hero Badge (Host / Seat 2 / Lv.5 Lock) */}
      {badgeText && (
        <div
          className={`relative z-30 ${dims.badgeClass} rounded-full font-black uppercase shadow leading-none ${config.badgeClass}`}
        >
          {badgeText}
        </div>
      )}

      {/* Participant Name or Seat Number */}
      <span
        className={`${badgeText ? 'mt-0.5' : '-mt-0.5'} ${dims.nameClass} text-white/95 truncate text-center leading-tight drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]`}
      >
        {label}
      </span>

      {/* Lifetime Moderator Tag right below name on seat */}
      {occupied && isModerator && (
        <div className="mt-0.5 inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded-full bg-gradient-to-r from-cyan-500/95 via-sky-500/95 to-indigo-500/95 border border-cyan-200/50 shadow-[0_0_8px_rgba(34,211,238,0.45)]">
          <ShieldCheck className="w-2 h-2 text-white shrink-0" />
          <span className="text-[7px] font-black uppercase tracking-wider text-white leading-none">
            Mod
          </span>
        </div>
      )}

      {/* Gift Box + Live Coins Received Counter under every occupied Party Room seat */}
      {occupied && occupant && (
        <motion.button
          key={`seat_coins_${occupant.id}_${receivedCoins}`}
          type="button"
          initial={receivedCoins > 0 ? { scale: 1.14 } : false}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 460, damping: 20 }}
          onClick={(e) => {
            e.stopPropagation();
            if (onSeatGiftClick) {
              onSeatGiftClick(occupant);
            } else if (onGiftClick) {
              onGiftClick();
            } else {
              handleSeatTap();
            }
          }}
          title={`${receivedCoins.toLocaleString()} Coins gifted to ${occupant.name} — tap to send a gift`}
          aria-label={`Gift box for ${occupant.name}: ${receivedCoins.toLocaleString()} coins received`}
          className={`inline-flex items-center justify-center gap-0.5 rounded-full border backdrop-blur-md transition-all active:scale-95 ${dims.giftBtnClass} ${
            receivedCoins > 0
              ? 'bg-gradient-to-r from-[#2D1405]/90 via-[#3D1C08]/90 to-[#240B38]/90 border-amber-400/55 text-amber-200 shadow-[0_2px_10px_rgba(245,158,11,0.3)] hover:border-amber-300'
              : 'bg-[#120724]/80 border-white/15 text-white/80 hover:border-amber-400/45 hover:text-amber-200'
          }`}
        >
          <Gift
            className={`${dims.giftIconClass} shrink-0 ${
              receivedCoins > 0 ? 'text-amber-400' : 'text-pink-300'
            }`}
          />
          <span className="font-mono font-black tabular-nums leading-none whitespace-nowrap">
            {formatCompactSeatCoins(receivedCoins)}
          </span>
        </motion.button>
      )}
    </div>
  );
};

function arePartySeatPropsEqual(prev: PartySofaSeatProps, next: PartySofaSeatProps): boolean {
  return (
    prev.seatIndex === next.seatIndex &&
    prev.seatId === next.seatId &&
    prev.variant === next.variant &&
    prev.occupant?.id === next.occupant?.id &&
    prev.occupant?.name === next.occupant?.name &&
    prev.occupant?.avatar === next.occupant?.avatar &&
    prev.occupant?.vipLevel === next.occupant?.vipLevel &&
    prev.isSpeaking === next.isSpeaking &&
    prev.isMuted === next.isMuted &&
    prev.isLocked === next.isLocked &&
    prev.isLevelLocked === next.isLevelLocked &&
    prev.levelLockText === next.levelLockText &&
    prev.badgeText === next.badgeText &&
    prev.isModerator === next.isModerator &&
    prev.label === next.label &&
    prev.compact === next.compact &&
    prev.sizeTier === next.sizeTier &&
    prev.seatTheme === next.seatTheme &&
    prev.seatDesign === next.seatDesign &&
    prev.receivedCoins === next.receivedCoins &&
    prev.onSeatClick === next.onSeatClick &&
    prev.onSeatGiftClick === next.onSeatGiftClick &&
    prev.onClick === next.onClick &&
    prev.onGiftClick === next.onGiftClick
  );
}

export const PartySofaSeat = React.memo(PartySofaSeatInner, arePartySeatPropsEqual);
PartySofaSeat.displayName = 'PartySofaSeat';
