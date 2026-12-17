import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  IdCard,
  Phone,
  Search,
  ShieldCheck,
  User,
  X,
  XCircle,
} from 'lucide-react';
import type { KycRequestRecord } from '../../types';
import { adminApproveKycRequest, adminRejectKycRequest } from '../../services/kycService';

interface AdminKycSectionProps {
  requests: KycRequestRecord[];
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

type KycFilter = 'all' | 'pending' | 'approved' | 'rejected';

export const AdminKycSection: React.FC<AdminKycSectionProps> = ({
  requests,
  onNotify,
  onError,
}) => {
  const [filter, setFilter] = useState<KycFilter>('pending');
  const [searchText, setSearchText] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [zoomedImage, setZoomedImage] = useState<{ title: string; url: string } | null>(null);
  const [rejectTarget, setRejectTarget] = useState<KycRequestRecord | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const r of requests) {
      if (r.status === 'pending') pending += 1;
      else if (r.status === 'approved') approved += 1;
      else if (r.status === 'rejected') rejected += 1;
    }
    return { all: requests.length, pending, approved, rejected };
  }, [requests]);

  const filteredRequests = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return requests.filter((r) => {
      if (filter !== 'all' && r.status !== filter) return false;
      if (!q) return true;
      return (
        r.fullName.toLowerCase().includes(q) ||
        r.userName.toLowerCase().includes(q) ||
        r.displayId.toLowerCase().includes(q) ||
        r.phoneNumber.toLowerCase().includes(q) ||
        r.accountNumber.toLowerCase().includes(q) ||
        r.uid.toLowerCase().includes(q)
      );
    });
  }, [requests, filter, searchText]);

  const handleApprove = async (req: KycRequestRecord) => {
    setBusyUid(req.uid);
    const res = await adminApproveKycRequest(req);
    setBusyUid(null);
    if (res.success) {
      onNotify(
        `KYC Approved for ${req.fullName} (ID: ${req.displayId}). KYC Verified DP tag applied & Inbox confirmation sent.`
      );
    } else {
      onError(res.error || 'Could not approve KYC request.');
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectTarget) return;
    setBusyUid(rejectTarget.uid);
    const res = await adminRejectKycRequest(rejectTarget, rejectReason);
    setBusyUid(null);
    if (res.success) {
      onNotify(`KYC Rejected for ${rejectTarget.fullName}. User notified via Inbox.`);
      setRejectTarget(null);
      setRejectReason('');
    } else {
      onError(res.error || 'Could not reject KYC request.');
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl bg-[#130E24] border border-[#261E40] p-3.5">
          <div className="text-[11px] font-semibold text-[#A59BC4]">Pending Review</div>
          <div className="text-2xl font-black text-amber-300 tabular-nums mt-1">{counts.pending}</div>
        </div>
        <div className="rounded-xl bg-[#130E24] border border-[#261E40] p-3.5">
          <div className="text-[11px] font-semibold text-[#A59BC4]">KYC Approved</div>
          <div className="text-2xl font-black text-emerald-400 tabular-nums mt-1">{counts.approved}</div>
        </div>
        <div className="rounded-xl bg-[#130E24] border border-[#261E40] p-3.5">
          <div className="text-[11px] font-semibold text-[#A59BC4]">Rejected</div>
          <div className="text-2xl font-black text-rose-400 tabular-nums mt-1">{counts.rejected}</div>
        </div>
        <div className="rounded-xl bg-[#130E24] border border-[#261E40] p-3.5">
          <div className="text-[11px] font-semibold text-[#A59BC4]">Total Submissions</div>
          <div className="text-2xl font-black text-white tabular-nums mt-1">{counts.all}</div>
        </div>
      </div>

      {/* Filter Tabs + Search */}
      <div className="rounded-xl bg-[#130E24] border border-[#261E40] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['pending', 'approved', 'rejected', 'all'] as KycFilter[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-colors ${
                filter === tab
                  ? 'bg-[#FFC84A] text-[#0B0716]'
                  : 'bg-white/[0.06] text-[#B4A9D1] hover:bg-white/[0.12] hover:text-white'
              }`}
            >
              {tab} ({counts[tab]})
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#8E83B0] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search name, ID, phone, account..."
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#0D091A] border border-[#282046] text-xs text-white placeholder:text-[#7E739F] focus:outline-none focus:border-[#FFC84A]/60"
          />
        </div>
      </div>

      {/* Submissions List */}
      {filteredRequests.length === 0 ? (
        <div className="rounded-xl bg-[#130E24] border border-[#261E40] p-10 text-center space-y-2">
          <IdCard className="w-8 h-8 text-[#8E83B0] mx-auto" />
          <p className="text-sm font-bold text-white">No KYC submissions in this queue</p>
          <p className="text-xs text-[#A59BC4]">
            When users submit their Full Name, Phone Number, Account Number, and ID Card photos from Settings → KYC Verification, they will appear here for review.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredRequests.map((req) => {
            const isBusy = busyUid === req.uid;
            const statusStyle =
              req.status === 'approved'
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                : req.status === 'rejected'
                  ? 'bg-rose-500/15 border-rose-400/40 text-rose-300'
                  : 'bg-amber-500/15 border-amber-400/40 text-amber-300';

            return (
              <div
                key={req.uid}
                className="rounded-2xl bg-[#130E24] border border-[#261E40] p-4 space-y-3.5 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  {/* User Identity Row */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-full overflow-hidden bg-[#1E1438] border border-white/10 shrink-0 flex items-center justify-center">
                        {req.userAvatar ? (
                          <img
                            src={req.userAvatar}
                            alt={req.userName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className="w-5 h-5 text-[#A59BC4]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-white truncate">{req.userName}</div>
                        <div className="text-[11px] font-mono text-[#FFC84A] truncate">
                          ID: {req.displayId} {req.username ? `· ${req.username}` : ''}
                        </div>
                        <div className="text-[10px] text-[#8E83B0] mt-0.5">
                          Submitted {new Date(req.submittedAtMillis || Date.now()).toLocaleString()}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[10px] font-extrabold uppercase tracking-wide shrink-0 ${statusStyle}`}
                    >
                      {req.status === 'approved' ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : req.status === 'rejected' ? (
                        <XCircle className="w-3 h-3" />
                      ) : (
                        <Clock className="w-3 h-3" />
                      )}
                      <span>{req.status}</span>
                    </span>
                  </div>

                  {/* Submitted KYC Form Fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-xl bg-[#0D091A] border border-[#241B3E] p-3">
                    <div className="min-w-0">
                      <div className="text-[10px] text-[#8E83B0] flex items-center gap-1">
                        <User className="w-3 h-3 text-cyan-400" />
                        <span>Full Name (Account Title)</span>
                      </div>
                      <div className="text-xs font-bold text-white mt-0.5 break-words">{req.fullName}</div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] text-[#8E83B0] flex items-center gap-1">
                        <Phone className="w-3 h-3 text-emerald-400" />
                        <span>Phone Number</span>
                      </div>
                      <div className="text-xs font-mono font-bold text-white mt-0.5 break-all">
                        {req.phoneNumber}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] text-[#8E83B0] flex items-center gap-1">
                        <CreditCard className="w-3 h-3 text-amber-400" />
                        <span>Account Number</span>
                      </div>
                      <div className="text-xs font-mono font-bold text-white mt-0.5 break-all">
                        {req.accountNumber}
                      </div>
                    </div>
                  </div>

                  {/* ID Card Front & Back Photos */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setZoomedImage({
                          title: `${req.fullName} — ID Card Front`,
                          url: req.idCardFrontUrl,
                        })
                      }
                      className="group relative rounded-xl overflow-hidden border border-white/10 bg-[#090612] aspect-[16/10] text-left"
                    >
                      <img
                        src={req.idCardFrontUrl}
                        alt="ID Card Front"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                      <div className="absolute inset-x-0 bottom-0 px-2.5 py-1.5 bg-gradient-to-t from-black/90 to-transparent flex items-center justify-between">
                        <span className="text-[10px] font-bold text-white">ID Card Front</span>
                        <Eye className="w-3.5 h-3.5 text-[#FFC84A]" />
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setZoomedImage({
                          title: `${req.fullName} — ID Card Back`,
                          url: req.idCardBackUrl,
                        })
                      }
                      className="group relative rounded-xl overflow-hidden border border-white/10 bg-[#090612] aspect-[16/10] text-left"
                    >
                      <img
                        src={req.idCardBackUrl}
                        alt="ID Card Back"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                      <div className="absolute inset-x-0 bottom-0 px-2.5 py-1.5 bg-gradient-to-t from-black/90 to-transparent flex items-center justify-between">
                        <span className="text-[10px] font-bold text-white">ID Card Back</span>
                        <Eye className="w-3.5 h-3.5 text-[#FFC84A]" />
                      </div>
                    </button>
                  </div>

                  {req.status === 'rejected' && req.rejectionReason && (
                    <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-[11px] text-rose-200">
                      <span className="font-bold">Rejection Reason:</span> {req.rejectionReason}
                    </div>
                  )}

                  {req.reviewedAt && (
                    <div className="text-[10px] text-[#8E83B0]">
                      Reviewed {new Date(req.reviewedAt).toLocaleString()}
                      {req.reviewedBy ? ` by ${req.reviewedBy}` : ''}
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-2 pt-2 border-t border-white/[0.06]">
                  {req.status !== 'approved' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleApprove(req)}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#051811] text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>{isBusy ? 'Approving...' : 'Approve & Send Inbox Message'}</span>
                    </button>
                  )}

                  {req.status !== 'rejected' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setRejectTarget(req);
                        setRejectReason(req.rejectionReason || '');
                      }}
                      className="py-2.5 px-3.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 disabled:opacity-50 text-rose-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>{req.status === 'approved' ? 'Revoke' : 'Reject'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Fullscreen ID Card Zoom Modal */}
      {zoomedImage && (
        <div
          className="fixed inset-0 z-[130] bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setZoomedImage(null)}
        >
          <div
            className="max-w-3xl w-full bg-[#130E24] border border-white/15 rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
              <h3 className="text-xs sm:text-sm font-bold text-white truncate">{zoomedImage.title}</h3>
              <button
                type="button"
                onClick={() => setZoomedImage(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-black flex items-center justify-center max-h-[78vh] overflow-auto">
              <img
                src={zoomedImage.url}
                alt={zoomedImage.title}
                className="max-w-full max-h-[72vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-[130] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !busyUid && setRejectTarget(null)}
        >
          <div
            className="max-w-md w-full bg-[#130E24] border border-rose-500/40 rounded-2xl p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-white">
                Reject KYC — {rejectTarget.fullName}
              </h3>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="p-1 rounded-lg text-[#A59BC4] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#C8BFE0]">
                Reason sent to user&apos;s Inbox
              </label>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g. ID Card photo is blurry or Full Name does not match account title."
                className="w-full rounded-xl bg-[#0D091A] border border-[#2C224A] p-3 text-xs text-white placeholder:text-[#7E739F] focus:outline-none focus:border-rose-400"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={Boolean(busyUid)}
                onClick={() => setRejectTarget(null)}
                className="flex-1 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(busyUid)}
                onClick={() => void handleConfirmReject()}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-extrabold text-white disabled:opacity-50"
              >
                {busyUid ? 'Saving...' : 'Confirm Reject'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
