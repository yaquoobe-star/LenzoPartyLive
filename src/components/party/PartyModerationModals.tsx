import React, { useState } from 'react';
import { ShieldCheck, Ban, Clock, X, AlertTriangle, Loader2, Flag } from 'lucide-react';
import { RoomKickDuration } from '../../types';
import { ROOM_KICK_OPTIONS } from '../../services/roomModerationService';

export const ModBadge: React.FC<{ size?: 'xs' | 'sm'; className?: string }> = ({
  size = 'xs',
  className = '',
}) => (
  <span
    data-testid="mod-badge"
    className={`inline-flex items-center gap-0.5 rounded-full bg-gradient-to-r from-cyan-400 to-sky-400 text-slate-950 font-black uppercase tracking-wide shrink-0 shadow-sm ${
      size === 'sm' ? 'px-1.5 py-0.5 text-[9px]' : 'px-1.5 py-[1px] text-[8px]'
    } ${className}`}
  >
    <ShieldCheck className={size === 'sm' ? 'w-2.5 h-2.5' : 'w-2 h-2'} />
    MOD
  </span>
);

export interface KickTargetUser {
  id: string;
  name: string;
  avatar: string;
  level?: number;
  vipLevel?: number;
}

interface PartyKickDurationModalProps {
  target: KickTargetUser | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onConfirmKick: (duration: RoomKickDuration, reason: string) => Promise<void> | void;
}

export const PartyKickDurationModal: React.FC<PartyKickDurationModalProps> = ({
  target,
  isSubmitting = false,
  onClose,
  onConfirmKick,
}) => {
  const [selectedDuration, setSelectedDuration] = useState<RoomKickDuration>('session');
  const [reason, setReason] = useState('');

  if (!target) return null;

  return (
    <div
      className="fixed inset-0 z-[130] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        data-testid="party-kick-modal"
        className="w-full max-w-sm rounded-3xl bg-[#110c21]/95 border border-white/20 backdrop-blur-2xl shadow-2xl overflow-hidden text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between bg-gradient-to-r from-rose-500/20 via-transparent to-amber-500/15">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={target.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(target.name)}`}
              alt={target.name}
              className="w-10 h-10 rounded-full object-cover border border-rose-400/50 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Ban className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <h3 className="text-sm font-black truncate">Kick {target.name}</h3>
              </div>
              <p className="text-[11px] text-white/65">Choose how long they are barred from entering</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
            aria-label="Close kick modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="grid grid-cols-1 gap-2">
            {ROOM_KICK_OPTIONS.map((opt) => {
              const active = selectedDuration === opt.type;
              return (
                <button
                  key={opt.type}
                  type="button"
                  data-testid={`kick-duration-${opt.type}`}
                  onClick={() => setSelectedDuration(opt.type)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-2xl border transition-all flex items-center justify-between gap-2 ${
                    active
                      ? 'bg-rose-500/25 border-rose-400/70 shadow-[0_0_16px_rgba(244,63,94,0.28)]'
                      : 'bg-white/[0.05] border-white/10 hover:bg-white/10'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Clock className={`w-3.5 h-3.5 ${active ? 'text-rose-300' : 'text-white/55'}`} />
                      <span className="text-xs font-extrabold text-white">{opt.label}</span>
                    </div>
                    <p className="text-[10px] text-white/60 mt-0.5">{opt.description}</p>
                  </div>
                  <div
                    className={`w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center ${
                      active ? 'border-rose-400 bg-rose-500' : 'border-white/30'
                    }`}
                  >
                    {active && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                  </div>
                </button>
              );
            })}
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-white/55 mb-1">
              Reason (Optional)
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={120}
              placeholder="e.g. Disrupting the party room"
              className="w-full px-3 py-2 rounded-xl bg-white/[0.08] border border-white/15 text-xs text-white placeholder:text-white/40 outline-none focus:border-rose-400/60"
            />
          </div>

          <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-400/25 text-[10px] text-amber-200/90">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-300" />
            <span>
              {selectedDuration === 'session'
                ? 'User will be removed from this broadcast and may join your next stream.'
                : 'User will be removed immediately and blocked from entering your rooms until the timer expires.'}
            </span>
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1 py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white/85"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="confirm-kick-btn"
              disabled={isSubmitting}
              onClick={() => onConfirmKick(selectedDuration, reason.trim())}
              className="flex-1 py-2.5 rounded-2xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-xs font-black text-white shadow-lg flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Ban className="w-3.5 h-3.5" />}
              Kick User
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const REPORT_REASONS = [
  'Harassment or Abuse',
  'Inappropriate Voice / Audio',
  'Spam or Scam',
  'Hate Speech',
  'Impersonation',
  'Other Violation',
] as const;

interface PartyReportUserModalProps {
  target: KickTargetUser | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmitReport: (reason: string, details: string) => Promise<void> | void;
}

export const PartyReportUserModal: React.FC<PartyReportUserModalProps> = ({
  target,
  isSubmitting = false,
  onClose,
  onSubmitReport,
}) => {
  const [selectedReason, setSelectedReason] = useState<string>(REPORT_REASONS[0]);
  const [details, setDetails] = useState('');

  if (!target) return null;

  return (
    <div
      className="fixed inset-0 z-[130] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        data-testid="party-report-modal"
        className="w-full max-w-sm rounded-3xl bg-[#110c21]/95 border border-white/20 backdrop-blur-2xl shadow-2xl overflow-hidden text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between bg-gradient-to-r from-amber-500/20 via-transparent to-rose-500/15">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={target.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(target.name)}`}
              alt={target.name}
              className="w-10 h-10 rounded-full object-cover border border-amber-400/50 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Flag className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <h3 className="text-sm font-black truncate">Report {target.name}</h3>
              </div>
              <p className="text-[11px] text-white/65">Help keep Lenzo Party safe</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
            aria-label="Close report modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="grid grid-cols-1 gap-1.5">
            {REPORT_REASONS.map((reason) => {
              const active = selectedReason === reason;
              return (
                <button
                  key={reason}
                  type="button"
                  onClick={() => setSelectedReason(reason)}
                  className={`w-full text-left px-3 py-2 rounded-xl border text-xs font-bold transition-all flex items-center justify-between ${
                    active
                      ? 'bg-amber-500/20 border-amber-400/65 text-amber-100'
                      : 'bg-white/[0.05] border-white/10 text-white/80 hover:bg-white/10'
                  }`}
                >
                  <span>{reason}</span>
                  <div
                    className={`w-3.5 h-3.5 rounded-full border-2 shrink-0 flex items-center justify-center ${
                      active ? 'border-amber-400 bg-amber-400' : 'border-white/30'
                    }`}
                  >
                    {active && <div className="w-1.5 h-1.5 rounded-full bg-slate-950" />}
                  </div>
                </button>
              );
            })}
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-white/55 mb-1">
              Details (Optional)
            </label>
            <textarea
              rows={2}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              maxLength={240}
              placeholder="Describe what happened..."
              className="w-full px-3 py-2 rounded-xl bg-white/[0.08] border border-white/15 text-xs text-white placeholder:text-white/40 outline-none focus:border-amber-400/60 resize-none"
            />
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1 py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white/85"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="confirm-report-btn"
              disabled={isSubmitting}
              onClick={() => {
                void onSubmitReport(selectedReason, details.trim());
                setDetails('');
              }}
              className="flex-1 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 to-rose-500 hover:brightness-110 text-xs font-black text-white shadow-lg flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Flag className="w-3.5 h-3.5" />}
              Submit Report
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
