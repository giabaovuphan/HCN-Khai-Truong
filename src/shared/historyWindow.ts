export const DEFAULT_HISTORY_WINDOW_DAYS = 90;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Returns the local YYYY-MM-DD cutoff date representing `days` calendar days ago.
 * Used to bound full-chain real-time listeners while retaining all upcoming records.
 */
export function computeHistoryWindowCutoffYMD(
  days: number = DEFAULT_HISTORY_WINDOW_DAYS,
  now: Date = new Date()
): string {
  const safeDays = Math.max(1, Math.floor(days));
  const cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate() - safeDays);
  return `${cutoff.getFullYear()}-${pad2(cutoff.getMonth() + 1)}-${pad2(cutoff.getDate())}`;
}

/**
 * Returns the local YYYY-MM month corresponding to the cutoff date (`days` ago).
 */
export function computeHistoryWindowCutoffMonth(
  days: number = DEFAULT_HISTORY_WINDOW_DAYS,
  now: Date = new Date()
): string {
  return computeHistoryWindowCutoffYMD(days, now).slice(0, 7);
}

/**
 * Returns true if a requested YYYY-MM-DD date or YYYY-MM month predates the active cutoff
 * and therefore requires expanding the real-time listener window to full history.
 */
export function doesDateOrMonthPredateCutoff(
  targetYmdOrMonth: string | undefined | null,
  cutoffYMD: string
): boolean {
  const clean = String(targetYmdOrMonth || '').trim();
  if (!clean || !cutoffYMD) return false;
  if (/^\d{4}-\d{2}$/.test(clean)) {
    return clean < cutoffYMD.slice(0, 7);
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(clean)) {
    return clean.slice(0, 10) < cutoffYMD.slice(0, 10);
  }
  return false;
}
