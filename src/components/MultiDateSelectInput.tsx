import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Check, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  addMonths,
  formatDateRunsSummary,
  formatDisplayDate,
  formatFullDisplayDate,
  formatYMD,
  getMonthStart,
  parseYMD,
  sortUniqueDates,
} from '../utils/scheduleUtils';

interface MultiDateSelectInputProps {
  selectedDates: string[];
  onChange: (nextSortedDates: string[]) => void;
}

const WEEK_HEADERS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export const MultiDateSelectInput: React.FC<MultiDateSelectInputProps> = ({
  selectedDates,
  onChange,
}) => {
  const todayYMD = useMemo(() => formatYMD(new Date()), []);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const committedDates = useMemo(() => sortUniqueDates(selectedDates), [selectedDates]);
  const [open, setOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState<string>(() =>
    getMonthStart(committedDates[0] || todayYMD)
  );
  const [draftDates, setDraftDates] = useState<string[]>(() => committedDates);

  const resetDraftToCommitted = useCallback(() => {
    setDraftDates(committedDates);
    setViewMonth(getMonthStart(committedDates[0] || todayYMD));
  }, [committedDates, todayYMD]);

  useEffect(() => {
    if (!open) {
      resetDraftToCommitted();
    }
  }, [open, resetDraftToCommitted]);

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        resetDraftToCommitted();
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        resetDraftToCommitted();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, resetDraftToCommitted]);

  const calendarCells = useMemo(() => {
    const first = parseYMD(viewMonth);
    const year = first.getFullYear();
    const month = first.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDayOfWeek = first.getDay(); // 0=Sun..6=Sat
    const leadingBlanks = firstDayOfWeek === 0 ? 6 : firstDayOfWeek - 1;

    const cells: Array<{ ymd: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < leadingBlanks; i++) {
      cells.push({ ymd: null, dayNum: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        ymd: formatYMD(new Date(year, month, d)),
        dayNum: d,
      });
    }
    return cells;
  }, [viewMonth]);

  const draftSet = useMemo(() => new Set(draftDates), [draftDates]);

  function handleDayToggle(ymd: string) {
    setDraftDates((prev) => {
      if (prev.includes(ymd)) {
        return prev.filter((d) => d !== ymd);
      }
      return sortUniqueDates([...prev, ymd]);
    });
  }

  function handleAddToday() {
    setViewMonth(getMonthStart(todayYMD));
    setDraftDates((prev) => (prev.includes(todayYMD) ? prev : sortUniqueDates([...prev, todayYMD])));
  }

  function handleClearDraft() {
    setDraftDates([]);
  }

  function handleSaveDates() {
    if (draftDates.length === 0) return;
    onChange(sortUniqueDates(draftDates));
    setOpen(false);
  }

  function handleCancel() {
    resetDraftToCommitted();
    setOpen(false);
  }

  const monthTitle = useMemo(() => {
    const dt = parseYMD(viewMonth);
    return `Tháng ${dt.getMonth() + 1}/${dt.getFullYear()}`;
  }, [viewMonth]);

  const committedSummary = useMemo(
    () => (committedDates.length > 0 ? formatDateRunsSummary(committedDates, true) : 'Chưa chọn ngày nào'),
    [committedDates]
  );

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          if (open) {
            handleCancel();
          } else {
            resetDraftToCommitted();
            setOpen(true);
          }
        }}
        className={`w-full min-h-[44px] px-3 bg-white dark:bg-zinc-950 border rounded-lg flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
          open
            ? 'border-orange-600 ring-2 ring-orange-500/20'
            : 'border-zinc-300 dark:border-zinc-700 hover:border-zinc-400 dark:hover:border-zinc-600'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Calendar className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
          <span className="text-xs sm:text-sm font-mono font-medium tabular-nums text-zinc-900 dark:text-zinc-100 truncate">
            {committedSummary}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
            {committedDates.length} ngày
          </span>
          <ChevronDown
            className={`w-4 h-4 text-zinc-400 transition-transform ${
              open ? 'rotate-180' : ''
            }`}
          />
        </div>
      </button>

      {open && (
        <div className="mt-1.5 z-40 w-full sm:w-[360px] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-lg p-3.5 space-y-3">
          {/* Month Header */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setViewMonth((m) => addMonths(m, -1))}
              aria-label="Tháng trước"
              className="w-10 h-10 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-200 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{monthTitle}</span>
            <button
              type="button"
              onClick={() => setViewMonth((m) => addMonths(m, 1))}
              aria-label="Tháng sau"
              className="w-10 h-10 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-200 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="text-[11px] text-zinc-600 dark:text-zinc-300 text-center bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200/80 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 tabular-nums">
            Chạm từng ngày trên lịch để chọn / bỏ chọn rồi bấm <strong>Lưu</strong>
          </div>

          {/* Weekday Headers & Days */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEK_HEADERS.map((w) => (
              <div key={w} className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 py-1">
                {w}
              </div>
            ))}

            {calendarCells.map((cell, idx) => {
              if (!cell.ymd || cell.dayNum === null) {
                return <div key={`empty-${idx}`} className="h-9" />;
              }

              const ymd = cell.ymd;
              const isSelected = draftSet.has(ymd);
              const isToday = ymd === todayYMD;

              return (
                <button
                  key={ymd}
                  type="button"
                  onClick={() => handleDayToggle(ymd)}
                  aria-pressed={isSelected}
                  className={`h-9 text-xs font-mono tabular-nums rounded-lg transition-colors cursor-pointer flex items-center justify-center ${
                    isSelected
                      ? 'bg-orange-600 text-white font-semibold hover:bg-orange-700'
                      : isToday
                      ? 'border border-zinc-900/40 dark:border-zinc-400 text-zinc-900 dark:text-zinc-100 font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  {cell.dayNum}
                </button>
              );
            })}
          </div>

          {/* Selected Discrete Dates Chips */}
          {draftDates.length > 0 ? (
            <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-1.5">
              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
                Đã chọn {draftDates.length} ngày:
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {draftDates.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => handleDayToggle(d)}
                    title={`Bỏ chọn ${formatFullDisplayDate(d)}`}
                    className="h-7 px-2 rounded-md bg-orange-50 dark:bg-orange-950/50 border border-orange-200 dark:border-orange-500/40 text-[11px] font-mono font-medium tabular-nums text-orange-800 dark:text-orange-200 hover:bg-orange-100 dark:hover:bg-orange-950/80 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>{formatDisplayDate(d)}</span>
                    <X className="w-3 h-3 opacity-75" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 text-[11px] font-medium text-amber-700 dark:text-amber-300 text-center">
              Chọn ít nhất 1 ngày trên lịch để lưu.
            </div>
          )}

          {/* Quick Helpers */}
          <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleAddToday}
              className="h-9 px-2.5 text-[11px] font-medium rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 cursor-pointer"
            >
              + Hôm nay
            </button>
            <button
              type="button"
              onClick={handleClearDraft}
              disabled={draftDates.length === 0}
              className="h-9 px-2.5 text-[11px] font-medium rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-45 text-zinc-600 dark:text-zinc-300 cursor-pointer disabled:cursor-not-allowed"
            >
              Xóa chọn
            </button>
          </div>

          {/* Explicit Cancel / Save Footer */}
          <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleCancel}
              className="min-h-[44px] px-3.5 text-xs font-medium rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={draftDates.length === 0}
              onClick={handleSaveDates}
              className="min-h-[44px] px-4 text-xs font-semibold rounded-xl bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 disabled:cursor-not-allowed text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span className="tabular-nums">Lưu ({draftDates.length} ngày)</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
