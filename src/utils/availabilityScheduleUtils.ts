import type {
  KioskShift,
  ShiftAvailabilityDoc,
  ShiftAvailabilitySlot,
  TakeawayKiosk,
  UserProfile,
} from '../shared/types';
import { addDays, formatDisplayDate } from './scheduleUtils';

export function getMondayOfWeekYMD(ymd: string): string {
  const parts = String(ymd || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    const now = new Date();
    const dow = now.getDay();
    const diff = dow === 0 ? -6 : 1 - dow;
    now.setDate(now.getDate() + diff);
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
  }
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  const dow = dt.getDay();
  const diffToMon = dow === 0 ? -6 : 1 - dow;
  return addDays(ymd, diffToMon);
}

export function getWeekDatesFromMonday(weekStartYMD: string): string[] {
  const monday = getMondayOfWeekYMD(weekStartYMD);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export function buildWeekRangeLabelDMY(weekStartYMD: string): string {
  const monday = getMondayOfWeekYMD(weekStartYMD);
  const sunday = addDays(monday, 6);
  return `${formatDisplayDate(monday)} – ${formatDisplayDate(sunday)}`;
}

export interface UnderstaffedShiftAlert {
  id: string;
  kioskId: string;
  storeId: string;
  locationName: string;
  locationCode: string;
  workDate: string;
  shiftTemplateId: string;
  shiftName: string;
  startTime: string;
  endTime: string;
  assignedCount: number;
  minStaff: number;
  deficitCount: number;
  assignedUserIds: string[];
}

export function computeUnderstaffedShifts(params: {
  locations: TakeawayKiosk[];
  shifts: KioskShift[];
  startDateYMD: string;
  daysCount?: number;
  allowedLocationIds?: Set<string>;
}): UnderstaffedShiftAlert[] {
  const days = Math.max(1, Math.min(31, Math.round(params.daysCount ?? 7)));
  const targetDates = Array.from({ length: days }, (_, idx) => addDays(params.startDateYMD, idx));
  const dateSet = new Set(targetDates);

  const shiftCountMap = new Map<string, Set<string>>();
  for (const s of params.shifts) {
    if (s.status !== 'scheduled' || !dateSet.has(s.workDate)) continue;
    const key = `${s.kioskId}::${s.workDate}::${s.shiftTemplateId}`;
    let set = shiftCountMap.get(key);
    if (!set) {
      set = new Set<string>();
      shiftCountMap.set(key, set);
    }
    set.add(s.userId);
  }

  const alerts: UnderstaffedShiftAlert[] = [];
  for (const loc of params.locations) {
    if (!loc.isActive) continue;
    if (params.allowedLocationIds && !params.allowedLocationIds.has(loc.id)) continue;
    const templates = Array.isArray(loc.shiftTemplates) ? loc.shiftTemplates : [];
    if (templates.length === 0) continue;

    for (const workDate of targetDates) {
      for (const tpl of templates) {
        const minStaff =
          typeof tpl.minStaff === 'number' && Number.isFinite(tpl.minStaff)
            ? Math.max(1, Math.min(50, Math.round(tpl.minStaff)))
            : 1;
        const key = `${loc.id}::${workDate}::${tpl.id}`;
        const assignedSet = shiftCountMap.get(key);
        const assignedCount = assignedSet ? assignedSet.size : 0;
        if (assignedCount < minStaff) {
          alerts.push({
            id: key,
            kioskId: loc.id,
            storeId: loc.storeId || '',
            locationName: loc.name,
            locationCode: loc.code,
            workDate,
            shiftTemplateId: tpl.id,
            shiftName: tpl.name,
            startTime: tpl.startTime,
            endTime: tpl.endTime,
            assignedCount,
            minStaff,
            deficitCount: minStaff - assignedCount,
            assignedUserIds: assignedSet ? Array.from(assignedSet) : [],
          });
        }
      }
    }
  }

  return alerts.sort(
    (a, b) =>
      a.workDate.localeCompare(b.workDate) ||
      a.startTime.localeCompare(b.startTime) ||
      b.deficitCount - a.deficitCount ||
      a.locationName.localeCompare(b.locationName, 'vi')
  );
}

export type StaffAvailabilityRankTier = 'preferred' | 'available' | 'none' | 'day_off';

export interface RankedStaffCandidate {
  user: UserProfile;
  tier: StaffAvailabilityRankTier;
  preferredCount: number;
  availableCount: number;
  matchedDatesCount: number;
  totalDatesCount: number;
  notes: string[];
}

const TIER_ORDER: Record<StaffAvailabilityRankTier, number> = {
  preferred: 0,
  available: 1,
  none: 2,
  day_off: 3,
};

export function rankStaffByShiftAvailability(params: {
  candidates: UserProfile[];
  availabilities: ShiftAvailabilityDoc[];
  kioskId: string;
  workDates: string[];
  shiftTemplateId: string;
  dayOffUserIds?: Set<string>;
}): RankedStaffCandidate[] {
  const targetDates = Array.from(new Set(params.workDates.filter(Boolean)));
  const targetDateSet = new Set(targetDates);
  const slotMap = new Map<string, ShiftAvailabilitySlot[]>();

  if (params.kioskId && params.shiftTemplateId && targetDateSet.size > 0) {
    for (const doc of params.availabilities) {
      if (doc.kioskId !== params.kioskId) continue;
      for (const slot of doc.slots) {
        if (slot.shiftTemplateId !== params.shiftTemplateId) continue;
        if (!targetDateSet.has(slot.workDate)) continue;
        const list = slotMap.get(doc.userId) || [];
        list.push(slot);
        slotMap.set(doc.userId, list);
      }
    }
  }

  const ranked: RankedStaffCandidate[] = params.candidates.map((user) => {
    const isDayOff = Boolean(params.dayOffUserIds?.has(user.id));
    const matched = slotMap.get(user.id) || [];
    const preferredCount = matched.filter((s) => s.status === 'preferred').length;
    const availableCount = matched.filter((s) => s.status === 'available').length;
    const matchedDatesCount = new Set(matched.map((s) => s.workDate)).size;
    const notes = Array.from(
      new Set(matched.map((s) => String(s.note || '').trim()).filter(Boolean))
    );

    let tier: StaffAvailabilityRankTier = 'none';
    if (isDayOff) {
      tier = 'day_off';
    } else if (preferredCount > 0) {
      tier = 'preferred';
    } else if (availableCount > 0) {
      tier = 'available';
    }

    return {
      user,
      tier,
      preferredCount,
      availableCount,
      matchedDatesCount,
      totalDatesCount: targetDates.length,
      notes,
    };
  });

  return ranked.sort(
    (a, b) =>
      TIER_ORDER[a.tier] - TIER_ORDER[b.tier] ||
      b.matchedDatesCount - a.matchedDatesCount ||
      b.preferredCount - a.preferredCount ||
      a.user.internalName.localeCompare(b.user.internalName, 'vi')
  );
}

export function clonePreviousWeekAvailabilitySlots(params: {
  previousSlots: ShiftAvailabilitySlot[];
  targetWeekStartYMD: string;
  validTemplateIds?: Set<string>;
}): ShiftAvailabilitySlot[] {
  const targetMonday = getMondayOfWeekYMD(params.targetWeekStartYMD);
  const targetWeekSet = new Set(getWeekDatesFromMonday(targetMonday));
  const out: ShiftAvailabilitySlot[] = [];
  const seen = new Set<string>();

  for (const slot of params.previousSlots) {
    if (params.validTemplateIds && !params.validTemplateIds.has(slot.shiftTemplateId)) {
      continue;
    }
    const nextDate = addDays(slot.workDate, 7);
    if (!targetWeekSet.has(nextDate)) continue;
    const key = `${nextDate}::${slot.shiftTemplateId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      workDate: nextDate,
      shiftTemplateId: slot.shiftTemplateId,
      shiftName: slot.shiftName,
      status: slot.status,
      ...(slot.note ? { note: slot.note } : {}),
    });
  }

  return out.sort(
    (a, b) =>
      a.workDate.localeCompare(b.workDate) ||
      a.shiftName.localeCompare(b.shiftName, 'vi')
  );
}
