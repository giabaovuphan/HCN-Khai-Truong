import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Check, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  addDays,
  addMonths,
  enumerateDates,
  formatFullDisplayDate,
  formatYMD,
  getMonthStart,
  parseYMD,
} from '../utils/scheduleUtils';

interface DateRangeInputProps {
  startDate: string;
  endDate: string;
  onChange: (nextStart: string, nextEnd: string) => void;
}

const WEEK_HEADERS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export const DateRangeInput: React.FC<DateRangeInputProps> = ({
  startDate,
  endDate,
  onChange,
}) => {
  const todayYMD = useMemo(() => formatYMD(new Date()), []);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [open, setOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState<string>(() =>
    getMonthStart(startDate || todayYMD)
  );
  const [draftStart, setDraftStart] = useState<string>(() => startDate || todayYMD);
  const [draftEnd, setDraftEnd] = useState<string>(() => endDate || startDate || todayYMD);
  const [pickingStart, setPickingStart] = useState<string | null>(null);
  const [hoverDate, setHoverDate] = useState<string | null>(null);

  const resetDraftToCommitted = useCallback(() => {
    const safeStart = startDate || todayYMD;
    const safeEnd = endDate && endDate >= safeStart ? endDate : safeStart;
    setDraftStart(safeStart);
    setDraftEnd(safeEnd);
    setPickingStart(null);
    setHoverDate(null);
    setViewMonth(getMonthStart(safeStart));
  }, [startDate, endDate, todayYMD]);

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

  const previewStart = useMemo(() => {
    if (pickingStart && hoverDate) {
      return pickingStart <= hoverDate ? pickingStart : hoverDate;
    }
    if (pickingStart) return pickingStart;
    return draftStart;
  }, [pickingStart, hoverDate, draftStart]);

  const previewEnd = useMemo(() => {
    if (pickingStart && hoverDate) {
      return pickingStart <= hoverDate ? hoverDate : pickingStart;
    }
    if (pickingStart) return pickingStart;
    return draftEnd || draftStart;
  }, [pickingStart, hoverDate, draftStart, draftEnd]);

  const committedDayCount = useMemo(
    () => enumerateDates(startDate, endDate).length,
    [startDate, endDate]
  );

  const previewDayCount = useMemo(
    () => enumerateDates(previewStart, previewEnd).length,
    [previewStart, previewEnd]
  );

  function handleDayClick(ymd: string) {
    if (!pickingStart) {
      setPickingStart(ymd);
      setHoverDate(ymd);
      setDraftStart(ymd);
      setDraftEnd(ymd);
      return;
    }

    const s = pickingStart <= ymd ? pickingStart : ymd;
    const e = pickingStart <= ymd ? ymd : pickingStart;
    setDraftStart(s);
    setDraftEnd(e);
    setPickingStart(null);
    setHoverDate(null);
  }

  function applyQuickDays(days: number) {
    const base = draftStart || startDate || todayYMD;
    setDraftStart(base);
    setDraftEnd(addDays(base, days - 1));
    setPickingStart(null);
    setHoverDate(null);
  }

  function handleConfirmRange() {
    const finalStart = previewStart || draftStart || todayYMD;
    const finalEnd = previewEnd && previewEnd >= finalStart ? previewEnd : finalStart;
    onChange(finalStart, finalEnd);
    setPickingStart(null);
    setHoverDate(null);
    setOpen(false);
  }

  function handleCancelRange() {
    resetDraftToCommitted();
    setOpen(false);
  }

  const monthTitle = useMemo(() => {
    const dt = parseYMD(viewMonth);
    return `Tháng ${dt.getMonth() + 1}/${dt.getFullYear()}`;
  }, [viewMonth]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          if (open) {
            handleCancelRange();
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
            {startDate ? formatFullDisplayDate(startDate) : '--/--/----'} →{' '}
            {endDate ? formatFullDisplayDate(endDate) : '--/--/----'}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
            {committedDayCount} ngày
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
            {pickingStart ? (
              <span>
                Đang chọn ngày kết thúc (từ{' '}
                <strong className="text-zinc-900 dark:text-zinc-100">{formatFullDisplayDate(pickingStart)}</strong>)
              </span>
            ) : (
              <span>
                Dự kiến:{' '}
                <strong className="text-zinc-900 dark:text-zinc-100">
                  {formatFullDisplayDate(previewStart)} → {formatFullDisplayDate(previewEnd)}
                </strong>{' '}
                ({previewDayCount} ngày) — Bấm <strong>Xác nhận</strong> để áp dụng
              </span>
            )}
          </div>

          {/* Weekday Headers */}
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
              const isStart = ymd === previewStart;
              const isEnd = ymd === previewEnd;
              const inRange =
                Boolean(previewStart && previewEnd) &&
                ymd > previewStart &&
                ymd < previewEnd;
              const isToday = ymd === todayYMD;

              return (
                <button
                  key={ymd}
                  type="button"
                  onClick={() => handleDayClick(ymd)}
                  onMouseEnter={() => pickingStart && setHoverDate(ymd)}
                  className={`h-9 text-xs font-mono tabular-nums rounded-lg transition-colors cursor-pointer flex items-center justify-center ${
                    isStart || isEnd
                      ? 'bg-orange-600 text-white font-semibold'
                      : inRange
                      ? 'bg-orange-100 dark:bg-orange-950/60 text-orange-900 dark:text-orange-200 font-medium'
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

          {/* Quick Range Helpers */}
          <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setDraftStart(todayYMD);
                setDraftEnd(todayYMD);
                setViewMonth(getMonthStart(todayYMD));
                setPickingStart(null);
                setHoverDate(null);
              }}
              className="h-9 px-2.5 text-[11px] font-medium rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 cursor-pointer"
            >
              Hôm nay
            </button>
            <button
              type="button"
              onClick={() => applyQuickDays(2)}
              className="h-9 px-2.5 text-[11px] font-medium rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 cursor-pointer"
            >
              2 ngày
            </button>
            <button
              type="button"
              onClick={() => applyQuickDays(3)}
              className="h-9 px-2.5 text-[11px] font-medium rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 cursor-pointer"
            >
              3 ngày
            </button>
          </div>

          {/* Explicit Cancel / Confirm Footer */}
          <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleCancelRange}
              className="min-h-[44px] px-3.5 text-xs font-medium rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleConfirmRange}
              className="min-h-[44px] px-4 text-xs font-semibold rounded-xl bg-orange-600 hover:bg-orange-700 text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Xác nhận ({previewDayCount} ngày)</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
