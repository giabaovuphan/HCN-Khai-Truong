import React from 'react';
import { AlertTriangle, CheckCircle2, ClipboardCheck, MinusCircle, X } from 'lucide-react';
import type {
  KioskAttendance,
  KioskChecklistSubmission,
} from '../shared/types';
import { checklistPhaseLabel } from '../lib/firestoreValidation';
import { formatFullDisplayDate } from '../utils/scheduleUtils';

interface ChecklistSubmissionDetailModalProps {
  open: boolean;
  attendance: KioskAttendance | null;
  staffName: string;
  kioskLabel: string;
  submissions: KioskChecklistSubmission[];
  onClose: () => void;
}

function formatDateTimeShort(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  return `${hh}:${mm} (${dd}/${mo})`;
}

export const ChecklistSubmissionDetailModal: React.FC<
  ChecklistSubmissionDetailModalProps
> = ({ open, attendance, staffName, kioskLabel, submissions, onClose }) => {
  if (!open || !attendance) return null;

  const openingSub = submissions.find((s) => s.phase === 'opening') || null;
  const closingSub = submissions.find((s) => s.phase === 'closing') || null;

  const renderPhaseBlock = (
    phase: 'opening' | 'closing',
    sub: KioskChecklistSubmission | null
  ) => (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden bg-zinc-50/70 dark:bg-zinc-950/60">
      <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
          <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
            {checklistPhaseLabel(phase)}
          </span>
        </div>
        {sub ? (
          <div className="text-[11px] font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
            <span>{sub.completedCount}/{sub.totalItems} mục</span>
            {sub.issueCount > 0 && (
              <span className="text-amber-700 dark:text-amber-400 font-semibold">
                {' '}· {sub.issueCount} sự cố
              </span>
            )}
            <span> · {formatDateTimeShort(sub.submittedAt)}</span>
          </div>
        ) : (
          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Chưa ghi nhận checklist
          </span>
        )}
      </div>

      {!sub ? (
        <div className="p-4 text-xs text-zinc-500 dark:text-zinc-400">
          {phase === 'opening'
            ? 'Lượt vào ca này chưa có dữ liệu checklist mở quầy (bổ sung công hoặc ghi nhận trước khi áp dụng checklist).'
            : attendance.checkOutAt
            ? 'Lượt kết thúc ca này chưa có dữ liệu checklist đóng ca.'
            : 'Nhân viên chưa thực hiện Check-out kết thúc ca.'}
        </div>
      ) : (
        <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {sub.entries.map((entry, idx) => (
            <div
              key={`${sub.id}_${entry.itemId}_${idx}`}
              className="p-3.5 bg-white dark:bg-zinc-900 flex flex-col gap-1.5"
            >
              <div className="flex items-start justify-between gap-2 text-xs">
                <div className="font-medium text-zinc-900 dark:text-zinc-100">
                  <span className="font-mono text-zinc-400 mr-1.5 tabular-nums">
                    {idx + 1}.
                  </span>
                  {entry.title}
                </div>
                <div className="shrink-0 whitespace-nowrap font-semibold">
                  {entry.status === 'completed' ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Đạt</span>
                    </span>
                  ) : entry.status === 'issue_reported' ? (
                    <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Báo sự cố</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400">
                      <MinusCircle className="w-3.5 h-3.5" />
                      <span>Bỏ qua</span>
                    </span>
                  )}
                </div>
              </div>

              {entry.issueNote && (
                <div className="pl-5 text-xs text-amber-800 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/50 rounded-lg px-2.5 py-1.5">
                  Mô tả sự cố: {entry.issueNote}
                  {entry.feedbackId ? (
                    <span className="block text-[11px] font-mono text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Đã tạo phản hồi điểm bán #{entry.feedbackId}
                    </span>
                  ) : null}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="checklist-detail-modal-title"
      className="fixed inset-0 z-50 bg-zinc-950/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
    >
      <div className="w-full max-w-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]">
        <div className="px-5 py-4 bg-zinc-950 dark:bg-[#232427] text-white border-b border-zinc-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 id="checklist-detail-modal-title" className="text-base font-semibold truncate">
              Chi tiết Checklist mở quầy & đóng ca
            </h3>
            <p className="text-xs text-zinc-400 truncate font-mono tabular-nums">
              {staffName} · {kioskLabel} · {formatFullDisplayDate(attendance.workDate)} ({attendance.shiftName})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết checklist"
            className="min-w-[44px] min-h-[44px] rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {renderPhaseBlock('opening', openingSub)}
          {renderPhaseBlock('closing', closingSub)}
        </div>

        <div className="px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
