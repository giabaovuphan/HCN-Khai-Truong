import React, { useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Loader2,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import type {
  KioskAttendance,
  KioskShift,
  OvertimeMultiplier,
  OvertimeRequest,
  OvertimeRequestPayloadInput,
  OvertimeRequestStatus,
  OvertimeScopeKind,
  TakeawayKiosk,
  TakeawayStore,
  UserProfile,
} from '../shared/types';
import {
  overtimeScopeLabel,
  overtimeStatusLabel,
} from '../lib/firestoreValidation';
import { formatDateDMY, formatDateTime24h, formatTime24h } from '../utils/scheduleUtils';
import { formatActionError } from '../utils/takeawayUtils';

export interface OvertimeProposalModalProps {
  shift: KioskShift;
  attendance: KioskAttendance;
  locationName: string;
  extra: {
    earlyMinutes: number;
    lateMinutes: number;
    totalExtraMinutes: number;
  };
  onSubmit: (input: OvertimeRequestPayloadInput) => Promise<void>;
  onClose: () => void;
}

export const OvertimeProposalModal: React.FC<OvertimeProposalModalProps> = ({
  shift,
  attendance,
  locationName,
  extra,
  onSubmit,
  onClose,
}) => {
  const availableScopes = useMemo<Array<{ id: OvertimeScopeKind; label: string; maxMins: number }>>(() => {
    const items: Array<{ id: OvertimeScopeKind; label: string; maxMins: number }> = [];
    if (extra.earlyMinutes > 0 && extra.lateMinutes > 0) {
      items.push({
        id: 'both',
        label: `Cả vào sớm & ra trễ (${extra.totalExtraMinutes}p)`,
        maxMins: extra.totalExtraMinutes,
      });
    }
    if (extra.earlyMinutes > 0) {
      items.push({
        id: 'early',
        label: `Vào sớm (${extra.earlyMinutes}p)`,
        maxMins: extra.earlyMinutes,
      });
    }
    if (extra.lateMinutes > 0) {
      items.push({
        id: 'late',
        label: `Ra trễ (${extra.lateMinutes}p)`,
        maxMins: extra.lateMinutes,
      });
    }
    return items;
  }, [extra.earlyMinutes, extra.lateMinutes, extra.totalExtraMinutes]);

  const [scope, setScope] = useState<OvertimeScopeKind>(
    () => availableScopes[0]?.id || 'late'
  );
  const maxForScope = useMemo(() => {
    if (scope === 'early') return extra.earlyMinutes;
    if (scope === 'late') return extra.lateMinutes;
    return extra.totalExtraMinutes;
  }, [scope, extra.earlyMinutes, extra.lateMinutes, extra.totalExtraMinutes]);

  const [requestedMinutes, setRequestedMinutes] = useState<number>(() => maxForScope);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSelectScope = (nextScope: OvertimeScopeKind) => {
    setScope(nextScope);
    const nextMax =
      nextScope === 'early'
        ? extra.earlyMinutes
        : nextScope === 'late'
        ? extra.lateMinutes
        : extra.totalExtraMinutes;
    setRequestedMinutes(nextMax);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const mins = Math.round(Number(requestedMinutes));
    if (!Number.isFinite(mins) || mins <= 0 || mins > maxForScope) {
      setError(`Số phút tăng ca đề xuất phải từ 1 đến ${maxForScope} phút.`);
      return;
    }
    if (reason.trim().length < 5) {
      setError('Vui lòng nhập lý do tăng ca (tối thiểu 5 ký tự).');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({
        attendanceId: attendance.id,
        shiftId: shift.id,
        scope,
        requestedMinutes: mins,
        reason: reason.trim(),
      });
      onClose();
    } catch (err) {
      setError(formatActionError(err, 'Không thể gửi đề xuất tăng ca.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ot-proposal-modal-title"
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#fdfcfa] dark:bg-zinc-900 border border-[#e6dfd3] dark:border-zinc-800 shadow-2xl p-4 sm:p-6 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3
                id="ot-proposal-modal-title"
                className="text-base font-bold text-zinc-900 dark:text-zinc-50 truncate"
              >
                Đề xuất giờ tăng ca (OT)
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                {formatDateDMY(shift.workDate)} · {shift.shiftName} · {locationName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="min-w-[36px] min-h-[36px] rounded-xl border border-[#e6dfd3] dark:border-zinc-700 flex items-center justify-center text-zinc-500 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Time Summary */}
        <div className="rounded-xl border border-[#e6dfd3] dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3.5 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2 tabular-nums">
            <span className="text-zinc-500 dark:text-zinc-400">Giờ ca chính thức:</span>
            <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
              {shift.startTime} – {shift.endTime}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 tabular-nums">
            <span className="text-zinc-500 dark:text-zinc-400">Chấm công thực tế:</span>
            <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
              {formatTime24h(attendance.checkInAt)} – {formatTime24h(attendance.checkOutAt)}
            </span>
          </div>
          <div className="pt-2 border-t border-[#efe8dc] dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold tabular-nums">
            <span className="text-amber-700 dark:text-amber-400">
              Vào sớm: {extra.earlyMinutes}p · Ra trễ: {extra.lateMinutes}p
            </span>
            <span className="text-[#c2410c] dark:text-orange-400">
              Tổng phút dư: {extra.totalExtraMinutes} phút
            </span>
          </div>
        </div>

        {/* Scope Selector */}
        {availableScopes.length > 1 && (
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Khoảng thời gian đề xuất tăng ca
            </label>
            <div className="flex flex-wrap gap-1.5">
              {availableScopes.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectScope(opt.id)}
                  className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                    scope === opt.id
                      ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/35 text-[#c2410c] dark:text-orange-300'
                      : 'border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Requested Minutes */}
        <div className="space-y-1">
          <label
            htmlFor="ot-requested-minutes"
            className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
          >
            Số phút tăng ca đề xuất (tối đa {maxForScope} phút)
          </label>
          <input
            id="ot-requested-minutes"
            type="number"
            min={1}
            max={maxForScope}
            required
            inputMode="numeric"
            value={requestedMinutes}
            onChange={(e) =>
              setRequestedMinutes(
                Math.min(maxForScope, Math.max(0, Math.round(Number(e.target.value || 0))))
              )
            }
            className="w-full h-10 px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-mono font-bold tabular-nums text-zinc-900 dark:text-zinc-100"
          />
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Quản lý sẽ xem xét và chọn hệ số nhân lương tăng ca (1.5x, 2x hoặc 3x) khi duyệt đơn.
          </p>
        </div>

        {/* Reason */}
        <div className="space-y-1">
          <label
            htmlFor="ot-reason-input"
            className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
          >
            Lý do tăng ca *
          </label>
          <textarea
            id="ot-reason-input"
            rows={3}
            required
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="VD: Khách đông cuối ca, ở lại vệ sinh quầy và kiểm kê nguyên liệu..."
            className="w-full px-3 py-2 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100"
          />
        </div>

        {error && (
          <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#efe8dc] dark:border-zinc-800">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="min-h-[40px] px-4 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[40px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>{submitting ? 'Đang gửi...' : 'Gửi đề xuất tăng ca'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};

interface OvertimeQueueSectionProps {
  currentUser: UserProfile;
  isStaffSelfAttendance: boolean;
  canApprove: boolean;
  overtimeRequests: OvertimeRequest[];
  kioskMap: Map<string, TakeawayKiosk>;
  storeMap: Map<string, TakeawayStore>;
  onReviewOvertime?: (
    reqId: string,
    decision: 'approved' | 'rejected',
    opts?: {
      approvedMinutes?: number;
      multiplier?: OvertimeMultiplier;
      reviewNote?: string;
    }
  ) => Promise<void>;
  onCancelOvertime?: (reqId: string) => Promise<void>;
  canSuperviseOvertime?: (req: OvertimeRequest) => boolean;
}

const MULTIPLIER_OPTIONS: OvertimeMultiplier[] = [1.5, 2, 3];

export const OvertimeQueueSection: React.FC<OvertimeQueueSectionProps> = ({
  currentUser,
  isStaffSelfAttendance,
  canApprove,
  overtimeRequests,
  kioskMap,
  storeMap,
  onReviewOvertime,
  onCancelOvertime,
  canSuperviseOvertime,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | OvertimeRequestStatus>('all');
  const [draftMinutesById, setDraftMinutesById] = useState<Record<string, number>>({});
  const [draftMultById, setDraftMultById] = useState<Record<string, OvertimeMultiplier>>({});
  const [draftNoteById, setDraftNoteById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const visibleRequests = useMemo(() => {
    return overtimeRequests.filter((req) => {
      if (statusFilter !== 'all' && req.status !== statusFilter) return false;
      if (isStaffSelfAttendance && !canApprove) {
        return req.userId === currentUser.id;
      }
      if (req.userId === currentUser.id) return true;
      if (!canApprove) return false;
      return canSuperviseOvertime ? canSuperviseOvertime(req) : true;
    });
  }, [
    overtimeRequests,
    statusFilter,
    isStaffSelfAttendance,
    canApprove,
    currentUser.id,
    canSuperviseOvertime,
  ]);

  const pendingCount = useMemo(
    () => visibleRequests.filter((r) => r.status === 'pending').length,
    [visibleRequests]
  );

  const handleReview = async (req: OvertimeRequest, decision: 'approved' | 'rejected') => {
    if (!onReviewOvertime || busyId) return;
    setActionError(null);
    const note = (draftNoteById[req.id] || '').trim();
    if (decision === 'rejected' && note.length < 3) {
      setActionError('Vui lòng nhập lý do từ chối đơn tăng ca (tối thiểu 3 ký tự).');
      return;
    }
    const maxExtra = Math.max(req.requestedMinutes, req.earlyMinutes + req.lateMinutes);
    const approvedMinutes = Math.min(
      maxExtra,
      Math.max(1, Math.round(draftMinutesById[req.id] ?? req.requestedMinutes))
    );
    const multiplier: OvertimeMultiplier = draftMultById[req.id] ?? 1.5;

    setBusyId(req.id);
    try {
      await onReviewOvertime(req.id, decision, {
        approvedMinutes,
        multiplier,
        reviewNote: note,
      });
    } catch (err) {
      setActionError(formatActionError(err, 'Không thể xử lý đơn đề xuất tăng ca.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (req: OvertimeRequest) => {
    if (!onCancelOvertime || busyId) return;
    setActionError(null);
    setBusyId(req.id);
    try {
      await onCancelOvertime(req.id);
    } catch (err) {
      setActionError(formatActionError(err, 'Không thể hủy đề xuất tăng ca.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section
      id="overtime-requests-section"
      className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4 sm:p-5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50 inline-flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>
              {canApprove ? 'Đề xuất tăng ca (OT) cần duyệt & lịch sử' : 'Đề xuất tăng ca (OT) của tôi'}
            </span>
            {pendingCount > 0 && (
              <span className="ml-1 text-xs font-mono font-bold text-[#c2410c] dark:text-orange-400">
                ({pendingCount} chờ duyệt)
              </span>
            )}
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            {canApprove
              ? 'Kiểm tra phút vào sớm / ra trễ thực tế, điều chỉnh phút duyệt và chọn hệ số 1.5x, 2x hoặc 3x.'
              : 'Gửi đề xuất tăng ca ngay trên các ca đã hoàn thành có giờ vào sớm hoặc ra trễ.'}
          </p>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | OvertimeRequestStatus)}
          aria-label="Lọc trạng thái tăng ca"
          className="h-9 px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-medium text-zinc-900 dark:text-zinc-100"
        >
          <option value="all">Tất cả trạng thái</option>
          <option value="pending">Chờ duyệt</option>
          <option value="approved">Đã duyệt</option>
          <option value="rejected">Từ chối</option>
          <option value="cancelled">Đã hủy</option>
        </select>
      </div>

      {actionError && (
        <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
          {actionError}
        </div>
      )}

      {visibleRequests.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#dfd5c5] dark:border-zinc-700 p-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
          Chưa có đề xuất tăng ca nào phù hợp với bộ lọc.
        </div>
      ) : (
        <div className="divide-y divide-[#efe8dc] dark:divide-zinc-800 rounded-xl border border-[#e6dfd3] dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden">
          {visibleRequests.map((req) => {
            const locName =
              kioskMap.get(req.kioskId)?.name ||
              storeMap.get(req.storeId)?.name ||
              'Điểm làm việc';
            const canActReview =
              canApprove &&
              req.status === 'pending' &&
              req.userId !== currentUser.id &&
              Boolean(onReviewOvertime);
            const canActCancel =
              req.status === 'pending' &&
              req.userId === currentUser.id &&
              Boolean(onCancelOvertime);
            const maxExtra = Math.max(req.requestedMinutes, req.earlyMinutes + req.lateMinutes);
            const currentDraftMins = draftMinutesById[req.id] ?? req.requestedMinutes;
            const currentDraftMult: OvertimeMultiplier = draftMultById[req.id] ?? 1.5;
            const currentDraftNote = draftNoteById[req.id] ?? '';
            const isBusy = busyId === req.id;

            const statusTone =
              req.status === 'approved'
                ? 'text-emerald-700 dark:text-emerald-400'
                : req.status === 'rejected'
                ? 'text-rose-700 dark:text-rose-400'
                : req.status === 'cancelled'
                ? 'text-zinc-500 dark:text-zinc-400'
                : 'text-amber-700 dark:text-amber-400';

            return (
              <div key={req.id} className="p-3.5 sm:p-4 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-bold text-zinc-900 dark:text-zinc-50">
                        {req.userName}
                      </span>
                      <span className="font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
                        · {formatDateDMY(req.workDate)} · {req.shiftName} ({req.expectedStartTime}–{req.expectedEndTime})
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                      {locName} · {overtimeScopeLabel(req.scope)} (Vào sớm {req.earlyMinutes}p / Ra trễ {req.lateMinutes}p)
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className={`font-bold ${statusTone}`}>
                      {overtimeStatusLabel(req.status)}
                    </span>
                    <div className="text-[11px] font-mono font-bold tabular-nums text-zinc-800 dark:text-zinc-200 mt-0.5">
                      {req.status === 'approved' && req.approvedMinutes && req.multiplier
                        ? `Duyệt ${req.approvedMinutes}p × ${req.multiplier}x`
                        : `Đề xuất ${req.requestedMinutes} phút`}
                    </div>
                  </div>
                </div>

                <div className="text-zinc-700 dark:text-zinc-300">
                  <span className="font-semibold text-zinc-500 dark:text-zinc-400">Lý do: </span>
                  {req.reason}
                </div>

                {req.reviewNote && (
                  <div className="text-[11px] text-zinc-600 dark:text-zinc-400">
                    <span className="font-semibold">
                      Phản hồi ({req.reviewedByName || 'Quản lý'}
                      {req.reviewedAt ? ` · ${formatDateTime24h(req.reviewedAt)}` : ''}):{' '}
                    </span>
                    {req.reviewNote}
                  </div>
                )}

                {canActReview && (
                  <div className="pt-2.5 border-t border-[#efe8dc] dark:border-zinc-800 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex items-center gap-1.5">
                        <label
                          htmlFor={`ot-mins-${req.id}`}
                          className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400"
                        >
                          Phút duyệt:
                        </label>
                        <input
                          id={`ot-mins-${req.id}`}
                          type="number"
                          min={1}
                          max={maxExtra}
                          inputMode="numeric"
                          value={currentDraftMins}
                          onChange={(e) =>
                            setDraftMinutesById((prev) => ({
                              ...prev,
                              [req.id]: Math.min(
                                maxExtra,
                                Math.max(1, Math.round(Number(e.target.value || 1)))
                              ),
                            }))
                          }
                          className="w-20 h-8 px-2 rounded-lg border border-[#dfd5c5] dark:border-zinc-700 bg-[#fdfcfa] dark:bg-zinc-900 font-mono font-bold tabular-nums text-xs text-zinc-900 dark:text-zinc-100"
                        />
                        <span className="text-[11px] text-zinc-400 tabular-nums">/{maxExtra}p</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                          Hệ số OT:
                        </span>
                        <div className="inline-flex rounded-lg border border-[#dfd5c5] dark:border-zinc-700 p-0.5 bg-[#f6f1e8] dark:bg-zinc-900">
                          {MULTIPLIER_OPTIONS.map((mult) => (
                            <button
                              key={mult}
                              type="button"
                              onClick={() =>
                                setDraftMultById((prev) => ({ ...prev, [req.id]: mult }))
                              }
                              className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-bold cursor-pointer transition-colors ${
                                currentDraftMult === mult
                                  ? 'bg-orange-600 text-white'
                                  : 'text-zinc-700 dark:text-zinc-300 hover:text-zinc-950'
                              }`}
                            >
                              {mult}x
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        maxLength={300}
                        value={currentDraftNote}
                        onChange={(e) =>
                          setDraftNoteById((prev) => ({ ...prev, [req.id]: e.target.value }))
                        }
                        placeholder="Ghi chú duyệt hoặc lý do từ chối..."
                        className="flex-1 h-9 px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-[#fdfcfa] dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100"
                      />
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleReview(req, 'approved')}
                          className="min-h-[36px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                          <span>Duyệt ({currentDraftMult}x)</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleReview(req, 'rejected')}
                          className="min-h-[36px] px-3 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100 disabled:opacity-50 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Từ chối</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {canActCancel && (
                  <div className="pt-1 flex justify-end">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleCancel(req)}
                      className="min-h-[32px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 hover:text-rose-600 cursor-pointer"
                    >
                      {isBusy ? 'Đang hủy...' : 'Hủy đề xuất'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
