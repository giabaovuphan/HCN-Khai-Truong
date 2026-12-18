import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Calendar,
  CheckCircle2,
  ExternalLink,
  MapPin,
  X,
  XCircle,
} from 'lucide-react';
import type {
  Assignment,
  ConfirmationStatus,
  NotificationType,
  OpeningEvent,
  RespondAssignmentOptions,
} from '../shared/types';
import {
  evaluateOpeningConfirmAction,
  formatDateRunsSummary,
  formatDateTime24h,
  getOpeningEffectiveDates,
  isUserPendingOpeningNoteConfirmation,
} from '../utils/scheduleUtils';
import { ClearableInput } from './ClearableFields';

export interface NotificationPopupItem {
  id: string;
  notificationId?: string | null;
  type: NotificationType;
  title: string;
  message: string;
  openingId: string | null;
  requiresConfirmation: boolean;
  createdAt: string;
  isTest?: boolean;
}

interface NotificationPopupModalProps {
  queue: NotificationPopupItem[];
  openings: OpeningEvent[];
  assignments?: Assignment[];
  currentUserId?: string;
  onCloseCurrent: () => void;
  onMarkRead: (id: string) => Promise<void>;
  onRespond: (
    openingId: string,
    status: ConfirmationStatus,
    busyNote?: string,
    options?: RespondAssignmentOptions
  ) => Promise<void>;
  onOpenOpening: (opening: OpeningEvent) => void;
}

export const NotificationPopupModal: React.FC<NotificationPopupModalProps> = ({
  queue,
  openings,
  assignments = [],
  currentUserId,
  onCloseCurrent,
  onMarkRead,
  onRespond,
  onOpenOpening,
}) => {
  const [busyOpen, setBusyOpen] = useState(false);
  const [busyNote, setBusyNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [optimisticConfirmed, setOptimisticConfirmed] = useState(false);
  const respondLockRef = useRef(false);

  const current = queue[0] || null;

  useEffect(() => {
    setOptimisticConfirmed(false);
    setSubmitting(false);
    respondLockRef.current = false;
  }, [current?.id]);

  const linkedOpening = useMemo(() => {
    if (!current?.openingId) return null;
    return openings.find((o) => o.id === current.openingId) || null;
  }, [current, openings]);

  const linkedDatesSummary = useMemo(
    () =>
      linkedOpening
        ? formatDateRunsSummary(getOpeningEffectiveDates(linkedOpening, assignments), true)
        : '',
    [linkedOpening, assignments]
  );

  const myOpeningAssignments = useMemo(() => {
    if (!linkedOpening) return [];
    return assignments.filter(
      (a) =>
        a.openingId === linkedOpening.id &&
        (!currentUserId || a.userId === currentUserId)
    );
  }, [linkedOpening, assignments, currentUserId]);

  const existingBusyNote = useMemo(
    () => myOpeningAssignments.find((a) => a.busyNote)?.busyNote || '',
    [myOpeningAssignments]
  );

  const needsNoteConfirmation = useMemo(
    () =>
      linkedOpening
        ? isUserPendingOpeningNoteConfirmation(linkedOpening, myOpeningAssignments)
        : false,
    [linkedOpening, myOpeningAssignments]
  );

  const hasPendingShift = useMemo(
    () => myOpeningAssignments.some((a) => a.confirmationStatus === 'pending'),
    [myOpeningAssignments]
  );

  const isNoteOnlyConfirm = Boolean(
    !hasPendingShift &&
      needsNoteConfirmation &&
      myOpeningAssignments.some((a) => a.confirmationStatus === 'confirmed')
  );
  const confirmActionState = evaluateOpeningConfirmAction({
    opening: linkedOpening,
    userAssignments: myOpeningAssignments,
    acknowledgeNoteOnly: isNoteOnlyConfirm,
  });
  const isConfirmLocked = !confirmActionState.canConfirm || optimisticConfirmed;

  if (!current) return null;

  const isCancelled = current.type === 'cancelled';
  const showConfirmationActions =
    !current.isTest &&
    current.requiresConfirmation &&
    Boolean(linkedOpening) &&
    linkedOpening?.status === 'active';

  const badgeLabel = current.isTest
    ? 'Thông báo thử nghiệm'
    : isCancelled
    ? 'Lịch đã hủy'
    : isNoteOnlyConfirm
    ? 'Cần xác nhận lưu ý mới'
    : current.requiresConfirmation
    ? 'Cần xác nhận tham gia'
    : 'Thông báo mới';

  const accentBg = isCancelled
    ? 'bg-red-600'
    : current.requiresConfirmation
    ? 'bg-orange-600'
    : 'bg-zinc-950 dark:bg-[#232427]';

  const handleAcknowledge = async () => {
    setBusyOpen(false);
    setBusyNote('');
    if (current.notificationId) {
      await onMarkRead(current.notificationId).catch(() => {});
    }
    onCloseCurrent();
  };

  const handleOpenDetails = async () => {
    if (!linkedOpening) return;
    setBusyOpen(false);
    setBusyNote('');
    if (current.notificationId) {
      await onMarkRead(current.notificationId).catch(() => {});
    }
    onOpenOpening(linkedOpening);
    onCloseCurrent();
  };

  const handleConfirm = async () => {
    if (!linkedOpening || respondLockRef.current || isConfirmLocked) return;
    respondLockRef.current = true;
    setOptimisticConfirmed(true);
    setSubmitting(true);
    try {
      await onRespond(
        linkedOpening.id,
        'confirmed',
        '',
        isNoteOnlyConfirm ? { acknowledgeNoteOnly: true } : undefined
      );
      setBusyOpen(false);
      setBusyNote('');
      onCloseCurrent();
    } catch (err) {
      setOptimisticConfirmed(false);
      throw err;
    } finally {
      respondLockRef.current = false;
      setSubmitting(false);
    }
  };

  const handleBusySubmit = async () => {
    if (!linkedOpening || respondLockRef.current) return;
    respondLockRef.current = true;
    setSubmitting(true);
    try {
      await onRespond(linkedOpening.id, 'busy', busyNote);
      setBusyOpen(false);
      setBusyNote('');
      onCloseCurrent();
    } finally {
      respondLockRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 sm:p-4 pt-safe pb-safe"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hcn-notif-popup-title"
    >
      <div className="w-full max-w-md bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden">
        {/* Accent top bar */}
        <div className={`px-4 py-3 text-white flex items-center justify-between gap-3 ${accentBg}`}>
          <div className="flex items-center gap-2 min-w-0">
            {isCancelled ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <BellRing className="w-4 h-4 shrink-0" />
            )}
            <span className="text-xs font-semibold uppercase tracking-wide truncate">
              {badgeLabel}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {queue.length > 1 && (
              <span className="px-2 py-0.5 rounded-md bg-white/20 text-[11px] font-mono font-semibold tabular-nums">
                1 / {queue.length}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setBusyOpen(false);
                setBusyNote('');
                onCloseCurrent();
              }}
              aria-label="Đóng pop-up thông báo"
              className="min-w-[44px] min-h-[44px] w-11 h-11 -mr-1.5 rounded-xl flex items-center justify-center hover:bg-white/15 active:bg-white/25 text-white cursor-pointer touch-manipulation"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-3.5">
          <div>
            <h3 id="hcn-notif-popup-title" className="text-base font-bold text-zinc-950 dark:text-zinc-100 leading-snug">
              {current.title}
            </h3>
            <p className="text-sm text-zinc-700 dark:text-zinc-300 mt-1.5 leading-relaxed">{current.message}</p>
            <div className="text-[11px] font-mono tabular-nums text-zinc-400 dark:text-zinc-500 mt-1.5">
              {formatDateTime24h(current.createdAt)}
            </div>
          </div>

          {linkedOpening && (
            <div className="bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 rounded-xl p-3 space-y-1.5 text-xs">
              <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                {linkedOpening.customerName} — {linkedOpening.locationName}
              </div>
              <div className="flex items-start gap-1.5 text-zinc-600 dark:text-zinc-300">
                <MapPin className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
                <span className="line-clamp-2">{linkedOpening.address}</span>
              </div>
              <div className="flex items-start gap-1.5 text-zinc-600 dark:text-zinc-300 tabular-nums">
                <Calendar className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400 shrink-0 mt-0.5" />
                <span>{linkedDatesSummary}</span>
              </div>
              {linkedOpening.notes && (
                <div className="pt-1.5 mt-1 border-t border-zinc-200 dark:border-zinc-700 text-amber-900 dark:text-amber-200 whitespace-pre-line leading-relaxed">
                  <span className="font-semibold">Lưu ý cho nhân sự:</span> {linkedOpening.notes}
                </div>
              )}
            </div>
          )}

          {/* Action Buttons */}
          {showConfirmationActions && linkedOpening ? (
            <div className="space-y-2.5 pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={submitting || isConfirmLocked}
                  aria-disabled={submitting || isConfirmLocked}
                  onClick={() => void handleConfirm()}
                  className={`min-h-[44px] px-4 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors ${
                    isConfirmLocked
                      ? 'bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 cursor-default'
                      : 'bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white cursor-pointer'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {isConfirmLocked
                      ? isNoteOnlyConfirm && optimisticConfirmed
                        ? 'Đã xác nhận nắm lưu ý'
                        : 'Đã xác nhận tham gia'
                      : isNoteOnlyConfirm
                      ? 'Xác nhận đã nắm lưu ý'
                      : needsNoteConfirmation
                      ? 'Xác nhận tham gia & lưu ý'
                      : 'Xác nhận tham gia'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setBusyOpen((prev) => {
                      const next = !prev;
                      if (next) setBusyNote(existingBusyNote);
                      return next;
                    });
                  }}
                  className="min-h-[44px] px-4 bg-white dark:bg-zinc-800 border border-red-200 dark:border-red-500/40 hover:bg-red-50 dark:hover:bg-red-950/35 disabled:opacity-60 text-red-700 dark:text-red-300 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <XCircle className="w-4 h-4" />
                  <span>Báo bận</span>
                </button>
              </div>

              {busyOpen && (
                <div className="flex gap-2 pt-0.5">
                  <ClearableInput
                    type="text"
                    value={busyNote}
                    onChange={(e) => setBusyNote(e.target.value)}
                    onClear={() => setBusyNote('')}
                    clearButtonLabel="Xóa lý do báo bận"
                    containerClassName="flex-1"
                    placeholder="Lý do báo bận (tùy chọn)..."
                    className="w-full min-h-[44px] px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                  />
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleBusySubmit()}
                    className="min-h-[44px] px-4 bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white text-xs font-semibold rounded-xl cursor-pointer shrink-0"
                  >
                    {submitting ? 'Đang gửi...' : 'Gửi'}
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleOpenDetails}
                  className="min-h-[44px] px-3 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-100 text-xs font-medium rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>Xem chi tiết</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBusyOpen(false);
                    setBusyNote('');
                    onCloseCurrent();
                  }}
                  className="min-h-[44px] px-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 text-xs font-medium rounded-xl cursor-pointer"
                >
                  Để sau
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {linkedOpening && (
                <button
                  type="button"
                  onClick={handleOpenDetails}
                  className="min-h-[44px] px-4 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-100 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Xem chi tiết</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={handleAcknowledge}
                className="min-h-[44px] px-5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-xl cursor-pointer"
              >
                Đã hiểu
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
