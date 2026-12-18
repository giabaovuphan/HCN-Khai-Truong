import {
  canActorManageUnitScope,
  canActorSuperviseTargetStaff,
  isSelfAttendanceRole,
  normalizeUserRole,
  resolveEffectiveChecklistItems,
  resolveEffectiveUserStoreIds,
} from '../lib/firestoreValidation.ts';
import type {
  Assignment,
  KioskAttendance,
  KioskChecklistSubmission,
  KioskChecklistTemplate,
  KioskFeedback,
  KioskShift,
  OpeningAttendance,
  OpeningEvent,
  StaffDayOff,
  TakeawayKiosk,
  TakeawayStore,
  UserProfile,
  UserRole,
  WorkSession,
} from '../shared/types.ts';
import {
  confirmationLabel,
  getGoogleMapsOpenUrl,
  sessionLabel,
  sessionsOverlap,
} from './scheduleUtils.ts';
import {
  canUserManageKiosk,
  workSessionFromTimeRange,
} from './takeawayUtils.ts';

export type UnifiedScheduleSource = 'opening' | 'takeaway' | 'dayoff';

export interface UnifiedScheduleItem {
  id: string;
  rawId: string;
  source: UnifiedScheduleSource;
  workDate: string; // YYYY-MM-DD
  userId: string;
  userName: string;
  userCode: string;
  storeId: string;
  storeName: string;
  kioskId?: string;
  openingId?: string;
  title: string;
  subtitle: string;
  timeLabel: string;
  session: WorkSession;
  statusLabel: string;
  statusTone: 'ok' | 'warn' | 'bad' | 'neutral';
  hasConflict: boolean;
  conflictReasons: string[];
  mapsUrl?: string;
}

export interface UnifiedScheduleStats {
  totalItems: number;
  openingCount: number;
  takeawayCount: number;
  dayOffCount: number;
  conflictCount: number;
}

export interface BuildUnifiedScheduleParams {
  openings: OpeningEvent[];
  assignments: Assignment[];
  dayOffs: StaffDayOff[];
  kiosks: TakeawayKiosk[];
  shifts: KioskShift[];
  attendances: KioskAttendance[];
  openingAttendances?: OpeningAttendance[];
  stores: TakeawayStore[];
  users: UserProfile[];
  startYMD: string;
  endYMD: string;
  actorRole: UserRole;
  actorUserId: string;
  actorUid?: string;
  actorStoreId?: string;
  actorDepartment?: string;
  actorAssignedStoreIds?: string[];
  actorAssignedKioskIds?: string[];
  canAccessOpening: boolean;
  canAccessTakeaway: boolean;
  onlyMine?: boolean;
  storeFilter?: string;
  userFilter?: string;
  sourceFilter?: 'all' | UnifiedScheduleSource;
  searchQuery?: string;
}

function isUserVisibleToActor(params: {
  actorRole: UserRole;
  actorUserId: string;
  actorUid?: string;
  actorStoreId?: string;
  actorDepartment?: string;
  actorAssignedStoreIds?: string[];
  actorAssignedKioskIds?: string[];
  targetUser?: UserProfile;
  fallbackUserId: string;
  fallbackStoreId?: string;
  kioskId?: string;
  kiosks: TakeawayKiosk[];
}): boolean {
  if (params.fallbackUserId === params.actorUserId) return true;
  if (
    params.actorUid &&
    params.targetUser?.linkedUid &&
    params.targetUser.linkedUid === params.actorUid
  ) {
    return true;
  }
  const role = normalizeUserRole(params.actorRole);
  if (role === 'admin' || role === 'owner') return true;
  if (role === 'staff') return false;
  if (role === 'chain_manager') {
    const stores = params.actorAssignedStoreIds || [];
    const kiosks = params.actorAssignedKioskIds || [];
    if (stores.length === 0 && kiosks.length === 0) return true;
  }

  const target = params.targetUser || {
    id: params.fallbackUserId,
    role: 'staff' as const,
    storeId: params.fallbackStoreId,
    assignedKioskIds: params.kioskId ? [params.kioskId] : [],
  };
  const kioskStoreId =
    params.kioskId
      ? params.kiosks.find((k) => k.id === params.kioskId)?.storeId || params.fallbackStoreId
      : params.fallbackStoreId;

  return canActorSuperviseTargetStaff({
    actorUserId: params.actorUserId,
    actorUid: params.actorUid,
    actorRole: role,
    actorStoreId: params.actorStoreId,
    actorDepartment: params.actorDepartment,
    actorAssignedStoreIds: params.actorAssignedStoreIds,
    actorAssignedKioskIds: params.actorAssignedKioskIds,
    target,
    kioskStoreId,
    kiosks: params.kiosks,
  });
}

export function buildUnifiedScheduleItems(
  params: BuildUnifiedScheduleParams
): UnifiedScheduleItem[] {
  const storeMap = new Map(params.stores.map((s) => [s.id, s]));
  const kioskMap = new Map(params.kiosks.map((k) => [k.id, k]));
  const userMap = new Map(params.users.map((u) => [u.id, u]));
  const openingMap = new Map(params.openings.map((o) => [o.id, o]));
  const attByShiftId = new Map(params.attendances.map((a) => [a.shiftId, a]));
  const oaByAssignmentId = new Map((params.openingAttendances || []).map((a) => [a.assignmentId, a]));

  const isStaff = isSelfAttendanceRole(params.actorRole);
  const effectiveOnlyMine = isStaff ? true : Boolean(params.onlyMine);

  type RawItem = Omit<UnifiedScheduleItem, 'hasConflict' | 'conflictReasons'> & {
    activeForConflict: boolean;
  };
  const rawItems: RawItem[] = [];

  // 1. Opening assignments
  if (params.canAccessOpening) {
    for (const a of params.assignments) {
      if (a.workDate < params.startYMD || a.workDate > params.endYMD) continue;
      const op = openingMap.get(a.openingId);
      if (!op || op.status !== 'active') continue;
      if (effectiveOnlyMine && a.userId !== params.actorUserId) continue;

      const staff = userMap.get(a.userId);
      if (
        !isUserVisibleToActor({
          actorRole: params.actorRole,
          actorUserId: params.actorUserId,
          actorUid: params.actorUid,
          actorStoreId: params.actorStoreId,
          actorDepartment: params.actorDepartment,
          actorAssignedStoreIds: params.actorAssignedStoreIds,
          actorAssignedKioskIds: params.actorAssignedKioskIds,
          targetUser: staff,
          fallbackUserId: a.userId,
          kiosks: params.kiosks,
        })
      ) {
        continue;
      }

      const staffStoreIds = staff
        ? resolveEffectiveUserStoreIds({
            assignedStoreIds: staff.assignedStoreIds,
            storeId: staff.storeId,
          })
        : [];
      const primaryStoreId = staffStoreIds[0] || '';
      const primaryStore = primaryStoreId ? storeMap.get(primaryStoreId) : undefined;

      const oa = oaByAssignmentId.get(a.id);
      const statusLabel = oa?.checkOutAt
        ? 'Đã hoàn thành'
        : oa?.checkInAt
        ? 'Đang làm ca'
        : confirmationLabel(a.confirmationStatus);
      const statusTone: UnifiedScheduleItem['statusTone'] =
        oa?.checkInAt || a.confirmationStatus === 'confirmed'
          ? 'ok'
          : a.confirmationStatus === 'busy'
          ? 'bad'
          : 'warn';

      rawItems.push({
        id: `op_${a.id}`,
        rawId: op.id,
        source: 'opening',
        workDate: a.workDate,
        userId: a.userId,
        userName: staff?.internalName || 'Nhân sự',
        userCode: staff?.staffCode || '',
        storeId: primaryStoreId,
        storeName: primaryStore?.name || 'Khai Trương',
        openingId: op.id,
        title: `${op.customerName} · ${op.locationName}`,
        subtitle: op.address || 'Điểm khai trương',
        timeLabel: sessionLabel(a.session),
        session: a.session,
        statusLabel,
        statusTone,
        mapsUrl: getGoogleMapsOpenUrl(op) || undefined,
        activeForConflict: a.confirmationStatus !== 'busy',
      });
    }
  }

  // 2. Takeaway shifts
  if (params.canAccessTakeaway) {
    for (const sh of params.shifts) {
      if (sh.status !== 'scheduled') continue;
      if (sh.workDate < params.startYMD || sh.workDate > params.endYMD) continue;
      if (effectiveOnlyMine && sh.userId !== params.actorUserId) continue;

      const kiosk = kioskMap.get(sh.kioskId);
      const staff = userMap.get(sh.userId);
      const storeId = kiosk?.storeId || staff?.storeId || '';
      const store = storeId ? storeMap.get(storeId) : undefined;

      const canViewShift =
        sh.userId === params.actorUserId ||
        canUserManageKiosk(
          params.actorRole,
          params.actorAssignedKioskIds || [],
          sh.kioskId,
          params.actorAssignedStoreIds || [],
          kiosk?.storeId
        ) ||
        isUserVisibleToActor({
          actorRole: params.actorRole,
          actorUserId: params.actorUserId,
          actorUid: params.actorUid,
          actorStoreId: params.actorStoreId,
          actorDepartment: params.actorDepartment,
          actorAssignedStoreIds: params.actorAssignedStoreIds,
          actorAssignedKioskIds: params.actorAssignedKioskIds,
          targetUser: staff,
          fallbackUserId: sh.userId,
          fallbackStoreId: storeId,
          kioskId: sh.kioskId,
          kiosks: params.kiosks,
        });

      if (!canViewShift) continue;

      const att = attByShiftId.get(sh.id);
      let statusLabel = 'Chưa vào ca';
      let statusTone: UnifiedScheduleItem['statusTone'] = 'warn';
      if (att?.checkOutAt) {
        statusLabel = 'Đã hoàn thành';
        statusTone = 'ok';
      } else if (att?.checkInAt) {
        statusLabel = 'Đang làm ca';
        statusTone = 'ok';
      }

      rawItems.push({
        id: `tk_${sh.id}`,
        rawId: sh.id,
        source: 'takeaway',
        workDate: sh.workDate,
        userId: sh.userId,
        userName: staff?.internalName || 'Nhân sự',
        userCode: staff?.staffCode || '',
        storeId,
        storeName: store?.name || kiosk?.name || 'Quầy Takeaway',
        kioskId: sh.kioskId,
        title: `${kiosk?.code ? `${kiosk.code} · ` : ''}${kiosk?.name || 'Quầy Takeaway'}`,
        subtitle: sh.shiftName,
        timeLabel: `${sh.startTime}–${sh.endTime}`,
        session: workSessionFromTimeRange(sh.startTime, sh.endTime),
        statusLabel,
        statusTone,
        mapsUrl:
          kiosk && (kiosk.mapsUrl || (kiosk.lat !== null && kiosk.lng !== null))
            ? kiosk.mapsUrl || `https://www.google.com/maps?q=${kiosk.lat},${kiosk.lng}`
            : undefined,
        activeForConflict: true,
      });
    }
  }

  // 3. Day-Off records
  for (const off of params.dayOffs) {
    if (off.workDate < params.startYMD || off.workDate > params.endYMD) continue;
    if (effectiveOnlyMine && off.userId !== params.actorUserId) continue;
    const staff = userMap.get(off.userId);
    if (
      !isUserVisibleToActor({
        actorRole: params.actorRole,
        actorUserId: params.actorUserId,
        actorUid: params.actorUid,
        actorStoreId: params.actorStoreId,
        actorDepartment: params.actorDepartment,
        actorAssignedStoreIds: params.actorAssignedStoreIds,
        actorAssignedKioskIds: params.actorAssignedKioskIds,
        targetUser: staff,
        fallbackUserId: off.userId,
        kiosks: params.kiosks,
      })
    ) {
      continue;
    }

    const staffStoreIds = staff
      ? resolveEffectiveUserStoreIds({
          assignedStoreIds: staff.assignedStoreIds,
          storeId: staff.storeId,
        })
      : [];
    const primaryStoreId = staffStoreIds[0] || '';
    const primaryStore = primaryStoreId ? storeMap.get(primaryStoreId) : undefined;

    rawItems.push({
      id: `off_${off.id}`,
      rawId: off.id,
      source: 'dayoff',
      workDate: off.workDate,
      userId: off.userId,
      userName: staff?.internalName || 'Nhân sự',
      userCode: staff?.staffCode || '',
      storeId: primaryStoreId,
      storeName: primaryStore?.name || 'Nghỉ phép / OFF',
      title: off.leaveTypeName
        ? `${off.leaveTypeName} (${sessionLabel(off.session)})`
        : `Nghỉ OFF (${sessionLabel(off.session)})`,
      subtitle: off.reason || 'Đã đăng ký lịch nghỉ',
      timeLabel: sessionLabel(off.session),
      session: off.session,
      statusLabel: off.leaveTypeName || 'Ngày nghỉ OFF',
      statusTone: 'neutral',
      activeForConflict: true,
    });
  }

  // 4. Cross-module conflict detection per (userId, workDate)
  const bucketMap = new Map<string, RawItem[]>();
  for (const item of rawItems) {
    if (!item.activeForConflict) continue;
    const key = `${item.userId}__${item.workDate}`;
    const arr = bucketMap.get(key);
    if (arr) arr.push(item);
    else bucketMap.set(key, [item]);
  }

  const enriched: UnifiedScheduleItem[] = rawItems.map((item) => {
    const reasons: string[] = [];
    if (item.activeForConflict) {
      const peers = bucketMap.get(`${item.userId}__${item.workDate}`) || [];
      for (const other of peers) {
        if (other.id === item.id || !other.activeForConflict) continue;
        if (!sessionsOverlap(item.session, other.session)) continue;

        if (item.source === 'opening' && other.source === 'takeaway') {
          reasons.push(`Trùng ca quầy ${other.title} (${other.timeLabel})`);
        } else if (item.source === 'takeaway' && other.source === 'opening') {
          reasons.push(`Trùng Khai Trương ${other.title} (${other.timeLabel})`);
        } else if (item.source !== 'dayoff' && other.source === 'dayoff') {
          reasons.push(`Trùng lịch OFF (${other.timeLabel})`);
        } else if (item.source === 'dayoff' && other.source !== 'dayoff') {
          reasons.push(
            `Có lịch ${other.source === 'opening' ? 'Khai Trương' : 'Ca quầy'}: ${other.title}`
          );
        } else if (item.source === 'opening' && other.source === 'opening') {
          reasons.push(`Trùng điểm Khai Trương khác (${other.title})`);
        }
      }
    }

    return {
      id: item.id,
      rawId: item.rawId,
      source: item.source,
      workDate: item.workDate,
      userId: item.userId,
      userName: item.userName,
      userCode: item.userCode,
      storeId: item.storeId,
      storeName: item.storeName,
      kioskId: item.kioskId,
      openingId: item.openingId,
      title: item.title,
      subtitle: item.subtitle,
      timeLabel: item.timeLabel,
      session: item.session,
      statusLabel: item.statusLabel,
      statusTone: item.statusTone,
      hasConflict: reasons.length > 0,
      conflictReasons: reasons,
      mapsUrl: item.mapsUrl,
    };
  });

  // 5. Apply presentation filters (store, user, source, search)
  const q = (params.searchQuery || '').trim().toLowerCase();
  const storeFilter = params.storeFilter || 'all';
  const userFilter = params.userFilter || 'all';
  const sourceFilter = params.sourceFilter || 'all';

  return enriched
    .filter((item) => {
      if (storeFilter !== 'all' && item.storeId !== storeFilter) return false;
      if (userFilter !== 'all' && item.userId !== userFilter) return false;
      if (sourceFilter !== 'all' && item.source !== sourceFilter) return false;
      if (q) {
        const hay = [
          item.userName,
          item.userCode,
          item.title,
          item.subtitle,
          item.storeName,
          item.timeLabel,
          item.workDate,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort(
      (a, b) =>
        a.workDate.localeCompare(b.workDate) ||
        a.timeLabel.localeCompare(b.timeLabel) ||
        a.userName.localeCompare(b.userName, 'vi')
    );
}

export function summarizeUnifiedScheduleStats(
  items: UnifiedScheduleItem[]
): UnifiedScheduleStats {
  let openingCount = 0;
  let takeawayCount = 0;
  let dayOffCount = 0;
  let conflictCount = 0;
  for (const item of items) {
    if (item.source === 'opening') openingCount += 1;
    else if (item.source === 'takeaway') takeawayCount += 1;
    else dayOffCount += 1;
    if (item.hasConflict) conflictCount += 1;
  }
  return {
    totalItems: items.length,
    openingCount,
    takeawayCount,
    dayOffCount,
    conflictCount,
  };
}

// ── Checklist Audit & Compliance Helpers ──

export type ChecklistComplianceStatus = 'compliant' | 'has_issues' | 'missing_checklist';

export interface ChecklistComplianceRow {
  id: string;
  shiftId: string;
  attendanceId: string;
  workDate: string;
  kioskId: string;
  kioskCode: string;
  kioskName: string;
  storeId: string;
  storeName: string;
  userId: string;
  userName: string;
  userCode: string;
  shiftName: string;
  startTime: string;
  endTime: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  attendance: KioskAttendance;
  openingSub: KioskChecklistSubmission | null;
  closingSub: KioskChecklistSubmission | null;
  openingTemplateCount: number;
  closingTemplateCount: number;
  totalIssues: number;
  linkedFeedbackIds: string[];
  unresolvedFeedbackCount: number;
  status: ChecklistComplianceStatus;
}

export interface ChecklistComplianceSummary {
  totalShifts: number;
  compliantCount: number;
  missingCount: number;
  issueCount: number;
  complianceRatePct: number;
}

export interface BuildChecklistComplianceParams {
  shifts: KioskShift[];
  attendances: KioskAttendance[];
  submissions: KioskChecklistSubmission[];
  templates: KioskChecklistTemplate[];
  feedbacks: KioskFeedback[];
  kiosks: TakeawayKiosk[];
  stores: TakeawayStore[];
  users: UserProfile[];
  currentUserId: string;
  actorRole: UserRole;
  assignedStoreIds?: string[];
  assignedKioskIds?: string[];
  dateFrom: string;
  dateTo: string;
  storeFilter?: string;
  kioskFilter?: string;
  phaseFilter?: 'all' | 'opening' | 'closing';
  statusFilter?: 'all' | ChecklistComplianceStatus;
  searchQuery?: string;
}

export function buildChecklistComplianceRows(
  params: BuildChecklistComplianceParams
): ChecklistComplianceRow[] {
  const storeMap = new Map(params.stores.map((s) => [s.id, s]));
  const kioskMap = new Map(params.kiosks.map((k) => [k.id, k]));
  const userMap = new Map(params.users.map((u) => [u.id, u]));
  const shiftMap = new Map(params.shifts.map((s) => [s.id, s]));
  const feedbackMap = new Map(params.feedbacks.map((f) => [f.id, f]));

  const isStaff = isSelfAttendanceRole(params.actorRole);

  // Index submissions by attendanceId + shiftId for quick match
  const subsByAtt = new Map<string, KioskChecklistSubmission[]>();
  const subsByShift = new Map<string, KioskChecklistSubmission[]>();
  for (const sub of params.submissions) {
    if (sub.attendanceId) {
      const list = subsByAtt.get(sub.attendanceId);
      if (list) list.push(sub);
      else subsByAtt.set(sub.attendanceId, [sub]);
    }
    if (sub.shiftId) {
      const list = subsByShift.get(sub.shiftId);
      if (list) list.push(sub);
      else subsByShift.set(sub.shiftId, [sub]);
    }
  }

  const q = (params.searchQuery || '').trim().toLowerCase();
  const storeFilter = params.storeFilter || 'all';
  const kioskFilter = params.kioskFilter || 'all';
  const phaseFilter = params.phaseFilter || 'all';
  const statusFilter = params.statusFilter || 'all';

  const rows: ChecklistComplianceRow[] = [];

  for (const att of params.attendances) {
    if (att.workDate < params.dateFrom || att.workDate > params.dateTo) continue;
    if (isStaff && att.userId !== params.currentUserId) continue;

    const kiosk = kioskMap.get(att.kioskId);
    const storeId = kiosk?.storeId || '';
    if (
      !isStaff &&
      att.userId !== params.currentUserId &&
      !canActorManageUnitScope({
        actorRole: params.actorRole,
        actorAssignedStoreIds: params.assignedStoreIds,
        actorAssignedKioskIds: params.assignedKioskIds,
        storeId,
        kioskId: att.kioskId,
        kioskStoreId: storeId,
      })
    ) {
      continue;
    }

    if (storeFilter !== 'all' && storeId !== storeFilter) continue;
    if (kioskFilter !== 'all' && att.kioskId !== kioskFilter) continue;

    const matchedSubs = subsByAtt.get(att.id) || subsByShift.get(att.shiftId) || [];
    const openingSub = matchedSubs.find((s) => s.phase === 'opening') || null;
    const closingSub = matchedSubs.find((s) => s.phase === 'closing') || null;

    if (phaseFilter === 'opening' && !att.checkInAt && !openingSub) continue;
    if (phaseFilter === 'closing' && !att.checkOutAt && !closingSub) continue;

    const openingTemplateCount = resolveEffectiveChecklistItems({
      kioskId: att.kioskId,
      phase: 'opening',
      templates: params.templates,
    }).items.length;
    const closingTemplateCount = resolveEffectiveChecklistItems({
      kioskId: att.kioskId,
      phase: 'closing',
      templates: params.templates,
    }).items.length;

    const openIssues = openingSub?.issueCount || 0;
    const closeIssues = closingSub?.issueCount || 0;
    const totalIssues =
      phaseFilter === 'opening'
        ? openIssues
        : phaseFilter === 'closing'
        ? closeIssues
        : openIssues + closeIssues;

    const missingOpening = Boolean(att.checkInAt && openingTemplateCount > 0 && !openingSub);
    const missingClosing = Boolean(att.checkOutAt && closingTemplateCount > 0 && !closingSub);
    const isMissingForPhase =
      phaseFilter === 'opening'
        ? missingOpening
        : phaseFilter === 'closing'
        ? missingClosing
        : missingOpening || missingClosing;

    const status: ChecklistComplianceStatus =
      totalIssues > 0
        ? 'has_issues'
        : isMissingForPhase
        ? 'missing_checklist'
        : 'compliant';

    if (statusFilter !== 'all' && status !== statusFilter) continue;

    const staff = userMap.get(att.userId);
    const shift = shiftMap.get(att.shiftId);
    const store = storeId ? storeMap.get(storeId) : undefined;

    const linkedFeedbackIds: string[] = [];
    for (const sub of [openingSub, closingSub]) {
      if (!sub) continue;
      for (const entry of sub.entries) {
        if (entry.feedbackId && !linkedFeedbackIds.includes(entry.feedbackId)) {
          linkedFeedbackIds.push(entry.feedbackId);
        }
      }
    }
    const unresolvedFeedbackCount = linkedFeedbackIds.filter((fid) => {
      const fb = feedbackMap.get(fid);
      return fb && fb.status !== 'resolved';
    }).length;

    const row: ChecklistComplianceRow = {
      id: att.id,
      shiftId: att.shiftId,
      attendanceId: att.id,
      workDate: att.workDate,
      kioskId: att.kioskId,
      kioskCode: kiosk?.code || '',
      kioskName: kiosk?.name || 'Quầy Takeaway',
      storeId,
      storeName: store?.name || 'Chưa gắn cửa hàng',
      userId: att.userId,
      userName: staff?.internalName || 'Nhân sự',
      userCode: staff?.staffCode || '',
      shiftName: att.shiftName || shift?.shiftName || 'Ca làm việc',
      startTime: shift?.startTime || '',
      endTime: shift?.endTime || '',
      checkInAt: att.checkInAt,
      checkOutAt: att.checkOutAt,
      attendance: att,
      openingSub,
      closingSub,
      openingTemplateCount,
      closingTemplateCount,
      totalIssues,
      linkedFeedbackIds,
      unresolvedFeedbackCount,
      status,
    };

    if (q) {
      const issueNotes = [
        ...(openingSub?.entries || []),
        ...(closingSub?.entries || []),
      ]
        .map((e) => `${e.title} ${e.issueNote || ''}`)
        .join(' ');
      const hay = [
        row.userName,
        row.userCode,
        row.kioskCode,
        row.kioskName,
        row.storeName,
        row.shiftName,
        row.workDate,
        issueNotes,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) continue;
    }

    rows.push(row);
  }

  return rows.sort(
    (a, b) =>
      b.workDate.localeCompare(a.workDate) ||
      (b.checkInAt || '').localeCompare(a.checkInAt || '') ||
      a.kioskName.localeCompare(b.kioskName, 'vi')
  );
}

export function summarizeChecklistCompliance(
  rows: ChecklistComplianceRow[]
): ChecklistComplianceSummary {
  let compliantCount = 0;
  let missingCount = 0;
  let issueCount = 0;
  for (const r of rows) {
    if (r.status === 'compliant') compliantCount += 1;
    else if (r.status === 'missing_checklist') missingCount += 1;
    else issueCount += 1;
  }
  const totalShifts = rows.length;
  const completedWithoutMissing = totalShifts - missingCount;
  const complianceRatePct =
    totalShifts > 0 ? Math.round((completedWithoutMissing / totalShifts) * 100) : 100;

  return {
    totalShifts,
    compliantCount,
    missingCount,
    issueCount,
    complianceRatePct,
  };
}

// ── Batch Approval & Store Filtering Helpers ──

export function filterQueueByStore<T>(params: {
  items: T[];
  storeFilter: string;
  getStoreId: (item: T) => string;
}): T[] {
  if (!params.storeFilter || params.storeFilter === 'all') return params.items;
  return params.items.filter((item) => params.getStoreId(item) === params.storeFilter);
}

export function resolveBatchSelectableIds<T>(params: {
  items: T[];
  getId: (item: T) => string;
  canSelect: (item: T) => boolean;
}): string[] {
  return params.items.filter(params.canSelect).map(params.getId);
}

export function summarizeBatchResult(params: {
  actionLabel: string;
  succeededCount: number;
  failedItems: Array<{ label: string; reason: string }>;
}): { title: string; message: string; tone: 'success' | 'warning' | 'error' } {
  const { actionLabel, succeededCount, failedItems } = params;
  if (failedItems.length === 0) {
    return {
      title: `Đã ${actionLabel} ${succeededCount} phiếu`,
      message: 'Toàn bộ phiếu đã chọn được xử lý và đồng bộ hoàn tất.',
      tone: 'success',
    };
  }
  const previewReason = failedItems[0]?.reason ? ` (${failedItems[0].reason})` : '';
  if (succeededCount === 0) {
    return {
      title: `Không thể ${actionLabel} ${failedItems.length} phiếu`,
      message: `${failedItems[0]?.label || 'Phiếu'} gặp lỗi${previewReason}.`,
      tone: 'error',
    };
  }
  return {
    title: `Đã ${actionLabel} ${succeededCount} phiếu · Bỏ qua ${failedItems.length} phiếu`,
    message: `Một số phiếu không hợp lệ hoặc đã được xử lý trước đó${previewReason}.`,
    tone: 'warning',
  };
}
