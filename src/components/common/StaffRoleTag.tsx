import React, { useEffect, useState } from 'react';
import { Crown, ShieldCheck } from 'lucide-react';
import { PublicStaffBadge } from '../../types';
import {
  getCachedPublicStaffBadge,
  subscribeVisibleBadgeStore,
} from '../../services/platformModerationService';

/**
 * React hook returning the real-time visible staff badge for any userId.
 * - Official Moderator -> 'official_moderator'
 * - Official ID        -> 'official_id'
 * - Private Moderator  -> 'none' (strictly stealth, never shown)
 */
export function usePublicStaffBadge(
  userId?: string | null,
  fallback?: PublicStaffBadge | null
): PublicStaffBadge {
  const [badge, setBadge] = useState<PublicStaffBadge>(() =>
    getCachedPublicStaffBadge(userId, fallback)
  );

  useEffect(() => {
    const sync = () => {
      setBadge(getCachedPublicStaffBadge(userId, fallback));
    };
    sync();
    return subscribeVisibleBadgeStore(sync);
  }, [userId, fallback]);

  return badge;
}

interface StaffRoleTagProps {
  userId?: string | null;
  badge?: PublicStaffBadge | null;
  /** 'xs' for chat messages / seat labels, 'sm' for headers / modals, 'md' for profiles */
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

/**
 * Renders the distinct identity tag next to a username:
 * - Official Moderator -> Cyan/Emerald shield tag "Official Moderator"
 * - Official ID        -> Royal Gold/Crimson crown tag "Lenzo Party Official"
 * - Private Moderator  -> Renders nothing (stealth)
 */
export const StaffRoleTag: React.FC<StaffRoleTagProps> = ({
  userId,
  badge: explicitBadge,
  size = 'sm',
  className = '',
}) => {
  const resolved = usePublicStaffBadge(userId, explicitBadge);

  if (resolved === 'none') return null;

  const sizeStyles =
    size === 'xs'
      ? 'px-1.5 py-[1px] text-[9px] gap-0.5'
      : size === 'md'
        ? 'px-2.5 py-0.5 text-[11px] gap-1'
        : 'px-2 py-0.5 text-[10px] gap-1';

  const iconSize = size === 'xs' ? 'w-2.5 h-2.5' : size === 'md' ? 'w-3.5 h-3.5' : 'w-3 h-3';

  if (resolved === 'official_id') {
    return (
      <span
        title="Lenzo Party Official ID"
        className={`inline-flex items-center shrink-0 rounded-md font-black tracking-wide uppercase leading-none bg-gradient-to-r from-[#581C0C] via-[#92400E] to-[#B45309] text-[#FEF08A] border border-[#FBBF24]/70 shadow-[0_0_10px_rgba(251,191,36,0.32)] ${sizeStyles} ${className}`}
      >
        <Crown className={`${iconSize} text-[#FDE047] shrink-0`} />
        <span>Lenzo Party Official</span>
      </span>
    );
  }

  return (
    <span
      title="Official Moderator"
      className={`inline-flex items-center shrink-0 rounded-md font-black tracking-wide uppercase leading-none bg-gradient-to-r from-[#064E3B] via-[#0F766E] to-[#0E7490] text-[#CCFBF1] border border-[#2DD4BF]/70 shadow-[0_0_10px_rgba(45,212,191,0.28)] ${sizeStyles} ${className}`}
    >
      <ShieldCheck className={`${iconSize} text-[#5EEAD4] shrink-0`} />
      <span>Official Moderator</span>
    </span>
  );
};
