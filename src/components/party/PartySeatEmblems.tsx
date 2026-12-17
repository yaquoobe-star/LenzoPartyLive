import React from 'react';

interface SpeakingWaveRingsProps {
  tone?: 'emerald' | 'gold' | 'vip';
  level?: number;
  compact?: boolean;
}

/**
 * Concentric GPU-composited sound wave ripples radiating outward from an active speaker's seat.
 */
export const SpeakingWaveRings: React.FC<SpeakingWaveRingsProps> = ({
  tone = 'emerald',
  level = 40,
  compact = false,
}) => {
  const clamped = Math.max(0, Math.min(100, level));
  // Subtle amplitude boost based on real voice loudness without overflowing adjacent seats
  const intensity = clamped / 100;
  const maxScale = compact
    ? (1.36 + intensity * 0.14).toFixed(2)
    : (1.46 + intensity * 0.16).toFixed(2);

  const ringStyles =
    tone === 'gold'
      ? {
          ring1: 'border-emerald-300/95 shadow-[0_0_12px_rgba(52,211,153,0.75)]',
          ring2: 'border-amber-300/85 shadow-[0_0_10px_rgba(251,191,36,0.55)]',
          ring3: 'border-emerald-200/70',
        }
      : tone === 'vip'
      ? {
          ring1: 'border-emerald-300/95 shadow-[0_0_12px_rgba(52,211,153,0.75)]',
          ring2: 'border-fuchsia-300/85 shadow-[0_0_10px_rgba(232,121,249,0.55)]',
          ring3: 'border-emerald-200/70',
        }
      : {
          ring1: 'border-emerald-300/95 shadow-[0_0_11px_rgba(52,211,153,0.75)]',
          ring2: 'border-cyan-300/80 shadow-[0_0_8px_rgba(34,211,238,0.5)]',
          ring3: 'border-emerald-200/65',
        };

  const ringInset = compact ? 'inset-[10%]' : 'inset-[8%]';
  const borderWidth = compact ? 'border-[1.8px]' : 'border-[2.2px]';
  const waveVar = { '--wave-max-scale': maxScale } as React.CSSProperties;

  return (
    <span
      aria-hidden="true"
      data-testid="seat-speaking-waves"
      className="pointer-events-none absolute inset-0 flex items-center justify-center"
    >
      <span
        style={{ ...waveVar, animationDelay: '0ms' }}
        className={`absolute ${ringInset} rounded-full ${borderWidth} ${ringStyles.ring1} animate-speaker-wave-ring`}
      />
      <span
        style={{ ...waveVar, animationDelay: '410ms' }}
        className={`absolute ${ringInset} rounded-full ${borderWidth} ${ringStyles.ring2} animate-speaker-wave-ring`}
      />
      <span
        style={{ ...waveVar, animationDelay: '820ms' }}
        className={`absolute ${ringInset} rounded-full ${borderWidth} ${ringStyles.ring3} animate-speaker-wave-ring`}
      />
    </span>
  );
};

interface SpeakingWaveBarsProps {
  size?: 'xs' | 'sm';
  colorClass?: string;
}

/**
 * Compact 3-bar live voice equalizer wave indicator shown next to an active speaker's name.
 */
export const SpeakingWaveBars: React.FC<SpeakingWaveBarsProps> = ({
  size = 'xs',
  colorClass = 'bg-emerald-300',
}) => {
  const heightClass = size === 'sm' ? 'h-3' : 'h-2.5';
  const barWidth = size === 'sm' ? 'w-[2.5px]' : 'w-[2px]';

  return (
    <span
      aria-label="Talking"
      data-testid="seat-speaking-bars"
      className={`inline-flex items-end gap-[1.5px] ${heightClass} shrink-0`}
    >
      <span
        style={{ animationDelay: '0ms' }}
        className={`${barWidth} h-full rounded-full ${colorClass} animate-voice-wave-bar`}
      />
      <span
        style={{ animationDelay: '160ms' }}
        className={`${barWidth} h-full rounded-full ${colorClass} animate-voice-wave-bar`}
      />
      <span
        style={{ animationDelay: '320ms' }}
        className={`${barWidth} h-full rounded-full ${colorClass} animate-voice-wave-bar`}
      />
    </span>
  );
};

interface StarburstFrameProps {
  variant: 'host' | 'vip';
  speaking?: boolean;
  speakingLevel?: number;
  sizeClass?: string;
  children: React.ReactNode;
}

/**
 * Golden starburst / sun-crown halo frame matching the Host & VIP stage aesthetic.
 */
export const StarburstAvatarFrame: React.FC<StarburstFrameProps> = ({
  variant,
  speaking = false,
  speakingLevel = 0,
  sizeClass = 'w-[74px] h-[74px] sm:w-[82px] sm:h-[82px]',
  children,
}) => {
  const gradId = `sb-grad-${variant}-${speaking ? 'sp' : 'idle'}`;
  const rays = 16;
  const cx = 50;
  const cy = 50;
  const outerR = 47;
  const innerR = 39.5;
  const pts: string[] = [];
  for (let i = 0; i < rays * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (Math.PI * i) / rays - Math.PI / 2;
    pts.push(`${(cx + r * Math.cos(angle)).toFixed(2)},${(cy + r * Math.sin(angle)).toFixed(2)}`);
  }

  return (
    <div
      data-speaking={speaking ? 'true' : 'false'}
      className={`relative ${sizeClass} flex items-center justify-center shrink-0`}
    >
      {/* Expanding Concentric Voice Wave Ripples when Talking */}
      {speaking && (
        <SpeakingWaveRings
          tone={variant === 'host' ? 'gold' : 'vip'}
          level={speakingLevel}
        />
      )}

      {/* Soft radial aura behind starburst */}
      <div
        className={`pointer-events-none absolute inset-0 rounded-full blur-md transition-opacity duration-200 ${
          speaking
            ? 'bg-emerald-400/50 opacity-100 scale-110'
            : variant === 'host'
            ? 'bg-amber-400/30 opacity-90'
            : 'bg-fuchsia-400/28 opacity-85'
        }`}
      />
      {/* Starburst SVG Crown Ring */}
      <svg
        viewBox="0 0 100 100"
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 w-full h-full transition-transform duration-200 ${
          speaking ? 'scale-[1.05]' : ''
        }`}
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            {speaking ? (
              <>
                <stop offset="0%" stopColor="#6EE7B7" />
                <stop offset="50%" stopColor="#FDE047" />
                <stop offset="100%" stopColor="#34D399" />
              </>
            ) : variant === 'host' ? (
              <>
                <stop offset="0%" stopColor="#FEF08A" />
                <stop offset="50%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#D97706" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="#FDE68A" />
                <stop offset="50%" stopColor="#E879F9" />
                <stop offset="100%" stopColor="#9333EA" />
              </>
            )}
          </linearGradient>
        </defs>
        <polygon
          points={pts.join(' ')}
          fill={`url(#${gradId})`}
          fillOpacity={0.28}
          stroke={`url(#${gradId})`}
          strokeWidth={2.2}
          strokeLinejoin="round"
        />
        <circle
          cx="50"
          cy="50"
          r="37"
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={2}
          strokeOpacity={0.9}
        />
      </svg>

      {/* Inner Avatar Slot */}
      <div
        className={`relative z-10 w-[72%] h-[72%] rounded-full overflow-hidden flex items-center justify-center bg-[#180C32] shadow-inner transition-shadow duration-200 ${
          speaking ? 'ring-2 ring-emerald-300/95 shadow-[0_0_14px_rgba(52,211,153,0.75)]' : ''
        }`}
      >
        {children}
      </div>
    </div>
  );
};

interface StarSeatEmblemProps {
  idKey: string;
  sizeClass: string;
  occupied?: boolean;
  speaking?: boolean;
  speakingLevel?: number;
  locked?: boolean;
  accent?: 'gold' | 'vip';
  children: React.ReactNode;
}

/**
 * Smooth rounded 5-point Star-type glassmorphism seat emblem (NOT square).
 * Renders a luminous translucent star badge for empty seats and a star-framed halo with
 * expanding sound waves for actively talking seated users.
 */
export const StarSeatEmblem: React.FC<StarSeatEmblemProps> = ({
  idKey,
  sizeClass,
  occupied = false,
  speaking = false,
  speakingLevel = 0,
  locked = false,
  accent = 'gold',
  children,
}) => {
  const fillId = `star-fill-${idKey}`;
  const strokeId = `star-stroke-${idKey}`;
  const sheenId = `star-sheen-${idKey}`;

  // Clean symmetric 5-point star with soft rounded vertices via strokeLinejoin="round"
  const starPath =
    'M 50 7 L 62.6 33.4 L 91.8 37.3 L 70.4 57.6 L 75.8 86.6 L 50 72.6 L 24.2 86.6 L 29.6 57.6 L 8.2 37.3 L 37.4 33.4 Z';

  return (
    <div
      data-speaking={speaking ? 'true' : 'false'}
      className={`relative ${sizeClass} flex items-center justify-center shrink-0`}
    >
      {/* Expanding Concentric Voice Wave Ripples when Talking */}
      {speaking && (
        <SpeakingWaveRings
          tone={accent === 'vip' ? 'vip' : 'emerald'}
          level={speakingLevel}
          compact={true}
        />
      )}

      {speaking && (
        <div className="pointer-events-none absolute inset-0 rounded-full bg-emerald-400/40 blur-md scale-110" />
      )}
      <svg
        viewBox="0 0 100 100"
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 w-full h-full drop-shadow-[0_4px_10px_rgba(12,4,28,0.55)] transition-transform duration-150 ${
          speaking ? 'scale-[1.06]' : 'group-hover:scale-[1.04]'
        }`}
      >
        <defs>
          <linearGradient id={fillId} x1="0%" y1="0%" x2="100%" y2="100%">
            {locked ? (
              <>
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.08" />
                <stop offset="100%" stopColor="#1E1038" stopOpacity="0.45" />
              </>
            ) : accent === 'vip' ? (
              <>
                <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.28" />
                <stop offset="50%" stopColor="#C084FC" stopOpacity="0.24" />
                <stop offset="100%" stopColor="#4C1D95" stopOpacity="0.48" />
              </>
            ) : occupied ? (
              <>
                <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.34" />
                <stop offset="55%" stopColor="#9333EA" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#1E0B3B" stopOpacity="0.55" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.24" />
                <stop offset="48%" stopColor="#A855F7" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#1A0B33" stopOpacity="0.52" />
              </>
            )}
          </linearGradient>

          <linearGradient id={strokeId} x1="0%" y1="0%" x2="100%" y2="100%">
            {speaking ? (
              <>
                <stop offset="0%" stopColor="#6EE7B7" />
                <stop offset="100%" stopColor="#34D399" />
              </>
            ) : locked ? (
              <>
                <stop offset="0%" stopColor="#E9D5FF" stopOpacity="0.3" />
                <stop offset="100%" stopColor="#9333EA" stopOpacity="0.2" />
              </>
            ) : accent === 'vip' ? (
              <>
                <stop offset="0%" stopColor="#FDE047" stopOpacity="0.92" />
                <stop offset="100%" stopColor="#E879F9" stopOpacity="0.85" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.85" />
                <stop offset="55%" stopColor="#E9D5FF" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#F59E0B" stopOpacity="0.72" />
              </>
            )}
          </linearGradient>

          <linearGradient id={sheenId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.36" />
            <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.04" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Star Base Glass Fill + Luminous Border */}
        <path
          d={starPath}
          fill={`url(#${fillId})`}
          stroke={`url(#${strokeId})`}
          strokeWidth={speaking ? 4 : 3.2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {/* Subtle top glass sheen */}
        <path d={starPath} fill={`url(#${sheenId})`} />
      </svg>

      {/* Center Content (Icon or Circular DP) */}
      <div className="relative z-10 flex items-center justify-center w-full h-full">
        {children}
      </div>
    </div>
  );
};

interface AnimatedMicSeatEmblemProps {
  idKey: string;
  shape: 'square' | 'round';
  sizeClass: string;
  occupied?: boolean;
  speaking?: boolean;
  speakingLevel?: number;
  locked?: boolean;
  requested?: boolean;
  accent?: 'gold' | 'vip';
  children?: React.ReactNode;
}

/**
 * Animated Tilted Mic seat emblem (selectable in Square or Round frame) alongside the classic Star seats.
 * Empty seats display a glowing tilted studio condenser microphone with smooth floating tilt + sound-arc pulse.
 */
export const AnimatedMicSeatEmblem: React.FC<AnimatedMicSeatEmblemProps> = ({
  idKey,
  shape,
  sizeClass,
  occupied = false,
  speaking = false,
  speakingLevel = 0,
  locked = false,
  requested = false,
  accent = 'gold',
  children,
}) => {
  const isSquare = shape === 'square';
  const radiusClass = isSquare ? 'rounded-[18px]' : 'rounded-full';
  const micGradId = `tilted-mic-grad-${idKey}`;

  const frameStyleClass = speaking
    ? 'border-emerald-300 bg-gradient-to-br from-emerald-400/25 via-[#251149]/80 to-[#120726]/90 shadow-[0_0_18px_rgba(52,211,153,0.55)]'
    : locked
      ? 'border-purple-200/25 bg-[#190B33]/65 shadow-inner'
      : requested
        ? 'border-emerald-300/80 bg-gradient-to-br from-emerald-500/20 via-purple-800/45 to-[#16092D]/85 shadow-[0_0_14px_rgba(52,211,153,0.4)]'
        : accent === 'vip'
          ? 'border-fuchsia-300/80 bg-gradient-to-br from-amber-300/22 via-fuchsia-600/25 to-[#250D48]/85 shadow-[0_4px_14px_rgba(217,70,239,0.3)]'
          : occupied
            ? 'border-amber-200/85 bg-gradient-to-br from-amber-300/25 via-purple-600/30 to-[#1A0A36]/90 shadow-[0_4px_14px_rgba(139,32,255,0.32)]'
            : 'border-amber-300/65 bg-gradient-to-br from-amber-300/20 via-purple-600/24 to-[#16082E]/82 shadow-[0_4px_12px_rgba(12,4,28,0.55)]';

  return (
    <div
      data-speaking={speaking ? 'true' : 'false'}
      data-seat-design={isSquare ? 'mic_square' : 'mic_round'}
      className={`relative ${sizeClass} flex items-center justify-center shrink-0`}
    >
      {/* Concentric Voice Wave Ripples when Talking */}
      {speaking && (
        <SpeakingWaveRings
          tone={accent === 'vip' ? 'vip' : 'emerald'}
          level={speakingLevel}
          compact={true}
        />
      )}

      {speaking && (
        <div
          className={`pointer-events-none absolute inset-0 ${radiusClass} bg-emerald-400/40 blur-md scale-110`}
        />
      )}

      {/* Luminous Glassmorphism Square / Round Seat Container */}
      <div
        className={`relative z-10 w-[86%] h-[86%] ${radiusClass} border-[2px] backdrop-blur-md flex items-center justify-center overflow-hidden transition-transform duration-150 ${frameStyleClass} ${
          speaking ? 'scale-[1.05]' : 'group-hover:scale-[1.04]'
        }`}
      >
        {/* Subtle top glossy sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/20 to-transparent"
        />

        {/* If occupied or locked, render occupant DP or lock icon passed as children */}
        {occupied || locked ? (
          <div className="relative z-10 flex items-center justify-center w-full h-full">
            {children}
          </div>
        ) : (
          /* Empty Seat: Animated Tilted Studio Microphone Emblem */
          <div className="relative z-10 flex items-center justify-center w-full h-full">
            <svg
              viewBox="0 0 64 64"
              aria-hidden="true"
              className="w-[72%] h-[72%] animate-tilted-mic-float drop-shadow-[0_2px_6px_rgba(251,191,36,0.45)]"
            >
              <defs>
                <linearGradient id={micGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                  {requested ? (
                    <>
                      <stop offset="0%" stopColor="#6EE7B7" />
                      <stop offset="100%" stopColor="#10B981" />
                    </>
                  ) : accent === 'vip' ? (
                    <>
                      <stop offset="0%" stopColor="#FEF08A" />
                      <stop offset="55%" stopColor="#F0ABFC" />
                      <stop offset="100%" stopColor="#C026D3" />
                    </>
                  ) : (
                    <>
                      <stop offset="0%" stopColor="#FEF08A" />
                      <stop offset="52%" stopColor="#F472B6" />
                      <stop offset="100%" stopColor="#A855F7" />
                    </>
                  )}
                </linearGradient>
              </defs>

              {/* Pulsing Sound Waves around tilted mic head */}
              <path
                d="M 15 18 Q 10 24 15 30"
                fill="none"
                stroke={`url(#${micGradId})`}
                strokeWidth="2.4"
                strokeLinecap="round"
                className="animate-mic-arc-pulse"
              />
              <path
                d="M 49 18 Q 54 24 49 30"
                fill="none"
                stroke={`url(#${micGradId})`}
                strokeWidth="2.4"
                strokeLinecap="round"
                className="animate-mic-arc-pulse"
              />

              {/* Condenser Mic Capsule */}
              <rect
                x="23"
                y="11"
                width="18"
                height="26"
                rx="9"
                fill={`url(#${micGradId})`}
                stroke="#FFFFFF"
                strokeOpacity="0.6"
                strokeWidth="1.4"
              />
              {/* Capsule Acoustic Grille Lines */}
              <line x1="27" y1="18" x2="37" y2="18" stroke="#1A0A36" strokeOpacity="0.55" strokeWidth="1.6" strokeLinecap="round" />
              <line x1="26" y1="23" x2="38" y2="23" stroke="#1A0A36" strokeOpacity="0.55" strokeWidth="1.6" strokeLinecap="round" />
              <line x1="27" y1="28" x2="37" y2="28" stroke="#1A0A36" strokeOpacity="0.55" strokeWidth="1.6" strokeLinecap="round" />

              {/* Mic Cradle Arc */}
              <path
                d="M 17 29 A 15 15 0 0 0 47 29"
                fill="none"
                stroke={`url(#${micGradId})`}
                strokeWidth="3"
                strokeLinecap="round"
              />
              {/* Stand Stem & Base */}
              <line x1="32" y1="44" x2="32" y2="52" stroke={`url(#${micGradId})`} strokeWidth="3" strokeLinecap="round" />
              <line x1="24" y1="53" x2="40" y2="53" stroke={`url(#${micGradId})`} strokeWidth="3.2" strokeLinecap="round" />
            </svg>
          </div>
        )}
      </div>
    </div>
  );
};

