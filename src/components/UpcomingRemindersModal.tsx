import React, { useState } from 'react';
import { BellRing, CalendarClock, CheckCircle2, MapPin, Send, Users, X } from 'lucide-react';
import type { SendUpcoming24hRemindersResult, Upcoming24hRemindersSummary } from '../shared/types';

interface UpcomingRemindersModalProps {
  summary: Upcoming24hRemindersSummary;
  onClose: () => void;
  onConfirmSend: () => Promise<SendUpcoming24hRemindersResult>;
}

export const UpcomingRemindersModal: React.FC<UpcomingRemindersModalProps> = ({
  summary,
  onClose,
  onConfirmSend,
}) => {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSend() {
    setError(null);
    setSending(true);
    try {
      await onConfirmSend();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Không thể gửi thông báo nhắc lịch lúc này. Vui lòng thử lại.'
      );
    } finally {
      setSending(false);
    }
  }

  const hasRecipients = summary.totalNotifications > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-[2px]"
      onClick={() => !sending && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Nhắc xác nhận lịch khai trương trong 24 giờ tới"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden shadow-xl flex flex-col max-h-[88dvh]"
      >
        {/* Header */}
        <div className="bg-zinc-950 dark:bg-[#232427] px-5 py-4 flex items-center justify-between border-b border-zinc-800 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-orange-600 text-white flex items-center justify-center shrink-0">
              <BellRing className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white dark:text-zinc-100 truncate">
                Nhắc lịch khai trương sắp tới (24 giờ)
              </h3>
              <p className="text-[11px] text-zinc-400 truncate">
                Gửi thông báo đẩy tới nhân sự chưa xác nhận các ca diễn ra trong 24 giờ tới
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={sending}
            onClick={onClose}
            aria-label="Đóng hộp thoại nhắc lịch"
            className="min-w-[44px] min-h-[44px] w-10 h-10 flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="text-xs text-red-700 dark:text-red-200 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 rounded-xl px-3.5 py-2.5">
              {error}
            </div>
          )}

          {!hasRecipients ? (
            <div className="py-6 text-center space-y-2.5">
              <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                Không có nhân sự nào đang chờ xác nhận trong 24 giờ tới
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto leading-relaxed">
                Tất cả các ca khai trương diễn ra trong vòng 24 giờ tới đều đã được nhân sự xác nhận hoặc báo bận.
              </p>
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-orange-200 dark:border-orange-500/40 bg-orange-50/70 dark:bg-orange-950/25 px-3.5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-zinc-800 dark:text-zinc-200 font-medium tabular-nums">
                  <CalendarClock className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
                  <span>
                    Có <strong className="text-orange-700 dark:text-orange-300">{summary.totalRecipients} nhân sự</strong> chưa xác nhận tại{' '}
                    <strong className="text-orange-700 dark:text-orange-300">{summary.totalOpenings} điểm khai trương</strong> ({summary.totalPendingShifts} ca trong 24 giờ tới)
                  </span>
                </div>
              </div>

              <div className="space-y-3">
                {summary.openingGroups.map((group) => (
                  <div
                    key={group.opening.id}
                    className="border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden bg-zinc-50/60 dark:bg-zinc-950/40"
                  >
                    <div className="px-3.5 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-orange-700 dark:text-orange-400 truncate">
                          {group.opening.customerName}
                        </div>
                        <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1 mt-0.5 truncate">
                          <MapPin className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                          <span className="truncate">{group.opening.locationName}</span>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-400 shrink-0 tabular-nums">
                        <Users className="w-3.5 h-3.5" />
                        <span>{group.recipients.length} người</span>
                      </span>
                    </div>

                    <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800">
                      {group.recipients.map((rec) => (
                        <div
                          key={`${group.opening.id}_${rec.user.id}`}
                          className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                              {rec.user.internalName}
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                              {rec.user.department || 'Nhân sự'}
                            </div>
                          </div>
                          <span className="px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/40 text-amber-800 dark:text-amber-200 text-[11px] font-mono tabular-nums shrink-0">
                            {rec.summaryText}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 pb-safe border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 flex flex-wrap items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            disabled={sending}
            onClick={onClose}
            className="min-h-[44px] sm:min-h-0 sm:h-10 px-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium rounded-xl cursor-pointer touch-manipulation disabled:opacity-50"
          >
            {hasRecipients ? 'Hủy' : 'Đóng'}
          </button>

          {hasRecipients && (
            <button
              type="button"
              disabled={sending}
              onClick={() => void handleSend()}
              className="min-h-[44px] sm:min-h-0 sm:h-10 px-4 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer touch-manipulation transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {sending
                  ? 'Đang gửi thông báo...'
                  : `Gửi thông báo đẩy (${summary.totalNotifications})`}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
