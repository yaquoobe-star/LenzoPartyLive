import React from 'react';

interface StarburstFrameProps {
  variant: 'host' | 'vip';
  speaking?: boolean;
  sizeClass?: string;
  children: React.ReactNode;
}

/**
 * Golden starburst / sun-crown halo frame matching the Host & VIP stage aesthetic.
 */
export const StarburstAvatarFrame: React.FC<StarburstFrameProps> = ({
  variant,
  speaking = false,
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
    <div className={`relative ${sizeClass} flex items-center justify-center shrink-0`}>
      {/* Soft radial aura behind starburst */}
      <div
        className={`pointer-events-none absolute inset-0 rounded-full blur-md transition-opacity duration-200 ${
          speaking
            ? 'bg-emerald-400/45 opacity-100 scale-110'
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
      <div className="relative z-10 w-[72%] h-[72%] rounded-full overflow-hidden flex items-center justify-center bg-[#180C32] shadow-inner">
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
  locked?: boolean;
  accent?: 'gold' | 'vip';
  children: React.ReactNode;
}

/**
 * Smooth rounded 5-point Star-type glassmorphism seat emblem (NOT square).
 * Renders a luminous translucent star badge for empty seats and a star-framed halo for seated users.
 */
export const StarSeatEmblem: React.FC<StarSeatEmblemProps> = ({
  idKey,
  sizeClass,
  occupied = false,
  speaking = false,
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
    <div className={`relative ${sizeClass} flex items-center justify-center shrink-0`}>
      {speaking && (
        <div className="pointer-events-none absolute inset-0 rounded-full bg-emerald-400/35 blur-md scale-110" />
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
