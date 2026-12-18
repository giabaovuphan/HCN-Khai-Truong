import React from 'react';
import { CalendarOff, X } from 'lucide-react';
import type { StaffDayOff, UserProfile } from '../shared/types';
import { formatFullDisplayDate, getWeekdayLabel, sessionLabel } from '../utils/scheduleUtils';

export interface SelectedDayOffCell {
  user: UserProfile;
  date: string;
  entries: StaffDayOff[];
}

interface DayOffCellModalProps {
  cell: SelectedDayOffCell;
  canEdit: boolean;
  onClose: () => void;
  onManageDayOff?: () => void;
}

export const DayOffCellModal: React.FC<DayOffCellModalProps> = ({
  cell,
  canEdit,
  onClose,
  onManageDayOff,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Chi tiết lịch off"
        className="w-full max-w-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden shadow-xl"
      >
        <div className="bg-zinc-950 dark:bg-[#232427] px-4 py-3.5 flex items-center justify-between border-b border-zinc-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 flex items-center justify-center shrink-0">
              <CalendarOff className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white dark:text-zinc-100 truncate">
                Chi tiết báo off · {cell.user.internalName}
              </h3>
              <p className="text-[11px] text-zinc-400 font-mono tabular-nums mt-0.5">
                {getWeekdayLabel(cell.date)} {formatFullDisplayDate(cell.date)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết báo off"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer touch-manipulation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-2.5">
          {cell.entries.map((entry) => (
            <div
              key={entry.id}
              className="rounded-xl border border-amber-200 dark:border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/30 p-3 space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded bg-amber-200/80 dark:bg-amber-900/80 text-amber-950 dark:text-amber-100 text-xs font-semibold">
                    Buổi: {sessionLabel(entry.session)}
                  </span>
                  {entry.leaveTypeName && (
                    <span className="px-2 py-0.5 rounded bg-white/80 dark:bg-zinc-900/80 border border-amber-200/80 dark:border-amber-500/40 text-zinc-800 dark:text-zinc-200 text-[11px] font-medium">
                      {entry.leaveTypeName}
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  {cell.user.department || 'Nhân sự'}
                </span>
              </div>
              <div className="text-xs text-zinc-700 dark:text-zinc-300 pt-0.5">
                <span className="font-medium text-zinc-900 dark:text-zinc-100">Lý do: </span>
                {entry.reason ? (
                  entry.reason
                ) : (
                  <span className="text-zinc-500 dark:text-zinc-400">Không ghi lý do</span>
                )}
              </div>
            </div>
          ))}

          <div className="flex items-center justify-end gap-2 pt-2">
            {onManageDayOff && canEdit && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onManageDayOff();
                }}
                className="min-h-[44px] px-3.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-xl cursor-pointer touch-manipulation"
              >
                Quản lý / Sửa lịch off
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-semibold rounded-xl cursor-pointer touch-manipulation"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
