import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react';
import {
  formatDateDMY,
  formatMonthMY,
  formatYMD,
  normalizeTime24hInput,
  parseDateDMYToYMD,
} from '../utils/scheduleUtils';

const WEEKDAY_HEADERS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function usePopoverDismiss(
  containerRef: React.RefObject<HTMLDivElement | null>,
  open: boolean,
  onClose: () => void
) {
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [containerRef, open, onClose]);
}

function autoFormatDMYTyping(raw: string): string {
  const cleaned = raw.replace(/[^\d/]/g, '');
  if (cleaned.includes('/')) {
    return cleaned.slice(0, 10);
  }
  const digits = cleaned.slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export interface DateInputDMYProps {
  value: string;
  onChange: (nextYmd: string) => void;
  min?: string;
  max?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  clearable?: boolean;
  className?: string;
  inputClassName?: string;
  id?: string;
  ariaLabel?: string;
  align?: 'left' | 'right';
}

export const DateInputDMY: React.FC<DateInputDMYProps> = ({
  value,
  onChange,
  min,
  max,
  placeholder = 'dd/mm/yyyy',
  disabled = false,
  required = false,
  clearable = false,
  className = '',
  inputClassName = '',
  id,
  ariaLabel,
  align = 'left',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(() => (value ? formatDateDMY(value) : ''));

  const todayYmd = useMemo(() => formatYMD(new Date()), []);
  const initialCursor = value || todayYmd;
  const [viewYear, setViewYear] = useState(() => Number(initialCursor.slice(0, 4)) || new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(() => (Number(initialCursor.slice(5, 7)) || new Date().getMonth() + 1) - 1);

  useEffect(() => {
    setText(value ? formatDateDMY(value) : '');
    if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      setViewYear(Number(value.slice(0, 4)));
      setViewMonth(Number(value.slice(5, 7)) - 1);
    }
  }, [value]);

  usePopoverDismiss(containerRef, open, () => setOpen(false));

  const isOutOfBounds = (ymd: string) => {
    if (min && ymd < min) return true;
    if (max && ymd > max) return true;
    return false;
  };

  const handleTextChange = (raw: string) => {
    const formatted = autoFormatDMYTyping(raw);
    setText(formatted);
    if (!formatted.trim()) {
      if (!required) onChange('');
      return;
    }
    const parsed = parseDateDMYToYMD(formatted);
    if (parsed && !isOutOfBounds(parsed)) {
      onChange(parsed);
      setViewYear(Number(parsed.slice(0, 4)));
      setViewMonth(Number(parsed.slice(5, 7)) - 1);
    }
  };

  const handleBlur = () => {
    const trimmed = text.trim();
    if (!trimmed) {
      if (!required) {
        onChange('');
        setText('');
      } else {
        setText(value ? formatDateDMY(value) : '');
      }
      return;
    }
    const parsed = parseDateDMYToYMD(trimmed);
    if (parsed && !isOutOfBounds(parsed)) {
      onChange(parsed);
      setText(formatDateDMY(parsed));
    } else {
      setText(value ? formatDateDMY(value) : '');
    }
  };

  const calendarDays = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startOffset = (firstOfMonth.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ ymd: string; day: number; inMonth: boolean }> = [];

    for (let i = startOffset - 1; i >= 0; i--) {
      const dt = new Date(viewYear, viewMonth, -i);
      cells.push({ ymd: formatYMD(dt), day: dt.getDate(), inMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(viewYear, viewMonth, d);
      cells.push({ ymd: formatYMD(dt), day: d, inMonth: true });
    }
    const trailing = (7 - (cells.length % 7)) % 7;
    for (let i = 1; i <= trailing; i++) {
      const dt = new Date(viewYear, viewMonth + 1, i);
      cells.push({ ymd: formatYMD(dt), day: dt.getDate(), inMonth: false });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const selectDate = (ymd: string) => {
    if (isOutOfBounds(ymd)) return;
    onChange(ymd);
    setText(formatDateDMY(ymd));
    setOpen(false);
  };

  return (
    <div ref={containerRef} className={`relative inline-flex items-center ${className}`}>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        value={text}
        onChange={(e) => handleTextChange(e.target.value)}
        onBlur={handleBlur}
        placeholder={placeholder}
        disabled={disabled}
        required={required}
        aria-label={ariaLabel || placeholder}
        className={
          inputClassName ||
          'w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-3 pr-9 py-2 text-sm text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 disabled:opacity-60'
        }
      />
      {clearable && value && !disabled && (
        <button
          type="button"
          onClick={() => {
            onChange('');
            setText('');
          }}
          className="absolute right-8 p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          title="Xóa ngày"
          aria-label="Xóa ngày"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className="absolute right-1.5 inline-flex items-center justify-center w-7 h-7 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100 disabled:opacity-50"
        title="Chọn ngày (dd/mm/yyyy)"
        aria-label="Mở lịch chọn ngày"
      >
        <Calendar className="w-4 h-4" />
      </button>

      {open && !disabled && (
        <div
          className={`absolute top-full mt-1.5 z-50 w-72 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-3 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Tháng trước"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              Tháng {String(viewMonth + 1).padStart(2, '0')}/{viewYear}
            </div>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Tháng sau"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 mb-1">
            {WEEKDAY_HEADERS.map((wd) => (
              <div
                key={wd}
                className="text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400 py-1"
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {calendarDays.map((cell) => {
              const isSelected = value === cell.ymd;
              const isToday = todayYmd === cell.ymd;
              const out = isOutOfBounds(cell.ymd);
              return (
                <button
                  key={cell.ymd}
                  type="button"
                  disabled={out}
                  onClick={() => selectDate(cell.ymd)}
                  className={`h-8 rounded-lg text-xs font-medium tabular-nums transition-colors ${
                    isSelected
                      ? 'bg-indigo-600 text-white font-semibold'
                      : isToday
                      ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-300 dark:ring-indigo-700'
                      : cell.inMonth
                      ? 'text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                      : 'text-slate-400 dark:text-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  } disabled:opacity-30 disabled:cursor-not-allowed`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
            <button
              type="button"
              disabled={isOutOfBounds(todayYmd)}
              onClick={() => selectDate(todayYmd)}
              className="px-2.5 py-1 rounded-lg font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 disabled:opacity-40"
            >
              Hôm nay ({formatDateDMY(todayYmd)})
            </button>
            {clearable && !required && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setText('');
                  setOpen(false);
                }}
                className="px-2 py-1 rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                Xóa
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export interface TimeInput24hProps {
  value: string;
  onChange: (nextHHmm: string) => void;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  inputClassName?: string;
  id?: string;
  ariaLabel?: string;
  align?: 'left' | 'right';
}

const HOURS_24 = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES_STEP5 = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));

export const TimeInput24h: React.FC<TimeInput24hProps> = ({
  value,
  onChange,
  placeholder = 'HH:mm',
  disabled = false,
  required = false,
  className = '',
  inputClassName = '',
  id,
  ariaLabel,
  align = 'left',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(() => value || '');

  useEffect(() => {
    setText(value || '');
  }, [value]);

  usePopoverDismiss(containerRef, open, () => setOpen(false));

  const currentHour = value && /^\d{2}:\d{2}$/.test(value) ? value.slice(0, 2) : '08';
  const currentMinute = value && /^\d{2}:\d{2}$/.test(value) ? value.slice(3, 5) : '00';

  const handleTextChange = (raw: string) => {
    const cleaned = raw.replace(/[^\d:]/g, '');
    let formatted = cleaned;
    if (!cleaned.includes(':') && cleaned.length > 2) {
      formatted = `${cleaned.slice(0, 2)}:${cleaned.slice(2, 4)}`;
    } else {
      formatted = cleaned.slice(0, 5);
    }
    setText(formatted);
    if (!formatted.trim()) {
      if (!required) onChange('');
      return;
    }
    const normalized = normalizeTime24hInput(formatted);
    if (normalized) {
      onChange(normalized);
    }
  };

  const handleBlur = () => {
    const trimmed = text.trim();
    if (!trimmed) {
      if (!required) {
        onChange('');
        setText('');
      } else {
        setText(value || '');
      }
      return;
    }
    const normalized = normalizeTime24hInput(trimmed);
    if (normalized) {
      onChange(normalized);
      setText(normalized);
    } else {
      setText(value || '');
    }
  };

  const pickHour = (h: string) => {
    const next = `${h}:${currentMinute}`;
    onChange(next);
    setText(next);
  };

  const pickMinute = (m: string) => {
    const next = `${currentHour}:${m}`;
    onChange(next);
    setText(next);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className={`relative inline-flex items-center ${className}`}>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        value={text}
        onChange={(e) => handleTextChange(e.target.value)}
        onBlur={handleBlur}
        placeholder={placeholder}
        disabled={disabled}
        required={required}
        aria-label={ariaLabel || 'Giờ định dạng 24h (HH:mm)'}
        className={
          inputClassName ||
          'w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-3 pr-9 py-2 text-sm text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 disabled:opacity-60'
        }
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className="absolute right-1.5 inline-flex items-center justify-center w-7 h-7 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100 disabled:opacity-50"
        title="Chọn giờ 24h (HH:mm)"
        aria-label="Mở bảng chọn giờ 24h"
      >
        <Clock className="w-4 h-4" />
      </button>

      {open && !disabled && (
        <div
          className={`absolute top-full mt-1.5 z-50 w-56 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-2.5 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="flex items-center justify-between px-1 pb-2 mb-2 border-b border-slate-100 dark:border-slate-800">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Giờ 24h</span>
            <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
              {currentHour}:{currentMinute}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-1 mb-1">
                Giờ (00–23)
              </div>
              <div className="max-h-48 overflow-y-auto grid grid-cols-2 gap-1 pr-1">
                {HOURS_24.map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => pickHour(h)}
                    className={`h-7 rounded-lg text-xs font-medium tabular-nums transition-colors ${
                      currentHour === h
                        ? 'bg-indigo-600 text-white font-semibold'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {h}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-1 mb-1">
                Phút (00–55)
              </div>
              <div className="max-h-48 overflow-y-auto grid grid-cols-2 gap-1 pr-1">
                {MINUTES_STEP5.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => pickMinute(m)}
                    className={`h-7 rounded-lg text-xs font-medium tabular-nums transition-colors ${
                      currentMinute === m
                        ? 'bg-indigo-600 text-white font-semibold'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export interface MonthInputMYProps {
  id?: string;
  value: string;
  onChange: (nextYm: string) => void;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  buttonClassName?: string;
  ariaLabel?: string;
  align?: 'left' | 'right';
}

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, idx) => ({
  num: String(idx + 1).padStart(2, '0'),
  label: `Tháng ${String(idx + 1).padStart(2, '0')}`,
}));

export const MonthInputMY: React.FC<MonthInputMYProps> = ({
  id,
  value,
  onChange,
  disabled = false,
  className = '',
  buttonClassName = '',
  ariaLabel = 'Chọn tháng (mm/yyyy)',
  align = 'left',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  const now = new Date();
  const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const validYm = /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : currentYm;
  const selectedYear = Number(validYm.slice(0, 4));
  const selectedMonth = validYm.slice(5, 7);

  const [viewYear, setViewYear] = useState(selectedYear);

  useEffect(() => {
    setViewYear(selectedYear);
  }, [selectedYear]);

  usePopoverDismiss(containerRef, open, () => setOpen(false));

  const pickMonth = (mm: string) => {
    onChange(`${viewYear}-${mm}`);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className={`relative inline-flex items-center ${className}`}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        aria-label={ariaLabel}
        className={
          buttonClassName ||
          'w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-medium text-slate-900 dark:text-slate-100 tabular-nums inline-flex items-center justify-between gap-2 hover:border-slate-400 dark:hover:border-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 disabled:opacity-60'
        }
      >
        <span>{formatMonthMY(validYm)}</span>
        <Calendar className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
      </button>

      {open && !disabled && (
        <div
          className={`absolute top-full mt-1.5 z-50 w-64 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-3 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="flex items-center justify-between mb-2.5">
            <button
              type="button"
              onClick={() => setViewYear((y) => y - 1)}
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Năm trước"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              {viewYear}
            </span>
            <button
              type="button"
              onClick={() => setViewYear((y) => y + 1)}
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Năm sau"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {MONTH_OPTIONS.map((m) => {
              const isSelected = viewYear === selectedYear && m.num === selectedMonth;
              return (
                <button
                  key={m.num}
                  type="button"
                  onClick={() => pickMonth(m.num)}
                  className={`h-9 rounded-xl text-xs font-medium tabular-nums transition-colors ${
                    isSelected
                      ? 'bg-indigo-600 text-white font-semibold'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  Th {m.num}
                </button>
              );
            })}
          </div>

          <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center">
            <button
              type="button"
              onClick={() => {
                onChange(currentYm);
                setOpen(false);
              }}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Tháng này ({formatMonthMY(currentYm)})
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
