import test from 'node:test';
import assert from 'node:assert/strict';
import {
  composeSuggestedAddress,
  extractSafeCoordsFromGoogleMapsHtml,
  needsReverseAddressEnrichment,
  parseGoogleMapsCoordsWithPrecision,
} from '../src/server/googleMapsUrlParser.ts';
import {
  buildGanttLanesForUser,
  buildReminderSchedulePayload,
  collectDayOffConflicts,
  collectSubmissionConflicts,
  collectUpcoming24hPendingReminders,
  computeConflicts,
  computeOpeningOverviewStats,
  computeScheduleOverviewStats,
  enumerateDates,
  evaluateOpeningConfirmAction,
  evaluateStaffSchedulingStatus,
  filterAvailableMapOpenings,
  filterScheduleForDisplayAndExport,
  formatDateDMY,
  formatDateRunsSummary,
  formatDateTime24h,
  formatMonthMY,
  formatOpeningNotesNotificationSnippet,
  formatTime24h,
  formatUpcomingShiftsBrief,
  normalizeTime24hInput,
  parseDateDMYToYMD,
  getGoogleMapsDirectionsUrl,
  getGoogleMapsOpenUrl,
  getOpeningEffectiveDates,
  getOpeningLocationMissingInfo,
  getSessionWindowBoundsMs,
  getVisibleDatesForScale,
  getWeekStartMonday,
  getUpcomingActiveAssignmentsForUser,
  groupContiguousDateRuns,
  hasEffectiveAssignmentResponseChange,
  hasNavigableOpeningLocation,
  hasValidOpeningCoords,
  isOpeningAvailableOnOrAfter,
  isOpeningOverlapExemptRole,
  isOpeningUnfinishedOnOrAfter,
  isUserPendingOpeningNoteConfirmation,
  partitionGanttPersonnelRows,
  planDayOffSingleUpdate,
  planDayOffUpsert,
  resolveAssignmentsToRespond,
  resolveOpeningUpdatePlan,
  roleLabel,
  scopeSnapshotForRole,
  sessionsOverlap,
  sortUniqueDates,
  syncPerDaySessionsMap,
  toggleDayOffSession,
} from '../src/utils/scheduleUtils.ts';
import { computeVirtualWindow } from '../src/utils/virtualScroll.ts';
import {
  isAllowedGoogleMapsUrl,
  isPrivateOrReservedIp,
  neutralizeSpreadsheetCell,
  sanitizeSafeHttpUrl,
} from '../src/lib/securityUtils.ts';
import {
  APP_MODULES,
  boundTeamUids,
  DEFAULT_STAFF_CODE_CONFIG,
  MIN_SALARY_ADVANCE_VND,
  MAX_SALARY_ADVANCE_VND,
  canAccessConfigTabRole,
  canAccessUsersTabRole,
  canActorReviewSalaryAdvanceStep,
  canApproveGoogleLinkRole,
  canApproveSalaryAdvanceRole,
  canCreateStaffRole,
  canEditGoOpeningRole,
  canEditSchedulePermissionRole,
  canManageAnyTakeawayRole,
  canManagerManageStaff,
  canManagerReviewScopedRequest,
  canSelectMultipleStoresRole,
  isSalaryAdvanceFinalApproverRole,
  isSalaryAdvanceStage1Role,
  clampCoord,
  clampRadiusMeters,
  clampString,
  computeNextAvailableStaffCode,
  defaultCanScheduleOpeningsForRole,
  formatStaffCode,
  hasGlobalTakeawayAccessRole,
  inferAuditModuleFromAction,
  isChainOperatorRole,
  isDuplicateStaffCode,
  mergeScopedStoreAssignments,
  normalizeStaffCodeConfig,
  normalizeStaffCodeInput,
  normalizeStaffCodePrefix,
  normalizeStaffCodeSeparator,
  normalizeUnitType,
  normalizeUserRole,
  resolveAllowedWorkspaces,
  resolveCanGoOpening,
  resolveCanScheduleOpenings,
  resolveDayOffTeamUids,
  resolveDefaultWorkspace,
  resolveEffectiveAssignedKioskIds,
  resolveEffectiveUserStoreIds,
  resolveUserAccessSyncPlan,
  sanitizeAllowedWorkspaces,
  sanitizeId,
  sanitizeKioskIds,
  sanitizeStoreIds,
  storesIntersect,
  unitTypeLabel,
  validateSalaryAdvanceAmount,
  validateTargetMonthYM,
  validateUsername,
  isSelfAttendanceRole,
  isManagerOrAboveRole,
  canManageAttendanceRecordsRole,
  canManagePayrollConfigRole,
  canActorManageUnitScope,
  computeDefaultStandardWorkDaysForMonth,
  buildDefaultStandardWorkDaysYear,
  normalizeStandardWorkDaysMap,
  validatePayrollAmount,
  buildDefaultPayrollShiftRates,
  sanitizePayrollShiftRates,
  doesPayrollEntryApplyToMonth,
  getRoleHierarchyRank,
  canActorSuperviseTargetStaff,
  canActorViewStaffPayroll,
  canActorEditStaffPayroll,
  canActorInterveneAttendance,
  getContextualHeaderTitle,
  buildDefaultRoleSimulationConfig,
  sanitizeAdminRoleSimulationConfig,
  resolveSimulatedSessionCapabilities,
  applySimulatedRoleToUserProfile,
  DEFAULT_GLOBAL_CHECKLIST_OPENING_ITEMS,
  DEFAULT_GLOBAL_CHECKLIST_CLOSING_ITEMS,
  sanitizeChecklistItems,
  resolveEffectiveChecklistItems,
  evaluateChecklistCompletion,
  canUsersSwapInSameScope,
  canManagerReviewShiftSwap,
  shiftSwapStatusLabel,
  shiftSwapModeLabel,
  checklistPhaseLabel,
  canActorClosePayrollPeriod,
  isPayrollPeriodLockedForMonthAndStore,
  isDateInLockedPayrollPeriod,
  payrollPeriodStatusLabel,
  payslipAckStatusLabel,
  AVATAR_DATA_URL_MAX_LEN,
  BIO_MAX_LEN,
  isValidAvatarDataUrl,
  isValidBirthDateYMD,
  isValidChatImageDataUrl,
  normalizeChatChannelMode,
  canUserSendInConversation,
  canUserManageGroupAdmins,
  buildDirectPairKey,
  buildDirectConversationId,
  buildUserChatStateDocId,
  canActorCreateGroupChat,
  canActorSendChatBroadcast,
  canActorViewChatBroadcast,
  broadcastScopeLabel,
  sanitizeStaffCodeForDoc,
  DEFAULT_OPENING_RADIUS_METERS,
  buildUnifiedWorkLocations,
  buildUnitLocationId,
  sanitizeHourlyRateVnd,
  sanitizeOvertimeMultiplier,
  sanitizeShiftTemplates,
  generateQrToken,
  buildLocationQrPayload,
  parseLocationQrPayload,
  isValidSelfiePhotoDataUrl,
  evaluateAttendanceVerification,
  attendanceVerificationLabel,
  buildShiftAvailabilityDocId,
  sanitizeShiftAvailabilitySlots,
} from '../src/lib/firestoreValidation.ts';
import {
  getMondayOfWeekYMD,
  getWeekDatesFromMonday,
  buildWeekRangeLabelDMY,
  computeUnderstaffedShifts,
  rankStaffByShiftAvailability,
  clonePreviousWeekAvailabilitySlots,
} from '../src/utils/availabilityScheduleUtils.ts';
import {
  calculateShiftEstimatedPay,
  computeDailyPayrollSummary,
  computeMonthlyEstimatedPayroll,
  computePayrollClosingPreview,
  buildOfficialPayslipSnapshots,
} from '../src/utils/payrollUtils.ts';
import {
  getVibrationPattern,
  normalizeDeviceNotificationPrefs,
  resolveNotificationTone,
} from '../src/utils/notificationSound.ts';
import fs from 'node:fs';
import path from 'node:path';
import {
  detectIOSPushEnvironment,
  isSubscriptionKeyMatching,
  urlBase64ToUint8Array,
} from '../src/lib/pushDevice.ts';
import {
  clampTestPushDelaySeconds,
  deduplicatePushSubscriptions,
  isPrunablePushFailure,
  normalizeVapidSubject,
} from '../src/server/pushConfig.ts';
import {
  ALLOWED_PUSH_HOSTS,
  AUDIT_LOG_DAILY_QUOTA_PER_USER,
  AUDIT_LOG_DEFAULT_DISPLAY_DAYS,
  AUDIT_LOG_MAX_ROWS,
  AUDIT_LOG_PERMANENT_RETENTION,
  AUDIT_LOG_RETENTION_DAYS,
  buildContentSecurityPolicy,
  canActorRecordAuditAction,
  canActorWriteScopedAuditTarget,
  canCallerViewAuditEntry,
  canCallerViewAuditLogs,
  filterScopedPushRecipients,
  isAllowedPushEndpoint,
  isBootstrapAdminEmailMatch,
  isSensitiveServerPath,
  resolveAuditModuleSafe,
  shouldApplyHsts,
  type StaffDispatchProfile,
  validateAuditLogPayload,
} from '../src/server/securityHardening.ts';
import {
  hashDemoPassword,
  isDemoAccountExpired,
  isValidDemoUsername,
  normalizeDemoUsername,
  signDemoToken,
  validateDemoPassword,
  verifyDemoPassword,
  verifyDemoToken,
} from '../src/server/demoAuth.ts';
import {
  buildDemoSessionCapabilitiesForUser,
  createInitialDemoSandboxState,
  DEMO_ORDERED_ROLES,
  getDemoActorIdForRole,
} from '../src/demo/demoSandboxData.ts';
import {
  auditActionLabel,
  auditModuleLabel,
  auditTargetTypeLabel,
  computeFeedbackChanges,
  computeKioskChanges,
  computeOpeningChanges,
  computeUnitChanges,
  computeUserChanges,
  createAuditChange,
} from '../src/utils/auditUtils.ts';
import {
  APP_RELEASE_STAGE,
  APP_VERSION_DISPLAY_TAG,
  APP_VERSION_TAG,
  bumpSemVer,
  classifyReleaseImpact,
  FALLBACK_APP_VERSION,
  formatAppVersionDisplayTag,
  formatAppVersionTag,
  isRemoteVersionNewer,
  parseSemVerParts,
  resolveNextAppVersion,
  SEMVER_REGEX,
  serializeAutoReloadAttempt,
  shouldAutoReloadForVersion,
} from '../src/shared/appVersion.ts';
import {
  assessWorkspaceDeltaReleaseImpact,
  buildAutoReleaseSummary,
  diffWorkspaceSnapshots,
  isRuntimeAffectingPath,
  syncChangelogMarkdown,
  syncFallbackVersionSource,
} from '../src/shared/releaseAutomation.ts';
import {
  getNextThemePreference,
  normalizeThemePreference,
  resolveEffectiveTheme,
  themePreferenceLabel,
} from '../src/utils/themePreference.ts';
import {
  buildInteractiveTourSteps,
  buildOnboardingStepsForRole,
  clearOnboardingTipsSeen,
  getOnboardingStorageKey,
  getOnboardingTipsSeenAt,
  hasSeenOnboardingTips,
  markOnboardingTipsSeen,
  ONBOARDING_TIPS_STORAGE_PREFIX,
  ONBOARDING_TIPS_VERSION,
  onboardingExactRoleTitle,
  onboardingRoleLabel,
  readOnboardingRecord,
  resolveOnboardingRoleGroup,
} from '../src/utils/onboardingTips.ts';
import {
  defaultGuideFilterForWorkspace,
  getModuleDisplayName,
  getRoleGuideDefinition,
  GUIDE_WORKSPACE_FILTERS,
  isWorkspaceModuleVisibleInGuide,
  ROLE_GUIDE_ORDER,
  ROLE_USER_GUIDES,
  searchAndFilterRoleGuide,
  summarizeRoleCapabilitiesMatrix,
} from '../src/utils/roleUserGuide.ts';
import { extractCronSecretFromHeaders, verifyCronSecret } from '../src/server/cronAuth.ts';
import {
  clusterMapPoints,
  computeSpiderfyPositions,
  projectLatLngToWorldPx,
  unprojectWorldPxToLatLng,
} from '../src/utils/mapClustering.ts';
import {
  compareUsersByRoleAndVietnameseName,
  compareVietnameseNames,
  filterAndSortUsers,
  mapAssignmentDoc,
  mapAttendanceAdjustmentDoc,
  mapAuditLogDoc,
  mapKioskAttendanceDoc,
  mapKioskFeedbackDoc,
  mapKioskShiftDoc,
  mapOpeningDoc,
  mapSalaryAdvanceDoc,
  mapStaffCodeConfigDoc,
  mapStaffProfileDoc,
  mapStoreDoc,
  mapTakeawayKioskDoc,
  normalizeStaffScheduleEntries,
  sortAttendanceAdjustmentsList,
  sortAuditLogsList,
  sortOpeningsList,
  sortSalaryAdvancesList,
  sortStoresList,
  sortTakeawayKiosksList,
  sortUsersList,
  splitVietnameseNameParts,
} from '../src/lib/firestoreSyncMappers.ts';
import {
  attendanceAdjustmentStatusLabel,
  attendanceAdjustmentTargetLabel,
  attendanceAdjustmentTypeLabel,
  buildLocalDateTimestamp,
  calculateDistanceMeters,
  canUserManageKiosk,
  collectKioskShiftConflicts,
  computeAttendanceExtraMinutes,
  computeCheckInLateMinutes,
  computeMonthlyPunctualityReport,
  evaluateCheckInTiming,
  evaluateCheckOutTiming,
  evaluateGpsRadius,
  filterOpeningEligibleUsers,
  filterScopedKiosks,
  filterStaffForKioskShift,
  formatCurrencyVND,
  formatDurationFromHHmm,
  formatWorkedDuration,
  groupKiosksByStore,
  isValidCompletedAttendance,
  planWeeklyKioskShiftClone,
  salaryAdvanceStatusLabel,
  summarizeAttendancesForPdfReport,
  workSessionFromTimeRange,
  computeKioskShiftEndMs,
  isKioskShiftEligibleForSwap,
  findEligibleShiftSwapPeers,
  evaluateSwapExecutionFeasibility,
  formatActionError,
} from '../src/utils/takeawayUtils.ts';
import {
  buildMonthlyPunctualityRowNote,
  buildPayrollExportRowNote,
  formatLocalExportFileDate,
  formatPunctualityRateLabel,
  resolvePdfSectionHeadingY,
} from '../src/utils/exportReports.ts';
import {
  computeHistoryWindowCutoffMonth,
  computeHistoryWindowCutoffYMD,
  doesDateOrMonthPredateCutoff,
} from '../src/shared/historyWindow.ts';
import { TASK_GROUP_VISUALS, TASK_VISUALS } from '../src/shared/taskVisuals.ts';
import {
  isBroadcastUnread,
  isConversationUnread,
  summarizeMessagesHubCounts,
} from '../src/utils/chatUtils.ts';
import { shouldPreserveBrowserCache } from '../src/lib/pwaCacheReset.ts';
import {
  extractVerifiedTokenClaims,
  isConfiguredFirebaseProjectId,
  verifyFirebaseIdTokenWithProject,
} from '../src/server/firebaseAuth.ts';
import {
  extractFirebaseAuthErrorCode,
  fetchWithFreshIdTokenRetry,
  mapFirebaseAuthErrorToVietnamese,
} from '../src/lib/authHelpers.ts';
import {
  countDisputedOfficialPayslips,
  countPendingScopedFeedbacks,
  countUnconfirmedOfficialPayslips,
  extractYearMonthFromNotificationText,
  resolveNotificationTakeawayRoute,
  resolveSidebarPendingRoute,
} from '../src/utils/taskNavigation.ts';
import {
  buildChecklistComplianceRows,
  buildUnifiedScheduleItems,
  filterQueueByStore,
  resolveBatchSelectableIds,
  summarizeBatchResult,
  summarizeChecklistCompliance,
  summarizeUnifiedScheduleStats,
} from '../src/utils/unifiedOpsUtils.ts';
import type {
  Assignment,
  KioskAttendance,
  KioskChecklistSubmission,
  KioskChecklistTemplate,
  KioskFeedback,
  KioskShift,
  OfficialPayslip,
  OpeningAttendance,
  OpeningEvent,
  StaffDayOff,
  TakeawayKiosk,
  TakeawayStore,
  UserProfile,
} from '../src/shared/types.ts';

function makeUser(id: string, name: string): UserProfile {
  return {
    id,
    internalName: name,
    username: id,
    role: 'staff',
    phone: '',
    department: 'Khai trương',
    isActive: true,
    createdAt: '2026-01-01T00:00:00Z',
  };
}

function makeOpening(overrides: Partial<OpeningEvent> & { id: string }): OpeningEvent {
  return {
    customerName: 'WinMart+',
    locationName: 'Chi nhánh Test',
    address: '123 Nguyễn Trãi, TP.HCM',
    lat: 10.77,
    lng: 106.69,
    mapsUrl: 'https://maps.google.com/?q=10.77,106.69',
    startDate: '2026-11-20',
    endDate: '2026-11-22',
    notes: '',
    status: 'active',
    createdBy: 'usr_admin_1',
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
    ...overrides,
  };
}

function makeAssignment(overrides: Partial<Assignment> & { id: string; openingId: string; userId: string }): Assignment {
  return {
    workDate: '2026-11-20',
    session: 'full_day',
    confirmationStatus: 'pending',
    busyNote: '',
    updatedAt: '2026-11-01T00:00:00Z',
    ...overrides,
  };
}

test('enumerateDates: handles valid, inverted, and malformed/NaN inputs safely', () => {
  assert.deepEqual(enumerateDates('2026-11-20', '2026-11-22'), [
    '2026-11-20',
    '2026-11-21',
    '2026-11-22',
  ]);
  assert.deepEqual(enumerateDates('2026-11-25', '2026-11-20'), []);
  assert.deepEqual(enumerateDates('invalid-date', '2026-11-20'), []);
  assert.deepEqual(enumerateDates('2026-11-20', 'bad'), []);
  assert.deepEqual(enumerateDates('', ''), []);
});

test('getWeekStartMonday & getVisibleDatesForScale: computes 7-day week + (-3/+4) pan buffer & leap-year Feb', () => {
  // 2026-11-22 is a Sunday -> Monday should still be 2026-11-16
  assert.equal(getWeekStartMonday('2026-11-22'), '2026-11-16');

  // Week scale returns 14 consecutive days: -3 days before anchor, 7 days starting at anchor, +4 days after
  const week = getVisibleDatesForScale('2026-11-20', 'week');
  assert.equal(week.length, 14);
  assert.equal(week[0], '2026-11-17'); // -3 days before 2026-11-20
  assert.equal(week[3], '2026-11-20'); // anchor date (start of 7-day focus window)
  assert.equal(week[9], '2026-11-26'); // 7th day of focus window
  assert.equal(week[13], '2026-11-30'); // +4 days after the 7-day window

  // Leap year February 2024 stays strictly within the current month (29 days)
  const feb2024 = getVisibleDatesForScale('2024-02-15', 'month');
  assert.equal(feb2024.length, 29);
  assert.equal(feb2024[0], '2024-02-01');
  assert.equal(feb2024[28], '2024-02-29');
});

test('sessionsOverlap: enforces session-aware overlap matrix', () => {
  assert.equal(sessionsOverlap('morning', 'afternoon'), false);
  assert.equal(sessionsOverlap('morning', 'evening'), false);
  assert.equal(sessionsOverlap('afternoon', 'evening'), false);

  assert.equal(sessionsOverlap('morning', 'morning'), true);
  assert.equal(sessionsOverlap('afternoon', 'afternoon'), true);
  assert.equal(sessionsOverlap('evening', 'evening'), true);

  assert.equal(sessionsOverlap('full_day', 'morning'), true);
  assert.equal(sessionsOverlap('afternoon', 'full_day'), true);
  assert.equal(sessionsOverlap('full_day', 'full_day'), true);
});

test('computeConflicts: detects cross-opening overlaps while ignoring same-opening & cancelled', () => {
  const users = [makeUser('u1', 'Nguyễn Văn A')];
  const openings = [
    makeOpening({ id: 'op1', status: 'active' }),
    makeOpening({ id: 'op2', status: 'active' }),
    makeOpening({ id: 'op_cancelled', status: 'cancelled' }),
  ];

  const assignments: Assignment[] = [
    // Same opening split shifts should NOT conflict
    makeAssignment({ id: 'a1', openingId: 'op1', userId: 'u1', workDate: '2026-11-20', session: 'morning' }),
    makeAssignment({ id: 'a2', openingId: 'op1', userId: 'u1', workDate: '2026-11-20', session: 'afternoon' }),
    // Different opening on afternoon -> NOT conflicting with morning, wait: it DOES conflict with a2 (afternoon)!
    makeAssignment({ id: 'a3', openingId: 'op2', userId: 'u1', workDate: '2026-11-20', session: 'afternoon' }),
    // Cancelled opening should NEVER trigger conflicts
    makeAssignment({ id: 'a4', openingId: 'op_cancelled', userId: 'u1', workDate: '2026-11-20', session: 'full_day' }),
    // Distinct non-overlapping sessions across different openings on 2026-11-21
    makeAssignment({ id: 'a5', openingId: 'op1', userId: 'u1', workDate: '2026-11-21', session: 'morning' }),
    makeAssignment({ id: 'a6', openingId: 'op2', userId: 'u1', workDate: '2026-11-21', session: 'evening' }),
  ];

  const result = computeConflicts(assignments, openings, users);
  assert.equal(result.conflicts.length, 1);
  assert.equal(result.conflicts[0].workDate, '2026-11-20');
  assert.equal(result.conflictedAssignmentIds.has('a2'), true);
  assert.equal(result.conflictedAssignmentIds.has('a3'), true);
  assert.equal(result.conflictedAssignmentIds.has('a4'), false);
  assert.equal(result.conflictedAssignmentIds.has('a5'), false);
});

test('buildGanttLanesForUser: groups contiguous runs, stacks overlaps, respects showCancelled', () => {
  const visibleDates = ['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23'];
  const openings = [
    makeOpening({ id: 'op1', status: 'active' }),
    makeOpening({ id: 'op2', status: 'active' }),
    makeOpening({ id: 'op3', status: 'cancelled' }),
  ];
  const assignments = [
    makeAssignment({ id: '1', openingId: 'op1', userId: 'u1', workDate: '2026-11-20', session: 'morning', confirmationStatus: 'confirmed' }),
    makeAssignment({ id: '2', openingId: 'op1', userId: 'u1', workDate: '2026-11-21', session: 'morning', confirmationStatus: 'confirmed' }),
    // Gap on 2026-11-22 -> second segment on 2026-11-23
    makeAssignment({ id: '3', openingId: 'op1', userId: 'u1', workDate: '2026-11-23', session: 'morning', confirmationStatus: 'pending' }),
    // Overlapping op2 on 2026-11-20 -> lane 1
    makeAssignment({ id: '4', openingId: 'op2', userId: 'u1', workDate: '2026-11-20', session: 'evening', confirmationStatus: 'busy' }),
    // Cancelled op3
    makeAssignment({ id: '5', openingId: 'op3', userId: 'u1', workDate: '2026-11-22', session: 'full_day' }),
  ];

  const hiddenCancelled = buildGanttLanesForUser('u1', visibleDates, assignments, openings, new Set(), false);
  assert.equal(hiddenCancelled.bars.length, 3);
  assert.equal(hiddenCancelled.laneCount, 2);

  const shownCancelled = buildGanttLanesForUser('u1', visibleDates, assignments, openings, new Set(), true);
  assert.equal(shownCancelled.bars.length, 4);
});

test('XSS URL prevention: sanitizeSafeHttpUrl & getGoogleMapsOpenUrl block javascript:/data: URIs', () => {
  assert.equal(sanitizeSafeHttpUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeSafeHttpUrl('  JaVaScRiPt:alert(document.cookie) '), '');
  assert.equal(sanitizeSafeHttpUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(sanitizeSafeHttpUrl('vbscript:msgbox(1)'), '');
  assert.equal(sanitizeSafeHttpUrl('https://maps.app.goo.gl/abc123'), 'https://maps.app.goo.gl/abc123');

  const safeFallback = getGoogleMapsOpenUrl({
    lat: null,
    lng: null,
    address: '123 Lê Lợi, Q1',
    mapsUrl: 'javascript:alert(1)',
  });
  assert.equal(safeFallback.startsWith('https://www.google.com/maps/search/?api=1&query='), true);
  assert.equal(safeFallback.includes('javascript:'), false);
});

test('Spreadsheet formula injection prevention: neutralizeSpreadsheetCell prefixes dangerous formulas', () => {
  assert.equal(neutralizeSpreadsheetCell('=CMD("calc")'), '\'=CMD("calc")');
  assert.equal(neutralizeSpreadsheetCell('+1+1'), '\'+1+1');
  assert.equal(neutralizeSpreadsheetCell('-2+3'), '\'-2+3');
  assert.equal(neutralizeSpreadsheetCell('@SUM(A1:A2)'), '\'@SUM(A1:A2)');
  assert.equal(neutralizeSpreadsheetCell('  =HYPERLINK("http://evil")'), '\'  =HYPERLINK("http://evil")');
  assert.equal(neutralizeSpreadsheetCell('\t=1+1'), '\'\t=1+1');
  assert.equal(neutralizeSpreadsheetCell('WinMart+ Quận 1'), 'WinMart+ Quận 1');
  assert.equal(neutralizeSpreadsheetCell(42), 42);
  assert.equal(neutralizeSpreadsheetCell(true), true);
});

test('SSRF guards: isPrivateOrReservedIp & isAllowedGoogleMapsUrl block internal targets', () => {
  // Private / metadata IPs blocked
  assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('10.0.0.5'), true);
  assert.equal(isPrivateOrReservedIp('172.16.0.1'), true);
  assert.equal(isPrivateOrReservedIp('192.168.1.1'), true);
  assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIp('::1'), true);
  assert.equal(isPrivateOrReservedIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('::ffff:169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIp('fe80::1'), true);
  // Public IP allowed
  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);
  assert.equal(isPrivateOrReservedIp('142.250.190.46'), false);

  // Google Maps SSRF domain allowlist
  assert.equal(isAllowedGoogleMapsUrl('https://maps.app.goo.gl/xyz123'), true);
  assert.equal(isAllowedGoogleMapsUrl('https://www.google.com/maps/place/Hanoi'), true);
  assert.equal(isAllowedGoogleMapsUrl('https://maps.google.com/?q=10.77,106.69'), true);
  assert.equal(isAllowedGoogleMapsUrl('https://goo.gl/maps/abc'), true);

  assert.equal(isAllowedGoogleMapsUrl('http://127.0.0.1:3000/api/push/status'), false);
  assert.equal(isAllowedGoogleMapsUrl('http://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isAllowedGoogleMapsUrl('http://localhost/admin'), false);
  assert.equal(isAllowedGoogleMapsUrl('https://google.com.evil.com/maps'), false);
  assert.equal(isAllowedGoogleMapsUrl('https://user:pass@www.google.com/maps'), false);
  assert.equal(isAllowedGoogleMapsUrl('javascript:alert(1)'), false);
});

test('Firestore validation helpers: boundTeamUids, clampCoord, sanitizeId, validateUsername', () => {
  assert.equal(clampCoord('10.12345678', -90, 90), 10.123457);
  assert.equal(clampCoord('999', -90, 90), null);
  assert.equal(clampCoord('', -90, 90), null);
  assert.equal(sanitizeId('op valid/1', 'op'), 'op_valid_1');
  assert.equal(validateUsername('  Admin_01 '), 'admin_01');
  assert.throws(() => validateUsername('ab'));
  assert.equal(boundTeamUids(['u1', 'bad id!', 'u1', 'u2']).length, 2);
});

test('resolveOpeningUpdatePlan: preserves confirmed/busy statuses when only non-time non-note details change', () => {
  const existingOpening = makeOpening({ id: 'op1', customerName: 'Khách A', locationName: 'Điểm A', notes: 'Giữ nguyên lưu ý' });
  const nextOpening = makeOpening({
    id: 'op1',
    customerName: 'Khách A Mới',
    locationName: 'Điểm A2',
    address: '456 Hai Bà Trưng, Q1',
    lat: 10.78,
    lng: 106.7,
    mapsUrl: 'https://maps.google.com/?q=10.78,106.7',
    notes: 'Giữ nguyên lưu ý',
  });

  const oldAssignments: Assignment[] = [
    makeAssignment({
      id: 'asg_1',
      openingId: 'op1',
      userId: 'u1',
      workDate: '2026-11-20',
      session: 'morning',
      confirmationStatus: 'confirmed',
    }),
    makeAssignment({
      id: 'asg_2',
      openingId: 'op1',
      userId: 'u2',
      workDate: '2026-11-20',
      session: 'afternoon',
      confirmationStatus: 'busy',
      busyNote: 'Bận lịch khác',
    }),
  ];

  let seq = 0;
  const plan = resolveOpeningUpdatePlan(
    existingOpening,
    nextOpening,
    oldAssignments,
    [
      { userId: 'u1', workDate: '2026-11-20', session: 'morning' },
      { userId: 'u2', workDate: '2026-11-20', session: 'afternoon' },
    ],
    () => `asg_new_${++seq}`
  );

  assert.equal(plan.nonTimeContentChanged, true);
  assert.equal(plan.notesChanged, false);
  assert.equal(plan.withdrawnUserIds.length, 0);
  assert.equal(plan.assignments[0].id, 'asg_1');
  assert.equal(plan.assignments[0].confirmationStatus, 'confirmed');
  assert.equal(plan.assignments[1].id, 'asg_2');
  assert.equal(plan.assignments[1].confirmationStatus, 'busy');
  assert.equal(plan.assignments[1].busyNote, 'Bận lịch khác');

  assert.equal(plan.userUpdates.length, 2);
  for (const upd of plan.userUpdates) {
    assert.equal(upd.kind, 'info_updated');
    assert.equal(upd.requiresConfirmation, false);
    assert.equal(upd.notesUpdated, false);
  }
});

test('resolveOpeningUpdatePlan: requires re-confirmation only when schedule time changes or staff are newly assigned', () => {
  const existingOpening = makeOpening({ id: 'op1' });
  const nextOpening = makeOpening({ id: 'op1', endDate: '2026-11-23' });

  const oldAssignments: Assignment[] = [
    // u1 moves from 2026-11-20 morning to 2026-11-21 morning -> moved slot resets to pending
    makeAssignment({
      id: 'asg_u1',
      openingId: 'op1',
      userId: 'u1',
      workDate: '2026-11-20',
      session: 'morning',
      confirmationStatus: 'confirmed',
    }),
    // u2 has two confirmed shifts, one removed -> remaining stays confirmed, requiresConfirmation: false
    makeAssignment({
      id: 'asg_u2_a',
      openingId: 'op1',
      userId: 'u2',
      workDate: '2026-11-20',
      session: 'full_day',
      confirmationStatus: 'confirmed',
    }),
    makeAssignment({
      id: 'asg_u2_b',
      openingId: 'op1',
      userId: 'u2',
      workDate: '2026-11-21',
      session: 'full_day',
      confirmationStatus: 'confirmed',
    }),
    // u3 withdrawn completely
    makeAssignment({
      id: 'asg_u3',
      openingId: 'op1',
      userId: 'u3',
      workDate: '2026-11-22',
      session: 'evening',
      confirmationStatus: 'confirmed',
    }),
  ];

  let seq = 0;
  const plan = resolveOpeningUpdatePlan(
    existingOpening,
    nextOpening,
    oldAssignments,
    [
      { userId: 'u1', workDate: '2026-11-21', session: 'morning' },
      { userId: 'u2', workDate: '2026-11-20', session: 'full_day' },
      { userId: 'u4', workDate: '2026-11-23', session: 'full_day' },
    ],
    () => `asg_new_${++seq}`
  );

  assert.deepEqual(plan.withdrawnUserIds, ['u3']);

  const u1Asg = plan.assignments.find((a) => a.userId === 'u1');
  const u2Asg = plan.assignments.find((a) => a.userId === 'u2');
  const u4Asg = plan.assignments.find((a) => a.userId === 'u4');
  assert.equal(u1Asg?.confirmationStatus, 'pending');
  assert.equal(u2Asg?.confirmationStatus, 'confirmed');
  assert.equal(u4Asg?.confirmationStatus, 'pending');

  const u1Upd = plan.userUpdates.find((u) => u.userId === 'u1');
  const u2Upd = plan.userUpdates.find((u) => u.userId === 'u2');
  const u4Upd = plan.userUpdates.find((u) => u.userId === 'u4');
  assert.deepEqual(u1Upd, {
    userId: 'u1',
    dates: ['2026-11-21'],
    kind: 'time_changed',
    requiresConfirmation: true,
    notesUpdated: false,
  });
  assert.deepEqual(u2Upd, {
    userId: 'u2',
    dates: ['2026-11-20'],
    kind: 'time_changed',
    requiresConfirmation: false,
    notesUpdated: false,
  });
  assert.deepEqual(u4Upd, {
    userId: 'u4',
    dates: ['2026-11-23'],
    kind: 'assigned',
    requiresConfirmation: true,
    notesUpdated: false,
  });
});

test('Live HTTP API Security: headers & unauthenticated rejection across protected endpoints', async (t) => {
  const liveBaseUrl = (process.env.TEST_SERVER_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
  let probe: Response;
  try {
    probe = await fetch(`${liveBaseUrl}/`);
  } catch {
    t.skip(`Dev server not listening on ${liveBaseUrl}`);
    return;
  }

  // Verify security headers on main response
  assert.equal(probe.headers.get('x-powered-by'), null);
  assert.equal(probe.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(probe.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.notEqual(probe.headers.get('x-frame-options'), 'DENY');
  await probe.body?.cancel().catch(() => {});

  // Verify unauthenticated requests are rejected with 401 across all /api/* routes
  const protectedCalls: Array<{ path: string; method: string; body?: unknown }> = [
    { path: '/api/auth/session-context', method: 'GET' },
    { path: '/api/push/vapid-public-key', method: 'GET' },
    { path: '/api/push/status', method: 'GET' },
    { path: '/api/push/subscribe', method: 'POST', body: { staffId: 'usr_1', subscription: { endpoint: 'https://push.example/1' } } },
    { path: '/api/push/dispatch', method: 'POST', body: { recipientStaffIds: ['usr_1'] } },
    { path: '/api/reminders/sync', method: 'POST', body: { openings: [], replaceAll: true } },
    { path: '/api/geocode?q=Hanoi', method: 'GET' },
    { path: '/api/resolve-maps-link', method: 'POST', body: { url: 'http://169.254.169.254/latest/meta-data/' } },
    { path: '/api/audit/log', method: 'POST', body: { actionType: 'opening_create', targetType: 'opening', summary: 'test' } },
    { path: '/api/audit/logs', method: 'GET' },
  ];

  for (const call of protectedCalls) {
    const resp = await fetch(`${liveBaseUrl}${call.path}`, {
      method: call.method,
      headers: call.body ? { 'Content-Type': 'application/json' } : undefined,
      body: call.body ? JSON.stringify(call.body) : undefined,
    });
    assert.equal(resp.status, 401, `Expected 401 for unauthenticated ${call.method} ${call.path}, got ${resp.status}`);
    assert.equal(resp.headers.get('x-content-type-options'), 'nosniff');
    await resp.body?.cancel().catch(() => {});
  }

  // Verify forged Bearer token is rejected with 401 on session-context endpoint
  const forgedResp = await fetch(`${liveBaseUrl}/api/auth/session-context`, {
    method: 'GET',
    headers: { Authorization: 'Bearer forged.invalid.jwt.token' },
  });
  assert.equal(forgedResp.status, 401);
  await forgedResp.body?.cancel().catch(() => {});
});

test('notificationSound helpers: resolves alert tones, vibration patterns, and device preference normalization', () => {
  assert.equal(resolveNotificationTone('assigned', true), 'urgent');
  assert.equal(resolveNotificationTone('confirmation_requested', false), 'urgent');
  assert.equal(resolveNotificationTone('updated', true), 'urgent');
  assert.equal(resolveNotificationTone('cancelled', false), 'cancelled');
  assert.equal(resolveNotificationTone('updated', false), 'info');
  assert.equal(resolveNotificationTone('staff_response', false), 'info');

  assert.equal(getVibrationPattern('urgent').length, 5);
  assert.equal(getVibrationPattern('cancelled').length, 3);
  assert.deepEqual(getVibrationPattern('info'), [140]);

  assert.deepEqual(normalizeDeviceNotificationPrefs(null), {
    soundEnabled: true,
    vibrateEnabled: true,
    popupEnabled: true,
  });
  assert.deepEqual(
    normalizeDeviceNotificationPrefs({ soundEnabled: false, vibrateEnabled: 'bad', popupEnabled: true }),
    {
      soundEnabled: false,
      vibrateEnabled: true,
      popupEnabled: true,
    }
  );
});

test('syncPerDaySessionsMap: preserves selected sessions and day-off entries across range changes', () => {
  const initial = {
    u1: {
      '2026-11-20': ['morning'] as const,
      '2026-11-21': [] as const, // explicitly Nghỉ
      '2026-11-22': ['afternoon', 'evening'] as const,
    },
  };

  // Temporarily shrink date sequence to 1 day
  const shrunk = syncPerDaySessionsMap(
    initial as unknown as Record<string, Record<string, ('morning' | 'afternoon' | 'evening' | 'full_day')[]>>,
    ['u1'],
    ['2026-11-20'],
    ['full_day']
  );

  // Out-of-range days remain preserved in memory
  assert.deepEqual(shrunk.u1['2026-11-21'], []);
  assert.deepEqual(shrunk.u1['2026-11-22'], ['afternoon', 'evening']);

  // Expand range again to include old days + 1 brand-new day 2026-11-23
  const expanded = syncPerDaySessionsMap(
    shrunk,
    ['u1'],
    ['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23'],
    ['full_day']
  );

  assert.deepEqual(expanded.u1['2026-11-20'], ['morning']);
  assert.deepEqual(expanded.u1['2026-11-21'], []);
  assert.deepEqual(expanded.u1['2026-11-22'], ['afternoon', 'evening']);
  assert.deepEqual(expanded.u1['2026-11-23'], ['full_day']);
});

test('iOS Web Push helpers: VAPID subject normalization, iOS/iPadOS detection, and VAPID key matching', () => {
  // Rejects .local domains for Apple APNs compatibility
  const prevBootstrap = process.env.BOOTSTRAP_ADMIN_EMAIL;
  try {
    delete process.env.BOOTSTRAP_ADMIN_EMAIL;
    assert.equal(
      normalizeVapidSubject('mailto:admin@hcnkhaitruong.local', 'https://app.example.com/path'),
      'https://app.example.com'
    );
    assert.equal(normalizeVapidSubject('mailto:admin@hcnkhaitruong.local', ''), 'https://localhost');
    process.env.BOOTSTRAP_ADMIN_EMAIL = 'notify@example.com';
    assert.equal(normalizeVapidSubject('mailto:admin@hcnkhaitruong.local', ''), 'mailto:notify@example.com');
    assert.equal(normalizeVapidSubject('mailto:team@example.com', ''), 'mailto:team@example.com');
  } finally {
    if (prevBootstrap === undefined) {
      delete process.env.BOOTSTRAP_ADMIN_EMAIL;
    } else {
      process.env.BOOTSTRAP_ADMIN_EMAIL = prevBootstrap;
    }
  }

  // Detects iPhone Safari non-standalone vs standalone
  const iphoneSafari = detectIOSPushEnvironment({
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
    platform: 'iPhone',
    maxTouchPoints: 5,
    isStandalone: false,
    hasNotification: false,
    hasServiceWorker: true,
    hasPushManager: false,
  });
  assert.equal(iphoneSafari.isIOS, true);
  assert.equal(iphoneSafari.isIOSNeedsInstall, true);
  assert.equal(iphoneSafari.isInAppBrowser, false);
  assert.equal(iphoneSafari.iosVersionUnsupported, false);

  // Detects iPadOS (MacIntel + touchPoints) and iOS < 16.4
  const oldIpad = detectIOSPushEnvironment({
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Safari/605.1.15',
    platform: 'MacIntel',
    maxTouchPoints: 5,
    isStandalone: true,
    hasNotification: true,
    hasServiceWorker: true,
    hasPushManager: true,
  });
  assert.equal(oldIpad.isIOS, true);
  assert.equal(oldIpad.isIOSNeedsInstall, false);

  const ios15 = detectIOSPushEnvironment({
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_6 like Mac OS X) AppleWebKit/605.1.15',
    platform: 'iPhone',
    maxTouchPoints: 5,
    isStandalone: true,
    hasNotification: false,
    hasServiceWorker: true,
    hasPushManager: false,
  });
  assert.equal(ios15.iosVersionUnsupported, true);

  // Detects iOS in-app browsers (Zalo/Chrome on iOS)
  const iosZalo = detectIOSPushEnvironment({
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) Zalo/24.0',
    platform: 'iPhone',
    maxTouchPoints: 5,
    isStandalone: false,
    hasNotification: false,
    hasServiceWorker: false,
    hasPushManager: false,
  });
  assert.equal(iosZalo.isInAppBrowser, true);

  // Key matching checks byte-for-byte equality
  const keyA = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
  const keyB = 'BB5r4fR2x8s8yM_0wT1n3k5qP2s7vY9zB1cD4eF6gH8jK0lM2nO4pQ6rS8tU0vW2xY4zA6bC8dE0fG2hI4jK6lM';
  const bytesA = urlBase64ToUint8Array(keyA);
  assert.equal(isSubscriptionKeyMatching(bytesA.buffer, keyA), true);
  assert.equal(isSubscriptionKeyMatching(bytesA.buffer, keyB), false);
  assert.equal(isSubscriptionKeyMatching(null, keyA), false);
});

function walkFilesRecursive(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkFilesRecursive(full));
    } else if (entry.isFile()) {
      files.push(full);
    }
  }
  return files;
}

test('Frontend Source Security Scan: zero hardcoded admin emails, secrets, or offline user caches in client code', () => {
  const srcRoot = path.resolve(process.cwd(), 'src');
  const serverRoot = path.resolve(srcRoot, 'server');
  const clientFiles = walkFilesRecursive(srcRoot).filter(
    (file) => !file.startsWith(serverRoot + path.sep) && /\.(ts|tsx|js|jsx)$/.test(file)
  );

  assert.ok(clientFiles.length > 0, 'Expected client source files under src/');

  const forbiddenClientPatterns: Array<{ name: string; regex: RegExp }> = [
    { name: 'hardcoded admin email', regex: /giabao\.vuphan/i },
    { name: 'BOOTSTRAP_ADMIN_EMAIL token', regex: /BOOTSTRAP_ADMIN_EMAIL/ },
    { name: 'VAPID_PRIVATE_KEY token', regex: /VAPID_PRIVATE_KEY/ },
    { name: 'GOOGLE_MAPS_API_KEY token', regex: /GOOGLE_MAPS_API_KEY/ },
    { name: 'offline user cache key', regex: /hcn_offline_user_v1|OFFLINE_USER_KEY|saveOfflineUser/ },
    { name: 'offline snapshot cache key', regex: /hcn_offline_snapshot_v1|OFFLINE_SNAPSHOT_KEY|saveOfflineSnapshot/ },
    { name: 'mailto fallback email', regex: /mailto:[a-z0-9._%+-]+@gmail\.com/i },
  ];

  for (const filePath of clientFiles) {
    const rel = path.relative(process.cwd(), filePath);
    const content = fs.readFileSync(filePath, 'utf8');
    for (const rule of forbiddenClientPatterns) {
      assert.equal(
        rule.regex.test(content),
        false,
        `Security scan failed: found ${rule.name} in ${rel}`
      );
    }
    assert.equal(
      /@gmail\.com/i.test(content),
      false,
      `Security scan failed: found @gmail.com literal in ${rel}`
    );
  }
});

test('Production Bundle Security Scan: dist/assets & dist/sw.js contain zero emails, secrets, or offline cache keys', (t) => {
  const distDir = path.resolve(process.cwd(), 'dist');
  if (!fs.existsSync(distDir)) {
    t.skip('dist/ directory not built yet');
    return;
  }

  const assetDir = path.join(distDir, 'assets');
  const bundleFiles = [
    ...walkFilesRecursive(assetDir).filter((f) => /\.(js|mjs)$/.test(f)),
    ...(fs.existsSync(path.join(distDir, 'sw.js')) ? [path.join(distDir, 'sw.js')] : []),
  ];

  assert.ok(bundleFiles.length > 0, 'Expected compiled JS bundles in dist/assets');

  const forbiddenBundlePatterns: Array<{ name: string; regex: RegExp }> = [
    { name: 'admin email', regex: /giabao\.vuphan/i },
    { name: 'BOOTSTRAP_ADMIN_EMAIL', regex: /BOOTSTRAP_ADMIN_EMAIL/ },
    { name: 'VAPID_PRIVATE_KEY', regex: /VAPID_PRIVATE_KEY/ },
    { name: 'GOOGLE_MAPS_API_KEY', regex: /GOOGLE_MAPS_API_KEY/ },
    { name: 'hcn_offline_user', regex: /hcn_offline_user/ },
    { name: 'hcn_offline_snapshot', regex: /hcn_offline_snapshot/ },
    { name: 'mailto gmail address', regex: /mailto:[a-z0-9._%+-]+@gmail\.com/i },
  ];

  const ossAuthorEmails = new Set([
    'aras.abbasi@gmail.com',
    'sstoo@gmail.com',
    'dean@gmail.com',
    'dominikhlbg@gmail.com',
  ]);

  for (const filePath of bundleFiles) {
    const rel = path.relative(process.cwd(), filePath);
    const content = fs.readFileSync(filePath, 'utf8');
    for (const rule of forbiddenBundlePatterns) {
      assert.equal(
        rule.regex.test(content),
        false,
        `Bundle scan failed: found ${rule.name} in ${rel}`
      );
    }
    const gmailMatches = content.match(/[a-z0-9._%+-]+@gmail\.com/gi) || [];
    const unexpectedGmails = gmailMatches.filter((m) => !ossAuthorEmails.has(m.toLowerCase()));
    assert.deepEqual(
      unexpectedGmails,
      [],
      `Bundle scan failed: unexpected @gmail.com in ${rel}: ${unexpectedGmails.join(', ')}`
    );
  }
});

test('resolveUserAccessSyncPlan: skips admins/{uid} overwrite when editing admin name or username', () => {
  // Editing an existing linked admin's internalName/username must NOT touch admins/{uid} or members/{uid}
  assert.deepEqual(
    resolveUserAccessSyncPlan({
      linkedUid: 'uid_admin_1',
      actorUid: 'uid_admin_1',
      previousRole: 'admin',
      nextRole: 'admin',
      previousIsActive: true,
      nextIsActive: true,
    }),
    { syncMemberDoc: false, adminGrantAction: 'none' }
  );

  // Promoting a linked staff/manager to admin creates admins/{uid} only if missing and syncs members/{uid}
  assert.deepEqual(
    resolveUserAccessSyncPlan({
      linkedUid: 'uid_staff_2',
      actorUid: 'uid_admin_1',
      previousRole: 'staff',
      nextRole: 'admin',
      previousIsActive: true,
      nextIsActive: true,
    }),
    { syncMemberDoc: true, adminGrantAction: 'create_if_missing' }
  );

  // Demoting another admin deletes their admins/{uid} grant and syncs members/{uid}
  assert.deepEqual(
    resolveUserAccessSyncPlan({
      linkedUid: 'uid_admin_2',
      actorUid: 'uid_admin_1',
      previousRole: 'admin',
      nextRole: 'manager',
      previousIsActive: true,
      nextIsActive: true,
    }),
    { syncMemberDoc: true, adminGrantAction: 'delete' }
  );

  // Disabling a linked staff member updates members/{uid} without touching admins/{uid}
  assert.deepEqual(
    resolveUserAccessSyncPlan({
      linkedUid: 'uid_staff_3',
      actorUid: 'uid_admin_1',
      previousRole: 'staff',
      nextRole: 'staff',
      previousIsActive: true,
      nextIsActive: false,
    }),
    { syncMemberDoc: true, adminGrantAction: 'none' }
  );
});

test('evaluateStaffSchedulingStatus: separates unselected/other-session reminders from selected same-session conflicts', () => {
  const existingByDate = new Map([
    [
      '2026-11-25',
      [
        {
          openingId: 'op1',
          openingName: 'WinMart (Thảo Điền)',
          workDate: '2026-11-25',
          session: 'morning' as const,
        },
      ],
    ],
  ]);

  // 1. Unselected staff: never triggers red same-session conflict even when default is full_day,
  //    but preserves otherSchedules reminder below the staff name
  const unselected = evaluateStaffSchedulingStatus({
    isSelected: false,
    dateSequence: ['2026-11-25'],
    defaultSessions: ['full_day'],
    existingByDate,
  });
  assert.equal(unselected.sameSessionConflicts.length, 0);
  assert.equal(unselected.otherSchedules.length, 1);
  assert.equal(unselected.otherSchedules[0].session, 'morning');

  // 2. Selected staff assigned a DIFFERENT session (afternoon) on the same day:
  //    allowed with zero red conflicts, while retaining reminder of morning opening
  const distinctSession = evaluateStaffSchedulingStatus({
    isSelected: true,
    dateSequence: ['2026-11-25'],
    chosenSessionsByDate: { '2026-11-25': ['afternoon'] },
    defaultSessions: ['full_day'],
    existingByDate,
  });
  assert.equal(distinctSession.sameSessionConflicts.length, 0);
  assert.equal(distinctSession.otherSchedules.length, 1);

  // 3. Selected staff assigned an OVERLAPPING session (morning or full_day):
  //    reports red same-session conflict without duplicating in otherSchedules
  const overlapping = evaluateStaffSchedulingStatus({
    isSelected: true,
    dateSequence: ['2026-11-25'],
    chosenSessionsByDate: { '2026-11-25': ['morning'] },
    defaultSessions: ['full_day'],
    existingByDate,
  });
  assert.equal(overlapping.sameSessionConflicts.length, 1);
  assert.equal(overlapping.sameSessionConflicts[0].openingId, 'op1');
  assert.equal(overlapping.otherSchedules.length, 0);
});

test('collectSubmissionConflicts: permits multi-opening same-day non-overlapping shifts and flags only overlapping sessions', () => {
  const users = [makeUser('u1', 'Nguyễn Văn A')];
  const openings = [
    makeOpening({ id: 'op1', customerName: 'Khách A', locationName: 'Điểm A', status: 'active' }),
    makeOpening({ id: 'op2', customerName: 'Khách B', locationName: 'Điểm B', status: 'active' }),
    makeOpening({ id: 'op_cancelled', customerName: 'Khách C', locationName: 'Điểm C', status: 'cancelled' }),
  ];
  const allAssignments = [
    makeAssignment({ id: 'a1', openingId: 'op1', userId: 'u1', workDate: '2026-11-25', session: 'morning' }),
    makeAssignment({ id: 'a2', openingId: 'op_cancelled', userId: 'u1', workDate: '2026-11-25', session: 'afternoon' }),
  ];

  // Scheduling afternoon + evening on the same day at a new opening: NO conflict (cancelled op ignored, morning is distinct)
  const cleanConflicts = collectSubmissionConflicts({
    staffSchedule: [
      { userId: 'u1', workDate: '2026-11-25', session: 'afternoon' },
      { userId: 'u1', workDate: '2026-11-25', session: 'evening' },
    ],
    allOpenings: openings,
    allAssignments,
    users,
    excludeOpeningId: 'op2',
  });
  assert.equal(cleanConflicts.length, 0);

  // Scheduling morning at op2 when op1 already has morning -> triggers confirmation conflict
  const overlapConflicts = collectSubmissionConflicts({
    staffSchedule: [{ userId: 'u1', workDate: '2026-11-25', session: 'morning' }],
    allOpenings: openings,
    allAssignments,
    users,
    excludeOpeningId: 'op2',
  });
  assert.equal(overlapConflicts.length, 1);
  assert.equal(overlapConflicts[0].openingId, 'op1');
  assert.equal(overlapConflicts[0].chosenSession, 'morning');
  assert.equal(overlapConflicts[0].existingSession, 'morning');

  // Editing op1 itself must exclude op1's own assignments
  const selfEditConflicts = collectSubmissionConflicts({
    staffSchedule: [{ userId: 'u1', workDate: '2026-11-25', session: 'morning' }],
    allOpenings: openings,
    allAssignments,
    users,
    excludeOpeningId: 'op1',
  });
  assert.equal(selfEditConflicts.length, 0);
});

test('Background Push Notification Assets & SW Config: valid HCN logo, transparent badge, precache & userVisibleOnly fallback', () => {
  const publicDir = path.resolve(process.cwd(), 'public');
  const requiredPngs = ['pwa-192x192.png', 'pwa-512x512.png', 'apple-touch-icon.png', 'pwa-badge-96x96.png'];
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  for (const file of requiredPngs) {
    const filePath = path.join(publicDir, file);
    assert.equal(fs.existsSync(filePath), true, `Missing notification icon asset: public/${file}`);
    const bytes = fs.readFileSync(filePath);
    assert.ok(bytes.length > 500, `Icon asset public/${file} unexpectedly small (${bytes.length} bytes)`);
    assert.equal(
      bytes.subarray(0, 8).equals(pngMagic),
      true,
      `Icon asset public/${file} is not a valid PNG file`
    );
  }

  const viteConfig = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf8');
  assert.equal(viteConfig.includes('pwa-badge-96x96.png'), true, 'vite.config.ts must precache pwa-badge-96x96.png');
  assert.equal(viteConfig.includes('pwa-192x192.png'), true, 'vite.config.ts must precache pwa-192x192.png');

  const swSource = fs.readFileSync(path.resolve(process.cwd(), 'src/sw.ts'), 'utf8');
  assert.equal(swSource.includes('/pwa-192x192.png'), true, 'src/sw.ts must use /pwa-192x192.png icon');
  assert.equal(swSource.includes('/pwa-badge-96x96.png'), true, 'src/sw.ts must use /pwa-badge-96x96.png badge');
  assert.equal(/if\s*\(\s*!event\.data\s*\)\s*return\s*;/.test(swSource), false, 'src/sw.ts must always call showNotification even when event.data is empty');
});

test('App Semantic Versioning: package.json uses valid SemVer, Vite injects __APP_VERSION__, and bump helpers stay synced', () => {
  const pkgRaw = fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8');
  const pkg = JSON.parse(pkgRaw) as { version?: string };
  assert.equal(typeof pkg.version, 'string');
  const pkgVersion = String(pkg.version || '').trim();
  assert.equal(SEMVER_REGEX.test(pkgVersion), true, 'package.json version must be valid SemVer');
  assert.equal(FALLBACK_APP_VERSION, pkgVersion, 'FALLBACK_APP_VERSION must match package.json version');

  assert.equal(formatAppVersionTag(pkgVersion), `v${pkgVersion}`);
  assert.equal(formatAppVersionTag(`v${pkgVersion}`), `v${pkgVersion}`);
  assert.equal(formatAppVersionTag('invalid'), `v${pkgVersion}`);

  const parsedParts = parseSemVerParts(`v${pkgVersion}`);
  assert.ok(parsedParts !== null);
  assert.equal(parseSemVerParts('not-semver'), null);

  assert.equal(classifyReleaseImpact({}), 'none');
  assert.equal(classifyReleaseImpact({ bugFixOrOptimization: true }), 'patch');
  assert.equal(classifyReleaseImpact({ bugFixOrOptimization: true, newFeature: true }), 'minor');
  assert.equal(
    classifyReleaseImpact({ bugFixOrOptimization: true, newFeature: true, breakingArchitectureChange: true }),
    'major'
  );

  assert.equal(bumpSemVer('2.3.3', 'none'), '2.3.3');
  assert.equal(bumpSemVer('2.3.3', 'patch'), '2.3.4');
  assert.equal(bumpSemVer('2.3.3', 'minor'), '2.4.0');
  assert.equal(bumpSemVer('2.3.3', 'major'), '3.0.0');
  assert.throws(() => bumpSemVer('bad-version', 'patch'));

  assert.deepEqual(resolveNextAppVersion('2.3.0', { bugFixOrOptimization: true }), {
    level: 'patch',
    nextVersion: '2.3.1',
    tag: 'v2.3.1',
  });
  assert.deepEqual(resolveNextAppVersion('2.3.1', { newFeature: true }), {
    level: 'minor',
    nextVersion: '2.4.0',
    tag: 'v2.4.0',
  });

  const viteConfig = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf8');
  assert.equal(viteConfig.includes('__APP_VERSION__'), true, 'vite.config.ts must inject __APP_VERSION__');

  const policyPath = path.resolve(process.cwd(), 'VERSIONING.md');
  assert.equal(fs.existsSync(policyPath), true, 'VERSIONING.md policy must exist');
  const policyText = fs.readFileSync(policyPath, 'utf8');
  assert.equal(policyText.includes(pkgVersion), true, `VERSIONING.md must record current baseline ${pkgVersion}`);
});

test('collectDayOffConflicts: detects session-aware day-off overlaps and preserves reason', () => {
  const users = [makeUser('u1', 'Nguyễn Văn A'), makeUser('u2', 'Trần Thị B')];
  const dayOffs: StaffDayOff[] = [
    {
      id: 'off_u1_2026-11-25_morning',
      userId: 'u1',
      workDate: '2026-11-25',
      session: 'morning',
      reason: 'Khám sức khỏe định kỳ',
      createdByUserId: 'u1',
      createdAt: '2026-11-20T08:00:00Z',
      updatedAt: '2026-11-20T08:00:00Z',
    },
    {
      id: 'off_u2_2026-11-26_full_day',
      userId: 'u2',
      workDate: '2026-11-26',
      session: 'full_day',
      reason: 'Nghỉ phép năm',
      createdByUserId: 'usr_admin_1',
      createdAt: '2026-11-20T08:00:00Z',
      updatedAt: '2026-11-20T08:00:00Z',
    },
  ];

  // Different session (afternoon vs morning off) on same day -> allowed with 0 conflicts
  const clean = collectDayOffConflicts({
    staffSchedule: [{ userId: 'u1', workDate: '2026-11-25', session: 'afternoon' }],
    dayOffs,
    users,
  });
  assert.equal(clean.length, 0);

  // Overlapping sessions (u1 morning vs morning; u2 afternoon vs full_day) -> 2 conflicts with reasons
  const overlapping = collectDayOffConflicts({
    staffSchedule: [
      { userId: 'u1', workDate: '2026-11-25', session: 'morning' },
      { userId: 'u2', workDate: '2026-11-26', session: 'afternoon' },
      { userId: 'u1', workDate: '2026-11-27', session: 'full_day' }, // unrelated date
    ],
    dayOffs,
    users,
  });
  assert.equal(overlapping.length, 2);
  assert.equal(overlapping[0].userId, 'u1');
  assert.equal(overlapping[0].offSession, 'morning');
  assert.equal(overlapping[0].reason, 'Khám sức khỏe định kỳ');
  assert.equal(overlapping[1].userId, 'u2');
  assert.equal(overlapping[1].offSession, 'full_day');
  assert.equal(overlapping[1].reason, 'Nghỉ phép năm');
});

test('scopeSnapshotForRole: scopes openings, teammates, and day-offs for staff while preserving full view for managers', () => {
  const u1 = makeUser('u1', 'Nhân viên 1');
  const u2 = makeUser('u2', 'Đồng đội cùng điểm');
  const u3 = makeUser('u3', 'Nhân viên điểm khác');
  const opShared = makeOpening({ id: 'op1', locationName: 'Chi nhánh Q1' });
  const opOther = makeOpening({ id: 'op2', locationName: 'Chi nhánh Q7' });

  const assignments: Assignment[] = [
    makeAssignment({ id: 'a1', openingId: 'op1', userId: 'u1', workDate: '2026-11-20' }),
    makeAssignment({ id: 'a2', openingId: 'op1', userId: 'u2', workDate: '2026-11-20' }),
    makeAssignment({ id: 'a3', openingId: 'op2', userId: 'u3', workDate: '2026-11-20' }),
  ];

  const dayOffs: StaffDayOff[] = [
    {
      id: 'off1',
      userId: 'u1',
      workDate: '2026-11-22',
      session: 'full_day',
      reason: 'Nghỉ cá nhân',
      createdByUserId: 'u1',
      createdAt: '2026-11-20T00:00:00Z',
      updatedAt: '2026-11-20T00:00:00Z',
    },
    {
      id: 'off2',
      userId: 'u3',
      workDate: '2026-11-22',
      session: 'morning',
      reason: 'Việc riêng',
      createdByUserId: 'u3',
      createdAt: '2026-11-20T00:00:00Z',
      updatedAt: '2026-11-20T00:00:00Z',
    },
  ];

  const fullSnapshot = {
    users: [u1, u2, u3],
    openings: [opShared, opOther],
    assignments,
    notifications: [],
    dayOffs,
  };

  // Staff sees only op1, users u1 + u2 (teammate on op1), and own dayOff
  const staffScoped = scopeSnapshotForRole({
    snapshot: fullSnapshot,
    canManageSchedule: false,
    currentUserId: u1.id,
  });
  assert.deepEqual(
    staffScoped.openings.map((o) => o.id),
    ['op1']
  );
  assert.deepEqual(
    staffScoped.assignments.map((a) => a.id),
    ['a1', 'a2']
  );
  assert.deepEqual(
    staffScoped.users.map((u) => u.id),
    ['u1', 'u2']
  );
  assert.deepEqual(
    staffScoped.dayOffs.map((d) => d.id),
    ['off1']
  );

  // Staff with 0 assignments still keeps themselves in users list
  const zeroAssignScoped = scopeSnapshotForRole({
    snapshot: { ...fullSnapshot, assignments: [assignments[2]] },
    canManageSchedule: false,
    currentUserId: u1.id,
  });
  assert.equal(zeroAssignScoped.openings.length, 0);
  assert.deepEqual(
    zeroAssignScoped.users.map((u) => u.id),
    ['u1']
  );

  // Manager/Admin keeps full visibility
  const managerScoped = scopeSnapshotForRole({
    snapshot: fullSnapshot,
    canManageSchedule: true,
    currentUserId: u1.id,
  });
  assert.equal(managerScoped.openings.length, 2);
  assert.equal(managerScoped.users.length, 3);
  assert.equal(managerScoped.dayOffs.length, 2);
});

test('themePreference helpers: normalizes stored mode and resolves light/dark/system accurately', () => {
  assert.equal(normalizeThemePreference('light'), 'light');
  assert.equal(normalizeThemePreference('dark'), 'dark');
  assert.equal(normalizeThemePreference('system'), 'system');
  assert.equal(normalizeThemePreference('invalid-theme'), 'system');
  assert.equal(normalizeThemePreference(null), 'system');

  assert.equal(resolveEffectiveTheme('light', true), 'light');
  assert.equal(resolveEffectiveTheme('dark', false), 'dark');
  assert.equal(resolveEffectiveTheme('system', true), 'dark');
  assert.equal(resolveEffectiveTheme('system', false), 'light');
});

test('toggleDayOffSession: never produces empty selection and handles full_day vs individual shifts', () => {
  // Clicking already active full_day preserves ['full_day'] instead of returning []
  assert.deepEqual(toggleDayOffSession(['full_day'], 'full_day'), ['full_day']);
  // Switching from morning to full_day collapses to ['full_day']
  assert.deepEqual(toggleDayOffSession(['morning'], 'full_day'), ['full_day']);
  // Selecting an individual session replaces full_day cleanly
  assert.deepEqual(toggleDayOffSession(['full_day'], 'morning'), ['morning']);
  // Selecting another individual session preserves canonical order
  assert.deepEqual(toggleDayOffSession(['evening'], 'morning'), ['morning', 'evening']);
  // Unchecking the last individual session safely falls back to ['full_day']
  assert.deepEqual(toggleDayOffSession(['morning'], 'morning'), ['full_day']);
});

test('resolveDayOffTeamUids: restricts staffDayOffs teamUids to active admins/managers and owner only', () => {
  const profiles = [
    { id: 'usr_admin', role: 'admin' as const, isActive: true, linkedUid: 'uid_admin' },
    { id: 'usr_mgr', role: 'manager' as const, isActive: true, linkedUid: 'uid_mgr' },
    { id: 'usr_mgr_inactive', role: 'manager' as const, isActive: false, linkedUid: 'uid_mgr_old' },
    { id: 'usr_staff_1', role: 'staff' as const, isActive: true, linkedUid: 'uid_s1' },
    { id: 'usr_staff_2', role: 'staff' as const, isActive: true, linkedUid: 'uid_s2' },
  ];

  // Staff 1 creating own day-off: only admins, active managers, and uid_s1 (NEVER uid_s2 or inactive manager)
  const forStaff1 = resolveDayOffTeamUids({
    staffProfiles: profiles,
    targetUserId: 'usr_staff_1',
    actorUid: 'uid_s1',
  });
  assert.deepEqual(new Set(forStaff1), new Set(['uid_admin', 'uid_mgr', 'uid_s1']));
  assert.equal(forStaff1.includes('uid_s2'), false);
  assert.equal(forStaff1.includes('uid_mgr_old'), false);

  // Manager creating day-off on behalf of Staff 2: includes admin, manager, and Staff 2 only
  const forStaff2ByMgr = resolveDayOffTeamUids({
    staffProfiles: profiles,
    targetUserId: 'usr_staff_2',
    actorUid: 'uid_mgr',
  });
  assert.deepEqual(new Set(forStaff2ByMgr), new Set(['uid_admin', 'uid_mgr', 'uid_s2']));
  assert.equal(forStaff2ByMgr.includes('uid_s1'), false);
});

test('filterScheduleForDisplayAndExport: respects onlyMySchedule consistently across events, assignments, users, and conflicts', () => {
  const u1 = makeUser('u1', 'Tôi');
  const u2 = makeUser('u2', 'Đồng nghiệp');
  const op1 = makeOpening({ id: 'op1', customerName: 'WinMart Q1', status: 'active' });
  const op2 = makeOpening({ id: 'op2', customerName: 'Bách Hóa Xanh Q7', status: 'active' });
  const op3Cancelled = makeOpening({ id: 'op3', customerName: 'WinMart Q3', status: 'cancelled' });

  const assignments = [
    makeAssignment({ id: 'a1', openingId: 'op1', userId: 'u1', workDate: '2026-11-20', session: 'morning' }),
    makeAssignment({ id: 'a2', openingId: 'op1', userId: 'u2', workDate: '2026-11-20', session: 'morning' }),
    makeAssignment({ id: 'a3', openingId: 'op2', userId: 'u2', workDate: '2026-11-21', session: 'full_day' }),
    makeAssignment({ id: 'a4', openingId: 'op3', userId: 'u1', workDate: '2026-11-22', session: 'full_day' }),
  ];

  const conflicts = [
    {
      userId: 'u1',
      userName: 'Tôi',
      workDate: '2026-11-20',
      assignmentAId: 'a1',
      openingAId: 'op1',
      openingAName: 'WinMart Q1',
      sessionA: 'morning' as const,
      assignmentBId: 'a1b',
      openingBId: 'opX',
      openingBName: 'Khác',
      sessionB: 'morning' as const,
    },
    {
      userId: 'u2',
      userName: 'Đồng nghiệp',
      workDate: '2026-11-20',
      assignmentAId: 'a2',
      openingAId: 'op1',
      openingAName: 'WinMart Q1',
      sessionA: 'morning' as const,
      assignmentBId: 'a3',
      openingBId: 'op2',
      openingBName: 'BHX Q7',
      sessionB: 'full_day' as const,
    },
  ];

  // With onlyMySchedule = true and showCancelled = false: strictly op1, u1, a1, and u1's conflicts
  const myOnly = filterScheduleForDisplayAndExport({
    openings: [op1, op2, op3Cancelled],
    assignments,
    users: [u1, u2],
    conflicts,
    onlyMySchedule: true,
    showCancelled: false,
    searchQuery: '',
    currentUserId: 'u1',
  });

  assert.deepEqual(
    myOnly.filteredOpenings.map((o) => o.id),
    ['op1']
  );
  assert.deepEqual(
    myOnly.exportAssignments.map((a) => a.id),
    ['a1']
  );
  assert.deepEqual(
    myOnly.exportUsers.map((u) => u.id),
    ['u1']
  );
  assert.deepEqual(
    myOnly.scopedConflicts.map((c) => c.userId),
    ['u1']
  );
});

test('Day-off reason limit & push dispatch hardening: enforces 300-char alignment and staff recipient role guard', () => {
  const longReason = 'A'.repeat(350);
  assert.equal(clampString(longReason, 300).length, 300);

  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.equal(
    serverSrc.includes('filterScopedPushRecipients') && serverSrc.includes('fetchStaffDispatchProfiles'),
    true,
    'server.ts must enforce server-side store/kiosk/role scope on /api/push/dispatch'
  );
  assert.equal(
    serverSrc.includes("res.status(403)"),
    true,
    'server.ts must reject disallowed /api/push/dispatch requests with 403'
  );
});

test('planDayOffUpsert (P2-2): smart same-day session merging & in-place deduplication', () => {
  const existingDayOffs: StaffDayOff[] = [
    {
      id: 'off_m',
      userId: 'u1',
      workDate: '2026-11-25',
      session: 'morning',
      reason: 'Khám sáng',
      createdByUserId: 'u1',
      createdAt: '2026-11-20T00:00:00Z',
      updatedAt: '2026-11-20T00:00:00Z',
    },
    {
      id: 'off_a',
      userId: 'u1',
      workDate: '2026-11-25',
      session: 'afternoon',
      reason: 'Khám chiều',
      createdByUserId: 'u1',
      createdAt: '2026-11-20T00:00:00Z',
      updatedAt: '2026-11-20T00:00:00Z',
    },
    {
      id: 'off_full',
      userId: 'u1',
      workDate: '2026-11-26',
      session: 'full_day',
      reason: 'Nghỉ cả ngày cũ',
      createdByUserId: 'u1',
      createdAt: '2026-11-20T00:00:00Z',
      updatedAt: '2026-11-20T00:00:00Z',
    },
  ];

  let seq = 1;
  const gen = () => `off_gen_${seq++}`;

  // 1) Saving full_day on 2026-11-25 deletes both morning & afternoon partial entries
  const fullPlan = planDayOffUpsert({
    existingDayOffs,
    userId: 'u1',
    dates: ['2026-11-25'],
    sessions: ['full_day'],
    reason: 'Nghỉ phép nguyên ngày',
    generateId: gen,
  });
  assert.deepEqual(new Set(fullPlan.deleteIds), new Set(['off_m', 'off_a']));
  assert.deepEqual(fullPlan.mergedDates, ['2026-11-25']);
  assert.equal(fullPlan.operations.length, 1);
  assert.equal(fullPlan.operations[0].mode, 'create');
  assert.equal(fullPlan.operations[0].session, 'full_day');

  // 2) Saving morning on 2026-11-26 replaces existing full_day on that date
  const partialPlan = planDayOffUpsert({
    existingDayOffs,
    userId: 'u1',
    dates: ['2026-11-26'],
    sessions: ['morning'],
    reason: 'Chỉ nghỉ sáng',
    generateId: gen,
  });
  assert.deepEqual(partialPlan.deleteIds, ['off_full']);
  assert.deepEqual(partialPlan.mergedDates, ['2026-11-26']);
  assert.equal(partialPlan.operations.length, 1);
  assert.equal(partialPlan.operations[0].mode, 'create');
  assert.equal(partialPlan.operations[0].session, 'morning');

  // 3) Saving morning again on 2026-11-25 updates off_m in place instead of creating duplicate
  const updateInPlace = planDayOffUpsert({
    existingDayOffs,
    userId: 'u1',
    dates: ['2026-11-25'],
    sessions: ['morning'],
    reason: 'Cập nhật lý do sáng',
    generateId: gen,
  });
  assert.equal(updateInPlace.deleteIds.length, 0);
  assert.equal(updateInPlace.operations.length, 1);
  assert.equal(updateInPlace.operations[0].mode, 'update');
  assert.equal(updateInPlace.operations[0].id, 'off_m');
  assert.equal(updateInPlace.operations[0].reason, 'Cập nhật lý do sáng');
});

test('planDayOffSingleUpdate (P3-1): inline update deletes contradicting or duplicate same-day rows', () => {
  const existingDayOffs: StaffDayOff[] = [
    {
      id: 'off_target',
      userId: 'u1',
      workDate: '2026-11-25',
      session: 'morning',
      reason: 'Ban đầu',
      createdByUserId: 'u1',
      createdAt: '2026-11-20T00:00:00Z',
      updatedAt: '2026-11-20T00:00:00Z',
    },
    {
      id: 'off_other_partial',
      userId: 'u1',
      workDate: '2026-11-26',
      session: 'afternoon',
      reason: 'Chiều',
      createdByUserId: 'u1',
      createdAt: '2026-11-20T00:00:00Z',
      updatedAt: '2026-11-20T00:00:00Z',
    },
    {
      id: 'off_other_user',
      userId: 'u2',
      workDate: '2026-11-26',
      session: 'afternoon',
      reason: 'Người khác',
      createdByUserId: 'u2',
      createdAt: '2026-11-20T00:00:00Z',
      updatedAt: '2026-11-20T00:00:00Z',
    },
  ];

  // Move off_target to 2026-11-26 as full_day -> deletes off_other_partial for u1, leaves u2 untouched
  const plan = planDayOffSingleUpdate({
    existingDayOffs,
    targetId: 'off_target',
    nextWorkDate: '2026-11-26',
    nextSession: 'full_day',
    nextReason: 'Chuyển sang nghỉ cả ngày 26',
  });

  assert.equal(plan.targetId, 'off_target');
  assert.equal(plan.workDate, '2026-11-26');
  assert.equal(plan.session, 'full_day');
  assert.deepEqual(plan.deleteIds, ['off_other_partial']);
});

test('getUpcomingActiveAssignmentsForUser (P2-3): filters >= today, excludes cancelled, sorts chronologically', () => {
  const openings: OpeningEvent[] = [
    makeOpening({ id: 'op_active_1', customerName: 'WinMart Q1', locationName: 'Chi nhánh A', status: 'active' }),
    makeOpening({ id: 'op_active_2', customerName: 'BHX Q7', locationName: 'Chi nhánh B', status: 'active' }),
    makeOpening({ id: 'op_cancelled', customerName: 'Đã hủy', locationName: 'Chi nhánh C', status: 'cancelled' }),
  ];
  const assignments: Assignment[] = [
    makeAssignment({ id: 'a_past', openingId: 'op_active_1', userId: 'u1', workDate: '2026-11-19', session: 'full_day' }),
    makeAssignment({ id: 'a_later', openingId: 'op_active_2', userId: 'u1', workDate: '2026-11-25', session: 'afternoon' }),
    makeAssignment({ id: 'a_today', openingId: 'op_active_1', userId: 'u1', workDate: '2026-11-20', session: 'morning', confirmationStatus: 'confirmed' }),
    makeAssignment({ id: 'a_cancelled', openingId: 'op_cancelled', userId: 'u1', workDate: '2026-11-22', session: 'full_day' }),
    makeAssignment({ id: 'a_other_user', openingId: 'op_active_1', userId: 'u2', workDate: '2026-11-21', session: 'full_day' }),
  ];

  const upcoming = getUpcomingActiveAssignmentsForUser({
    userId: 'u1',
    openings,
    assignments,
    fromDateYMD: '2026-11-20',
  });

  assert.deepEqual(
    upcoming.map((item) => item.assignmentId),
    ['a_today', 'a_later']
  );
  assert.equal(upcoming[0].confirmationStatus, 'confirmed');
  assert.equal(upcoming[1].customerName, 'BHX Q7');
});

test('Theme cycling helpers (P3-2): cycles light -> dark -> system -> light with Vietnamese labels', () => {
  assert.equal(getNextThemePreference('light'), 'dark');
  assert.equal(getNextThemePreference('dark'), 'system');
  assert.equal(getNextThemePreference('system'), 'light');
  assert.equal(themePreferenceLabel('light'), 'Sáng');
  assert.equal(themePreferenceLabel('dark'), 'Tối');
  assert.equal(themePreferenceLabel('system'), 'Theo thiết bị');
});

test('verifyCronSecret (P1-2): fails closed when unset and verifies Bearer / x-cron-secret in constant time', () => {
  // Unset secret -> configured: false, authorized: false even if caller passes a header
  assert.deepEqual(
    verifyCronSecret({ authorization: 'Bearer anything' }, undefined),
    { configured: false, authorized: false }
  );
  assert.deepEqual(
    verifyCronSecret({ 'x-cron-secret': '   ' }, ''),
    { configured: false, authorized: false }
  );

  const secret = 'super-secure-cron-secret-2026';
  // Missing header
  assert.deepEqual(verifyCronSecret({}, secret), { configured: true, authorized: false });
  // Wrong secret
  assert.deepEqual(
    verifyCronSecret({ authorization: 'Bearer wrong-secret' }, secret),
    { configured: true, authorized: false }
  );
  // Valid Bearer header
  assert.deepEqual(
    verifyCronSecret({ authorization: `Bearer ${secret}` }, secret),
    { configured: true, authorized: true }
  );
  // Valid x-cron-secret header
  assert.equal(extractCronSecretFromHeaders({ 'x-cron-secret': ` ${secret} ` }), secret);
  assert.deepEqual(
    verifyCronSecret({ 'x-cron-secret': secret }, secret),
    { configured: true, authorized: true }
  );
});

test('RBAC & Cloud Reminder Hardening: firestore.rules & server.ts enforce manager visibility and fail-closed cron', () => {
  const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.equal(rulesSrc.includes('isManagerOrAdmin()'), true, 'firestore.rules must include isManagerOrAdmin() helper');
  assert.equal(rulesSrc.includes('match /reminderSchedules/{openingId}'), true, 'firestore.rules must guard reminderSchedules');
  assert.equal(rulesSrc.includes('match /sentReminders/{reminderKey}'), true, 'firestore.rules must guard sentReminders');

  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.equal(serverSrc.includes("app.get('/api/cron/reminders'"), true, 'server.ts must expose GET /api/cron/reminders');
  assert.equal(serverSrc.includes("app.post('/api/cron/reminders'"), true, 'server.ts must expose POST /api/cron/reminders');
  assert.equal(serverSrc.includes('res.status(503)'), true, 'server.ts must fail closed with 503 when CRON_SECRET is unset');
  assert.equal(serverSrc.includes('hydrateRemindersFromCloud'), true, 'server.ts must hydrate reminders from cloud Firestore');
});

test('Onboarding Tips (v2.5.0): role filtering, per-account device storage isolation, and UI anchor wiring', () => {
  assert.equal(resolveOnboardingRoleGroup({ canManageSchedule: false, canManageUsers: false }), 'staff');
  assert.equal(resolveOnboardingRoleGroup({ canManageSchedule: true, canManageUsers: false }), 'manager');
  assert.equal(resolveOnboardingRoleGroup({ canManageSchedule: true, canManageUsers: true }), 'admin');
  assert.equal(onboardingRoleLabel('staff'), 'Nhân viên');
  assert.equal(onboardingRoleLabel('manager'), 'Quản lý');
  assert.equal(onboardingRoleLabel('admin'), 'Quản trị viên');

  const staffSteps = buildOnboardingStepsForRole('staff');
  const managerSteps = buildOnboardingStepsForRole('manager');
  const adminSteps = buildOnboardingStepsForRole('admin');

  assert.equal(staffSteps.some((s) => s.id === 'create-opening'), false, 'staff must not see create-opening tip');
  assert.equal(staffSteps.some((s) => s.id === 'admin-users'), false, 'staff must not see admin-users tip');
  assert.equal(staffSteps.some((s) => s.id === 'notifications-replay'), true, 'staff must see replay tips step');

  assert.equal(managerSteps.some((s) => s.id === 'create-opening'), true, 'manager must see create-opening tip');
  assert.equal(managerSteps.some((s) => s.id === 'admin-users'), false, 'manager must not see admin-users tip');

  assert.equal(adminSteps.some((s) => s.id === 'create-opening'), true, 'admin must see create-opening tip');
  assert.equal(adminSteps.some((s) => s.id === 'admin-users'), true, 'admin must see admin-users tip');

  // Key isolation & non-collision with forbidden hcn_offline_* cache keys
  assert.equal(ONBOARDING_TIPS_STORAGE_PREFIX.startsWith('hcn_offline_'), false);
  const storeMap = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => storeMap.get(k) ?? null,
    setItem: (k: string, v: string) => {
      storeMap.set(k, v);
    },
    removeItem: (k: string) => {
      storeMap.delete(k);
    },
  };

  assert.equal(hasSeenOnboardingTips('uid_new_1', mockStorage), false);
  assert.equal(hasSeenOnboardingTips('uid_new_2', mockStorage), false);

  markOnboardingTipsSeen('uid_new_1', mockStorage, '2026-11-23T08:15:00Z');
  assert.equal(hasSeenOnboardingTips('uid_new_1', mockStorage), true);
  assert.equal(getOnboardingTipsSeenAt('uid_new_1', mockStorage), '2026-11-23T08:15:00Z');
  // Another user logging into the same device must still automatically see tips
  assert.equal(hasSeenOnboardingTips('uid_new_2', mockStorage), false);
  assert.equal(getOnboardingStorageKey('uid_new_1') !== getOnboardingStorageKey('uid_new_2'), true);

  clearOnboardingTipsSeen('uid_new_1', mockStorage);
  assert.equal(hasSeenOnboardingTips('uid_new_1', mockStorage), false);

  // Legacy v1 records must re-trigger auto-open once after ONBOARDING_TIPS_VERSION >= 2 bump
  assert.equal(ONBOARDING_TIPS_VERSION >= 2, true);
  mockStorage.setItem(getOnboardingStorageKey('uid_legacy_str'), '1');
  assert.equal(readOnboardingRecord('uid_legacy_str', mockStorage)?.version, 1);
  assert.equal(hasSeenOnboardingTips('uid_legacy_str', mockStorage), false);
  mockStorage.setItem(
    getOnboardingStorageKey('uid_legacy_v1'),
    JSON.stringify({ seen: true, version: 1, seenAt: '2026-11-23T08:15:00Z' })
  );
  assert.equal(hasSeenOnboardingTips('uid_legacy_v1', mockStorage), false);
  markOnboardingTipsSeen('uid_legacy_v1', mockStorage, '2026-12-08T09:00:00Z');
  assert.equal(hasSeenOnboardingTips('uid_legacy_v1', mockStorage), true);

  // Verify every step targetId maps to a data-tour attribute in the UI components
  const uiSources = [
    fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8'),
    fs.readFileSync(path.resolve(process.cwd(), 'src/components/FloatingBottomDock.tsx'), 'utf8'),
    fs.readFileSync(path.resolve(process.cwd(), 'src/components/GanttTimelineView.tsx'), 'utf8'),
    fs.readFileSync(path.resolve(process.cwd(), 'src/components/NotificationsView.tsx'), 'utf8'),
  ].join('\n');

  for (const step of adminSteps) {
    assert.equal(
      uiSources.includes(`"${step.targetId}"`) ||
        uiSources.includes(`'${step.targetId}'`) ||
        uiSources.includes('`nav-${item.id}`'),
      true,
      `Missing UI data-tour anchor for onboarding step targetId="${step.targetId}"`
    );
  }
});

test('Discrete Opening Date Selection (v2.6.0): effective-date extraction, contiguous run grouping, formatting & scoped form wiring', () => {
  // 1. sortUniqueDates cleans duplicates/invalid strings and sorts chronologically
  assert.deepEqual(
    sortUniqueDates(['2026-11-28', '2026-11-24', '2026-11-24', 'bad-date', '2026-11-25']),
    ['2026-11-24', '2026-11-25', '2026-11-28']
  );

  // 2. getOpeningEffectiveDates strictly uses assigned workDates (never interpolating gap days 26 & 27)
  const op = makeOpening({
    id: 'op_discrete',
    startDate: '2026-11-24',
    endDate: '2026-11-28',
  });
  const opAssignments: Assignment[] = [
    makeAssignment({ id: 'a1', openingId: 'op_discrete', userId: 'u1', workDate: '2026-11-24', session: 'morning' }),
    makeAssignment({ id: 'a2', openingId: 'op_discrete', userId: 'u2', workDate: '2026-11-25', session: 'full_day' }),
    makeAssignment({ id: 'a3', openingId: 'op_discrete', userId: 'u1', workDate: '2026-11-28', session: 'afternoon' }),
    makeAssignment({ id: 'a_other', openingId: 'op_other', userId: 'u1', workDate: '2026-11-26', session: 'full_day' }),
  ];

  const effective = getOpeningEffectiveDates(op, opAssignments);
  assert.deepEqual(effective, ['2026-11-24', '2026-11-25', '2026-11-28']);
  assert.equal(effective.includes('2026-11-26'), false);
  assert.equal(effective.includes('2026-11-27'), false);

  // Fallback to [opening.startDate] when an opening has zero assignments
  assert.deepEqual(getOpeningEffectiveDates(op, []), ['2026-11-24']);

  // 3. groupContiguousDateRuns & formatDateRunsSummary handle contiguous, non-contiguous & month-crossing runs
  assert.deepEqual(groupContiguousDateRuns(effective), [
    ['2026-11-24', '2026-11-25'],
    ['2026-11-28'],
  ]);
  assert.equal(formatDateRunsSummary(effective, false), '24/11/2026–25/11/2026, 28/11/2026');
  assert.equal(formatDateRunsSummary(effective, true), '24/11/2026 → 25/11/2026, 28/11/2026');
  assert.equal(formatDateRunsSummary(['2026-11-30', '2026-12-01', '2026-12-05'], false), '30/11/2026–01/12/2026, 05/12/2026');
  assert.equal(formatDateRunsSummary(['2026-11-24'], true), '24/11/2026');

  // 4. Verify OpeningFormDrawer uses MultiDateSelectInput (no DateRangeInput or enumerateDates),
  //    while DayOffDrawer preserves DateRangeInput per scoped product requirement.
  const openingFormSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/OpeningFormDrawer.tsx'), 'utf8');
  assert.equal(openingFormSrc.includes('MultiDateSelectInput'), true, 'OpeningFormDrawer must use MultiDateSelectInput');
  assert.equal(openingFormSrc.includes('DateRangeInput'), false, 'OpeningFormDrawer must not use DateRangeInput');
  assert.equal(openingFormSrc.includes('enumerateDates'), false, 'OpeningFormDrawer must not interpolate gap dates with enumerateDates');

  const dayOffDrawerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/DayOffDrawer.tsx'), 'utf8');
  assert.equal(dayOffDrawerSrc.includes('DateRangeInput'), true, 'DayOffDrawer must retain DateRangeInput');
});

test('Map Availability Filter (v2.6.1): hides completely past & cancelled openings, keeps today/upcoming/spanning openings sorted chronologically', () => {
  const today = '2026-11-24';
  const opPast = makeOpening({
    id: 'op_past',
    locationName: 'Điểm Đã Qua',
    startDate: '2026-11-20',
    endDate: '2026-11-23',
    status: 'active',
  });
  const opCancelled = makeOpening({
    id: 'op_cancelled',
    locationName: 'Điểm Đã Hủy',
    startDate: '2026-11-26',
    endDate: '2026-11-26',
    status: 'cancelled',
  });
  const opSpanning = makeOpening({
    id: 'op_spanning',
    locationName: 'Điểm Đa Ngày Rời',
    startDate: '2026-11-21',
    endDate: '2026-11-27',
    status: 'active',
  });
  const opToday = makeOpening({
    id: 'op_today',
    locationName: 'Điểm Hôm Nay',
    startDate: '2026-11-24',
    endDate: '2026-11-24',
    status: 'active',
  });
  const opFuture = makeOpening({
    id: 'op_future',
    locationName: 'Điểm Tương Lai',
    startDate: '2026-11-29',
    endDate: '2026-11-29',
    status: 'active',
  });

  const assignments: Assignment[] = [
    makeAssignment({ id: 'a_past', openingId: 'op_past', userId: 'u1', workDate: '2026-11-23', session: 'full_day' }),
    makeAssignment({ id: 'a_cancel', openingId: 'op_cancelled', userId: 'u1', workDate: '2026-11-26', session: 'full_day' }),
    // opSpanning has past day (21/11) and future day (27/11) -> MUST stay visible on Map with full date summary
    makeAssignment({ id: 'a_span_1', openingId: 'op_spanning', userId: 'u1', workDate: '2026-11-21', session: 'morning' }),
    makeAssignment({ id: 'a_span_2', openingId: 'op_spanning', userId: 'u1', workDate: '2026-11-27', session: 'full_day' }),
    makeAssignment({ id: 'a_today', openingId: 'op_today', userId: 'u1', workDate: '2026-11-24', session: 'full_day' }),
    makeAssignment({ id: 'a_future', openingId: 'op_future', userId: 'u1', workDate: '2026-11-29', session: 'afternoon' }),
  ];

  assert.equal(isOpeningAvailableOnOrAfter(opPast, assignments, today), false);
  assert.equal(isOpeningAvailableOnOrAfter(opCancelled, assignments, today), false);
  assert.equal(isOpeningAvailableOnOrAfter(opSpanning, assignments, today), true);
  assert.equal(isOpeningAvailableOnOrAfter(opToday, assignments, today), true);

  const { availableOpenings, hiddenPastCount } = filterAvailableMapOpenings(
    [opFuture, opPast, opCancelled, opSpanning, opToday],
    assignments,
    today
  );

  // Ordered by nearest upcoming date: today (24/11) -> spanning (27/11) -> future (29/11)
  assert.deepEqual(
    availableOpenings.map((o) => o.id),
    ['op_today', 'op_spanning', 'op_future']
  );
  // Only active past opening counts as hiddenPastCount (cancelled excluded)
  assert.equal(hiddenPastCount, 1);
  // Full scheduled dates (both 21/11 and 27/11) remain formatted for op_spanning
  assert.equal(
    formatDateRunsSummary(getOpeningEffectiveDates(opSpanning, assignments), false),
    '21/11/2026, 27/11/2026'
  );

  const mapViewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LocationMapView.tsx'), 'utf8');
  assert.equal(mapViewSrc.includes('filterAvailableMapOpenings'), true, 'LocationMapView must use filterAvailableMapOpenings');
});

test('Map Marker Clustering & Spiderfy (v2.7.0): separates selected pin, clusters dense points, and spiderfies co-located points', () => {
  // 1. Web Mercator round-trip precision
  const projected = projectLatLngToWorldPx(10.776889, 106.700806, 15);
  const roundTrip = unprojectWorldPxToLatLng(projected.x, projected.y, 15);
  assert.ok(Math.abs(roundTrip.lat - 10.776889) < 1e-8);
  assert.ok(Math.abs(roundTrip.lng - 106.700806) < 1e-8);

  const samplePoints = [
    // Selected point sits right next to p2 & p3 in District 1, HCMC -> must remain unclustered!
    { id: 'p_selected', indexNumber: 1, label: 'Điểm Đang Chọn', lat: 10.7768, lng: 106.7008 },
    // Two nearby points ~300m apart -> cluster at zoom 11 (zoom-to-split), separate at zoom 17
    { id: 'p2', indexNumber: 2, label: 'Điểm Q1 A', lat: 10.7775, lng: 106.7015 },
    { id: 'p3', indexNumber: 3, label: 'Điểm Q1 B', lat: 10.7795, lng: 106.7035 },
    // Far isolated point (Hanoi)
    { id: 'p_hanoi', indexNumber: 4, label: 'Điểm Hà Nội', lat: 21.0285, lng: 105.8542 },
  ];

  // At city overview zoom 12: p_selected stays separate, p2 + p3 cluster together (zoom-to-split), p_hanoi is single
  const cityLayout = clusterMapPoints({
    points: samplePoints,
    selectedId: 'p_selected',
    zoom: 12,
    clusterRadiusPx: 54,
  });
  assert.equal(cityLayout.selectedPoint?.id, 'p_selected');
  assert.deepEqual(
    cityLayout.singlePoints.map((p) => p.id),
    ['p_hanoi']
  );
  assert.equal(cityLayout.clusters.length, 1);
  assert.deepEqual(
    cityLayout.clusters[0].members.map((m) => m.id),
    ['p2', 'p3']
  );
  assert.equal(cityLayout.clusters[0].shouldSpiderfyOnClick, false);

  // At zoomed-in street level zoom 17: p2 and p3 split apart into separate single points
  const streetLayout = clusterMapPoints({
    points: samplePoints,
    selectedId: 'p_selected',
    zoom: 17,
    clusterRadiusPx: 54,
  });
  assert.equal(streetLayout.selectedPoint?.id, 'p_selected');
  assert.equal(streetLayout.clusters.length, 0);
  assert.equal(streetLayout.singlePoints.length, 3);

  // Co-located points (same mall / identical coordinates) -> trigger spiderfy even at lower/mid zoom
  const colocated = [
    { id: 'c1', indexNumber: 1, label: 'Kiosk A', lat: 10.7768, lng: 106.7008 },
    { id: 'c2', indexNumber: 2, label: 'Kiosk B', lat: 10.77682, lng: 106.70082 },
    { id: 'c3', indexNumber: 3, label: 'Kiosk C', lat: 10.77681, lng: 106.70081 },
  ];
  const colocatedLayout = clusterMapPoints({
    points: colocated,
    selectedId: null,
    zoom: 15,
    clusterRadiusPx: 54,
  });
  assert.equal(colocatedLayout.clusters.length, 1);
  assert.equal(colocatedLayout.clusters[0].shouldSpiderfyOnClick, true);

  // Spiderfy produces distinct screen-separated coordinates around cluster center
  const spiderPositions = computeSpiderfyPositions({
    centerLat: colocatedLayout.clusters[0].centerLat,
    centerLng: colocatedLayout.clusters[0].centerLng,
    members: colocatedLayout.clusters[0].members,
    zoom: 17,
  });
  assert.equal(spiderPositions.length, 3);
  const pxCoords = spiderPositions.map((s) => projectLatLngToWorldPx(s.lat, s.lng, 17));
  for (let i = 0; i < pxCoords.length; i++) {
    for (let j = i + 1; j < pxCoords.length; j++) {
      const distPx = Math.hypot(pxCoords[i].x - pxCoords[j].x, pxCoords[i].y - pxCoords[j].y);
      assert.ok(distPx >= 40, `Spiderfied markers must remain well-separated (${distPx.toFixed(1)}px)`);
    }
  }

  const mapViewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LocationMapView.tsx'), 'utf8');
  assert.equal(mapViewSrc.includes('clusterMapPoints'), true);
  assert.equal(mapViewSrc.includes('computeSpiderfyPositions'), true);
});

test('buildReminderSchedulePayload (v2.8.0): excludes busy staff per date without dropping non-busy dates or creator fallback', () => {
  const op1: OpeningEvent = {
    id: 'op_1',
    customerName: 'A',
    locationName: 'Store 1',
    address: '123 Lê Lợi',
    lat: null,
    lng: null,
    mapsUrl: '',
    startDate: '2026-12-01',
    endDate: '2026-12-02',
    notes: '',
    status: 'active',
    createdBy: 'usr_mgr',
    createdAt: '2026-11-20T00:00:00Z',
    updatedAt: '2026-11-20T00:00:00Z',
  };
  const opCancelled: OpeningEvent = { ...op1, id: 'op_cancelled', status: 'cancelled' };
  const opUnassigned: OpeningEvent = { ...op1, id: 'op_unassigned', startDate: '2026-12-03', endDate: '2026-12-03' };

  const assignments: Assignment[] = [
    {
      id: 'a1',
      openingId: 'op_1',
      userId: 'u1',
      workDate: '2026-12-01',
      session: 'morning',
      confirmationStatus: 'busy',
      busyNote: 'Bận sáng 1/12',
      updatedAt: '2026-11-20T00:00:00Z',
    },
    {
      id: 'a2',
      openingId: 'op_1',
      userId: 'u1',
      workDate: '2026-12-02',
      session: 'morning',
      confirmationStatus: 'confirmed',
      busyNote: '',
      updatedAt: '2026-11-20T00:00:00Z',
    },
    {
      id: 'a3',
      openingId: 'op_1',
      userId: 'u2',
      workDate: '2026-12-01',
      session: 'afternoon',
      confirmationStatus: 'busy',
      busyNote: 'Bận chiều 1/12',
      updatedAt: '2026-11-20T00:00:00Z',
    },
  ];

  const payload = buildReminderSchedulePayload([op1, opCancelled, opUnassigned], assignments);
  assert.deepEqual(payload.map((p) => p.id), ['op_1', 'op_unassigned']);

  const r1 = payload.find((p) => p.id === 'op_1')!;
  // Both u1 & u2 are busy on 2026-12-01 -> explicit empty array [] (creator usr_mgr is added on startDate since unassigned on startDate)
  assert.deepEqual(r1.perDateStaff['2026-12-01'], ['usr_mgr']);
  assert.deepEqual(r1.perDateStaff['2026-12-02'], ['u1']);
  assert.deepEqual(r1.recipientStaffIds, ['u1', 'usr_mgr']);

  // If creator IS assigned on startDate and marked busy, all-busy date must become []
  const creatorBusyPayload = buildReminderSchedulePayload(
    [{ ...op1, id: 'op_all_busy' }],
    [
      {
        id: 'ab1',
        openingId: 'op_all_busy',
        userId: 'usr_mgr',
        workDate: '2026-12-01',
        session: 'full_day',
        confirmationStatus: 'busy',
        busyNote: 'Nghỉ',
        updatedAt: '2026-11-20T00:00:00Z',
      },
    ]
  );
  assert.deepEqual(creatorBusyPayload[0].perDateStaff['2026-12-01'], []);
  assert.deepEqual(creatorBusyPayload[0].recipientStaffIds, []);

  // Unassigned opening keeps createdBy on startDate
  const rUnassigned = payload.find((p) => p.id === 'op_unassigned')!;
  assert.deepEqual(rUnassigned.perDateStaff['2026-12-03'], ['usr_mgr']);
  assert.deepEqual(rUnassigned.recipientStaffIds, ['usr_mgr']);
});

test('resolveAssignmentsToRespond (v2.8.0): supports selective workDates / assignmentIds and normalizes busyNote', () => {
  const myAsgs: Assignment[] = [
    {
      id: 'a_d1',
      openingId: 'op1',
      userId: 'u1',
      workDate: '2026-12-01',
      session: 'morning',
      confirmationStatus: 'pending',
      busyNote: '',
      updatedAt: '2026-11-20T00:00:00Z',
    },
    {
      id: 'a_d2',
      openingId: 'op1',
      userId: 'u1',
      workDate: '2026-12-02',
      session: 'afternoon',
      confirmationStatus: 'confirmed',
      busyNote: '',
      updatedAt: '2026-11-20T00:00:00Z',
    },
  ];

  // Selective by workDates
  const longReason = 'x'.repeat(600);
  const byDate = resolveAssignmentsToRespond(myAsgs, 'busy', `  ${longReason}  `, {
    workDates: ['2026-12-01'],
  });
  assert.deepEqual(byDate.targets.map((t) => t.id), ['a_d1']);
  assert.deepEqual(byDate.affectedDates, ['2026-12-01']);
  assert.equal(byDate.nextBusyNote.length, 500);

  // Selective by assignmentIds clearing busyNote on confirmed
  const byId = resolveAssignmentsToRespond(myAsgs, 'confirmed', 'ignored note', {
    assignmentIds: ['a_d2'],
  });
  assert.deepEqual(byId.targets.map((t) => t.id), ['a_d2']);
  assert.deepEqual(byId.affectedDates, ['2026-12-02']);
  assert.equal(byId.nextBusyNote, '');

  // Full-event quick response when no options provided
  const all = resolveAssignmentsToRespond(myAsgs, 'confirmed', '');
  assert.equal(all.targets.length, 2);
  assert.deepEqual(all.affectedDates, ['2026-12-01', '2026-12-02']);
});

test('filterScheduleForDisplayAndExport (v2.8.0): search query filters openings, users, assignments, and conflicts consistently', () => {
  const u1 = makeUser('u1', 'Nguyễn Văn An');
  const u2 = makeUser('u2', 'Trần Thị Bình');
  const op1: OpeningEvent = {
    id: 'op_saigon',
    customerName: 'Khách A',
    locationName: 'Chi nhánh Quận 1',
    address: '10 Nguyễn Huệ',
    lat: null,
    lng: null,
    mapsUrl: '',
    startDate: '2026-12-01',
    endDate: '2026-12-01',
    notes: '',
    status: 'active',
    createdBy: 'usr_admin',
    createdAt: '2026-11-20T00:00:00Z',
    updatedAt: '2026-11-20T00:00:00Z',
  };
  const op2: OpeningEvent = {
    ...op1,
    id: 'op_hanoi',
    customerName: 'Khách B',
    locationName: 'Chi nhánh Hoàn Kiếm',
    address: '20 Tràng Tiền',
  };
  const asgs: Assignment[] = [
    {
      id: 'a1',
      openingId: 'op_saigon',
      userId: 'u1',
      workDate: '2026-12-01',
      session: 'morning',
      confirmationStatus: 'confirmed',
      busyNote: '',
      updatedAt: '2026-11-20T00:00:00Z',
    },
    {
      id: 'a2',
      openingId: 'op_hanoi',
      userId: 'u2',
      workDate: '2026-12-01',
      session: 'morning',
      confirmationStatus: 'confirmed',
      busyNote: '',
      updatedAt: '2026-11-20T00:00:00Z',
    },
  ];
  const conflicts = [
    {
      userId: 'u1',
      userName: 'Nguyễn Văn An',
      workDate: '2026-12-01',
      assignmentAId: 'a1',
      assignmentBId: 'a_other',
      openingAId: 'op_saigon',
      openingAName: 'Chi nhánh Quận 1',
      sessionA: 'morning' as const,
      openingBId: 'op_other',
      openingBName: 'Khác',
      sessionB: 'morning' as const,
    },
  ];

  // Searching a staff name matches their opening & scopes users/assignments/conflicts
  const byUser = filterScheduleForDisplayAndExport({
    openings: [op1, op2],
    assignments: asgs,
    users: [u1, u2],
    conflicts,
    onlyMySchedule: false,
    currentUserId: 'usr_admin',
    showCancelled: false,
    searchQuery: 'Nguyễn Văn An',
  });
  assert.deepEqual(byUser.filteredOpenings.map((o) => o.id), ['op_saigon']);
  assert.deepEqual(byUser.exportUsers.map((u) => u.id), ['u1']);
  assert.deepEqual(byUser.exportAssignments.map((a) => a.id), ['a1']);
  assert.equal(byUser.scopedConflicts.length, 1);

  // Searching store/address includes assigned staff on that opening
  const byStore = filterScheduleForDisplayAndExport({
    openings: [op1, op2],
    assignments: asgs,
    users: [u1, u2],
    conflicts,
    onlyMySchedule: false,
    currentUserId: 'usr_admin',
    showCancelled: false,
    searchQuery: 'Tràng Tiền',
  });
  assert.deepEqual(byStore.filteredOpenings.map((o) => o.id), ['op_hanoi']);
  assert.deepEqual(byStore.exportUsers.map((u) => u.id), ['u2']);
  assert.equal(byStore.scopedConflicts.length, 0);
});

test('v2.8.0 Regression Guards: 18:00 reminder leak fix, Firestore rules & chunking, restore preview, and sticky notifications', () => {
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.equal(serverSrc.includes('hasExplicitTomorrow'), true, 'server.ts must check hasExplicitTomorrow to avoid fallbackStaff leak when all staff are busy');

  const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.equal(rulesSrc.includes("'cancelled'") && rulesSrc.includes("'active'"), true, 'firestore.rules must validate active/cancelled transitions');
  assert.equal(rulesSrc.includes('memberStaffId'), true, 'firestore.rules must guard memberStaffId claims and cleanup');

  const syncSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useRealtimeSync.ts'), 'utf8');
  assert.equal(syncSrc.includes('commitInChunks'), true, 'useRealtimeSync must chunk Firestore writes under batch limit');
  assert.equal(syncSrc.includes('restoreOpening'), true, 'useRealtimeSync must export restoreOpening');

  const drawerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/OpeningDetailDrawer.tsx'), 'utf8');
  assert.equal(drawerSrc.includes('Khôi phục lịch'), true, 'OpeningDetailDrawer must support restoring cancelled openings');
  assert.equal(drawerSrc.includes('collectSubmissionConflicts') && drawerSrc.includes('collectDayOffConflicts'), true, 'OpeningDetailDrawer must preview conflicts before restoring');

  const notifSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/NotificationsView.tsx'), 'utf8');
  assert.equal(notifSrc.includes('Đánh dấu đã đọc'), true, 'NotificationsView must use explicit Đánh dấu đã đọc button instead of auto-marking on card click');
});

test('computeVirtualWindow (v2.8.1): slices variable-height rows cleanly with exact spacer heights and overscan', () => {
  const empty = computeVirtualWindow({ rowHeights: [], scrollTop: 0, viewportHeight: 400 });
  assert.deepEqual(
    { start: empty.startIndex, end: empty.endIndex, top: empty.topSpacerPx, bot: empty.bottomSpacerPx, total: empty.totalHeight },
    { start: 0, end: -1, top: 0, bot: 0, total: 0 }
  );

  // 100 rows alternating 48px and 96px (total = 50 * 48 + 50 * 96 = 7200px)
  const heights = Array.from({ length: 100 }, (_, i) => (i % 2 === 0 ? 48 : 96));
  const mid = computeVirtualWindow({
    rowHeights: heights,
    scrollTop: 1440, // row 20 starts at 1440px (10*48 + 10*96)
    viewportHeight: 300,
    overscan: 3,
  });
  assert.equal(mid.totalHeight, 7200);
  // Raw visible range around rows 20..24; with overscan 3 -> starts at 17
  assert.equal(mid.startIndex, 17);
  assert.ok(mid.endIndex >= 24 && mid.endIndex <= 28);
  const renderedHeight = heights
    .slice(mid.startIndex, mid.endIndex + 1)
    .reduce((sum, h) => sum + h, 0);
  assert.equal(mid.topSpacerPx + renderedHeight + mid.bottomSpacerPx, mid.totalHeight);

  // Clamping scrollTop beyond bottom still covers final row with 0 bottom spacer
  const bottom = computeVirtualWindow({
    rowHeights: heights,
    scrollTop: 99999,
    viewportHeight: 300,
    overscan: 2,
  });
  assert.equal(bottom.endIndex, 99);
  assert.equal(bottom.bottomSpacerPx, 0);
});

test('computeScheduleOverviewStats (v2.8.1): counts unfinished/ongoing openings with all their shifts & conflicts while excluding finished/cancelled ones', () => {
  const refToday = '2026-11-24';
  const base: Omit<OpeningEvent, 'id' | 'startDate' | 'endDate' | 'status'> = {
    customerName: 'Khách',
    locationName: 'Store',
    address: 'HCM',
    lat: null,
    lng: null,
    mapsUrl: '',
    notes: '',
    createdBy: 'usr_mgr',
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
  };

  // 1. Completely finished opening (20/11 - 22/11) -> excluded
  const opPast: OpeningEvent = { ...base, id: 'op_past', startDate: '2026-11-20', endDate: '2026-11-22', status: 'active' };
  // 2. Ongoing unfinished opening (21/11 - 26/11) -> included WITH ALL shifts (including 21/11!)
  const opOngoing: OpeningEvent = { ...base, id: 'op_ongoing', startDate: '2026-11-21', endDate: '2026-11-26', status: 'active' };
  // 3. Future unassigned opening (28/11 - 29/11) -> included
  const opFuture: OpeningEvent = { ...base, id: 'op_future', startDate: '2026-11-28', endDate: '2026-11-29', status: 'active' };
  // 4. Cancelled upcoming opening -> excluded
  const opCancelled: OpeningEvent = { ...base, id: 'op_cancel', startDate: '2026-11-27', endDate: '2026-11-28', status: 'cancelled' };

  const asgs: Assignment[] = [
    // Past opening shifts
    { id: 'ap1', openingId: 'op_past', userId: 'u1', workDate: '2026-11-21', session: 'morning', confirmationStatus: 'pending', busyNote: '', updatedAt: '' },
    { id: 'ap2', openingId: 'op_past', userId: 'u2', workDate: '2026-11-22', session: 'afternoon', confirmationStatus: 'busy', busyNote: 'Nghỉ', updatedAt: '' },
    // Ongoing opening shifts (21/11 pending + 26/11 busy) -> BOTH counted because op_ongoing is unfinished!
    { id: 'ao1', openingId: 'op_ongoing', userId: 'u1', workDate: '2026-11-21', session: 'morning', confirmationStatus: 'pending', busyNote: '', updatedAt: '' },
    { id: 'ao2', openingId: 'op_ongoing', userId: 'u2', workDate: '2026-11-26', session: 'full_day', confirmationStatus: 'busy', busyNote: 'Bận', updatedAt: '' },
    // Cancelled opening shift
    { id: 'ac1', openingId: 'op_cancel', userId: 'u1', workDate: '2026-11-27', session: 'morning', confirmationStatus: 'pending', busyNote: '', updatedAt: '' },
  ];

  const conflicts = [
    // Past-only conflict (both openings finished) -> hidden
    {
      userId: 'u1',
      userName: 'U1',
      workDate: '2026-11-20',
      assignmentAId: 'ap1',
      assignmentBId: 'ap_other',
      openingAId: 'op_past',
      openingAName: 'Past',
      sessionA: 'morning' as const,
      openingBId: 'op_past_2',
      openingBName: 'Past 2',
      sessionB: 'morning' as const,
    },
    // Conflict involving op_ongoing on 21/11 -> kept because op_ongoing is unfinished!
    {
      userId: 'u1',
      userName: 'U1',
      workDate: '2026-11-21',
      assignmentAId: 'ao1',
      assignmentBId: 'ap1',
      openingAId: 'op_ongoing',
      openingAName: 'Ongoing',
      sessionA: 'morning' as const,
      openingBId: 'op_past',
      openingBName: 'Past',
      sessionB: 'morning' as const,
    },
  ];

  assert.equal(isOpeningUnfinishedOnOrAfter(opPast, asgs, refToday), false);
  assert.equal(isOpeningUnfinishedOnOrAfter(opOngoing, asgs, refToday), true);
  assert.equal(isOpeningUnfinishedOnOrAfter(opFuture, asgs, refToday), true);
  assert.equal(isOpeningUnfinishedOnOrAfter(opCancelled, asgs, refToday), false);

  const stats = computeScheduleOverviewStats({
    openings: [opPast, opOngoing, opFuture, opCancelled],
    assignments: asgs,
    conflicts,
    referenceYMD: refToday,
  });

  assert.equal(stats.activeOps, 2); // op_ongoing + op_future
  assert.equal(stats.pendingConfirmations, 1); // ao1 (21/11 of ongoing)
  assert.equal(stats.busyCount, 1); // ao2 (26/11 of ongoing)
  assert.equal(stats.conflictCount, 1); // only conflict involving op_ongoing
  assert.deepEqual(stats.visibleConflicts.map((c) => c.workDate), ['2026-11-21']);
});

test('v2.8.1 UI & Component Wiring: Gantt/Event virtualization and Map label update', () => {
  const ganttSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GanttTimelineView.tsx'), 'utf8');
  assert.equal(ganttSrc.includes('computeVirtualWindow'), true, 'GanttTimelineView must virtualize rows with computeVirtualWindow');
  assert.equal(ganttSrc.includes('computeScheduleOverviewStats'), true, 'GanttTimelineView must compute stats via computeScheduleOverviewStats');
  assert.equal(ganttSrc.includes('visibleBannerConflicts'), true, 'GanttTimelineView conflict banner must sync with unfinished stats');

  const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LocationMapView.tsx'), 'utf8');
  assert.equal(mapSrc.includes('Các điểm khai trương ({availableOpenings.length})'), true, 'LocationMapView must display "Các điểm khai trương" header');
  assert.equal(mapSrc.includes('Điểm khả dụng'), false, 'LocationMapView must no longer contain "Điểm khả dụng"');
});

test('v2.8.2 Optimization: buildGanttLanesForUser matches exactly with and without precomputed maps/slice', () => {
  const visibleDates = ['2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27'];
  const users = [makeUser('u1', 'Nguyễn Văn A'), makeUser('u2', 'Trần Thị B')];
  const openings: OpeningEvent[] = [
    makeOpening({ id: 'op_1', startDate: '2026-11-24', endDate: '2026-11-25' }),
    makeOpening({ id: 'op_2', startDate: '2026-11-25', endDate: '2026-11-27' }),
  ];
  const assignments: Assignment[] = [
    makeAssignment({ id: 'a1', openingId: 'op_1', userId: 'u1', workDate: '2026-11-24', session: 'morning', confirmationStatus: 'confirmed' }),
    makeAssignment({ id: 'a2', openingId: 'op_1', userId: 'u1', workDate: '2026-11-25', session: 'morning', confirmationStatus: 'confirmed' }),
    makeAssignment({ id: 'a3', openingId: 'op_2', userId: 'u1', workDate: '2026-11-25', session: 'afternoon', confirmationStatus: 'pending' }),
    makeAssignment({ id: 'a4', openingId: 'op_2', userId: 'u2', workDate: '2026-11-26', session: 'full_day', confirmationStatus: 'confirmed' }),
  ];
  const { conflictedAssignmentIds } = computeConflicts(assignments, openings, users);

  const baseline = buildGanttLanesForUser('u1', visibleDates, assignments, openings, conflictedAssignmentIds, false);
  const dateIndexMap = new Map(visibleDates.map((d, idx) => [d, idx]));
  const openingMap = new Map(openings.map((o) => [o.id, o]));
  const userAssignments = assignments.filter((a) => a.userId === 'u1');

  const optimized = buildGanttLanesForUser('u1', visibleDates, assignments, openings, conflictedAssignmentIds, false, {
    dateIndexMap,
    openingMap,
    userAssignments,
  });

  assert.deepEqual(optimized, baseline);
  assert.equal(optimized.bars.length, 2);
});

test('v2.8.2 Optimization: firestoreSyncMappers normalize, map, and sort documents safely', () => {
  const normalized = normalizeStaffScheduleEntries([
    { userId: 'u1', workDate: '2026-11-25', session: 'morning' },
    { userId: 'u1', workDate: '2026-11-25', session: 'full_day' },
    { userId: 'u2', workDate: '2026-11-26', session: 'afternoon' },
    { userId: 'u2', workDate: '2026-11-26', session: 'afternoon' },
  ]);
  assert.deepEqual(normalized, [
    { userId: 'u1', workDate: '2026-11-25', session: 'full_day' },
    { userId: 'u2', workDate: '2026-11-26', session: 'afternoon' },
  ]);

  const mappedOp = mapOpeningDoc({
    id: 'op_safe',
    data: () => ({
      customerName: 'Khách A',
      locationName: 'Điểm 1',
      address: 'Hà Nội',
      lat: 21.0285,
      lng: 105.8542,
      mapsUrl: 'javascript:alert(1)',
      startDate: '2026-11-25',
      endDate: '2026-11-26',
      status: 'active',
      createdAt: { toDate: () => new Date('2026-11-20T00:00:00.000Z') },
      updatedAt: '2026-11-21T00:00:00.000Z',
    }),
  });
  assert.equal(mappedOp.mapsUrl, '');
  assert.equal(mappedOp.createdAt, '2026-11-20T00:00:00.000Z');

  const mappedAsg = mapAssignmentDoc({
    id: 'asg_1',
    data: () => ({
      openingId: 'op_safe',
      userId: 'u1',
      workDate: '2026-11-25',
      session: 'morning',
      confirmationStatus: 'confirmed',
      updatedAt: '2026-11-21T00:00:00.000Z',
    }),
  });
  assert.equal(mappedAsg.busyNote, '');
  assert.equal(mappedAsg.confirmationStatus, 'confirmed');

  const sortedOps = sortOpeningsList([
    makeOpening({ id: 'op_b', startDate: '2026-11-28', endDate: '2026-11-29' }),
    makeOpening({ id: 'op_a', startDate: '2026-11-24', endDate: '2026-11-25' }),
  ]);
  assert.deepEqual(sortedOps.map((o) => o.id), ['op_a', 'op_b']);
});

test('v2.8.2 Optimization: lazy loading, dynamic export imports, and Vite chunk splitting are configured', () => {
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.equal(appSrc.includes('React.lazy(') || appSrc.includes('lazy('), true, 'App.tsx must use React.lazy for non-initial views/drawers');
  assert.equal(appSrc.includes('<Suspense'), true, 'App.tsx must wrap lazy views in Suspense');
  assert.equal(appSrc.includes('MapTabSkeleton'), true, 'App.tsx must use MapTabSkeleton fallback');
  assert.equal(
    appSrc.includes('AdminTabSkeleton') || appSrc.includes('ConfigTabSkeleton'),
    true,
    'App.tsx must use AdminTabSkeleton or ConfigTabSkeleton fallback'
  );

  const fallbackPath = path.resolve(process.cwd(), 'src/components/LazyLoadFallbacks.tsx');
  assert.equal(fs.existsSync(fallbackPath), true, 'LazyLoadFallbacks.tsx must exist');

  const exportSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/utils/exportReports.ts'), 'utf8');
  assert.equal(/^import\s+(?!type\b).*\s+from\s+['"]exceljs['"]/m.test(exportSrc), false, 'exportReports.ts must not statically import exceljs at runtime');
  assert.equal(/^import\s+(?!type\b).*\s+from\s+['"]jspdf['"]/m.test(exportSrc), false, 'exportReports.ts must not statically import jspdf at runtime');
  assert.equal(exportSrc.includes("import('exceljs')"), true, 'exportReports.ts must dynamically import exceljs');
  assert.equal(exportSrc.includes("import('jspdf')"), true, 'exportReports.ts must dynamically import jspdf');

  const ganttSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GanttTimelineView.tsx'), 'utf8');
  assert.equal(/^import\s+(?!type\b).*\s+from\s+['"]\.\.\/utils\/exportReports['"]/m.test(ganttSrc), false, 'GanttTimelineView.tsx must not statically import exportReports');
  assert.equal(ganttSrc.includes("import('../utils/exportReports')"), true, 'GanttTimelineView.tsx must dynamically import exportReports');
  assert.equal(ganttSrc.includes('DayOffCellModal'), true, 'GanttTimelineView.tsx must use extracted DayOffCellModal');

  const distAssetsDir = path.resolve(process.cwd(), 'dist/assets');
  if (fs.existsSync(distAssetsDir)) {
    const assetFiles = fs.readdirSync(distAssetsDir).filter((f) => f.endsWith('.js'));
    assert.equal(assetFiles.some((f) => f.includes('vendor-firebase')), true, 'dist/assets must split vendor-firebase chunk');
    assert.equal(assetFiles.some((f) => f.includes('vendor-leaflet')), true, 'dist/assets must split vendor-leaflet chunk');
    assert.equal(assetFiles.some((f) => f.includes('exportReports')), true, 'dist/assets must split lazy exportReports chunk');
  }
});

test('v2.8.3 Firestore Connection Fix: configures experimentalForceLongPolling, databaseId, authInfo, and offline-aware testConnection', () => {
  const fbSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/firebase.ts'), 'utf8');
  assert.equal(fbSrc.includes('initializeFirestore'), true, 'firebase.ts must use initializeFirestore in browser');
  assert.equal(fbSrc.includes('experimentalForceLongPolling: true'), true, 'firebase.ts must enable experimentalForceLongPolling to avoid WebChannel 10s proxy hangs');
  assert.equal(fbSrc.includes('firebaseConfig.firestoreDatabaseId'), true, 'firebase.ts must bind configured firestoreDatabaseId');
  assert.equal(fbSrc.includes('getDocFromServer'), true, 'firebase.ts must keep getDocFromServer connection probe');
  assert.equal(fbSrc.includes('authInfo'), true, 'firebase.ts must include authInfo in FirestoreErrorInfo');
  assert.equal(fbSrc.includes('navigator.onLine'), true, 'firebase.ts must defer startup probe when browser is offline');
});

test('v2.8.4 Pre-Publish Security, PWA & UI Readiness: enforces rules identity checks, server cache headers, and accessible UI', () => {
  const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.equal(
    rulesSrc.includes('incoming().actorUserId == memberStaffId()'),
    true,
    'firestore.rules must enforce actorUserId == memberStaffId() on staff_response notifications'
  );
  assert.equal(
    rulesSrc.includes('incoming().requiresConfirmation == false'),
    true,
    'firestore.rules must enforce requiresConfirmation == false on staff_response notifications'
  );
  assert.equal(
    rulesSrc.includes('incoming().isRead == false'),
    true,
    'firestore.rules must enforce isRead == false on staff_response notifications'
  );
  assert.equal(
    rulesSrc.includes('(isAdmin() || (isActiveMember() && incoming().staffId == memberStaffId()))'),
    true,
    'firestore.rules must enforce staffId == memberStaffId() on non-admin notification prefs and push device creation'
  );

  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.equal(serverSrc.includes("app.set('trust proxy', 1)"), true, 'server.ts must configure trust proxy for Cloud Run rate limiting');
  assert.equal(serverSrc.includes("app.get('/api/health'"), true, 'server.ts must expose /api/health endpoint');
  assert.equal(
    serverSrc.includes("normalized.endsWith('/sw.js')") &&
      serverSrc.includes("normalized.endsWith('/manifest.webmanifest')") &&
      serverSrc.includes("res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate')"),
    true,
    'server.ts must serve sw.js, manifest.webmanifest, and index.html with no-cache headers'
  );
  assert.equal(
    serverSrc.includes("res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')"),
    true,
    'server.ts must serve hashed /assets/ with immutable cache headers'
  );

  const ebSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ErrorBoundary.tsx'), 'utf8');
  assert.equal(ebSrc.includes('dark:bg-zinc-950'), true, 'ErrorBoundary.tsx must support dark mode');
  assert.equal(ebSrc.includes('min-h-[44px]'), true, 'ErrorBoundary.tsx reload button must satisfy 44px touch target');

  const pwaBtnSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/PWAInstallButton.tsx'), 'utf8');
  assert.equal(pwaBtnSrc.includes('role="dialog"'), true, 'PWAInstallButton guide modal must declare role="dialog"');
  assert.equal(pwaBtnSrc.includes('aria-modal="true"'), true, 'PWAInstallButton guide modal must declare aria-modal="true"');
  assert.equal(pwaBtnSrc.includes("'Escape'"), true, 'PWAInstallButton guide modal must close on Escape');
});

test('Brand & PWA Name Synchronization: manifest, iOS meta, HTML titles, Settings, and UI use "HCN Staff"', () => {
  const viteConfig = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf8');
  assert.equal(viteConfig.includes("name: 'HCN Staff'"), true, 'vite.config.ts manifest.name must be HCN Staff');
  assert.equal(
    viteConfig.includes("short_name: 'HCN Staff'"),
    true,
    'vite.config.ts manifest.short_name must be HCN Staff'
  );
  assert.equal(viteConfig.includes('HCN Lịch KT'), false, 'vite.config.ts must not contain legacy short_name HCN Lịch KT');
  assert.equal(viteConfig.includes("name: 'HCN Khai Trương'"), false, 'vite.config.ts manifest.name must not remain HCN Khai Trương');

  const htmlSrc = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  assert.equal(
    htmlSrc.includes('<title>HCN Staff'),
    true,
    'index.html <title> must start with HCN Staff'
  );
  assert.equal(
    htmlSrc.includes('name="apple-mobile-web-app-title" content="HCN Staff"'),
    true,
    'index.html apple-mobile-web-app-title must be HCN Staff'
  );
  assert.equal(htmlSrc.includes('HCN Lịch KT'), false, 'index.html must not contain HCN Lịch KT');
  assert.equal(htmlSrc.includes('HCN Khai trương'), false, 'index.html must not contain lowercase HCN Khai trương');
  assert.equal(htmlSrc.includes('HCN Khai Trương'), false, 'index.html must not contain HCN Khai Trương');

  const manifestPath = path.resolve(process.cwd(), 'dist/manifest.webmanifest');
  if (fs.existsSync(manifestPath)) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as { name?: string; short_name?: string };
    assert.equal(manifest.name, 'HCN Staff');
    assert.equal(manifest.short_name, 'HCN Staff');
  }

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const loginSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LoginView.tsx'), 'utf8');
  const notifViewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/NotificationsView.tsx'), 'utf8');
  const pushHookSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/usePushNotifications.ts'), 'utf8');
  const errorBoundarySrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ErrorBoundary.tsx'), 'utf8');
  const pwaInstallSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/PWAInstallButton.tsx'), 'utf8');
  const swSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/sw.ts'), 'utf8');
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');

  assert.equal(appSrc.includes('HCN Staff') && appSrc.includes("'Khai Trương'"), true);
  assert.equal(loginSrc.includes('HCN Staff'), true);
  assert.equal(errorBoundarySrc.includes('HCN Staff'), true);
  assert.equal(pwaInstallSrc.includes('Cài đặt HCN Staff'), true);
  assert.equal(notifViewSrc.includes('HCN Staff / Safari') && notifViewSrc.includes('<strong>HCN Staff</strong>'), true);
  assert.equal(pushHookSrc.includes('HCN Staff (hoặc Safari)'), true);
  assert.equal(swSrc.includes("title: 'HCN Staff'") && serverSrc.includes('HCN Staff'), true);
  assert.equal(notifViewSrc.includes('HCN Lịch KT'), false);
  assert.equal(pushHookSrc.includes('HCN Lịch KT'), false);
});

test('v2.8.6 Continuous PWA Update & Server Version Handshake: compares versions, guards reload loops, and triggers update toast', () => {
  // Pure SemVer comparison
  assert.equal(isRemoteVersionNewer('v2.8.1', '2.8.6'), true);
  assert.equal(isRemoteVersionNewer('2.8.6', '2.9.0'), true);
  assert.equal(isRemoteVersionNewer('2.8.6', '3.0.0'), true);
  assert.equal(isRemoteVersionNewer('v2.8.6', 'v2.8.6'), false);
  assert.equal(isRemoteVersionNewer('v2.8.6', '2.8.5'), false);
  assert.equal(isRemoteVersionNewer('v2.8.6', 'invalid'), false);

  // Anti-reload loop guard
  const now = 1_700_000_000_000;
  const serialized = serializeAutoReloadAttempt('2.8.6', now);
  assert.equal(shouldAutoReloadForVersion('v2.8.6', now + 10_000, serialized, 60_000), false);
  assert.equal(shouldAutoReloadForVersion('v2.8.6', now + 65_000, serialized, 60_000), true);
  assert.equal(shouldAutoReloadForVersion('v2.8.7', now + 5_000, serialized, 60_000), true);
  assert.equal(shouldAutoReloadForVersion('v2.8.6', now, null, 60_000), true);

  // Service Worker lifecycle & server version handshake wiring
  const swSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/sw.ts'), 'utf8');
  assert.equal(
    swSrc.includes('event.waitUntil(sw.skipWaiting())'),
    true,
    'src/sw.ts must wrap skipWaiting in event.waitUntil during install'
  );

  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.equal(
    serverSrc.includes('version: readServerAppVersion()') ||
      serverSrc.includes('version: SERVER_APP_VERSION'),
    true,
    'server.ts /api/health must expose live version from package.json'
  );

  const hookSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useAppVersionSync.ts'), 'utf8');
  assert.equal(hookSrc.includes('/api/health'), true, 'useAppVersionSync must poll /api/health');
  assert.equal(hookSrc.includes('visibilitychange'), true, 'useAppVersionSync must check updates on resume');
  assert.equal(hookSrc.includes('controllerchange'), true, 'useAppVersionSync must listen for SW controllerchange');
  assert.equal(
    hookSrc.includes('clearStaticBrowserCaches'),
    true,
    'useAppVersionSync must clear stale caches before reload'
  );

  const toastSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AppUpdateToast.tsx'), 'utf8');
  assert.equal(toastSrc.includes('min-h-[44px]'), true, 'AppUpdateToast button must meet 44px touch target');

  const mainSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/main.tsx'), 'utf8');
  assert.equal(mainSrc.includes('AppUpdateToast'), true, 'main.tsx must mount AppUpdateToast globally');
});

test('v2.8.7 NetworkFirst Navigation, Dev/Prod No-Cache & Force PWA Cache Reset', () => {
  const swSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/sw.ts'), 'utf8');
  assert.equal(swSrc.includes('NetworkFirst'), true, 'src/sw.ts must use NetworkFirst for shell & manifest');
  assert.equal(
    swSrc.includes("request.mode === 'navigate'"),
    true,
    'src/sw.ts must intercept document navigations before precacheAndRoute'
  );
  assert.equal(
    swSrc.includes("endsWith('.webmanifest')"),
    true,
    'src/sw.ts must prefer fresh manifest.webmanifest from network'
  );
  assert.equal(swSrc.includes('matchPrecache'), true, 'src/sw.ts must fall back to precached index.html offline');
  assert.equal(
    swSrc.indexOf("request.mode === 'navigate'") < swSrc.indexOf('precacheAndRoute('),
    true,
    'NetworkFirst navigation route must be registered before precacheAndRoute'
  );
  assert.equal(swSrc.includes('SKIP_WAITING'), true, 'src/sw.ts must support SKIP_WAITING message');

  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.equal(serverSrc.includes("reqPath === '/dev-sw.js'"), true, 'server.ts must prevent caching dev-sw.js');
  assert.equal(
    serverSrc.includes("reqPath.endsWith('.webmanifest')"),
    true,
    'server.ts must prevent caching manifest in dev mode'
  );

  const resetSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/pwaCacheReset.ts'), 'utf8');
  assert.equal(resetSrc.includes('window.caches.delete'), true, 'pwaCacheReset.ts must clear CacheStorage');
  assert.equal(resetSrc.includes('forceRefreshPwaApplication'), true, 'pwaCacheReset.ts must export forceRefreshPwaApplication');

  const profileViewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AccountProfileView.tsx'), 'utf8');
  assert.equal(
    profileViewSrc.includes('forceRefreshPwaApplication'),
    true,
    'AccountProfileView.tsx must wire the Force PWA Cache Reset button'
  );
  assert.equal(
    profileViewSrc.includes('Ép làm mới & Xóa cache PWA'),
    true,
    'AccountProfileView.tsx must display Force PWA Cache Reset action label'
  );
  const notifViewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/NotificationsView.tsx'), 'utf8');
  assert.equal(
    notifViewSrc.includes('Ép làm mới & Xóa cache PWA'),
    false,
    'NotificationsView.tsx must not duplicate Force PWA Cache Reset action'
  );
});

test('v2.8.8 Vite & SW Selective No-Store Headers: vite plugin, SW no-store fetchOptions, server Expires & HTML meta', () => {
  const viteConfig = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf8');
  assert.equal(viteConfig.includes('pwa-no-store-headers'), true, 'vite.config.ts must include pwa-no-store-headers plugin');
  assert.equal(viteConfig.includes('configureServer'), true, 'vite.config.ts must attach headers in configureServer');
  assert.equal(viteConfig.includes('configurePreviewServer'), true, 'vite.config.ts must attach headers in configurePreviewServer');
  assert.equal(
    viteConfig.includes("'Cache-Control', 'no-cache, no-store, must-revalidate'") &&
      viteConfig.includes("'Expires', '0'"),
    true,
    'vite.config.ts must set Cache-Control no-store and Expires 0 for HTML, manifest, and SW'
  );

  const swSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/sw.ts'), 'utf8');
  const noStoreMatches = swSrc.match(/cache:\s*'no-store'/g) || [];
  assert.equal(
    noStoreMatches.length >= 2,
    true,
    'src/sw.ts must use fetchOptions { cache: "no-store" } on both navigate and manifest NetworkFirst strategies'
  );

  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.equal(serverSrc.includes("res.setHeader('Expires', '0')"), true, 'server.ts must include Expires: 0');

  const htmlSrc = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  assert.equal(
    htmlSrc.includes('<meta http-equiv="Cache-Control" content="no-cache, no-store, must-revalidate" />'),
    true,
    'index.html must include Cache-Control no-store meta tag'
  );
  assert.equal(
    htmlSrc.includes('<meta http-equiv="Expires" content="0" />'),
    true,
    'index.html must include Expires 0 meta tag'
  );
});

test('v2.8.9 Static Hosting Version Sync: emits dist/version.json, routes via NetworkOnly, and falls back from /api/health HTML', () => {
  const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8')) as {
    version?: string;
  };
  const versionJsonPath = path.resolve(process.cwd(), 'dist/version.json');
  assert.equal(fs.existsSync(versionJsonPath), true, 'dist/version.json must be emitted by vite build');
  const versionPayload = JSON.parse(fs.readFileSync(versionJsonPath, 'utf8')) as { version?: string };
  assert.equal(
    versionPayload.version,
    pkg.version,
    'dist/version.json must match current package.json version'
  );

  const swSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/sw.ts'), 'utf8');
  assert.equal(swSrc.includes('NetworkOnly'), true, 'src/sw.ts must use NetworkOnly for version probes');
  assert.equal(
    swSrc.includes("url.pathname === '/version.json'"),
    true,
    'src/sw.ts must bypass cache for /version.json'
  );

  const hookSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useAppVersionSync.ts'), 'utf8');
  assert.equal(hookSrc.includes('/version.json'), true, 'useAppVersionSync must fall back to /version.json');
  assert.equal(
    hookSrc.includes("contentType.includes('application/json')"),
    true,
    'useAppVersionSync must verify JSON content-type so static SPA HTML fallback does not break version parsing'
  );

  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.equal(serverSrc.includes("app.get('/version.json'"), true, 'server.ts must expose /version.json');
});

test('v2.8.10 Full Audit Hardening: SW auto-unregister, anti-loop guard preservation, and static Firestore auth fallback', () => {
  const mappersSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/firestoreSyncMappers.ts'), 'utf8');
  assert.equal(
    mappersSrc.includes("key !== 'hcn_auto_reload_guard_v1'"),
    true,
    'purgeLegacyBrowserCaches must preserve hcn_auto_reload_guard_v1 in sessionStorage'
  );

  const pwaResetSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/pwaCacheReset.ts'), 'utf8');
  assert.equal(
    pwaResetSrc.includes('unregisterAllServiceWorkers') &&
      pwaResetSrc.includes('reconcileBootVersionAndCleanStaleCaches'),
    true,
    'pwaCacheReset.ts must export unregisterAllServiceWorkers and reconcileBootVersionAndCleanStaleCaches'
  );

  const mainSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/main.tsx'), 'utf8');
  assert.equal(
    mainSrc.includes('reconcileBootVersionAndCleanStaleCaches(APP_VERSION_TAG)'),
    true,
    'src/main.tsx must run boot-time stale cache reconciliation'
  );

  const versionHookSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useAppVersionSync.ts'), 'utf8');
  assert.equal(
    versionHookSrc.includes('triggerServiceWorkerUpdates()') &&
      !versionHookSrc.includes('unregisterAllServiceWorkers'),
    true,
    'useAppVersionSync must update Service Workers in-place via triggerServiceWorkerUpdates() without unregistering Web Push subscriptions'
  );

  const swSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/sw.ts'), 'utf8');
  assert.equal(
    swSrc.includes("url.pathname === '/index.html'") && swSrc.includes("url.pathname.startsWith('/api/')"),
    true,
    'src/sw.ts must route /index.html via NetworkFirst and /api/* via NetworkOnly'
  );

  const realtimeSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useRealtimeSync.ts'), 'utf8');
  assert.equal(
    realtimeSrc.includes('resolveSessionFromFirestore') &&
      realtimeSrc.includes("contentType.includes('application/json')"),
    true,
    'useRealtimeSync must detect static HTML fallback on /api/* and resolve session capabilities via Firestore'
  );
});

test('v2.8.11 Google AI Studio Dark Mode: scopes neutral charcoal palette to .dark and syncs browser theme-color', () => {
  const cssSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
  assert.equal(cssSrc.includes(':root.dark'), true, 'src/index.css must scope lifted dark tokens to .dark');
  assert.equal(cssSrc.includes('--color-zinc-950: #1e1f20;'), true, 'dark canvas token must lift to #1e1f20');
  assert.equal(cssSrc.includes('--color-zinc-900: #28292c;'), true, 'dark surface token must lift to #28292c');
  assert.equal(cssSrc.includes('--color-zinc-800: #333438;'), true, 'dark control token must lift to #333438');
  assert.equal(cssSrc.includes('background-color: #28292c !important;'), true, 'dark Leaflet zoom controls must use #28292c');
  assert.equal(cssSrc.includes('background: #1e1f20;'), true, 'dark Gantt scrollbar track must use #1e1f20');

  const htmlSrc = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const themeInitSrc = fs.readFileSync(path.resolve(process.cwd(), 'public/theme-init.js'), 'utf8');
  assert.equal(htmlSrc.includes('<meta name="theme-color" content="#1e1f20" />'), true, 'index.html theme-color must default to #1e1f20');
  assert.equal(htmlSrc.includes('<script src="/theme-init.js"></script>'), true, 'index.html must load /theme-init.js');
  assert.equal(themeInitSrc.includes("themeMeta.setAttribute('content', isDark ? '#1e1f20' : '#f6f4ef')"), true, 'theme-init.js boot script must sync theme-color');

  const themePrefSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/utils/themePreference.ts'), 'utf8');
  assert.equal(
    themePrefSrc.includes("themeMeta.setAttribute('content', effective === 'dark' ? '#1e1f20' : '#f6f4ef')"),
    true,
    'themePreference.ts must sync meta[name="theme-color"] dynamically'
  );

  const viteCfg = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf8');
  assert.equal(viteCfg.includes("theme_color: '#1e1f20'"), true, 'PWA manifest theme_color must be #1e1f20');
  assert.equal(viteCfg.includes("background_color: '#f6f4ef'"), true, 'PWA manifest background_color must be warm ivory #f6f4ef');

  const loginSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LoginView.tsx'), 'utf8');
  assert.equal(loginSrc.includes('dark:bg-[#232427]'), true, 'LoginView header must use lifted charcoal in dark mode');
});

test('v2.8.12 Warm Ivory Light Mode & Brand Accent Sync: aligns light surfaces, #1e1f20 chrome, and #ea580c active pills', () => {
  const cssSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
  assert.equal(cssSrc.includes('--brand-black: #1e1f20;'), true, 'Light mode brand chrome must lift from #09090b to #1e1f20');
  assert.equal(cssSrc.includes('--color-white: #fdfcfa;'), true, 'Light mode card surface must use warm ivory #fdfcfa');
  assert.equal(cssSrc.includes('--color-zinc-50: #f6f4ef;'), true, 'Light mode page canvas must use warm ivory #f6f4ef');
  assert.equal(cssSrc.includes('--color-zinc-950: #1e1f20;'), true, 'Light mode zinc-950 must lift to #1e1f20');
  assert.equal(cssSrc.includes('background: #eeebe4;'), true, 'Light mode Gantt scrollbar track must use warm stone #eeebe4');

  const componentFiles = [
    'src/components/GanttTimelineView.tsx',
    'src/components/LocationMapView.tsx',
    'src/components/NotificationsView.tsx',
    'src/components/OpeningDetailDrawer.tsx',
    'src/components/NotificationPopupModal.tsx',
    'src/components/LocationPicker.tsx',
    'src/components/AdminUsersView.tsx',
  ];
  for (const relPath of componentFiles) {
    const src = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
    assert.equal(
      src.includes('bg-zinc-950 dark:bg-orange-600'),
      false,
      `${relPath} must use unified bg-orange-600 instead of black-in-light active toggles`
    );
  }
});
test('v2.9.0 Manager Scheduling Toggle: enforces canScheduleOpenings defaults, sync plan, onboarding, UI, API, and Firestore rules', () => {
  // 1. Role defaults & explicit Admin overrides
  assert.equal(resolveCanScheduleOpenings('admin', undefined), true);
  assert.equal(resolveCanScheduleOpenings('admin', false), false, 'Admin explicit boolean override respected when passed');
  assert.equal(resolveCanScheduleOpenings('manager', undefined), true, 'Legacy manager without field must default to true');
  assert.equal(resolveCanScheduleOpenings('manager', true), true);
  assert.equal(resolveCanScheduleOpenings('manager', false), false);
  assert.equal(resolveCanScheduleOpenings('staff', true), true, 'Admin can explicitly enable scheduling on subordinate');
  assert.equal(resolveCanScheduleOpenings('staff', undefined), false);

  // 2. Sync plan triggers members/{uid} update when canScheduleOpenings toggles
  const syncTogglePlan = resolveUserAccessSyncPlan({
    linkedUid: 'uid_mgr_1',
    actorUid: 'uid_admin_1',
    previousRole: 'manager',
    nextRole: 'manager',
    previousIsActive: true,
    nextIsActive: true,
    previousCanScheduleOpenings: true,
    nextCanScheduleOpenings: false,
  });
  assert.equal(syncTogglePlan.syncMemberDoc, true);
  assert.equal(syncTogglePlan.adminGrantAction, 'none');

  const unchangedPlan = resolveUserAccessSyncPlan({
    linkedUid: 'uid_mgr_1',
    actorUid: 'uid_admin_1',
    previousRole: 'manager',
    nextRole: 'manager',
    previousIsActive: true,
    nextIsActive: true,
    previousCanScheduleOpenings: true,
    nextCanScheduleOpenings: true,
  });
  assert.equal(unchangedPlan.syncMemberDoc, false);

  // 3. Firestore profile mapper preserves legacy default and explicit false
  const legacyMgr = mapStaffProfileDoc({
    id: 'usr_mgr_legacy',
    data: () => ({
      internalName: 'Quản lý Cũ',
      username: 'qlcu',
      role: 'manager',
      department: 'Vận hành',
      isActive: true,
    }),
  });
  assert.equal(legacyMgr.canScheduleOpenings, true);

  const restrictedMgr = mapStaffProfileDoc({
    id: 'usr_mgr_view',
    data: () => ({
      internalName: 'Quản lý Xem',
      username: 'qlxem',
      role: 'manager',
      canScheduleOpenings: false,
      department: 'Vận hành',
      isActive: true,
    }),
  });
  assert.equal(restrictedMgr.canScheduleOpenings, false);

  // 4. Onboarding steps adapt to manager scheduling capability
  const fullManagerSteps = buildOnboardingStepsForRole('manager', true);
  assert.equal(fullManagerSteps.some((s) => s.id === 'create-opening'), true);

  const viewOnlyManagerSteps = buildOnboardingStepsForRole('manager', false);
  assert.equal(viewOnlyManagerSteps.some((s) => s.id === 'create-opening'), false);
  assert.equal(
    viewOnlyManagerSteps.find((s) => s.id === 'welcome-manager')?.description.includes('báo/sửa lịch off hộ nhân viên'),
    true
  );

  // 5. Security rules & backend enforcement
  const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.equal(rulesSrc.includes('function canScheduleManagerOrAdmin()'), true);
  assert.equal(
    rulesSrc.includes("!('canScheduleOpenings' in memberData())"),
    true
  );
  assert.equal(rulesSrc.includes('allow create: if canScheduleManagerOrAdmin()'), true);
  assert.equal(rulesSrc.includes('allow delete: if canScheduleManagerOrAdmin()'), true);
  assert.equal(rulesSrc.includes('match /staffDayOffs/{dayOffId}'), true);

  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.equal(serverSrc.includes('requireOpeningScheduler'), true);
  assert.equal(serverSrc.includes('canScheduleOpenings'), true);

  const adminViewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminUsersView.tsx'), 'utf8');
  assert.equal(adminViewSrc.includes('role="switch"'), true);
  assert.equal(adminViewSrc.includes('resolveCanScheduleOpenings'), true);
  assert.equal(adminViewSrc.includes('Cho phép tạo &amp; xếp lịch khai trương'), true);

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.equal(appSrc.includes('canScheduleOpenings={sessionCapabilities.canScheduleOpenings}'), true);
  assert.equal(appSrc.includes('formOpen && canScheduleOpenings'), true);
});

test('v2.10.0 24h Schedule Reminder Button & Preview Modal: collects pending shifts in next 24h and enforces scheduler gating', () => {
  // 1. Session bounds helper validation
  const morningBounds = getSessionWindowBoundsMs('2026-11-28', 'morning');
  assert.ok(morningBounds, 'Valid date + morning session should compute bounds');
  assert.equal(morningBounds.startMs < morningBounds.endMs, true);
  assert.equal(getSessionWindowBoundsMs('invalid-date', 'morning'), null);

  // 2. Collect pending shifts in 24h window at morning timestamp (2026-11-28T10:00:00 local)
  const users = [
    makeUser('u_pending_1', 'Nguyễn Văn A'),
    makeUser('u_pending_2', 'Trần Thị B'),
    makeUser('u_confirmed', 'Lê Văn C'),
    { ...makeUser('u_inactive', 'Phạm D'), isActive: false },
  ];
  const openings = [
    makeOpening({
      id: 'op_today_tmrw',
      customerName: 'WinMart+',
      locationName: 'Quận 1',
      startDate: '2026-11-28',
      endDate: '2026-11-29',
      status: 'active',
    }),
    makeOpening({
      id: 'op_evening',
      customerName: 'Bách Hóa Xanh',
      locationName: 'Quận 3',
      startDate: '2026-11-28',
      endDate: '2026-11-28',
      status: 'active',
    }),
    makeOpening({
      id: 'op_cancelled',
      customerName: 'Hủy Điểm',
      locationName: 'Quận 5',
      startDate: '2026-11-28',
      endDate: '2026-11-28',
      status: 'cancelled',
    }),
  ];
  const assignments = [
    // Ongoing morning shift on 2026-11-28 (08:00-12:00) -> INCLUDED at 10:00, EXCLUDED at 19:00
    makeAssignment({
      id: 'a1',
      openingId: 'op_today_tmrw',
      userId: 'u_pending_1',
      workDate: '2026-11-28',
      session: 'morning',
      confirmationStatus: 'pending',
    }),
    // Tomorrow morning (08:00 <= 10:00 + 24h) -> INCLUDED at 10:00, consolidated with a1 for u_pending_1
    makeAssignment({
      id: 'a2',
      openingId: 'op_today_tmrw',
      userId: 'u_pending_1',
      workDate: '2026-11-29',
      session: 'morning',
      confirmationStatus: 'pending',
    }),
    // Tomorrow afternoon (13:30 > 10:00 + 24h) -> EXCLUDED at 10:00, INCLUDED at 19:00
    makeAssignment({
      id: 'a3',
      openingId: 'op_today_tmrw',
      userId: 'u_pending_2',
      workDate: '2026-11-29',
      session: 'afternoon',
      confirmationStatus: 'pending',
    }),
    // Same day evening (18:00-22:00) -> INCLUDED at both 10:00 and 19:00
    makeAssignment({
      id: 'a4',
      openingId: 'op_evening',
      userId: 'u_pending_1',
      workDate: '2026-11-28',
      session: 'evening',
      confirmationStatus: 'pending',
    }),
    // Confirmed or busy -> always EXCLUDED
    makeAssignment({
      id: 'a5',
      openingId: 'op_today_tmrw',
      userId: 'u_confirmed',
      workDate: '2026-11-28',
      session: 'full_day',
      confirmationStatus: 'confirmed',
    }),
    makeAssignment({
      id: 'a6',
      openingId: 'op_today_tmrw',
      userId: 'u_pending_2',
      workDate: '2026-11-28',
      session: 'afternoon',
      confirmationStatus: 'busy',
    }),
    // Cancelled opening & inactive user -> EXCLUDED
    makeAssignment({
      id: 'a7',
      openingId: 'op_cancelled',
      userId: 'u_pending_1',
      workDate: '2026-11-28',
      session: 'evening',
      confirmationStatus: 'pending',
    }),
    makeAssignment({
      id: 'a8',
      openingId: 'op_today_tmrw',
      userId: 'u_inactive',
      workDate: '2026-11-28',
      session: 'afternoon',
      confirmationStatus: 'pending',
    }),
  ];

  const morningNow = new Date(2026, 10, 28, 10, 0, 0, 0);
  const morningSummary = collectUpcoming24hPendingReminders({
    openings,
    assignments,
    users,
    now: morningNow,
  });
  assert.equal(morningSummary.openingGroups.length, 2, 'Should group by opening across op_today_tmrw and op_evening');
  assert.equal(morningSummary.totalOpenings, 2);
  assert.equal(morningSummary.totalPendingShifts, 3, 'Should include a1, a2, and a4 at 10:00');
  assert.equal(morningSummary.totalNotifications, 2, 'One consolidated notification per (opening, user)');
  assert.equal(morningSummary.totalRecipients, 1, 'Distinct recipient count should be 1 at 10:00');

  const firstGroup = morningSummary.openingGroups.find((g) => g.opening.id === 'op_today_tmrw');
  assert.ok(firstGroup);
  assert.equal(firstGroup.recipients.length, 1);
  assert.equal(firstGroup.recipients[0].user.id, 'u_pending_1');
  assert.equal(firstGroup.recipients[0].shifts.length, 2);
  assert.equal(
    firstGroup.recipients[0].summaryText,
    formatUpcomingShiftsBrief(firstGroup.recipients[0].shifts)
  );

  // 3. Re-evaluate at evening timestamp (2026-11-28T19:00:00 local)
  const eveningNow = new Date(2026, 10, 28, 19, 0, 0, 0);
  const eveningSummary = collectUpcoming24hPendingReminders({
    openings,
    assignments,
    users,
    now: eveningNow,
  });
  assert.equal(eveningSummary.totalPendingShifts, 3, 'At 19:00, a1 ended so excluded, while a2, a3, and ongoing a4 are included');
  assert.equal(eveningSummary.totalRecipients, 2, 'Both u_pending_1 and u_pending_2 have pending shifts within +24h');
  assert.equal(eveningSummary.totalNotifications, 3);

  // 4. Wiring across GanttTimelineView, UpcomingRemindersModal, useRealtimeSync, and App
  const ganttSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GanttTimelineView.tsx'), 'utf8');
  assert.equal(ganttSrc.includes('canCreateOpenings && onRemindUpcoming24h'), true);
  assert.equal(ganttSrc.includes('data-tour="remind-24h-btn"'), true);
  assert.equal(ganttSrc.includes('data-tour="remind-24h-btn-mobile"'), true);
  assert.equal(ganttSrc.includes('<UpcomingRemindersModal'), true);

  const modalSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/UpcomingRemindersModal.tsx'), 'utf8');
  assert.equal(modalSrc.includes('Nhắc lịch khai trương sắp tới (24 giờ)'), true);
  assert.equal(modalSrc.includes('Gửi thông báo đẩy (${summary.totalNotifications})'), true);
  assert.equal(modalSrc.includes('summary.totalNotifications > 0'), true);

  const syncSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useRealtimeSync.ts'), 'utf8');
  assert.equal(syncSrc.includes('sendUpcoming24hReminders'), true);
  assert.equal(syncSrc.includes('!sessionCapabilities.canScheduleOpenings'), true);
  assert.equal(syncSrc.includes('/api/push/dispatch'), true);
  assert.equal(syncSrc.includes("type: 'confirmation_requested'"), true);

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.equal(appSrc.includes('onRemindUpcoming24h={sendUpcoming24hReminders}'), true);
});

test('v2.10.1 Beta Notice: renders "Ứng dụng đang trong quá trình thử nghiệm." on LoginView and in-app sidebar/footer', () => {
  const notice = 'Ứng dụng đang trong quá trình thử nghiệm.';
  const loginSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LoginView.tsx'), 'utf8');
  assert.equal(loginSrc.includes(notice), true, 'LoginView must render the beta notice line');

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const occurrences = appSrc.split(notice).length - 1;
  assert.equal(occurrences >= 2, true, 'App.tsx must render the beta notice in both desktop sidebar and mobile footer');
});

test('v2.10.2 Beta Version Display: formats "vX.Y.Z Beta" across all UI version views while keeping strict SemVer internals', () => {
  const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8')) as {
    version?: string;
  };
  const pkgVersion = String(pkg.version || '').trim();
  assert.equal(APP_RELEASE_STAGE, 'Beta');
  assert.equal(APP_VERSION_TAG, `v${pkgVersion}`);
  assert.equal(APP_VERSION_DISPLAY_TAG, `v${pkgVersion} Beta`);
  assert.equal(formatAppVersionDisplayTag(pkgVersion), `v${pkgVersion} Beta`);
  assert.equal(formatAppVersionDisplayTag(`v${pkgVersion}`), `v${pkgVersion} Beta`);
  assert.equal(formatAppVersionDisplayTag(pkgVersion, ''), `v${pkgVersion}`);
  assert.equal(isRemoteVersionNewer('3.0.0', pkgVersion), true);

  const uiFilesUsingDisplayTag = [
    'src/components/LoginView.tsx',
    'src/App.tsx',
  ];
  for (const relPath of uiFilesUsingDisplayTag) {
    const src = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
    assert.equal(src.includes('APP_VERSION_DISPLAY_TAG'), true, `${relPath} must use APP_VERSION_DISPLAY_TAG`);
  }
  const uiFilesHidingDisplayTag = [
    'src/components/AccountProfileView.tsx',
    'src/components/RoleUserGuideModal.tsx',
  ];
  for (const relPath of uiFilesHidingDisplayTag) {
    const src = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
    assert.equal(src.includes('APP_VERSION_DISPLAY_TAG'), false, `${relPath} must hide APP_VERSION_DISPLAY_TAG outside Home/trial footers`);
  }

  const toastSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AppUpdateToast.tsx'), 'utf8');
  assert.equal(
    toastSrc.includes('formatAppVersionDisplayTag'),
    true,
    'AppUpdateToast must format server update version with Beta suffix'
  );

  const syncSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useAppVersionSync.ts'), 'utf8');
  assert.equal(
    syncSrc.includes('isRemoteVersionNewer(APP_VERSION_TAG, remoteVersion)'),
    true,
    'useAppVersionSync must continue comparing strict SemVer APP_VERSION_TAG'
  );
});

test('v2.10.3 Gantt Ended-Schedule Hiding: moves staff with no schedule from today onwards into collapsed section while preserving past-window lookup', () => {
  const todayYMD = '2026-11-30';
  const users = [
    makeUser('u_today', 'Vũ Bảo'),
    makeUser('u_future', 'Quỳnh Anh'),
    makeUser('u_ended_far', 'Bảo Nhi'),
    makeUser('u_ended_recent', 'Kim Phượng'),
    makeUser('u_never', 'Chưa Xếp'),
  ];
  const openings = [
    makeOpening({
      id: 'op_today',
      customerName: 'An',
      locationName: 'Store 1',
      startDate: '2026-11-30',
      endDate: '2026-11-30',
      status: 'active',
    }),
    makeOpening({
      id: 'op_future',
      customerName: 'An',
      locationName: 'Store 2',
      startDate: '2026-12-12',
      endDate: '2026-12-13',
      status: 'active',
    }),
    makeOpening({
      id: 'op_past_far',
      customerName: 'Cũ 1',
      locationName: 'Store Cũ',
      startDate: '2026-11-10',
      endDate: '2026-11-10',
      status: 'active',
    }),
    makeOpening({
      id: 'op_past_recent',
      customerName: 'Cũ 2',
      locationName: 'Store Hôm Qua',
      startDate: '2026-11-28',
      endDate: '2026-11-29',
      status: 'active',
    }),
  ];
  const assignments = [
    makeAssignment({
      id: 'a_today',
      openingId: 'op_today',
      userId: 'u_today',
      workDate: '2026-11-30',
      session: 'morning',
    }),
    makeAssignment({
      id: 'a_future_1',
      openingId: 'op_future',
      userId: 'u_future',
      workDate: '2026-12-12',
      session: 'full_day',
    }),
    makeAssignment({
      id: 'a_future_2',
      openingId: 'op_future',
      userId: 'u_future',
      workDate: '2026-12-13',
      session: 'full_day',
    }),
    makeAssignment({
      id: 'a_past_far',
      openingId: 'op_past_far',
      userId: 'u_ended_far',
      workDate: '2026-11-10',
      session: 'full_day',
    }),
    makeAssignment({
      id: 'a_past_recent',
      openingId: 'op_past_recent',
      userId: 'u_ended_recent',
      workDate: '2026-11-29',
      session: 'morning',
    }),
  ];

  const byUser = new Map<string, Assignment[]>();
  for (const a of assignments) {
    const arr = byUser.get(a.userId) || [];
    arr.push(a);
    byUser.set(a.userId, arr);
  }
  const openingMap = new Map(openings.map((o) => [o.id, o]));
  const openingIdSet = new Set(openings.map((o) => o.id));
  const emptyConflicts = new Set<string>();

  // 1. Default current week view (anchorDate = 2026-11-30, includes -3 days buffer 2026-11-27..29)
  const currentWeekVisible = getVisibleDatesForScale(todayYMD, 'week');
  const currentWeekFocus = currentWeekVisible.slice(3, 10); // 2026-11-30 .. 2026-12-06
  const currentPartition = partitionGanttPersonnelRows({
    personnelRows: users,
    visibleDates: currentWeekVisible,
    focusDates: currentWeekFocus,
    todayYMD,
    exportAssignmentsByUser: byUser,
    filteredOpenings: openings,
    filteredOpeningMap: openingMap,
    filteredOpeningIdSet: openingIdSet,
    conflictedAssignmentIds: emptyConflicts,
    showCancelled: false,
    currentUserId: 'u_today',
  });

  assert.equal(currentPartition.isStrictlyPastWindow, false);
  assert.deepEqual(
    currentPartition.scheduledRows.map((r) => r.user.id),
    ['u_today', 'u_future'],
    'Main list must keep staff with today or future schedules only'
  );
  assert.equal(currentPartition.scheduledRows[1].upcomingDaysCount, 2);
  assert.deepEqual(
    currentPartition.collapsedRows.map((r) => r.user.id),
    ['u_ended_far', 'u_ended_recent', 'u_never'],
    'Ended-schedule staff (even on yesterday inside -3d buffer) must move to collapsed section'
  );
  assert.equal(currentPartition.endedScheduleCount, 2);
  assert.equal(currentPartition.unscheduledOnlyCount, 1);

  // 2. Current month view (2026-11-01 .. 2026-11-30 on today = 2026-11-30) still hides ended staff from main table
  const currentMonthDates = getVisibleDatesForScale(todayYMD, 'month');
  const monthPartition = partitionGanttPersonnelRows({
    personnelRows: users,
    visibleDates: currentMonthDates,
    focusDates: currentMonthDates,
    todayYMD,
    exportAssignmentsByUser: byUser,
    filteredOpenings: openings,
    filteredOpeningMap: openingMap,
    filteredOpeningIdSet: openingIdSet,
    conflictedAssignmentIds: emptyConflicts,
    showCancelled: false,
    currentUserId: 'u_today',
  });
  assert.equal(monthPartition.isStrictlyPastWindow, false);
  assert.deepEqual(
    monthPartition.scheduledRows.map((r) => r.user.id),
    ['u_today', 'u_future']
  );

  // 3. Explicitly browsing a strictly past week (2026-11-23 .. 2026-11-29) reveals staff who worked in that past week
  const pastWeekVisible = getVisibleDatesForScale('2026-11-23', 'week');
  const pastWeekFocus = pastWeekVisible.slice(3, 10); // 2026-11-23 .. 2026-11-29
  const pastPartition = partitionGanttPersonnelRows({
    personnelRows: users,
    visibleDates: pastWeekVisible,
    focusDates: pastWeekFocus,
    todayYMD,
    exportAssignmentsByUser: byUser,
    filteredOpenings: openings,
    filteredOpeningMap: openingMap,
    filteredOpeningIdSet: openingIdSet,
    conflictedAssignmentIds: emptyConflicts,
    showCancelled: false,
    currentUserId: 'u_today',
  });
  assert.equal(pastPartition.isStrictlyPastWindow, true);
  assert.equal(
    pastPartition.scheduledRows.some((r) => r.user.id === 'u_ended_recent'),
    true,
    'Explicitly viewing a past week must display staff who worked during that week'
  );

  // 4. Component wiring check
  const ganttSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GanttTimelineView.tsx'), 'utf8');
  assert.equal(ganttSrc.includes('partitionGanttPersonnelRows'), true);
  assert.equal(ganttSrc.includes('collapsedHeaderLabel'), true);
  assert.equal(ganttSrc.includes('Hết lịch ('), true);
});

test('v3.0.0 5-Tier RBAC Hierarchy & Opening Eligibility (canGoOpening): enforces role normalization, kiosk scope, and candidate filtering', () => {
  assert.equal(normalizeUserRole('manager'), 'chain_manager');
  assert.equal(normalizeUserRole('owner'), 'owner');
  assert.equal(normalizeUserRole('store_manager'), 'store_manager');
  assert.equal(normalizeUserRole('unknown'), 'staff');

  assert.equal(isChainOperatorRole('admin'), true);
  assert.equal(isChainOperatorRole('owner'), true);
  assert.equal(isChainOperatorRole('manager'), true);
  assert.equal(isChainOperatorRole('store_manager'), false);
  assert.equal(canManageAnyTakeawayRole('store_manager'), true);
  assert.equal(canManageAnyTakeawayRole('staff'), false);

  assert.equal(defaultCanScheduleOpeningsForRole('owner'), true);
  assert.equal(defaultCanScheduleOpeningsForRole('store_manager'), false);
  assert.equal(resolveCanScheduleOpenings('owner', undefined), true);
  assert.equal(resolveCanScheduleOpenings('store_manager', undefined), false);
  assert.equal(resolveCanScheduleOpenings('store_manager', true), true);
  assert.equal(resolveCanGoOpening(undefined), true, 'Existing staff profiles default canGoOpening to true');
  assert.equal(resolveCanGoOpening(true), true);
  assert.equal(resolveCanGoOpening(false), false);

  assert.deepEqual(sanitizeKioskIds(['ksk_1', 'invalid id', 'ksk_1', 'ksk_2']), ['ksk_1', 'ksk_2']);
  assert.equal(clampRadiusMeters(5), 10);
  assert.equal(clampRadiusMeters(9999), 5000);
  assert.equal(clampRadiusMeters(0), 150);

  const kioskSync = resolveUserAccessSyncPlan({
    linkedUid: 'uid_sm_1',
    actorUid: 'uid_admin_1',
    previousRole: 'store_manager',
    nextRole: 'store_manager',
    previousIsActive: true,
    nextIsActive: true,
    previousAssignedKioskIds: ['ksk_1'],
    nextAssignedKioskIds: ['ksk_1', 'ksk_2'],
  });
  assert.equal(kioskSync.syncMemberDoc, true, 'Changing assignedKioskIds must trigger members/{uid} sync');

  const staffList: UserProfile[] = [
    { ...makeUser('u_eligible', 'NV Đi Khai Trương'), canGoOpening: true },
    { ...makeUser('u_legacy', 'NV Cũ Mặc Định') },
    { ...makeUser('u_blocked', 'NV Quầy Cố Định'), canGoOpening: false },
    { ...makeUser('u_inactive', 'NV Khóa'), isActive: false, canGoOpening: true },
  ];
  assert.deepEqual(
    filterOpeningEligibleUsers(staffList).map((u) => u.id),
    ['u_eligible', 'u_legacy']
  );
  assert.deepEqual(
    filterOpeningEligibleUsers(staffList, ['u_blocked']).map((u) => u.id),
    ['u_eligible', 'u_legacy', 'u_blocked'],
    'Editing an existing opening preserves already-assigned user even if toggled off later'
  );
});

test('v3.0.0 Quầy Takeaway GPS Radius, Shift Timing, Scope & Cross-Workspace Conflict Detection', () => {
  // 1. Kiosk management scoping
  const kiosks: TakeawayKiosk[] = [
    {
      id: 'ksk_1',
      code: 'TK-Q1',
      name: 'Quầy Quận 1',
      address: '10 Lê Lợi, Q1',
      lat: 10.7769,
      lng: 106.7009,
      mapsUrl: '',
      radiusMeters: 150,
      checkInNotice: 'Kiểm tra tủ lạnh và đồng phục trước khi mở bán.',
      shiftTemplates: [
        {
          id: 'tpl_s',
          name: 'Ca Sáng',
          startTime: '06:30',
          endTime: '11:30',
          earlyCheckInMinutes: 30,
          lateGraceMinutes: 10,
        },
      ],
      isActive: true,
      createdBy: 'usr_admin_1',
      createdAt: '2026-11-30T08:00:00Z',
      updatedAt: '2026-11-30T08:00:00Z',
    },
    {
      id: 'ksk_2',
      code: 'TK-Q3',
      name: 'Quầy Quận 3',
      address: '20 Võ Văn Tần, Q3',
      lat: 10.7795,
      lng: 106.6915,
      mapsUrl: '',
      radiusMeters: 100,
      checkInNotice: '',
      shiftTemplates: [],
      isActive: true,
      createdBy: 'usr_admin_1',
      createdAt: '2026-11-30T08:00:00Z',
      updatedAt: '2026-11-30T08:00:00Z',
    },
  ];

  assert.equal(canUserManageKiosk('owner', [], 'ksk_2'), true);
  assert.equal(canUserManageKiosk('chain_manager', [], 'ksk_2'), false);
  assert.equal(canUserManageKiosk('chain_manager', ['ksk_2'], 'ksk_2'), true);
  assert.equal(canUserManageKiosk('store_manager', ['ksk_1'], 'ksk_1'), true);
  assert.equal(canUserManageKiosk('store_manager', ['ksk_1'], 'ksk_2'), false);
  assert.deepEqual(
    filterScopedKiosks(kiosks, 'store_manager', ['ksk_2']).map((k) => k.id),
    ['ksk_2']
  );

  // 2. GPS radius & Haversine check
  assert.equal(calculateDistanceMeters(10.7769, 106.7009, 10.7769, 106.7009), 0);
  const insideGps = evaluateGpsRadius({
    kioskLat: 10.7769,
    kioskLng: 106.7009,
    radiusMeters: 150,
    userLat: 10.7771,
    userLng: 106.701,
  });
  assert.equal(insideGps.status, 'within_radius');
  assert.equal(insideGps.gpsWarning, false);

  const outsideGps = evaluateGpsRadius({
    kioskLat: 10.7769,
    kioskLng: 106.7009,
    radiusMeters: 150,
    userLat: 10.785,
    userLng: 106.705,
  });
  assert.equal(outsideGps.status, 'outside_radius');
  assert.equal(outsideGps.gpsWarning, true);

  const missingGps = evaluateGpsRadius({
    kioskLat: 10.7769,
    kioskLng: 106.7009,
    radiusMeters: 150,
    userLat: null,
    userLng: null,
  });
  assert.equal(missingGps.status, 'gps_unavailable');
  assert.equal(missingGps.gpsWarning, true);

  // 3. Check-in / Check-out timing evaluation
  const onTime = evaluateCheckInTiming({
    workDate: '2026-11-30',
    startTime: '06:30',
    earlyCheckInMinutes: 30,
    lateGraceMinutes: 10,
    nowMs: new Date(2026, 10, 30, 6, 35, 0).getTime(),
  });
  assert.equal(onTime.status, 'on_time');

  const early = evaluateCheckInTiming({
    workDate: '2026-11-30',
    startTime: '06:30',
    earlyCheckInMinutes: 30,
    lateGraceMinutes: 10,
    nowMs: new Date(2026, 10, 30, 5, 45, 0).getTime(),
  });
  assert.equal(early.status, 'early');

  const late = evaluateCheckInTiming({
    workDate: '2026-11-30',
    startTime: '06:30',
    earlyCheckInMinutes: 30,
    lateGraceMinutes: 10,
    nowMs: new Date(2026, 10, 30, 6, 52, 0).getTime(),
  });
  assert.equal(late.status, 'late');

  const earlyOut = evaluateCheckOutTiming({
    workDate: '2026-11-30',
    startTime: '06:30',
    endTime: '11:30',
    nowMs: new Date(2026, 10, 30, 11, 0, 0).getTime(),
  });
  assert.equal(earlyOut.status, 'early_checkout');

  const fullOut = evaluateCheckOutTiming({
    workDate: '2026-11-30',
    startTime: '06:30',
    endTime: '11:30',
    nowMs: new Date(2026, 10, 30, 11, 32, 0).getTime(),
  });
  assert.equal(fullOut.status, 'completed');
  assert.equal(
    formatWorkedDuration('2026-11-30T06:30:00Z', '2026-11-30T11:35:00Z'),
    '5g 5p'
  );

  // 4. Cross-workspace conflict detection (Takeaway shift + Grand Opening + Day Off)
  const users = [makeUser('u_a', 'Nguyễn A')];
  const existingShifts: KioskShift[] = [
    {
      id: 'ksh_1',
      kioskId: 'ksk_2',
      userId: 'u_a',
      workDate: '2026-12-01',
      shiftTemplateId: 'tpl_s',
      shiftName: 'Ca Sáng',
      startTime: '07:00',
      endTime: '12:00',
      earlyCheckInMinutes: 30,
      lateGraceMinutes: 10,
      status: 'scheduled',
      notes: '',
      createdBy: 'usr_admin_1',
      createdAt: '2026-11-30T08:00:00Z',
      updatedAt: '2026-11-30T08:00:00Z',
    },
  ];
  const openings = [
    makeOpening({
      id: 'op_1',
      customerName: 'WinMart',
      locationName: 'Quận 2',
      startDate: '2026-12-01',
      endDate: '2026-12-01',
      status: 'active',
    }),
  ];
  const assignments = [
    makeAssignment({
      id: 'asg_1',
      openingId: 'op_1',
      userId: 'u_a',
      workDate: '2026-12-01',
      session: 'morning',
    }),
  ];
  const dayOffs: StaffDayOff[] = [
    {
      id: 'off_1',
      userId: 'u_a',
      workDate: '2026-12-01',
      session: 'morning',
      reason: 'Việc riêng',
      createdByUserId: 'u_a',
      createdAt: '2026-11-30T08:00:00Z',
      updatedAt: '2026-11-30T08:00:00Z',
    },
  ];

  const warnings = collectKioskShiftConflicts({
    targetUserIds: ['u_a'],
    targetWorkDates: ['2026-12-01'],
    template: kiosks[0].shiftTemplates[0],
    targetKioskId: 'ksk_1',
    users,
    kiosks,
    existingShifts,
    openings,
    assignments,
    dayOffs,
  });
  assert.equal(warnings.some((w) => w.kind === 'takeaway_shift'), true);
  assert.equal(warnings.some((w) => w.kind === 'opening'), true);
  assert.equal(warnings.some((w) => w.kind === 'day_off'), true);
});

test('v3.0.0 Firestore Mappers, Rules & Dual-Workspace UI/Server Wiring', () => {
  // 1. Mappers
  const mappedProfile = mapStaffProfileDoc({
    id: 'u_sm',
    data: () => ({
      internalName: 'QL Cửa Hàng',
      username: 'qlch1',
      role: 'store_manager',
      canGoOpening: false,
      assignedKioskIds: ['ksk_1'],
      isActive: true,
    }),
  });
  assert.equal(mappedProfile.role, 'store_manager');
  assert.equal(mappedProfile.canGoOpening, false);
  assert.deepEqual(mappedProfile.assignedKioskIds, ['ksk_1']);

  const mappedKiosk = mapTakeawayKioskDoc({
    id: 'ksk_1',
    data: () => ({
      code: 'tk-q1',
      name: 'Quầy Q1',
      address: '10 Lê Lợi',
      radiusMeters: 200,
      checkInNotice: 'Đọc kỹ quy định trước ca',
      shiftTemplates: [{ id: 'tpl1', name: 'Ca Sáng', startTime: '06:30', endTime: '11:30' }],
    }),
  });
  assert.equal(mappedKiosk.code, 'tk-q1');
  assert.equal(mappedKiosk.radiusMeters, 200);
  assert.equal(mappedKiosk.shiftTemplates.length, 1);

  const mappedShift = mapKioskShiftDoc({
    id: 'ksh_1',
    data: () => ({
      kioskId: 'ksk_1',
      userId: 'u_sm',
      workDate: '2026-12-01',
      shiftTemplateId: 'tpl1',
      shiftName: 'Ca Sáng',
      startTime: '06:30',
      endTime: '11:30',
    }),
  });
  assert.equal(mappedShift.status, 'scheduled');

  const mappedAtt = mapKioskAttendanceDoc({
    id: 'att_1',
    data: () => ({
      shiftId: 'ksh_1',
      kioskId: 'ksk_1',
      userId: 'u_sm',
      workDate: '2026-12-01',
      noticeAcknowledged: true,
      checkInGpsWarning: true,
      checkInStatus: 'on_time',
    }),
  });
  assert.equal(mappedAtt.noticeAcknowledged, true);
  assert.equal(mappedAtt.checkInGpsWarning, true);

  const mappedFb = mapKioskFeedbackDoc({
    id: 'fb_1',
    data: () => ({
      kioskId: 'ksk_1',
      userId: 'u_sm',
      workDate: '2026-12-01',
      category: 'equipment',
      priority: 'high',
      title: 'Hỏng máy xay',
      description: 'Cần sửa gấp',
    }),
  });
  assert.equal(mappedFb.status, 'open');
  assert.equal(mappedFb.priority, 'high');

  // 2. Rules & Server enforcement
  const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.equal(rulesSrc.includes('match /takeawayKiosks/{kioskId}'), true);
  assert.equal(rulesSrc.includes('match /kioskShifts/{shiftId}'), true);
  assert.equal(rulesSrc.includes('match /kioskAttendances/{attendanceId}'), true);
  assert.equal(rulesSrc.includes('match /kioskFeedbacks/{feedbackId}'), true);
  assert.equal(rulesSrc.includes('function isChainOperator()'), true);
  assert.equal(rulesSrc.includes('function canManageKiosk(kioskId)'), true);

  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.equal(serverSrc.includes('canManageTakeawayChain'), true);
  assert.equal(serverSrc.includes('assignedKioskIds'), true);

  // 3. UI wiring across OpeningFormDrawer, AdminUsersView, TakeawayAttendanceView, App
  const openingDrawerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/OpeningFormDrawer.tsx'), 'utf8');
  assert.equal(openingDrawerSrc.includes('filterOpeningEligibleUsers'), true);

  const adminSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminUsersView.tsx'), 'utf8');
  assert.equal(adminSrc.includes('Có thể đi khai trương'), true);
  assert.equal(adminSrc.includes('store_manager'), true);
  assert.equal(adminSrc.includes('chain_manager'), true);
  assert.equal(adminSrc.includes('assignedKioskIds'), true);

  const attendanceSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TakeawayAttendanceView.tsx'), 'utf8');
  assert.equal(attendanceSrc.includes('Lưu ý quan trọng tại điểm bán'), true);
  assert.equal(attendanceSrc.includes('evaluateGpsRadius'), true);

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.equal(appSrc.includes('TakeawayAttendanceView'), true);
  assert.equal(appSrc.includes('TakeawayKiosksView'), true);
  assert.equal(appSrc.includes('TakeawayMapView'), true);
  assert.equal(appSrc.includes('TakeawayFeedbackView'), true);
  assert.equal(appSrc.includes('HRM'), true);
});

test('v3.1.0 6-Role Hierarchy (shop_manager), Store Hierarchy, Scoped Staff Management & Dual Opening Switches', () => {
  // 1. shop_manager 6th role semantics
  assert.equal(normalizeUserRole('shop_manager'), 'shop_manager');
  assert.equal(roleLabel('shop_manager'), 'Quản lý quán');
  assert.equal(isChainOperatorRole('shop_manager'), false);
  assert.equal(canManageAnyTakeawayRole('shop_manager'), false, 'shop_manager is not assigned Takeaway kiosks');
  assert.equal(defaultCanScheduleOpeningsForRole('shop_manager'), false);
  assert.equal(defaultCanScheduleOpeningsForRole('chain_manager'), true);
  assert.equal(defaultCanScheduleOpeningsForRole('owner'), true);
  assert.equal(defaultCanScheduleOpeningsForRole('admin'), true);
  assert.equal(defaultCanScheduleOpeningsForRole('store_manager'), false);
  assert.equal(defaultCanScheduleOpeningsForRole('staff'), false);
  assert.equal(canUserManageKiosk('shop_manager', ['ksk_1'], 'ksk_1', ['str_1'], 'str_1'), false);

  // 2. Scoped staff creation & Google approval gates (Part B1 hierarchical RBAC)
  assert.equal(canCreateStaffRole('admin'), true);
  assert.equal(canCreateStaffRole('owner'), true, 'Owner can create subordinate staff profiles');
  assert.equal(canCreateStaffRole('chain_manager'), true);
  assert.equal(canCreateStaffRole('store_manager'), true);
  assert.equal(canCreateStaffRole('shop_manager'), true);
  assert.equal(canCreateStaffRole('staff'), false);

  assert.equal(canAccessUsersTabRole('shop_manager'), true);
  assert.equal(canAccessUsersTabRole('owner'), true);

  assert.equal(canApproveGoogleLinkRole('admin'), true);
  assert.equal(canApproveGoogleLinkRole('owner'), true);
  assert.equal(canApproveGoogleLinkRole('chain_manager'), true);
  assert.equal(canApproveGoogleLinkRole('store_manager'), false);
  assert.equal(canApproveGoogleLinkRole('shop_manager'), false);

  assert.equal(canEditGoOpeningRole('admin'), true);
  assert.equal(canEditGoOpeningRole('owner'), true);
  assert.equal(canEditGoOpeningRole('chain_manager'), true);
  assert.equal(canEditGoOpeningRole('store_manager'), false);
  assert.equal(canEditGoOpeningRole('shop_manager'), false);
  assert.equal(canEditSchedulePermissionRole('admin'), true);
  assert.equal(canEditSchedulePermissionRole('owner'), true);
  assert.equal(canEditSchedulePermissionRole('chain_manager'), false);

  // 3. Manager-scoped staff management (strictly lower roles within managed units)
  assert.equal(
    canManagerManageStaff({
      actorRole: 'store_manager',
      actorUid: 'uid_sm_1',
      actorAssignedStoreIds: ['str_q1'],
      target: { role: 'staff', storeId: 'str_q1', createdByUid: 'uid_admin' },
    }),
    true
  );
  assert.equal(
    canManagerManageStaff({
      actorRole: 'store_manager',
      actorUid: 'uid_sm_1',
      actorAssignedStoreIds: ['str_q1'],
      target: { role: 'staff', storeId: 'str_q3', createdByUid: 'uid_admin' },
    }),
    false
  );
  assert.equal(
    canManagerManageStaff({
      actorRole: 'store_manager',
      actorUid: 'uid_sm_1',
      actorAssignedStoreIds: ['str_q1'],
      target: { role: 'shop_manager', storeId: 'str_q1', createdByUid: 'uid_sm_1' },
    }),
    true,
    'Store manager can manage strictly lower shop_manager within their store'
  );
  assert.equal(
    canManagerManageStaff({
      actorRole: 'shop_manager',
      actorUid: 'uid_qm_0',
      actorAssignedStoreIds: ['str_q1'],
      target: { role: 'shop_manager', storeId: 'str_q1', createdByUid: 'uid_qm_0' },
    }),
    false,
    'Shop manager cannot manage peer shop_manager accounts'
  );

  assert.equal(
    canManagerManageStaff({
      actorRole: 'shop_manager',
      actorUid: 'uid_qm_1',
      actorDepartment: 'Quán   Tân Phú ',
      target: { role: 'staff', department: 'quán tân phú', createdByUid: 'uid_admin' },
    }),
    true
  );
  assert.equal(
    canManagerManageStaff({
      actorRole: 'shop_manager',
      actorUid: 'uid_qm_1',
      actorDepartment: 'Quán Tân Phú',
      target: { role: 'staff', department: 'Quán Khác', createdByUid: 'uid_qm_1' },
    }),
    true,
    'Manager can always manage staff profiles they created'
  );
  assert.equal(
    canManagerManageStaff({
      actorRole: 'shop_manager',
      actorUid: 'uid_qm_1',
      actorDepartment: 'Quán Tân Phú',
      target: { role: 'staff', department: 'Quán Khác', createdByUid: 'uid_other' },
    }),
    false
  );

  // 4. Store hierarchy, cascade resolution & grouping
  assert.deepEqual(sanitizeStoreIds(['str_1', 'str_1', 'bad id', 'str_2']), ['str_1', 'str_2']);

  const stores: TakeawayStore[] = sortStoresList([
    mapStoreDoc({
      id: 'str_2',
      data: () => ({ code: 'CH02', name: 'Chi nhánh Quận 3', isActive: true }),
    }),
    mapStoreDoc({
      id: 'str_1',
      data: () => ({ code: 'CH01', name: 'Chi nhánh Quận 1', isActive: true }),
    }),
  ]);
  assert.equal(stores[0].id, 'str_1');

  const hierarchyKiosks: TakeawayKiosk[] = [
    mapTakeawayKioskDoc({
      id: 'ksk_q1_a',
      data: () => ({ storeId: 'str_1', code: 'TK-1A', name: 'Quầy Q1A', address: 'Q1' }),
    }),
    mapTakeawayKioskDoc({
      id: 'ksk_q3_a',
      data: () => ({ storeId: 'str_2', code: 'TK-3A', name: 'Quầy Q3A', address: 'Q3' }),
    }),
    mapTakeawayKioskDoc({
      id: 'ksk_orphan',
      data: () => ({ code: 'TK-00', name: 'Quầy lẻ', address: 'HCM' }),
    }),
  ];

  assert.deepEqual(
    resolveEffectiveAssignedKioskIds({
      assignedStoreIds: ['str_1'],
      assignedKioskIds: ['ksk_q3_a'],
      kiosks: hierarchyKiosks,
    }),
    ['ksk_q1_a']
  );

  assert.equal(
    canUserManageKiosk('store_manager', [], 'ksk_q1_a', ['str_1'], 'str_1'),
    true
  );
  assert.equal(
    canUserManageKiosk('store_manager', [], 'ksk_q3_a', ['str_1'], 'str_2'),
    false
  );

  const grouped = groupKiosksByStore(hierarchyKiosks, stores);
  assert.equal(grouped.length, 3);
  assert.equal(grouped[0].storeId, 'str_1');
  assert.equal(grouped[2].storeId, '');

  // 5. Structural wiring checks across AdminUsersView, TakeawayKiosksView, KioskFormDrawer & firestore.rules
  const adminSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminUsersView.tsx'), 'utf8');
  assert.equal(adminSrc.includes('StoreConfigModal'), true);
  assert.equal(adminSrc.includes('canManagerManageStaff'), true);
  assert.equal(adminSrc.includes('handleDeleteInModal'), true);
  assert.equal(adminSrc.includes('shop_manager'), true);
  // Verify outer list has no role <select> switcher
  assert.equal(adminSrc.includes('aria-label={`Vai trò của'), false);

  const unitsPanelSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/UnitsManagerPanel.tsx'), 'utf8');
  assert.equal(unitsPanelSrc.includes('LocationPicker'), true);
  assert.equal(unitsPanelSrc.includes('KioskFormDrawer'), true);

  const drawerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/KioskFormDrawer.tsx'), 'utf8');
  assert.equal(drawerSrc.includes('Thuộc Đơn vị'), true);

  const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.equal(rulesSrc.includes('match /stores/{storeId}'), true);
  assert.equal(rulesSrc.includes('function isShopManager()'), true);
  assert.equal(rulesSrc.includes('function canScopedManagerManageStaffData(staffData)'), true);
});

test('v3.2.0 Top-Level Cấu hình Workspace, Multi-Module Access Control, Unified Units & Audit Logs', () => {
  // 1. Extensible app module registry & backward-compatible defaults
  assert.deepEqual(
    APP_MODULES.map((m) => m.id),
    ['opening', 'takeaway']
  );

  // Legacy profile without allowedWorkspaces -> defaults to ['opening'] ONLY
  assert.deepEqual(resolveAllowedWorkspaces(undefined), ['opening']);
  assert.deepEqual(resolveAllowedWorkspaces(null), ['opening']);
  // Explicit empty array (no module access) stays empty
  assert.deepEqual(resolveAllowedWorkspaces([]), []);
  // Deduplicates, ignores unknown module IDs, preserves canonical registry order
  assert.deepEqual(sanitizeAllowedWorkspaces(['takeaway', 'unknown_mod', 'opening', 'takeaway']), [
    'opening',
    'takeaway',
  ]);
  assert.deepEqual(resolveAllowedWorkspaces(['takeaway']), ['takeaway']);

  // 2. Default workspace fallback inside allowed modules
  assert.equal(resolveDefaultWorkspace('takeaway', ['opening', 'takeaway']), 'takeaway');
  assert.equal(resolveDefaultWorkspace('takeaway', ['opening']), 'opening');
  assert.equal(resolveDefaultWorkspace('opening', ['takeaway']), 'takeaway');
  assert.equal(resolveDefaultWorkspace('invalid', ['opening', 'takeaway']), 'opening');
  assert.equal(resolveDefaultWorkspace('takeaway', []), 'opening');

  // 3. Config tab visibility by role
  assert.equal(canAccessConfigTabRole('admin'), true);
  assert.equal(canAccessConfigTabRole('owner'), true);
  assert.equal(canAccessConfigTabRole('chain_manager'), true);
  assert.equal(canAccessConfigTabRole('store_manager'), true);
  assert.equal(canAccessConfigTabRole('shop_manager'), true);
  assert.equal(canAccessConfigTabRole('staff'), false);

  // 4. Unified catalog unitType normalization & labels
  assert.equal(normalizeUnitType(undefined), 'store');
  assert.equal(normalizeUnitType('invalid'), 'store');
  assert.equal(normalizeUnitType('store'), 'store');
  assert.equal(normalizeUnitType('shop'), 'shop');
  assert.equal(normalizeUnitType('department'), 'department');

  assert.equal(unitTypeLabel('store'), 'Cửa hàng');
  assert.equal(unitTypeLabel('shop'), 'Quán');
  assert.equal(unitTypeLabel('department'), 'Bộ phận');

  // 5. Sync plan detects allowedWorkspaces & defaultWorkspace changes
  const syncPlanUnchanged = resolveUserAccessSyncPlan({
    linkedUid: 'uid_staff_1',
    actorUid: 'uid_admin_1',
    previousRole: 'staff',
    nextRole: 'staff',
    previousIsActive: true,
    nextIsActive: true,
    previousAllowedWorkspaces: ['opening'],
    nextAllowedWorkspaces: ['opening'],
    previousDefaultWorkspace: 'opening',
    nextDefaultWorkspace: 'opening',
    previousCanScheduleOpenings: false,
    nextCanScheduleOpenings: false,
    previousAssignedKioskIds: [],
    nextAssignedKioskIds: [],
    previousAssignedStoreIds: [],
    nextAssignedStoreIds: [],
  });
  assert.equal(syncPlanUnchanged.syncMemberDoc, false);
  assert.equal(syncPlanUnchanged.adminGrantAction, 'none');

  const syncPlanWorkspaceChanged = resolveUserAccessSyncPlan({
    linkedUid: 'uid_staff_1',
    actorUid: 'uid_admin_1',
    previousRole: 'staff',
    nextRole: 'staff',
    previousIsActive: true,
    nextIsActive: true,
    previousAllowedWorkspaces: ['opening'],
    nextAllowedWorkspaces: ['opening', 'takeaway'],
    previousDefaultWorkspace: 'opening',
    nextDefaultWorkspace: 'takeaway',
    previousCanScheduleOpenings: false,
    nextCanScheduleOpenings: false,
    previousAssignedKioskIds: [],
    nextAssignedKioskIds: [],
    previousAssignedStoreIds: [],
    nextAssignedStoreIds: [],
  });
  assert.equal(syncPlanWorkspaceChanged.syncMemberDoc, true);
  assert.equal(syncPlanWorkspaceChanged.adminGrantAction, 'none');

  // 6. Firestore mappers: StaffProfile, Store (unitType), and AuditLog
  const mappedLegacyStaff = mapStaffProfileDoc({
    id: 'usr_legacy',
    data: () => ({
      internalName: 'Nhân viên cũ',
      username: 'nv_cu',
      role: 'staff',
      isActive: true,
    }),
  });
  assert.deepEqual(mappedLegacyStaff.allowedWorkspaces, ['opening']);
  assert.equal(mappedLegacyStaff.defaultWorkspace, 'opening');

  const mappedTakeawayOnlyStaff = mapStaffProfileDoc({
    id: 'usr_tk',
    data: () => ({
      internalName: 'Nhân viên quầy',
      username: 'nv_quay',
      role: 'staff',
      isActive: true,
      allowedWorkspaces: ['takeaway'],
      defaultWorkspace: 'opening',
    }),
  });
  assert.deepEqual(mappedTakeawayOnlyStaff.allowedWorkspaces, ['takeaway']);
  assert.equal(mappedTakeawayOnlyStaff.defaultWorkspace, 'takeaway');

  const mappedShop = mapStoreDoc({
    id: 'str_quan_1',
    data: () => ({
      code: 'Q01',
      name: 'Quán Trà Sữa Q1',
      unitType: 'shop',
      isActive: true,
    }),
  });
  assert.equal(mappedShop.unitType, 'shop');

  const mappedDept = mapStoreDoc({
    id: 'str_bp_kt',
    data: () => ({
      code: 'BP-KT',
      name: 'Phòng Khai Trương',
      unitType: 'department',
      isActive: true,
    }),
  });
  assert.equal(mappedDept.unitType, 'department');

  const sortedLogs = sortAuditLogsList([
    mapAuditLogDoc({
      id: 'log_old',
      data: () => ({
        actionType: 'unit_create',
        actorUid: 'uid_admin',
        actorUserId: 'usr_admin',
        actorName: 'Admin',
        actorRole: 'admin',
        targetType: 'unit',
        targetId: 'str_1',
        targetLabel: 'CH 01',
        summary: 'Tạo cửa hàng CH 01',
        createdAt: '2026-12-01T08:00:00Z',
      }),
    }),
    mapAuditLogDoc({
      id: 'log_new',
      data: () => ({
        actionType: 'google_approve',
        actorUid: 'uid_admin',
        actorUserId: 'usr_admin',
        actorName: 'Admin',
        actorRole: 'admin',
        targetType: 'google_request',
        targetId: 'req_1',
        targetLabel: 'Nguyễn A',
        summary: 'Duyệt liên kết Google cho Nguyễn A',
        createdAt: '2026-12-01T09:00:00Z',
      }),
    }),
  ]);
  assert.equal(sortedLogs[0].id, 'log_new');
  assert.equal(sortedLogs[1].id, 'log_old');

  // 7. Structural integration checks across rules, server, App.tsx, ConfigWorkspaceView, UnitsManagerPanel & AdminUsersView
  const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.equal(rulesSrc.includes('function hasWorkspaceAccess(moduleId)'), true);
  assert.equal(rulesSrc.includes("data.unitType in ['store', 'shop', 'department']"), true);
  assert.equal(rulesSrc.includes('match /auditLogs/{logId}'), true);

  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.equal(serverSrc.includes('allowedWorkspaces'), true);
  assert.equal(serverSrc.includes('defaultWorkspace'), true);
  assert.equal(serverSrc.includes('canAccessConfigTab'), true);

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.equal(appSrc.includes('ConfigWorkspaceView'), true);
  assert.equal(appSrc.includes('workspace-config-tab'), true);
  assert.equal(appSrc.includes("type AppTab = 'schedule' | 'map' | 'notifications'"), true);
  assert.equal(appSrc.includes("'tk_feedback'") && !appSrc.includes("TakeawayTab =\n  | 'tk_attendance'\n  | 'tk_kiosks'\n  | 'tk_map'\n  | 'tk_feedback'\n  | 'admin'"), true);

  const configSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ConfigWorkspaceView.tsx'), 'utf8');
  assert.equal(configSrc.includes('auditLogs'), true);
  assert.equal(configSrc.includes('onUpdateSelfDefaultWorkspace'), false);
  const catalogSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/CatalogWorkspaceView.tsx'), 'utf8');
  assert.equal(catalogSrc.includes('UnitsManagerPanel'), true);
  const profileSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AccountProfileView.tsx'), 'utf8');
  assert.equal(profileSrc.includes('onUpdateSelfDefaultWorkspace'), true);

  const unitsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/UnitsManagerPanel.tsx'), 'utf8');
  assert.equal(unitsSrc.includes('unitTypeLabel'), true);

  const adminSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminUsersView.tsx'), 'utf8');
  assert.equal(adminSrc.includes('renderWorkspaceAccessSelector'), true);
  assert.equal(adminSrc.includes('configSectionMode'), true);
});

test('Role-Based User Guide & 6-Role Multi-Workspace Tour: covers all 6 roles, 3 workspaces, search filtering, and UI anchors', () => {
  // 1. All 6 roles must exist in deterministic order with overview, opening, takeaway, config coverage
  assert.deepEqual(ROLE_GUIDE_ORDER, [
    'staff',
    'shop_manager',
    'store_manager',
    'chain_manager',
    'owner',
    'admin',
  ]);
  assert.equal(GUIDE_WORKSPACE_FILTERS.length, 5);

  for (const role of ROLE_GUIDE_ORDER) {
    const def = getRoleGuideDefinition(role);
    assert.equal(def.role, role);
    assert.equal(ROLE_USER_GUIDES[role], def);
    assert.ok(def.title.length > 0);
    assert.ok(def.canDo.length >= 3, `${role} missing canDo items`);
    assert.ok(def.restrictions.length >= 1, `${role} missing restrictions items`);
    const workspacesCovered = new Set(def.workflows.map((w) => w.workspace));
    assert.equal(workspacesCovered.has('overview'), true, `${role} missing overview workflow`);
    assert.equal(workspacesCovered.has('opening'), true, `${role} missing opening workflow`);
    assert.equal(workspacesCovered.has('takeaway'), true, `${role} missing takeaway workflow`);
    assert.equal(workspacesCovered.has('config'), true, `${role} missing config workflow`);
    for (const wf of def.workflows) {
      assert.ok(wf.steps.length >= 1, `${role}/${wf.id} has no steps`);
    }
  }

  // Fallback for unknown/empty role defaults cleanly to staff
  assert.equal(getRoleGuideDefinition(undefined).role, 'staff');

  // 2. Capability matrix verification across all 6 roles
  const staffCap = summarizeRoleCapabilitiesMatrix('staff');
  assert.equal(staffCap.canCreateStaff, false);
  assert.equal(staffCap.canApproveGoogleLink, false);
  assert.equal(staffCap.canEditGoOpening, false);
  assert.equal(staffCap.defaultCanScheduleOpenings, false);
  assert.equal(staffCap.canAccessConfigTab, false);

  const shopCap = summarizeRoleCapabilitiesMatrix('shop_manager');
  assert.equal(shopCap.canCreateStaff, true);
  assert.equal(shopCap.canApproveGoogleLink, false);
  assert.equal(shopCap.canEditGoOpening, false);
  assert.equal(shopCap.defaultCanScheduleOpenings, false);
  assert.equal(shopCap.canAccessConfigTab, true);

  const storeCap = summarizeRoleCapabilitiesMatrix('store_manager');
  assert.equal(storeCap.canCreateStaff, true);
  assert.equal(storeCap.canApproveGoogleLink, false);
  assert.equal(storeCap.canEditGoOpening, false);
  assert.equal(storeCap.defaultCanScheduleOpenings, false);
  assert.equal(storeCap.canAccessConfigTab, true);

  const chainCap = summarizeRoleCapabilitiesMatrix('chain_manager');
  assert.equal(chainCap.canCreateStaff, true);
  assert.equal(chainCap.canApproveGoogleLink, true);
  assert.equal(chainCap.canEditGoOpening, true);
  assert.equal(chainCap.canEditSchedulePermission, false);
  assert.equal(chainCap.defaultCanScheduleOpenings, true);
  assert.equal(chainCap.canAccessConfigTab, true);

  const ownerCap = summarizeRoleCapabilitiesMatrix('owner');
  assert.equal(ownerCap.canCreateStaff, true);
  assert.equal(ownerCap.canApproveGoogleLink, true);
  assert.equal(ownerCap.canEditGoOpening, true);
  assert.equal(ownerCap.defaultCanScheduleOpenings, true);
  assert.equal(ownerCap.canAccessConfigTab, true);

  const adminCap = summarizeRoleCapabilitiesMatrix('admin');
  assert.equal(adminCap.canCreateStaff, true);
  assert.equal(adminCap.canApproveGoogleLink, true);
  assert.equal(adminCap.canEditGoOpening, true);
  assert.equal(adminCap.canEditSchedulePermission, true);
  assert.equal(adminCap.defaultCanScheduleOpenings, true);
  assert.equal(adminCap.canAccessConfigTab, true);

  // 3. Search, workspace filtering & module visibility helpers
  const takeawayAdmin = searchAndFilterRoleGuide({
    role: 'admin',
    workspaceFilter: 'takeaway',
    query: 'GPS',
  });
  assert.ok(takeawayAdmin.workflows.length >= 1);
  assert.equal(takeawayAdmin.workflows.every((w) => w.workspace === 'takeaway'), true);

  const storeSearch = searchAndFilterRoleGuide({
    role: 'store_manager',
    workspaceFilter: 'all',
    query: 'Cửa hàng',
  });
  assert.ok(storeSearch.workflows.length >= 1);
  assert.ok(storeSearch.filteredCanDo.length >= 1);

  const googleApproveSearch = searchAndFilterRoleGuide({
    role: 'admin',
    workspaceFilter: 'config',
    query: 'duyệt Google',
  });
  assert.ok(googleApproveSearch.workflows.length >= 1 || googleApproveSearch.filteredCanDo.length >= 1);

  assert.equal(defaultGuideFilterForWorkspace('opening'), 'opening');
  assert.equal(defaultGuideFilterForWorkspace('takeaway'), 'takeaway');
  assert.equal(defaultGuideFilterForWorkspace('config'), 'config');
  assert.equal(getModuleDisplayName('config'), 'Cấu hình');
  assert.equal(getModuleDisplayName('opening'), 'Khai Trương');
  assert.equal(getModuleDisplayName('takeaway'), 'HRM');
  assert.equal(isWorkspaceModuleVisibleInGuide('config', ['opening'], false), false);
  assert.equal(isWorkspaceModuleVisibleInGuide('config', ['opening'], true), true);
  assert.equal(isWorkspaceModuleVisibleInGuide('takeaway', ['opening'], true), false);
  assert.equal(isWorkspaceModuleVisibleInGuide('takeaway', ['opening', 'takeaway'], true), true);

  // 4. Interactive 6-role multi-workspace tour filtering
  assert.equal(onboardingExactRoleTitle('shop_manager'), 'Quản lý quán');
  assert.equal(onboardingExactRoleTitle('store_manager'), 'Quản lý cửa hàng');
  assert.equal(onboardingExactRoleTitle('chain_manager'), 'Quản lý chuỗi');
  assert.equal(onboardingExactRoleTitle('owner'), 'Owner');
  assert.equal(onboardingExactRoleTitle('admin'), 'Quản trị viên');
  assert.equal(onboardingExactRoleTitle('staff'), 'Nhân viên');

  const takeawayOnlyStaffSteps = buildInteractiveTourSteps({
    role: 'staff',
    canScheduleOpenings: false,
    allowedWorkspaces: ['takeaway'],
    canAccessConfigTab: false,
  });
  assert.equal(takeawayOnlyStaffSteps.some((s) => s.id.startsWith('opening-')), false);
  assert.equal(takeawayOnlyStaffSteps.some((s) => s.id === 'config-workspace'), false);
  assert.equal(takeawayOnlyStaffSteps.some((s) => s.id === 'takeaway-workspace'), true);
  assert.equal(takeawayOnlyStaffSteps.some((s) => s.id === 'help-guide-btn-step'), true);

  const ownerAllWorkspacesSteps = buildInteractiveTourSteps({
    role: 'owner',
    canScheduleOpenings: true,
    allowedWorkspaces: ['opening', 'takeaway'],
    canAccessConfigTab: false,
  });
  assert.equal(ownerAllWorkspacesSteps.some((s) => s.id === 'welcome-owner'), true);
  assert.equal(ownerAllWorkspacesSteps.some((s) => s.id === 'opening-create'), true);
  assert.equal(ownerAllWorkspacesSteps.some((s) => s.id === 'takeaway-workspace'), true);
  assert.equal(ownerAllWorkspacesSteps.some((s) => s.id === 'config-workspace'), false);

  const shopRestrictedSteps = buildInteractiveTourSteps({
    role: 'shop_manager',
    canScheduleOpenings: false,
    allowedWorkspaces: ['opening'],
    canAccessConfigTab: true,
  });
  assert.equal(shopRestrictedSteps.some((s) => s.id === 'welcome-shop_manager'), true);
  assert.equal(shopRestrictedSteps.some((s) => s.id === 'opening-create'), false);
  assert.equal(shopRestrictedSteps.some((s) => s.id === 'opening-remind-24h'), false);
  assert.equal(shopRestrictedSteps.some((s) => s.id === 'config-workspace'), true);

  const shopDelegatedSteps = buildInteractiveTourSteps({
    role: 'shop_manager',
    canScheduleOpenings: true,
    allowedWorkspaces: ['opening'],
    canAccessConfigTab: true,
  });
  assert.equal(shopDelegatedSteps.some((s) => s.id === 'opening-create'), true);
  assert.equal(shopDelegatedSteps.some((s) => s.id === 'opening-remind-24h'), true);

  // 5. Verify every interactive tour step targetId exists in rendered UI sources
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const dockSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/FloatingBottomDock.tsx'), 'utf8');
  const hubSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/StaffAttendanceHub.tsx'), 'utf8');
  const tasksSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TasksDirectoryView.tsx'), 'utf8');
  const profileSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AccountProfileView.tsx'), 'utf8');
  const ganttSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GanttTimelineView.tsx'), 'utf8');
  const notifSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/NotificationsView.tsx'), 'utf8');
  const configSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ConfigWorkspaceView.tsx'), 'utf8');
  const guideModalSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/RoleUserGuideModal.tsx'), 'utf8');
  const tourOverlaySrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/OnboardingTourOverlay.tsx'), 'utf8');

  const combinedUiSrc = `${appSrc}\n${dockSrc}\n${hubSrc}\n${tasksSrc}\n${profileSrc}\n${ganttSrc}\n${notifSrc}\n${configSrc}`;
  const hasTourAnchor = (targetId: string): boolean => {
    if (combinedUiSrc.includes(`data-tour="${targetId}"`)) return true;
    if (
      targetId.startsWith('nav-') &&
      ((appSrc.includes('data-tour={`nav-${item.id}`}') && appSrc.includes(`'${targetId.slice(4)}'`)) ||
        (appSrc.includes('data-tour={item.dataTour}') && appSrc.includes(`dataTour: '${targetId}'`)))
    ) {
      return true;
    }
    if (
      targetId.startsWith('workspace-') &&
      (appSrc.includes('data-tour={dataTour}') || appSrc.includes('data-tour={')) &&
      appSrc.includes(`'${targetId}'`)
    ) {
      return true;
    }
    if (
      targetId.startsWith('hub-') &&
      (appSrc.includes(`'${targetId}'`) || dockSrc.includes(`'${targetId}'`))
    ) {
      return true;
    }
    if (
      targetId.startsWith('task-item-') &&
      tasksSrc.includes('data-tour={`task-item-${item.id}`}') &&
      tasksSrc.includes(`'${targetId.slice('task-item-'.length)}'`)
    ) {
      return true;
    }
    return false;
  };

  for (const role of ROLE_GUIDE_ORDER) {
    const fullSteps = buildInteractiveTourSteps({
      role,
      canScheduleOpenings: true,
      allowedWorkspaces: ['opening', 'takeaway'],
      canAccessConfigTab: canAccessConfigTabRole(role),
    });
    for (const step of fullSteps) {
      assert.equal(
        hasTourAnchor(step.targetId),
        true,
        `Missing data-tour="${step.targetId}" for role=${role} step=${step.id}`
      );
      if (step.fallbackTargetId) {
        assert.equal(
          hasTourAnchor(step.fallbackTargetId),
          true,
          `Missing fallback data-tour="${step.fallbackTargetId}" for role=${role} step=${step.id}`
        );
      }
    }
  }

  // 6. Structural UI wiring checks for RoleUserGuideModal & entry buttons
  assert.equal(guideModalSrc.includes('searchAndFilterRoleGuide'), true);
  assert.equal(guideModalSrc.includes('APP_VERSION_DISPLAY_TAG'), false);
  assert.equal(guideModalSrc.includes('ROLE_GUIDE_ORDER'), true);
  assert.equal(appSrc.includes('RoleUserGuideModal'), true);
  assert.equal(appSrc.includes('data-tour="help-guide-btn"'), true);
  assert.equal(appSrc.includes('buildInteractiveTourSteps'), true);
  assert.equal(appSrc.includes('Hướng dẫn'), true);
  assert.equal(tasksSrc.includes('Cẩm nang sử dụng'), true);
  assert.equal(notifSrc.includes('Cẩm nang 6 vai trò'), false);
  assert.equal(configSrc.includes('Cẩm nang 6 vai trò'), false);
  assert.equal(tourOverlaySrc.includes('onOpenUserGuide'), true);
});

test('Automated Version Assessment, Changelog/Fallback Sync & Live Server Version Probe (v3.3.0+)', () => {
  // 1. Runtime path classifier excludes docs & tests so non-runtime edits yield "none"
  assert.equal(isRuntimeAffectingPath('VERSIONING.md'), false);
  assert.equal(isRuntimeAffectingPath('tests/securityAndSchedule.test.ts'), false);
  assert.equal(isRuntimeAffectingPath('src/App.tsx'), true);
  assert.equal(isRuntimeAffectingPath('src/components/RoleUserGuideModal.tsx'), true);
  assert.equal(isRuntimeAffectingPath('server.ts'), true);

  // 2. Snapshot delta diffing & impact assessment across none / patch / minor / major
  const deltaNone = diffWorkspaceSnapshots(
    { 'src/App.tsx': 'hash1' },
    { 'src/App.tsx': 'hash1' }
  );
  assert.equal(assessWorkspaceDeltaReleaseImpact(deltaNone).level, 'none');

  const deltaDocsOnly = diffWorkspaceSnapshots(
    { 'VERSIONING.md': 'h1' },
    { 'VERSIONING.md': 'h2' }
  );
  assert.equal(assessWorkspaceDeltaReleaseImpact(deltaDocsOnly).level, 'none');

  const deltaPatch = diffWorkspaceSnapshots(
    { 'src/App.tsx': 'h1', 'server.ts': 's1' },
    { 'src/App.tsx': 'h2', 'server.ts': 's1' }
  );
  assert.equal(assessWorkspaceDeltaReleaseImpact(deltaPatch).level, 'patch');

  const deltaMinor = diffWorkspaceSnapshots(
    { 'src/App.tsx': 'h1' },
    { 'src/App.tsx': 'h2', 'src/components/NewPanel.tsx': 'n1' }
  );
  assert.equal(assessWorkspaceDeltaReleaseImpact(deltaMinor).level, 'minor');

  const deltaMajorBySummary = assessWorkspaceDeltaReleaseImpact(deltaPatch, {
    summary: '[major] Di chuyển kiến trúc đăng nhập mới',
  });
  assert.equal(deltaMajorBySummary.level, 'major');

  assert.equal(
    buildAutoReleaseSummary(deltaMinor, 'minor').includes('src/components/NewPanel.tsx'),
    true
  );

  // 3. Fallback source & changelog markdown idempotent synchronization
  const patchedFallback = syncFallbackVersionSource(
    "export const APP_RELEASE_STAGE = 'Beta';\nexport const FALLBACK_APP_VERSION = '3.2.0';\n",
    '3.3.0'
  );
  assert.equal(patchedFallback.includes("FALLBACK_APP_VERSION = '3.3.0'"), true);

  const sampleDoc = [
    '- mốc chuẩn hiện tại là **`3.2.0`** (`v3.2.0 Beta`).',
    '',
    '## 4. Lịch sử các mốc lớn',
    '- **`v3.2.0`**: Cấu hình đa phân hệ.',
  ].join('\n');
  const firstSync = syncChangelogMarkdown(sampleDoc, {
    version: '3.3.0',
    summary: 'Cẩm nang 6 vai trò & tự động hóa phiên bản.',
    dateIso: '2026-12-01',
  });
  assert.equal(firstSync.includes('`3.3.0`** (`v3.3.0 Beta`)'), true);
  assert.equal(firstSync.includes('- **`v3.3.0`** (2026-12-01): Cẩm nang 6 vai trò & tự động hóa phiên bản.'), true);
  // Idempotent update on same version should not duplicate line
  const secondSync = syncChangelogMarkdown(firstSync, {
    version: '3.3.0',
    summary: 'Cẩm nang 6 vai trò & tự động hóa phiên bản.',
    dateIso: '2026-12-01',
  });
  assert.equal(secondSync.split('`v3.3.0`').length - 1, 1);

  // 4. Wiring checks for automation script, package.json commands, server live probe, and >= 3.3.0 release
  const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8')) as {
    version?: string;
    scripts?: Record<string, string>;
  };
  assert.equal(isRemoteVersionNewer('3.2.0', String(pkg.version || '')), true);
  assert.equal(pkg.scripts?.['prebuild'], 'tsx scripts/version-sync.ts');
  assert.equal(Boolean(pkg.scripts?.['version:check']), true);
  assert.equal(Boolean(pkg.scripts?.['version:auto']), true);
  assert.equal(Boolean(pkg.scripts?.['version:bump']), true);
  assert.equal(Boolean(pkg.scripts?.['release']), true);

  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'scripts/version-sync.ts')), true);
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.equal(
    serverSrc.includes('const SERVER_APP_VERSION = readServerAppVersion()') &&
      serverSrc.includes('version: SERVER_APP_VERSION'),
    true
  );
  assert.equal(serverSrc.includes('FALLBACK_APP_VERSION'), true);
});

test('Multi-store RBAC & Chain Manager <-> Store Manager hierarchy: scoping, intersection, preservation & rules', () => {
  // 1. Role capabilities matrix: multi-store roles vs global Takeaway vs Khai Truong chain operator
  assert.equal(hasGlobalTakeawayAccessRole('admin'), true);
  assert.equal(hasGlobalTakeawayAccessRole('owner'), true);
  assert.equal(hasGlobalTakeawayAccessRole('chain_manager'), false);
  assert.equal(hasGlobalTakeawayAccessRole('manager'), false);
  assert.equal(hasGlobalTakeawayAccessRole('store_manager'), false);
  assert.equal(hasGlobalTakeawayAccessRole('shop_manager'), false);
  assert.equal(hasGlobalTakeawayAccessRole('staff'), false);

  assert.equal(canSelectMultipleStoresRole('admin'), false);
  assert.equal(canSelectMultipleStoresRole('owner'), false);
  assert.equal(canSelectMultipleStoresRole('chain_manager'), true);
  assert.equal(canSelectMultipleStoresRole('store_manager'), true);
  assert.equal(canSelectMultipleStoresRole('shop_manager'), true);
  assert.equal(canSelectMultipleStoresRole('staff'), true);

  // Chain manager stays chain-wide for Khai Truong
  assert.equal(isChainOperatorRole('chain_manager'), true);

  // 2. Store resolution, intersection, and out-of-scope store preservation
  assert.deepEqual(
    resolveEffectiveUserStoreIds({ assignedStoreIds: ['str_2', 'str_1'], storeId: 'str_3' }),
    ['str_2', 'str_1', 'str_3']
  );
  assert.deepEqual(resolveEffectiveUserStoreIds({ storeId: 'str_legacy' }), ['str_legacy']);

  assert.equal(storesIntersect(['str_1', 'str_2'], ['str_2', 'str_3']), true);
  assert.equal(storesIntersect(['str_1'], ['str_2', 'str_3']), false);

  // Manager of [str_1, str_3] edits staff in [str_1, str_2, str_3]: unchecks str_3, keeps str_1 -> str_2 must be preserved!
  assert.deepEqual(
    mergeScopedStoreAssignments({
      existingStoreIds: ['str_1', 'str_2', 'str_3'],
      selectedScopedStoreIds: ['str_1'],
      actorAllowedStoreIds: ['str_1', 'str_3'],
    }),
    ['str_1', 'str_2']
  );
  // Manager of [str_1] unchecks all stores in their scope -> out-of-scope str_2 still preserved
  assert.deepEqual(
    mergeScopedStoreAssignments({
      existingStoreIds: ['str_1', 'str_2'],
      selectedScopedStoreIds: [],
      actorAllowedStoreIds: ['str_1'],
    }),
    ['str_2']
  );

  // 3. Chain Manager <-> Store Manager hierarchy & multi-store staff visibility
  assert.equal(
    canManagerManageStaff({
      actorRole: 'chain_manager',
      actorUid: 'uid_cm_1',
      actorAssignedStoreIds: ['str_1', 'str_2'],
      target: { role: 'store_manager', assignedStoreIds: ['str_2', 'str_9'] },
    }),
    true
  );
  assert.equal(
    canManagerManageStaff({
      actorRole: 'chain_manager',
      actorUid: 'uid_cm_1',
      actorAssignedStoreIds: ['str_1', 'str_2'],
      target: { role: 'store_manager', assignedStoreIds: ['str_9'] },
    }),
    false
  );
  // Peer or higher roles remain out of chain_manager management
  assert.equal(
    canManagerManageStaff({
      actorRole: 'chain_manager',
      actorUid: 'uid_cm_1',
      actorAssignedStoreIds: ['str_1'],
      target: { role: 'chain_manager', assignedStoreIds: ['str_1'] },
    }),
    false
  );
  assert.equal(
    canManagerManageStaff({
      actorRole: 'chain_manager',
      actorUid: 'uid_cm_1',
      actorAssignedStoreIds: ['str_1'],
      target: { role: 'shop_manager', assignedStoreIds: ['str_1'] },
    }),
    true
  );
  assert.equal(
    canManagerManageStaff({
      actorRole: 'chain_manager',
      actorUid: 'uid_cm_1',
      actorAssignedStoreIds: ['str_1'],
      target: { role: 'owner', assignedStoreIds: [] },
    }),
    false
  );

  // Store Manager & Shop Manager multi-store staff management
  assert.equal(
    canManagerManageStaff({
      actorRole: 'store_manager',
      actorUid: 'uid_sm_1',
      actorAssignedStoreIds: ['str_2'],
      target: { role: 'staff', assignedStoreIds: ['str_1', 'str_2'] },
    }),
    true
  );
  assert.equal(
    canManagerManageStaff({
      actorRole: 'store_manager',
      actorUid: 'uid_sm_1',
      actorAssignedStoreIds: ['str_2'],
      target: { role: 'store_manager', assignedStoreIds: ['str_2'] },
    }),
    false
  );
  assert.equal(
    canManagerManageStaff({
      actorRole: 'shop_manager',
      actorUid: 'uid_shop_1',
      actorAssignedStoreIds: ['str_2', 'str_4'],
      actorDepartment: 'Quán Alpha',
      target: { role: 'staff', assignedStoreIds: ['str_4'], department: 'Khác' },
    }),
    true
  );

  // 4. Scoped Takeaway Kiosks + Store -> Kiosk auto-sync + Shift staff filter
  const kiosksForScope = [
    { id: 'ksk_1', storeId: 'str_1' },
    { id: 'ksk_2', storeId: 'str_2' },
    { id: 'ksk_3', storeId: 'str_3' },
  ] as TakeawayKiosk[];

  assert.deepEqual(
    resolveEffectiveAssignedKioskIds({
      assignedStoreIds: ['str_1', 'str_3'],
      assignedKioskIds: [],
      kiosks: kiosksForScope,
    }),
    ['ksk_1', 'ksk_3']
  );

  assert.deepEqual(
    filterScopedKiosks(kiosksForScope, 'chain_manager', [], ['str_2']).map((k) => k.id),
    ['ksk_2']
  );
  assert.equal(canUserManageKiosk('chain_manager', [], 'ksk_2', ['str_2'], 'str_2'), true);
  assert.equal(canUserManageKiosk('chain_manager', [], 'ksk_1', ['str_2'], 'str_1'), false);
  assert.equal(canUserManageKiosk('admin', [], 'ksk_1', [], 'str_1'), true);
  assert.equal(canUserManageKiosk('owner', [], 'ksk_3', [], 'str_3'), true);

  const staffPool = [
    { id: 'u1', internalName: 'An (S1+S2)', isActive: true, storeId: 'str_1', assignedStoreIds: ['str_1', 'str_2'] },
    { id: 'u2', internalName: 'Bình (S3)', isActive: true, storeId: 'str_3', assignedStoreIds: ['str_3'] },
    { id: 'u3', internalName: 'Chi (Nghỉ)', isActive: false, storeId: 'str_2', assignedStoreIds: ['str_2'] },
  ] as UserProfile[];

  assert.deepEqual(
    filterStaffForKioskShift({
      users: staffPool,
      kioskStoreId: 'str_2',
      includeOtherStores: false,
      retainedUserIds: [],
    }).map((u) => u.id),
    ['u1']
  );
  assert.deepEqual(
    filterStaffForKioskShift({
      users: staffPool,
      kioskStoreId: 'str_2',
      includeOtherStores: true,
      retainedUserIds: [],
    }).map((u) => u.id),
    ['u1', 'u2']
  );

  // 5. Structural wiring checks across firestore.rules, server.ts, App.tsx, KioskShiftFormModal, and TakeawayAttendanceView
  const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.equal(rulesSrc.includes('function hasGlobalTakeawayAccess()'), true);
  assert.equal(rulesSrc.includes('function isScopedTakeawayManagerForKiosk(kioskId)'), true);
  assert.equal(rulesSrc.includes('function effectiveAssignedStoreIds(data)'), true);
  assert.equal(rulesSrc.includes('effectiveAssignedStoreIds(nextData).removeAll(actorEffectiveAssignedStoreIds())'), true);

  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.equal(serverSrc.includes('hasGlobalTakeawayAccessRole'), true);

  const shiftModalSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/KioskShiftFormModal.tsx'), 'utf8');
  assert.equal(shiftModalSrc.includes('filterStaffForKioskShift'), true);
  assert.equal(shiftModalSrc.includes('Hiện thêm nhân sự cửa hàng khác'), true);

  const attendanceSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TakeawayAttendanceView.tsx'), 'utf8');
  assert.equal(attendanceSrc.includes('hasGlobalTakeawayAccessRole'), true);
});

test('Firebase Auth Hardening: ID token verification, error mapping, 401 refresh retry, and wiring', async () => {
  // 1. Project ID configuration checks
  assert.equal(isConfiguredFirebaseProjectId('gen-lang-client-0084300572'), true);
  assert.equal(isConfiguredFirebaseProjectId('remixed-project-id'), false);
  assert.equal(isConfiguredFirebaseProjectId(''), false);
  assert.equal(isConfiguredFirebaseProjectId(null), false);

  const projectId = 'gen-lang-client-0084300572';
  const validDecoded = {
    uid: 'uid_abc_123',
    sub: 'uid_abc_123',
    email: 'User.Test@Example.COM',
    email_verified: true,
    aud: projectId,
    iss: `https://securetoken.google.com/${projectId}`,
    exp: 2000000000,
    iat: 1999996400,
  };

  // Valid verified claims normalize email to lowercase
  const validClaims = extractVerifiedTokenClaims(validDecoded, projectId);
  assert.deepEqual(validClaims, {
    sub: 'uid_abc_123',
    uid: 'uid_abc_123',
    email: 'user.test@example.com',
    email_verified: true,
    aud: projectId,
    iss: `https://securetoken.google.com/${projectId}`,
    exp: 2000000000,
    iat: 1999996400,
  });

  // Unverified email, missing email, or mismatched aud/iss are strictly rejected
  assert.equal(extractVerifiedTokenClaims({ ...validDecoded, email_verified: false }, projectId), null);
  assert.equal(extractVerifiedTokenClaims({ ...validDecoded, email: '' }, projectId), null);
  assert.equal(extractVerifiedTokenClaims({ ...validDecoded, aud: 'other-project' }, projectId), null);
  assert.equal(
    extractVerifiedTokenClaims({ ...validDecoded, iss: 'https://securetoken.google.com/other-project' }, projectId),
    null
  );
  assert.equal(extractVerifiedTokenClaims(validDecoded, 'remixed-project-id'), null);

  // verifyFirebaseIdTokenWithProject verifies valid tokens and catches verifier errors cleanly
  const verifiedViaMock = await verifyFirebaseIdTokenWithProject(
    'mock-jwt-token',
    projectId,
    async () => validDecoded as never
  );
  assert.equal(verifiedViaMock?.uid, 'uid_abc_123');
  assert.equal(verifiedViaMock?.email, 'user.test@example.com');

  const rejectedOnThrow = await verifyFirebaseIdTokenWithProject(
    'bad-jwt-token',
    projectId,
    async () => {
      throw new Error('Firebase ID token has expired');
    }
  );
  assert.equal(rejectedOnThrow, null);
  assert.equal(await verifyFirebaseIdTokenWithProject('', projectId), null);

  // 2. Client Firebase Auth Vietnamese error mapping
  assert.equal(extractFirebaseAuthErrorCode({ code: 'auth/popup-blocked' }), 'auth/popup-blocked');
  assert.equal(
    extractFirebaseAuthErrorCode(new Error('Firebase: Error (auth/network-request-failed).')),
    'auth/network-request-failed'
  );
  assert.match(mapFirebaseAuthErrorToVietnamese({ code: 'auth/popup-blocked' }), /chặn cửa sổ đăng nhập Google/);
  assert.match(mapFirebaseAuthErrorToVietnamese({ code: 'auth/popup-closed-by-user' }), /đóng cửa sổ đăng nhập Google/);
  assert.match(mapFirebaseAuthErrorToVietnamese({ code: 'auth/cancelled-popup-request' }), /đóng cửa sổ đăng nhập Google/);
  assert.match(mapFirebaseAuthErrorToVietnamese({ code: 'auth/unauthorized-domain' }), /Authorized domains/);
  assert.match(mapFirebaseAuthErrorToVietnamese({ code: 'auth/network-request-failed' }), /kết nối mạng/);
  assert.match(mapFirebaseAuthErrorToVietnamese({ code: 'auth/user-disabled' }), /tạm khóa/);
  assert.match(mapFirebaseAuthErrorToVietnamese({ code: 'auth/account-exists-with-different-credential' }), /phương thức đăng nhập khác/);
  assert.match(mapFirebaseAuthErrorToVietnamese({ code: 'auth/too-many-requests' }), /quá nhiều lần/);
  assert.match(mapFirebaseAuthErrorToVietnamese({ code: 'auth/user-token-expired' }), /hết hạn/);

  // 3. 401 automatic fresh ID token retry (forceRefresh = true once)
  const seenRefreshFlags: boolean[] = [];
  const seenAuthHeaders: string[] = [];
  let attempt = 0;
  const retriedResp = await fetchWithFreshIdTokenRetry(
    '/api/test',
    { method: 'POST', body: JSON.stringify({ ok: true }) },
    async (forceRefresh) => {
      seenRefreshFlags.push(Boolean(forceRefresh));
      return forceRefresh ? 'fresh-token-2' : 'stale-token-1';
    },
    (async (_url: RequestInfo | URL, init?: RequestInit) => {
      attempt += 1;
      const headers = new Headers(init?.headers);
      seenAuthHeaders.push(headers.get('Authorization') || '');
      return new Response(JSON.stringify({ attempt }), {
        status: attempt === 1 ? 401 : 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch
  );
  assert.equal(retriedResp.status, 200);
  assert.deepEqual(seenRefreshFlags, [false, true, true]);
  assert.deepEqual(seenAuthHeaders, ['Bearer stale-token-1', 'Bearer fresh-token-2']);

  // Non-401 (403) does not force-refresh or retry
  let forbiddenCalls = 0;
  const forbiddenResp = await fetchWithFreshIdTokenRetry(
    '/api/forbidden',
    {},
    async () => 'token-1',
    (async () => {
      forbiddenCalls += 1;
      return new Response('{}', { status: 403 });
    }) as typeof fetch
  );
  assert.equal(forbiddenResp.status, 403);
  assert.equal(forbiddenCalls, 1);

  // 4. Server & client Firebase Auth hardening code wiring verification
  const serverAuthSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/server/firebaseAuth.ts'), 'utf8');
  assert.equal(serverAuthSrc.includes("from 'firebase-admin/app'"), true);
  assert.equal(serverAuthSrc.includes("from 'firebase-admin/auth'"), true);
  assert.equal(serverAuthSrc.includes('verifyIdToken('), true);
  assert.equal(serverAuthSrc.includes('checkRevoked'), false);

  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.equal(serverSrc.includes('verifyFirebaseIdTokenWithProject'), true);

  const firebaseClientSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/firebase.ts'), 'utf8');
  assert.equal(firebaseClientSrc.includes('browserLocalPersistence'), true);
  assert.equal(firebaseClientSrc.includes('setPersistence'), true);

  const realtimeSyncSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useRealtimeSync.ts'), 'utf8');
  assert.equal(realtimeSyncSrc.includes('fetchWithFreshIdTokenRetry'), true);
  assert.equal(realtimeSyncSrc.includes('claimPendingEmailInvite'), true);
  assert.equal(realtimeSyncSrc.includes("deleteDoc(doc(db, 'joinRequests', user.uid))"), true);
  assert.equal(realtimeSyncSrc.includes("authGateState !== 'needs-link'"), true);

  const loginViewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LoginView.tsx'), 'utf8');
  assert.equal(loginViewSrc.includes('mapFirebaseAuthErrorToVietnamese'), true);
});

test('Opening Notes Change Notification & Re-Confirmation: planner, mappers, rules, and UI wiring', () => {
  // 1. formatOpeningNotesNotificationSnippet normalizes whitespace, truncates cleanly, and handles empty strings
  assert.equal(formatOpeningNotesNotificationSnippet('   '), '');
  assert.equal(
    formatOpeningNotesNotificationSnippet('  Chuẩn bị   bàn  tư vấn\n  trước 7h30  '),
    'Chuẩn bị bàn tư vấn trước 7h30'
  );
  const longNotes = 'A'.repeat(300);
  const snippet = formatOpeningNotesNotificationSnippet(longNotes, 40);
  assert.equal(snippet.length, 40);
  assert.equal(snippet.endsWith('…'), true);

  // 2. isUserPendingOpeningNoteConfirmation checks active status, positive notesRevision, non-busy slots, and revision lag
  assert.equal(
    isUserPendingOpeningNoteConfirmation(
      { status: 'cancelled', notesRevision: 2 },
      [makeAssignment({ id: 'a1', openingId: 'op1', userId: 'u1', confirmationStatus: 'confirmed', noteConfirmedRevision: 0 })]
    ),
    false
  );
  assert.equal(
    isUserPendingOpeningNoteConfirmation(
      { status: 'active', notesRevision: 0 },
      [makeAssignment({ id: 'a1', openingId: 'op1', userId: 'u1', confirmationStatus: 'confirmed', noteConfirmedRevision: 0 })]
    ),
    false
  );
  // Fully busy staff do not owe note re-confirmation
  assert.equal(
    isUserPendingOpeningNoteConfirmation(
      { status: 'active', notesRevision: 2 },
      [makeAssignment({ id: 'a1', openingId: 'op1', userId: 'u1', confirmationStatus: 'busy', noteConfirmedRevision: 0 })]
    ),
    false
  );
  // Confirmed staff with stale noteConfirmedRevision owe note re-confirmation
  assert.equal(
    isUserPendingOpeningNoteConfirmation(
      { status: 'active', notesRevision: 2 },
      [
        makeAssignment({ id: 'a1', openingId: 'op1', userId: 'u1', confirmationStatus: 'busy', noteConfirmedRevision: 0 }),
        makeAssignment({ id: 'a2', openingId: 'op1', userId: 'u1', workDate: '2026-11-21', confirmationStatus: 'confirmed', noteConfirmedRevision: 1 }),
      ]
    ),
    true
  );
  // Once non-busy slot matches notesRevision, pending note confirmation clears
  assert.equal(
    isUserPendingOpeningNoteConfirmation(
      { status: 'active', notesRevision: 2 },
      [
        makeAssignment({ id: 'a1', openingId: 'op1', userId: 'u1', confirmationStatus: 'busy', noteConfirmedRevision: 0 }),
        makeAssignment({ id: 'a2', openingId: 'op1', userId: 'u1', workDate: '2026-11-21', confirmationStatus: 'confirmed', noteConfirmedRevision: 2 }),
      ]
    ),
    false
  );

  // 3. resolveOpeningUpdatePlan: adding, editing, and deleting notes increments notesRevision, preserves shift statuses, and requires note re-confirmation for non-busy staff
  const baseOp = makeOpening({ id: 'op_notes', notes: '', notesRevision: 0 });
  const addedNotesOp = makeOpening({ id: 'op_notes', notes: 'Mang thêm máy pos dự phòng', notesRevision: 0 });
  const existingAsgs: Assignment[] = [
    makeAssignment({ id: 'a_conf', openingId: 'op_notes', userId: 'u_conf', workDate: '2026-11-20', session: 'morning', confirmationStatus: 'confirmed', noteConfirmedRevision: 0 }),
    makeAssignment({ id: 'a_pend', openingId: 'op_notes', userId: 'u_pend', workDate: '2026-11-20', session: 'afternoon', confirmationStatus: 'pending', noteConfirmedRevision: 0 }),
    makeAssignment({ id: 'a_busy', openingId: 'op_notes', userId: 'u_busy', workDate: '2026-11-20', session: 'evening', confirmationStatus: 'busy', busyNote: 'Nghỉ phép', noteConfirmedRevision: 0 }),
  ];
  const scheduleEntries = [
    { userId: 'u_conf', workDate: '2026-11-20', session: 'morning' as const },
    { userId: 'u_pend', workDate: '2026-11-20', session: 'afternoon' as const },
    { userId: 'u_busy', workDate: '2026-11-20', session: 'evening' as const },
  ];

  const addPlan = resolveOpeningUpdatePlan(baseOp, addedNotesOp, existingAsgs, scheduleEntries, () => 'new_1');
  assert.equal(addPlan.notesChanged, true);
  assert.equal(addPlan.nextNotesRevision, 1);
  // Shift statuses stay intact!
  assert.equal(addPlan.assignments.find((a) => a.userId === 'u_conf')?.confirmationStatus, 'confirmed');
  assert.equal(addPlan.assignments.find((a) => a.userId === 'u_pend')?.confirmationStatus, 'pending');
  assert.equal(addPlan.assignments.find((a) => a.userId === 'u_busy')?.confirmationStatus, 'busy');
  assert.equal(addPlan.assignments.find((a) => a.userId === 'u_busy')?.busyNote, 'Nghỉ phép');
  // Non-busy users get notes_updated + requiresConfirmation: true; fully-busy user does not get notes re-confirmation
  assert.deepEqual(addPlan.userUpdates.find((u) => u.userId === 'u_conf'), {
    userId: 'u_conf',
    dates: ['2026-11-20'],
    kind: 'notes_updated',
    requiresConfirmation: true,
    notesUpdated: true,
  });
  assert.deepEqual(addPlan.userUpdates.find((u) => u.userId === 'u_pend'), {
    userId: 'u_pend',
    dates: ['2026-11-20'],
    kind: 'notes_updated',
    requiresConfirmation: true,
    notesUpdated: true,
  });
  assert.deepEqual(addPlan.userUpdates.find((u) => u.userId === 'u_busy'), {
    userId: 'u_busy',
    dates: ['2026-11-20'],
    kind: 'info_updated',
    requiresConfirmation: false,
    notesUpdated: false,
  });

  // Trimmed whitespace change does NOT trigger notesChanged
  const whitespaceOnlyPlan = resolveOpeningUpdatePlan(
    makeOpening({ id: 'op_notes', notes: 'Mang thêm máy pos dự phòng', notesRevision: 1 }),
    makeOpening({ id: 'op_notes', notes: '  Mang thêm máy pos dự phòng\n ', notesRevision: 1 }),
    existingAsgs,
    scheduleEntries,
    () => 'new_2'
  );
  assert.equal(whitespaceOnlyPlan.notesChanged, false);
  assert.equal(whitespaceOnlyPlan.nextNotesRevision, 1);
  assert.equal(whitespaceOnlyPlan.userUpdates.length, 0);

  // Deleting notes (text -> '') DOES trigger notesChanged & increments notesRevision
  const deleteNotesPlan = resolveOpeningUpdatePlan(
    makeOpening({ id: 'op_notes', notes: 'Lưu ý cũ', notesRevision: 1 }),
    makeOpening({ id: 'op_notes', notes: '   ', notesRevision: 1 }),
    existingAsgs,
    scheduleEntries,
    () => 'new_3'
  );
  assert.equal(deleteNotesPlan.notesChanged, true);
  assert.equal(deleteNotesPlan.nextNotesRevision, 2);
  assert.equal(deleteNotesPlan.userUpdates.find((u) => u.userId === 'u_conf')?.kind, 'notes_updated');
  assert.equal(deleteNotesPlan.userUpdates.find((u) => u.userId === 'u_conf')?.requiresConfirmation, true);

  // Combined time_changed / newly assigned + note edit sets notesUpdated: true alongside schedule kind
  const combinedPlan = resolveOpeningUpdatePlan(
    makeOpening({ id: 'op_notes', notes: 'Cũ', notesRevision: 2 }),
    makeOpening({ id: 'op_notes', notes: 'Mới quan trọng', notesRevision: 2 }),
    [
      makeAssignment({ id: 'a_conf', openingId: 'op_notes', userId: 'u_conf', workDate: '2026-11-20', session: 'morning', confirmationStatus: 'confirmed', noteConfirmedRevision: 2 }),
    ],
    [
      { userId: 'u_conf', workDate: '2026-11-21', session: 'morning' },
      { userId: 'u_new', workDate: '2026-11-21', session: 'afternoon' },
    ],
    () => 'new_4'
  );
  assert.equal(combinedPlan.nextNotesRevision, 3);
  assert.equal(combinedPlan.userUpdates.find((u) => u.userId === 'u_conf')?.kind, 'time_changed');
  assert.equal(combinedPlan.userUpdates.find((u) => u.userId === 'u_conf')?.notesUpdated, true);
  assert.equal(combinedPlan.userUpdates.find((u) => u.userId === 'u_new')?.kind, 'assigned');
  assert.equal(combinedPlan.userUpdates.find((u) => u.userId === 'u_new')?.notesUpdated, true);

  // 4. resolveAssignmentsToRespond with acknowledgeNoteOnly preserves 'busy' shifts and targets only non-busy shifts
  const ackTargets = resolveAssignmentsToRespond(
    [
      makeAssignment({ id: 'a_1', openingId: 'op1', userId: 'u1', workDate: '2026-11-20', confirmationStatus: 'busy', busyNote: 'Bận' }),
      makeAssignment({ id: 'a_2', openingId: 'op1', userId: 'u1', workDate: '2026-11-21', confirmationStatus: 'confirmed', noteConfirmedRevision: 1 }),
    ],
    'confirmed',
    '',
    { acknowledgeNoteOnly: true }
  );
  assert.deepEqual(ackTargets.targets.map((t) => t.id), ['a_2']);
  assert.deepEqual(ackTargets.affectedDates, ['2026-11-21']);

  // 5. Mapper mapping for notesRevision & noteConfirmedRevision
  const mappedOp = mapOpeningDoc({
    id: 'op_rev',
    data: () => ({
      customerName: 'K',
      locationName: 'L',
      startDate: '2026-11-20',
      endDate: '2026-11-20',
      notes: 'Cần mang đồng phục mới',
      notesRevision: 3,
      status: 'active',
    }),
  });
  assert.equal(mappedOp.notesRevision, 3);

  const mappedAsg = mapAssignmentDoc({
    id: 'asg_rev',
    data: () => ({
      openingId: 'op_rev',
      userId: 'u1',
      workDate: '2026-11-20',
      session: 'morning',
      confirmationStatus: 'confirmed',
      noteConfirmedRevision: 2,
    }),
  });
  assert.equal(mappedAsg.noteConfirmedRevision, 2);

  // 6. Schema, Firestore rules, sync, and UI wiring checks
  const blueprintSrc = fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8');
  assert.equal(blueprintSrc.includes('"notesRevision"'), true);
  assert.equal(blueprintSrc.includes('"noteConfirmedRevision"'), true);

  const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.equal(rulesSrc.includes('notesRevision'), true);
  assert.equal(rulesSrc.includes('noteConfirmedRevision'), true);

  const syncSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useRealtimeSync.ts'), 'utf8');
  assert.equal(syncSrc.includes('formatOpeningNotesNotificationSnippet'), true);
  assert.equal(syncSrc.includes('notes_updated'), true);
  assert.equal(syncSrc.includes('Cập nhật lưu ý mới'), true);
  assert.equal(syncSrc.includes('acknowledgeNoteOnly'), true);

  const popupSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/NotificationPopupModal.tsx'), 'utf8');
  assert.equal(popupSrc.includes('isUserPendingOpeningNoteConfirmation'), true);
  assert.equal(popupSrc.includes('acknowledgeNoteOnly: true'), true);
  assert.equal(popupSrc.includes('Cần xác nhận lưu ý mới'), true);

  const notifsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/NotificationsView.tsx'), 'utf8');
  assert.equal(notifsSrc.includes('isUserPendingOpeningNoteConfirmation'), true);
  assert.equal(notifsSrc.includes('Xác nhận đã nắm lưu ý'), true);

  const drawerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/OpeningDetailDrawer.tsx'), 'utf8');
  assert.equal(drawerSrc.includes('isUserPendingOpeningNoteConfirmation'), true);
  assert.equal(drawerSrc.includes('Xác nhận đã nắm lưu ý mới'), true);
  assert.equal(drawerSrc.includes('Chờ xác nhận lưu ý mới'), true);
});

test('Unit code sorting, Vietnamese role+name sorting, mobile toolbar layout & branded loading screen', () => {
  // 1. Units/Stores & Kiosks: active first, then natural numeric code order
  const unsortedStores: TakeawayStore[] = [
    mapStoreDoc({ id: 's_off', data: () => ({ code: 'CH01', name: 'Cửa hàng 1 (tắt)', unitType: 'store', isActive: false }) }),
    mapStoreDoc({ id: 's_10', data: () => ({ code: 'CH10', name: 'Cửa hàng 10', unitType: 'store', isActive: true }) }),
    mapStoreDoc({ id: 's_2', data: () => ({ code: 'CH2', name: 'Cửa hàng 2', unitType: 'store', isActive: true }) }),
    mapStoreDoc({ id: 's_qn', data: () => ({ code: 'QN01', name: 'Quán 1', unitType: 'shop', isActive: true }) }),
    mapStoreDoc({ id: 's_bp', data: () => ({ code: 'BP01', name: 'Bộ phận vận hành', unitType: 'department', isActive: true }) }),
  ];
  const sortedStores = sortStoresList(unsortedStores);
  assert.deepEqual(
    sortedStores.map((s) => s.id),
    ['s_bp', 's_2', 's_10', 's_qn', 's_off']
  );

  const unsortedKiosks: TakeawayKiosk[] = [
    mapTakeawayKioskDoc({ id: 'k_off', data: () => ({ code: 'Q01', name: 'Quầy tắt', isActive: false }) }),
    mapTakeawayKioskDoc({ id: 'k_12', data: () => ({ code: 'Q12', name: 'Quầy 12', isActive: true }) }),
    mapTakeawayKioskDoc({ id: 'k_3', data: () => ({ code: 'Q3', name: 'Quầy 3', isActive: true }) }),
  ];
  assert.deepEqual(
    sortTakeawayKiosksList(unsortedKiosks).map((k) => k.id),
    ['k_3', 'k_12', 'k_off']
  );

  // 2. Vietnamese "Họ Đệm Tên" splitting & sorting
  assert.deepEqual(splitVietnameseNameParts('  Vũ   Phan Gia   Bảo '), {
    givenName: 'Bảo',
    familyAndMiddle: 'Vũ Phan Gia',
    fullNormalized: 'Vũ Phan Gia Bảo',
  });
  assert.deepEqual(splitVietnameseNameParts('Linh'), {
    givenName: 'Linh',
    familyAndMiddle: '',
    fullNormalized: 'Linh',
  });

  const names = ['Trần Minh Bình', 'Nguyễn Văn An', 'Lê Thị Bình', 'Phạm Quốc Bảo'];
  const sortedNames = [...names].sort(compareVietnameseNames);
  assert.deepEqual(sortedNames, [
    'Nguyễn Văn An',
    'Phạm Quốc Bảo',
    'Lê Thị Bình',
    'Trần Minh Bình',
  ]);

  // 3. Role hierarchy (admin -> owner -> chain_manager -> store_manager -> shop_manager -> staff) + Vietnamese given name
  const roleSample: UserProfile[] = [
    { ...makeUser('u_st_2', 'Nguyễn Văn Dũng'), role: 'staff' },
    { ...makeUser('u_st_1', 'Trần Thị Anh'), role: 'staff' },
    { ...makeUser('u_shp', 'Phạm Quán'), role: 'shop_manager' },
    { ...makeUser('u_str', 'Lê Cửa Hàng'), role: 'store_manager' },
    { ...makeUser('u_chn', 'Hoàng Chuỗi'), role: 'chain_manager' },
    { ...makeUser('u_own', 'Đặng Chủ'), role: 'owner' },
    { ...makeUser('u_adm', 'Vũ Admin'), role: 'admin' },
  ];
  assert.deepEqual(
    sortUsersList(roleSample).map((u) => u.id),
    ['u_adm', 'u_own', 'u_chn', 'u_str', 'u_shp', 'u_st_1', 'u_st_2']
  );
  assert.ok(
    compareUsersByRoleAndVietnameseName(
      { role: 'admin', internalName: 'Zed' },
      { role: 'staff', internalName: 'An' }
    ) < 0
  );

  // 4. Gantt keeps schedule-presence priority while tie-breaking by role -> Vietnamese name
  const op = makeOpening({ id: 'op_g', startDate: '2026-12-01', endDate: '2026-12-02' });
  const uStaffAn: UserProfile = { ...makeUser('u_staff_an', 'Trần Thị An'), role: 'staff' };
  const uMgrZed: UserProfile = { ...makeUser('u_mgr_zed', 'Nguyễn Văn Xuân'), role: 'store_manager' };
  const uStaffBinh: UserProfile = { ...makeUser('u_staff_binh', 'Nguyễn Văn Bình'), role: 'staff' };
  const partition = partitionGanttPersonnelRows({
    personnelRows: [uStaffBinh, uMgrZed, uStaffAn],
    visibleDates: ['2026-12-01', '2026-12-02'],
    todayYMD: '2026-12-01',
    exportAssignmentsByUser: new Map([
      [
        'u_staff_binh',
        [makeAssignment({ id: 'a_binh', openingId: 'op_g', userId: 'u_staff_binh', workDate: '2026-12-01' })],
      ],
    ]),
    filteredOpenings: [op],
    filteredOpeningMap: new Map([[op.id, op]]),
    filteredOpeningIdSet: new Set([op.id]),
    conflictedAssignmentIds: new Set(),
    showCancelled: false,
    currentUserId: 'other_user',
  });
  assert.deepEqual(
    partition.scheduledRows.map((r) => r.user.id),
    ['u_staff_binh']
  );
  // Unscheduled rows tie-break by role (store_manager before staff)
  assert.deepEqual(
    partition.collapsedRows.map((r) => r.user.id),
    ['u_mgr_zed', 'u_staff_an']
  );

  // 5. Wiring checks for sync, 1-row KPI cards, toolbar alignment, and circular logo splash
  const syncSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useRealtimeSync.ts'), 'utf8');
  assert.equal(syncSrc.includes('.sort(compareUsersByRoleAndVietnameseName)'), true);

  const ganttSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GanttTimelineView.tsx'), 'utf8');
  assert.equal(ganttSrc.includes('grid-cols-4 gap-1.5 sm:gap-3'), true);
  assert.equal(ganttSrc.includes('grid-cols-2 lg:grid-cols-4'), false);

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.equal(appSrc.includes('/assets/aistudio/Logo_HCN_Coffee_94717708.png'), true);
  assert.equal(appSrc.includes('hcn-logo-halo-ring'), true);
  assert.equal(appSrc.includes('hcn-logo-halo-breathe'), true);
  assert.equal(appSrc.includes('bootLogoFailed'), true);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'public/assets/aistudio/Logo_HCN_Coffee_94717708.png')), true);

  const loginSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LoginView.tsx'), 'utf8');
  assert.equal(loginSrc.includes('/assets/aistudio/Logo_HCN_Coffee_94717708.png'), true);
  assert.equal(loginSrc.includes('referrerPolicy="no-referrer"'), true);
  assert.equal(loginSrc.includes('logoFailed'), true);

  const cssSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
  assert.equal(cssSrc.includes('@keyframes hcn-halo-breathe'), true);
  assert.equal(cssSrc.includes('@keyframes hcn-halo-ring'), true);
});

test('Security Hardening Rollup (8-Item Fix): VAPID/gitignore, scoped push dispatch, Firestore rules runner, CSP/HSTS, server audit logs, overrides, repo cleanup & no hardcoded server email', () => {
  // 1. .gitignore excludes data/ & sqlite files; legacy AI directories & screenshots cleaned while Logo preserved
  const gitignoreSrc = fs.readFileSync(path.resolve(process.cwd(), '.gitignore'), 'utf8');
  assert.equal(gitignoreSrc.includes('data/'), true);
  assert.equal(gitignoreSrc.includes('*.db'), true);

  assert.equal(fs.existsSync(path.resolve(process.cwd(), '.agents')), false);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'agent')), false);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'skills-lock.json')), false);
  assert.equal(
    fs.existsSync(path.resolve(process.cwd(), 'public/assets/aistudio/Logo_HCN_Coffee_94717708.png')),
    true
  );
  const aistudioAssets = fs.readdirSync(path.resolve(process.cwd(), 'public/assets/aistudio'));
  assert.equal(
    aistudioAssets.includes('Logo_HCN_Coffee_94717708.png'),
    true,
    'public/assets/aistudio must retain Logo_HCN_Coffee_94717708.png'
  );

  // 2. Server has zero hardcoded personal admin email & caches package version once at boot
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.equal(/giabao\.vuphan/i.test(serverSrc), false, 'server.ts must not hardcode admin email');
  assert.equal(/@gmail\.com/i.test(serverSrc), false, 'server.ts must not hardcode gmail fallback');
  assert.equal(serverSrc.includes('const SERVER_APP_VERSION = readServerAppVersion()'), true);

  assert.equal(isBootstrapAdminEmailMatch('', 'giabao.vuphan@gmail.com'), false);
  assert.equal(isBootstrapAdminEmailMatch('', ''), false);
  assert.equal(isBootstrapAdminEmailMatch('admin@company.com', ' ADMIN@COMPANY.COM '), true);
  assert.equal(isBootstrapAdminEmailMatch('admin@company.com', 'other@company.com'), false);

  // 3. Server-side /api/push/dispatch scope filtering for scoped managers
  const profiles = new Map<string, StaffDispatchProfile>([
    ['adm_1', { staffId: 'adm_1', role: 'admin', isActive: true, storeId: '', assignedStoreIds: [], assignedKioskIds: [] }],
    ['stf_s1', { staffId: 'stf_s1', role: 'staff', isActive: true, storeId: 'str_1', assignedStoreIds: ['str_1'], assignedKioskIds: ['ksk_1'] }],
    ['stf_s2', { staffId: 'stf_s2', role: 'staff', isActive: true, storeId: 'str_2', assignedStoreIds: ['str_2'], assignedKioskIds: ['ksk_2'] }],
    ['stf_off', { staffId: 'stf_off', role: 'staff', isActive: false, storeId: 'str_1', assignedStoreIds: ['str_1'], assignedKioskIds: ['ksk_1'] }],
  ]);

  // Scoped store_manager dispatching for kiosk ksk_1 (str_1) cannot hit stf_s2 (str_2) or inactive staff
  const kioskScoped = filterScopedPushRecipients({
    caller: {
      role: 'store_manager',
      isBootstrap: false,
      canScheduleOpenings: false,
      assignedStoreIds: ['str_1'],
      assignedKioskIds: ['ksk_1'],
    },
    context: {
      kioskId: 'ksk_1',
      kioskStoreId: 'str_1',
      openingId: '',
      openingExists: false,
      openingAssignedStaffIds: [],
      openingCreatedBy: '',
    },
    requestedIds: ['stf_s1', 'stf_s2', 'stf_off', 'adm_1'],
    targetProfiles: profiles,
  });
  assert.deepEqual(kioskScoped.allowedIds, ['stf_s1', 'adm_1']);
  assert.equal(kioskScoped.rejectedOutOfScopeCount, 2);
  assert.equal(kioskScoped.isGlobalDispatch, false);

  // Scoped chain_manager managing str_1 dispatching without kioskId cannot blast str_2 staff
  const chainScoped = filterScopedPushRecipients({
    caller: {
      role: 'chain_manager',
      isBootstrap: false,
      canScheduleOpenings: false,
      assignedStoreIds: ['str_1'],
      assignedKioskIds: [],
    },
    context: {
      kioskId: '',
      kioskStoreId: '',
      openingId: '',
      openingExists: false,
      openingAssignedStaffIds: [],
      openingCreatedBy: '',
    },
    requestedIds: ['stf_s1', 'stf_s2'],
    targetProfiles: profiles,
  });
  assert.deepEqual(chainScoped.allowedIds, ['stf_s1']);
  assert.equal(chainScoped.rejectedOutOfScopeCount, 1);

  // Staff sending only to another staff member is rejected (0 allowed -> 403 on server)
  const staffBlocked = filterScopedPushRecipients({
    caller: {
      role: 'staff',
      isBootstrap: false,
      canScheduleOpenings: false,
      assignedStoreIds: ['str_1'],
      assignedKioskIds: [],
    },
    context: {
      kioskId: '',
      kioskStoreId: '',
      openingId: '',
      openingExists: false,
      openingAssignedStaffIds: [],
      openingCreatedBy: '',
    },
    requestedIds: ['stf_s2'],
    targetProfiles: profiles,
  });
  assert.deepEqual(staffBlocked.allowedIds, []);
  assert.equal(staffBlocked.callerAuthorized, false);
  assert.equal(staffBlocked.allowConfirmationFlag, false);

  // 4. CSP, frame-ancestors, and HSTS headers
  const prodCsp = buildContentSecurityPolicy(true);
  assert.equal(prodCsp.includes("frame-ancestors 'self' https://aistudio.google.com"), true);
  assert.equal(prodCsp.includes("object-src 'none'"), true);
  assert.equal(prodCsp.includes("base-uri 'self'"), true);
  assert.equal(prodCsp.includes('wss:'), false);
  assert.equal(buildContentSecurityPolicy(false).includes('ws: wss:'), true);

  assert.equal(shouldApplyHsts(true, false, undefined), true);
  assert.equal(shouldApplyHsts(false, false, 'https'), true);
  assert.equal(shouldApplyHsts(false, false, 'http'), false);
  assert.equal(serverSrc.includes("res.setHeader('Content-Security-Policy'"), true);
  assert.equal(serverSrc.includes("res.setHeader('Strict-Transport-Security'"), true);

  // 5. Server-side Audit Log validation, routing & Firestore lock
  assert.equal(validateAuditLogPayload({ actionType: 'invalid_action', targetType: 'user', summary: 'ok' }), null);
  assert.equal(validateAuditLogPayload({ actionType: 'user_update', targetType: 'user', summary: '   ' }), null);
  const validAudit = validateAuditLogPayload({
    actionType: 'user_update',
    targetType: 'user',
    targetId: 'usr_1',
    targetLabel: 'Nguyễn\nVăn A',
    summary: 'Cập nhật\tvai trò',
  });
  assert.deepEqual(validAudit, {
    actionType: 'user_update',
    targetType: 'user',
    targetId: 'usr_1',
    targetLabel: 'Nguyễn Văn A',
    summary: 'Cập nhật vai trò',
  });

  assert.equal(serverSrc.includes("app.post('/api/audit/log'"), true);
  assert.equal(serverSrc.includes("app.get('/api/audit/logs'"), true);

  const syncSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useRealtimeSync.ts'), 'utf8');
  assert.equal(syncSrc.includes("'/api/audit/log'"), true);
  assert.equal(syncSrc.includes('/api/audit/logs?days='), true);
  assert.equal(syncSrc.includes("setDoc(doc(db, 'auditLogs', auditId)"), true, 'Dual-write audit logs append-only to Firestore & server');

  // 6. Firestore rules, firebase.json, emulator runner, and dependency overrides
  const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.equal(rulesSrc.includes('allow read, write: if false;'), true);
  assert.equal(rulesSrc.includes('allow update, delete: if false;'), true);
  assert.equal(rulesSrc.includes('shop_manager'), true);

  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'firebase.json')), true);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'scripts/run-firestore-rules-tests.ts')), true);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'scripts/rotate-vapid.ts')), true);

  const rulesTestSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules.test.ts'), 'utf8');
  assert.equal(rulesTestSrc.includes('log_forged_actor'), true);
  assert.equal(rulesTestSrc.includes('ksk_shop_mgr_denied'), true);

  const pkgJson = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8')) as {
    scripts?: Record<string, string>;
    devDependencies?: Record<string, string>;
    overrides?: Record<string, string>;
  };
  assert.equal(Boolean(pkgJson.scripts?.['test:rules']), true);
  assert.equal(Boolean(pkgJson.scripts?.['vapid:rotate']), true);
  assert.equal(Boolean(pkgJson.devDependencies?.['@firebase/rules-unit-testing']), true);
  assert.equal(Boolean(pkgJson.overrides?.['@grpc/grpc-js']), true);
  assert.equal(Boolean(pkgJson.overrides?.['websocket-driver']), true);
});

test('Cross-Module Activity Audit History: validates extended payloads, diffs, scoped RBAC, server APIs, and contextual UI', () => {
  // 1. Module inference & safe resolution
  assert.equal(inferAuditModuleFromAction('opening_create'), 'opening');
  assert.equal(inferAuditModuleFromAction('assignment_respond'), 'opening');
  assert.equal(inferAuditModuleFromAction('dayoff_save'), 'opening');
  assert.equal(inferAuditModuleFromAction('kiosk_checkin'), 'takeaway');
  assert.equal(inferAuditModuleFromAction('feedback_update'), 'takeaway');
  assert.equal(inferAuditModuleFromAction('user_update'), 'config');
  assert.equal(inferAuditModuleFromAction('unit_create'), 'catalog');
  assert.equal(inferAuditModuleFromAction('shift_catalog_create'), 'catalog');
  assert.equal(resolveAuditModuleSafe(undefined, 'kiosk_shift_create'), 'takeaway');
  assert.equal(resolveAuditModuleSafe('opening', 'kiosk_shift_create'), 'opening');

  // 2. Extended validateAuditLogPayload with scope fields and structured before->after changes (capped at 15)
  const manyChanges = Array.from({ length: 20 }, (_, i) => ({
    field: `f_${i}`,
    label: `Trường\n${i}`,
    before: '',
    after: `Giá trị ${i}\t${'x'.repeat(300)}`,
  }));
  const extendedPayload = validateAuditLogPayload({
    actionType: 'opening_update',
    targetType: 'opening',
    targetId: 'op_100',
    targetLabel: 'WinMart+ Q1',
    summary: 'Cập nhật lịch khai trương',
    module: 'opening',
    openingId: 'op_100',
    storeId: 'str_bad id!', // unsafe characters stripped to empty
    kioskId: 'ksk_10',
    changes: [
      ...manyChanges,
      { field: 'ignored', label: '', before: 'a', after: 'b' }, // missing label skipped
    ],
  });
  assert.ok(extendedPayload);
  assert.equal(extendedPayload.module, 'opening');
  assert.equal(extendedPayload.openingId, 'op_100');
  assert.equal(extendedPayload.storeId, undefined);
  assert.equal(extendedPayload.kioskId, 'ksk_10');
  assert.equal(extendedPayload.changes?.length, 15);
  assert.equal(extendedPayload.changes?.[0].label, 'Trường 0');
  assert.equal(extendedPayload.changes?.[0].before, '(trống)');
  assert.equal((extendedPayload.changes?.[0].after.length || 0) <= 240, true);

  // 3. Record permissions by role (canActorRecordAuditAction)
  const staffCaller = {
    role: 'staff' as const,
    canScheduleOpenings: false,
    canCreateStaff: false,
    canApproveGoogleLink: false,
    canManageTakeawayChain: false,
    canManageAssignedKiosks: false,
  };
  assert.equal(canActorRecordAuditAction(staffCaller, 'assignment_respond'), true);
  assert.equal(canActorRecordAuditAction(staffCaller, 'dayoff_save'), true);
  assert.equal(canActorRecordAuditAction(staffCaller, 'kiosk_checkin'), true);
  assert.equal(canActorRecordAuditAction(staffCaller, 'kiosk_checkout'), true);
  assert.equal(canActorRecordAuditAction(staffCaller, 'feedback_create'), true);
  assert.equal(canActorRecordAuditAction(staffCaller, 'opening_create'), false);
  assert.equal(canActorRecordAuditAction(staffCaller, 'kiosk_create'), false);
  assert.equal(canActorRecordAuditAction(staffCaller, 'user_create'), false);

  const storeMgrCaller = {
    role: 'store_manager' as const,
    canScheduleOpenings: true,
    canCreateStaff: true,
    canApproveGoogleLink: false,
    canManageTakeawayChain: false,
    canManageAssignedKiosks: true,
  };
  assert.equal(canActorRecordAuditAction(storeMgrCaller, 'opening_update'), true);
  assert.equal(canActorRecordAuditAction(storeMgrCaller, 'kiosk_shift_create'), true);
  assert.equal(canActorRecordAuditAction(storeMgrCaller, 'user_create'), true);

  // 4. Read RBAC scoping (canCallerViewAuditLogs & canCallerViewAuditEntry)
  assert.equal(
    canCallerViewAuditLogs({
      role: 'staff',
      canApproveGoogleLink: false,
      canCreateStaff: false,
      canScheduleOpenings: false,
    }),
    false
  );
  assert.equal(
    canCallerViewAuditLogs({
      role: 'shop_manager',
      canApproveGoogleLink: false,
      canCreateStaff: false,
      canScheduleOpenings: false,
    }),
    true
  );

  const scopedStoreMgrViewer = {
    uid: 'uid_sm_1',
    role: 'store_manager' as const,
    canApproveGoogleLink: false,
    canCreateStaff: true,
    canScheduleOpenings: false,
    assignedStoreIds: ['str_1'],
    assignedKioskIds: ['ksk_1'],
    managedKioskIds: ['ksk_1', 'ksk_store1_extra'],
    managedOpeningIds: ['op_mine'],
    managedStaffIds: ['usr_s1'],
  };

  // Sees self-authored entry even outside store
  assert.equal(
    canCallerViewAuditEntry(scopedStoreMgrViewer, {
      actorUid: 'uid_sm_1',
      module: 'config',
      actionType: 'user_update',
      targetType: 'user',
      targetId: 'usr_other',
    }),
    true
  );
  // Sees store-scoped takeaway & unit entries
  assert.equal(
    canCallerViewAuditEntry(scopedStoreMgrViewer, {
      actorUid: 'uid_staff_s1',
      module: 'takeaway',
      actionType: 'kiosk_checkin',
      targetType: 'attendance',
      targetId: 'att_1',
      storeId: 'str_1',
      kioskId: 'ksk_store1_extra',
    }),
    true
  );
  // Denied out-of-scope store/kiosk entries
  assert.equal(
    canCallerViewAuditEntry(scopedStoreMgrViewer, {
      actorUid: 'uid_staff_s2',
      module: 'takeaway',
      actionType: 'kiosk_checkin',
      targetType: 'attendance',
      targetId: 'att_2',
      storeId: 'str_2',
      kioskId: 'ksk_2',
    }),
    false
  );
  // Sees opening linked to managedOpeningIds and denied unrelated opening when canScheduleOpenings=false
  assert.equal(
    canCallerViewAuditEntry(scopedStoreMgrViewer, {
      actorUid: 'uid_staff_s1',
      module: 'opening',
      actionType: 'assignment_respond',
      targetType: 'assignment',
      targetId: 'asg_1',
      openingId: 'op_mine',
    }),
    true
  );
  assert.equal(
    canCallerViewAuditEntry(scopedStoreMgrViewer, {
      actorUid: 'uid_other_mgr',
      module: 'opening',
      actionType: 'opening_update',
      targetType: 'opening',
      targetId: 'op_other',
      openingId: 'op_other',
    }),
    false
  );

  // Unscoped chain_manager sees opening & takeaway chain-wide, but not global user/system config unless self
  const unscopedChainViewer = {
    uid: 'uid_cm_1',
    role: 'chain_manager' as const,
    canApproveGoogleLink: false,
    canCreateStaff: false,
    canScheduleOpenings: false,
    assignedStoreIds: [],
    assignedKioskIds: [],
  };
  assert.equal(
    canCallerViewAuditEntry(unscopedChainViewer, {
      actorUid: 'uid_other',
      module: 'takeaway',
      actionType: 'kiosk_create',
      targetType: 'kiosk',
      targetId: 'ksk_9',
      storeId: 'str_9',
    }),
    true
  );
  assert.equal(
    canCallerViewAuditEntry(unscopedChainViewer, {
      actorUid: 'uid_admin',
      module: 'config',
      actionType: 'system_import',
      targetType: 'system',
      targetId: 'backup_1',
    }),
    false
  );

  // Admin sees everything
  assert.equal(
    canCallerViewAuditEntry(
      {
        uid: 'uid_admin',
        role: 'admin',
        canApproveGoogleLink: true,
        canCreateStaff: true,
        canScheduleOpenings: true,
        assignedStoreIds: [],
        assignedKioskIds: [],
      },
      {
        actorUid: 'uid_other',
        module: 'config',
        actionType: 'system_import',
        targetType: 'system',
        targetId: 'backup_1',
      }
    ),
    true
  );

  // 5. Diff & label utilities (auditUtils.ts)
  assert.equal(auditModuleLabel('opening'), 'Khai Trương');
  assert.equal(auditModuleLabel('takeaway'), 'HRM');
  assert.equal(auditModuleLabel('config'), 'Cấu hình');
  assert.equal(auditTargetTypeLabel('kiosk_shift'), 'Ca Takeaway');
  assert.equal(auditActionLabel('kiosk_checkin'), 'Check-in ca Takeaway');
  assert.equal(createAuditChange('x', 'Nhãn', 'Giống', 'Giống'), null);

  const prevOpening = makeOpening({
    id: 'op_diff',
    customerName: 'WinMart',
    locationName: 'WinMart Q1',
    address: '10 Lê Lợi',
    startDate: '2026-12-01',
    endDate: '2026-12-02',
    notes: 'Mang máy',
  });
  const opChanges = computeOpeningChanges(prevOpening, {
    customerName: 'WinMart+',
    locationName: 'WinMart Q1',
    address: '12 Lê Lợi',
    startDate: '2026-12-01',
    endDate: '2026-12-03',
    notes: 'Mang máy & ly mẫu',
    assignmentSummaryBefore: 'An (01/12 Sáng)',
    assignmentSummaryAfter: 'An (01/12 Sáng), Bình (02/12 Cả ngày)',
  });
  assert.deepEqual(
    opChanges.map((c) => c.field),
    ['customerName', 'address', 'dateRange', 'notes', 'assignments']
  );

  const storeNames = new Map([['str_1', 'Cửa hàng Q1'], ['str_2', 'Cửa hàng Q3']]);
  const kioskNames = new Map([['ksk_1', 'Quầy Bến Thành']]);
  const prevUser = {
    ...makeUser('u_diff', 'Nguyễn An'),
    role: 'staff' as const,
    assignedStoreIds: ['str_1'],
    assignedKioskIds: [],
    canScheduleOpenings: false,
  };
  const userChanges = computeUserChanges(
    prevUser,
    {
      role: 'store_manager',
      isActive: false,
      assignedStoreIds: ['str_1', 'str_2'],
      assignedKioskIds: ['ksk_1'],
      canScheduleOpenings: true,
    },
    storeNames,
    kioskNames
  );
  assert.equal(userChanges.some((c) => c.field === 'role' && c.after.includes('Quản lý cửa hàng')), true);
  assert.equal(userChanges.some((c) => c.field === 'assignedStoreIds' && c.after.includes('Cửa hàng Q3')), true);
  assert.equal(userChanges.some((c) => c.field === 'assignedKioskIds' && c.after === 'Quầy Bến Thành'), true);
  assert.equal(userChanges.some((c) => c.field === 'canScheduleOpenings' && c.before === 'Tắt' && c.after === 'Bật'), true);

  const prevUnit: TakeawayStore = {
    id: 'str_1',
    code: 'CH01',
    name: 'CH Quận 1',
    unitType: 'store',
    address: 'Q1',
    notes: '',
    isActive: true,
    createdBy: 'usr_admin',
    createdAt: '',
    updatedAt: '',
  };
  const unitChanges = computeUnitChanges(prevUnit, {
    code: 'CH01',
    name: 'CH Quận 1 Mới',
    unitType: 'department',
    address: 'Q1',
    notes: 'Ghi chú mới',
    isActive: false,
  });
  assert.deepEqual(
    unitChanges.map((c) => c.field),
    ['name', 'unitType', 'notes', 'isActive']
  );

  const prevKiosk: TakeawayKiosk = {
    id: 'ksk_1',
    storeId: 'str_1',
    code: 'K01',
    name: 'Quầy A',
    address: '123 ABC',
    lat: 10.7,
    lng: 106.6,
    mapsUrl: '',
    radiusMeters: 120,
    checkInNotice: '',
    shiftTemplates: [
      { id: 't1', name: 'Sáng', startTime: '06:00', endTime: '11:00', earlyCheckInMinutes: 15, lateGraceMinutes: 10 },
    ],
    isActive: true,
    createdBy: 'usr_admin',
    createdAt: '',
    updatedAt: '',
  };
  const kioskChanges = computeKioskChanges(
    prevKiosk,
    {
      storeId: 'str_2',
      code: 'K01',
      name: 'Quầy A+',
      address: '123 ABC',
      radiusMeters: 150,
      checkInNotice: 'Chụp quầy',
      shiftTemplates: [
        { id: 't1', name: 'Sáng', startTime: '06:30', endTime: '11:30', earlyCheckInMinutes: 15, lateGraceMinutes: 10 },
      ],
      isActive: true,
    },
    storeNames
  );
  assert.equal(kioskChanges.some((c) => c.field === 'storeId' && c.before === 'Cửa hàng Q1' && c.after === 'Cửa hàng Q3'), true);
  assert.equal(kioskChanges.some((c) => c.field === 'radiusMeters' && c.before === '120m' && c.after === '150m'), true);

  const prevFb: KioskFeedback = {
    id: 'fb_1',
    kioskId: 'ksk_1',
    userId: 'u1',
    workDate: '2026-12-03',
    category: 'equipment',
    priority: 'high',
    title: 'Hết đá',
    description: 'Cần bổ sung đá viên',
    status: 'open',
    resolutionNote: '',
    resolvedByUserId: '',
    createdAt: '',
    updatedAt: '',
  };
  const fbChanges = computeFeedbackChanges(prevFb, 'resolved', 'Đã bổ sung đá');
  assert.deepEqual(
    fbChanges.map((c) => c.field),
    ['status', 'resolutionNote']
  );

  // 6. Mapper normalizes extended fields safely
  const mappedAudit = mapAuditLogDoc({
    id: 'aud_1',
    data: () => ({
      actorUid: 'u_uid',
      actorUserId: 'usr_1',
      actorName: 'Quản lý',
      actorRole: 'store_manager',
      actionType: 'kiosk_update',
      targetType: 'kiosk',
      targetId: 'ksk_1',
      targetLabel: 'Quầy A',
      kioskId: 'ksk_1',
      storeId: 'str_1',
      changes: [{ field: 'radiusMeters', label: 'Bán kính GPS', before: '120m', after: '150m' }],
      summary: 'Cập nhật quầy',
      createdAt: '2026-12-03T01:00:00.000Z',
    }),
  });
  assert.equal(mappedAudit.module, 'takeaway');
  assert.equal(mappedAudit.kioskId, 'ksk_1');
  assert.equal(mappedAudit.changes?.length, 1);

  // 7. End-to-end wiring checks across server, sync hook, and contextual + global UI views
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.equal(serverSrc.includes('changes_json'), true);
  assert.equal(serverSrc.includes('resolveScopedManagerAuditContext'), true);
  assert.equal(serverSrc.includes('canActorRecordAuditAction'), true);
  assert.equal(serverSrc.includes('canCallerViewAuditEntry'), true);

  const syncSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useRealtimeSync.ts'), 'utf8');
  const requiredActions = [
    'fetchScopedAuditLogs',
    'opening_create',
    'opening_update',
    'opening_cancel',
    'opening_restore',
    'opening_delete',
    'opening_remind',
    'assignment_respond',
    'dayoff_save',
    'dayoff_update',
    'dayoff_delete',
    'kiosk_create',
    'kiosk_update',
    'kiosk_toggle',
    'kiosk_shift_create',
    'kiosk_shift_delete',
    'kiosk_checkin',
    'kiosk_checkout',
    'feedback_create',
    'feedback_update',
  ];
  for (const token of requiredActions) {
    assert.equal(syncSrc.includes(token), true, `useRealtimeSync.ts must wire ${token}`);
  }

  assert.equal(
    fs.existsSync(path.resolve(process.cwd(), 'src/components/AuditHistoryTimeline.tsx')),
    true,
    'AuditHistoryTimeline.tsx must exist'
  );
  const configSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ConfigWorkspaceView.tsx'), 'utf8');
  assert.equal(configSrc.includes('AuditHistoryTimeline'), true);
  assert.equal(configSrc.includes('AuditModuleFilter'), true);
  assert.equal(configSrc.includes('onRefreshAuditLogs'), true);

  const drawerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/OpeningDetailDrawer.tsx'), 'utf8');
  assert.equal(drawerSrc.includes('Lịch sử thao tác của lịch này'), true);
  assert.equal(drawerSrc.includes('onLoadOpeningHistory'), true);

  const takeawaySrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TakeawayKiosksView.tsx'), 'utf8');
  assert.equal(takeawaySrc.includes('Lịch sử quầy / ca'), true);
  assert.equal(takeawaySrc.includes('onLoadKioskHistory'), true);
  assert.equal(takeawaySrc.includes('AuditHistoryTimeline'), true);

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.equal(appSrc.includes('fetchScopedAuditLogs'), true);
  assert.equal(appSrc.includes('onLoadOpeningHistory='), true);
  assert.equal(appSrc.includes('onLoadKioskHistory='), true);
});

test('Owner Conflict Exemption & Opening PIC Field (v3.9.0): exempts Owner from opening overlaps, gates PIC to Owner/Admin, tracks diffs, and renders on Gantt', () => {
  // 1. Owner is exempt from opening overlap checks while staff/managers remain checked
  assert.equal(isOpeningOverlapExemptRole('owner'), true);
  assert.equal(isOpeningOverlapExemptRole('staff'), false);
  assert.equal(isOpeningOverlapExemptRole('chain_manager'), false);
  assert.equal(isOpeningOverlapExemptRole('admin'), false);

  const ownerUser: UserProfile = { ...makeUser('usr_owner', 'Chủ Hệ Thống'), role: 'owner' };
  const staffUser: UserProfile = { ...makeUser('usr_staff', 'Nhân Viên A'), role: 'staff' };
  const usersList = [ownerUser, staffUser];

  const opA = makeOpening({
    id: 'op_a',
    customerName: 'WinMart',
    locationName: 'WinMart Q1',
    startDate: '2026-12-05',
    endDate: '2026-12-05',
    picUserId: 'usr_staff',
    picName: 'Nhân Viên A',
  });
  const opB = makeOpening({
    id: 'op_b',
    customerName: 'Co.opmart',
    locationName: 'Co.opmart Q3',
    startDate: '2026-12-05',
    endDate: '2026-12-05',
  });

  const overlapAsgs: Assignment[] = [
    // Owner assigned to BOTH op_a & op_b at the same date & session -> ZERO overlap conflict!
    makeAssignment({ id: 'a_o1', openingId: 'op_a', userId: 'usr_owner', workDate: '2026-12-05', session: 'full_day' }),
    makeAssignment({ id: 'a_o2', openingId: 'op_b', userId: 'usr_owner', workDate: '2026-12-05', session: 'morning' }),
    // Staff assigned to BOTH op_a & op_b at the same date & session -> MUST report overlap conflict!
    makeAssignment({ id: 'a_s1', openingId: 'op_a', userId: 'usr_staff', workDate: '2026-12-05', session: 'full_day' }),
    makeAssignment({ id: 'a_s2', openingId: 'op_b', userId: 'usr_staff', workDate: '2026-12-05', session: 'afternoon' }),
  ];

  const { conflicts, conflictedAssignmentIds } = computeConflicts(overlapAsgs, [opA, opB], usersList);
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].userId, 'usr_staff');
  assert.equal(conflictedAssignmentIds.has('a_o1'), false);
  assert.equal(conflictedAssignmentIds.has('a_o2'), false);
  assert.equal(conflictedAssignmentIds.has('a_s1'), true);
  assert.equal(conflictedAssignmentIds.has('a_s2'), true);

  // Submission-time conflicts also exempt Owner while preserving staff overlap & Owner Day-Off warnings
  const submitConflicts = collectSubmissionConflicts({
    staffSchedule: [
      { userId: 'usr_owner', workDate: '2026-12-05', session: 'morning' },
      { userId: 'usr_staff', workDate: '2026-12-05', session: 'morning' },
    ],
    allOpenings: [opA],
    allAssignments: [
      makeAssignment({ id: 'a_o1', openingId: 'op_a', userId: 'usr_owner', workDate: '2026-12-05', session: 'full_day' }),
      makeAssignment({ id: 'a_s1', openingId: 'op_a', userId: 'usr_staff', workDate: '2026-12-05', session: 'full_day' }),
    ],
    users: usersList,
    excludeOpeningId: 'op_b',
  });
  assert.equal(submitConflicts.length, 1);
  assert.equal(submitConflicts[0].userId, 'usr_staff');

  const ownerDayOffs = collectDayOffConflicts({
    staffSchedule: [{ userId: 'usr_owner', workDate: '2026-12-05', session: 'morning' }],
    dayOffs: [
      {
        id: 'do_owner',
        userId: 'usr_owner',
        workDate: '2026-12-05',
        session: 'full_day',
        reason: 'Nghỉ phép',
        createdByUserId: 'usr_owner',
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-01T00:00:00Z',
      },
    ],
    users: usersList,
  });
  assert.equal(ownerDayOffs.length, 1, 'Day-off conflicts must still warn for Owner');

  // evaluateStaffSchedulingStatus skips sameSessionConflicts for Owner while keeping informational otherSchedules
  const ownerSlotEval = evaluateStaffSchedulingStatus({
    isSelected: true,
    dateSequence: ['2026-12-05'],
    defaultSessions: ['full_day'],
    existingByDate: new Map([
      [
        '2026-12-05',
        [
          {
            openingId: 'op_a',
            openingName: 'WinMart (WinMart Q1)',
            workDate: '2026-12-05',
            session: 'morning',
          },
        ],
      ],
    ]),
    skipSameSessionConflicts: true,
  });
  assert.equal(ownerSlotEval.sameSessionConflicts.length, 0);
  assert.equal(ownerSlotEval.otherSchedules.length, 1);

  // 2. mapOpeningDoc & search filter support picUserId and picName
  const mappedPicOp = mapOpeningDoc({
    id: 'op_pic_map',
    data: () => ({
      customerName: 'WinMart',
      locationName: 'WinMart Q2',
      address: '10 Thảo Điền',
      lat: null,
      lng: null,
      mapsUrl: '',
      startDate: '2026-12-05',
      endDate: '2026-12-05',
      notes: '',
      picUserId: 'usr_pic_1',
      picName: 'Trần Minh Phúc',
      status: 'active',
      createdBy: 'usr_owner',
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    }),
  });
  assert.equal(mappedPicOp.picUserId, 'usr_pic_1');
  assert.equal(mappedPicOp.picName, 'Trần Minh Phúc');

  const searchByPic = filterScheduleForDisplayAndExport({
    openings: [mappedPicOp, opB],
    assignments: [],
    users: usersList,
    conflicts: [],
    onlyMySchedule: false,
    showCancelled: false,
    searchQuery: 'Minh Phúc',
    currentUserId: 'usr_owner',
  });
  assert.deepEqual(searchByPic.filteredOpenings.map((o) => o.id), ['op_pic_map']);

  // 3. computeOpeningChanges tracks PIC diff (set, reassign, clear)
  const setPicDiff = computeOpeningChanges(opB, {
    customerName: opB.customerName,
    locationName: opB.locationName,
    address: opB.address,
    startDate: opB.startDate,
    endDate: opB.endDate,
    notes: opB.notes,
    picName: 'Trần Minh Phúc',
  });
  assert.equal(
    setPicDiff.some((c) => c.field === 'picUserId' && c.before === '(trống)' && c.after === 'Trần Minh Phúc'),
    true
  );

  const clearPicDiff = computeOpeningChanges(mappedPicOp, {
    customerName: mappedPicOp.customerName,
    locationName: mappedPicOp.locationName,
    address: mappedPicOp.address,
    startDate: mappedPicOp.startDate,
    endDate: mappedPicOp.endDate,
    notes: mappedPicOp.notes,
    picName: '',
  });
  assert.equal(
    clearPicDiff.some((c) => c.field === 'picUserId' && c.before === 'Trần Minh Phúc' && c.after === '(trống)'),
    true
  );

  // 4. End-to-end wiring checks across rules, blueprint, sync, drawers, Gantt, export, and App
  const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.equal(rulesSrc.includes('function isValidActiveOwnerPic(data)'), true);
  assert.equal(rulesSrc.includes("targetStaffData(data.picUserId).role == 'owner'"), true);
  assert.equal(rulesSrc.includes('targetStaffData(data.picUserId).isActive == true'), true);
  assert.equal(rulesSrc.includes('function openingPicUnchanged()'), true);
  assert.equal(rulesSrc.includes("'picUserId', 'picName'"), true);
  assert.equal(rulesSrc.includes('(isOwnerOrAdmin() || isEmptyOpeningPic(incoming()))'), false);

  const blueprintSrc = fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8');
  assert.equal(blueprintSrc.includes('"picUserId"'), true);
  assert.equal(blueprintSrc.includes('"picName"'), true);
  assert.equal(blueprintSrc.includes('active Owner serving as person in charge (PIC)'), true);

  const syncSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useRealtimeSync.ts'), 'utf8');
  assert.equal(syncSrc.includes('updateOpeningPic'), true);
  assert.equal(syncSrc.includes("normalizeUserRole(picStaff.role) !== 'owner'"), true);
  assert.equal(syncSrc.includes('vai trò Owner đang hoạt động'), true);

  const formSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/OpeningFormDrawer.tsx'), 'utf8');
  assert.equal(formSrc.includes('canSelectPic'), true);
  assert.equal(formSrc.includes("u.isActive && u.role === 'owner'"), true);
  assert.equal(formSrc.includes('Người phụ trách (PIC)'), true);
  assert.equal(formSrc.includes('skipSameSessionConflicts: isOwnerOverlapExempt'), true);

  const detailSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/OpeningDetailDrawer.tsx'), 'utf8');
  assert.equal(detailSrc.includes('onUpdatePic'), true);
  assert.equal(detailSrc.includes("u.isActive && u.role === 'owner'"), true);
  assert.equal(detailSrc.includes('Người phụ trách (PIC)'), true);

  const ganttSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GanttTimelineView.tsx'), 'utf8');
  assert.equal(ganttSrc.includes('const laneHeight = 56;'), true);
  assert.equal(ganttSrc.includes('const eventRowHeight = 62;'), true);
  assert.equal(ganttSrc.includes('{bar.opening.picName && ('), true);
  assert.equal(ganttSrc.includes('PIC: {bar.opening.picName}'), true);
  assert.equal(ganttSrc.includes('{opening.picName && ('), true);
  assert.equal(ganttSrc.includes('PIC: {opening.picName}'), true);
  assert.equal(ganttSrc.includes('PIC: {op.picName}'), true);
  assert.equal(ganttSrc.includes('` · PIC: ${bar.opening.picName}`'), true);
  assert.equal(
    ganttSrc.includes("`${bar.totalDaysAtLocation}n · ${bar.sessionsSummary}`}\n          {bar.hasConflict ? ' · TRÙNG' : ''}"),
    true
  );

  const exportSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/utils/exportReports.ts'), 'utf8');
  assert.equal(exportSrc.includes("'Người phụ trách (PIC)'"), true);

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.equal(appSrc.includes('sessionCapabilities.isActive && sessionCapabilities.canScheduleOpenings'), true);
  assert.equal(appSrc.includes('canSelectPic={canSelectPic}'), true);
  assert.equal(appSrc.includes('onUpdatePic={updateOpeningPic}'), true);
});

test('Security Audit v3.8.2 Remediation (F1-F9) & Cleanup: blocks sensitive dev paths, enforces strict prod CSP & satellite map tiles, stops push SSRF, hardens audit logging, migrates to exceljs, and removes junk', () => {
  // F1: Sensitive path matcher blocks DB, server sources, rules, scripts, tests, .env, .git, and Vite /@fs/ escapes
  const blockedPaths = [
    '/data/app.db',
    '/data/app.db-wal',
    '/server.ts',
    '/firestore.rules',
    '/src/server/securityHardening.ts',
    '/scripts/rotate-vapid.ts',
    '/tests/securityAndSchedule.test.ts',
    '/.env',
    '/.env.example',
    '/.git/config',
    '/package.json',
    '/firebase-applet-config.json',
    '/foo/../server.ts',
    '/%2fdata/app.db',
    '/@fs/app/applet/server.ts',
  ];
  for (const p of blockedPaths) {
    assert.equal(isSensitiveServerPath(p), true, `Expected sensitive path to be blocked: ${p}`);
  }

  const allowedPaths = [
    '/',
    '/index.html',
    '/theme-init.js',
    '/src/main.tsx',
    '/src/App.tsx',
    '/assets/aistudio/Logo_HCN_Coffee_94717708.png',
    '/api/health',
    '/manifest.webmanifest',
    '/node_modules/.vite/deps/react.js?v=123',
    '/node_modules/vite/dist/client/env.mjs',
    '/@id/__x00__virtual:firebase-client-config',
  ];
  for (const p of allowedPaths) {
    assert.equal(isSensitiveServerPath(p), false, `Expected public/client path to remain accessible: ${p}`);
  }
  assert.equal(
    isSensitiveServerPath('/node_modules/.vite/deps/react.js', { isProduction: true }),
    true,
    'Production mode must block /node_modules/ requests'
  );

  const viteSrc = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf8');
  assert.equal(viteSrc.includes('deny:'), true);
  assert.equal(viteSrc.includes("**/data/**"), true);
  assert.equal(viteSrc.includes("**/server.ts"), true);
  assert.equal(viteSrc.includes("**/firestore.rules*"), true);

  // F3: Production CSP removes script-src 'unsafe-inline', adds ArcGIS satellite tiles, and trims unused connect-src hosts
  const prodCsp = buildContentSecurityPolicy(true);
  const scriptSrcDirective = prodCsp.split('; ').find((d) => d.startsWith('script-src ')) || '';
  const imgSrcDirective = prodCsp.split('; ').find((d) => d.startsWith('img-src ')) || '';
  const connectSrcDirective = prodCsp.split('; ').find((d) => d.startsWith('connect-src ')) || '';
  assert.equal(scriptSrcDirective.includes("'unsafe-inline'"), false, 'Prod CSP script-src must disallow unsafe-inline');
  assert.equal(imgSrcDirective.includes('https://server.arcgisonline.com'), true, 'CSP img-src must allow ArcGIS satellite tiles');
  assert.equal(connectSrcDirective.includes('cloudfunctions.net'), false, 'CSP connect-src must remove unused cloudfunctions.net');
  assert.equal(connectSrcDirective.includes('nominatim.openstreetmap.org'), false, 'Browser must not connect directly to nominatim');
  assert.equal(connectSrcDirective.includes('photon.komoot.io'), false, 'Browser must not connect directly to photon');

  const htmlSrc = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  assert.equal(htmlSrc.includes('<script src="/theme-init.js"></script>'), true);
  assert.equal(/<script(?![^>]*\bsrc=)/i.test(htmlSrc), false, 'index.html must contain zero inline <script> tags');
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'public/theme-init.js')), true);

  // F5: Web Push SSRF allowlist rejects non-HTTPS, custom ports, embedded creds, lookalikes, and internal IPs
  assert.equal(ALLOWED_PUSH_HOSTS.includes('fcm.googleapis.com'), true);
  assert.equal(isAllowedPushEndpoint('https://fcm.googleapis.com/fcm/send/abc123'), true);
  assert.equal(isAllowedPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/xyz'), true);
  assert.equal(isAllowedPushEndpoint('https://web.push.apple.com/Qabcdef'), true);
  assert.equal(isAllowedPushEndpoint('https://wns2-sg2p.notify.windows.com/?token=123'), true);

  assert.equal(isAllowedPushEndpoint('http://fcm.googleapis.com/fcm/send/abc'), false);
  assert.equal(isAllowedPushEndpoint('https://fcm.googleapis.com:8443/fcm/send/abc'), false);
  assert.equal(isAllowedPushEndpoint('https://user:pass@fcm.googleapis.com/fcm/send/abc'), false);
  assert.equal(isAllowedPushEndpoint('https://fcm.googleapis.com.evil.com/fcm/send/abc'), false);
  assert.equal(isAllowedPushEndpoint('https://127.0.0.1/hook'), false);
  assert.equal(isAllowedPushEndpoint('https://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isAllowedPushEndpoint('https://example.com/push'), false);

  // F2 & F6: Audit log retention constants, Cloud Logging output, and scoped write enforcement
  assert.equal(AUDIT_LOG_RETENTION_DAYS, 90);
  assert.equal(AUDIT_LOG_MAX_ROWS, 5000);
  assert.equal(AUDIT_LOG_DAILY_QUOTA_PER_USER, 400);

  assert.equal(
    canActorWriteScopedAuditTarget({
      caller: {
        role: 'store_manager',
        canApproveGoogleLink: false,
        canManageTakeawayChain: false,
        assignedStoreIds: ['str_1'],
        assignedKioskIds: ['ksk_1'],
      },
      actionType: 'kiosk_update',
      storeId: 'str_2',
      kioskId: 'ksk_2',
    }),
    false
  );
  assert.equal(
    canActorWriteScopedAuditTarget({
      caller: {
        role: 'store_manager',
        canApproveGoogleLink: false,
        canManageTakeawayChain: false,
        assignedStoreIds: ['str_1'],
        assignedKioskIds: ['ksk_1'],
      },
      actionType: 'kiosk_update',
      storeId: 'str_1',
      kioskId: 'ksk_1',
    }),
    true
  );

  // F1/F2/F5/F6/F8/F9 wiring checks in server.ts, package.json, useRealtimeSync.ts & repo hygiene
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.equal(serverSrc.includes('isSensitiveServerPath'), true);
  assert.equal(serverSrc.includes('isAllowedPushEndpoint'), true);
  assert.equal(serverSrc.includes('pruneAuditLogsRetention'), true);
  assert.equal(serverSrc.includes('emitStructuredAuditLog'), true);
  assert.equal(serverSrc.includes("severity: 'NOTICE'"), true);
  assert.equal(serverSrc.includes('canActorWriteScopedAuditTarget'), true);
  assert.equal(serverSrc.includes('/api/legacy-export'), false);
  assert.equal(serverSrc.includes('readLegacySqliteSnapshot'), false);

  const syncSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useRealtimeSync.ts'), 'utf8');
  assert.equal(syncSrc.includes('/api/legacy-export'), false);

  const exportSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/utils/exportReports.ts'), 'utf8');
  assert.equal(exportSrc.includes('new ExcelJS.Workbook()'), true);
  assert.equal(exportSrc.includes('xlsx'), true); // .xlsx MIME / method only, no sheetjs import
  assert.equal(exportSrc.includes("import('xlsx')"), false);

  const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8')) as {
    scripts?: Record<string, string>;
    dependencies?: Record<string, string>;
  };
  assert.equal(pkg.scripts?.start, 'NODE_ENV=production node server.ts');
  assert.equal(pkg.scripts?.['test:rules']?.includes('npx --yes firebase-tools@15'), true);
  assert.equal(Boolean(pkg.dependencies?.exceljs), true);
  assert.equal(Boolean(pkg.dependencies?.xlsx), false);
  assert.equal(Boolean(pkg.dependencies?.['@google/genai']), false);
  assert.equal(Boolean(pkg.dependencies?.['@vis.gl/react-google-maps']), false);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'favicon.ico')), false, 'Duplicate root favicon.ico must be deleted');

  // F7: Lean Firebase client config injection (unblocking Preview) & unused key/CSP cleanup
  const fbConfig = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8')) as Record<string, unknown>;
  assert.equal(Boolean(fbConfig.projectId && fbConfig.appId && fbConfig.apiKey && fbConfig.firestoreDatabaseId), true);
  assert.equal(String(fbConfig.recaptchaSiteKey || ''), '', 'recaptchaSiteKey must remain empty/disabled');
  assert.equal(String(fbConfig.measurementId || ''), '', 'measurementId must remain empty/disabled');

  const fbClientSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/firebase.ts'), 'utf8');
  assert.equal(fbClientSrc.includes("from 'virtual:firebase-client-config'"), true, 'firebase.ts must import virtual:firebase-client-config');
  assert.equal(fbClientSrc.includes('firebase-applet-config.json'), false, 'firebase.ts must not trigger direct HTTP JSON module import in Vite dev/Preview');
  assert.equal(fbClientSrc.includes('initializeAppCheck'), false, 'Unused App Check code must be removed');
  assert.equal(viteSrc.includes('virtual:firebase-client-config'), true, 'vite.config.ts must serve virtual:firebase-client-config');
  assert.equal(viteSrc.includes('**/firebase-applet-config.json'), true, 'vite.config.ts must keep raw firebase-applet-config.json blocked in fs.deny');

  assert.equal(scriptSrcDirective.includes('https://www.google.com/recaptcha/'), false, 'CSP script-src must omit unused recaptcha');
  assert.equal(connectSrcDirective.includes('https://www.google.com/recaptcha/'), false, 'CSP connect-src must omit unused recaptcha');
  assert.equal(connectSrcDirective.includes('https://maps.googleapis.com'), false, 'CSP connect-src must omit unused maps.googleapis.com');
  assert.equal(imgSrcDirective.includes('https://maps.gstatic.com'), false, 'CSP img-src must omit unused maps.gstatic.com');

  const envExampleSrc = fs.readFileSync(path.resolve(process.cwd(), '.env.example'), 'utf8');
  assert.equal(envExampleSrc.includes('GEMINI_API_KEY'), false, '.env.example must omit unused GEMINI_API_KEY');
  assert.equal(envExampleSrc.includes('GOOGLE_MAPS_API_KEY'), false, '.env.example must omit unused GOOGLE_MAPS_API_KEY');
  assert.equal(serverSrc.includes('SERVER_MAPS_API_KEY'), false, 'server.ts must omit unused SERVER_MAPS_API_KEY');

  assert.equal(syncSrc.includes('withTimeout('), true);
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.equal(appSrc.includes('bootTimedOut'), true);
});

test('Optional opening location warnings, morning default session, and permanent audit logs >= 90 days', () => {
  // 1. Optional location combinations
  const bothMissing = getOpeningLocationMissingInfo({
    address: '   ',
    lat: null,
    lng: null,
  });
  assert.deepEqual(bothMissing, {
    missingAddress: true,
    missingCoords: true,
    isMissingLocation: true,
    summaryLabel: 'Chưa có địa chỉ & tọa độ',
  });
  assert.equal(hasValidOpeningCoords({ lat: null, lng: null }), false);
  assert.equal(
    hasNavigableOpeningLocation({ address: '', lat: null, lng: null, mapsUrl: '' }),
    false
  );
  assert.equal(
    getGoogleMapsOpenUrl({ address: '', lat: null, lng: null, mapsUrl: '' }),
    ''
  );
  assert.equal(
    getGoogleMapsDirectionsUrl({ address: '', lat: null, lng: null }),
    ''
  );

  const missingCoordsOnly = getOpeningLocationMissingInfo({
    address: '123 Nguyễn Huệ, Quận 1',
    lat: null,
    lng: null,
  });
  assert.equal(missingCoordsOnly.missingAddress, false);
  assert.equal(missingCoordsOnly.missingCoords, true);
  assert.equal(missingCoordsOnly.isMissingLocation, true);
  assert.equal(missingCoordsOnly.summaryLabel, 'Chưa có tọa độ bản đồ');
  assert.equal(
    hasNavigableOpeningLocation({ address: '123 Nguyễn Huệ, Quận 1', lat: null, lng: null, mapsUrl: '' }),
    true
  );

  const missingAddressOnly = getOpeningLocationMissingInfo({
    address: '',
    lat: 10.775,
    lng: 106.701,
  });
  assert.equal(missingAddressOnly.missingAddress, true);
  assert.equal(missingAddressOnly.missingCoords, false);
  assert.equal(missingAddressOnly.isMissingLocation, true);
  assert.equal(missingAddressOnly.summaryLabel, 'Chưa có địa chỉ');

  const completeLocation = getOpeningLocationMissingInfo({
    address: '123 Nguyễn Huệ, Quận 1',
    lat: 10.775,
    lng: 106.701,
  });
  assert.equal(completeLocation.isMissingLocation, false);
  assert.equal(completeLocation.summaryLabel, '');

  // 2. Opening form defaults to morning & allows empty address
  const drawerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/OpeningFormDrawer.tsx'), 'utf8');
  assert.equal(drawerSrc.includes("defaultSessions, setDefaultSessions] = useState<WorkSession[]>(['morning'])"), true);
  assert.equal(drawerSrc.includes("setDefaultSessions(['morning'])"), true);
  assert.equal(drawerSrc.includes('addressRequired={false}'), true);
  assert.equal(drawerSrc.includes('if (!address.trim())'), false);

  const ganttSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GanttTimelineView.tsx'), 'utf8');
  assert.equal(ganttSrc.includes('getOpeningLocationMissingInfo'), true);
  const detailSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/OpeningDetailDrawer.tsx'), 'utf8');
  assert.equal(detailSrc.includes('Cập nhật vị trí'), true);

  // 3. Rules & server/client permanent audit retention + >=90d pagination
  const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.equal(rulesSrc.includes('isStr(data.address, 0, 400)'), true);
  assert.equal(rulesSrc.includes('allow update, delete: if false;'), true);

  assert.equal(AUDIT_LOG_PERMANENT_RETENTION, true);
  assert.equal(AUDIT_LOG_DEFAULT_DISPLAY_DAYS, 90);
  const validatedAudit = validateAuditLogPayload({
    id: 'log_abc123def456',
    actionType: 'opening_create',
    targetType: 'opening',
    targetId: 'op_1',
    summary: 'Tạo lịch khai trương không cần địa chỉ ban đầu',
  });
  assert.ok(validatedAudit);
  assert.equal(validatedAudit.id, 'log_abc123def456');

  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.equal(serverSrc.includes('DELETE FROM audit_logs'), false);
  assert.equal(serverSrc.includes("retentionMode: 'permanent'"), true);

  const manyLogs = Array.from({ length: 320 }, (_, idx) => ({
    id: `log_${idx}`,
    actorUid: 'u1',
    actorUserId: 'staff_1',
    actorName: 'Admin',
    actorRole: 'admin' as const,
    module: 'opening' as const,
    actionType: 'opening_create' as const,
    targetType: 'opening' as const,
    targetId: `op_${idx}`,
    targetLabel: `Op ${idx}`,
    summary: `Summary ${idx}`,
    createdAt: new Date(Date.now() - idx * 60_000).toISOString(),
  }));
  assert.equal(sortAuditLogsList(manyLogs).length, 320);

  const syncSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useRealtimeSync.ts'), 'utf8');
  assert.equal(syncSrc.includes("setDoc(doc(db, 'auditLogs', auditId), firestorePayload)"), true);
  assert.equal(syncSrc.includes('loadMoreOlderAuditLogs'), true);

  const configSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ConfigWorkspaceView.tsx'), 'utf8');
  assert.equal(configSrc.includes('Tải thêm nhật ký cũ hơn'), true);
  assert.equal(configSrc.includes("label: '90 ngày'"), true);
});

test('Phase 3: Employee code config, auto-generation, duplicate guards, and staff filter/sort', () => {
  // 1. Prefix, separator, config normalization, formatting
  assert.equal(normalizeStaffCodePrefix(' nhân viên _ 1! '), 'NHANVIEN1');
  assert.equal(normalizeStaffCodePrefix('đt-9'), 'DT9');
  assert.equal(normalizeStaffCodePrefix('   '), 'NV');
  assert.equal(normalizeStaffCodeSeparator('_'), '_');
  assert.equal(normalizeStaffCodeSeparator(''), '');
  assert.equal(normalizeStaffCodeSeparator('/'), '-');

  const cfg = normalizeStaffCodeConfig({
    enabled: true,
    prefix: 'HCN',
    separator: '-',
    padLength: 4,
    nextSequence: 12,
  });
  assert.equal(formatStaffCode(12, cfg), 'HCN-0012');
  assert.equal(formatStaffCode(1, { prefix: 'NV', separator: '', padLength: 3 }), 'NV001');
  assert.equal(DEFAULT_STAFF_CODE_CONFIG.prefix, 'NV');
  assert.equal(formatStaffCode(1, DEFAULT_STAFF_CODE_CONFIG), 'NV-0001');

  assert.equal(normalizeStaffCodeInput('  nv-0015  '), 'NV-0015');
  assert.equal(normalizeStaffCodeInput(''), '');
  assert.throws(() => normalizeStaffCodeInput('NV@001'));

  const mappedDefaultCfg = mapStaffCodeConfigDoc({ id: 'staffCode', data: () => ({}) });
  assert.equal(mappedDefaultCfg.prefix, 'NV');
  assert.equal(mappedDefaultCfg.padLength, 4);
  assert.equal(mappedDefaultCfg.nextSequence, 1);

  // 2. Duplicate check and auto-skip used sequence numbers
  const existingUsers: UserProfile[] = [
    {
      ...makeUser('u1', 'Nguyễn Văn An'),
      staffCode: 'NV-0001',
      role: 'staff',
      assignedStoreIds: ['str_1'],
      storeId: 'str_1',
      department: 'Pha chế',
      phone: '0901111111',
      linkedUid: 'uid_1',
      linkedEmail: 'an@example.com',
      createdAt: '2026-03-01T08:00:00Z',
    },
    {
      ...makeUser('u2', 'Trần Thị Bình'),
      staffCode: 'NV-0002',
      role: 'store_manager',
      assignedStoreIds: ['str_2'],
      storeId: 'str_2',
      department: 'Vận hành',
      phone: '0902222222',
      linkedUid: '',
      createdAt: '2026-03-05T08:00:00Z',
    },
    {
      ...makeUser('u3', 'Lê Minh Cường'),
      staffCode: 'NV-0010',
      role: 'staff',
      assignedStoreIds: [],
      storeId: '',
      department: 'Kho',
      phone: '0903333333',
      isActive: false,
      linkedUid: 'uid_3',
      createdAt: '2026-03-10T08:00:00Z',
    },
  ];

  assert.equal(isDuplicateStaffCode('nv-0001', existingUsers), true);
  assert.equal(isDuplicateStaffCode('nv-0001', existingUsers, 'u1'), false);
  assert.equal(isDuplicateStaffCode('NV-0099', existingUsers), false);

  const nextFrom1 = computeNextAvailableStaffCode(
    { ...DEFAULT_STAFF_CODE_CONFIG, nextSequence: 1 },
    existingUsers
  );
  assert.equal(nextFrom1.code, 'NV-0003');
  assert.equal(nextFrom1.sequenceUsed, 3);
  assert.equal(nextFrom1.nextSequence, 4);

  const nextFrom10 = computeNextAvailableStaffCode(
    { ...DEFAULT_STAFF_CODE_CONFIG, nextSequence: 10 },
    existingUsers
  );
  assert.equal(nextFrom10.code, 'NV-0011');
  assert.equal(nextFrom10.nextSequence, 12);

  // 3. Search, filter & sort users
  assert.equal(
    filterAndSortUsers(existingUsers, { search: 'NV-0010' }).map((u) => u.id).join(','),
    'u3'
  );
  assert.equal(
    filterAndSortUsers(existingUsers, { search: '0902222' }).map((u) => u.id).join(','),
    'u2'
  );
  assert.equal(
    filterAndSortUsers(existingUsers, { search: 'an@example.com' }).map((u) => u.id).join(','),
    'u1'
  );
  assert.equal(
    filterAndSortUsers(existingUsers, { roleFilter: 'store_manager' }).map((u) => u.id).join(','),
    'u2'
  );
  assert.equal(
    filterAndSortUsers(existingUsers, { storeFilter: '__unassigned__' }).map((u) => u.id).join(','),
    'u3'
  );
  assert.equal(
    filterAndSortUsers(existingUsers, { storeFilter: 'str_1' }).map((u) => u.id).join(','),
    'u1'
  );
  assert.equal(
    filterAndSortUsers(existingUsers, { statusFilter: 'locked' }).map((u) => u.id).join(','),
    'u3'
  );
  assert.equal(
    filterAndSortUsers(existingUsers, { statusFilter: 'unlinked' }).map((u) => u.id).join(','),
    'u2'
  );
  assert.equal(
    filterAndSortUsers(existingUsers, { statusFilter: 'active' }).length,
    2
  );
  assert.equal(
    filterAndSortUsers(existingUsers, { sortBy: 'code_asc' }).map((u) => u.staffCode).join(','),
    'NV-0001,NV-0002,NV-0010'
  );
  assert.equal(
    filterAndSortUsers(existingUsers, { sortBy: 'code_desc' }).map((u) => u.staffCode).join(','),
    'NV-0010,NV-0002,NV-0001'
  );
  assert.equal(
    filterAndSortUsers(existingUsers, { sortBy: 'name_asc' }).map((u) => u.id).join(','),
    'u1,u2,u3'
  );
  assert.equal(
    filterAndSortUsers(existingUsers, { sortBy: 'name_desc' }).map((u) => u.id).join(','),
    'u3,u2,u1'
  );
  assert.equal(
    filterAndSortUsers(existingUsers, { sortBy: 'newest' }).map((u) => u.id).join(','),
    'u3,u2,u1'
  );
});

test('Phase 3: Supplemental attendance adjustments & salary advance validation, scoping, and audit guards', () => {
  // 1. Salary advance validation & currency formatting
  assert.equal(MIN_SALARY_ADVANCE_VND, 10_000);
  assert.equal(MAX_SALARY_ADVANCE_VND, 100_000_000);
  assert.equal(validateSalaryAdvanceAmount(500_000), 500_000);
  assert.throws(() => validateSalaryAdvanceAmount(9_999));
  assert.throws(() => validateSalaryAdvanceAmount(100_000_001));
  assert.throws(() => validateSalaryAdvanceAmount(50_000.5));
  assert.equal(validateTargetMonthYM('2026-12'), '2026-12');
  assert.throws(() => validateTargetMonthYM('2026-13'));
  assert.throws(() => validateTargetMonthYM('12/2026'));
  assert.ok(formatCurrencyVND(1_500_000).includes('1.500.000'));

  // 2. Role & scoped review authorization (anti-self-approval + store/kiosk scoping)
  assert.equal(canApproveSalaryAdvanceRole('admin'), true);
  assert.equal(canApproveSalaryAdvanceRole('owner'), true);
  assert.equal(canApproveSalaryAdvanceRole('chain_manager'), true);
  assert.equal(canApproveSalaryAdvanceRole('store_manager'), true);
  assert.equal(canApproveSalaryAdvanceRole('shop_manager'), false);
  assert.equal(canApproveSalaryAdvanceRole('staff'), false);

  // Strict anti-self-approval even for admin
  assert.equal(
    canManagerReviewScopedRequest({
      actorUid: 'uid_admin',
      actorRole: 'admin',
      requesterUid: 'uid_admin',
      requestStoreId: 'str_1',
    }),
    false
  );
  // Owner approves across stores for other users
  assert.equal(
    canManagerReviewScopedRequest({
      actorUid: 'uid_owner',
      actorRole: 'owner',
      requesterUid: 'uid_staff',
      requestStoreId: 'str_9',
    }),
    true
  );
  // Store manager in-scope vs out-of-scope
  assert.equal(
    canManagerReviewScopedRequest({
      actorUid: 'uid_sm',
      actorRole: 'store_manager',
      actorAssignedStoreIds: ['str_1'],
      actorAssignedKioskIds: ['ksk_1'],
      requesterUid: 'uid_staff',
      requestStoreId: 'str_1',
      requestKioskId: 'ksk_2',
    }),
    true
  );
  assert.equal(
    canManagerReviewScopedRequest({
      actorUid: 'uid_sm',
      actorRole: 'store_manager',
      actorAssignedStoreIds: ['str_1'],
      actorAssignedKioskIds: ['ksk_1'],
      requesterUid: 'uid_staff',
      requestStoreId: 'str_2',
      requestKioskId: 'ksk_9',
    }),
    false
  );
  // Chain manager without explicit store filter has global takeaway review scope
  assert.equal(
    canManagerReviewScopedRequest({
      actorUid: 'uid_cm',
      actorRole: 'chain_manager',
      actorAssignedStoreIds: [],
      actorAssignedKioskIds: [],
      requesterUid: 'uid_staff',
      requestStoreId: 'str_any',
    }),
    true
  );

  // 3. Supplemental attendance labels, duration & overnight timestamp calculation
  assert.equal(attendanceAdjustmentStatusLabel('pending'), 'Chờ duyệt');
  assert.equal(attendanceAdjustmentStatusLabel('approved'), 'Đã duyệt');
  assert.equal(attendanceAdjustmentStatusLabel('rejected'), 'Từ chối');
  assert.equal(attendanceAdjustmentStatusLabel('cancelled'), 'Đã hủy');
  assert.equal(attendanceAdjustmentTargetLabel('check_in'), 'Thiếu giờ vào (Check-in)');
  assert.equal(attendanceAdjustmentTargetLabel('check_out'), 'Thiếu giờ ra (Check-out)');
  assert.equal(attendanceAdjustmentTargetLabel('both'), 'Cả vào & ra');
  assert.equal(attendanceAdjustmentTypeLabel('scheduled_shift'), 'Ca đã xếp lịch');
  assert.equal(attendanceAdjustmentTypeLabel('unscheduled_shift'), 'Ca làm phát sinh');
  assert.equal(salaryAdvanceStatusLabel('disbursed'), 'Đã chi');

  assert.equal(formatDurationFromHHmm('07:00', '12:00'), '5 giờ');
  assert.equal(formatDurationFromHHmm('07:00', '11:30'), '4g 30p');
  assert.equal(formatDurationFromHHmm('22:00', '02:00'), '4 giờ');
  const startDt = buildLocalDateTimestamp('2026-12-07', '22:00');
  const overnightEndDt = buildLocalDateTimestamp('2026-12-07', '02:00', { startHHmm: '22:00' });
  assert.equal(overnightEndDt.getDate() !== startDt.getDate(), true);
  assert.equal(Math.round((overnightEndDt.getTime() - startDt.getTime()) / 3_600_000), 4);

  // 4. Mappers & sort stability
  const mappedAdj1 = mapAttendanceAdjustmentDoc({
    id: 'adj_1',
    data: () => ({
      requestType: 'unscheduled_shift',
      userId: 'u1',
      userUid: 'uid_1',
      userName: 'An',
      userCode: 'NV-0001',
      storeId: 'str_1',
      kioskId: 'ksk_1',
      workDate: '2026-12-06',
      shiftName: 'Ca phát sinh chiều',
      adjustmentTarget: 'both',
      proposedCheckInTime: '13:30',
      proposedCheckOutTime: '18:00',
      reason: 'Hỗ trợ quầy đông khách',
      status: 'approved',
      createdAt: '2026-12-06T12:00:00Z',
      updatedAt: '2026-12-06T12:10:00Z',
    }),
  });
  const mappedAdj2 = mapAttendanceAdjustmentDoc({
    id: 'adj_2',
    data: () => ({
      requestType: 'scheduled_shift',
      userId: 'u1',
      userUid: 'uid_1',
      userName: 'An',
      workDate: '2026-12-05',
      adjustmentTarget: 'check_out',
      proposedCheckOutTime: '12:00',
      reason: 'Quên bấm check-out',
      status: 'pending',
      createdAt: '2026-12-05T12:00:00Z',
      updatedAt: '2026-12-05T12:00:00Z',
    }),
  });
  assert.equal(
    sortAttendanceAdjustmentsList([mappedAdj1, mappedAdj2]).map((a) => a.id).join(','),
    'adj_2,adj_1'
  );

  const mappedAdv1 = mapSalaryAdvanceDoc({
    id: 'adv_1',
    data: () => ({
      userId: 'u1',
      userUid: 'uid_1',
      userName: 'An',
      userCode: 'NV-0001',
      amount: 1_500_000,
      targetMonth: '2026-12',
      reason: 'Ứng chi phí cá nhân',
      status: 'disbursed',
      createdAt: '2026-12-01T08:00:00Z',
      updatedAt: '2026-12-02T08:00:00Z',
    }),
  });
  const mappedAdv2 = mapSalaryAdvanceDoc({
    id: 'adv_2',
    data: () => ({
      userId: 'u2',
      userUid: 'uid_2',
      userName: 'Bình',
      amount: 2_000_000,
      targetMonth: '2026-12',
      reason: 'Ứng giữa kỳ',
      status: 'pending',
      createdAt: '2026-12-03T08:00:00Z',
      updatedAt: '2026-12-03T08:00:00Z',
    }),
  });
  assert.equal(
    sortSalaryAdvancesList([mappedAdv1, mappedAdv2]).map((a) => a.id).join(','),
    'adv_2,adv_1'
  );

  // 5. Audit & RBAC server hardening checks for Phase 3 actions
  const callerStaff = {
    role: 'staff' as const,
    canScheduleOpenings: false,
    canCreateStaff: false,
    canApproveGoogleLink: false,
    canManageTakeawayChain: false,
    canManageAssignedKiosks: false,
  };
  const callerShopMgr = {
    role: 'shop_manager' as const,
    canScheduleOpenings: false,
    canCreateStaff: true,
    canApproveGoogleLink: false,
    canManageTakeawayChain: false,
    canManageAssignedKiosks: false,
  };
  const callerStoreMgr = {
    role: 'store_manager' as const,
    canScheduleOpenings: false,
    canCreateStaff: true,
    canApproveGoogleLink: false,
    canManageTakeawayChain: false,
    canManageAssignedKiosks: true,
  };
  const callerOwner = {
    role: 'owner' as const,
    canScheduleOpenings: true,
    canCreateStaff: true,
    canApproveGoogleLink: false,
    canManageTakeawayChain: true,
    canManageAssignedKiosks: true,
  };
  const callerAdmin = {
    role: 'admin' as const,
    canScheduleOpenings: true,
    canCreateStaff: true,
    canApproveGoogleLink: true,
    canManageTakeawayChain: true,
    canManageAssignedKiosks: true,
  };

  assert.equal(canActorRecordAuditAction(callerStaff, 'attendance_adjust_request'), true);
  assert.equal(canActorRecordAuditAction(callerStaff, 'attendance_adjust_cancel'), true);
  assert.equal(canActorRecordAuditAction(callerStaff, 'attendance_adjust_review'), false);
  assert.equal(canActorRecordAuditAction(callerStoreMgr, 'attendance_adjust_review'), true);
  assert.equal(canActorRecordAuditAction(callerStaff, 'salary_advance_request'), true);
  assert.equal(canActorRecordAuditAction(callerStaff, 'salary_advance_review'), false);
  assert.equal(canActorRecordAuditAction(callerShopMgr, 'salary_advance_review'), false);
  assert.equal(canActorRecordAuditAction(callerStoreMgr, 'salary_advance_review'), true);
  assert.equal(canActorRecordAuditAction(callerOwner, 'salary_advance_disburse'), true);
  assert.equal(canActorRecordAuditAction(callerStoreMgr, 'staff_code_config'), false);
  assert.equal(canActorRecordAuditAction(callerAdmin, 'staff_code_config'), true);
  assert.equal(canActorRecordAuditAction(callerAdmin, 'staff_code_backfill'), true);

  assert.equal(
    canActorWriteScopedAuditTarget({
      caller: {
        role: 'staff',
        canApproveGoogleLink: false,
        canManageTakeawayChain: false,
        assignedStoreIds: ['str_1'],
        assignedKioskIds: ['ksk_1'],
      },
      actionType: 'salary_advance_request',
      storeId: 'str_1',
    }),
    true
  );
  assert.equal(
    canActorWriteScopedAuditTarget({
      caller: {
        role: 'store_manager',
        canApproveGoogleLink: false,
        canManageTakeawayChain: false,
        assignedStoreIds: ['str_1'],
        assignedKioskIds: ['ksk_1'],
      },
      actionType: 'salary_advance_review',
      storeId: 'str_2',
    }),
    false
  );
  assert.equal(
    canActorWriteScopedAuditTarget({
      caller: {
        role: 'admin',
        canApproveGoogleLink: true,
        canManageTakeawayChain: true,
        assignedStoreIds: [],
        assignedKioskIds: [],
      },
      actionType: 'staff_code_config',
    }),
    true
  );

  // 6. Audit labels & Firestore rules presence check
  assert.equal(auditActionLabel('attendance_adjust_request'), 'Đề xuất bổ sung chấm công');
  assert.equal(auditActionLabel('salary_advance_review'), 'Duyệt ứng lương');
  assert.equal(auditActionLabel('staff_code_config'), 'Cấu hình mã nhân viên');
  assert.equal(auditTargetTypeLabel('attendance_adjustment'), 'Bổ sung chấm công');
  assert.equal(auditTargetTypeLabel('salary_advance'), 'Ứng lương');
  assert.equal(auditTargetTypeLabel('staff_code_config'), 'Cấu hình mã nhân viên');

  const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.equal(rulesSrc.includes('match /attendanceAdjustmentRequests/{reqId}'), true);
  assert.equal(rulesSrc.includes('match /salaryAdvanceRequests/{reqId}'), true);
  assert.equal(rulesSrc.includes('match /appConfig/{configId}'), true);

  const blueprintSrc = fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8');
  assert.equal(blueprintSrc.includes('attendanceAdjustmentRequests'), true);
  assert.equal(blueprintSrc.includes('salaryAdvanceRequests'), true);
  assert.equal(blueprintSrc.includes('appConfig'), true);
});

test('Multi-Level Salary Advance Approval, Attendance Adjustment & Employee Hub + Floating Dock Wiring', () => {
  // 1. Role stage helpers
  assert.equal(isSalaryAdvanceStage1Role('store_manager'), true);
  assert.equal(isSalaryAdvanceStage1Role('chain_manager'), true);
  assert.equal(isSalaryAdvanceStage1Role('owner'), false);
  assert.equal(isSalaryAdvanceStage1Role('admin'), false);
  assert.equal(isSalaryAdvanceStage1Role('staff'), false);

  assert.equal(isSalaryAdvanceFinalApproverRole('owner'), true);
  assert.equal(isSalaryAdvanceFinalApproverRole('admin'), true);
  assert.equal(isSalaryAdvanceFinalApproverRole('chain_manager'), false);
  assert.equal(isSalaryAdvanceFinalApproverRole('store_manager'), false);

  const pendingReq = {
    status: 'pending' as const,
    userId: 'u_staff',
    userUid: 'uid_staff',
    storeId: 'str_1',
    kioskId: 'ksk_1',
  };
  const stage1ApprovedReq = {
    status: 'manager_approved' as const,
    userId: 'u_staff',
    userUid: 'uid_staff',
    storeId: 'str_1',
    kioskId: 'ksk_1',
  };

  // Anti-self-approval blocks requester even if manager/owner
  assert.equal(
    canActorReviewSalaryAdvanceStep({
      actorUid: 'uid_staff',
      actorRole: 'owner',
      request: pendingReq,
    }),
    null
  );

  // Scoped Store Manager gets stage1 on pending, blocked on manager_approved
  assert.equal(
    canActorReviewSalaryAdvanceStep({
      actorUid: 'uid_sm',
      actorRole: 'store_manager',
      actorAssignedStoreIds: ['str_1'],
      request: pendingReq,
    }),
    'stage1'
  );
  assert.equal(
    canActorReviewSalaryAdvanceStep({
      actorUid: 'uid_sm',
      actorRole: 'store_manager',
      actorAssignedStoreIds: ['str_1'],
      request: stage1ApprovedReq,
    }),
    null
  );
  // Out-of-scope Store Manager cannot review stage1
  assert.equal(
    canActorReviewSalaryAdvanceStep({
      actorUid: 'uid_sm_other',
      actorRole: 'store_manager',
      actorAssignedStoreIds: ['str_2'],
      request: pendingReq,
    }),
    null
  );

  // Owner & Admin get stage2 on both pending (fast-track) and manager_approved
  assert.equal(
    canActorReviewSalaryAdvanceStep({
      actorUid: 'uid_owner',
      actorRole: 'owner',
      request: pendingReq,
    }),
    'stage2'
  );
  assert.equal(
    canActorReviewSalaryAdvanceStep({
      actorUid: 'uid_owner',
      actorRole: 'owner',
      request: stage1ApprovedReq,
    }),
    'stage2'
  );
  assert.equal(
    canActorReviewSalaryAdvanceStep({
      actorUid: 'uid_admin',
      actorRole: 'admin',
      request: stage1ApprovedReq,
    }),
    'stage2'
  );

  // 2. Status label & sort order for manager_approved
  assert.equal(salaryAdvanceStatusLabel('manager_approved'), 'QL đã duyệt · Chờ Owner/Admin');
  const sorted = sortSalaryAdvancesList([
    mapSalaryAdvanceDoc({
      id: 's_disb',
      data: () => ({
        userId: 'u1',
        amount: 500_000,
        targetMonth: '2026-12',
        status: 'disbursed',
        createdAt: '2026-12-03T10:00:00Z',
        updatedAt: '2026-12-03T10:00:00Z',
      }),
    }),
    mapSalaryAdvanceDoc({
      id: 's_mgr',
      data: () => ({
        userId: 'u1',
        amount: 500_000,
        targetMonth: '2026-12',
        status: 'manager_approved',
        createdAt: '2026-12-01T10:00:00Z',
        updatedAt: '2026-12-01T10:00:00Z',
      }),
    }),
    mapSalaryAdvanceDoc({
      id: 's_pend',
      data: () => ({
        userId: 'u1',
        amount: 500_000,
        targetMonth: '2026-12',
        status: 'pending',
        createdAt: '2026-12-02T10:00:00Z',
        updatedAt: '2026-12-02T10:00:00Z',
      }),
    }),
  ]);
  assert.equal(sorted.map((r) => r.id).join(','), 's_pend,s_mgr,s_disb');

  // 3. Firestore rules & blueprint multi-level invariants
  const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.equal(rulesSrc.includes('canReviewSalaryAdvanceFinal'), true);
  assert.equal(rulesSrc.includes("'manager_approved'"), true);
  assert.equal(rulesSrc.includes('managerReviewedByUid'), true);

  const blueprintSrc = fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8');
  assert.equal(blueprintSrc.includes('"manager_approved"'), true);

  // 4. UI wiring for StaffAttendanceHub, TasksDirectoryView, AccountProfileView, FloatingBottomDock
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const hubSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/StaffAttendanceHub.tsx'), 'utf8');
  const tasksSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TasksDirectoryView.tsx'), 'utf8');
  const profileSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AccountProfileView.tsx'), 'utf8');
  const dockSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/FloatingBottomDock.tsx'), 'utf8');
  const salaryViewSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/TakeawaySalaryAdvanceView.tsx'),
    'utf8'
  );
  const attViewSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/TakeawayAttendanceView.tsx'),
    'utf8'
  );

  assert.equal(appSrc.includes('StaffAttendanceHub'), true);
  assert.equal(appSrc.includes('TasksDirectoryView'), true);
  assert.equal(appSrc.includes('AccountProfileView'), true);
  assert.equal(appSrc.includes('FloatingBottomDock'), true);
  assert.equal(appSrc.includes('canActorReviewSalaryAdvanceStep'), true);

  assert.equal(hubSrc.includes('Chấm công') && hubSrc.includes('evaluateGpsRadius'), true);
  assert.equal(hubSrc.includes('supplemental_unscheduled') && hubSrc.includes('supplemental_scheduled'), true);
  assert.equal(tasksSrc.includes('hcn_tasks_layout_v1') && tasksSrc.includes('grid-cols-3'), true);
  assert.equal(profileSrc.includes('forceRefreshPwaApplication') && profileSrc.includes('onLogout'), true);
  assert.equal(dockSrc.includes('rounded-full') && dockSrc.includes('Trang chủ') && dockSrc.includes('Tác vụ'), true);
  assert.equal(salaryViewSrc.includes('Duyệt Cấp 1 (QL)') && salaryViewSrc.includes('Chốt duyệt Cấp 2'), true);
  assert.equal(attViewSrc.includes('initialAdjustmentTrigger') && attViewSrc.includes('unscheduled_shift'), true);
});

test('Role-restricted self-attendance, Manager Daily Overview, manual attendance CRUD, and Payroll Configuration', () => {
  // 1. Role guards: ONLY staff performs personal attendance; Manager+ manages attendance CRUD & payroll
  assert.equal(isSelfAttendanceRole('staff'), true);
  assert.equal(isSelfAttendanceRole('shop_manager'), false);
  assert.equal(isSelfAttendanceRole('store_manager'), false);
  assert.equal(isSelfAttendanceRole('chain_manager'), false);
  assert.equal(isSelfAttendanceRole('owner'), false);
  assert.equal(isSelfAttendanceRole('admin'), false);

  assert.equal(isManagerOrAboveRole('staff'), false);
  for (const r of ['shop_manager', 'store_manager', 'chain_manager', 'owner', 'admin'] as const) {
    assert.equal(isManagerOrAboveRole(r), true);
    assert.equal(canManageAttendanceRecordsRole(r), true);
    assert.equal(canManagePayrollConfigRole(r), true);
  }

  // 2. Unit scope check for Manager+ CRUD and Payroll Config
  assert.equal(
    canActorManageUnitScope({
      actorRole: 'store_manager',
      actorAssignedStoreIds: ['str_1'],
      actorAssignedKioskIds: [],
      storeId: 'str_1',
    }),
    true
  );
  assert.equal(
    canActorManageUnitScope({
      actorRole: 'store_manager',
      actorAssignedStoreIds: ['str_1'],
      actorAssignedKioskIds: [],
      storeId: 'str_2',
    }),
    false
  );
  assert.equal(
    canActorManageUnitScope({
      actorRole: 'owner',
      actorAssignedStoreIds: [],
      actorAssignedKioskIds: [],
      storeId: 'str_any',
    }),
    true
  );

  // 3. Standard working days per month (default excluding Sundays)
  // Feb 2026: 28 days, 4 Sundays -> 24 working days; Dec 2026: 31 days, 4 Sundays -> 27 working days
  assert.equal(computeDefaultStandardWorkDaysForMonth(2026, 2), 24);
  assert.equal(computeDefaultStandardWorkDaysForMonth(2026, 12), 27);
  const year2026 = buildDefaultStandardWorkDaysYear(2026);
  assert.equal(Object.keys(year2026).length, 12);
  assert.equal(year2026['02'], 24);
  assert.equal(year2026['12'], 27);

  const customized = normalizeStandardWorkDaysMap(2026, { '02': 22, '12': 25 });
  assert.equal(customized['02'], 22);
  assert.equal(customized['12'], 25);
  assert.equal(customized['01'], year2026['01']);

  // 4. 3-shift pay rate configuration (per_shift & per_hour)
  const defaultSlots = buildDefaultPayrollShiftRates();
  assert.equal(defaultSlots.length, 3);
  const sanitizedSlots = sanitizePayrollShiftRates([
    { slotIndex: 1, shiftName: 'Ca Sáng', unitType: 'per_shift', amount: 180_000 },
    { slotIndex: 2, shiftName: 'Ca Chiều', unitType: 'per_hour', amount: 32_000 },
    { slotIndex: 3, shiftName: 'Ca Tối', unitType: 'per_shift', amount: 210_000 },
  ]);
  assert.equal(sanitizedSlots.length, 3);
  assert.equal(sanitizedSlots[0].unitType, 'per_shift');
  assert.equal(sanitizedSlots[1].unitType, 'per_hour');
  assert.equal(sanitizedSlots[1].amount, 32_000);
  assert.equal(validatePayrollAmount(180_000), 180_000);
  assert.throws(() => validatePayrollAmount(-5));

  // 5. Allowances, Bonuses, Deductions monthly applicability (fixed vs adhoc)
  assert.equal(
    doesPayrollEntryApplyToMonth(
      { recurrence: 'monthly_fixed', targetMonth: '2026-10', isActive: true },
      '2026-12'
    ),
    true
  );
  assert.equal(
    doesPayrollEntryApplyToMonth(
      { recurrence: 'monthly_fixed', targetMonth: '2026-12', isActive: true },
      '2026-11'
    ),
    false
  );
  assert.equal(
    doesPayrollEntryApplyToMonth(
      { recurrence: 'monthly_adhoc', targetMonth: '2026-12', isActive: true },
      '2026-12'
    ),
    true
  );
  assert.equal(
    doesPayrollEntryApplyToMonth(
      { recurrence: 'monthly_adhoc', targetMonth: '2026-11', isActive: true },
      '2026-12'
    ),
    false
  );
  assert.equal(
    doesPayrollEntryApplyToMonth(
      { recurrence: 'monthly_fixed', targetMonth: '2026-01', isActive: false },
      '2026-12'
    ),
    false
  );

  // 6. UI & Rules wiring checks
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const hubSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/StaffAttendanceHub.tsx'), 'utf8');
  const tasksSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TasksDirectoryView.tsx'), 'utf8');
  const attViewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TakeawayAttendanceView.tsx'), 'utf8');
  const payrollSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/PayrollConfigView.tsx'), 'utf8');
  const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  const blueprintSrc = fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8');

  assert.equal(hubSrc.includes('isSelfAttendanceRole') && hubSrc.includes('Tổng quan ngày'), true);
  assert.equal(hubSrc.includes('Quản lý công') && hubSrc.includes('hcn_mgr_daily_overview_cfg_'), true);
  assert.equal(hubSrc.includes('Tổng giờ công chi nhánh'), true);

  assert.equal(attViewSrc.includes('onCreateManualAttendance') && attViewSrc.includes('onUpdateManualAttendance'), true);
  assert.equal(attViewSrc.includes('onDeleteManualAttendance') && attViewSrc.includes('isSelfAttendanceRole'), true);

  assert.equal(tasksSrc.includes('Cấu hình lương') && tasksSrc.includes('onOpenPayrollConfig'), true);
  assert.equal(payrollSrc.includes('Ngày công chuẩn') && payrollSrc.includes('Mức lương') && payrollSrc.includes('Khấu trừ'), true);
  assert.equal(payrollSrc.includes('per_shift') && payrollSrc.includes('per_hour'), true);
  assert.equal(payrollSrc.includes('monthly_fixed') && payrollSrc.includes('monthly_adhoc'), true);

  assert.equal(appSrc.includes('PayrollConfigView') && appSrc.includes('payroll_config'), true);
  assert.equal(appSrc.includes('createManualKioskAttendance') && appSrc.includes('savePayrollStandardDays'), true);

  assert.equal(rulesSrc.includes('match /payrollStandardDays/{docId}') && rulesSrc.includes('match /staffPayrollRates/{rateId}'), true);
  assert.equal(rulesSrc.includes('match /payrollEntries/{entryId}') && rulesSrc.includes('manual_manager'), true);
  assert.equal(blueprintSrc.includes('payrollStandardDays') && blueprintSrc.includes('payrollEntries'), true);
});

test('Contextual top header, icon-only back button, strict salary privacy (MySalaryView), and direct-management attendance scoping', () => {
  // 1. Contextual header titles across workspaces, tabs, and hubs
  assert.equal(
    getContextualHeaderTitle({
      hubMode: 'home',
      activeWorkspace: 'takeaway',
      openingTab: 'schedule',
      takeawayTab: 'tk_attendance',
    }),
    'Trang chủ'
  );
  assert.equal(
    getContextualHeaderTitle({
      hubMode: 'tasks',
      activeWorkspace: 'takeaway',
      openingTab: 'schedule',
      takeawayTab: 'tk_attendance',
    }),
    'Tác vụ'
  );
  assert.equal(
    getContextualHeaderTitle({
      hubMode: 'profile',
      activeWorkspace: 'opening',
      openingTab: 'map',
      takeawayTab: 'tk_attendance',
    }),
    'Cá nhân'
  );
  assert.equal(
    getContextualHeaderTitle({
      hubMode: 'payroll_config',
      activeWorkspace: 'takeaway',
      openingTab: 'schedule',
      takeawayTab: 'tk_attendance',
    }),
    'Cấu hình lương'
  );
  assert.equal(
    getContextualHeaderTitle({
      hubMode: 'my_salary',
      activeWorkspace: 'takeaway',
      openingTab: 'schedule',
      takeawayTab: 'tk_attendance',
    }),
    'Lương của tôi'
  );
  assert.equal(
    getContextualHeaderTitle({
      hubMode: 'workspace',
      activeWorkspace: 'opening',
      openingTab: 'schedule',
      takeawayTab: 'tk_attendance',
    }),
    'Lịch Khai Trương'
  );
  assert.equal(
    getContextualHeaderTitle({
      hubMode: 'workspace',
      activeWorkspace: 'opening',
      openingTab: 'map',
      takeawayTab: 'tk_attendance',
    }),
    'Bản đồ Khai Trương'
  );
  assert.equal(
    getContextualHeaderTitle({
      hubMode: 'workspace',
      activeWorkspace: 'opening',
      openingTab: 'notifications',
      takeawayTab: 'tk_attendance',
    }),
    'Tin nhắn'
  );
  assert.equal(
    getContextualHeaderTitle({
      hubMode: 'workspace',
      activeWorkspace: 'takeaway',
      openingTab: 'schedule',
      takeawayTab: 'tk_attendance',
    }),
    'Chấm công'
  );
  assert.equal(
    getContextualHeaderTitle({
      hubMode: 'workspace',
      activeWorkspace: 'takeaway',
      openingTab: 'schedule',
      takeawayTab: 'tk_salary',
    }),
    'Ứng lương'
  );
  assert.equal(
    getContextualHeaderTitle({
      hubMode: 'workspace',
      activeWorkspace: 'takeaway',
      openingTab: 'schedule',
      takeawayTab: 'tk_kiosks',
    }),
    'Phân ca'
  );
  assert.equal(
    getContextualHeaderTitle({
      hubMode: 'workspace',
      activeWorkspace: 'takeaway',
      openingTab: 'schedule',
      takeawayTab: 'tk_map',
    }),
    'Bản đồ'
  );
  assert.equal(
    getContextualHeaderTitle({
      hubMode: 'workspace',
      activeWorkspace: 'takeaway',
      openingTab: 'schedule',
      takeawayTab: 'tk_feedback',
    }),
    'Phản hồi điểm bán'
  );
  assert.equal(
    getContextualHeaderTitle({
      hubMode: 'workspace',
      activeWorkspace: 'config',
      openingTab: 'schedule',
      takeawayTab: 'tk_attendance',
      configTab: 'users',
    }),
    'Nhân sự & Mã NV'
  );
  assert.equal(
    getContextualHeaderTitle({
      hubMode: 'workspace',
      activeWorkspace: 'config',
      openingTab: 'schedule',
      takeawayTab: 'tk_attendance',
      configTab: 'approvals',
    }),
    'Duyệt Google'
  );
  assert.equal(
    getContextualHeaderTitle({
      hubMode: 'workspace',
      activeWorkspace: 'config',
      openingTab: 'schedule',
      takeawayTab: 'tk_attendance',
      configTab: 'system',
    }),
    'Hệ thống'
  );

  // 2. Role hierarchy rank and direct supervision rules
  assert.equal(getRoleHierarchyRank('admin') > getRoleHierarchyRank('owner'), true);
  assert.equal(getRoleHierarchyRank('owner') > getRoleHierarchyRank('chain_manager'), true);
  assert.equal(getRoleHierarchyRank('chain_manager') > getRoleHierarchyRank('store_manager'), true);
  assert.equal(getRoleHierarchyRank('store_manager') > getRoleHierarchyRank('shop_manager'), true);
  assert.equal(getRoleHierarchyRank('shop_manager') > getRoleHierarchyRank('staff'), true);

  const staffExplicitMgrA = {
    id: 'stf_1',
    role: 'staff' as const,
    linkedUid: 'uid_stf_1',
    storeId: 'str_1',
    assignedStoreIds: ['str_1'],
    directManagerId: 'mgr_a',
    directManagerUid: 'uid_mgr_a',
  };

  const staffUnitOnlyStore1 = {
    id: 'stf_2',
    role: 'staff' as const,
    linkedUid: 'uid_stf_2',
    storeId: 'str_1',
    assignedStoreIds: ['str_1'],
  };

  const peerStoreMgrB = {
    id: 'mgr_b',
    role: 'store_manager' as const,
    linkedUid: 'uid_mgr_b',
    storeId: 'str_1',
    assignedStoreIds: ['str_1'],
  };

  // Staff self read-only payroll allowed; self edit & attendance intervention denied
  assert.equal(
    canActorViewStaffPayroll({
      actorUserId: 'stf_1',
      actorUid: 'uid_stf_1',
      actorRole: 'staff',
      target: staffExplicitMgrA,
    }),
    true
  );
  assert.equal(
    canActorEditStaffPayroll({
      actorUserId: 'stf_1',
      actorUid: 'uid_stf_1',
      actorRole: 'staff',
      target: staffExplicitMgrA,
    }),
    false
  );
  assert.equal(
    canActorInterveneAttendance({
      actorUserId: 'stf_1',
      actorUid: 'uid_stf_1',
      actorRole: 'staff',
      target: staffExplicitMgrA,
    }),
    false
  );
  // Staff cannot view another employee's payroll even in same store
  assert.equal(
    canActorViewStaffPayroll({
      actorUserId: 'stf_1',
      actorUid: 'uid_stf_1',
      actorRole: 'staff',
      actorStoreId: 'str_1',
      target: staffUnitOnlyStore1,
    }),
    false
  );

  // Explicit directManagerId: mgr_a can view/edit/intervene; peer mgr_b on SAME store is blocked
  assert.equal(
    canActorViewStaffPayroll({
      actorUserId: 'mgr_a',
      actorUid: 'uid_mgr_a',
      actorRole: 'store_manager',
      actorAssignedStoreIds: ['str_1'],
      target: staffExplicitMgrA,
    }),
    true
  );
  assert.equal(
    canActorEditStaffPayroll({
      actorUserId: 'mgr_a',
      actorUid: 'uid_mgr_a',
      actorRole: 'store_manager',
      actorAssignedStoreIds: ['str_1'],
      target: staffExplicitMgrA,
    }),
    true
  );
  assert.equal(
    canActorInterveneAttendance({
      actorUserId: 'mgr_a',
      actorUid: 'uid_mgr_a',
      actorRole: 'store_manager',
      actorAssignedStoreIds: ['str_1'],
      target: staffExplicitMgrA,
    }),
    true
  );
  assert.equal(
    canActorViewStaffPayroll({
      actorUserId: 'mgr_b',
      actorUid: 'uid_mgr_b',
      actorRole: 'store_manager',
      actorAssignedStoreIds: ['str_1'],
      target: staffExplicitMgrA,
    }),
    true
  );
  assert.equal(
    canActorEditStaffPayroll({
      actorUserId: 'mgr_b',
      actorUid: 'uid_mgr_b',
      actorRole: 'store_manager',
      actorAssignedStoreIds: ['str_1'],
      target: staffExplicitMgrA,
    }),
    true
  );
  assert.equal(
    canActorViewStaffPayroll({
      actorUserId: 'mgr_b',
      actorUid: 'uid_mgr_b',
      actorRole: 'store_manager',
      actorAssignedStoreIds: ['str_2'],
      target: staffExplicitMgrA,
    }),
    false
  );
  assert.equal(
    canActorInterveneAttendance({
      actorUserId: 'mgr_b',
      actorUid: 'uid_mgr_b',
      actorRole: 'store_manager',
      actorAssignedStoreIds: ['str_1'],
      target: staffExplicitMgrA,
    }),
    false
  );

  // Unit manager fallback when NO explicit directManagerId is set
  assert.equal(
    canActorSuperviseTargetStaff({
      actorUserId: 'mgr_b',
      actorUid: 'uid_mgr_b',
      actorRole: 'store_manager',
      actorAssignedStoreIds: ['str_1'],
      target: staffUnitOnlyStore1,
    }),
    true
  );
  assert.equal(
    canActorSuperviseTargetStaff({
      actorUserId: 'mgr_c',
      actorUid: 'uid_mgr_c',
      actorRole: 'store_manager',
      actorAssignedStoreIds: ['str_2'],
      target: staffUnitOnlyStore1,
    }),
    false
  );

  // Peer manager cannot view/edit another peer store_manager's salary even on same store
  assert.equal(
    canActorViewStaffPayroll({
      actorUserId: 'mgr_a',
      actorUid: 'uid_mgr_a',
      actorRole: 'store_manager',
      actorAssignedStoreIds: ['str_1'],
      target: peerStoreMgrB,
    }),
    false
  );
  assert.equal(
    canActorEditStaffPayroll({
      actorUserId: 'mgr_a',
      actorUid: 'uid_mgr_a',
      actorRole: 'store_manager',
      actorAssignedStoreIds: ['str_1'],
      target: peerStoreMgrB,
    }),
    false
  );

  // Chain manager retains supervision over store_1 staff & subordinate managers, not global owner
  assert.equal(
    canActorEditStaffPayroll({
      actorUserId: 'chain_1',
      actorUid: 'uid_chain_1',
      actorRole: 'chain_manager',
      actorAssignedStoreIds: ['str_1'],
      target: staffExplicitMgrA,
    }),
    true
  );
  assert.equal(
    canActorEditStaffPayroll({
      actorUserId: 'chain_1',
      actorUid: 'uid_chain_1',
      actorRole: 'chain_manager',
      actorAssignedStoreIds: ['str_1'],
      target: peerStoreMgrB,
    }),
    true
  );
  assert.equal(
    canActorEditStaffPayroll({
      actorUserId: 'chain_1',
      actorUid: 'uid_chain_1',
      actorRole: 'chain_manager',
      actorAssignedStoreIds: [],
      target: { id: 'own_1', role: 'owner', linkedUid: 'uid_own_1' },
    }),
    false
  );

  // Admin & Owner global access (payroll globally; attendance intervention for staff only)
  assert.equal(
    canActorEditStaffPayroll({
      actorUserId: 'own_1',
      actorUid: 'uid_own_1',
      actorRole: 'owner',
      target: peerStoreMgrB,
    }),
    true
  );
  assert.equal(
    canActorInterveneAttendance({
      actorUserId: 'own_1',
      actorUid: 'uid_own_1',
      actorRole: 'owner',
      target: staffExplicitMgrA,
    }),
    true
  );
  assert.equal(
    canActorInterveneAttendance({
      actorUserId: 'own_1',
      actorUid: 'uid_own_1',
      actorRole: 'owner',
      target: peerStoreMgrB,
    }),
    false
  );

  // 3. UI, state, schema, and security rules invariants
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const payrollSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/PayrollConfigView.tsx'), 'utf8');
  const mySalarySrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/MySalaryView.tsx'), 'utf8');
  const tasksSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TasksDirectoryView.tsx'), 'utf8');
  const hubSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/StaffAttendanceHub.tsx'), 'utf8');
  const attViewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TakeawayAttendanceView.tsx'), 'utf8');
  const kiosksViewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TakeawayKiosksView.tsx'), 'utf8');
  const usersViewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminUsersView.tsx'), 'utf8');
  const syncSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useRealtimeSync.ts'), 'utf8');
  const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  const blueprintSrc = fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8');

  // Contextual header + icon-only back button checks
  assert.equal(appSrc.includes('getContextualHeaderTitle'), true);
  assert.equal(appSrc.includes('MySalaryView') && appSrc.includes("hubMode === 'my_salary'"), true);
  assert.equal(appSrc.includes('canActorInterveneAttendance'), true);
  assert.equal(appSrc.includes('aria-label="Quay lại Tác vụ"'), true);
  assert.equal(appSrc.includes('<span>Tác vụ</span>'), false);

  assert.equal(payrollSrc.includes('canActorEditStaffPayroll'), true);
  assert.equal(payrollSrc.includes('aria-label="Quay lại Tác vụ"'), true);
  assert.equal(payrollSrc.includes('<span>Tác vụ</span>'), false);

  assert.equal(mySalarySrc.includes('Lương của tôi') && mySalarySrc.includes('Chỉ xem'), true);
  assert.equal(mySalarySrc.includes('aria-label="Quay lại Tác vụ"'), true);

  assert.equal(tasksSrc.includes('onOpenMySalary') && tasksSrc.includes('Lương của tôi'), true);
  assert.equal(hubSrc.includes('onOpenMySalary') && hubSrc.includes('canActorInterveneAttendance'), true);
  assert.equal(attViewSrc.includes('canActorInterveneAttendance'), true);
  assert.equal(kiosksViewSrc.includes('canActorInterveneAttendance'), true);
  assert.equal(usersViewSrc.includes('Quản lý trực tiếp'), true);

  assert.equal(syncSrc.includes('computeDirectManagerUidsForTarget') && syncSrc.includes('canActorInterveneAttendance'), true);
  assert.equal(syncSrc.includes('canActorEditStaffPayroll'), true);

  assert.equal(blueprintSrc.includes('"directManagerId"') && blueprintSrc.includes('"directManagerUid"'), true);
  assert.equal(rulesSrc.includes('function canDirectSuperviseTargetStaff') && rulesSrc.includes('function roleHierarchyRank'), true);
  assert.equal(rulesSrc.includes("'directManagerId'") && rulesSrc.includes("'directManagerUid'"), true);
});

test('Default Trang chủ Landing (v3.11.0), Onboarding Tour v2 Hub Navigation & Refreshed 6-Role Guide', () => {
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const overlaySrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/OnboardingTourOverlay.tsx'), 'utf8');

  // 1. All 6 roles default to Trang chủ ('home') on open unless deep-linked via ?openingId=
  assert.equal(appSrc.includes('const shouldStartAtHub = !selectedOpeningId;'), true);
  assert.equal(appSrc.includes('activeHubMode={hubMode}') && appSrc.includes('onRequestHubMode={(mode) => setHubMode(mode)}'), true);
  assert.equal(overlaySrc.includes('requiredHubMode') && overlaySrc.includes('onRequestHubMode'), true);

  // 2. Tour starts on Trang chủ, visits Tác vụ (Lương của tôi + Cấu hình lương for managers), Cá nhân & finishes at Trang chủ
  for (const role of ROLE_GUIDE_ORDER) {
    const steps = buildInteractiveTourSteps({
      role,
      canScheduleOpenings: true,
      allowedWorkspaces: ['opening', 'takeaway'],
      canAccessConfigTab: canAccessConfigTabRole(role),
      canManagePayrollConfig: role !== 'staff',
      canApproveSalaryAdvances: role !== 'staff',
    });
    assert.equal(steps[0]?.requiredHubMode, 'home', `${role} tour must start on Trang chủ`);
    assert.equal(steps.some((s) => s.id === 'tasks-my-salary' && s.requiredHubMode === 'tasks'), true);
    assert.equal(
      steps.some((s) => s.id === 'tasks-payroll-config' && s.requiredHubMode === 'tasks'),
      role !== 'staff'
    );
    assert.equal(steps.some((s) => s.id === 'profile-preferences-step' && s.requiredHubMode === 'profile'), true);
    assert.equal(steps[steps.length - 1]?.requiredHubMode, 'home', `${role} tour must finish cleanly on Trang chủ`);

    // 3. Role user guide reflects Trang chủ default & new security/payroll workflows
    const guideText = JSON.stringify(getRoleGuideDefinition(role));
    assert.equal(guideText.includes('Trang chủ'), true, `${role} guide must cover Trang chủ`);
    assert.equal(guideText.includes('Lương của tôi'), true, `${role} guide must cover Lương của tôi`);
  }
});

test('v3.12.0 Web HRM 2-Column Overview, Khai Trương First Group, 4-Tier Payroll Hierarchy & Calculation Engine', () => {
  // 1. Strict 4-tier payroll viewing & editing hierarchy:
  // Admin -> Owner -> Quản lý chuỗi (stores + Quản lý cửa hàng + Quản lý quán + Nhân viên) -> Quản lý cửa hàng/quán (Nhân viên only)
  const store1ShopMgr = {
    id: 'shop_mgr_1',
    role: 'shop_manager' as const,
    storeId: 'str_1',
    assignedStoreIds: ['str_1'],
    linkedUid: 'uid_shop_mgr_1',
  };
  const store1StoreMgr = {
    id: 'store_mgr_1',
    role: 'store_manager' as const,
    storeId: 'str_1',
    assignedStoreIds: ['str_1'],
    linkedUid: 'uid_store_mgr_1',
  };
  const store1Staff = {
    id: 'staff_1',
    role: 'staff' as const,
    storeId: 'str_1',
    linkedUid: 'uid_staff_1',
  };
  const store2Staff = {
    id: 'staff_2',
    role: 'staff' as const,
    storeId: 'str_2',
    linkedUid: 'uid_staff_2',
  };
  const chainMgr1 = {
    id: 'chain_mgr_1',
    role: 'chain_manager' as const,
    storeId: 'str_1',
    assignedStoreIds: ['str_1'],
    linkedUid: 'uid_chain_mgr_1',
  };
  const ownerUser = {
    id: 'owner_1',
    role: 'owner' as const,
    linkedUid: 'uid_owner_1',
  };
  const adminUser = {
    id: 'admin_1',
    role: 'admin' as const,
    linkedUid: 'uid_admin_1',
  };

  // store_manager cannot view or edit shop_manager or chain_manager payroll, only staff in managed store
  assert.equal(
    canActorViewStaffPayroll({
      actorUserId: store1StoreMgr.id,
      actorUid: store1StoreMgr.linkedUid,
      actorRole: 'store_manager',
      actorAssignedStoreIds: ['str_1'],
      target: store1ShopMgr,
    }),
    false
  );
  assert.equal(
    canActorEditStaffPayroll({
      actorUserId: store1StoreMgr.id,
      actorUid: store1StoreMgr.linkedUid,
      actorRole: 'store_manager',
      actorAssignedStoreIds: ['str_1'],
      target: store1ShopMgr,
    }),
    false
  );
  assert.equal(
    canActorViewStaffPayroll({
      actorUserId: store1ShopMgr.id,
      actorUid: store1ShopMgr.linkedUid,
      actorRole: 'shop_manager',
      actorStoreId: 'str_1',
      target: store1Staff,
    }),
    true
  );
  assert.equal(
    canActorViewStaffPayroll({
      actorUserId: store1ShopMgr.id,
      actorUid: store1ShopMgr.linkedUid,
      actorRole: 'shop_manager',
      actorStoreId: 'str_1',
      target: store2Staff,
    }),
    false
  );

  // chain_manager sees/edits store_manager, shop_manager, and staff in chain stores, but NOT owner/admin or peer chain_manager
  assert.equal(
    canActorViewStaffPayroll({
      actorUserId: chainMgr1.id,
      actorUid: chainMgr1.linkedUid,
      actorRole: 'chain_manager',
      actorAssignedStoreIds: ['str_1'],
      target: store1StoreMgr,
    }),
    true
  );
  assert.equal(
    canActorEditStaffPayroll({
      actorUserId: chainMgr1.id,
      actorUid: chainMgr1.linkedUid,
      actorRole: 'chain_manager',
      actorAssignedStoreIds: ['str_1'],
      target: store1ShopMgr,
    }),
    true
  );
  assert.equal(
    canActorViewStaffPayroll({
      actorUserId: chainMgr1.id,
      actorUid: chainMgr1.linkedUid,
      actorRole: 'chain_manager',
      actorAssignedStoreIds: ['str_1'],
      target: store2Staff,
    }),
    false
  );
  assert.equal(
    canActorViewStaffPayroll({
      actorUserId: chainMgr1.id,
      actorUid: chainMgr1.linkedUid,
      actorRole: 'chain_manager',
      actorAssignedStoreIds: ['str_1'],
      target: ownerUser,
    }),
    false
  );

  // Admin & Owner see and edit all tiers globally (except admin restricts owner? No: Admin sees Owner & Owner sees Admin/All)
  assert.equal(
    canActorViewStaffPayroll({
      actorUserId: ownerUser.id,
      actorUid: ownerUser.linkedUid,
      actorRole: 'owner',
      target: chainMgr1,
    }),
    true
  );
  assert.equal(
    canActorEditStaffPayroll({
      actorUserId: adminUser.id,
      actorUid: adminUser.linkedUid,
      actorRole: 'admin',
      target: ownerUser,
    }),
    true
  );

  // 2. Payroll calculation engine (per_hour & per_shift + daily summary + monthly net)
  const shiftMorning = {
    id: 'sh_1',
    kioskId: 'k_1',
    userId: 'staff_1',
    workDate: '2026-12-07',
    shiftTemplateId: 'tpl_1',
    shiftName: 'Ca Sáng',
    startTime: '06:00',
    endTime: '10:00',
    earlyCheckInMinutes: 15,
    lateGraceMinutes: 10,
    status: 'scheduled' as const,
    notes: '',
    createdBy: 'admin_1',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };
  const shiftMgr = {
    id: 'sh_2',
    kioskId: 'k_1',
    userId: 'shop_mgr_1',
    workDate: '2026-12-07',
    shiftTemplateId: 'tpl_1',
    shiftName: 'Ca Sáng',
    startTime: '06:00',
    endTime: '14:00',
    earlyCheckInMinutes: 15,
    lateGraceMinutes: 10,
    status: 'scheduled' as const,
    notes: '',
    createdBy: 'admin_1',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };
  const attMorning = {
    id: 'att_1',
    shiftId: 'sh_1',
    kioskId: 'k_1',
    userId: 'staff_1',
    workDate: '2026-12-07',
    shiftName: 'Ca Sáng',
    expectedStartTime: '06:00',
    expectedEndTime: '10:00',
    checkInAt: '2026-12-07T06:00:00',
    checkInLat: 10.77,
    checkInLng: 106.69,
    checkInDistanceMeters: 5,
    checkInGpsWarning: false,
    checkInStatus: 'on_time' as const,
    checkInNote: '',
    noticeAcknowledged: true,
    checkOutAt: '2026-12-07T10:00:00',
    checkOutLat: 10.77,
    checkOutLng: 106.69,
    checkOutDistanceMeters: 5,
    checkOutGpsWarning: false,
    checkOutStatus: 'completed' as const,
    checkOutNote: '',
    createdAt: '2026-12-07T06:00:00',
    updatedAt: '2026-12-07T10:00:00',
  };
  const attMgrDone = {
    id: 'att_2',
    shiftId: 'sh_2',
    kioskId: 'k_1',
    userId: 'shop_mgr_1',
    workDate: '2026-12-07',
    shiftName: 'Ca Sáng',
    expectedStartTime: '06:00',
    expectedEndTime: '14:00',
    checkInAt: '2026-12-07T06:00:00',
    checkInLat: 10.77,
    checkInLng: 106.69,
    checkInDistanceMeters: 5,
    checkInGpsWarning: false,
    checkInStatus: 'on_time' as const,
    checkInNote: '',
    noticeAcknowledged: true,
    checkOutAt: '2026-12-07T14:00:00',
    checkOutLat: 10.77,
    checkOutLng: 106.69,
    checkOutDistanceMeters: 5,
    checkOutGpsWarning: false,
    checkOutStatus: 'completed' as const,
    checkOutNote: '',
    createdAt: '2026-12-07T06:00:00',
    updatedAt: '2026-12-07T14:00:00',
  };

  const staffRateCfg = {
    id: 'staff_1',
    userId: 'staff_1',
    userName: 'Staff 1',
    storeId: 'str_1',
    shiftRates: [
      { slotIndex: 1 as const, shiftName: 'Ca Sáng', unitType: 'per_hour' as const, amount: 30_000 },
      { slotIndex: 2 as const, shiftName: 'Ca Chiều', unitType: 'per_hour' as const, amount: 30_000 },
      { slotIndex: 3 as const, shiftName: 'Ca Tối', unitType: 'per_shift' as const, amount: 150_000 },
    ],
    note: '',
    updatedByUserId: 'admin_1',
    updatedByUid: 'uid_admin_1',
    updatedByName: 'Admin',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };
  const shopMgrRateCfg = {
    id: 'shop_mgr_1',
    userId: 'shop_mgr_1',
    userName: 'Shop Mgr 1',
    storeId: 'str_1',
    shiftRates: [
      { slotIndex: 1 as const, shiftName: 'Ca Sáng', unitType: 'per_shift' as const, amount: 250_000 },
      { slotIndex: 2 as const, shiftName: 'Ca Chiều', unitType: 'per_shift' as const, amount: 250_000 },
      { slotIndex: 3 as const, shiftName: 'Ca Tối', unitType: 'per_shift' as const, amount: 250_000 },
    ],
    note: '',
    updatedByUserId: 'admin_1',
    updatedByUid: 'uid_admin_1',
    updatedByName: 'Admin',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  const hourlyShiftPay = calculateShiftEstimatedPay({
    shift: shiftMorning,
    attendance: attMorning,
    rateConfig: staffRateCfg,
  });
  assert.equal(hourlyShiftPay.projectedPayVnd, 120_000);
  assert.equal(hourlyShiftPay.accruedToNowPayVnd, 120_000);

  const testStores = [
    {
      id: 'str_1',
      code: 'S01',
      name: 'Hương Cao Nguyên S01',
      address: 'HCM',
      notes: '',
      isActive: true,
      createdBy: 'admin_1',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
    {
      id: 'str_2',
      code: 'S02',
      name: 'Hương Cao Nguyên S02',
      address: 'HCM',
      notes: '',
      isActive: true,
      createdBy: 'admin_1',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
  ];
  const testKiosks = [
    {
      id: 'k_1',
      code: 'S01',
      name: 'Take-Away S01',
      storeId: 'str_1',
      address: 'HCM',
      lat: 10.77,
      lng: 106.69,
      mapsUrl: '',
      radiusMeters: 50,
      checkInNotice: '',
      shiftTemplates: [],
      isActive: true,
      createdBy: 'admin_1',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
  ];
  const testUsers = [
    {
      ...adminUser,
      username: 'admin',
      internalName: 'Admin',
      phone: '',
      department: '',
      createdAt: '2026-01-01',
      isActive: true,
      canScheduleOpenings: true,
    },
    {
      ...chainMgr1,
      username: 'chain1',
      internalName: 'Chain 1',
      phone: '',
      department: '',
      createdAt: '2026-01-01',
      isActive: true,
      canScheduleOpenings: true,
    },
    {
      ...store1StoreMgr,
      username: 'sm1',
      internalName: 'Store Mgr 1',
      phone: '',
      department: '',
      createdAt: '2026-01-01',
      isActive: true,
      canScheduleOpenings: false,
    },
    {
      ...store1ShopMgr,
      username: 'shm1',
      internalName: 'Shop Mgr 1',
      phone: '',
      department: '',
      createdAt: '2026-01-01',
      isActive: true,
      canScheduleOpenings: false,
    },
    {
      ...store1Staff,
      username: 'staff1',
      internalName: 'Staff 1',
      phone: '',
      department: '',
      createdAt: '2026-01-01',
      isActive: true,
      canScheduleOpenings: false,
    },
  ];

  // Chain manager sees both staff_1 (120k) + shop_mgr_1 (250k) = 370k daily summary
  const dailyForChain = computeDailyPayrollSummary({
    workDate: '2026-12-07',
    actorUserId: chainMgr1.id,
    actorUid: chainMgr1.linkedUid,
    actorRole: 'chain_manager',
    actorAssignedStoreIds: ['str_1'],
    users: testUsers,
    kiosks: testKiosks,
    shifts: [shiftMorning, shiftMgr],
    attendances: [attMorning, attMgrDone],
    staffPayrollRates: [staffRateCfg, shopMgrRateCfg],
  });
  assert.equal(dailyForChain.projectedTotalVnd, 370_000);
  assert.equal(dailyForChain.accruedToNowTotalVnd, 370_000);

  // Store manager sees ONLY staff_1 (120k), excludes shop_mgr_1 (250k)
  const dailyForStoreMgr = computeDailyPayrollSummary({
    workDate: '2026-12-07',
    actorUserId: store1StoreMgr.id,
    actorUid: store1StoreMgr.linkedUid,
    actorRole: 'store_manager',
    actorAssignedStoreIds: ['str_1'],
    users: testUsers,
    kiosks: testKiosks,
    shifts: [shiftMorning, shiftMgr],
    attendances: [attMorning, attMgrDone],
    staffPayrollRates: [staffRateCfg, shopMgrRateCfg],
  });
  assert.equal(dailyForStoreMgr.projectedTotalVnd, 120_000);

  // Monthly estimated payroll net calculation = shift pay + allowances + bonuses - deductions - approved advances
  const monthlyForChain = computeMonthlyEstimatedPayroll({
    targetMonth: '2026-12',
    actorUserId: chainMgr1.id,
    actorUid: chainMgr1.linkedUid,
    actorRole: 'chain_manager',
    actorAssignedStoreIds: ['str_1'],
    users: testUsers,
    stores: testStores,
    kiosks: testKiosks,
    shifts: [shiftMorning, shiftMgr],
    attendances: [attMorning, attMgrDone],
    standardDaysConfigs: [],
    staffPayrollRates: [staffRateCfg, shopMgrRateCfg],
    payrollEntries: [
      {
        id: 'adj_1',
        kind: 'allowance',
        userId: 'staff_1',
        userName: 'Staff 1',
        userCode: 'NV01',
        storeId: 'str_1',
        title: 'Phụ cấp xăng xe',
        amount: 100_000,
        recurrence: 'monthly_fixed',
        targetMonth: '2026-12',
        isActive: true,
        note: '',
        createdByUserId: 'admin_1',
        createdByUid: 'uid_admin_1',
        createdByName: 'Admin',
        createdAt: '2026-12-01',
        updatedAt: '2026-12-01',
      },
      {
        id: 'adj_2',
        kind: 'deduction',
        userId: 'staff_1',
        userName: 'Staff 1',
        userCode: 'NV01',
        storeId: 'str_1',
        title: 'Đi trễ',
        amount: 20_000,
        recurrence: 'monthly_adhoc',
        targetMonth: '2026-12',
        isActive: true,
        note: '',
        createdByUserId: 'admin_1',
        createdByUid: 'uid_admin_1',
        createdByName: 'Admin',
        createdAt: '2026-12-01',
        updatedAt: '2026-12-01',
      },
    ],
    salaryAdvanceRequests: [
      {
        id: 'adv_1',
        userId: 'staff_1',
        userUid: 'uid_staff_1',
        userName: 'Staff 1',
        userCode: 'NV01',
        storeId: 'str_1',
        kioskId: 'k_1',
        amount: 50_000,
        targetMonth: '2026-12',
        neededDate: '2026-12-07',
        reason: 'Ứng lương',
        status: 'disbursed',
        reviewedByUserId: 'admin_1',
        reviewedByUid: 'uid_admin_1',
        reviewedByName: 'Admin',
        reviewedAt: '2026-12-05T00:00:00.000Z',
        reviewNote: '',
        disbursedByUserId: 'admin_1',
        disbursedByUid: 'uid_admin_1',
        disbursedByName: 'Admin',
        disbursedAt: '2026-12-06T00:00:00.000Z',
        disbursementNote: '',
        createdAt: '2026-12-05T00:00:00.000Z',
        updatedAt: '2026-12-06T00:00:00.000Z',
      },
    ],
  });
  const staffRow = monthlyForChain.rows.find((r) => r.user.id === 'staff_1');
  assert.ok(staffRow, 'Expected staff_1 row in monthly payroll estimate');
  assert.equal(staffRow.workedShiftPayVnd, 120_000);
  assert.equal(staffRow.allowancesVnd, 100_000);
  assert.equal(staffRow.deductionsVnd, 20_000);
  assert.equal(staffRow.advancesVnd, 50_000);
  assert.equal(staffRow.estimatedNetToDateVnd, 150_000);

  // 3. Khai Trương group placed FIRST in TasksDirectoryView with 5 required items & Web HRM shell checks
  const tasksSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TasksDirectoryView.tsx'), 'utf8');
  const firstGroupIdx = tasksSrc.indexOf("title: 'Khai Trương'");
  const takeawayGroupIdx = tasksSrc.indexOf("title: 'Công việc'");
  assert.equal(firstGroupIdx > -1 && takeawayGroupIdx > firstGroupIdx, true, 'Khai Trương must be the first group in Tác vụ');
  assert.equal(tasksSrc.includes('op_schedule') && tasksSrc.includes('op_map') && tasksSrc.includes('op_create') && tasksSrc.includes('op_day_off') && tasksSrc.includes('op_remind_24h'), true);
  assert.equal(tasksSrc.includes('Bảng tính lương dự kiến'), true);

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.equal(appSrc.includes('EstimatedPayrollView') && appSrc.includes("hubMode === 'payroll_estimate'"), true);
  assert.equal(appSrc.includes('UpcomingRemindersModal') && appSrc.includes('remind24hOpen'), true);
  assert.equal(appSrc.includes('quickSearchOpen') && appSrc.includes('Ctrl+K'), true);
  assert.equal(appSrc.includes('<span>Tác vụ</span>'), false);

  const hubSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/StaffAttendanceHub.tsx'), 'utf8');
  assert.equal(hubSrc.includes('Tổng lương ngày dự kiến') && hubSrc.includes('Tổng lương ngày tới thời điểm hiện tại'), true);
  assert.equal(hubSrc.includes('Tổng ca làm việc') && hubSrc.includes('Vận hành Quầy & Lương'), true);
  assert.equal(hubSrc.includes('Tổng quan Khai Trương'), true);

  // 4. Onboarding v3 re-triggers once for users who had v2 stored
  assert.equal(ONBOARDING_TIPS_VERSION >= 3, true);
  const storageStub = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => storageStub.get(k) ?? null,
    setItem: (k: string, v: string) => {
      storageStub.set(k, v);
    },
    removeItem: (k: string) => {
      storageStub.delete(k);
    },
  };
  mockStorage.setItem(
    getOnboardingStorageKey('u_1'),
    JSON.stringify({ seen: true, version: 2, seenAt: '2026-12-01T00:00:00.000Z' })
  );
  assert.equal(hasSeenOnboardingTips('u_1', mockStorage), false, 'v2 seen record must re-open Tour once for v3');
  markOnboardingTipsSeen('u_1', mockStorage);
  assert.equal(hasSeenOnboardingTips('u_1', mockStorage), true);

  assert.equal(
    getContextualHeaderTitle({
      hubMode: 'payroll_estimate',
      activeWorkspace: 'opening',
      openingTab: 'schedule',
      takeawayTab: 'tk_kiosks',
    }),
    'Bảng tính lương dự kiến'
  );
});

test('Admin Role Switcher: 6-role capability projection, spoof immunity, and UI/audit wiring guards', () => {
  const realAdminCaps = {
    isActive: true,
    role: 'admin' as const,
    canManageSchedule: true,
    canScheduleOpenings: true,
    canEditGoOpening: true,
    canCreateStaff: true,
    canApproveGoogleLink: true,
    canManageTakeawayChain: true,
    canManageAssignedKiosks: true,
    assignedStoreIds: [] as string[],
    assignedKioskIds: [] as string[],
    canManageUsers: true,
    canAccessConfigTab: true,
    allowedWorkspaces: ['opening', 'takeaway'] as ('opening' | 'takeaway')[],
    defaultWorkspace: 'opening' as const,
    isBootstrapSession: true,
    staffId: 'usr_admin_1',
  };

  // 1. Spoof immunity: non-admin or inactive real sessions MUST ignore any simulation payload
  for (const spoofRole of ['owner', 'chain_manager', 'store_manager', 'shop_manager', 'staff'] as const) {
    const nonAdminReal = {
      ...realAdminCaps,
      role: spoofRole,
      canManageUsers: false,
      canApproveGoogleLink: false,
    };
    const projected = resolveSimulatedSessionCapabilities(nonAdminReal, {
      role: 'admin',
      assignedStoreIds: [],
      assignedKioskIds: [],
      allowedWorkspaces: ['opening', 'takeaway'],
      canScheduleOpenings: true,
    });
    assert.deepEqual(projected, nonAdminReal, `Non-admin role "${spoofRole}" must never elevate via simulation`);
  }

  const inactiveAdmin = { ...realAdminCaps, isActive: false };
  assert.deepEqual(
    resolveSimulatedSessionCapabilities(inactiveAdmin, {
      role: 'staff',
      assignedStoreIds: ['store_1'],
      assignedKioskIds: [],
      allowedWorkspaces: ['takeaway'],
      canScheduleOpenings: false,
    }),
    inactiveAdmin
  );

  // 2. Null simulation returns original real admin capabilities
  assert.deepEqual(resolveSimulatedSessionCapabilities(realAdminCaps, null), realAdminCaps);

  // 3. Projecting each of the 6 roles accurately mirrors real RBAC boundaries
  const stores = [
    { id: 'store_a', isActive: true },
    { id: 'store_b', isActive: true },
  ];

  const ownerPreset = buildDefaultRoleSimulationConfig('owner', stores);
  const ownerCaps = resolveSimulatedSessionCapabilities(realAdminCaps, ownerPreset);
  assert.equal(ownerCaps.role, 'owner');
  assert.equal(ownerCaps.canManageSchedule, true);
  assert.equal(ownerCaps.canManageTakeawayChain, true);
  assert.equal(ownerCaps.canAccessConfigTab, true);
  assert.equal(ownerCaps.canCreateStaff, true);
  assert.equal(ownerCaps.canManageUsers, false);
  assert.equal(ownerCaps.canApproveGoogleLink, true);
  assert.deepEqual(ownerCaps.assignedStoreIds, []);

  const chainPreset = buildDefaultRoleSimulationConfig('chain_manager', stores);
  const chainCaps = resolveSimulatedSessionCapabilities(realAdminCaps, {
    ...chainPreset,
    assignedKioskIds: ['kiosk_1'],
  });
  assert.equal(chainCaps.role, 'chain_manager');
  assert.equal(chainCaps.canManageSchedule, true);
  assert.equal(chainCaps.canManageTakeawayChain, false);
  assert.equal(chainCaps.canManageAssignedKiosks, true);
  assert.equal(chainCaps.canAccessConfigTab, true);
  assert.equal(chainCaps.canCreateStaff, true);
  assert.deepEqual(chainCaps.assignedStoreIds, ['store_a']);
  assert.deepEqual(chainCaps.assignedKioskIds, ['kiosk_1']);

  const storeMgrPreset = buildDefaultRoleSimulationConfig('store_manager', stores);
  const storeMgrCaps = resolveSimulatedSessionCapabilities(realAdminCaps, storeMgrPreset);
  assert.equal(storeMgrCaps.role, 'store_manager');
  assert.equal(storeMgrCaps.canManageSchedule, false);
  assert.equal(storeMgrCaps.canManageAssignedKiosks, true);
  assert.equal(storeMgrCaps.canAccessConfigTab, true);
  assert.equal(storeMgrCaps.canCreateStaff, true);
  assert.deepEqual(storeMgrCaps.assignedStoreIds, ['store_a']);

  const shopMgrPreset = buildDefaultRoleSimulationConfig('shop_manager', stores);
  const shopMgrCaps = resolveSimulatedSessionCapabilities(realAdminCaps, shopMgrPreset);
  assert.equal(shopMgrCaps.role, 'shop_manager');
  assert.equal(shopMgrCaps.canManageSchedule, false);
  assert.equal(shopMgrCaps.canAccessConfigTab, true);
  assert.equal(shopMgrCaps.canCreateStaff, true);
  assert.deepEqual(shopMgrCaps.assignedStoreIds, ['store_a']);
  assert.deepEqual(shopMgrCaps.assignedKioskIds, []);

  const staffPreset = buildDefaultRoleSimulationConfig('staff', stores);
  const staffCaps = resolveSimulatedSessionCapabilities(realAdminCaps, {
    ...staffPreset,
    allowedWorkspaces: ['takeaway'],
  });
  assert.equal(staffCaps.role, 'staff');
  assert.equal(staffCaps.canManageSchedule, false);
  assert.equal(staffCaps.canAccessConfigTab, false);
  assert.equal(staffCaps.canCreateStaff, false);
  assert.equal(staffCaps.canManageAssignedKiosks, false);
  assert.equal(staffCaps.canApproveGoogleLink, false);
  assert.deepEqual(staffCaps.allowedWorkspaces, ['takeaway']);
  assert.equal(staffCaps.defaultWorkspace, 'takeaway');

  // 4. applySimulatedRoleToUserProfile sets storeId & assignedStoreIds for unit-scoped testing
  const baseAdminProfile: UserProfile = {
    id: 'usr_admin_1',
    internalName: 'Admin Chính',
    username: 'admin',
    role: 'admin',
    canScheduleOpenings: true,
    canGoOpening: true,
    allowedWorkspaces: ['opening', 'takeaway'],
    defaultWorkspace: 'opening',
    assignedStoreIds: [],
    assignedKioskIds: [],
    phone: '',
    storeId: '',
    department: 'Ban Điều hành',
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
  const simulatedProfile = applySimulatedRoleToUserProfile(baseAdminProfile, shopMgrCaps, true);
  assert.equal(simulatedProfile.role, 'shop_manager');
  assert.equal(simulatedProfile.storeId, 'store_a');
  assert.deepEqual(simulatedProfile.assignedStoreIds, ['store_a']);

  // 5. sanitizeAdminRoleSimulationConfig rejects malformed entries
  assert.equal(sanitizeAdminRoleSimulationConfig(null), null);
  assert.equal(sanitizeAdminRoleSimulationConfig({ role: 'superadmin' }), null);
  const sanitized = sanitizeAdminRoleSimulationConfig({
    role: 'staff',
    assignedStoreIds: ['store_a', 'invalid id!'],
    allowedWorkspaces: [],
    canScheduleOpenings: true,
  });
  assert.ok(sanitized);
  assert.equal(sanitized?.role, 'staff');
  assert.deepEqual(sanitized?.assignedStoreIds, ['store_a']);
  assert.deepEqual(sanitized?.allowedWorkspaces, ['opening', 'takeaway']);

  // 6. Wiring guards in useRealtimeSync.ts, AdminRoleSwitcherModal.tsx, and App.tsx
  const syncSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useRealtimeSync.ts'), 'utf8');
  assert.equal(syncSrc.includes('realSessionCapabilities'), true, 'useRealtimeSync must separate realSessionCapabilities');
  assert.equal(syncSrc.includes('normalizeUserRole(realSessionCapabilities.role)'), true, 'recordAuditLog must keep Firestore actorRole matching real authenticated role');
  assert.equal(syncSrc.includes('[Kiểm thử:'), true, 'recordAuditLog must tag simulated actions cleanly in summary');

  const modalSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminRoleSwitcherModal.tsx'), 'utf8');
  assert.equal(modalSrc.includes('Khôi phục quyền Admin') && modalSrc.includes('Áp dụng vai trò kiểm thử'), true);

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.equal(appSrc.includes('AdminRoleSwitcherModal') && appSrc.includes('Quay về Admin'), true);
  assert.equal(appSrc.includes('Đang kiểm thử vai trò:'), true);
  assert.equal(appSrc.includes('<span>Tác vụ</span>'), false);
  assert.equal(appSrc.includes('Ứng dụng đang trong quá trình thử nghiệm.'), true);
});

test('Single-Location Task Deduplication: removes overlapping entries across Cấu hình chung, Tác vụ, Thông báo, and Cá nhân', () => {
  const configSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ConfigWorkspaceView.tsx'), 'utf8');
  assert.equal(configSrc.includes("ConfigSectionId = 'users' | 'approvals' | 'system'"), true);
  assert.equal(configSrc.includes("'preferences'"), false);
  assert.equal(configSrc.includes('Thông báo & Giao diện'), false);
  assert.equal(configSrc.includes('themePreference'), false);
  assert.equal(configSrc.includes('pushState'), false);
  assert.equal(configSrc.includes('requestedSection'), true);
  assert.equal(configSrc.includes('requestedSectionToken'), true);

  const notifSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/NotificationsView.tsx'), 'utf8');
  assert.equal(notifSrc.includes('pushState'), true);
  assert.equal(notifSrc.includes('onTestSoundAndPopup'), true);
  assert.equal(notifSrc.includes('data-tour="notifications-push-card"'), true);
  assert.equal(notifSrc.includes('onChangeTheme'), false);
  assert.equal(notifSrc.includes('onUpdateSelfDefaultWorkspace'), false);
  assert.equal(notifSrc.includes('onReplayOnboardingTips'), false);
  assert.equal(notifSrc.includes('onOpenUserGuide'), false);
  assert.equal(notifSrc.includes('forceRefreshPwaApplication'), false);

  const profileSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AccountProfileView.tsx'), 'utf8');
  assert.equal(profileSrc.includes('onChangeTheme'), true);
  assert.equal(profileSrc.includes('onUpdateSelfDefaultWorkspace'), true);
  assert.equal(profileSrc.includes('onReplayOnboardingTips'), true);
  assert.equal(profileSrc.includes('Ép làm mới & Xóa cache PWA'), true);
  assert.equal(profileSrc.includes('Thông báo đẩy nền'), false);
  assert.equal(profileSrc.includes('Thử chuông'), false);
  assert.equal(profileSrc.includes('onOpenUserGuide'), false);
  assert.equal(profileSrc.includes('onOpenTakeawayFeedback'), false);

  const tasksSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TasksDirectoryView.tsx'), 'utf8');
  assert.equal(tasksSrc.includes("onOpenConfig('users')"), true);
  assert.equal(tasksSrc.includes("onOpenCatalog('units')"), true);
  assert.equal(tasksSrc.includes("onOpenConfig('approvals')"), true);
  assert.equal(tasksSrc.includes("onOpenConfig('system')"), true);
  assert.equal(tasksSrc.includes('cfg_settings'), false);
  assert.equal(tasksSrc.includes('Cấu hình chung'), false);
  assert.equal(tasksSrc.includes('aria-label="Hướng dẫn sử dụng"'), false);
});

test('Standalone Tổng quan Khai Trương: period filtering, staff assignments, confirmation rates, day-offs, and home card separation', () => {
  const openings: OpeningEvent[] = [
    {
      id: 'op_today_span',
      customerName: 'HCN Q1',
      locationName: 'Điểm A',
      address: '123 Lê Lợi',
      lat: null,
      lng: null,
      mapsUrl: '',
      startDate: '2026-12-09',
      endDate: '2026-12-11',
      notes: '',
      status: 'active',
      createdBy: 'admin_1',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'op_future_week',
      customerName: 'HCN Q7',
      locationName: 'Điểm B',
      address: '456 Nguyễn Thị Thập',
      lat: null,
      lng: null,
      mapsUrl: '',
      startDate: '2026-12-13',
      endDate: '2026-12-15',
      notes: '',
      status: 'active',
      createdBy: 'admin_1',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'op_cancelled',
      customerName: 'HCN Cancelled',
      locationName: 'Điểm C',
      address: '789 ABC',
      lat: null,
      lng: null,
      mapsUrl: '',
      startDate: '2026-12-10',
      endDate: '2026-12-10',
      notes: '',
      status: 'cancelled',
      createdBy: 'admin_1',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
  ];

  const assignments: Assignment[] = [
    {
      id: 'a1',
      openingId: 'op_today_span',
      userId: 'u_1',
      workDate: '2026-12-10',
      session: 'morning',
      confirmationStatus: 'confirmed',
      busyNote: '',
      updatedAt: '2026-12-09T00:00:00.000Z',
    },
    {
      id: 'a2',
      openingId: 'op_today_span',
      userId: 'u_1',
      workDate: '2026-12-10',
      session: 'afternoon',
      confirmationStatus: 'pending',
      busyNote: '',
      updatedAt: '2026-12-09T00:00:00.000Z',
    },
    {
      id: 'a3',
      openingId: 'op_today_span',
      userId: 'u_2',
      workDate: '2026-12-10',
      session: 'full_day',
      confirmationStatus: 'busy',
      busyNote: 'Bận lịch học',
      updatedAt: '2026-12-09T00:00:00.000Z',
    },
    {
      id: 'a4_future',
      openingId: 'op_future_week',
      userId: 'u_3',
      workDate: '2026-12-14',
      session: 'morning',
      confirmationStatus: 'confirmed',
      busyNote: '',
      updatedAt: '2026-12-09T00:00:00.000Z',
    },
    {
      id: 'a5_cancelled',
      openingId: 'op_cancelled',
      userId: 'u_9',
      workDate: '2026-12-10',
      session: 'morning',
      confirmationStatus: 'confirmed',
      busyNote: '',
      updatedAt: '2026-12-09T00:00:00.000Z',
    },
  ];

  const dayOffs: StaffDayOff[] = [
    {
      id: 'off1',
      userId: 'u_2',
      workDate: '2026-12-10',
      session: 'morning',
      reason: 'Nghỉ cá nhân',
      createdByUserId: 'u_2',
      createdAt: '2026-12-08T00:00:00.000Z',
      updatedAt: '2026-12-08T00:00:00.000Z',
    },
    {
      id: 'off2',
      userId: 'u_out_of_scope',
      workDate: '2026-12-10',
      session: 'full_day',
      reason: 'Ngoài phạm vi',
      createdByUserId: 'u_out_of_scope',
      createdAt: '2026-12-08T00:00:00.000Z',
      updatedAt: '2026-12-08T00:00:00.000Z',
    },
    {
      id: 'off3_month',
      userId: 'u_2',
      workDate: '2026-12-15',
      session: 'afternoon',
      reason: 'Nghỉ tuần sau',
      createdByUserId: 'u_2',
      createdAt: '2026-12-08T00:00:00.000Z',
      updatedAt: '2026-12-08T00:00:00.000Z',
    },
  ];

  // Single-day snapshot (2026-12-10) scoped to u_1, u_2, u_3
  const dayStats = computeOpeningOverviewStats({
    openings,
    assignments,
    dayOffs,
    startDate: '2026-12-10',
    endDate: '2026-12-10',
    referenceYMD: '2026-12-10',
    scopedDayOffUserIds: new Set(['u_1', 'u_2', 'u_3']),
  });
  assert.equal(dayStats.openingsCount, 1);
  assert.equal(dayStats.upcomingActiveCount, 2);
  assert.equal(dayStats.assignedStaffCount, 2);
  assert.equal(dayStats.assignmentSlotsCount, 3);
  assert.equal(dayStats.confirmedCount, 1);
  assert.equal(dayStats.pendingCount, 1);
  assert.equal(dayStats.busyCount, 1);
  assert.equal(dayStats.confirmationRate, 33);
  assert.equal(dayStats.dayOffCount, 1);
  assert.equal(dayStats.dayOffStaffCount, 1);

  // Full-month snapshot (2026-12-01..2026-12-31) includes both active openings & multiple day offs for u_2
  const monthStats = computeOpeningOverviewStats({
    openings,
    assignments,
    dayOffs,
    startDate: '2026-12-01',
    endDate: '2026-12-31',
    referenceYMD: '2026-12-10',
    scopedDayOffUserIds: new Set(['u_1', 'u_2', 'u_3']),
  });
  assert.equal(monthStats.openingsCount, 2);
  assert.equal(monthStats.assignedStaffCount, 3);
  assert.equal(monthStats.assignmentSlotsCount, 4);
  assert.equal(monthStats.confirmedCount, 2);
  assert.equal(monthStats.pendingCount, 1);
  assert.equal(monthStats.busyCount, 1);
  assert.equal(monthStats.confirmationRate, 50);
  assert.equal(monthStats.dayOffCount, 2);
  assert.equal(monthStats.dayOffStaffCount, 1);

  // Empty period yields zeros safely
  const emptyStats = computeOpeningOverviewStats({
    openings,
    assignments,
    dayOffs,
    startDate: '2026-11-01',
    endDate: '2026-11-30',
    referenceYMD: '2026-12-10',
  });
  assert.equal(emptyStats.openingsCount, 0);
  assert.equal(emptyStats.assignmentSlotsCount, 0);
  assert.equal(emptyStats.confirmationRate, 0);
  assert.equal(emptyStats.dayOffCount, 0);

  // UI placement & card rename verification
  const hubSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/StaffAttendanceHub.tsx'), 'utf8');
  const heroIdx = hubSrc.indexOf('data-tour="home-hero-card"');
  const openingSectionIdx = hubSrc.indexOf('aria-label="Tổng quan Khai Trương"');
  const totalShiftsIdx = hubSrc.indexOf('Tổng ca làm việc');
  assert.equal(
    heroIdx > -1 && openingSectionIdx > heroIdx && totalShiftsIdx > openingSectionIdx,
    true,
    'Tổng quan Khai Trương must appear strictly between Top Filter Strip and 2-column Tổng ca làm việc grid'
  );
  assert.equal(hubSrc.includes('canAccessOpening &&'), true);
  assert.equal(hubSrc.includes('grid grid-cols-4 gap-1.5 sm:gap-2.5'), true);
  assert.equal(
    hubSrc.includes('hover:-translate-y-0.5') &&
      hubSrc.includes('hover:bg-orange-50/80') &&
      hubSrc.includes('motion-reduce:transition-none'),
    true,
    'Tổng quan Khai Trương KPI tiles must have smooth hover motion & warm tint classes'
  );
  assert.equal(hubSrc.includes('Công việc & Khai Trương'), false);
  assert.equal(hubSrc.includes('Vận hành Quầy & Lương'), true);

  const guideSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/utils/roleUserGuide.ts'), 'utf8');
  assert.equal(guideSrc.includes('Công việc & Khai Trương'), false);
  assert.equal(guideSrc.includes('Vận hành Công việc & Lương'), true);

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.equal(appSrc.includes('assignments={snapshot.assignments}'), true);
});

test('Gantt Shift Filter (Sáng, Chiều, Tối + Cả ngày): filters Gantt, Event List, Conflicts, and Exports cleanly', () => {
  const users: UserProfile[] = [
    {
      id: 'u_morning',
      internalName: 'Nguyễn Ca Sáng',
      username: 'casang',
      role: 'staff',
      phone: '',
      department: 'Khai Trương',
      isActive: true,
      createdAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'u_evening',
      internalName: 'Trần Ca Tối',
      username: 'catoi',
      role: 'staff',
      phone: '',
      department: 'Khai Trương',
      isActive: true,
      createdAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'u_fullday',
      internalName: 'Lê Cả Ngày',
      username: 'cangay',
      role: 'staff',
      phone: '',
      department: 'Khai Trương',
      isActive: true,
      createdAt: '2026-12-01T00:00:00.000Z',
    },
  ];

  const openings: OpeningEvent[] = [
    {
      id: 'op_m_full',
      customerName: 'HCN Morning',
      locationName: 'Điểm Sáng',
      address: 'Q1',
      lat: null,
      lng: null,
      mapsUrl: '',
      startDate: '2026-12-10',
      endDate: '2026-12-10',
      notes: '',
      status: 'active',
      createdBy: 'admin_1',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'op_evening_only',
      customerName: 'HCN Evening',
      locationName: 'Điểm Tối',
      address: 'Q3',
      lat: null,
      lng: null,
      mapsUrl: '',
      startDate: '2026-12-10',
      endDate: '2026-12-10',
      notes: '',
      status: 'active',
      createdBy: 'admin_1',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'op_afternoon_only',
      customerName: 'HCN Afternoon',
      locationName: 'Điểm Chiều',
      address: 'Q7',
      lat: null,
      lng: null,
      mapsUrl: '',
      startDate: '2026-12-10',
      endDate: '2026-12-10',
      notes: '',
      status: 'active',
      createdBy: 'admin_1',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
  ];

  const assignments: Assignment[] = [
    {
      id: 'asg_m',
      openingId: 'op_m_full',
      userId: 'u_morning',
      workDate: '2026-12-10',
      session: 'morning',
      confirmationStatus: 'confirmed',
      busyNote: '',
      updatedAt: '2026-12-09T00:00:00.000Z',
    },
    {
      id: 'asg_full',
      openingId: 'op_m_full',
      userId: 'u_fullday',
      workDate: '2026-12-10',
      session: 'full_day',
      confirmationStatus: 'confirmed',
      busyNote: '',
      updatedAt: '2026-12-09T00:00:00.000Z',
    },
    {
      id: 'asg_e',
      openingId: 'op_evening_only',
      userId: 'u_evening',
      workDate: '2026-12-10',
      session: 'evening',
      confirmationStatus: 'pending',
      busyNote: '',
      updatedAt: '2026-12-09T00:00:00.000Z',
    },
    {
      id: 'asg_a',
      openingId: 'op_afternoon_only',
      userId: 'u_evening',
      workDate: '2026-12-10',
      session: 'afternoon',
      confirmationStatus: 'confirmed',
      busyNote: '',
      updatedAt: '2026-12-09T00:00:00.000Z',
    },
  ];

  // Empty filter returns all 3 openings & all 4 assignments
  const unfiltered = filterScheduleForDisplayAndExport({
    openings,
    assignments,
    users,
    conflicts: [],
    onlyMySchedule: false,
    showCancelled: false,
    searchQuery: '',
    currentUserId: 'admin_1',
    selectedSessions: [],
  });
  assert.equal(unfiltered.filteredOpenings.length, 3);
  assert.equal(unfiltered.exportAssignments.length, 4);

  // Filter ['morning'] includes both 'morning' and 'full_day' assignments, excludes afternoon/evening-only openings
  const morningRes = filterScheduleForDisplayAndExport({
    openings,
    assignments,
    users,
    conflicts: [],
    onlyMySchedule: false,
    showCancelled: false,
    searchQuery: '',
    currentUserId: 'admin_1',
    selectedSessions: ['morning'],
  });
  assert.deepEqual(morningRes.filteredOpenings.map((o) => o.id), ['op_m_full']);
  assert.deepEqual(morningRes.exportAssignments.map((a) => a.id), ['asg_m', 'asg_full']);
  assert.deepEqual(morningRes.exportUsers.map((u) => u.id), ['u_morning', 'u_fullday']);

  // Multi-select ['morning', 'evening'] includes morning, evening, and full_day while still excluding afternoon-only
  const multiRes = filterScheduleForDisplayAndExport({
    openings,
    assignments,
    users,
    conflicts: [],
    onlyMySchedule: false,
    showCancelled: false,
    searchQuery: '',
    currentUserId: 'admin_1',
    selectedSessions: ['morning', 'evening'],
  });
  assert.deepEqual(multiRes.filteredOpenings.map((o) => o.id), ['op_m_full', 'op_evening_only']);
  assert.deepEqual(multiRes.exportAssignments.map((a) => a.id), ['asg_m', 'asg_full', 'asg_e']);
  assert.deepEqual(multiRes.exportUsers.map((u) => u.id), ['u_morning', 'u_evening', 'u_fullday']);

  // Verify GanttTimelineView toolbar & event-list wiring
  const ganttSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GanttTimelineView.tsx'), 'utf8');
  assert.equal(ganttSrc.includes('selectedSessions'), true);
  assert.equal(ganttSrc.includes('toggleSessionFilter'), true);
  assert.equal(ganttSrc.includes('aria-label="Lọc theo ca trực"'), true);
  assert.equal(ganttSrc.includes('exportAssignmentsByOpeningId'), true);
});

test('Confirmation Anti-Duplicate Guards: evaluateOpeningConfirmAction & hasEffectiveAssignmentResponseChange prevent repeat confirms & spam notifications', () => {
  const opBase: OpeningEvent = {
    id: 'op_confirm_guard',
    customerName: 'Trương Thị Hoa',
    locationName: 'Trương Thị Hoa Q7',
    address: 'Q7, HCM',
    lat: null,
    lng: null,
    mapsUrl: '',
    startDate: '2026-12-09',
    endDate: '2026-12-10',
    notes: 'Đến sớm 15 phút',
    notesRevision: 1,
    status: 'active',
    createdBy: 'mgr_1',
    createdAt: '2026-12-08T00:00:00.000Z',
    updatedAt: '2026-12-08T00:00:00.000Z',
  };

  const pendingAsgs: Assignment[] = [
    {
      id: 'a_d1',
      openingId: opBase.id,
      userId: 'u_qa',
      workDate: '2026-12-09',
      session: 'full_day',
      confirmationStatus: 'pending',
      busyNote: '',
      noteConfirmedRevision: 0,
      updatedAt: '2026-12-08T00:00:00.000Z',
    },
    {
      id: 'a_d2',
      openingId: opBase.id,
      userId: 'u_qa',
      workDate: '2026-12-10',
      session: 'full_day',
      confirmationStatus: 'pending',
      busyNote: '',
      noteConfirmedRevision: 0,
      updatedAt: '2026-12-08T00:00:00.000Z',
    },
  ];

  // 1. Initial pending state allows confirm & has effective change
  const pendingState = evaluateOpeningConfirmAction({ opening: opBase, userAssignments: pendingAsgs });
  assert.equal(pendingState.canConfirm, true);
  assert.equal(
    hasEffectiveAssignmentResponseChange({
      opening: opBase,
      targets: pendingAsgs,
      status: 'confirmed',
      nextBusyNote: '',
    }),
    true
  );

  // 2. Once confirmed and matching notesRevision=1, button must lock & duplicate confirms are no-ops!
  const confirmedAsgs: Assignment[] = pendingAsgs.map((a) => ({
    ...a,
    confirmationStatus: 'confirmed',
    noteConfirmedRevision: 1,
  }));
  const confirmedState = evaluateOpeningConfirmAction({
    opening: opBase,
    userAssignments: confirmedAsgs,
  });
  assert.equal(confirmedState.allConfirmed, true);
  assert.equal(confirmedState.needsNoteConfirmation, false);
  assert.equal(confirmedState.canConfirm, false);
  assert.equal(
    hasEffectiveAssignmentResponseChange({
      opening: opBase,
      targets: confirmedAsgs,
      status: 'confirmed',
      nextBusyNote: '',
    }),
    false
  );

  // 3. When Manager edits opening notes (notesRevision bumps to 2), unlock ONLY for note acknowledgement
  const opNewNotes: OpeningEvent = { ...opBase, notesRevision: 2 };
  const notePendingState = evaluateOpeningConfirmAction({
    opening: opNewNotes,
    userAssignments: confirmedAsgs,
    acknowledgeNoteOnly: true,
  });
  assert.equal(notePendingState.needsNoteConfirmation, true);
  assert.equal(notePendingState.isNoteOnlyConfirm, true);
  assert.equal(notePendingState.canConfirm, true);
  assert.equal(
    hasEffectiveAssignmentResponseChange({
      opening: opNewNotes,
      targets: confirmedAsgs,
      status: 'confirmed',
      nextBusyNote: '',
    }),
    true
  );

  // After acknowledging revision 2, re-locks immediately
  const rev2Acked = confirmedAsgs.map((a) => ({ ...a, noteConfirmedRevision: 2 }));
  assert.equal(
    evaluateOpeningConfirmAction({ opening: opNewNotes, userAssignments: rev2Acked }).canConfirm,
    false
  );
  assert.equal(
    hasEffectiveAssignmentResponseChange({
      opening: opNewNotes,
      targets: rev2Acked,
      status: 'confirmed',
      nextBusyNote: '',
    }),
    false
  );

  // 4. Busy assignment unlocks Confirm again, and identical busy reason is idempotent
  const busyAsgs: Assignment[] = [
    { ...confirmedAsgs[0], confirmationStatus: 'busy', busyNote: 'Bận đột xuất' },
    confirmedAsgs[1],
  ];
  assert.equal(
    evaluateOpeningConfirmAction({ opening: opBase, userAssignments: busyAsgs }).canConfirm,
    true
  );
  assert.equal(
    evaluateOpeningConfirmAction({
      opening: opBase,
      userAssignments: busyAsgs,
      targetDates: ['2026-12-10'],
    }).canConfirm,
    false
  );
  assert.equal(
    hasEffectiveAssignmentResponseChange({
      opening: opBase,
      targets: [busyAsgs[0]],
      status: 'busy',
      nextBusyNote: 'Bận đột xuất',
    }),
    false
  );
  assert.equal(
    hasEffectiveAssignmentResponseChange({
      opening: opBase,
      targets: [busyAsgs[0]],
      status: 'busy',
      nextBusyNote: 'Bận cả buổi chiều',
    }),
    true
  );

  // 5. Regression checks across NotificationsView, OpeningDetailDrawer, NotificationPopupModal, GanttTimelineView & useRealtimeSync
  const notifSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/NotificationsView.tsx'), 'utf8');
  assert.equal(notifSrc.includes('respondLockRef'), true);
  assert.equal(notifSrc.includes('pendingConfirmOpeningIds'), true);
  assert.equal(notifSrc.includes('evaluateOpeningConfirmAction'), true);
  assert.equal(notifSrc.includes('disabled={isConfirmedLocked || isSubmittingBusy}'), true);

  const drawerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/OpeningDetailDrawer.tsx'), 'utf8');
  assert.equal(drawerSrc.includes('respondLockRef'), true);
  assert.equal(drawerSrc.includes('optimisticConfirmed'), true);
  assert.equal(drawerSrc.includes('evaluateOpeningConfirmAction'), true);
  assert.equal(drawerSrc.includes('disabled={submitting || isConfirmLocked}'), true);

  const popupSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/NotificationPopupModal.tsx'), 'utf8');
  assert.equal(popupSrc.includes('respondLockRef'), true);
  assert.equal(popupSrc.includes('optimisticConfirmed'), true);
  assert.equal(popupSrc.includes('evaluateOpeningConfirmAction'), true);
  assert.equal(popupSrc.includes('disabled={submitting || isConfirmLocked}'), true);

  const ganttSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GanttTimelineView.tsx'), 'utf8');
  assert.equal(ganttSrc.includes('respondLockRef'), true);
  assert.equal(ganttSrc.includes('pendingConfirmOpeningIds'), true);
  assert.equal(ganttSrc.includes('evaluateOpeningConfirmAction'), true);
  assert.equal(ganttSrc.includes('disabled={isConfirmLocked || isSubmittingThis}'), true);

  const syncSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useRealtimeSync.ts'), 'utf8');
  assert.equal(syncSrc.includes('respondInFlightKeysRef'), true);
  assert.equal(syncSrc.includes('hasEffectiveAssignmentResponseChange'), true);
  assert.equal(syncSrc.includes('assignmentsRef'), true);
});

test('Gantt Confirmation Status + Shift Filters & Management PDF Export (Opening Schedule + Attendance): filters accurately, aggregates attendance, and wires all 3 management screens', () => {
  // 1. filterScheduleForDisplayAndExport: selectedStatuses + dedicated full_day vs morning/afternoon/evening
  const op1 = makeOpening({
    id: 'op_pdf_1',
    customerName: 'WinMart',
    locationName: 'Quận 1',
    startDate: '2026-12-10',
    endDate: '2026-12-11',
    status: 'active',
  });
  const op2 = makeOpening({
    id: 'op_pdf_2',
    customerName: 'CoopFood',
    locationName: 'Quận 3',
    startDate: '2026-12-10',
    endDate: '2026-12-10',
    status: 'active',
  });

  const asgs: Assignment[] = [
    makeAssignment({
      id: 'a_m_conf',
      openingId: 'op_pdf_1',
      userId: 'u_1',
      workDate: '2026-12-10',
      session: 'morning',
      confirmationStatus: 'confirmed',
    }),
    makeAssignment({
      id: 'a_fd_pend',
      openingId: 'op_pdf_1',
      userId: 'u_2',
      workDate: '2026-12-10',
      session: 'full_day',
      confirmationStatus: 'pending',
    }),
    makeAssignment({
      id: 'a_ev_busy',
      openingId: 'op_pdf_2',
      userId: 'u_3',
      workDate: '2026-12-10',
      session: 'evening',
      confirmationStatus: 'busy',
    }),
  ];

  const filterUsers = [
    makeUser('u_1', 'NV 1'),
    makeUser('u_2', 'NV 2'),
    makeUser('u_3', 'NV 3'),
  ];

  // Selecting only 'full_day' returns strictly full_day assignments
  const onlyFullDay = filterScheduleForDisplayAndExport({
    openings: [op1, op2],
    assignments: asgs,
    users: filterUsers,
    conflicts: [],
    onlyMySchedule: false,
    currentUserId: 'u_1',
    showCancelled: false,
    searchQuery: '',
    selectedSessions: ['full_day'],
  });
  assert.deepEqual(
    onlyFullDay.exportAssignments.map((a) => a.id),
    ['a_fd_pend']
  );
  assert.deepEqual(
    onlyFullDay.filteredOpenings.map((o) => o.id),
    ['op_pdf_1']
  );

  // Selecting 'morning' still automatically includes 'full_day'
  const morningWithFullDay = filterScheduleForDisplayAndExport({
    openings: [op1, op2],
    assignments: asgs,
    users: filterUsers,
    conflicts: [],
    onlyMySchedule: false,
    currentUserId: 'u_1',
    showCancelled: false,
    searchQuery: '',
    selectedSessions: ['morning'],
  });
  assert.deepEqual(
    morningWithFullDay.exportAssignments.map((a) => a.id),
    ['a_m_conf', 'a_fd_pend']
  );

  // Multi-select confirmation status filter: confirmed + busy
  const confirmedOrBusy = filterScheduleForDisplayAndExport({
    openings: [op1, op2],
    assignments: asgs,
    users: filterUsers,
    conflicts: [],
    onlyMySchedule: false,
    currentUserId: 'u_1',
    showCancelled: false,
    searchQuery: '',
    selectedStatuses: ['confirmed', 'busy'],
  });
  assert.deepEqual(
    confirmedOrBusy.exportAssignments.map((a) => a.id),
    ['a_m_conf', 'a_ev_busy']
  );
  assert.equal(confirmedOrBusy.filteredOpenings.length, 2);

  // Combined confirmation status ('pending') + shift ('morning' -> includes full_day)
  const combinedFilter = filterScheduleForDisplayAndExport({
    openings: [op1, op2],
    assignments: asgs,
    users: filterUsers,
    conflicts: [],
    onlyMySchedule: false,
    currentUserId: 'u_1',
    showCancelled: false,
    searchQuery: '',
    selectedSessions: ['morning'],
    selectedStatuses: ['pending'],
  });
  assert.deepEqual(
    combinedFilter.exportAssignments.map((a) => a.id),
    ['a_fd_pend']
  );
  assert.deepEqual(
    combinedFilter.filteredOpenings.map((o) => o.id),
    ['op_pdf_1']
  );

  // 2. summarizeAttendancesForPdfReport aggregation & Vietnamese alphabetical sort
  const staffUsers: UserProfile[] = [
    { ...makeUser('u_trung', 'Trần Trung'), staffCode: 'NV02' },
    { ...makeUser('u_an', 'Nguyễn An'), staffCode: 'NV01' },
  ];
  const sampleAttendances: KioskAttendance[] = [
    {
      id: 'att_1',
      shiftId: 'sh_1',
      kioskId: 'ksk_1',
      userId: 'u_trung',
      workDate: '2026-12-10',
      shiftName: 'Ca Sáng',
      expectedStartTime: '06:30',
      expectedEndTime: '11:30',
      checkInAt: '2026-12-10T06:45:00.000Z',
      checkInLat: 10.77,
      checkInLng: 106.7,
      checkInDistanceMeters: 220,
      checkInGpsWarning: true,
      checkInStatus: 'late',
      checkInNote: '',
      noticeAcknowledged: true,
      checkOutAt: '2026-12-10T11:15:00.000Z',
      checkOutLat: 10.77,
      checkOutLng: 106.7,
      checkOutDistanceMeters: 30,
      checkOutGpsWarning: false,
      checkOutStatus: 'early_checkout',
      checkOutNote: '',
      createdAt: '2026-12-10T06:45:00.000Z',
      updatedAt: '2026-12-10T11:15:00.000Z',
    },
    {
      id: 'att_2',
      shiftId: 'sh_2',
      kioskId: 'ksk_1',
      userId: 'u_an',
      workDate: '2026-12-10',
      shiftName: 'Ca Chiều',
      expectedStartTime: '12:00',
      expectedEndTime: '17:00',
      checkInAt: '2026-12-10T12:00:00.000Z',
      checkInLat: 10.77,
      checkInLng: 106.7,
      checkInDistanceMeters: 20,
      checkInGpsWarning: false,
      checkInStatus: 'on_time',
      checkInNote: '',
      noticeAcknowledged: true,
      checkOutAt: '2026-12-10T17:00:00.000Z',
      checkOutLat: 10.77,
      checkOutLng: 106.7,
      checkOutDistanceMeters: 25,
      checkOutGpsWarning: false,
      checkOutStatus: 'completed',
      checkOutNote: '',
      createdAt: '2026-12-10T12:00:00.000Z',
      updatedAt: '2026-12-10T17:00:00.000Z',
    },
  ];

  const pdfSummary = summarizeAttendancesForPdfReport(sampleAttendances, staffUsers);
  assert.equal(pdfSummary.totalRecords, 2);
  assert.equal(pdfSummary.uniqueStaffCount, 2);
  assert.equal(pdfSummary.totalWorkedMinutes, 270 + 300);
  assert.equal(pdfSummary.onTimeCount, 1);
  assert.equal(pdfSummary.lateCount, 1);
  assert.equal(pdfSummary.earlyCheckoutCount, 1);
  assert.equal(pdfSummary.completedCount, 2);
  assert.equal(pdfSummary.gpsWarningCount, 1);
  assert.deepEqual(
    pdfSummary.staffSummaries.map((r) => r.staffName),
    ['Nguyễn An', 'Trần Trung']
  );

  // 3. UI & dynamic-import wiring across GanttTimelineView, exportReports, TakeawayAttendanceView & StaffAttendanceHub
  const ganttSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GanttTimelineView.tsx'), 'utf8');
  assert.equal(ganttSrc.includes('STATUS_FILTER_OPTIONS'), true);
  assert.equal(ganttSrc.includes('selectedStatuses'), true);
  assert.equal(ganttSrc.includes('toggleStatusFilter'), true);
  assert.equal(ganttSrc.includes('aria-label="Lọc theo trạng thái xác nhận"'), true);
  assert.equal(ganttSrc.includes("id: 'full_day'"), true);
  assert.equal(ganttSrc.includes('filterSummary: activeExportFilterSummary'), true);

  const exportSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/utils/exportReports.ts'), 'utf8');
  assert.equal(exportSrc.includes('export async function exportAttendanceToPdf'), true);
  assert.equal(exportSrc.includes('summarizeAttendancesForPdfReport'), true);
  assert.equal(exportSrc.includes('filterSummary?: string'), true);
  assert.equal(
    /^import\s+(?!type\b)[^\n]*from\s+['"](?:jspdf|jspdf-autotable|exceljs)['"]/m.test(exportSrc),
    false,
    'exportReports.ts must keep jspdf/exceljs dynamically imported'
  );

  const attendanceSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TakeawayAttendanceView.tsx'), 'utf8');
  assert.equal(attendanceSrc.includes("await import('../utils/exportReports')"), true);
  assert.equal(attendanceSrc.includes('exportAttendanceToPdf'), true);
  assert.equal(attendanceSrc.includes('aria-label="Xuất báo cáo chấm công PDF"'), true);

  const hubSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/StaffAttendanceHub.tsx'), 'utf8');
  assert.equal(hubSrc.includes("await import('../utils/exportReports')"), true);
  assert.equal(hubSrc.includes('exportScheduleToPdf'), true);
  assert.equal(hubSrc.includes('exportAttendanceToPdf'), true);
  assert.equal(hubSrc.includes('Xuất PDF công'), true);
  assert.equal(hubSrc.includes('aria-label="Xuất báo cáo lịch khai trương PDF"'), true);
});

test('v3.14.1 Header CTA Scoping, Icon-Only Home Customize Button, Minimal Version Placement & Build Auto-Version Sync', () => {
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.equal(
    appSrc.includes("(activeTab === 'schedule' || activeTab === 'map')"),
    true,
    'Create opening CTA on header must only appear on Lịch khai trương (schedule) and Bản đồ (map), never on Thông báo'
  );
  assert.equal(
    appSrc.includes("{hubMode === 'home' && (\n                      <span className=\"text-[9.5px] font-mono"),
    true,
    'Mobile header version tag must only render on Trang chủ (hubMode === home)'
  );
  assert.equal(
    appSrc.split('Ứng dụng đang trong quá trình thử nghiệm.').length - 1 >= 2,
    true
  );

  const hubSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/StaffAttendanceHub.tsx'), 'utf8');
  assert.equal(hubSrc.includes('aria-label="Tùy chỉnh chỉ số hiển thị"'), true);
  assert.equal(hubSrc.includes('aria-expanded={customizeOpen}'), true);
  assert.equal(hubSrc.includes('<span>Tùy chỉnh</span>'), false, 'Home customize button must be icon-only without text label');
  assert.equal(hubSrc.includes('flex items-center gap-1.5 sm:contents w-full min-w-0'), true);

  const loginSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LoginView.tsx'), 'utf8');
  assert.equal(loginSrc.split('APP_VERSION_DISPLAY_TAG').length - 1, 2, 'LoginView must import and render version only on the bottom trial notice line');

  const viteSrc = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf8');
  assert.equal(viteSrc.includes('function syncAppVersionBeforeBuild'), true);
  assert.equal(viteSrc.includes('syncAppVersionBeforeBuild(command);'), true);

  const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8')) as {
    version: string;
  };
  assert.equal(FALLBACK_APP_VERSION, pkg.version);
  assert.equal(parseSemVerParts(pkg.version) !== null, true);

  const versioningMd = fs.readFileSync(path.resolve(process.cwd(), 'VERSIONING.md'), 'utf8');
  for (const milestone of ['`v3.13.0`', '`v3.13.1`', '`v3.14.0`', '`v3.14.1`']) {
    assert.equal(versioningMd.includes(milestone), true, `VERSIONING.md missing ${milestone}`);
  }
});

test('v3.14.2 Audit Hardening: Fail-Closed Kiosk Scope, Overnight Shifts, Payroll Accuracy, PDF/Excel & PWA Sync', () => {
  // 1. Fail-closed filterScopedKiosks for non-global roles
  const sampleKiosks = [
    { id: 'k1', code: 'K1', name: 'Quầy 1', storeId: 's1', isActive: true },
    { id: 'k2', code: 'K2', name: 'Quầy 2', storeId: 's2', isActive: true },
    { id: 'k3', code: 'K3', name: 'Quầy 3', storeId: '', isActive: true },
  ] as Parameters<typeof filterScopedKiosks>[0];
  assert.deepEqual(filterScopedKiosks(sampleKiosks, 'owner', [], []).map((k) => k.id), ['k1', 'k2', 'k3']);
  assert.deepEqual(filterScopedKiosks(sampleKiosks, 'staff', [], []).map((k) => k.id), []);
  assert.deepEqual(filterScopedKiosks(sampleKiosks, 'staff', ['k2'], []).map((k) => k.id), ['k2']);
  assert.deepEqual(filterScopedKiosks(sampleKiosks, 'unknown_role', [], []).map((k) => k.id), []);
  assert.deepEqual(filterScopedKiosks(sampleKiosks, 'store_manager', [], ['s1']).map((k) => k.id), ['k1']);

  // 2. Overnight shift classification (+24h)
  assert.equal(workSessionFromTimeRange('06:00', '12:00'), 'morning');
  assert.equal(workSessionFromTimeRange('13:00', '17:00'), 'afternoon');
  assert.equal(workSessionFromTimeRange('17:00', '22:00'), 'evening');
  assert.equal(workSessionFromTimeRange('08:00', '17:00'), 'full_day');
  assert.equal(workSessionFromTimeRange('22:00', '06:00'), 'evening');
  assert.equal(workSessionFromTimeRange('18:00', '02:00'), 'evening');
  assert.equal(workSessionFromTimeRange('14:00', '02:00'), 'full_day');

  // 3. Inverted checkOutAt < checkInAt holds pay at 0 and flags hasTimeAnomaly
  const shiftBase = {
    id: 'sh_1',
    kioskId: 'k1',
    userId: 'u_staff',
    workDate: '2026-12-10',
    shiftName: 'Ca sáng',
    startTime: '06:00',
    endTime: '12:00',
    status: 'scheduled',
  } as Parameters<typeof calculateShiftEstimatedPay>[0]['shift'];
  const rateCfg = {
    userId: 'u_staff',
    shiftRates: [{ slotIndex: 1, shiftName: 'Ca sáng', unitType: 'per_hour', amount: 30_000 }],
  } as NonNullable<Parameters<typeof calculateShiftEstimatedPay>[0]['rateConfig']>;
  const invertedResult = calculateShiftEstimatedPay({
    shift: shiftBase,
    attendance: {
      id: 'att_1',
      shiftId: 'sh_1',
      kioskId: 'k1',
      userId: 'u_staff',
      workDate: '2026-12-10',
      checkInAt: '2026-12-10T10:00:00',
      checkOutAt: '2026-12-10T08:00:00',
    } as Parameters<typeof calculateShiftEstimatedPay>[0]['attendance'],
    rateConfig: rateCfg,
    dayShiftIndex: 0,
  });
  assert.equal(invertedResult.workedHours, 0);
  assert.equal(invertedResult.accruedToNowPayVnd, 0);
  assert.equal(invertedResult.hasTimeAnomaly, true);

  // 4. Daily payroll summary compares past workDate against real local today (from nowMs), not workDate itself
  const staffUser = {
    id: 'u_staff',
    username: 'staff1',
    internalName: 'Nhân viên A',
    role: 'staff',
    isActive: true,
    storeId: 's1',
    assignedStoreIds: ['s1'],
    assignedKioskIds: ['k1'],
  } as Parameters<typeof computeDailyPayrollSummary>[0]['users'][number];
  const coverUser = {
    id: 'u_cover',
    username: 'cover1',
    internalName: 'Nhân viên Cover',
    role: 'staff',
    isActive: true,
    storeId: 's2',
    assignedStoreIds: ['s2'],
    assignedKioskIds: ['k2'],
  } as Parameters<typeof computeDailyPayrollSummary>[0]['users'][number];
  const dailyPast = computeDailyPayrollSummary({
    workDate: '2026-12-09',
    actorUserId: 'u_owner',
    actorRole: 'owner',
    users: [staffUser],
    kiosks: sampleKiosks,
    shifts: [{ ...shiftBase, id: 'sh_past', workDate: '2026-12-09' }],
    attendances: [
      {
        id: 'att_past',
        shiftId: 'sh_past',
        kioskId: 'k1',
        userId: 'u_staff',
        workDate: '2026-12-09',
        checkInAt: '2026-12-09T06:00:00',
        checkOutAt: null,
      } as Parameters<typeof computeDailyPayrollSummary>[0]['attendances'][number],
    ],
    staffPayrollRates: [rateCfg],
    nowMs: new Date(2026, 11, 10, 7, 0, 0).getTime(),
  });
  assert.equal(dailyPast.shiftItems[0].workedHours, 6);

  // 5. Monthly store filter excludes unassigned kiosks and includes cross-store cover staff without home-store allowances
  const monthlyS1 = computeMonthlyEstimatedPayroll({
    targetMonth: '2026-12',
    actorUserId: 'u_owner',
    actorRole: 'owner',
    users: [staffUser, coverUser],
    stores: [
      { id: 's1', name: 'Cửa hàng 1', isActive: true },
      { id: 's2', name: 'Cửa hàng 2', isActive: true },
    ] as Parameters<typeof computeMonthlyEstimatedPayroll>[0]['stores'],
    kiosks: sampleKiosks,
    shifts: [
      shiftBase,
      { ...shiftBase, id: 'sh_unassigned', kioskId: 'k3', workDate: '2026-12-11' },
      { ...shiftBase, id: 'sh_cover', kioskId: 'k1', userId: 'u_cover', workDate: '2026-12-12' },
    ],
    attendances: [],
    standardDaysConfigs: [],
    staffPayrollRates: [rateCfg, { ...rateCfg, userId: 'u_cover' }],
    payrollEntries: [
      {
        id: 'pe_1',
        userId: 'u_cover',
        kind: 'allowance',
        amount: 500_000,
        targetMonth: '2026-12',
        isRecurring: false,
      } as unknown as Parameters<typeof computeMonthlyEstimatedPayroll>[0]['payrollEntries'][number],
    ],
    salaryAdvanceRequests: [],
    storeFilter: 's1',
  });
  const staffRow = monthlyS1.rows.find((r) => r.user.id === 'u_staff');
  const coverRow = monthlyS1.rows.find((r) => r.user.id === 'u_cover');
  assert.equal(staffRow?.scheduledShiftCount, 1, 'Unassigned kiosk shift must not leak into store s1');
  assert.equal(coverRow?.scheduledShiftCount, 1, 'Cross-store cover shift worked at s1 must appear in s1 report');
  assert.equal(coverRow?.isCrossStoreCover, true);
  assert.equal(coverRow?.allowancesVnd, 0, 'Home-store monthly allowances must not be attached to guest store cover row');

  // 6. Owner role is exempt from opening overlap inside collectKioskShiftConflicts
  const ownerUser = { ...staffUser, id: 'u_owner', role: 'owner' as const, internalName: 'Chủ sở hữu' };
  const ownerConflicts = collectKioskShiftConflicts({
    targetUserIds: ['u_owner'],
    targetWorkDates: ['2026-12-10'],
    template: {
      id: 'tpl_1',
      name: 'Ca sáng',
      startTime: '06:00',
      endTime: '12:00',
      earlyCheckInMinutes: 15,
      lateGraceMinutes: 10,
    },
    targetKioskId: 'k1',
    users: [ownerUser],
    kiosks: sampleKiosks,
    existingShifts: [],
    openings: [
      {
        id: 'op_1',
        customerName: 'KH A',
        locationName: 'Điểm A',
        startDate: '2026-12-10',
        endDate: '2026-12-10',
        status: 'active',
      } as Parameters<typeof collectKioskShiftConflicts>[0]['openings'][number],
    ],
    assignments: [
      {
        id: 'asg_1',
        openingId: 'op_1',
        userId: 'u_owner',
        workDate: '2026-12-10',
        session: 'morning',
        confirmationStatus: 'confirmed',
      } as Parameters<typeof collectKioskShiftConflicts>[0]['assignments'][number],
    ],
    dayOffs: [],
  });
  assert.equal(ownerConflicts.filter((w) => w.kind === 'opening').length, 0);

  // 7. PDF pagination guard, local export file date & Excel context metadata
  assert.equal(resolvePdfSectionHeadingY(120, 210).needsPageBreak, false);
  const nearBottom = resolvePdfSectionHeadingY(180, 210);
  assert.equal(nearBottom.needsPageBreak, true);
  assert.equal(nearBottom.headingY, 16);
  assert.equal(formatLocalExportFileDate(new Date(2026, 11, 11, 0, 30, 0)), '2026-12-11');

  const exportSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/utils/exportReports.ts'), 'utf8');
  assert.equal(exportSrc.includes('toISOString().slice(0, 10)'), false);
  assert.equal(exportSrc.includes('addPdfPageFooters'), true);
  assert.equal(exportSrc.includes('applySheetContextBanner'), true);

  // 8. PWA SW same-origin check, PDF font CacheFirst route, SKIP_WAITING waitUntil, selective cache reset & asset cleanup
  const swSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/sw.ts'), 'utf8');
  assert.equal(swSrc.includes('function resolveSameOriginUrl'), true);
  assert.equal(swSrc.includes('const targetUrl = resolveSameOriginUrl(targetPath, fallbackHomeUrl)'), true);
  assert.equal(swSrc.includes("cacheName: 'pdf-fonts-cache'"), true);
  assert.equal(swSrc.includes('event.waitUntil(activation)'), true);

  assert.equal(shouldPreserveBrowserCache('pdf-fonts-cache'), true);
  assert.equal(shouldPreserveBrowserCache('osm-tiles-cache'), true);
  assert.equal(shouldPreserveBrowserCache('workbox-precache-v2'), false);

  const viteSrc = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf8');
  assert.equal(viteSrc.includes('Logo_HCN_Coffee_94717708.png'), true);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'public/assets/aistudio/Logo_HCN_Coffee_94717708.png')), true);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'public/assets/aistudio/image_7dc1998b.png')), false);
});

test('v3.15.0 Round 2 Scaling & Reliability: ErrorBoundary, Atomic Approvals, Payroll Excel/PDF, 90-Day Window, Persistent Cache & Asset Optimization', () => {
  // 1. 90-day history window cutoff helpers
  const refDate = new Date(2026, 11, 11, 10, 0, 0); // 2026-12-11
  const cutoffYmd = computeHistoryWindowCutoffYMD(90, refDate);
  const cutoffMonth = computeHistoryWindowCutoffMonth(90, refDate);
  assert.equal(cutoffYmd, '2026-09-12');
  assert.equal(cutoffMonth, '2026-09');
  assert.equal(doesDateOrMonthPredateCutoff('2026-08', cutoffYmd), true);
  assert.equal(doesDateOrMonthPredateCutoff('2026-09', cutoffYmd), false);
  assert.equal(doesDateOrMonthPredateCutoff('2026-09-11', cutoffYmd), true);
  assert.equal(doesDateOrMonthPredateCutoff('2026-09-12', cutoffYmd), false);
  assert.equal(doesDateOrMonthPredateCutoff('2027-01-05', cutoffYmd), false);

  // 2. Inverted attendance timestamps excluded from completedShifts in PDF summary
  assert.equal(isValidCompletedAttendance('2026-12-10T08:00:00', '2026-12-10T12:00:00'), true);
  assert.equal(isValidCompletedAttendance('2026-12-10T12:00:00', '2026-12-10T08:00:00'), false);
  assert.equal(isValidCompletedAttendance('2026-12-10T08:00:00', null), false);
  const pdfSummary = summarizeAttendancesForPdfReport(
    [
      {
        id: 'a_ok',
        userId: 'u1',
        kioskId: 'k1',
        workDate: '2026-12-10',
        checkInAt: '2026-12-10T08:00:00',
        checkOutAt: '2026-12-10T12:00:00',
        checkInStatus: 'on_time',
        checkOutStatus: 'completed',
      },
      {
        id: 'a_bad',
        userId: 'u1',
        kioskId: 'k1',
        workDate: '2026-12-11',
        checkInAt: '2026-12-11T14:00:00',
        checkOutAt: '2026-12-11T09:00:00',
        checkInStatus: 'on_time',
        checkOutStatus: 'completed',
      },
    ] as Parameters<typeof summarizeAttendancesForPdfReport>[0],
    []
  );
  assert.equal(pdfSummary.totalRecords, 2);
  assert.equal(pdfSummary.completedCount, 1);
  assert.equal(pdfSummary.staffSummaries[0].completedShifts, 1);
  assert.equal(pdfSummary.totalWorkedMinutes, 240);

  // 3. Payroll export row note helper
  const note = buildPayrollExportRowNote({
    isCrossStoreCover: true,
    isMultiStoreSharedAdjustments: false,
    anomalyShiftCount: 2,
    hasRateConfigured: true,
  } as Parameters<typeof buildPayrollExportRowNote>[0]);
  assert.equal(note.includes('Ca tăng cường'), true);
  assert.equal(note.includes('2 ca lỗi giờ vào/ra'), true);

  // 4. Payroll Excel/PDF exports dynamically wired into EstimatedPayrollView & anomaly message in MySalaryView
  const exportSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/utils/exportReports.ts'), 'utf8');
  assert.equal(exportSrc.includes('export async function exportEstimatedPayrollToExcel'), true);
  assert.equal(exportSrc.includes('export async function exportEstimatedPayrollToPdf'), true);
  const estPayrollSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EstimatedPayrollView.tsx'), 'utf8');
  assert.equal(estPayrollSrc.includes('aria-label="Xuất bảng lương Excel"'), true);
  assert.equal(estPayrollSrc.includes('aria-label="Xuất bảng lương PDF"'), true);
  const mySalarySrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/MySalaryView.tsx'), 'utf8');
  assert.equal(mySalarySrc.includes('s.hasTimeAnomaly'), true);

  // 5. ErrorBoundary wired at app and section scope
  const ebSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ErrorBoundary.tsx'), 'utf8');
  assert.equal(ebSrc.includes('isChunkLoadError'), true);
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.equal(appSrc.includes('<ErrorBoundary'), true);
  assert.equal(appSrc.includes('scope="section"'), true);

  // 6. Atomic runTransaction guards + 90-day cutoff in useRealtimeSync + persistentLocalCache in firebase.ts
  const syncSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useRealtimeSync.ts'), 'utf8');
  assert.equal(syncSrc.includes('runTransaction(db,'), true);
  assert.equal(syncSrc.includes('class ConcurrentReviewError'), true);
  assert.equal(syncSrc.includes('DEFAULT_HISTORY_WINDOW_DAYS'), true);
  const fbSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/firebase.ts'), 'utf8');
  assert.equal(fbSrc.includes('persistentLocalCache'), true);
  assert.equal(fbSrc.includes('persistentMultipleTabManager'), true);

  // 7. Server compression, WAL/busy_timeout, push_subscriptions indexes, 120-day pruning & /fonts/ caching
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.equal(serverSrc.includes("import compression from 'compression'"), true);
  assert.equal(serverSrc.includes('app.use(compression('), true);
  assert.equal(serverSrc.includes("pushDb.pragma('busy_timeout = 5000')"), true);
  assert.equal(serverSrc.includes('idx_push_subscriptions_uid'), true);
  assert.equal(serverSrc.includes('SENT_REMINDER_RETENTION_DAYS = 120'), true);
  assert.equal(serverSrc.includes("normalized.includes('/fonts/')"), true);

  // 8. Lightweight favicon (< 50 KB), single version-sync guard, dual theme-color & unused packages removed
  const faviconBytes = fs.statSync(path.resolve(process.cwd(), 'public/favicon.ico')).size;
  assert.equal(faviconBytes < 50_000, true, `favicon.ico should be compact (<50KB), got ${faviconBytes} bytes`);
  const htmlSrc = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  assert.equal(htmlSrc.includes('prefers-color-scheme: light'), true);
  assert.equal(htmlSrc.includes('prefers-color-scheme: dark'), true);
  const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8')) as {
    name: string;
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  assert.equal(pkg.name, 'hcn-staff');
  assert.equal(pkg.dependencies?.motion, undefined);
  assert.equal(pkg.devDependencies?.autoprefixer, undefined);
  const viteSrc = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf8');
  assert.equal(viteSrc.includes("lifecycle === 'build'"), true);
});

test('Task Icons & Group-Coded Colors Sync: 30 unique task icons with subtle borders synchronized across Tasks, Sidebar, Tabs & Search', () => {
  const taskEntries = Object.entries(TASK_VISUALS);
  assert.equal(taskEntries.length, 30, 'Must cover all 30 task actions including Danh mục & Lịch rảnh theo ca');
  assert.ok(TASK_VISUALS.tk_shift_swap, 'Must include tk_shift_swap action');
  assert.ok(TASK_VISUALS.tk_availability, 'Must include tk_availability action');
  assert.ok(TASK_VISUALS.unified_schedule, 'Must include unified_schedule action');
  assert.ok(TASK_VISUALS.tk_checklists, 'Must include tk_checklists action');
  assert.ok(TASK_VISUALS.cat_units && TASK_VISUALS.cat_shifts && TASK_VISUALS.cat_job_titles && TASK_VISUALS.cat_leave_types);

  const iconNames = taskEntries.map(([, v]) => v.iconName);
  assert.equal(
    new Set(iconNames).size,
    taskEntries.length,
    `Every task icon must be unique; duplicates found in: ${iconNames.join(', ')}`
  );

  const iconRefs = taskEntries.map(([, v]) => v.icon);
  assert.equal(
    new Set(iconRefs).size,
    taskEntries.length,
    'Every task must bind a distinct Lucide icon component reference'
  );

  for (const [id, visual] of taskEntries) {
    assert.equal(
      visual.toneClass.includes('border ') && visual.toneClass.includes('dark:'),
      true,
      `Task ${id} toneClass must include subtle border and dark mode contrast pair`
    );
    assert.equal(
      visual.sidebarIconToneClass.includes('text-') && visual.sidebarIconToneClass.includes('dark:'),
      true,
      `Task ${id} sidebarIconToneClass must define light/dark icon tint`
    );
  }

  // Group headers must be distinct from each other AND from all child task icons
  const groupEntries = Object.entries(TASK_GROUP_VISUALS);
  assert.equal(groupEntries.length, 4);
  const groupIconNames = groupEntries.map(([, v]) => v.iconName);
  assert.equal(new Set(groupIconNames).size, groupEntries.length);
  for (const [grpId, grpVisual] of groupEntries) {
    assert.equal(
      iconNames.includes(grpVisual.iconName),
      false,
      `Group header ${grpId} icon (${grpVisual.iconName}) must not collide with any child task icon`
    );
  }

  // Verify shared registry wiring across TasksDirectoryView, ConfigWorkspaceView, and App (Sidebar, Tabs, Quick Search)
  const tasksSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TasksDirectoryView.tsx'), 'utf8');
  assert.equal(tasksSrc.includes("from '../shared/taskVisuals'"), true);
  assert.equal(tasksSrc.includes('TASK_VISUALS[id]'), true);

  const configSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ConfigWorkspaceView.tsx'), 'utf8');
  assert.equal(configSrc.includes("from '../shared/taskVisuals'"), true);
  assert.equal(configSrc.includes('TASK_VISUALS.cfg_approvals.icon'), true);

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.equal(appSrc.includes("from './shared/taskVisuals'"), true);
  assert.equal(appSrc.includes('TASK_GROUP_VISUALS.opening.icon'), true);
  assert.equal(appSrc.includes('TASK_VISUALS.tk_salary.icon'), true);
  assert.equal(appSrc.includes('TASK_VISUALS.help_guide.icon'), true);
  assert.equal(appSrc.includes('cmd.toneClass'), true);
});

test('Wave 1 Weekly Shift Clone & Monthly Punctuality: planning, skip rules, lateness/violation calculations, exports & UI wiring', () => {
  const templates = [
    { id: 'tpl_s', name: 'Ca Sáng', startTime: '06:30', endTime: '12:00', earlyCheckInMinutes: 15, lateGraceMinutes: 5 },
    { id: 'tpl_c', name: 'Ca Chiều', startTime: '14:00', endTime: '19:30', earlyCheckInMinutes: 15, lateGraceMinutes: 10 },
  ];
  const kiosks = [
    { id: 'k1', code: 'TK01', name: 'Quầy Q1', storeId: 'st1', address: '1 Lê Lợi', lat: 10.77, lng: 106.7, radiusMeters: 150, shiftTemplates: templates, isActive: true, createdAt: '', updatedAt: '' },
    { id: 'k_off', code: 'TK02', name: 'Quầy Đóng', storeId: 'st1', address: '2 Lê Lợi', lat: 10.77, lng: 106.7, radiusMeters: 150, shiftTemplates: templates, isActive: false, createdAt: '', updatedAt: '' },
  ] as Parameters<typeof planWeeklyKioskShiftClone>[0]['kiosks'];
  const users = [
    { id: 'u1', username: 'nv1', staffCode: 'NV01', internalName: 'Nguyễn Văn An', role: 'staff', department: 'Takeaway', isActive: true, storeId: 'st1', linkedUid: 'uid1' },
    { id: 'u2', username: 'nv2', staffCode: 'NV02', internalName: 'Trần Thị Bình', role: 'staff', department: 'Takeaway', isActive: true, storeId: 'st1', linkedUid: 'uid2' },
    { id: 'u_off', username: 'nv3', staffCode: 'NV03', internalName: 'Lê Nghỉ Việc', role: 'staff', department: 'Takeaway', isActive: false, storeId: 'st1', linkedUid: 'uid3' },
  ] as unknown as Parameters<typeof computeMonthlyPunctualityReport>[0]['users'];

  const shifts = [
    // Valid Monday morning shift -> clones to target Monday (note copied)
    { id: 's1', kioskId: 'k1', userId: 'u1', workDate: '2026-08-03', shiftTemplateId: 'tpl_s', shiftName: 'Ca Sáng', startTime: '06:30', endTime: '12:00', earlyCheckInMinutes: 15, lateGraceMinutes: 5, status: 'scheduled', notes: 'Chuẩn bị đá' },
    // Tuesday afternoon shift -> u1 has morning-only day off, so afternoon should STILL clone!
    { id: 's2', kioskId: 'k1', userId: 'u1', workDate: '2026-08-04', shiftTemplateId: 'tpl_c', shiftName: 'Ca Chiều', startTime: '14:00', endTime: '19:30', earlyCheckInMinutes: 15, lateGraceMinutes: 10, status: 'scheduled', notes: '' },
    // Tuesday morning shift -> u1 has morning day off -> skipped as day_off
    { id: 's3', kioskId: 'k1', userId: 'u1', workDate: '2026-08-04', shiftTemplateId: 'tpl_s', shiftName: 'Ca Sáng', startTime: '06:30', endTime: '12:00', earlyCheckInMinutes: 15, lateGraceMinutes: 5, status: 'scheduled' },
    // Wednesday morning for u2 -> already exists on target Wednesday -> skipped as duplicate_shift
    { id: 's4', kioskId: 'k1', userId: 'u2', workDate: '2026-08-05', shiftTemplateId: 'tpl_s', shiftName: 'Ca Sáng', startTime: '06:30', endTime: '12:00', earlyCheckInMinutes: 15, lateGraceMinutes: 5, status: 'scheduled' },
    { id: 's4_existing_target', kioskId: 'k1', userId: 'u2', workDate: '2026-08-12', shiftTemplateId: 'tpl_s', shiftName: 'Ca Sáng', startTime: '06:30', endTime: '12:00', earlyCheckInMinutes: 15, lateGraceMinutes: 5, status: 'scheduled' },
    // Inactive user -> skipped as inactive_user
    { id: 's5', kioskId: 'k1', userId: 'u_off', workDate: '2026-08-06', shiftTemplateId: 'tpl_s', shiftName: 'Ca Sáng', startTime: '06:30', endTime: '12:00', earlyCheckInMinutes: 15, lateGraceMinutes: 5, status: 'scheduled' },
    // Missing template -> skipped as missing_template
    { id: 's6', kioskId: 'k1', userId: 'u2', workDate: '2026-08-07', shiftTemplateId: 'tpl_deleted', shiftName: 'Ca Đêm', startTime: '22:00', endTime: '23:30', earlyCheckInMinutes: 15, lateGraceMinutes: 5, status: 'scheduled' },
    // Inactive kiosk -> skipped as inactive_kiosk
    { id: 's7', kioskId: 'k_off', userId: 'u1', workDate: '2026-08-03', shiftTemplateId: 'tpl_s', shiftName: 'Ca Sáng', startTime: '06:30', endTime: '12:00', earlyCheckInMinutes: 15, lateGraceMinutes: 5, status: 'scheduled' },
    // Supplemental approved shift -> ignored in weekly clone source
    { id: 's_sup', kioskId: 'k1', userId: 'u2', workDate: '2026-08-08', shiftTemplateId: 'tpl_c', shiftName: 'Ca Chiều', startTime: '14:00', endTime: '19:30', earlyCheckInMinutes: 15, lateGraceMinutes: 10, status: 'scheduled', sourceType: 'supplemental_request' },
  ] as unknown as Parameters<typeof planWeeklyKioskShiftClone>[0]['shifts'];

  const dayOffs = [
    { id: 'off1', userId: 'u1', workDate: '2026-08-11', session: 'morning', reason: 'Khám bệnh' },
  ] as unknown as Parameters<typeof planWeeklyKioskShiftClone>[0]['dayOffs'];

  const plan = planWeeklyKioskShiftClone({
    sourceStartYMD: '2026-08-03',
    targetStartYMD: '2026-08-10',
    kioskIds: ['k1', 'k_off'],
    kiosks,
    shifts,
    users,
    dayOffs,
    skipDayOffUsers: true,
    copyNotes: true,
  });

  assert.equal(plan.sourceCount, 7);
  assert.equal(plan.toCreate.length, 2);
  assert.equal(plan.toCreate[0].workDate, '2026-08-10');
  assert.equal(plan.toCreate[0].notes, 'Chuẩn bị đá');
  assert.equal(plan.toCreate[1].workDate, '2026-08-11');
  assert.equal(plan.toCreate[1].shiftTemplateId, 'tpl_c');
  assert.equal(plan.skippedCounts.day_off, 1);
  assert.equal(plan.skippedCounts.duplicate_shift, 1);
  assert.equal(plan.skippedCounts.inactive_user, 1);
  assert.equal(plan.skippedCounts.missing_template, 1);
  assert.equal(plan.skippedCounts.inactive_kiosk, 1);
  assert.equal(plan.skippedCounts.no_permission, 0);

  // Permission guard + copyNotes=false check
  const scopedPlan = planWeeklyKioskShiftClone({
    sourceStartYMD: '2026-08-03',
    targetStartYMD: '2026-08-10',
    kioskIds: ['k1'],
    kiosks,
    shifts,
    users,
    dayOffs: [],
    skipDayOffUsers: false,
    copyNotes: false,
    canManageShiftForTarget: ({ staff }) => staff.id !== 'u1',
  });
  assert.equal(scopedPlan.skippedCounts.no_permission, 3);
  assert.equal(scopedPlan.toCreate.length, 0);

  // Late minutes helper respects grace window
  const onTimeIso = new Date(2026, 7, 3, 6, 35, 0).toISOString();
  const lateIso = new Date(2026, 7, 3, 6, 47, 0).toISOString();
  assert.equal(computeCheckInLateMinutes('2026-08-03', '06:30', onTimeIso, 5), 0);
  assert.equal(computeCheckInLateMinutes('2026-08-03', '06:30', lateIso, 5), 17);

  // Monthly Punctuality Report calculations
  const stores = [{ id: 'st1', code: 'CH01', name: 'Cửa hàng Q1', address: '1 Lê Lợi', isActive: true, createdAt: '', updatedAt: '' }] as unknown as Parameters<typeof computeMonthlyPunctualityReport>[0]['stores'];
  const punctualityShifts = [
    // Past shift 1: u1 on time + early checkout + GPS warning
    { id: 'ps1', kioskId: 'k1', userId: 'u1', workDate: '2026-08-03', shiftTemplateId: 'tpl_s', shiftName: 'Ca Sáng', startTime: '06:30', endTime: '12:00', earlyCheckInMinutes: 15, lateGraceMinutes: 5, status: 'scheduled' },
    // Past shift 2: u1 late 17m + normal checkout
    { id: 'ps2', kioskId: 'k1', userId: 'u1', workDate: '2026-08-04', shiftTemplateId: 'tpl_s', shiftName: 'Ca Sáng', startTime: '06:30', endTime: '12:00', earlyCheckInMinutes: 15, lateGraceMinutes: 5, status: 'scheduled' },
    // Past shift 3: u1 missed shift (no check-in before todayYMD)
    { id: 'ps3', kioskId: 'k1', userId: 'u1', workDate: '2026-08-05', shiftTemplateId: 'tpl_s', shiftName: 'Ca Sáng', startTime: '06:30', endTime: '12:00', earlyCheckInMinutes: 15, lateGraceMinutes: 5, status: 'scheduled' },
    // Past shift 4: u2 missing checkout
    { id: 'ps4', kioskId: 'k1', userId: 'u2', workDate: '2026-08-03', shiftTemplateId: 'tpl_c', shiftName: 'Ca Chiều', startTime: '14:00', endTime: '19:30', earlyCheckInMinutes: 15, lateGraceMinutes: 10, status: 'scheduled' },
    // Past shift 5: u2 time anomaly (checkOut < checkIn)
    { id: 'ps5', kioskId: 'k1', userId: 'u2', workDate: '2026-08-04', shiftTemplateId: 'tpl_c', shiftName: 'Ca Chiều', startTime: '14:00', endTime: '19:30', earlyCheckInMinutes: 15, lateGraceMinutes: 10, status: 'scheduled' },
    // Future shift: u1 scheduled after todayYMD -> counted in scheduledFullMonthCount, NOT missedShiftCount
    { id: 'ps_future', kioskId: 'k1', userId: 'u1', workDate: '2026-08-25', shiftTemplateId: 'tpl_s', shiftName: 'Ca Sáng', startTime: '06:30', endTime: '12:00', earlyCheckInMinutes: 15, lateGraceMinutes: 5, status: 'scheduled' },
  ] as unknown as Parameters<typeof computeMonthlyPunctualityReport>[0]['shifts'];

  const punctualityAttendances = [
    {
      id: 'att1', shiftId: 'ps1', kioskId: 'k1', userId: 'u1', workDate: '2026-08-03',
      checkInAt: new Date(2026, 7, 3, 6, 32, 0).toISOString(),
      checkOutAt: new Date(2026, 7, 3, 11, 30, 0).toISOString(),
      checkInStatus: 'on_time', checkOutStatus: 'early_checkout', checkInGpsWarning: true,
      checkInDistanceMeters: 220, workedMinutes: 298,
    },
    {
      id: 'att2', shiftId: 'ps2', kioskId: 'k1', userId: 'u1', workDate: '2026-08-04',
      checkInAt: new Date(2026, 7, 4, 6, 47, 0).toISOString(),
      checkOutAt: new Date(2026, 7, 4, 12, 2, 0).toISOString(),
      checkInStatus: 'late', checkOutStatus: 'normal', checkInGpsWarning: false,
      checkInDistanceMeters: 20, workedMinutes: 315,
    },
    {
      id: 'att4', shiftId: 'ps4', kioskId: 'k1', userId: 'u2', workDate: '2026-08-03',
      checkInAt: new Date(2026, 7, 3, 14, 0, 0).toISOString(),
      checkOutAt: null,
      checkInStatus: 'on_time', checkOutStatus: undefined, checkInGpsWarning: false,
      checkInDistanceMeters: 15, workedMinutes: 0,
    },
    {
      id: 'att5', shiftId: 'ps5', kioskId: 'k1', userId: 'u2', workDate: '2026-08-04',
      checkInAt: new Date(2026, 7, 4, 14, 0, 0).toISOString(),
      checkOutAt: new Date(2026, 7, 4, 13, 30, 0).toISOString(),
      checkInStatus: 'on_time', checkOutStatus: 'normal', checkInGpsWarning: false,
      checkInDistanceMeters: 10, workedMinutes: 0,
    },
  ] as unknown as Parameters<typeof computeMonthlyPunctualityReport>[0]['attendances'];

  const report = computeMonthlyPunctualityReport({
    monthYM: '2026-08',
    shifts: punctualityShifts,
    attendances: punctualityAttendances,
    users,
    kiosks,
    stores,
    todayYMD: '2026-08-10',
  });

  assert.equal(report.staffCount, 2);
  assert.equal(report.totalScheduledFullMonth, 6);
  assert.equal(report.totalScheduledToDate, 5);
  assert.equal(report.totalCheckedIn, 4);
  assert.equal(report.totalOnTime, 3);
  assert.equal(report.totalLateCount, 1);
  assert.equal(report.totalLateMinutes, 17);
  assert.equal(report.totalEarlyCheckoutCount, 1);
  assert.equal(report.totalGpsWarningCount, 1);
  assert.equal(report.totalMissingCheckoutCount, 1);
  assert.equal(report.totalAnomalyCount, 1);
  assert.equal(report.totalMissedShiftCount, 1);
  assert.equal(report.overallPunctualityRatePct, 75);
  assert.equal(report.kioskSummaries.length, 1);
  assert.equal(formatPunctualityRateLabel(report.overallPunctualityRatePct), '75.0%');
  assert.equal(formatPunctualityRateLabel(null), '—');

  const u1Row = report.rows.find((r) => r.userId === 'u1');
  const u2Row = report.rows.find((r) => r.userId === 'u2');
  assert.ok(u1Row);
  assert.ok(u2Row);
  assert.equal(u1Row.scheduledFullMonthCount, 4);
  assert.equal(u1Row.scheduledToDateCount, 3);
  assert.equal(u1Row.missedShiftCount, 1);
  assert.equal(u1Row.punctualityRatePct, 50);
  assert.equal(u2Row.missingCheckoutCount, 1);
  assert.equal(u2Row.anomalyCount, 1);
  const u2Note = buildMonthlyPunctualityRowNote(u2Row);
  assert.equal(u2Note.includes('1 ca lỗi giờ vào/ra'), true);
  assert.equal(u2Note.includes('1 ca thiếu check-out'), true);

  // Scoped filter check
  const scopedReport = computeMonthlyPunctualityReport({
    monthYM: '2026-08',
    shifts: punctualityShifts,
    attendances: punctualityAttendances,
    users,
    kiosks,
    stores,
    todayYMD: '2026-08-10',
    canIncludeRecord: ({ userId }) => userId === 'u1',
  });
  assert.equal(scopedReport.rows.length, 1);
  assert.equal(scopedReport.rows[0].userId, 'u1');

  // Wave 1 static wiring verification across components, hooks, exports & App
  const kiosksViewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TakeawayKiosksView.tsx'), 'utf8');
  assert.equal(kiosksViewSrc.includes('onCloneWeeklyShifts'), true);
  assert.equal(kiosksViewSrc.includes('planWeeklyKioskShiftClone'), true);
  assert.equal(kiosksViewSrc.includes('Sao chép lịch tuần'), true);

  const attViewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TakeawayAttendanceView.tsx'), 'utf8');
  assert.equal(attViewSrc.includes("'monthly_punctuality'"), true);
  assert.equal(attViewSrc.includes('computeMonthlyPunctualityReport'), true);
  assert.equal(attViewSrc.includes('exportMonthlyPunctualityToExcel'), true);
  assert.equal(attViewSrc.includes('exportMonthlyPunctualityToPdf'), true);
  assert.equal(attViewSrc.includes('onEnsureHistoryForDate'), true);

  const hubSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/StaffAttendanceHub.tsx'), 'utf8');
  assert.equal(hubSrc.includes("'monthly_punctuality'"), true);
  assert.equal(hubSrc.includes('Chuyên cần tháng'), true);

  const syncSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useRealtimeSync.ts'), 'utf8');
  assert.equal(syncSrc.includes('cloneWeeklyKioskShifts'), true);

  const exportSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/utils/exportReports.ts'), 'utf8');
  assert.equal(exportSrc.includes('export async function exportMonthlyPunctualityToExcel'), true);
  assert.equal(exportSrc.includes('export async function exportMonthlyPunctualityToPdf'), true);

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.equal(appSrc.includes('onCloneWeeklyShifts={cloneWeeklyKioskShifts}'), true);
  assert.equal(appSrc.includes("'monthly_punctuality'"), true);
});

test('Wave 2 Shift Swap & Standardized Open/Close Checklists: same-scope swap, conflict checks, mandatory checklist enforcement, rules & UI wiring', () => {
  const kiosks = [
    { id: 'k1', code: 'TK01', name: 'Quầy Q1', storeId: 'st1', address: '1 Lê Lợi', lat: 10.77, lng: 106.7, mapsUrl: '', radiusMeters: 150, checkInNotice: '', shiftTemplates: [], isActive: true, createdBy: 'u_admin', createdAt: '', updatedAt: '' },
    { id: 'k2', code: 'TK02', name: 'Quầy Q1B', storeId: 'st1', address: '2 Lê Lợi', lat: 10.77, lng: 106.7, mapsUrl: '', radiusMeters: 150, checkInNotice: '', shiftTemplates: [], isActive: true, createdBy: 'u_admin', createdAt: '', updatedAt: '' },
    { id: 'k_other', code: 'TK99', name: 'Quầy Q3', storeId: 'st2', address: '9 Võ Văn Tần', lat: 10.78, lng: 106.69, mapsUrl: '', radiusMeters: 150, checkInNotice: '', shiftTemplates: [], isActive: true, createdBy: 'u_admin', createdAt: '', updatedAt: '' },
  ] as Parameters<typeof findEligibleShiftSwapPeers>[0]['kiosks'];

  const reqUser = {
    ...makeUser('u_req', 'Nguyễn Văn A'),
    storeId: 'st1',
    assignedStoreIds: ['st1'],
    assignedKioskIds: ['k1', 'k2'],
    allowedWorkspaces: ['takeaway' as const],
  };
  const sameStorePeer = {
    ...makeUser('u_peer_1', 'Trần Thị B'),
    storeId: 'st1',
    assignedStoreIds: ['st1'],
    assignedKioskIds: ['k1', 'k2'],
    allowedWorkspaces: ['takeaway' as const],
  };
  const sameKioskOnlyPeer = {
    ...makeUser('u_peer_k1', 'Lê Văn C'),
    storeId: '',
    assignedStoreIds: [],
    assignedKioskIds: ['k1'],
    allowedWorkspaces: ['takeaway' as const],
  };
  const otherStorePeer = {
    ...makeUser('u_peer_st2', 'Phạm Thị D'),
    storeId: 'st2',
    assignedStoreIds: ['st2'],
    assignedKioskIds: ['k_other'],
    allowedWorkspaces: ['takeaway' as const],
  };
  const managerPeer = {
    ...makeUser('u_mgr_st1', 'QL Cửa Hàng 1'),
    role: 'store_manager' as const,
    storeId: 'st1',
    assignedStoreIds: ['st1'],
    allowedWorkspaces: ['takeaway' as const],
  };
  const inactivePeer = {
    ...sameStorePeer,
    id: 'u_inactive',
    isActive: false,
  };

  assert.equal(
    canUsersSwapInSameScope({ sourceKioskId: 'k1', sourceStoreId: 'st1', requester: reqUser, peer: sameStorePeer, kiosks }),
    true
  );
  assert.equal(
    canUsersSwapInSameScope({ sourceKioskId: 'k1', sourceStoreId: 'st1', requester: reqUser, peer: sameKioskOnlyPeer, kiosks }),
    true
  );
  assert.equal(
    canUsersSwapInSameScope({ sourceKioskId: 'k1', sourceStoreId: 'st1', requester: reqUser, peer: otherStorePeer, kiosks }),
    false
  );
  assert.equal(
    canUsersSwapInSameScope({ sourceKioskId: 'k1', sourceStoreId: 'st1', requester: reqUser, peer: managerPeer, kiosks }),
    false
  );
  assert.equal(
    canUsersSwapInSameScope({ sourceKioskId: 'k1', sourceStoreId: 'st1', requester: reqUser, peer: inactivePeer, kiosks }),
    false
  );
  assert.equal(
    canUsersSwapInSameScope({ sourceKioskId: 'k1', sourceStoreId: 'st1', requester: reqUser, peer: reqUser, kiosks }),
    false
  );

  // Shift eligibility & peer discovery
  const futureDate = '2026-12-20';
  const sourceShift = {
    id: 'sh_src',
    kioskId: 'k1',
    userId: 'u_req',
    assigneeUid: 'uid_req',
    workDate: futureDate,
    shiftTemplateId: 'tpl_s',
    shiftName: 'Ca Sáng',
    startTime: '06:30',
    endTime: '11:30',
    earlyCheckInMinutes: 15,
    lateGraceMinutes: 5,
    status: 'scheduled' as const,
    notes: '',
    createdBy: 'u_mgr',
    createdByUid: 'uid_mgr',
    managerUids: ['uid_mgr'],
    createdAt: '',
    updatedAt: '',
  };
  const peerConflictingMorningShift = {
    ...sourceShift,
    id: 'sh_peer_overlap',
    kioskId: 'k2',
    userId: 'u_peer_1',
    assigneeUid: 'uid_p1',
    startTime: '08:00',
    endTime: '12:00',
  };
  const peerSwappableEveningShift = {
    ...sourceShift,
    id: 'sh_peer_eve',
    kioskId: 'k1',
    userId: 'u_peer_1',
    assigneeUid: 'uid_p1',
    shiftName: 'Ca Tối',
    startTime: '17:00',
    endTime: '21:30',
  };

  const nowBeforeShift = new Date(2026, 11, 20, 6, 0, 0).getTime();
  const nowAfterShift = computeKioskShiftEndMs(sourceShift) + 60_000;
  assert.equal(
    isKioskShiftEligibleForSwap({ shift: sourceShift, attendances: [], activeSwaps: [], nowMs: nowBeforeShift }).eligible,
    true
  );
  assert.equal(
    isKioskShiftEligibleForSwap({ shift: sourceShift, attendances: [], activeSwaps: [], nowMs: nowAfterShift }).eligible,
    false
  );

  const peers = findEligibleShiftSwapPeers({
    sourceShift,
    requester: reqUser,
    users: [reqUser, sameStorePeer, sameKioskOnlyPeer, otherStorePeer, managerPeer, inactivePeer],
    kiosks,
    shifts: [sourceShift, peerConflictingMorningShift, peerSwappableEveningShift],
    attendances: [],
    dayOffs: [
      {
        id: 'off_k1',
        userId: 'u_peer_k1',
        workDate: futureDate,
        session: 'morning',
        reason: 'Bận sáng',
        createdByUserId: 'u_peer_k1',
        createdAt: '',
        updatedAt: '',
      },
    ],
    activeSwaps: [],
    nowMs: nowBeforeShift,
  });

  // Only u_peer_1 & u_peer_k1 pass same-scope check
  assert.equal(peers.length, 2);
  const p1 = peers.find((p) => p.peer.id === 'u_peer_1');
  const pk1 = peers.find((p) => p.peer.id === 'u_peer_k1');
  assert.ok(p1);
  assert.ok(pk1);
  // u_peer_1 has morning conflict so cannot 1-way give-away, and cannot swap evening shift while still holding morning overlap,
  // BUT CAN 2-way swap sh_peer_overlap itself!
  assert.equal(p1.canGiveAway, false);
  assert.deepEqual(
    p1.twoWayShifts.map((s) => s.id),
    ['sh_peer_overlap']
  );
  // u_peer_k1 has morning day off -> cannot take morning shift either
  assert.equal(pk1.canGiveAway, false);

  // If peer ONLY holds an evening shift (no morning overlap), both 1-way and 2-way swap are valid!
  const peersNoOverlap = findEligibleShiftSwapPeers({
    sourceShift,
    requester: reqUser,
    users: [reqUser, sameStorePeer],
    kiosks,
    shifts: [sourceShift, peerSwappableEveningShift],
    attendances: [],
    dayOffs: [],
    activeSwaps: [],
    nowMs: nowBeforeShift,
  });
  assert.equal(peersNoOverlap[0].canGiveAway, true);
  assert.deepEqual(
    peersNoOverlap[0].twoWayShifts.map((s) => s.id),
    ['sh_peer_eve']
  );

  // Execution feasibility catches already checked-in shift or schedule conflict
  assert.equal(
    evaluateSwapExecutionFeasibility({
      swap: {
        swapMode: 'two_way_swap',
        sourceShiftId: sourceShift.id,
        targetShiftId: peerSwappableEveningShift.id,
        requesterUserId: 'u_req',
        targetUserId: 'u_peer_1',
      },
      sourceShift,
      targetShift: peerSwappableEveningShift,
      shifts: [sourceShift, peerSwappableEveningShift],
      attendances: [],
      dayOffs: [],
      kiosks,
    }).valid,
    true
  );
  assert.equal(
    evaluateSwapExecutionFeasibility({
      swap: {
        swapMode: 'give_away',
        sourceShiftId: sourceShift.id,
        targetShiftId: '',
        requesterUserId: 'u_req',
        targetUserId: 'u_peer_1',
      },
      sourceShift,
      targetShift: null,
      shifts: [sourceShift, peerConflictingMorningShift],
      attendances: [],
      dayOffs: [],
      kiosks,
    }).valid,
    false
  );

  // Manager review permission checks (staff blocked, scoped store_manager allowed for own store only)
  assert.equal(
    canManagerReviewShiftSwap({
      actorUserId: 'u_req',
      actorUid: 'uid_req',
      actorRole: 'staff',
      kioskStoreId: 'st1',
      kiosks,
      requester: reqUser,
      targetPeer: sameStorePeer,
    }),
    false
  );
  assert.equal(
    canManagerReviewShiftSwap({
      actorUserId: 'u_mgr_st1',
      actorUid: 'uid_mgr_st1',
      actorRole: 'store_manager',
      actorAssignedStoreIds: ['st1'],
      kioskStoreId: 'st1',
      kiosks,
      requester: reqUser,
      targetPeer: sameStorePeer,
    }),
    true
  );
  assert.equal(
    canManagerReviewShiftSwap({
      actorUserId: 'u_mgr_st1',
      actorUid: 'uid_mgr_st1',
      actorRole: 'store_manager',
      actorAssignedStoreIds: ['st1'],
      kioskStoreId: 'st2',
      kiosks,
      requester: otherStorePeer,
      targetPeer: otherStorePeer,
    }),
    false
  );

  // Labels sanity
  assert.equal(shiftSwapStatusLabel('pending_peer'), 'Chờ đồng nghiệp xác nhận');
  assert.equal(shiftSwapModeLabel('two_way_swap'), 'Đổi ca 2 chiều');
  assert.equal(checklistPhaseLabel('opening'), 'Checklist mở quầy');

  // Standardized Checklists: sanitization, hierarchy resolution & mandatory gate
  assert.ok(DEFAULT_GLOBAL_CHECKLIST_OPENING_ITEMS.length >= 3);
  assert.ok(DEFAULT_GLOBAL_CHECKLIST_CLOSING_ITEMS.length >= 3);

  const sanitized = sanitizeChecklistItems([
    { id: 'Custom One', title: 'Kiểm tra máy xay cà phê', required: true, issueCategory: 'equipment' },
    { id: 'Custom One', title: 'Trùng id sẽ tự tách', required: false, issueCategory: 'invalid_cat' },
    { id: 'empty', title: '   ' },
  ]);
  assert.equal(sanitized.length, 2);
  assert.notEqual(sanitized[0].id, sanitized[1].id);
  assert.equal(sanitized[1].issueCategory, 'other');

  const templates = [
    {
      id: 'global',
      scopeType: 'global' as const,
      kioskId: '',
      useGlobalDefault: false,
      openingItems: [{ id: 'g_open_1', title: 'Chuẩn bị đá & sữa', required: true, issueCategory: 'equipment' as const }],
      closingItems: [{ id: 'g_close_1', title: 'Bàn giao tiền mặt', required: true, issueCategory: 'customer_sales' as const }],
      updatedByUserId: 'u_admin',
      updatedByUid: 'uid_admin',
      updatedByName: 'Admin',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'k1',
      scopeType: 'kiosk' as const,
      kioskId: 'k1',
      useGlobalDefault: false,
      openingItems: [
        { id: 'k1_open_1', title: 'Bật đèn bảng hiệu K1', required: true, issueCategory: 'equipment' as const },
        { id: 'k1_open_opt', title: 'Lau gương quầy (tùy chọn)', required: false, issueCategory: 'location' as const },
      ],
      closingItems: [],
      updatedByUserId: 'u_mgr',
      updatedByUid: 'uid_mgr',
      updatedByName: 'Manager',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'k2',
      scopeType: 'kiosk' as const,
      kioskId: 'k2',
      useGlobalDefault: true,
      openingItems: [],
      closingItems: [],
      updatedByUserId: 'u_mgr',
      updatedByUid: 'uid_mgr',
      updatedByName: 'Manager',
      createdAt: '',
      updatedAt: '',
    },
  ];

  const k1Resolved = resolveEffectiveChecklistItems({ kioskId: 'k1', phase: 'opening', templates });
  assert.equal(k1Resolved.source, 'kiosk_custom');
  assert.equal(k1Resolved.items[0].id, 'k1_open_1');

  const k2Resolved = resolveEffectiveChecklistItems({ kioskId: 'k2', phase: 'opening', templates });
  assert.equal(k2Resolved.source, 'global_configured');
  assert.equal(k2Resolved.items[0].id, 'g_open_1');

  const fallbackResolved = resolveEffectiveChecklistItems({ kioskId: 'k1', phase: 'opening', templates: [] });
  assert.equal(fallbackResolved.source, 'built_in_default');

  // Evaluation gate: required missing -> invalid; issue_reported without note -> invalid; issue_reported with note & optional skipped -> valid!
  assert.equal(
    evaluateChecklistCompletion(k1Resolved.items, [
      { itemId: 'k1_open_1', title: 'Bật đèn bảng hiệu K1', required: true, issueCategory: 'equipment', status: 'skipped' },
    ]).valid,
    false
  );
  assert.equal(
    evaluateChecklistCompletion(k1Resolved.items, [
      { itemId: 'k1_open_1', title: 'Bật đèn bảng hiệu K1', required: true, issueCategory: 'equipment', status: 'issue_reported', issueNote: '   ' },
    ]).valid,
    false
  );
  const validEval = evaluateChecklistCompletion(k1Resolved.items, [
    { itemId: 'k1_open_1', title: 'Bật đèn bảng hiệu K1', required: true, issueCategory: 'equipment', status: 'issue_reported', issueNote: 'Cháy bóng đèn logo quầy K1' },
    { itemId: 'k1_open_opt', title: 'Lau gương quầy (tùy chọn)', required: false, issueCategory: 'location', status: 'skipped' },
  ]);
  assert.equal(validEval.valid, true);
  assert.equal(validEval.issueCount, 1);
  assert.equal(validEval.completedRequiredCount, 1);

  // Firestore rules, blueprint, realtime sync & UI integration static assertions
  const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  for (const col of ['kioskShiftSwaps', 'kioskChecklistTemplates', 'kioskChecklistSubmissions']) {
    assert.equal(rulesSrc.includes(`match /${col}/`), true, `firestore.rules missing ${col}`);
  }
  const blueprint = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8')
  ) as { entities?: Record<string, unknown>; firestore?: Record<string, unknown> };
  assert.ok(blueprint.entities?.KioskShiftSwapRequest);
  assert.ok(blueprint.entities?.KioskChecklistTemplate);
  assert.ok(blueprint.entities?.KioskChecklistSubmission);
  assert.ok(blueprint.firestore?.['/kioskShiftSwaps/{swapId}']);
  assert.ok(blueprint.firestore?.['/kioskChecklistTemplates/{templateId}']);
  assert.ok(blueprint.firestore?.['/kioskChecklistSubmissions/{submissionId}']);

  const syncSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useRealtimeSync.ts'), 'utf8');
  assert.equal(syncSrc.includes('createKioskShiftSwap'), true);
  assert.equal(syncSrc.includes('reviewKioskShiftSwap'), true);
  assert.equal(syncSrc.includes('saveKioskChecklistTemplate'), true);
  assert.equal(syncSrc.includes('kioskChecklistSubmissions'), true);

  const attSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TakeawayAttendanceView.tsx'), 'utf8');
  assert.equal(attSrc.includes('KioskChecklistPrompt'), true);
  assert.equal(attSrc.includes('ChecklistSubmissionDetailModal'), true);
  assert.equal(attSrc.includes("sectionTab === 'shift_swap'"), true);

  const unitsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/UnitsManagerPanel.tsx'), 'utf8');
  assert.equal(unitsSrc.includes('ChecklistTemplateModal'), true);
  assert.equal(unitsSrc.includes('Checklist chuẩn chung'), true);

  const hubSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/StaffAttendanceHub.tsx'), 'utf8');
  assert.equal(hubSrc.includes('KioskChecklistPrompt'), true);
  assert.equal(hubSrc.includes('managerPendingSwaps'), true);

  const tasksSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TasksDirectoryView.tsx'), 'utf8');
  assert.equal(tasksSrc.includes("'tk_shift_swap'"), true);

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.equal(appSrc.includes('sb_tk_shift_swap'), true);
  assert.equal(appSrc.includes('kioskChecklistTemplates={kioskChecklistTemplates}'), true);
  assert.equal(appSrc.includes('onReviewShiftSwap={reviewKioskShiftSwap}'), true);
});

test('Wave 3 Payroll Period Closing & Official Payslips: closing role scope, input locks, closing preview diagnostics, frozen snapshot generation, rules & UI wiring', () => {
  // 1. Role & unit scope checks for closing/reopening payroll periods
  assert.equal(canActorClosePayrollPeriod({ actorRole: 'admin', storeId: 'st1' }), true);
  assert.equal(canActorClosePayrollPeriod({ actorRole: 'owner', storeId: 'unassigned' }), true);
  assert.equal(
    canActorClosePayrollPeriod({
      actorRole: 'chain_manager',
      actorAssignedStoreIds: ['st1', 'st2'],
      storeId: 'st1',
    }),
    true
  );
  assert.equal(
    canActorClosePayrollPeriod({
      actorRole: 'chain_manager',
      actorAssignedStoreIds: ['st1'],
      storeId: 'st2',
    }),
    false
  );
  assert.equal(
    canActorClosePayrollPeriod({
      actorRole: 'chain_manager',
      actorAssignedStoreIds: [],
      storeId: 'st2',
    }),
    true
  );
  assert.equal(
    canActorClosePayrollPeriod({
      actorRole: 'store_manager',
      actorAssignedStoreIds: ['st1'],
      storeId: 'st1',
    }),
    false
  );
  assert.equal(
    canActorClosePayrollPeriod({
      actorRole: 'shop_manager',
      actorAssignedStoreIds: ['st1'],
      storeId: 'st1',
    }),
    false
  );
  assert.equal(canActorClosePayrollPeriod({ actorRole: 'staff', storeId: 'st1' }), false);

  // 2. Lock helper behavior across months, stores, reopened periods & kiosk lookup
  const periods = [
    { targetMonth: '2026-04', storeId: 'st1', status: 'locked' as const },
    { targetMonth: '2026-04', storeId: 'st2', status: 'reopened' as const },
  ];
  const kiosks = [
    {
      id: 'k1',
      code: 'TK01',
      name: 'Quầy Q1',
      storeId: 'st1',
      address: '1 Lê Lợi',
      lat: 10.77,
      lng: 106.7,
      mapsUrl: '',
      radiusMeters: 150,
      checkInNotice: '',
      shiftTemplates: [],
      isActive: true,
      createdBy: 'u_admin',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'k2',
      code: 'TK02',
      name: 'Quầy Q3',
      storeId: 'st2',
      address: '2 Võ Văn Tần',
      lat: 10.78,
      lng: 106.69,
      mapsUrl: '',
      radiusMeters: 150,
      checkInNotice: '',
      shiftTemplates: [],
      isActive: true,
      createdBy: 'u_admin',
      createdAt: '',
      updatedAt: '',
    },
  ];

  assert.equal(
    isPayrollPeriodLockedForMonthAndStore({ periods, targetMonth: '2026-04', storeId: 'st1' }),
    true
  );
  assert.equal(
    isPayrollPeriodLockedForMonthAndStore({ periods, targetMonth: '2026-04', storeId: 'st2' }),
    false
  );
  assert.equal(
    isPayrollPeriodLockedForMonthAndStore({ periods, targetMonth: '2026-05', storeId: 'st1' }),
    false
  );

  const lockedDateCheck = isDateInLockedPayrollPeriod({
    periods,
    workDate: '2026-04-15',
    kioskId: 'k1',
    kiosks,
  });
  assert.deepEqual(lockedDateCheck, {
    locked: true,
    targetMonth: '2026-04',
    storeId: 'st1',
  });

  const reopenedDateCheck = isDateInLockedPayrollPeriod({
    periods,
    workDate: '2026-04-15',
    kioskId: 'k2',
    kiosks,
  });
  assert.equal(reopenedDateCheck.locked, false);

  assert.equal(payrollPeriodStatusLabel('locked'), 'Đã chốt kỳ lương');
  assert.equal(payrollPeriodStatusLabel('reopened'), 'Đã mở lại điều chỉnh');
  assert.equal(payrollPeriodStatusLabel('open'), 'Chưa chốt kỳ lương');
  assert.equal(payslipAckStatusLabel('pending'), 'Chờ xác nhận');
  assert.equal(payslipAckStatusLabel('confirmed'), 'Đã xác nhận');
  assert.equal(payslipAckStatusLabel('disputed'), 'Đã báo sai sót');

  // 3. Closing preview diagnostics & frozen official payslip snapshot generation
  const staffConfigured = {
    ...makeUser('u_staff_1', 'Nguyễn Văn A'),
    staffCode: 'NV001',
    storeId: 'st1',
    assignedStoreIds: ['st1'],
    assignedKioskIds: ['k1'],
    allowedWorkspaces: ['takeaway' as const],
  };
  const staffUnconfigured = {
    ...makeUser('u_staff_2', 'Trần Thị B'),
    staffCode: 'NV002',
    storeId: 'st1',
    assignedStoreIds: ['st1'],
    assignedKioskIds: ['k1'],
    allowedWorkspaces: ['takeaway' as const],
  };

  const stores = [
    {
      id: 'st1',
      name: 'Cửa hàng Quận 1',
      code: 'ST1',
      address: '1 Lê Lợi',
      isActive: true,
      notes: '',
      createdBy: 'u_admin',
      createdAt: '',
      updatedAt: '',
    },
  ] as Parameters<typeof computePayrollClosingPreview>[0]['stores'];

  const shifts = [
    {
      id: 'sh_1',
      kioskId: 'k1',
      userId: 'u_staff_1',
      workDate: '2026-04-10',
      shiftName: 'Ca Sáng',
      startTime: '06:00',
      endTime: '10:00',
      status: 'scheduled' as const,
      createdBy: 'u_admin',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'sh_2',
      kioskId: 'k1',
      userId: 'u_staff_2',
      workDate: '2026-04-10',
      shiftName: 'Ca Chiều',
      startTime: '14:00',
      endTime: '18:00',
      status: 'scheduled' as const,
      createdBy: 'u_admin',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'sh_3',
      kioskId: 'k1',
      userId: 'u_staff_2',
      workDate: '2026-04-11',
      shiftName: 'Ca Sáng',
      startTime: '06:00',
      endTime: '10:00',
      status: 'scheduled' as const,
      createdBy: 'u_admin',
      createdAt: '',
      updatedAt: '',
    },
  ] as unknown as Parameters<typeof computePayrollClosingPreview>[0]['shifts'];

  const attendances = [
    {
      id: 'att_1',
      shiftId: 'sh_1',
      kioskId: 'k1',
      userId: 'u_staff_1',
      workDate: '2026-04-10',
      checkInAt: '2026-04-10T06:00:00.000Z',
      checkOutAt: '2026-04-10T10:00:00.000Z',
      checkInDistanceMeters: 5,
      checkOutDistanceMeters: 5,
      workedHours: 4,
      status: 'checked_out' as const,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'att_2',
      shiftId: 'sh_2',
      kioskId: 'k1',
      userId: 'u_staff_2',
      workDate: '2026-04-10',
      checkInAt: '2026-04-10T14:00:00.000Z',
      checkInDistanceMeters: 8,
      status: 'checked_in' as const,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'att_3',
      shiftId: 'sh_3',
      kioskId: 'k1',
      userId: 'u_staff_2',
      workDate: '2026-04-11',
      checkInAt: '2026-04-11T10:00:00.000Z',
      checkOutAt: '2026-04-11T08:00:00.000Z',
      checkInDistanceMeters: 8,
      checkOutDistanceMeters: 8,
      status: 'checked_out' as const,
      createdAt: '',
      updatedAt: '',
    },
  ] as unknown as Parameters<typeof computePayrollClosingPreview>[0]['attendances'];

  const staffPayrollRates = [
    {
      id: 'u_staff_1',
      userId: 'u_staff_1',
      userName: 'Nguyễn Văn A',
      storeId: 'st1',
      note: '',
      shiftRates: [
        { slotIndex: 1 as const, shiftName: 'Ca 1', unitType: 'per_hour' as const, amount: 30000 },
        { slotIndex: 2 as const, shiftName: 'Ca 2', unitType: 'per_shift' as const, amount: 0 },
        { slotIndex: 3 as const, shiftName: 'Ca 3', unitType: 'per_shift' as const, amount: 0 },
      ],
      updatedByUserId: 'u_admin',
      updatedByUid: 'uid_admin',
      updatedByName: 'Admin',
      createdAt: '',
      updatedAt: '',
    },
  ];

  const payrollEntries = [
    {
      id: 'pe_1',
      userId: 'u_staff_1',
      kind: 'allowance' as const,
      title: 'Phụ cấp xăng xe',
      amount: 150000,
      recurrence: 'monthly_fixed' as const,
      targetMonth: '2026-03',
      isActive: true,
      updatedByUserId: 'u_admin',
      updatedByUid: 'uid_admin',
      updatedByName: 'Admin',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'pe_2',
      userId: 'u_staff_1',
      kind: 'bonus' as const,
      title: 'Thưởng đạt KPI',
      amount: 100000,
      recurrence: 'one_time' as const,
      targetMonth: '2026-04',
      isActive: true,
      updatedByUserId: 'u_admin',
      updatedByUid: 'uid_admin',
      updatedByName: 'Admin',
      createdAt: '',
      updatedAt: '',
    },
  ] as unknown as Parameters<typeof computePayrollClosingPreview>[0]['payrollEntries'];

  const salaryAdvanceRequests = [
    {
      id: 'adv_1',
      userId: 'u_staff_1',
      userName: 'Nguyễn Văn A',
      amount: 50000,
      targetMonth: '2026-04',
      neededDate: '2026-04-12',
      reason: 'Chi tiêu cá nhân',
      status: 'disbursed' as const,
      createdAt: '',
      updatedAt: '',
    },
  ] as unknown as Parameters<typeof computePayrollClosingPreview>[0]['salaryAdvanceRequests'];

  const existingReopenedPeriod = {
    id: '2026-04__st1',
    periodKey: '2026-04__st1',
    targetMonth: '2026-04',
    storeId: 'st1',
    storeName: 'Cửa hàng Quận 1',
    status: 'reopened' as const,
    revision: 2,
    closedAt: '2026-04-30T10:00:00.000Z',
    closedByUserId: 'u_admin',
    closedByUid: 'uid_admin',
    closedByName: 'Admin',
    staffCount: 2,
    totalNetPayVnd: 0,
    createdAt: '',
    updatedAt: '',
  } as unknown as Parameters<typeof computePayrollClosingPreview>[0]['payrollPeriods'][number];

  const preview = computePayrollClosingPreview({
    targetMonth: '2026-04',
    storeId: 'st1',
    actorUserId: 'u_admin',
    actorUid: 'uid_admin',
    actorRole: 'admin',
    users: [staffConfigured, staffUnconfigured],
    stores,
    kiosks,
    shifts,
    attendances,
    standardDaysConfigs: [],
    staffPayrollRates,
    payrollEntries,
    salaryAdvanceRequests,
    payrollPeriods: [existingReopenedPeriod],
  });

  assert.equal(preview.periodKey, '2026-04__st1');
  assert.equal(preview.nextRevision, 3);
  assert.equal(preview.staffCount, 2);
  assert.equal(preview.unconfiguredStaffCount, 1);
  assert.deepEqual(preview.unconfiguredStaffNames, ['Trần Thị B']);
  assert.equal(preview.missingCheckOutShiftCount, 1);
  assert.equal(preview.anomalyShiftCount, 1);

  const snapshots = buildOfficialPayslipSnapshots({ preview, kiosks });
  assert.equal(snapshots.length, 2);
  const snap1 = snapshots.find((s) => s.userId === 'u_staff_1');
  assert.ok(snap1);
  assert.equal(snap1.payslipKey, '2026-04__st1__u_staff_1');
  assert.equal(snap1.revision, 3);
  assert.equal(snap1.workedShiftPayVnd, 120000);
  assert.equal(snap1.allowancesVnd, 150000);
  assert.equal(snap1.bonusesVnd, 100000);
  assert.equal(snap1.advancesVnd, 50000);
  assert.equal(snap1.netPayVnd, 320000);
  assert.equal(snap1.lineItems.length, 3);
  assert.equal(snap1.shiftSummaries.length, 1);
  assert.equal(snap1.shiftSummaries[0].kioskName, 'Quầy Q1');

  // 4. Static audit assertions for Firestore rules, blueprint, realtime sync & all Wave 3 UI views
  const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.equal(rulesSrc.includes('match /payrollPeriods/'), true);
  assert.equal(rulesSrc.includes('match /officialPayslips/'), true);
  assert.equal(rulesSrc.includes('isPayrollMonthLockedForStore'), true);
  assert.equal(rulesSrc.includes('isPayrollMonthLockedForKiosk'), true);

  const blueprint = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8')
  ) as { entities?: Record<string, unknown>; firestore?: Record<string, unknown> };
  assert.ok(blueprint.entities?.PayrollPeriod);
  assert.ok(blueprint.entities?.OfficialPayslip);
  assert.ok(blueprint.firestore?.['/payrollPeriods/{periodId}']);
  assert.ok(blueprint.firestore?.['/officialPayslips/{payslipId}']);

  const syncSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useRealtimeSync.ts'), 'utf8');
  for (const sym of [
    'closePayrollPeriod',
    'reopenPayrollPeriod',
    'acknowledgeOfficialPayslip',
    'resolveOfficialPayslipDispute',
    'payroll_period_closed',
    'official_payslip_disputed',
    'official_payslip_resolved',
  ]) {
    assert.equal(syncSrc.includes(sym), true, `useRealtimeSync missing ${sym}`);
  }

  const exportSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/utils/exportReports.ts'), 'utf8');
  assert.equal(exportSrc.includes('export async function exportOfficialPayslipToPdf'), true);

  const estSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EstimatedPayrollView.tsx'), 'utf8');
  assert.equal(estSrc.includes('onClosePayrollPeriod'), true);
  assert.equal(estSrc.includes('onReopenPayrollPeriod'), true);
  assert.equal(estSrc.includes('onResolveOfficialPayslipDispute'), true);
  assert.equal(estSrc.includes('exportOfficialPayslipToPdf'), true);

  const mySalSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/MySalaryView.tsx'), 'utf8');
  assert.equal(mySalSrc.includes('officialPayslips'), true);
  assert.equal(mySalSrc.includes('onAcknowledgeOfficialPayslip'), true);
  assert.equal(mySalSrc.includes('exportOfficialPayslipToPdf'), true);
  assert.equal(mySalSrc.includes('Phiếu lương chính thức'), true);

  for (const rel of [
    'src/components/PayrollConfigView.tsx',
    'src/components/TakeawaySalaryAdvanceView.tsx',
    'src/components/TakeawayAttendanceView.tsx',
    'src/components/StaffAttendanceHub.tsx',
    'src/components/TakeawayKiosksView.tsx',
    'src/components/KioskShiftFormModal.tsx',
  ]) {
    const src = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    assert.equal(src.includes('payrollPeriods'), true, `${rel} missing payrollPeriods lock wiring`);
  }

  const notifSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/NotificationsView.tsx'), 'utf8');
  assert.equal(notifSrc.includes('payroll_period_closed'), true);
  assert.equal(notifSrc.includes('official_payslip_disputed'), true);
  assert.equal(notifSrc.includes('official_payslip_resolved'), true);

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.equal(appSrc.includes('payrollPeriods={payrollPeriods}'), true);
  assert.equal(appSrc.includes('officialPayslips={officialPayslips}'), true);
  assert.equal(appSrc.includes('onClosePayrollPeriod={closePayrollPeriod}'), true);
  assert.equal(appSrc.includes('onAcknowledgeOfficialPayslip={acknowledgeOfficialPayslip}'), true);
});

test('Comprehensive Audit & Task Alignment (v3.18.0): scoped counters, notification routes, queue routing, 6-role guide & tour v4', () => {
  // 1. Scoped pending feedbacks counter
  const kiosks: TakeawayKiosk[] = [
    {
      id: 'k1',
      code: 'KQ1',
      name: 'Quầy Q1',
      storeId: 'st1',
      address: 'Q1',
      lat: 10.77,
      lng: 106.69,
      mapsUrl: '',
      radiusMeters: 150,
      checkInNotice: '',
      shiftTemplates: [],
      isActive: true,
      createdBy: 'u_admin',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'k2',
      code: 'KQ2',
      name: 'Quầy Q2',
      storeId: 'st2',
      address: 'Q2',
      lat: 10.78,
      lng: 106.7,
      mapsUrl: '',
      radiusMeters: 150,
      checkInNotice: '',
      shiftTemplates: [],
      isActive: true,
      createdBy: 'u_admin',
      createdAt: '',
      updatedAt: '',
    },
  ];
  const feedbacks: KioskFeedback[] = [
    {
      id: 'fb1',
      kioskId: 'k1',
      userId: 'u1',
      workDate: '2026-11-10',
      category: 'equipment',
      priority: 'high',
      title: 'Hỏng máy xay',
      description: '',
      status: 'open',
      resolutionNote: '',
      resolvedByUserId: '',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'fb2',
      kioskId: 'k1',
      userId: 'u1',
      workDate: '2026-11-10',
      category: 'location',
      priority: 'medium',
      title: 'Thiếu ly',
      description: '',
      status: 'in_progress',
      resolutionNote: '',
      resolvedByUserId: '',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'fb3',
      kioskId: 'k1',
      userId: 'u1',
      workDate: '2026-11-09',
      category: 'other',
      priority: 'low',
      title: 'Đã xử lý xong',
      description: '',
      status: 'resolved',
      resolutionNote: 'Xong',
      resolvedByUserId: 'u_mgr',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'fb4',
      kioskId: 'k2',
      userId: 'u2',
      workDate: '2026-11-10',
      category: 'equipment',
      priority: 'medium',
      title: 'Hỏng tủ mát',
      description: '',
      status: 'open',
      resolutionNote: '',
      resolvedByUserId: '',
      createdAt: '',
      updatedAt: '',
    },
  ];

  // Staff never sees manager incident queue badge
  assert.equal(
    countPendingScopedFeedbacks({
      canManageAssignedKiosks: false,
      actorRole: 'staff',
      assignedKioskIds: ['k1'],
      assignedStoreIds: ['st1'],
      feedbacks,
      kiosks,
    }),
    0
  );
  // Store manager for st1 only counts open + in_progress on k1 (= 2), ignores resolved (fb3) and st2 (fb4)
  assert.equal(
    countPendingScopedFeedbacks({
      canManageAssignedKiosks: true,
      actorRole: 'store_manager',
      assignedKioskIds: [],
      assignedStoreIds: ['st1'],
      feedbacks,
      kiosks,
    }),
    2
  );
  // Admin counts all open + in_progress across stores (= 3)
  assert.equal(
    countPendingScopedFeedbacks({
      canManageAssignedKiosks: true,
      actorRole: 'admin',
      feedbacks,
      kiosks,
    }),
    3
  );

  // 2. Unconfirmed & disputed official payslip counters
  const stores: TakeawayStore[] = [
    {
      id: 'st1',
      code: 'CH1',
      name: 'Cửa hàng 1',
      unitType: 'store',
      address: '',
      notes: '',
      isActive: true,
      createdBy: 'u_admin',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'st2',
      code: 'CH2',
      name: 'Cửa hàng 2',
      unitType: 'store',
      address: '',
      notes: '',
      isActive: true,
      createdBy: 'u_admin',
      createdAt: '',
      updatedAt: '',
    },
  ];
  const makePayslip = (overrides: Partial<OfficialPayslip> & { id: string }): OfficialPayslip => ({
    payslipKey: overrides.id,
    periodKey: '2026-11__st1',
    targetMonth: '2026-11',
    storeId: 'st1',
    storeName: 'Cửa hàng 1',
    userId: 'u_staff_1',
    userUid: 'uid_staff_1',
    userName: 'NV A',
    userCode: 'NV001',
    role: 'staff',
    revision: 1,
    periodStatus: 'locked',
    standardDays: 26,
    scheduledShiftCount: 1,
    workedShiftCount: 1,
    plannedHoursTotal: 4,
    workedHoursTotal: 4,
    workedShiftPayVnd: 100000,
    allowancesVnd: 0,
    bonusesVnd: 0,
    deductionsVnd: 0,
    advancesVnd: 0,
    netPayVnd: 100000,
    lineItems: [],
    shiftSummaries: [],
    staffAckStatus: 'pending',
    staffAckNote: '',
    staffAckAt: null,
    managerResolutionNote: '',
    resolvedByUserId: '',
    resolvedByUid: '',
    resolvedByName: '',
    resolvedAt: null,
    closedByUserId: 'u_admin',
    closedByName: 'Admin',
    closedAt: '',
    updatedAt: '',
    ...overrides,
  });

  const payslips: OfficialPayslip[] = [
    makePayslip({ id: 'ps1', targetMonth: '2026-10', staffAckStatus: 'pending', periodStatus: 'locked' }),
    makePayslip({ id: 'ps2', targetMonth: '2026-11', staffAckStatus: 'pending', periodStatus: 'locked' }),
    makePayslip({ id: 'ps3', targetMonth: '2026-12', staffAckStatus: 'pending', periodStatus: 'superseded' }),
    makePayslip({ id: 'ps4', targetMonth: '2026-09', staffAckStatus: 'confirmed', periodStatus: 'locked' }),
    makePayslip({ id: 'ps5', userId: 'u_other', userUid: 'uid_other', targetMonth: '2026-11', storeId: 'st1', staffAckStatus: 'disputed', periodStatus: 'locked' }),
    makePayslip({ id: 'ps6', userId: 'u_other_2', userUid: 'uid_other_2', targetMonth: '2026-12', storeId: 'st2', staffAckStatus: 'disputed', periodStatus: 'locked' }),
    makePayslip({ id: 'ps7', userId: 'u_other_3', userUid: 'uid_other_3', targetMonth: '2026-12', storeId: 'unassigned', staffAckStatus: 'disputed', periodStatus: 'locked' }),
  ];

  const myUnconfirmed = countUnconfirmedOfficialPayslips({
    userId: 'u_staff_1',
    userUid: 'uid_staff_1',
    officialPayslips: payslips,
  });
  assert.equal(myUnconfirmed.count, 2);
  assert.equal(myUnconfirmed.latestMonthYM, '2026-11');

  assert.equal(
    countDisputedOfficialPayslips({
      canManagePayrollConfig: false,
      actorRole: 'staff',
      stores,
      officialPayslips: payslips,
    }).count,
    0
  );
  const st1Disputed = countDisputedOfficialPayslips({
    canManagePayrollConfig: true,
    actorRole: 'store_manager',
    actorAssignedStoreIds: ['st1'],
    stores,
    officialPayslips: payslips,
  });
  assert.equal(st1Disputed.count, 1);
  assert.equal(st1Disputed.latestMonthYM, '2026-11');

  const adminDisputed = countDisputedOfficialPayslips({
    canManagePayrollConfig: true,
    actorRole: 'admin',
    stores,
    officialPayslips: payslips,
  });
  assert.equal(adminDisputed.count, 3);
  assert.equal(adminDisputed.latestMonthYM, '2026-12');

  // 3. Notification deep-link & YYYY-MM extraction coverage
  assert.deepEqual(resolveNotificationTakeawayRoute({ type: 'kiosk_feedback', kioskId: 'k1' }), {
    target: 'feedback',
    mode: 'unresolved',
    kioskId: 'k1',
    label: 'Xem sự cố điểm bán',
  });
  assert.equal(resolveNotificationTakeawayRoute({ type: 'kiosk_shift_swap_request' })?.mode, 'shift_swap');
  assert.equal(resolveNotificationTakeawayRoute({ type: 'kiosk_shift_swap_response' })?.mode, 'shift_swap');
  assert.equal(resolveNotificationTakeawayRoute({ type: 'kiosk_shift_swap_result' })?.mode, 'shift_swap');
  assert.equal(resolveNotificationTakeawayRoute({ type: 'attendance_adjustment_request' })?.mode, 'adjustment_queue');
  assert.equal(resolveNotificationTakeawayRoute({ type: 'attendance_adjustment_result' })?.mode, 'default');
  assert.equal(resolveNotificationTakeawayRoute({ type: 'kiosk_shift_assigned' })?.mode, 'default');
  assert.equal(resolveNotificationTakeawayRoute({ type: 'salary_advance_request' })?.mode, 'pending_queue');
  assert.equal(resolveNotificationTakeawayRoute({ type: 'salary_advance_result' })?.mode, 'default');
  assert.equal(resolveNotificationTakeawayRoute({ type: 'assigned' }), null);

  assert.equal(extractYearMonthFromNotificationText('Đã chốt kỳ lương 2026-11', ''), '2026-11');
  assert.equal(extractYearMonthFromNotificationText('Báo sai sót phiếu lương', 'Kỳ 12/2026 cần kiểm tra'), '2026-12');
  assert.equal(extractYearMonthFromNotificationText('Thông báo chung', 'Không có tháng'), undefined);

  // 4. Sidebar pending priority route resolution
  assert.equal(
    resolveSidebarPendingRoute({
      attendancePendingCount: 2,
      salaryPendingCount: 3,
      shiftSwapPendingCount: 1,
      feedbackPendingCount: 1,
      disputedPayslipCount: 1,
      canAccessTakeaway: true,
      canManagePayrollConfig: true,
      canApproveAdjustments: true,
      canApproveSalaryAdvances: true,
    }),
    'attendance_adjustment_queue'
  );
  assert.equal(
    resolveSidebarPendingRoute({
      attendancePendingCount: 0,
      salaryPendingCount: 1,
      shiftSwapPendingCount: 2,
      feedbackPendingCount: 1,
      disputedPayslipCount: 1,
      canAccessTakeaway: true,
      canManagePayrollConfig: true,
      canApproveAdjustments: true,
      canApproveSalaryAdvances: true,
    }),
    'salary_pending_queue'
  );
  assert.equal(
    resolveSidebarPendingRoute({
      attendancePendingCount: 0,
      salaryPendingCount: 0,
      shiftSwapPendingCount: 1,
      feedbackPendingCount: 2,
      disputedPayslipCount: 1,
      canAccessTakeaway: true,
      canManagePayrollConfig: true,
      canApproveAdjustments: true,
      canApproveSalaryAdvances: true,
    }),
    'attendance_shift_swap'
  );
  assert.equal(
    resolveSidebarPendingRoute({
      attendancePendingCount: 0,
      salaryPendingCount: 0,
      shiftSwapPendingCount: 0,
      feedbackPendingCount: 2,
      disputedPayslipCount: 1,
      canAccessTakeaway: true,
      canManagePayrollConfig: true,
      canApproveAdjustments: true,
      canApproveSalaryAdvances: true,
    }),
    'feedback_unresolved'
  );
  assert.equal(
    resolveSidebarPendingRoute({
      attendancePendingCount: 0,
      salaryPendingCount: 0,
      shiftSwapPendingCount: 0,
      feedbackPendingCount: 0,
      disputedPayslipCount: 1,
      canAccessTakeaway: true,
      canManagePayrollConfig: true,
      canApproveAdjustments: false,
      canApproveSalaryAdvances: false,
    }),
    'payroll_disputed'
  );

  // 5. Six-role user guide & Onboarding v4 coverage across all 6 roles
  assert.equal(ONBOARDING_TIPS_VERSION >= 4, true);
  for (const role of ROLE_GUIDE_ORDER) {
    const guide = getRoleGuideDefinition(role);
    const fullText = JSON.stringify(guide);
    assert.equal(fullText.includes('Checklist'), true, `${role} guide must document Checklist`);
    assert.equal(
      fullText.includes('Đổi / Thay ca') || fullText.includes('Đổi/Thay ca'),
      true,
      `${role} guide must document Đổi / Thay ca`
    );
    if (role !== 'staff') {
      assert.equal(fullText.includes('Chuyên cần tháng'), true, `${role} guide must document Chuyên cần tháng`);
    }
    assert.equal(
      fullText.includes('Phiếu lương chính thức') || fullText.includes('Chốt kỳ lương'),
      true,
      `${role} guide must document official payslips / payroll closing`
    );
  }

  // Verify interactive tour v4 anchors resolve cleanly in component sources
  const allTourUiSources = [
    fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8'),
    fs.readFileSync(path.resolve(process.cwd(), 'src/components/FloatingBottomDock.tsx'), 'utf8'),
    fs.readFileSync(path.resolve(process.cwd(), 'src/components/StaffAttendanceHub.tsx'), 'utf8'),
    fs.readFileSync(path.resolve(process.cwd(), 'src/components/TasksDirectoryView.tsx'), 'utf8'),
    fs.readFileSync(path.resolve(process.cwd(), 'src/components/GanttTimelineView.tsx'), 'utf8'),
    fs.readFileSync(path.resolve(process.cwd(), 'src/components/NotificationsView.tsx'), 'utf8'),
    fs.readFileSync(path.resolve(process.cwd(), 'src/components/AccountProfileView.tsx'), 'utf8'),
  ].join('\n');

  for (const role of ROLE_GUIDE_ORDER) {
    const steps = buildInteractiveTourSteps({
      role,
      canScheduleOpenings: true,
      allowedWorkspaces: ['opening', 'takeaway'],
      canAccessConfigTab: role !== 'staff',
      canManagePayrollConfig: role !== 'staff',
      canApproveSalaryAdvances: role !== 'staff',
    });
    assert.equal(steps.length >= 6, true, `Expected >= 6 interactive tour steps for ${role}`);
    for (const step of steps) {
      const hasPrimaryAnchor =
        allTourUiSources.includes(`"${step.targetId}"`) ||
        allTourUiSources.includes(`'${step.targetId}'`) ||
        allTourUiSources.includes('`nav-${item.id}`') ||
        allTourUiSources.includes('`task-item-${item.id}`');
      assert.equal(
        hasPrimaryAnchor,
        true,
        `Missing primary data-tour anchor "${step.targetId}" for role ${role}`
      );
      if (step.fallbackTargetId) {
        const hasFallbackAnchor =
          allTourUiSources.includes(`"${step.fallbackTargetId}"`) ||
          allTourUiSources.includes(`'${step.fallbackTargetId}'`) ||
          allTourUiSources.includes('`nav-${item.id}`') ||
          allTourUiSources.includes('`task-item-${item.id}`');
        assert.equal(
          hasFallbackAnchor,
          true,
          `Missing fallback data-tour anchor "${step.fallbackTargetId}" for role ${role}`
        );
      }
    }
  }
});

test('v3.19.0 Unified Schedule, Checklist Compliance & Batch Queue Store Filtering: cross-module conflicts, compliance audit, batch helpers, 25 tasks, Tour v5 & 6-role guide', () => {
  // 1. Contextual header titles
  assert.equal(
    getContextualHeaderTitle({
      hubMode: 'unified_schedule',
      activeWorkspace: 'takeaway',
      openingTab: 'schedule',
      takeawayTab: 'tk_attendance',
    }),
    'Lịch tổng hợp'
  );
  assert.equal(
    getContextualHeaderTitle({
      hubMode: 'checklist_audit',
      activeWorkspace: 'takeaway',
      openingTab: 'schedule',
      takeawayTab: 'tk_attendance',
    }),
    'Giám sát Checklist'
  );

  // 2. Unified schedule merge, role scoping & cross-module conflict detection
  const stores: TakeawayStore[] = [
    {
      id: 'st1',
      code: 'CH1',
      name: 'Cửa hàng Q1',
      unitType: 'store',
      address: '1 Lê Lợi',
      notes: '',
      isActive: true,
      createdBy: 'u_admin',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'st2',
      code: 'CH2',
      name: 'Cửa hàng Q3',
      unitType: 'store',
      address: '9 Võ Văn Tần',
      notes: '',
      isActive: true,
      createdBy: 'u_admin',
      createdAt: '',
      updatedAt: '',
    },
  ];
  const kiosks: TakeawayKiosk[] = [
    {
      id: 'k1',
      code: 'KQ1',
      name: 'Quầy Q1',
      storeId: 'st1',
      address: '1 Lê Lợi',
      lat: 10.77,
      lng: 106.7,
      mapsUrl: '',
      radiusMeters: 150,
      checkInNotice: '',
      shiftTemplates: [],
      isActive: true,
      createdBy: 'u_admin',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'k2',
      code: 'KQ2',
      name: 'Quầy Q3',
      storeId: 'st2',
      address: '9 Võ Văn Tần',
      lat: 10.78,
      lng: 106.69,
      mapsUrl: '',
      radiusMeters: 150,
      checkInNotice: '',
      shiftTemplates: [],
      isActive: true,
      createdBy: 'u_admin',
      createdAt: '',
      updatedAt: '',
    },
  ];
  const uStaff1: UserProfile = {
    ...makeUser('u_s1', 'Nguyễn Văn An'),
    staffCode: 'NV001',
    storeId: 'st1',
    assignedStoreIds: ['st1'],
    assignedKioskIds: ['k1'],
    linkedUid: 'uid_s1',
  };
  const uStaff2: UserProfile = {
    ...makeUser('u_s2', 'Trần Thị Bình'),
    staffCode: 'NV002',
    storeId: 'st2',
    assignedStoreIds: ['st2'],
    assignedKioskIds: ['k2'],
    linkedUid: 'uid_s2',
  };
  const openings: OpeningEvent[] = [
    {
      id: 'op1',
      customerName: 'KH Minh',
      locationName: 'Điểm Nguyễn Huệ',
      address: '100 Nguyễn Huệ',
      lat: 10.77,
      lng: 106.7,
      mapsUrl: 'https://maps.google.com/?q=10.77,106.7',
      startDate: '2026-12-15',
      endDate: '2026-12-15',
      notes: '',
      status: 'active',
      createdBy: 'u_admin',
      createdAt: '',
      updatedAt: '',
    },
  ];
  const assignments: Assignment[] = [
    {
      id: 'as1',
      openingId: 'op1',
      userId: 'u_s1',
      workDate: '2026-12-15',
      session: 'morning',
      confirmationStatus: 'confirmed',
      busyNote: '',
      updatedAt: '',
    },
  ];
  const shifts: KioskShift[] = [
    {
      id: 'sh1',
      kioskId: 'k1',
      userId: 'u_s1',
      workDate: '2026-12-15',
      shiftTemplateId: 'tpl1',
      shiftName: 'Ca Sáng',
      startTime: '07:00',
      endTime: '11:30',
      earlyCheckInMinutes: 15,
      lateGraceMinutes: 5,
      status: 'scheduled',
      notes: '',
      createdBy: 'u_admin',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'sh2',
      kioskId: 'k2',
      userId: 'u_s2',
      workDate: '2026-12-16',
      shiftTemplateId: 'tpl1',
      shiftName: 'Ca Sáng',
      startTime: '07:00',
      endTime: '11:30',
      earlyCheckInMinutes: 15,
      lateGraceMinutes: 5,
      status: 'scheduled',
      notes: '',
      createdBy: 'u_admin',
      createdAt: '',
      updatedAt: '',
    },
  ];
  const dayOffs: StaffDayOff[] = [
    {
      id: 'off1',
      userId: 'u_s1',
      workDate: '2026-12-15',
      session: 'afternoon',
      reason: 'Khám răng',
      createdByUserId: 'u_s1',
      createdAt: '',
      updatedAt: '',
    },
  ];

  // Staff self-scope only sees own items and catches morning overlap (Takeaway + Opening)
  const staffUnified = buildUnifiedScheduleItems({
    canAccessOpening: true,
    canAccessTakeaway: true,
    actorRole: 'staff',
    actorUserId: 'u_s1',
    actorUid: 'uid_s1',
    actorAssignedStoreIds: ['st1'],
    actorAssignedKioskIds: ['k1'],
    startYMD: '2026-12-14',
    endYMD: '2026-12-20',
    stores,
    kiosks,
    openings,
    assignments,
    dayOffs,
    shifts,
    attendances: [],
    users: [uStaff1, uStaff2],
  });
  assert.equal(staffUnified.length, 3);
  const s1MorningItems = staffUnified.filter((it) => it.workDate === '2026-12-15' && it.session === 'morning');
  assert.equal(s1MorningItems.length, 2);
  assert.equal(s1MorningItems.every((it) => it.hasConflict), true);
  const s1AfternoonOff = staffUnified.find((it) => it.source === 'dayoff');
  assert.equal(s1AfternoonOff?.hasConflict, false);

  const staffStats = summarizeUnifiedScheduleStats(staffUnified);
  assert.equal(staffStats.totalItems, 3);
  assert.equal(staffStats.openingCount, 1);
  assert.equal(staffStats.takeawayCount, 1);
  assert.equal(staffStats.dayOffCount, 1);
  assert.equal(staffStats.conflictCount, 2);

  // Scoped store_manager for st1 sees u_s1 items, excludes st2/u_s2
  const mgrUnified = buildUnifiedScheduleItems({
    canAccessOpening: true,
    canAccessTakeaway: true,
    actorRole: 'store_manager',
    actorUserId: 'u_mgr',
    actorUid: 'uid_mgr',
    actorAssignedStoreIds: ['st1'],
    startYMD: '2026-12-14',
    endYMD: '2026-12-20',
    stores,
    kiosks,
    openings,
    assignments,
    dayOffs,
    shifts,
    attendances: [],
    users: [uStaff1, uStaff2],
  });
  assert.equal(mgrUnified.some((it) => it.userId === 'u_s2'), false);
  assert.equal(mgrUnified.length, 3);

  // 3. Checklist Compliance Audit rows & summary
  const checklistTemplates: KioskChecklistTemplate[] = [
    {
      id: 'global',
      scopeType: 'global',
      kioskId: '',
      useGlobalDefault: false,
      openingItems: [{ id: 'open_1', title: 'Mở máy xay', required: true, issueCategory: 'equipment' }],
      closingItems: [{ id: 'close_1', title: 'Vệ sinh quầy', required: true, issueCategory: 'other' }],
      updatedByUserId: 'u_admin',
      updatedByUid: 'uid_admin',
      updatedByName: 'Admin',
      createdAt: '',
      updatedAt: '',
    },
  ];
  const attCompliant: KioskAttendance = {
    id: 'att_ok',
    shiftId: 'sh1',
    kioskId: 'k1',
    userId: 'u_s1',
    workDate: '2026-12-14',
    shiftName: 'Ca Sáng',
    expectedStartTime: '07:00',
    expectedEndTime: '11:30',
    checkInAt: '2026-12-14T00:00:00.000Z',
    checkInLat: 10.77,
    checkInLng: 106.7,
    checkInDistanceMeters: 10,
    checkInStatus: 'on_time',
    checkInGpsWarning: false,
    checkInNote: '',
    noticeAcknowledged: true,
    checkOutAt: '2026-12-14T04:30:00.000Z',
    checkOutLat: 10.77,
    checkOutLng: 106.7,
    checkOutDistanceMeters: 12,
    checkOutStatus: 'completed',
    checkOutGpsWarning: false,
    checkOutNote: '',
    createdAt: '',
    updatedAt: '',
  };
  const attMissing: KioskAttendance = {
    ...attCompliant,
    id: 'att_miss',
    shiftId: 'sh1_miss',
    workDate: '2026-12-15',
    checkOutAt: null,
    checkOutStatus: null,
  };
  const attIssue: KioskAttendance = {
    ...attCompliant,
    id: 'att_iss',
    shiftId: 'sh2',
    kioskId: 'k2',
    userId: 'u_s2',
    workDate: '2026-12-16',
  };
  const submissions: KioskChecklistSubmission[] = [
    {
      id: 'sub_ok_open',
      kioskId: 'k1',
      storeId: 'st1',
      shiftId: 'sh1',
      attendanceId: 'att_ok',
      userId: 'u_s1',
      userUid: 'uid_s1',
      userName: 'Nguyễn Văn An',
      workDate: '2026-12-14',
      phase: 'opening',
      entries: [{ itemId: 'open_1', title: 'Mở máy xay', required: true, status: 'completed', issueNote: '' }],
      totalItems: 1,
      completedCount: 1,
      totalRequired: 1,
      completedRequiredCount: 1,
      issueCount: 0,
      submittedAt: '2026-12-14T00:00:00.000Z',
      updatedAt: '2026-12-14T00:00:00.000Z',
    },
    {
      id: 'sub_ok_close',
      kioskId: 'k1',
      storeId: 'st1',
      shiftId: 'sh1',
      attendanceId: 'att_ok',
      userId: 'u_s1',
      userUid: 'uid_s1',
      userName: 'Nguyễn Văn An',
      workDate: '2026-12-14',
      phase: 'closing',
      entries: [{ itemId: 'close_1', title: 'Vệ sinh quầy', required: true, status: 'completed', issueNote: '' }],
      totalItems: 1,
      completedCount: 1,
      totalRequired: 1,
      completedRequiredCount: 1,
      issueCount: 0,
      submittedAt: '2026-12-14T04:30:00.000Z',
      updatedAt: '2026-12-14T04:30:00.000Z',
    },
    {
      id: 'sub_iss_open',
      kioskId: 'k2',
      storeId: 'st2',
      shiftId: 'sh2',
      attendanceId: 'att_iss',
      userId: 'u_s2',
      userUid: 'uid_s2',
      userName: 'Trần Thị Bình',
      workDate: '2026-12-16',
      phase: 'opening',
      entries: [
        {
          itemId: 'open_1',
          title: 'Mở máy xay',
          required: true,
          status: 'issue_reported',
          issueNote: 'Kẹt lưỡi xay',
          feedbackId: 'fb_chk_1',
        },
      ],
      totalItems: 1,
      completedCount: 0,
      totalRequired: 1,
      completedRequiredCount: 0,
      issueCount: 1,
      submittedAt: '2026-12-16T00:00:00.000Z',
      updatedAt: '2026-12-16T00:00:00.000Z',
    },
    {
      id: 'sub_iss_close',
      kioskId: 'k2',
      storeId: 'st2',
      shiftId: 'sh2',
      attendanceId: 'att_iss',
      userId: 'u_s2',
      userUid: 'uid_s2',
      userName: 'Trần Thị Bình',
      workDate: '2026-12-16',
      phase: 'closing',
      entries: [{ itemId: 'close_1', title: 'Vệ sinh quầy', required: true, status: 'completed', issueNote: '' }],
      totalItems: 1,
      completedCount: 1,
      totalRequired: 1,
      completedRequiredCount: 1,
      issueCount: 0,
      submittedAt: '2026-12-16T04:30:00.000Z',
      updatedAt: '2026-12-16T04:30:00.000Z',
    },
  ];
  const auditFeedbacks: KioskFeedback[] = [
    {
      id: 'fb_chk_1',
      kioskId: 'k2',
      userId: 'u_s2',
      workDate: '2026-12-16',
      category: 'equipment',
      priority: 'high',
      title: 'Kẹt lưỡi xay',
      description: '',
      status: 'open',
      resolutionNote: '',
      resolvedByUserId: '',
      createdAt: '',
      updatedAt: '',
    },
  ];

  const allAuditRows = buildChecklistComplianceRows({
    shifts,
    attendances: [attCompliant, attMissing, attIssue],
    submissions,
    templates: checklistTemplates,
    feedbacks: auditFeedbacks,
    kiosks,
    stores,
    users: [uStaff1, uStaff2],
    currentUserId: 'u_admin',
    actorRole: 'admin',
    dateFrom: '2026-12-14',
    dateTo: '2026-12-16',
  });
  assert.equal(allAuditRows.length, 3);
  assert.equal(allAuditRows.find((r) => r.id === 'att_ok')?.status, 'compliant');
  assert.equal(allAuditRows.find((r) => r.id === 'att_miss')?.status, 'missing_checklist');
  const issueAuditRow = allAuditRows.find((r) => r.id === 'att_iss');
  assert.equal(issueAuditRow?.status, 'has_issues');
  assert.equal(issueAuditRow?.unresolvedFeedbackCount, 1);

  const auditSummary = summarizeChecklistCompliance(allAuditRows);
  assert.equal(auditSummary.totalShifts, 3);
  assert.equal(auditSummary.compliantCount, 1);
  assert.equal(auditSummary.missingCount, 1);
  assert.equal(auditSummary.issueCount, 1);
  assert.equal(auditSummary.complianceRatePct, 67);

  // 4. Batch queue store filtering & selection helpers
  const queueItems = [
    { id: 'q1', storeId: 'st1', locked: false },
    { id: 'q2', storeId: 'st1', locked: true },
    { id: 'q3', storeId: 'st2', locked: false },
  ];
  const st1Queue = filterQueueByStore({
    items: queueItems,
    storeFilter: 'st1',
    getStoreId: (it) => it.storeId,
  });
  assert.deepEqual(
    st1Queue.map((it) => it.id),
    ['q1', 'q2']
  );
  const selectableIds = resolveBatchSelectableIds({
    items: st1Queue,
    getId: (it) => it.id,
    canSelect: (it) => !it.locked,
  });
  assert.deepEqual(selectableIds, ['q1']);

  assert.equal(
    summarizeBatchResult({ actionLabel: 'duyệt', succeededCount: 3, failedItems: [] }).tone,
    'success'
  );
  assert.equal(
    summarizeBatchResult({
      actionLabel: 'duyệt',
      succeededCount: 2,
      failedItems: [{ label: 'Phiếu #3', reason: 'Đã khóa' }],
    }).tone,
    'warning'
  );
  assert.equal(
    summarizeBatchResult({
      actionLabel: 'từ chối',
      succeededCount: 0,
      failedItems: [{ label: 'Phiếu #1', reason: 'Lỗi mạng' }],
    }).tone,
    'error'
  );

  // 5. Static wiring verification across views, exports & App
  const attViewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TakeawayAttendanceView.tsx'), 'utf8');
  assert.equal(attViewSrc.includes('adjQueueStoreFilter'), true);
  assert.equal(attViewSrc.includes('swapQueueStoreFilter'), true);
  assert.equal(attViewSrc.includes('Duyệt hàng loạt'), true);
  assert.equal(attViewSrc.includes('Từ chối hàng loạt'), true);

  const salViewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TakeawaySalaryAdvanceView.tsx'), 'utf8');
  assert.equal(salViewSrc.includes('selectedIds'), true);
  assert.equal(salViewSrc.includes('Duyệt hàng loạt'), true);
  assert.equal(salViewSrc.includes('Từ chối hàng loạt'), true);

  const kiosksViewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TakeawayKiosksView.tsx'), 'utf8');
  assert.equal(kiosksViewSrc.includes('onOpenChecklistAudit'), true);
  assert.equal(kiosksViewSrc.includes('Giám sát Checklist'), true);

  const tasksViewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TasksDirectoryView.tsx'), 'utf8');
  assert.equal(tasksViewSrc.includes("'unified_schedule'"), true);
  assert.equal(tasksViewSrc.includes("'tk_checklists'"), true);

  const hubSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/StaffAttendanceHub.tsx'), 'utf8');
  assert.equal(hubSrc.includes('onOpenUnifiedSchedule'), true);
  assert.equal(hubSrc.includes('onOpenChecklistAudit'), true);

  const exportSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/utils/exportReports.ts'), 'utf8');
  assert.equal(exportSrc.includes('export async function exportUnifiedScheduleToExcel'), true);
  assert.equal(exportSrc.includes('export async function exportChecklistComplianceToExcel'), true);

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.equal(appSrc.includes('UnifiedScheduleView'), true);
  assert.equal(appSrc.includes('ChecklistAuditView'), true);
  assert.equal(appSrc.includes("'unified_schedule'"), true);
  assert.equal(appSrc.includes("'checklist_audit'"), true);

  // 6. Tour v5 & 6-role Guide alignment for v3.19.0
  assert.equal(ONBOARDING_TIPS_VERSION >= 5, true);
  for (const role of ROLE_GUIDE_ORDER) {
    const guideText = JSON.stringify(getRoleGuideDefinition(role));
    assert.equal(guideText.includes('Lịch tổng hợp'), true, `${role} guide must document Lịch tổng hợp`);
    assert.equal(guideText.includes('Giám sát Checklist'), true, `${role} guide must document Giám sát Checklist`);
    if (role !== 'staff') {
      assert.equal(guideText.includes('Duyệt hàng loạt'), true, `${role} guide must document Duyệt hàng loạt`);
    }
  }
});

test('Test 103 — Trung tâm Tin nhắn nội bộ: Chat 1-1, Nhóm, Thông báo Hệ thống & Chi nhánh, Tắt tiếng & Push', () => {
  // 1. Direct pair key, conversation ID, and userChatState doc ID determinism
  assert.equal(buildDirectPairKey('u_b', 'u_a'), 'u_a__u_b');
  assert.equal(buildDirectConversationId('u_b', 'u_a'), 'dm_u_a__u_b');
  assert.equal(buildDirectConversationId('u_a', 'u_b'), 'dm_u_a__u_b');
  assert.throws(() => buildDirectPairKey('u_a', 'u_a'));
  assert.equal(
    buildUserChatStateDocId('uid_123', 'conversation', 'dm_u_a__u_b'),
    'uid_123__conv__dm_u_a__u_b'
  );
  assert.equal(
    buildUserChatStateDocId('uid_123', 'broadcast_inbox', 'global'),
    'uid_123__bcast__global'
  );

  // 2. Chat image data URL validation
  assert.equal(isValidChatImageDataUrl(''), true);
  assert.equal(isValidChatImageDataUrl('data:image/webp;base64,UklGRh4AAABXRUJQVlA4'), true);
  assert.equal(isValidChatImageDataUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isValidChatImageDataUrl(`data:image/jpeg;base64,${'A'.repeat(225_000)}`), false);

  // 3. RBAC for Group Chat & Broadcasts
  const kiosks = [
    { id: 'k_1', storeId: 's_1' },
    { id: 'k_2', storeId: 's_2' },
  ];

  // Staff cannot create groups or send broadcasts
  assert.equal(
    canActorCreateGroupChat({ actorRole: 'staff', scopeType: 'general', kiosks }),
    false
  );
  assert.equal(
    canActorSendChatBroadcast({
      actorRole: 'staff',
      category: 'unit',
      targetScope: 'store',
      targetStoreId: 's_1',
      kiosks,
    }),
    false
  );

  // Store manager can create group and broadcast only in assigned store
  assert.equal(
    canActorCreateGroupChat({
      actorRole: 'store_manager',
      actorAssignedStoreIds: ['s_1'],
      scopeType: 'store',
      scopeStoreId: 's_1',
      kiosks,
    }),
    true
  );
  assert.equal(
    canActorCreateGroupChat({
      actorRole: 'store_manager',
      actorAssignedStoreIds: ['s_1'],
      scopeType: 'store',
      scopeStoreId: 's_2',
      kiosks,
    }),
    false
  );
  assert.equal(
    canActorSendChatBroadcast({
      actorRole: 'store_manager',
      actorAssignedStoreIds: ['s_1'],
      category: 'system',
      targetScope: 'all',
      kiosks,
    }),
    false
  );
  assert.equal(
    canActorSendChatBroadcast({
      actorRole: 'store_manager',
      actorAssignedStoreIds: ['s_1'],
      category: 'unit',
      targetScope: 'store',
      targetStoreId: 's_1',
      kiosks,
    }),
    true
  );
  assert.equal(
    canActorSendChatBroadcast({
      actorRole: 'store_manager',
      actorAssignedStoreIds: ['s_1'],
      category: 'unit',
      targetScope: 'store',
      targetStoreId: 's_2',
      kiosks,
    }),
    false
  );

  // Admin & Owner can send system-wide broadcasts
  assert.equal(
    canActorSendChatBroadcast({
      actorRole: 'owner',
      category: 'system',
      targetScope: 'all',
      kiosks,
    }),
    true
  );
  assert.equal(
    broadcastScopeLabel({ category: 'system', targetScope: 'all' }),
    'Toàn hệ thống'
  );
  assert.equal(
    broadcastScopeLabel({ category: 'unit', targetScope: 'store', targetStoreName: 'Quận 1' }),
    'Chi nhánh Quận 1'
  );

  // Scope visibility check for broadcasts
  assert.equal(
    canActorViewChatBroadcast({
      actorRole: 'staff',
      actorUid: 'uid_stf1',
      actorAssignedStoreIds: ['s_1'],
      broadcast: {
        senderUid: 'uid_mgr',
        targetScope: 'store',
        targetStoreId: 's_2',
        targetKioskId: '',
        targetDepartment: '',
      },
    }),
    false
  );
  assert.equal(
    canActorViewChatBroadcast({
      actorRole: 'staff',
      actorUid: 'uid_stf1',
      actorAssignedStoreIds: ['s_1'],
      broadcast: {
        senderUid: 'uid_mgr',
        targetScope: 'kiosk',
        targetStoreId: 's_1',
        targetKioskId: 'k_1',
        targetDepartment: '',
      },
    }),
    true
  );

  // 4. Unread & Mute aggregation in summarizeMessagesHubCounts
  const tOld = '2026-12-01T08:00:00.000Z';
  const tMid = '2026-12-01T09:00:00.000Z';
  const tNew = '2026-12-01T10:00:00.000Z';

  assert.equal(
    isConversationUnread(
      { lastMessageAt: tNew, lastSenderUserId: 'u_other' },
      { lastReadAt: tMid },
      'u_me'
    ),
    true
  );
  assert.equal(
    isConversationUnread(
      { lastMessageAt: tNew, lastSenderUserId: 'u_me' },
      { lastReadAt: tOld },
      'u_me'
    ),
    false
  );
  assert.equal(
    isBroadcastUnread(
      { id: 'b1', createdAt: tNew, senderUid: 'uid_other', senderUserId: 'u_other' },
      { lastReadAt: tOld, acknowledgedIds: ['b1'] },
      'uid_me',
      'u_me'
    ),
    false
  );

  const badgeSummary = summarizeMessagesHubCounts({
    notifications: [
      { id: 'n1', isRead: false } as any,
      { id: 'n2', isRead: true } as any,
    ],
    broadcasts: [
      { id: 'b1', createdAt: tNew, senderUid: 'uid_other', senderUserId: 'u_other' } as any,
    ],
    conversations: [
      { id: 'c_active', lastMessageAt: tNew, lastSenderUserId: 'u_other' } as any,
      { id: 'c_muted', lastMessageAt: tNew, lastSenderUserId: 'u_other' } as any,
    ],
    userChatStates: [
      { targetType: 'conversation', targetId: 'c_active', lastReadAt: tOld, isMuted: false } as any,
      { targetType: 'conversation', targetId: 'c_muted', lastReadAt: tOld, isMuted: true } as any,
      { targetType: 'broadcast_inbox', targetId: 'global', lastReadAt: tOld, isMuted: false } as any,
    ],
    currentUserId: 'u_me',
    currentUid: 'uid_me',
  });

  assert.equal(badgeSummary.operationalUnread, 1);
  assert.equal(badgeSummary.broadcastUnread, 1);
  assert.equal(badgeSummary.broadcastActiveUnread, 1);
  assert.equal(badgeSummary.chatUnread, 2);
  assert.equal(badgeSummary.chatActiveUnread, 1);
  assert.equal(badgeSummary.totalBadge, 3);

  // 5. Navigation, Task Visuals, Tour v6, 6-Role Guide, Server Push & SW wiring
  assert.equal(TASK_VISUALS.notifications.iconName, 'MessagesSquare');
  assert.equal(ONBOARDING_TIPS_VERSION >= 6, true);

  const dockSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/FloatingBottomDock.tsx'), 'utf8');
  assert.equal(dockSrc.includes("label: 'Tin nhắn'"), true);
  assert.equal(dockSrc.includes('MessagesSquare'), true);

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.equal(appSrc.includes('MessagesHubView'), true);
  assert.equal(appSrc.includes('summarizeMessagesHubCounts'), true);
  assert.equal(appSrc.includes('HCN_OPEN_FROM_PUSH'), true);

  const swSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/sw.ts'), 'utf8');
  assert.equal(swSrc.includes('convId'), true);
  assert.equal(swSrc.includes('broadcastId'), true);
  assert.equal(swSrc.includes('HCN_OPEN_FROM_PUSH'), true);

  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.equal(serverSrc.includes('/api/push/chat-mute'), true);
  assert.equal(serverSrc.includes('/api/push/chat-dispatch'), true);
  assert.equal(serverSrc.includes('/api/push/broadcast-dispatch'), true);
  assert.equal(serverSrc.includes('chat_mute_states'), true);

  const secSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/server/securityHardening.ts'), 'utf8');
  assert.equal(secSrc.includes('chat_group_create'), true);
  assert.equal(secSrc.includes('chat_broadcast_create'), true);
  assert.equal(secSrc.includes('chat_message_pin'), true);

  for (const role of ROLE_GUIDE_ORDER) {
    const guideText = JSON.stringify(getRoleGuideDefinition(role));
    assert.equal(guideText.includes('Tin nhắn'), true, `${role} guide must document Tin nhắn`);
    assert.equal(guideText.includes('Cá nhân'), true, `${role} guide must document Cá nhân`);
    assert.equal(
      guideText.includes('Kênh thông báo'),
      true,
      `${role} guide must document Kênh thông báo`
    );
  }

  // 6. One-way Announcement Channel RBAC, Profile Avatar/BirthDate Validation & Sidebar Order
  assert.equal(normalizeChatChannelMode(undefined), 'standard');
  assert.equal(normalizeChatChannelMode('announcement'), 'announcement');

  const announcementConv = {
    kind: 'group' as const,
    channelMode: 'announcement' as const,
    memberIds: ['u_owner', 'u_coadmin', 'u_reader', 'u_sysowner'],
    memberUids: ['uid_owner', 'uid_coadmin', 'uid_reader', 'uid_sysowner'],
    adminUserIds: ['u_owner', 'u_coadmin'],
    adminUids: ['uid_owner', 'uid_coadmin'],
    createdByUserId: 'u_owner',
    createdByUid: 'uid_owner',
  };

  assert.equal(
    canUserSendInConversation({
      conversation: announcementConv,
      actorUserId: 'u_owner',
      actorUid: 'uid_owner',
      actorRole: 'store_manager',
    }),
    true
  );
  assert.equal(
    canUserSendInConversation({
      conversation: announcementConv,
      actorUserId: 'u_coadmin',
      actorUid: 'uid_coadmin',
      actorRole: 'staff',
    }),
    true
  );
  assert.equal(
    canUserSendInConversation({
      conversation: announcementConv,
      actorUserId: 'u_reader',
      actorUid: 'uid_reader',
      actorRole: 'staff',
    }),
    false
  );
  assert.equal(
    canUserSendInConversation({
      conversation: announcementConv,
      actorUserId: 'u_sysowner',
      actorUid: 'uid_sysowner',
      actorRole: 'owner',
    }),
    false
  );
  assert.equal(
    canUserSendInConversation({
      conversation: announcementConv,
      actorUserId: 'u_admin',
      actorUid: 'uid_admin',
      actorRole: 'admin',
    }),
    true
  );

  // Only Chủ nhóm (creator) or system admin can promote/demote co-admins on announcement channels
  assert.equal(
    canUserManageGroupAdmins({
      conversation: announcementConv,
      actorUserId: 'u_owner',
      actorUid: 'uid_owner',
      actorRole: 'store_manager',
    }),
    true
  );
  assert.equal(
    canUserManageGroupAdmins({
      conversation: announcementConv,
      actorUserId: 'u_coadmin',
      actorUid: 'uid_coadmin',
      actorRole: 'shop_manager',
    }),
    false
  );
  assert.equal(
    canUserManageGroupAdmins({
      conversation: announcementConv,
      actorUserId: 'u_admin',
      actorUid: 'uid_admin',
      actorRole: 'admin',
    }),
    true
  );

  // Profile avatar & birthDate validators
  assert.equal(AVATAR_DATA_URL_MAX_LEN, 80_000);
  assert.equal(BIO_MAX_LEN, 300);
  assert.equal(isValidAvatarDataUrl(''), true);
  assert.equal(isValidAvatarDataUrl('data:image/webp;base64,UklGRh4AAABXRUJQVlA4'), true);
  assert.equal(isValidAvatarDataUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isValidAvatarDataUrl(`data:image/jpeg;base64,${'A'.repeat(85_000)}`), false);

  assert.equal(isValidBirthDateYMD(''), true);
  assert.equal(isValidBirthDateYMD('1998-05-20'), true);
  assert.equal(isValidBirthDateYMD('2099-01-01'), false);
  assert.equal(isValidBirthDateYMD('1998-02-30'), false);
  assert.equal(isValidBirthDateYMD('1920-01-01'), false);

  const messagesHubSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/MessagesHubView.tsx'),
    'utf8'
  );
  assert.equal(messagesHubSrc.includes("label: 'Cá nhân'"), true);
  assert.equal(messagesHubSrc.includes('Tin nhắn mới'), true);
  assert.equal(messagesHubSrc.includes('Tạo nhóm mới'), true);
  assert.equal(messagesHubSrc.includes('Tạo kênh thông báo'), true);
  assert.equal(messagesHubSrc.includes('UserAvatar'), true);

  const profileViewSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/AccountProfileView.tsx'),
    'utf8'
  );
  assert.equal(profileViewSrc.includes('onUpdateSelfProfile'), true);
  assert.equal(profileViewSrc.includes('UserAvatar'), true);

  const pendingIdx = appSrc.indexOf("id: 'sb_top_pending'");
  const msgIdx = appSrc.indexOf("id: 'sb_top_notifications'");
  assert.equal(pendingIdx > 0 && msgIdx > pendingIdx, true);
});

test('Test 104: attendanceAdjustmentRequests rule fix, Opening check-in GPS & merged payroll/punctuality', () => {
  // 1. Staff code sanitization & friendly Firestore error formatting
  assert.equal(sanitizeStaffCodeForDoc('  nv 001  '), 'NV001');
  assert.equal(sanitizeStaffCodeForDoc('đào-09!'), 'DAO-09');
  const rawPermErr = new Error(
    JSON.stringify({
      error: 'Missing or insufficient permissions.',
      authenticated: true,
      operationType: 'create',
      path: 'attendanceAdjustmentRequests/adj_d654d06099',
    })
  );
  const friendlyMsg = formatActionError(rawPermErr, 'Không thể gửi.');
  assert.equal(friendlyMsg.includes('Thiếu quyền'), true);
  assert.equal(friendlyMsg.includes('operationType'), false);

  // 2. Adjustment type label & GPS evaluation for Opening events (GPS checked only if opening has coords)
  assert.equal(attendanceAdjustmentTypeLabel('opening_assignment'), 'Lịch khai trương');
  assert.equal(DEFAULT_OPENING_RADIUS_METERS, 200);

  const noCoordCheck = evaluateGpsRadius({
    kioskLat: null,
    kioskLng: null,
    radiusMeters: DEFAULT_OPENING_RADIUS_METERS,
    userLat: null,
    userLng: null,
    targetLabel: 'điểm khai trương',
  });
  assert.equal(noCoordCheck.status, 'kiosk_no_coords');
  assert.equal(noCoordCheck.gpsWarning, false);

  const withinCheck = evaluateGpsRadius({
    kioskLat: 10.77,
    kioskLng: 106.69,
    radiusMeters: DEFAULT_OPENING_RADIUS_METERS,
    userLat: 10.7705,
    userLng: 106.6902,
    targetLabel: 'điểm khai trương',
  });
  assert.equal(withinCheck.status, 'within_radius');
  assert.equal(withinCheck.gpsWarning, false);

  const farCheck = evaluateGpsRadius({
    kioskLat: 10.77,
    kioskLng: 106.69,
    radiusMeters: DEFAULT_OPENING_RADIUS_METERS,
    userLat: 10.78,
    userLng: 106.7,
    targetLabel: 'điểm khai trương',
  });
  assert.equal(farCheck.status, 'outside_radius');
  assert.equal(farCheck.gpsWarning, true);
  assert.equal(farCheck.warningMessage?.includes('điểm khai trương'), true);

  // 3. Merge Opening work hours into Daily Payroll, Monthly Payroll, Payslips, Punctuality, and Unified Schedule
  const staff: UserProfile = {
    ...makeUser('u_quynhanh', 'Bùi Thị Quỳnh Anh'),
    linkedUid: 'haQBQLnCGQTOy0wzKsJnnhe9AvJ3',
    storeId: 'st_1',
    assignedStoreIds: ['st_1'],
    staffCode: 'NV-01',
  };
  const manager: UserProfile = {
    ...makeUser('u_mgr', 'Quản Lý'),
    role: 'admin',
    linkedUid: 'uid_admin',
  };
  const stores: TakeawayStore[] = [
    {
      id: 'st_1',
      code: 'CN1',
      name: 'Chi nhánh 1',
      address: 'TP.HCM',
      notes: '',
      isActive: true,
      createdBy: 'u_mgr',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
  ];
  const openingActive = makeOpening({
    id: 'op_1',
    locationName: 'WinMart Nguyễn Trãi',
    startDate: '2026-05-10',
    endDate: '2026-05-10',
    lat: null,
    lng: null,
    status: 'active',
  });
  const openingCancelled = makeOpening({
    id: 'op_cancel',
    locationName: 'Điểm đã hủy',
    startDate: '2026-05-10',
    endDate: '2026-05-10',
    status: 'cancelled',
  });
  const asgActive: Assignment = {
    id: 'asg_1',
    openingId: 'op_1',
    userId: 'u_quynhanh',
    workDate: '2026-05-10',
    session: 'morning',
    confirmationStatus: 'confirmed',
    busyNote: '',
    updatedAt: '2026-05-09T09:00:00Z',
  };
  const asgBusy: Assignment = {
    id: 'asg_busy',
    openingId: 'op_1',
    userId: 'u_quynhanh',
    workDate: '2026-05-11',
    session: 'afternoon',
    confirmationStatus: 'busy',
    busyNote: 'Bận việc cá nhân',
    updatedAt: '2026-05-09T09:00:00Z',
  };
  const asgCancelled: Assignment = {
    id: 'asg_cancel',
    openingId: 'op_cancel',
    userId: 'u_quynhanh',
    workDate: '2026-05-10',
    session: 'evening',
    confirmationStatus: 'confirmed',
    busyNote: '',
    updatedAt: '2026-05-09T09:00:00Z',
  };
  const oaActive: OpeningAttendance = {
    id: 'oa_asg_1',
    assignmentId: 'asg_1',
    openingId: 'op_1',
    userId: 'u_quynhanh',
    userUid: 'haQBQLnCGQTOy0wzKsJnnhe9AvJ3',
    userName: staff.internalName,
    storeId: 'st_1',
    workDate: '2026-05-10',
    session: 'morning',
    shiftName: 'Khai trương · Ca Sáng',
    expectedStartTime: '08:00',
    expectedEndTime: '12:00',
    checkInAt: '2026-05-10T01:00:00.000Z',
    checkInLat: null,
    checkInLng: null,
    checkInDistanceMeters: null,
    checkInGpsWarning: false,
    checkInStatus: 'on_time',
    checkInNote: '',
    checkOutAt: '2026-05-10T05:00:00.000Z',
    checkOutLat: null,
    checkOutLng: null,
    checkOutDistanceMeters: null,
    checkOutGpsWarning: false,
    checkOutStatus: 'completed',
    checkOutNote: '',
    sourceType: 'opening_gps',
    createdAt: '2026-05-10T01:00:00.000Z',
    updatedAt: '2026-05-10T05:00:00.000Z',
  };

  const rates = [
    {
      id: 'u_quynhanh',
      userId: 'u_quynhanh',
      userName: staff.internalName,
      storeId: 'st_1',
      shiftRates: [
        { slotIndex: 1 as const, shiftName: 'Ca Sáng', unitType: 'per_hour' as const, amount: 30000 },
        { slotIndex: 2 as const, shiftName: 'Ca Chiều', unitType: 'per_hour' as const, amount: 30000 },
        { slotIndex: 3 as const, shiftName: 'Ca Tối', unitType: 'per_hour' as const, amount: 30000 },
      ],
      note: '',
      updatedByUserId: 'u_mgr',
      updatedByUid: 'uid_admin',
      updatedByName: 'Quản Lý',
      createdAt: '2026-05-01T00:00:00Z',
      updatedAt: '2026-05-01T00:00:00Z',
    },
  ];

  const dailySummary = computeDailyPayrollSummary({
    workDate: '2026-05-10',
    actorUserId: manager.id,
    actorUid: 'uid_admin',
    actorRole: 'admin',
    users: [staff, manager],
    kiosks: [],
    shifts: [],
    attendances: [],
    openings: [openingActive, openingCancelled],
    assignments: [asgActive, asgBusy, asgCancelled],
    openingAttendances: [oaActive],
    staffPayrollRates: rates,
  });
  assert.equal(dailySummary.shiftCount, 1);
  assert.equal(dailySummary.checkedInShiftCount, 1);
  assert.equal(dailySummary.projectedTotalVnd, 120000);
  assert.equal(dailySummary.accruedToNowTotalVnd, 120000);

  const monthlySummary = computeMonthlyEstimatedPayroll({
    targetMonth: '2026-05',
    actorUserId: manager.id,
    actorUid: 'uid_admin',
    actorRole: 'admin',
    users: [staff, manager],
    stores,
    kiosks: [],
    shifts: [],
    attendances: [],
    openings: [openingActive, openingCancelled],
    assignments: [asgActive, asgBusy, asgCancelled],
    openingAttendances: [oaActive],
    standardDaysConfigs: [],
    staffPayrollRates: rates,
    payrollEntries: [],
    salaryAdvanceRequests: [],
  });
  const staffRow = monthlySummary.rows.find((r) => r.user.id === staff.id);
  assert.ok(staffRow, 'Expected monthly payroll row for staff');
  assert.equal(staffRow.workedHoursTotal, 4);
  assert.equal(staffRow.workedShiftCount, 1);
  assert.equal(staffRow.workedShiftPayVnd, 120000);

  const closingPreview = computePayrollClosingPreview({
    targetMonth: '2026-05',
    storeId: 'st_1',
    actorUserId: manager.id,
    actorUid: 'uid_admin',
    actorRole: 'admin',
    users: [staff, manager],
    stores,
    kiosks: [],
    shifts: [],
    attendances: [],
    openings: [openingActive],
    assignments: [asgActive],
    openingAttendances: [oaActive],
    standardDaysConfigs: [],
    staffPayrollRates: rates,
    payrollEntries: [],
    salaryAdvanceRequests: [],
    payrollPeriods: [],
  });
  const payslips = buildOfficialPayslipSnapshots({
    preview: closingPreview,
    kiosks: [],
    openings: [openingActive],
  });
  const staffPayslip = payslips.find((p) => p.userId === staff.id);
  assert.ok(staffPayslip, 'Expected official payslip snapshot for staff');
  assert.equal(
    staffPayslip.shiftSummaries[0].kioskName.includes('WinMart Nguyễn Trãi'),
    true
  );
  assert.equal(staffPayslip.netPayVnd, 120000);

  const punctuality = computeMonthlyPunctualityReport({
    monthYM: '2026-05',
    shifts: [],
    attendances: [],
    openings: [openingActive, openingCancelled],
    assignments: [asgActive, asgBusy, asgCancelled],
    openingAttendances: [oaActive],
    users: [staff],
    kiosks: [],
    stores,
    todayYMD: '2026-05-15',
  });
  assert.equal(punctuality.rows.length, 1);
  assert.equal(punctuality.rows[0].scheduledToDateCount, 1);
  assert.equal(punctuality.rows[0].checkedInCount, 1);
  assert.equal(punctuality.rows[0].onTimeCount, 1);

  const scheduleItems = buildUnifiedScheduleItems({
    startYMD: '2026-05-10',
    endYMD: '2026-05-10',
    openings: [openingActive],
    assignments: [asgActive],
    openingAttendances: [oaActive],
    dayOffs: [],
    shifts: [],
    attendances: [],
    kiosks: [],
    stores,
    users: [staff],
    actorRole: 'staff',
    actorUserId: staff.id,
    canAccessOpening: true,
    canAccessTakeaway: false,
  });
  assert.equal(scheduleItems.length, 1);
  assert.equal(scheduleItems[0].source, 'opening');
  assert.equal(scheduleItems[0].statusLabel, 'Đã hoàn thành');

  // 4. Regression checks across firestore.rules and Opening UI integration
  const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.equal(rulesSrc.includes('function isAdjustmentRequesterOwner(data)'), true);
  assert.equal(rulesSrc.includes('function isValidOpeningAttendance(data, docId)'), true);
  assert.equal(rulesSrc.includes("match /openingAttendances/{attId}"), true);
  assert.equal(rulesSrc.includes("staffCode is string && data.userCode == sanitizeStaffCode(memberData().staffCode)"), false);

  const takeawayViewSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/TakeawayAttendanceView.tsx'),
    'utf8'
  );
  assert.equal(takeawayViewSrc.includes('Lịch khai trương'), true);
  assert.equal(takeawayViewSrc.includes('formatActionError'), true);
  assert.equal(takeawayViewSrc.includes("!kioskId.startsWith('opening_')"), true);

  const hubSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/StaffAttendanceHub.tsx'),
    'utf8'
  );
  assert.equal(hubSrc.includes('todayOpeningAssignments'), true);
  assert.equal(hubSrc.includes('openingAttendances'), true);

  const drawerSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/OpeningDetailDrawer.tsx'),
    'utf8'
  );
  assert.equal(drawerSrc.includes('Chấm công tại điểm khai trương (Hôm nay)'), true);
  assert.equal(drawerSrc.includes('onCheckInOpeningAssignment'), true);
});

test('Test 105: Firestore optimization — hardened rules, composite indexes, screen-scoped listeners, pagination & atomic batches', () => {
  const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  const extractRuleBlock = (matchLine: string) => {
    const start = rulesSrc.indexOf(matchLine);
    assert.ok(start >= 0, `Missing rule block ${matchLine}`);
    const nextMatch = rulesSrc.indexOf('\n    match /', start + matchLine.length);
    return nextMatch > start ? rulesSrc.slice(start, nextMatch) : rulesSrc.slice(start);
  };

  // 1. Hardened single-document get & list rules (no cross-user leaks for regular staff)
  const staffProfilesBlock = extractRuleBlock('match /staffProfiles/{staffId}');
  assert.equal(staffProfilesBlock.includes('allow get: if isActiveMember();'), false);
  assert.equal(staffProfilesBlock.includes('staffId == memberStaffId()'), true);

  const openingsBlock = extractRuleBlock('match /openings/{openingId}');
  assert.equal(openingsBlock.includes('allow get: if isActiveMember();'), false);
  assert.equal(openingsBlock.includes('request.auth.uid in existing().teamUids'), true);

  const assignmentsBlock = extractRuleBlock('match /assignments/{assignmentId}');
  assert.equal(assignmentsBlock.includes('allow get: if isActiveMember();'), false);

  const notificationsBlock = extractRuleBlock('match /notifications/{notifId}');
  const notificationsReadSection = notificationsBlock.slice(
    0,
    notificationsBlock.indexOf('allow create:')
  );
  assert.equal(notificationsReadSection.includes("existing().openingId != ''"), false);

  const pushDevicesBlock = extractRuleBlock('match /pushDevices/{deviceDocId}');
  assert.equal(pushDevicesBlock.includes('request.auth.uid in existing().teamUids'), false);
  assert.equal(pushDevicesBlock.includes('existing().uid == request.auth.uid'), true);
  assert.equal(pushDevicesBlock.includes('isManagerOrAdmin()'), true);

  const dayOffsBlock = extractRuleBlock('match /staffDayOffs/{dayOffId}');
  assert.equal(dayOffsBlock.includes('request.auth.uid in existing().teamUids'), false);
  assert.equal(dayOffsBlock.includes('existing().userId == memberStaffId()'), true);

  const remindersBlock = extractRuleBlock('match /reminderSchedules/{openingId}');
  assert.equal(remindersBlock.includes('allow get: if isActiveMember();'), false);

  const sentRemindersBlock = extractRuleBlock('match /sentReminders/{reminderKey}');
  assert.equal(sentRemindersBlock.includes('allow get: if isActiveMember();'), false);

  const payrollPeriodsBlock = extractRuleBlock('match /payrollPeriods/{periodId}');
  assert.equal(payrollPeriodsBlock.includes('allow get: if isActiveMember();'), false);
  assert.equal(payrollPeriodsBlock.includes('actorEffectiveAssignedStoreIds()'), true);

  // 2. Composite indexes & firebase.json wiring
  const firebaseJson = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'firebase.json'), 'utf8')
  );
  assert.equal(firebaseJson.firestore?.indexes, 'firestore.indexes.json');

  const indexesJson = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'firestore.indexes.json'), 'utf8')
  );
  assert.ok(Array.isArray(indexesJson.indexes), 'Expected indexes array in firestore.indexes.json');
  assert.ok(indexesJson.indexes.length >= 25, 'Expected comprehensive composite indexes');
  const indexedGroups = new Set(indexesJson.indexes.map((idx: { collectionGroup: string }) => idx.collectionGroup));
  for (const requiredGroup of [
    'notifications',
    'messages',
    'auditLogs',
    'conversations',
    'chatBroadcasts',
    'attendanceAdjustmentRequests',
    'kioskShifts',
    'kioskAttendances',
    'openingAttendances',
  ]) {
    assert.equal(indexedGroups.has(requiredGroup), true, `Missing composite index for ${requiredGroup}`);
  }

  // 3. Screen-scoped listeners, deterministic pagination, batched writes & no-op guards
  const syncSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useRealtimeSync.ts'), 'utf8');
  assert.equal(syncSrc.includes('const CHAT_MESSAGES_PAGE_SIZE = 50;'), true);
  assert.equal(syncSrc.includes('const NOTIFICATIONS_PAGE_SIZE = 60;'), true);
  assert.equal(syncSrc.includes('const AUDIT_LOGS_PAGE_SIZE = 100;'), true);
  assert.equal(syncSrc.includes('setActiveSyncScopes'), true);
  assert.equal(syncSrc.includes('loadMoreNotifications'), true);
  assert.equal(syncSrc.includes('loadOlderChatMessages'), true);
  assert.equal(syncSrc.includes("orderBy(documentId(), 'desc')"), true);
  assert.equal(syncSrc.includes('startAfter('), true);

  // 4. Load More UI controls & mobile bottom-sheet stacking above FloatingBottomDock
  const messagesHubSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/MessagesHubView.tsx'), 'utf8');
  assert.equal(messagesHubSrc.includes('Tải thêm tin nhắn cũ'), true);
  assert.equal(messagesHubSrc.includes('onLoadOlderChatMessages'), true);
  assert.equal(messagesHubSrc.includes('z-[60] lg:z-30'), true);
  assert.equal(messagesHubSrc.includes('pb-[calc(1.25rem+env(safe-area-inset-bottom))]'), true);

  const notificationsViewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/NotificationsView.tsx'), 'utf8');
  assert.equal(notificationsViewSrc.includes('Tải thêm thông báo cũ'), true);
  assert.equal(notificationsViewSrc.includes('onLoadMoreNotifications'), true);
});

test('Test 106: Chat & Broadcast mobile push — role hydration, privacy-masked lock-screen text, per-message tags & background OS alerts', () => {
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  const syncSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useRealtimeSync.ts'), 'utf8');
  const swSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/sw.ts'), 'utf8');

  // 1. All 5 manager/admin roles hydrate team push devices; staff hydrates own device + mute states
  assert.equal(serverSrc.includes('function isManagerOrAdminPushRole(role: string): boolean'), true);
  assert.equal(serverSrc.includes("role === 'shop_manager'"), true);
  assert.equal(serverSrc.includes('filterUid: callerUid'), true);
  assert.equal(serverSrc.includes("from: [{ collectionId: 'userChatStates' }]"), true);

  // 2. Chat push dispatch enforces privacy-masked lock-screen text and per-message unique tags
  const chatDispatchIdx = serverSrc.indexOf("app.post('/api/push/chat-dispatch'");
  const bcastDispatchIdx = serverSrc.indexOf("app.post('/api/push/broadcast-dispatch'");
  assert.ok(chatDispatchIdx > 0 && bcastDispatchIdx > chatDispatchIdx);
  const chatDispatchBlock = serverSrc.slice(chatDispatchIdx, bcastDispatchIdx);
  assert.equal(chatDispatchBlock.includes('Bạn có tin nhắn mới. Chạm để mở xem.'), true);
  assert.equal(chatDispatchBlock.includes('Có tin nhắn mới trong nhóm. Chạm để mở xem.'), true);
  assert.equal(chatDispatchBlock.includes('`hcn-chat-${convId}-${msgId}`'), true);
  assert.equal(chatDispatchBlock.includes('i += 30'), true);

  // 3. Broadcast dispatch scopes staffProfiles for store/shop managers & masks body text
  const bcastEndIdx = serverSrc.indexOf('// --- SERVER-SIDE AUTHORITATIVE AUDIT LOGS ---', bcastDispatchIdx);
  const bcastDispatchBlock = serverSrc.slice(bcastDispatchIdx, bcastEndIdx);
  assert.equal(bcastDispatchBlock.includes("field: { fieldPath: 'storeId' }"), true);
  assert.equal(bcastDispatchBlock.includes('`Thông báo từ ${senderLabel}`') || bcastDispatchBlock.includes('Thông báo từ ${senderLabel}'), true);
  assert.equal(bcastDispatchBlock.includes("body: 'Bạn có thông báo mới. Chạm để mở xem.'"), true);

  // 4. Client sendChatMessage omits raw body preview and hidden-tab listeners fire OS notifications
  assert.equal(syncSrc.includes('senderName: actorName'), true);
  assert.equal(syncSrc.includes('hcn-chat-${conv.id}-${conv.lastMessageId}'), true);
  assert.equal(syncSrc.includes('const tag = `hcn-bcast-${item.id}`'), true);

  // 5. Service Worker fallback chat tag includes unique suffix
  assert.equal(swSrc.includes('`hcn-chat-${payload.convId}-${Date.now().toString(36)}`'), true);
});

test('Test 107: Message sync rules, mobile chat pinned header layout & closed-app Android PWA push reliability', () => {
  // 1. Firestore rules allow non-admin conversation members to list/paginate messages without redundant existing().conversationId filter
  const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  const msgMatchIdx = rulesSrc.indexOf('match /messages/{msgId}');
  const msgCreateIdx = rulesSrc.indexOf('allow create:', msgMatchIdx);
  assert.ok(msgMatchIdx > 0 && msgCreateIdx > msgMatchIdx);
  const msgReadRules = rulesSrc.slice(msgMatchIdx, msgCreateIdx);
  assert.equal(msgReadRules.includes('isValidId(convId)'), true);
  assert.equal(msgReadRules.includes('isMemberInConv(conversationData(convId))'), true);
  assert.equal(
    msgReadRules.includes('existing().conversationId == convId'),
    false,
    'allow list must not reference existing().conversationId because paginated message queries do not filter by conversationId'
  );

  // 2. Mobile chat detail pane uses fixed dvh height, internal scroll container, and never scrolls outer page
  const messagesHubSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/MessagesHubView.tsx'), 'utf8');
  assert.equal(messagesHubSrc.includes('h-[calc(100dvh-10.25rem)]'), true);
  assert.equal(messagesHubSrc.includes('min-w-0 min-h-0 overflow-hidden'), true);
  assert.equal(messagesHubSrc.includes('messagesContainerRef'), true);
  assert.equal(messagesHubSrc.includes('container.scrollTo('), true);

  // 3. App version updates NEVER unregister Service Worker (prevents destroying Android PWA FCM push subscriptions)
  const versionSyncSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useAppVersionSync.ts'), 'utf8');
  assert.equal(versionSyncSrc.includes('unregisterAllServiceWorkers'), false);
  assert.equal(versionSyncSrc.includes('triggerServiceWorkerUpdates()'), true);

  // 4. Push subscription deduplication keeps newest/cloud endpoint per (uid, device_id) and preserves other devices
  const deduped = deduplicatePushSubscriptions(
    [
      {
        endpoint: 'https://fcm.googleapis.com/fcm/send/new-admin-token',
        uid: 'uid_admin',
        device_id: 'dev_android_1',
        firestore_doc_id: 'uid_admin_dev_android_1',
        updated_at: '2026-12-16T11:05:00.000Z',
      },
    ],
    [
      {
        endpoint: 'https://fcm.googleapis.com/fcm/send/old-admin-token-1',
        uid: 'uid_admin',
        device_id: 'dev_android_1',
        updated_at: '2026-12-16T10:32:00.000Z',
      },
      {
        endpoint: 'https://fcm.googleapis.com/fcm/send/old-admin-token-2',
        uid: 'uid_admin',
        device_id: 'dev_android_1',
        updated_at: '2026-12-16T10:46:00.000Z',
      },
      {
        endpoint: 'https://fcm.googleapis.com/fcm/send/staff-old-token',
        uid: 'uid_staff',
        device_id: 'dev_android_2',
        updated_at: '2026-12-16T10:00:00.000Z',
      },
      {
        endpoint: 'https://fcm.googleapis.com/fcm/send/staff-new-token',
        uid: 'uid_staff',
        device_id: 'dev_android_2',
        updated_at: '2026-12-16T11:05:00.000Z',
      },
    ]
  );
  assert.equal(deduped.length, 2);
  const adminRow = deduped.find((r) => r.uid === 'uid_admin');
  const staffRow = deduped.find((r) => r.uid === 'uid_staff');
  assert.equal(adminRow?.endpoint, 'https://fcm.googleapis.com/fcm/send/new-admin-token');
  assert.equal(staffRow?.endpoint, 'https://fcm.googleapis.com/fcm/send/staff-new-token');

  // 5. Expanded FCM/APNs failure pruning
  assert.equal(isPrunablePushFailure(410, ''), true);
  assert.equal(isPrunablePushFailure(404, ''), true);
  assert.equal(isPrunablePushFailure(400, 'NotRegistered'), true);
  assert.equal(isPrunablePushFailure(401, 'UnauthorizedRegistration'), true);
  assert.equal(isPrunablePushFailure(400, 'MismatchSenderId'), true);
  assert.equal(isPrunablePushFailure(400, 'VapidPkHashMismatch'), true);
  assert.equal(isPrunablePushFailure(503, 'Service Unavailable'), false);
  assert.equal(isPrunablePushFailure(429, 'Too Many Requests'), false);

  // 6. Client chat/broadcast push dispatch uses keepalive + retry and push hook auto-heals on boot & online
  const syncSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useRealtimeSync.ts'), 'utf8');
  assert.equal(syncSrc.includes('keepalive: true'), true);
  assert.equal(syncSrc.includes('dispatchPushRequestWithRetry'), true);
  const pushHookSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/usePushNotifications.ts'), 'utf8');
  assert.equal(pushHookSrc.includes('coldBootRetryTimer'), true);
  assert.equal(pushHookSrc.includes("window.addEventListener('online', handleOnline)"), true);
});

test('Test 108: Delayed 15-second server-side test push & countdown UI for closed-app testing', () => {
  // 1. Delay parameter clamps safely to [0, 30] and defaults to 15 seconds
  assert.equal(clampTestPushDelaySeconds(undefined), 15);
  assert.equal(clampTestPushDelaySeconds(null), 15);
  assert.equal(clampTestPushDelaySeconds(''), 15);
  assert.equal(clampTestPushDelaySeconds('not-a-number'), 15);
  assert.equal(clampTestPushDelaySeconds(15), 15);
  assert.equal(clampTestPushDelaySeconds(0), 0);
  assert.equal(clampTestPushDelaySeconds(-10), 0);
  assert.equal(clampTestPushDelaySeconds(120), 30);

  // 2. Server schedules delayed test push with per-device timer deduplication and unique notification tags
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.equal(serverSrc.includes('pendingTestPushTimers'), true);
  assert.equal(serverSrc.includes('clampTestPushDelaySeconds(req.body?.delaySeconds)'), true);
  assert.equal(serverSrc.includes('`hcn-test-push-${Date.now().toString(36)}`'), true);
  assert.equal(serverSrc.includes('scheduled: true'), true);

  // 3. Client hook sends delaySeconds: 15 and NotificationsView displays live countdown + close-app reminder
  const pushHookSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/usePushNotifications.ts'), 'utf8');
  assert.equal(pushHookSrc.includes('delaySeconds: 15'), true);
  assert.equal(pushHookSrc.includes('testCountdown'), true);

  const notifViewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/NotificationsView.tsx'), 'utf8');
  assert.equal(notifViewSrc.includes('Gửi thông báo thử (15s)'), true);
  assert.equal(notifViewSrc.includes('hãy đóng hoàn toàn tác vụ app ngay'), true);
});

test('Test 109: Double-encoded sensitive path blocking, lazy modal alignment & strict build hygiene', () => {
  // 1. Block single-, double-, and triple-URL-encoded sensitive server paths while allowing normal routes
  assert.equal(isSensitiveServerPath('/.env'), true);
  assert.equal(isSensitiveServerPath('/%2eenv'), true);
  assert.equal(isSensitiveServerPath('/%252eenv'), true);
  assert.equal(isSensitiveServerPath('/%25252eenv'), true);
  assert.equal(isSensitiveServerPath('/%252eenv.local'), true);
  assert.equal(isSensitiveServerPath('/%252e%252e/server.ts'), true);
  assert.equal(isSensitiveServerPath('/data/%2561pp.db'), true);
  assert.equal(isSensitiveServerPath('/%ZZbad'), true);
  assert.equal(isSensitiveServerPath('/'), false);
  assert.equal(isSensitiveServerPath('/api/health'), false);
  assert.equal(isSensitiveServerPath('/pwa-192x192.png'), false);

  // 2. GanttTimelineView lazy-loads UpcomingRemindersModal to avoid Vite INEFFECTIVE_DYNAMIC_IMPORT warning
  const ganttSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GanttTimelineView.tsx'), 'utf8');
  assert.equal(ganttSrc.includes("import { UpcomingRemindersModal } from './UpcomingRemindersModal'"), false);
  assert.equal(ganttSrc.includes("import('./UpcomingRemindersModal')"), true);
  assert.equal(ganttSrc.includes('<Suspense fallback={null}>'), true);

  // 3. package.json declares Node engines >=22.12.0 & compatible esbuild, tsconfig enables strict + noUnusedLocals
  const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8')) as {
    engines?: { node?: string };
    devDependencies?: Record<string, string>;
  };
  assert.equal(pkg.engines?.node, '>=22.12.0');
  assert.equal(pkg.devDependencies?.esbuild !== '^0.25.0', true);

  const tsconfig = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'tsconfig.json'), 'utf8')) as {
    compilerOptions?: { strict?: boolean; noUnusedLocals?: boolean };
  };
  assert.equal(tsconfig.compilerOptions?.strict, true);
  assert.equal(tsconfig.compilerOptions?.noUnusedLocals, true);
});

test('Test 110: Unified circular transparent HCN brand logo across UI, PWA icons, favicon & push badges', () => {
  const publicDir = path.resolve(process.cwd(), 'public');
  const expectedIcons: Array<{ file: string; width: number; height: number }> = [
    { file: 'pwa-192x192.png', width: 192, height: 192 },
    { file: 'pwa-512x512.png', width: 512, height: 512 },
    { file: 'pwa-maskable-512x512.png', width: 512, height: 512 },
    { file: 'apple-touch-icon.png', width: 180, height: 180 },
    { file: 'pwa-badge-96x96.png', width: 96, height: 96 },
  ];

  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const { file, width, height } of expectedIcons) {
    const buf = fs.readFileSync(path.join(publicDir, file));
    assert.equal(buf.subarray(0, 8).equals(pngSig), true, `${file} must have valid PNG signature`);
    assert.equal(buf.readUInt32BE(16), width, `${file} width must be ${width}`);
    assert.equal(buf.readUInt32BE(20), height, `${file} height must be ${height}`);
    assert.equal(buf[24], 8, `${file} must be 8-bit`);
    assert.equal(buf[25], 6, `${file} must be RGBA (colorType=6) for transparent background`);
  }

  // Multi-frame compact favicon.ico (16x16, 32x32, 48x48) < 50KB
  const icoBuf = fs.readFileSync(path.join(publicDir, 'favicon.ico'));
  assert.equal(icoBuf.readUInt16LE(0), 0);
  assert.equal(icoBuf.readUInt16LE(2), 1);
  assert.equal(icoBuf.readUInt16LE(4), 3, 'favicon.ico must contain 3 frames (16/32/48)');
  assert.equal(icoBuf.length < 50_000, true, `favicon.ico must be compact (<50KB), got ${icoBuf.length}`);

  // index.html wires favicon, apple-touch-icon, 192px icon & og:image
  const htmlSrc = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  assert.equal(htmlSrc.includes('property="og:image" content="/pwa-512x512.png"'), true);
  assert.equal(htmlSrc.includes('href="/favicon.ico"'), true);
  assert.equal(htmlSrc.includes('href="/apple-touch-icon.png"'), true);

  // Notification badge consistently uses /pwa-badge-96x96.png (never /pwa-192x192.png as badge)
  const syncSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useRealtimeSync.ts'), 'utf8');
  assert.equal(syncSrc.includes("badge: '/pwa-192x192.png'"), false);

  // App UI logo containers use transparent circular framing with object-contain
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const loginSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LoginView.tsx'), 'utf8');
  assert.equal(appSrc.includes('className="w-full h-full object-contain"'), true);
  assert.equal(loginSrc.includes('className="w-full h-full object-contain"'), true);
});

test('Test 111: Automatic Android WebAPK icon refresh & iOS icon cache-busting via content hash', () => {
  const viteSrc = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf8');
  assert.equal(viteSrc.includes('computeBrandIconRevision'), true);
  assert.equal(viteSrc.includes('__ICON_REVISION__'), true);
  assert.equal(viteSrc.includes('brand-icon-cache-bust'), true);
  assert.equal(viteSrc.includes('/pwa-192x192.png?v=${iconRevision}'), true);
  assert.equal(viteSrc.includes('/pwa-512x512.png?v=${iconRevision}'), true);
  assert.equal(viteSrc.includes('/pwa-maskable-512x512.png?v=${iconRevision}'), true);

  const swSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/sw.ts'), 'utf8');
  assert.equal(swSrc.includes('BRAND_ICON_PATHS'), true);
  assert.equal(swSrc.includes("cacheName: 'app-brand-icons'"), true);
  assert.equal(swSrc.includes('matchPrecache(options.url.pathname)'), true);
  assert.equal(swSrc.includes('__ICON_REVISION__'), true);

  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.equal(serverSrc.includes('isBrandIconAssetPath'), true);
  assert.equal(serverSrc.includes("res.setHeader('Cache-Control', 'no-cache, must-revalidate')"), true);

  const distManifestPath = path.resolve(process.cwd(), 'dist/manifest.webmanifest');
  const distHtmlPath = path.resolve(process.cwd(), 'dist/index.html');
  if (fs.existsSync(distManifestPath) && fs.existsSync(distHtmlPath)) {
    const manifest = JSON.parse(fs.readFileSync(distManifestPath, 'utf8')) as {
      icons?: Array<{ src?: string }>;
    };
    const icons = manifest.icons || [];
    assert.ok(icons.length >= 3, 'Built manifest must list at least 3 icons');
    const firstMatch = icons[0]?.src?.match(/\?v=([a-f0-9]{8})$/);
    assert.ok(firstMatch, `Expected 8-char hex ?v= hash on built manifest icon, got: ${icons[0]?.src}`);
    const rev = firstMatch[1];
    for (const icon of icons) {
      assert.equal(
        icon.src?.endsWith(`?v=${rev}`),
        true,
        `Every built manifest icon must share hash ?v=${rev}, got ${icon.src}`
      );
    }

    const builtHtml = fs.readFileSync(distHtmlPath, 'utf8');
    assert.equal(builtHtml.includes(`/favicon.ico?v=${rev}`), true);
    assert.equal(builtHtml.includes(`/pwa-192x192.png?v=${rev}`), true);
    assert.equal(builtHtml.includes(`/apple-touch-icon.png?v=${rev}`), true);
    assert.equal(builtHtml.includes(`/pwa-512x512.png?v=${rev}`), true);
  }
});

test('Test 112: Strict TS unused parameters, combined rules lint, split Firebase chunks & zero-skip CI test runner', () => {
  const tsconfig = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'tsconfig.json'), 'utf8')) as {
    compilerOptions?: { strict?: boolean; noUnusedLocals?: boolean; noUnusedParameters?: boolean };
  };
  assert.equal(tsconfig.compilerOptions?.strict, true);
  assert.equal(tsconfig.compilerOptions?.noUnusedLocals, true);
  assert.equal(tsconfig.compilerOptions?.noUnusedParameters, true);

  const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8')) as {
    scripts?: Record<string, string>;
  };
  assert.equal(pkg.scripts?.prebuild, 'tsx scripts/version-sync.ts');
  assert.equal(pkg.scripts?.lint?.includes('tsc --noEmit'), true);
  assert.equal(pkg.scripts?.lint?.includes('eslint firestore.rules'), true);
  assert.equal(pkg.scripts?.['test:ci'], 'tsx scripts/run-ci-tests.ts');
  assert.equal(pkg.scripts?.['test:full'], 'tsx scripts/run-ci-tests.ts');

  const viteSrc = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf8');
  assert.equal(viteSrc.includes("return 'vendor-firebase-firestore'"), true);
  assert.equal(viteSrc.includes("return 'vendor-firebase-auth'"), true);

  const ciRunnerPath = path.resolve(process.cwd(), 'scripts/run-ci-tests.ts');
  assert.equal(fs.existsSync(ciRunnerPath), true);
  const ciRunnerSrc = fs.readFileSync(ciRunnerPath, 'utf8');
  assert.equal(ciRunnerSrc.includes('TEST_SERVER_URL'), true);
  assert.equal(ciRunnerSrc.includes('findFreePort'), true);
  assert.equal(ciRunnerSrc.includes('SIGTERM'), true);
});

test('Test 113: Pin-first Google Maps coordinate extraction (!3d!4d before @lat,lng), smart address enrichment & viewport hint', () => {
  // 1. Real redirected URL from https://maps.app.goo.gl/mxGrmXTPGFMhxsFs8 (Chợ Bắp Ngã Ba Bầu)
  // Contains BOTH offset viewport (@10.870013,106.6173419) AND exact place pin (!8m2!3d10.8701841!4d106.6152975)
  const choBapUrl =
    'https://www.google.com/maps/place/Ch%E1%BB%A3+B%E1%BA%AFp+Ng%C3%A3+Ba+B%E1%BA%A7u/@10.870013,106.6173419,15z/data=!4m6!3m5!1s0x31752a0fc5752ea5:0xddf96b2dbeb895ac!8m2!3d10.8701841!4d106.6152975!16s%2Fg%2F11bccglqnj';
  const choBapParsed = parseGoogleMapsCoordsWithPrecision(choBapUrl);
  assert.deepEqual(choBapParsed, {
    lat: 10.8701841,
    lng: 106.6152975,
    precision: 'pin',
  });

  // 2. Multi-pair !3d!4d URL (e.g., directions or nested route) picks the final destination pin
  const multiPinUrl =
    'https://www.google.com/maps/dir/A/B/@10.8000,106.7000,14z/data=!3m1!4b1!4m9!4m8!1m1!4e1!1m5!1m1!1s0x0:0x0!2m2!1d106.65!2d10.81!3d10.776889!4d106.700806';
  assert.deepEqual(parseGoogleMapsCoordsWithPrecision(multiPinUrl), {
    lat: 10.776889,
    lng: 106.700806,
    precision: 'pin',
  });

  // 3. Explicit query/path coordinates return pin precision
  assert.deepEqual(
    parseGoogleMapsCoordsWithPrecision('https://www.google.com/maps/search/?api=1&query=10.870184,106.615298'),
    { lat: 10.870184, lng: 106.615298, precision: 'pin' }
  );
  assert.deepEqual(
    parseGoogleMapsCoordsWithPrecision('https://www.google.com/maps/place/10.870184,106.615298/@10.875,106.620,15z'),
    { lat: 10.870184, lng: 106.615298, precision: 'pin' }
  );

  // 4. Viewport-only URL falls back to @lat,lng with precision: 'viewport'
  assert.deepEqual(
    parseGoogleMapsCoordsWithPrecision('https://www.google.com/maps/@10.870013,106.6173419,15z'),
    { lat: 10.870013, lng: 106.6173419, precision: 'viewport' }
  );

  // 5. HTML extractor prefers exact entity pin over viewport og:url
  const htmlWithPin =
    '<meta property="og:url" content="https://www.google.com/maps/@10.870013,106.6173419,15z"><script>var x="!8m2!3d10.8701841!4d106.6152975";</script>';
  assert.deepEqual(extractSafeCoordsFromGoogleMapsHtml(htmlWithPin), {
    lat: 10.8701841,
    lng: 106.6152975,
    precision: 'pin',
  });

  // 6. Smart reverse-address enrichment merges short place name + street address without duplication
  assert.equal(needsReverseAddressEnrichment('Chợ Bắp Ngã Ba Bầu'), true);
  assert.equal(needsReverseAddressEnrichment('Chợ Bắp Ngã Ba Bầu, Trịnh Thị Miếng, Trung Mỹ Tây'), false);
  assert.equal(
    composeSuggestedAddress('Chợ Bắp Ngã Ba Bầu', 'Đường Trịnh Thị Miếng, Trung Mỹ Tây, TP. Hồ Chí Minh'),
    'Chợ Bắp Ngã Ba Bầu, Đường Trịnh Thị Miếng, Trung Mỹ Tây, TP. Hồ Chí Minh'
  );
  assert.equal(
    composeSuggestedAddress('Chợ Bắp Ngã Ba Bầu', 'Chợ Bắp Ngã Ba Bầu, Trịnh Thị Miếng, Trung Mỹ Tây, TP. Hồ Chí Minh'),
    'Chợ Bắp Ngã Ba Bầu, Trịnh Thị Miếng, Trung Mỹ Tây, TP. Hồ Chí Minh'
  );

  // 7. LocationPicker renders gentle warning copy when precision === 'viewport'
  const pickerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LocationPicker.tsx'), 'utf8');
  assert.equal(pickerSrc.includes("res.precision === 'viewport'"), true);
  assert.equal(pickerSrc.includes('Liên kết chỉ chứa tâm khung nhìn bản đồ'), true);
});

test('Test 114: Navigation renames, Danh mục catalogs, Map unit filtering, hierarchical user/Google linking RBAC & shop manager payroll config', () => {
  // 1. Part A: Navigation labels, Danh mục placement above Cấu hình, and Map filtering
  const tasksSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TasksDirectoryView.tsx'), 'utf8');
  const catalogIdx = tasksSrc.indexOf("title: 'Danh mục'");
  const configIdx = tasksSrc.indexOf("title: 'Quản trị & Cấu hình'");
  assert.equal(catalogIdx > -1 && configIdx > catalogIdx, true, 'Danh mục group must appear directly above Cấu hình');
  assert.equal(tasksSrc.includes("title: 'Công việc'"), true);
  assert.equal(tasksSrc.includes('Đổi/Thay ca') || tasksSrc.includes('Đổi / Thay ca'), true);
  assert.equal(tasksSrc.includes('Nhường ca'), false);

  const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TakeawayMapView.tsx'), 'utf8');
  assert.equal(mapSrc.includes("if (unitType === 'department') continue;"), true, 'Map must exclude department units');
  assert.equal(mapSrc.includes('Quán') && mapSrc.includes('Cửa hàng') && mapSrc.includes('Quầy'), true);

  // 2. Part B1: Strictly lower hierarchical user management & Google linking permissions
  assert.equal(canCreateStaffRole('owner'), true);
  assert.equal(canCreateStaffRole('chain_manager'), true);
  assert.equal(canCreateStaffRole('store_manager'), true);
  assert.equal(canCreateStaffRole('shop_manager'), true);
  assert.equal(canCreateStaffRole('staff'), false);

  assert.equal(canApproveGoogleLinkRole('admin'), true);
  assert.equal(canApproveGoogleLinkRole('owner'), true);
  assert.equal(canApproveGoogleLinkRole('chain_manager'), true);
  assert.equal(canApproveGoogleLinkRole('store_manager'), false);
  assert.equal(canApproveGoogleLinkRole('shop_manager'), false);

  // Shop manager managing staff in own shop via storeId/assignedStoreIds
  assert.equal(
    canManagerManageStaff({
      actorRole: 'shop_manager',
      actorUid: 'uid_shop_tth21',
      actorStoreId: 'str_tth21',
      actorAssignedStoreIds: ['str_tth21'],
      target: { role: 'staff', storeId: 'str_tth21', assignedStoreIds: ['str_tth21'] },
    }),
    true
  );
  // Owner can manage chain_manager/store_manager/shop_manager/staff, never admin or peer owner
  assert.equal(
    canManagerManageStaff({
      actorRole: 'owner',
      actorUid: 'uid_owner_1',
      target: { role: 'chain_manager', assignedStoreIds: ['str_1'] },
    }),
    true
  );
  assert.equal(
    canManagerManageStaff({
      actorRole: 'owner',
      actorUid: 'uid_owner_1',
      target: { role: 'owner', assignedStoreIds: [] },
    }),
    false
  );
  assert.equal(
    canManagerManageStaff({
      actorRole: 'owner',
      actorUid: 'uid_owner_1',
      target: { role: 'admin', assignedStoreIds: [] },
    }),
    false
  );

  // 3. Part B2: Shop manager configures payroll for ALL staff in managed shop, even when explicit directManagerId differs
  const shopStaffWithOtherDirectMgr = {
    id: 'stf_tth21_1',
    role: 'staff' as const,
    storeId: 'str_tth21',
    assignedStoreIds: ['str_tth21'],
    directManagerId: 'chain_mgr_9',
    directManagerUid: 'uid_chain_mgr_9',
  };
  assert.equal(
    canActorEditStaffPayroll({
      actorUserId: 'shop_mgr_tth21',
      actorUid: 'uid_shop_tth21',
      actorRole: 'shop_manager',
      actorStoreId: 'str_tth21',
      actorAssignedStoreIds: ['str_tth21'],
      target: shopStaffWithOtherDirectMgr,
    }),
    true,
    'Shop manager must be able to configure payroll for all staff in their managed shop regardless of directManagerId'
  );
  assert.equal(
    canActorEditStaffPayroll({
      actorUserId: 'shop_mgr_tth21',
      actorUid: 'uid_shop_tth21',
      actorRole: 'shop_manager',
      actorStoreId: 'str_tth21',
      actorAssignedStoreIds: ['str_tth21'],
      target: { id: 'stf_other', role: 'staff', storeId: 'str_other', assignedStoreIds: ['str_other'] },
    }),
    false,
    'Shop manager must NOT configure payroll for staff outside their managed shop'
  );

  // 4. Firestore rules structural guarantees
  const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.equal(rulesSrc.includes('function isGoogleLinkApprover()'), true);
  assert.equal(rulesSrc.includes('function isCatalogManager()'), true);
  assert.equal(rulesSrc.includes('match /shiftCatalogs/{shiftId}'), true);
  assert.equal(rulesSrc.includes('match /jobTitles/{jobTitleId}'), true);
  assert.equal(rulesSrc.includes('match /leaveTypes/{leaveTypeId}'), true);
  assert.equal(rulesSrc.includes("incoming().allowedWorkspaces.hasOnly(['opening', 'takeaway'])"), true);
});

test('Test 115: Quán & Cửa hàng direct work locations, dynamic official shifts, overtime workflow & zero-double-counting payroll, strict dd/mm/yyyy + 24h & HRM rename', () => {
  // 1. Unified work locations include Quán (shop) & Cửa hàng (store) directly, exclude department, and keep child Takeaway kiosks
  const stores = [
    {
      id: 'str_quan_1',
      code: 'Q1',
      name: 'Quán HCN Quận 1',
      unitType: 'shop' as const,
      address: '12 Lê Lợi',
      lat: 10.77,
      lng: 106.7,
      mapsUrl: '',
      notes: '',
      radiusMeters: 120,
      checkInNotice: 'Đồng phục đầy đủ',
      shiftTemplates: [
        { id: 'cat_1', name: 'Ca Sáng', startTime: '07:00', endTime: '11:00', earlyCheckInMinutes: 30, lateGraceMinutes: 10, shiftCatalogId: 'cat_1' },
        { id: 'cat_2', name: 'Ca Trưa', startTime: '11:00', endTime: '15:00', earlyCheckInMinutes: 30, lateGraceMinutes: 10, shiftCatalogId: 'cat_2' },
        { id: 'cat_3', name: 'Ca Chiều', startTime: '15:00', endTime: '19:00', earlyCheckInMinutes: 30, lateGraceMinutes: 10, shiftCatalogId: 'cat_3' },
        { id: 'cat_4', name: 'Ca Tối', startTime: '19:00', endTime: '23:00', earlyCheckInMinutes: 30, lateGraceMinutes: 10, shiftCatalogId: 'cat_4' },
      ],
      isActive: true,
      createdBy: 'admin_1',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'str_ch_1',
      code: 'CH1',
      name: 'Cửa hàng Gò Vấp',
      unitType: 'store' as const,
      address: '99 Quang Trung',
      lat: 10.83,
      lng: 106.66,
      mapsUrl: '',
      notes: '',
      radiusMeters: 150,
      checkInNotice: '',
      shiftTemplates: [{ id: 'cat_1', name: 'Ca Sáng', startTime: '06:30', endTime: '11:30', earlyCheckInMinutes: 30, lateGraceMinutes: 10, shiftCatalogId: 'cat_1' }],
      isActive: true,
      createdBy: 'admin_1',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'str_dept_1',
      code: 'PB1',
      name: 'Phòng Kế toán',
      unitType: 'department' as const,
      address: 'VP',
      lat: null,
      lng: null,
      mapsUrl: '',
      notes: '',
      isActive: true,
      createdBy: 'admin_1',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];
  const kiosks = [
    {
      id: 'ksk_gv_1',
      storeId: 'str_ch_1',
      code: 'QGV1',
      name: 'Quầy Takeaway Quang Trung',
      address: '99 Quang Trung',
      lat: 10.83,
      lng: 106.66,
      mapsUrl: '',
      radiusMeters: 100,
      checkInNotice: '',
      shiftTemplates: [{ id: 'tpl_k1', name: 'Ca Sáng', startTime: '06:00', endTime: '11:00', earlyCheckInMinutes: 30, lateGraceMinutes: 10 }],
      isActive: true,
      createdBy: 'admin_1',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  const unified = buildUnifiedWorkLocations(stores, kiosks);
  assert.equal(unified.length, 3, 'Should include Quán, Cửa hàng, and child Quầy Takeaway, excluding Phòng ban');
  assert.equal(unified.some((u) => u.id === buildUnitLocationId('str_quan_1') && u.locationKind === 'shop'), true);
  assert.equal(unified.some((u) => u.id === buildUnitLocationId('str_ch_1') && u.locationKind === 'store'), true);
  assert.equal(unified.some((u) => u.id === buildUnitLocationId('str_dept_1')), false);
  assert.equal(unified.some((u) => u.id === 'ksk_gv_1' && u.locationKind === 'kiosk'), true);

  // shop_manager can manage their own Quán direct location (unit_<storeId>), not child Takeaway kiosks or other shops
  assert.equal(canUserManageKiosk('shop_manager', [], 'unit_str_quan_1', ['str_quan_1'], 'str_quan_1'), true);
  assert.equal(canUserManageKiosk('shop_manager', [], 'unit_str_other', ['str_quan_1'], 'str_other'), false);
  assert.equal(canUserManageKiosk('shop_manager', [], 'ksk_gv_1', ['str_quan_1'], 'str_ch_1'), false);

  // 2. Dynamic shift payroll rates (>3 slots with shiftCatalogId) & standalone hourlyRateVnd
  const dynamicRates = sanitizePayrollShiftRates([
    { slotIndex: 1, shiftCatalogId: 'cat_1', shiftName: 'Ca Sáng', unitType: 'per_shift', amount: 160_000 },
    { slotIndex: 2, shiftCatalogId: 'cat_2', shiftName: 'Ca Trưa', unitType: 'per_shift', amount: 170_000 },
    { slotIndex: 3, shiftCatalogId: 'cat_3', shiftName: 'Ca Chiều', unitType: 'per_shift', amount: 180_000 },
    { slotIndex: 4, shiftCatalogId: 'cat_4', shiftName: 'Ca Tối', unitType: 'per_shift', amount: 200_000 },
    { slotIndex: 5, shiftCatalogId: 'cat_5', shiftName: 'Ca Đêm', unitType: 'per_hour', amount: 40_000 },
  ]);
  assert.equal(dynamicRates.length, 5);
  assert.equal(dynamicRates[3].shiftCatalogId, 'cat_4');
  assert.equal(dynamicRates[4].unitType, 'per_hour');
  assert.equal(sanitizeHourlyRateVnd(35_000), 35_000);
  assert.equal(sanitizeHourlyRateVnd(-100), 0);
  assert.equal(sanitizeOvertimeMultiplier(1.5), 1.5);
  assert.equal(sanitizeOvertimeMultiplier(2), 2);
  assert.equal(sanitizeOvertimeMultiplier(3), 3);
  assert.equal(sanitizeOvertimeMultiplier(99), 1.5);

  // 3. computeAttendanceExtraMinutes: standard shift & overnight shift (22:00–02:00)
  const localTs = (ymd: string, hhmm: string) => {
    const [y, m, d] = ymd.split('-').map(Number);
    const [hh, mm] = hhmm.split(':').map(Number);
    return new Date(y, m - 1, d, hh, mm, 0, 0).toISOString();
  };
  const stdExtra = computeAttendanceExtraMinutes({
    workDate: '2026-12-15',
    expectedStartTime: '08:00',
    expectedEndTime: '12:00',
    checkInAt: localTs('2026-12-15', '07:30'),
    checkOutAt: localTs('2026-12-15', '12:45'),
  });
  assert.deepEqual(stdExtra, { earlyMinutes: 30, lateMinutes: 45, totalExtraMinutes: 75 });

  const overnightExtra = computeAttendanceExtraMinutes({
    workDate: '2026-12-15',
    expectedStartTime: '22:00',
    expectedEndTime: '02:00',
    checkInAt: localTs('2026-12-15', '21:40'),
    checkOutAt: localTs('2026-12-16', '02:20'),
  });
  assert.deepEqual(overnightExtra, { earlyMinutes: 20, lateMinutes: 20, totalExtraMinutes: 40 });

  // 4. Zero-double-counting OT payroll for BOTH per_shift and per_hour across 1.5x / 2x / 3x
  const baseShift = {
    id: 'sh_ot_1',
    kioskId: 'unit_str_quan_1',
    storeId: 'str_quan_1',
    userId: 'u_ot_1',
    workDate: '2026-12-15',
    shiftTemplateId: 'cat_1',
    shiftName: 'Ca Sáng',
    startTime: '08:00',
    endTime: '12:00',
    earlyCheckInMinutes: 30,
    lateGraceMinutes: 10,
    notes: '',
    status: 'scheduled' as const,
    createdBy: 'mgr_1',
    createdAt: '2026-12-14T00:00:00.000Z',
    updatedAt: '2026-12-14T00:00:00.000Z',
  };
  const attWith1hExtra = {
    id: 'att_ot_1',
    shiftId: 'sh_ot_1',
    kioskId: 'unit_str_quan_1',
    storeId: 'str_quan_1',
    userId: 'u_ot_1',
    workDate: '2026-12-15',
    shiftName: 'Ca Sáng',
    expectedStartTime: '08:00',
    expectedEndTime: '12:00',
    checkInAt: localTs('2026-12-15', '07:30'),
    checkInLat: 10.77,
    checkInLng: 106.7,
    checkInDistanceMeters: 10,
    checkInGpsWarning: false,
    checkInStatus: 'on_time' as const,
    checkInNote: '',
    noticeAcknowledged: true,
    checkOutAt: localTs('2026-12-15', '12:30'),
    checkOutLat: 10.77,
    checkOutLng: 106.7,
    checkOutDistanceMeters: 10,
    checkOutGpsWarning: false,
    checkOutStatus: 'completed' as const,
    checkOutNote: '',
    createdAt: localTs('2026-12-15', '07:30'),
    updatedAt: localTs('2026-12-15', '12:30'),
  };
  const makeApprovedOt = (multiplier: 1.5 | 2 | 3) => ({
    id: `ot_${multiplier}`,
    attendanceId: 'att_ot_1',
    shiftId: 'sh_ot_1',
    userId: 'u_ot_1',
    userUid: 'uid_ot_1',
    userName: 'NV Tăng Ca',
    userCode: 'NV01',
    storeId: 'str_quan_1',
    kioskId: 'unit_str_quan_1',
    workDate: '2026-12-15',
    shiftName: 'Ca Sáng',
    expectedStartTime: '08:00',
    expectedEndTime: '12:00',
    earlyMinutes: 30,
    lateMinutes: 30,
    scope: 'both' as const,
    requestedMinutes: 60,
    approvedMinutes: 60,
    multiplier,
    reason: 'Đông khách',
    status: 'approved' as const,
    reviewedByUserId: 'mgr_1',
    reviewedByUid: 'uid_mgr_1',
    reviewedByName: 'QL',
    reviewedAt: localTs('2026-12-15', '12:40'),
    reviewNote: '',
    createdAt: localTs('2026-12-15', '12:35'),
    updatedAt: localTs('2026-12-15', '12:40'),
  });

  // 4a. per_shift (160,000 VND / 4h shift = 40,000/h) + 60m OT at 1.5x => base 160,000 + OT 60,000
  const perShiftRateCfg = {
    id: 'u_ot_1',
    userId: 'u_ot_1',
    userName: 'NV Tăng Ca',
    storeId: 'str_quan_1',
    shiftRates: [{ slotIndex: 1, shiftCatalogId: 'cat_1', shiftName: 'Ca Sáng', unitType: 'per_shift' as const, amount: 160_000 }],
    hourlyRateVnd: 0,
    note: '',
    updatedByUserId: 'mgr_1',
    updatedByUid: 'uid_mgr_1',
    updatedByName: 'QL',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };
  const perShiftRes = calculateShiftEstimatedPay({
    shift: baseShift,
    attendance: attWith1hExtra,
    rateConfig: perShiftRateCfg,
    approvedOvertime: makeApprovedOt(1.5),
  });
  assert.equal(perShiftRes.accruedToNowPayVnd, 160_000);
  assert.equal(perShiftRes.overtimePayVnd, 60_000);

  // 4b. per_hour (30,000 VND/h, 4h official + 1h extra = 5h raw):
  // Base pay MUST be clamped strictly to 4h (120,000), NEVER 5h (150,000), + 1h OT at 2x (60,000) or 3x (90,000)
  const perHourRateCfg = {
    ...perShiftRateCfg,
    shiftRates: [{ slotIndex: 1, shiftCatalogId: 'cat_1', shiftName: 'Ca Sáng', unitType: 'per_hour' as const, amount: 30_000 }],
    hourlyRateVnd: 30_000,
  };
  const perHour2x = calculateShiftEstimatedPay({
    shift: baseShift,
    attendance: attWith1hExtra,
    rateConfig: perHourRateCfg,
    approvedOvertime: makeApprovedOt(2),
  });
  assert.equal(perHour2x.accruedToNowPayVnd, 120_000, 'per_hour base pay must clamp to official 4h window to prevent double-counting OT');
  assert.equal(perHour2x.overtimePayVnd, 60_000);

  const perHour3x = calculateShiftEstimatedPay({
    shift: baseShift,
    attendance: attWith1hExtra,
    rateConfig: perHourRateCfg,
    approvedOvertime: makeApprovedOt(3),
  });
  assert.equal(perHour3x.accruedToNowPayVnd, 120_000);
  assert.equal(perHour3x.overtimePayVnd, 90_000);

  // 5. Strict dd/mm/yyyy & 24h utilities and HRM module rename
  assert.equal(formatDateDMY('2026-04-09'), '09/04/2026');
  assert.equal(formatMonthMY('2026-04'), '04/2026');
  assert.equal(parseDateDMYToYMD('09/04/2026'), '2026-04-09');
  assert.equal(parseDateDMYToYMD('31/02/2026'), null);
  assert.equal(normalizeTime24hInput('8:5'), '08:05');
  assert.equal(normalizeTime24hInput('23:59'), '23:59');
  assert.equal(normalizeTime24hInput('25:00'), null);
  assert.equal(formatTime24h(localTs('2026-04-09', '17:05')), '17:05');
  assert.equal(formatDateTime24h(localTs('2026-04-09', '17:05')), '09/04/2026 17:05');

  const hrmModule = APP_MODULES.find((m) => m.id === 'takeaway');
  assert.equal(hrmModule?.label, 'HRM');

  // 6. Zero native <input type="date|time|month"> across src/components
  const compDir = path.resolve(process.cwd(), 'src/components');
  const compFiles = fs.readdirSync(compDir).filter((f) => f.endsWith('.tsx'));
  const nativeDateInputViolations: string[] = [];
  for (const file of compFiles) {
    const content = fs.readFileSync(path.join(compDir, file), 'utf8');
    if (/type=["'](date|time|month)["']/.test(content)) {
      nativeDateInputViolations.push(file);
    }
  }
  assert.deepEqual(nativeDateInputViolations, [], 'All date/time/month inputs must use strict dd/mm/yyyy & 24h components');
});

test('Wave 1 Anti-Fraud Attendance: QR payload, selfie validator, and evaluateAttendanceVerification matrix', () => {
  const token = generateQrToken('Q01');
  assert.ok(token.startsWith('Q01-'), `expected token prefix Q01-, got ${token}`);
  assert.ok(token.length >= 10 && token.length <= 48);

  const payload = buildLocationQrPayload('kiosk_q1', token);
  assert.equal(payload, `HCNQR1:kiosk_q1:${token}`);

  const parsedFull = parseLocationQrPayload(payload);
  assert.deepEqual(parsedFull, { kioskId: 'kiosk_q1', qrToken: token });

  const parsedShort = parseLocationQrPayload(`  ${token.toLowerCase()}  `);
  assert.deepEqual(parsedShort, { kioskId: null, qrToken: token });

  const validJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/';
  const validWebp = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ';
  assert.equal(isValidSelfiePhotoDataUrl(''), true);
  assert.equal(isValidSelfiePhotoDataUrl(validJpeg), true);
  assert.equal(isValidSelfiePhotoDataUrl(validWebp), true);
  assert.equal(isValidSelfiePhotoDataUrl('data:text/html;base64,PHNjcmlwdD4='), false);
  assert.equal(isValidSelfiePhotoDataUrl(`data:image/jpeg;base64,${'A'.repeat(125_000)}`), false);

  // 1. Valid QR + inside GPS -> qr_gps, no selfie needed
  const okQrGps = evaluateAttendanceVerification({
    expectedKioskId: 'kiosk_q1',
    expectedQrToken: token,
    requireQrCheckIn: true,
    scannedQrRaw: payload,
    gpsWarning: false,
  });
  assert.equal(okQrGps.valid, true);
  assert.equal(okQrGps.qrMatched, true);
  assert.equal(okQrGps.needsSelfie, false);
  assert.equal(okQrGps.verificationMethod, 'qr_gps');
  assert.equal(attendanceVerificationLabel(okQrGps.verificationMethod), 'QR + GPS chuẩn');

  // 2. QR required but wrong kiosk payload -> rejected
  const wrongKioskQr = evaluateAttendanceVerification({
    expectedKioskId: 'kiosk_q1',
    expectedQrToken: token,
    requireQrCheckIn: true,
    scannedQrRaw: `HCNQR1:kiosk_other:${token}`,
    gpsWarning: false,
  });
  assert.equal(wrongKioskQr.valid, false);
  assert.equal(wrongKioskQr.qrMatched, false);

  // 3. Outside GPS without selfie -> rejected
  const missingSelfie = evaluateAttendanceVerification({
    expectedKioskId: 'kiosk_q1',
    expectedQrToken: token,
    requireQrCheckIn: true,
    scannedQrRaw: payload,
    gpsWarning: true,
    note: 'GPS bị trôi trong tòa nhà',
  });
  assert.equal(missingSelfie.valid, false);
  assert.equal(missingSelfie.needsSelfie, true);

  // 4. Outside GPS with valid selfie but note too short (< 3 chars) -> rejected
  const shortNote = evaluateAttendanceVerification({
    expectedKioskId: 'kiosk_q1',
    expectedQrToken: token,
    requireQrCheckIn: true,
    scannedQrRaw: payload,
    gpsWarning: true,
    photoDataUrl: validJpeg,
    note: 'ok',
  });
  assert.equal(shortNote.valid, false);

  // 5. Outside GPS with valid QR + valid selfie + reason -> qr_selfie
  const okQrSelfie = evaluateAttendanceVerification({
    expectedKioskId: 'kiosk_q1',
    expectedQrToken: token,
    requireQrCheckIn: true,
    scannedQrRaw: payload,
    gpsWarning: true,
    photoDataUrl: validJpeg,
    note: 'GPS trôi trong hầm',
  });
  assert.equal(okQrSelfie.valid, true);
  assert.equal(okQrSelfie.verificationMethod, 'qr_selfie');

  // 6. Outside GPS with manual QR fallback + valid selfie + reason -> gps_selfie
  const okGpsSelfie = evaluateAttendanceVerification({
    expectedKioskId: 'kiosk_q1',
    expectedQrToken: token,
    requireQrCheckIn: true,
    gpsWarning: true,
    photoDataUrl: validWebp,
    note: 'Mã QR tại quầy bị mờ',
    manualFallback: true,
  });
  assert.equal(okGpsSelfie.valid, true);
  assert.equal(okGpsSelfie.verificationMethod, 'gps_selfie');

  // 7. Inside GPS with manual fallback + reason -> manual_fallback
  const okManual = evaluateAttendanceVerification({
    expectedKioskId: 'kiosk_q1',
    expectedQrToken: token,
    requireQrCheckIn: true,
    gpsWarning: false,
    note: 'Camera hỏng nhẹ',
    manualFallback: true,
  });
  assert.equal(okManual.valid, true);
  assert.equal(okManual.verificationMethod, 'manual_fallback');
});

test('Wave 1 Weekly Shift Availability & Understaffed Alerts: minStaff clamp, deficit detection, ranking, and week cloning', () => {
  // 1. minStaff sanitization on shift templates (defaults to 1, clamps 1..50)
  const sanitizedTpls = sanitizeShiftTemplates([
    { id: 'tpl_a', name: 'Ca Sáng', startTime: '06:00', endTime: '14:00', minStaff: 3 },
    { id: 'tpl_b', name: 'Ca Chiều', startTime: '14:00', endTime: '22:00', minStaff: 99 },
    { id: 'tpl_c', name: 'Ca Tối', startTime: '18:00', endTime: '22:00' },
  ]);
  assert.equal(sanitizedTpls[0].minStaff, 3);
  assert.equal(sanitizedTpls[1].minStaff, 50);
  assert.equal(sanitizedTpls[2].minStaff, 1);

  // 2. Week helpers + contextual header title for tk_availability
  assert.equal(getMondayOfWeekYMD('2026-12-16'), '2026-12-14'); // Wed -> Mon
  assert.equal(getMondayOfWeekYMD('2026-12-20'), '2026-12-14'); // Sun -> Mon
  assert.equal(getWeekDatesFromMonday('2026-12-16').length, 7);
  assert.equal(buildWeekRangeLabelDMY('2026-12-14'), '14/12/2026 – 20/12/2026');
  assert.equal(
    getContextualHeaderTitle({
      hubMode: 'workspace',
      activeWorkspace: 'takeaway',
      openingTab: 'schedule',
      takeawayTab: 'tk_availability',
    }),
    'Lịch rảnh theo ca'
  );

  // 3. computeUnderstaffedShifts across Quán (unit_<storeId>) and Quầy Takeaway
  const locShop = {
    id: 'unit_str_1',
    storeId: 'str_1',
    locationKind: 'shop' as const,
    code: 'Q-01',
    name: 'Quán HCN Q1',
    address: 'Q1',
    lat: 10.77,
    lng: 106.7,
    radiusMeters: 150,
    mapsUrl: '',
    checkInNotice: '',
    shiftTemplates: [
      { id: 'tpl_morning', name: 'Ca Sáng', startTime: '06:00', endTime: '14:00', earlyCheckInMinutes: 15, lateGraceMinutes: 10, minStaff: 2 },
    ],
    isActive: true,
    createdBy: 'admin',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  };
  const locInactive = { ...locShop, id: 'kiosk_off', code: 'OFF', isActive: false };

  const scheduledShifts = [
    {
      id: 'sh_1',
      kioskId: 'unit_str_1',
      userId: 'u_1',
      workDate: '2026-12-14',
      shiftTemplateId: 'tpl_morning',
      shiftName: 'Ca Sáng',
      startTime: '06:00',
      endTime: '14:00',
      earlyCheckInMinutes: 15,
      lateGraceMinutes: 10,
      status: 'scheduled' as const,
      notes: '',
      createdBy: 'mgr',
      createdAt: '2026-12-10T00:00:00Z',
      updatedAt: '2026-12-10T00:00:00Z',
    },
    {
      id: 'sh_2',
      kioskId: 'unit_str_1',
      userId: 'u_2',
      workDate: '2026-12-14',
      shiftTemplateId: 'tpl_morning',
      shiftName: 'Ca Sáng',
      startTime: '06:00',
      endTime: '14:00',
      earlyCheckInMinutes: 15,
      lateGraceMinutes: 10,
      status: 'scheduled' as const,
      notes: '',
      createdBy: 'mgr',
      createdAt: '2026-12-10T00:00:00Z',
      updatedAt: '2026-12-10T00:00:00Z',
    },
    {
      id: 'sh_3',
      kioskId: 'unit_str_1',
      userId: 'u_1',
      workDate: '2026-12-15',
      shiftTemplateId: 'tpl_morning',
      shiftName: 'Ca Sáng',
      startTime: '06:00',
      endTime: '14:00',
      earlyCheckInMinutes: 15,
      lateGraceMinutes: 10,
      status: 'scheduled' as const,
      notes: '',
      createdBy: 'mgr',
      createdAt: '2026-12-10T00:00:00Z',
      updatedAt: '2026-12-10T00:00:00Z',
    },
  ];

  const alerts = computeUnderstaffedShifts({
    locations: [locShop, locInactive],
    shifts: scheduledShifts,
    startDateYMD: '2026-12-14',
    daysCount: 2,
  });
  // Day 14 has 2/2 (full), Day 15 has 1/2 (deficit 1), inactive kiosk skipped
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].workDate, '2026-12-15');
  assert.equal(alerts[0].assignedCount, 1);
  assert.equal(alerts[0].minStaff, 2);
  assert.equal(alerts[0].deficitCount, 1);

  // 4. Availability doc ID, slot sanitization, candidate ranking & cloning
  const docId = buildShiftAvailabilityDocId('u_1', 'unit_str_1', '2026-12-14');
  assert.ok(docId.includes('u_1') && docId.includes('2026-12-14'));

  const cleanSlots = sanitizeShiftAvailabilitySlots([
    { workDate: '2026-12-15', shiftTemplateId: 'tpl_morning', shiftName: 'Ca Sáng', status: 'preferred', note: 'Muốn làm sáng' },
    { workDate: '2026-12-15', shiftTemplateId: 'tpl_morning', shiftName: 'Ca Sáng', status: 'available' }, // duplicate date+tpl ignored
    { workDate: 'invalid', shiftTemplateId: 'tpl_morning', shiftName: 'Ca Sáng', status: 'available' }, // invalid date ignored
  ]);
  assert.equal(cleanSlots.length, 1);
  assert.equal(cleanSlots[0].status, 'preferred');

  const uPref = makeUser('u_pref', 'An Ưu Tiên');
  const uAvail = makeUser('u_avail', 'Bình Rảnh');
  const uNone = makeUser('u_none', 'Chi Chưa ĐK');
  const uOff = makeUser('u_off', 'Dũng Báo Nghỉ');

  const availDocs = [
    {
      id: 'a_pref',
      userId: 'u_pref',
      userUid: 'uid_pref',
      kioskId: 'unit_str_1',
      storeId: 'str_1',
      weekStartYMD: '2026-12-14',
      slots: cleanSlots,
      updatedByUserId: 'u_pref',
      createdAt: '2026-12-10T00:00:00Z',
      updatedAt: '2026-12-10T00:00:00Z',
    },
    {
      id: 'a_avail',
      userId: 'u_avail',
      userUid: 'uid_avail',
      kioskId: 'unit_str_1',
      storeId: 'str_1',
      weekStartYMD: '2026-12-14',
      slots: [
        { workDate: '2026-12-15', shiftTemplateId: 'tpl_morning', shiftName: 'Ca Sáng', status: 'available' as const },
      ],
      updatedByUserId: 'u_avail',
      createdAt: '2026-12-10T00:00:00Z',
      updatedAt: '2026-12-10T00:00:00Z',
    },
  ];

  const ranked = rankStaffByShiftAvailability({
    candidates: [uOff, uNone, uAvail, uPref],
    availabilities: availDocs,
    kioskId: 'unit_str_1',
    workDates: ['2026-12-15'],
    shiftTemplateId: 'tpl_morning',
    dayOffUserIds: new Set(['u_off']),
  });
  assert.deepEqual(
    ranked.map((r) => ({ id: r.user.id, tier: r.tier })),
    [
      { id: 'u_pref', tier: 'preferred' },
      { id: 'u_avail', tier: 'available' },
      { id: 'u_none', tier: 'none' },
      { id: 'u_off', tier: 'day_off' },
    ]
  );

  // 5. Clone previous week slots +7 days
  const cloned = clonePreviousWeekAvailabilitySlots({
    previousSlots: cleanSlots,
    targetWeekStartYMD: '2026-12-21',
    validTemplateIds: new Set(['tpl_morning']),
  });
  assert.equal(cloned.length, 1);
  assert.equal(cloned[0].workDate, '2026-12-22');
  assert.equal(cloned[0].status, 'preferred');
  assert.equal(cloned[0].note, 'Muốn làm sáng');
});

test('Demo Auth helpers: username/password validation, scrypt hash, expiry & HMAC token signing', () => {
  assert.equal(normalizeDemoUsername('  Demo.Guest_01 '), 'demo.guest_01');
  assert.equal(isValidDemoUsername('demo.guest_01'), true);
  assert.equal(isValidDemoUsername('ab'), false);
  assert.equal(isValidDemoUsername('demo guest!'), false);

  assert.equal(validateDemoPassword('12345'), null);
  assert.equal(validateDemoPassword('Demo@2026'), 'Demo@2026');

  const hash = hashDemoPassword('Demo@2026');
  assert.ok(hash.startsWith('scrypt$'));
  assert.equal(verifyDemoPassword('Demo@2026', hash), true);
  assert.equal(verifyDemoPassword('WrongPass', hash), false);
  assert.equal(verifyDemoPassword('', hash), false);

  assert.equal(isDemoAccountExpired('', '2026-12-18'), false);
  assert.equal(isDemoAccountExpired('2026-12-20', '2026-12-18'), false);
  assert.equal(isDemoAccountExpired('2026-12-18', '2026-12-18'), false);
  assert.equal(isDemoAccountExpired('2026-12-17', '2026-12-18'), true);

  const secret = 'test-demo-secret-key-32bytes-minimum';
  const now = 1_700_000_000_000;
  const { token, claims } = signDemoToken(
    {
      accountId: 'demo_acc_1',
      username: 'khach.vip',
      displayName: 'Khách VIP',
    },
    secret,
    now,
    60_000
  );
  assert.ok(token.startsWith('demo.'));
  assert.equal(claims.username, 'khach.vip');

  const verified = verifyDemoToken(token, secret, now + 30_000);
  assert.ok(verified);
  assert.equal(verified?.accountId, 'demo_acc_1');
  assert.equal(verified?.displayName, 'Khách VIP');

  // Tampered or expired tokens are rejected
  assert.equal(verifyDemoToken(token, secret, now + 61_000), null);
  assert.equal(verifyDemoToken(token + '00', secret, now + 10_000), null);
  assert.equal(verifyDemoToken(token, 'wrong-secret', now + 10_000), null);
});

test('Demo Sandbox Dataset: all 6 roles, capabilities, QR token, shifts & strict Firebase isolation', () => {
  const sandbox = createInitialDemoSandboxState({
    username: 'demo.khach',
    displayName: 'Khách Review',
  });

  assert.equal(sandbox.username, 'demo.khach');
  assert.ok(sandbox.stores.length >= 3);
  assert.ok(sandbox.takeawayKiosks.length >= 2);
  assert.ok(sandbox.takeawayKiosks.some((k) => Boolean(k.qrToken)));
  assert.ok(sandbox.kioskShifts.length >= 3);
  assert.ok(sandbox.shiftAvailabilities.length >= 1);
  assert.ok(sandbox.openings.length >= 1);
  assert.ok(sandbox.salaryAdvanceRequests.length >= 1);
  assert.ok(sandbox.attendanceAdjustmentRequests.length >= 1);
  assert.ok(sandbox.overtimeRequests.length >= 1);
  assert.ok(sandbox.officialPayslips.length >= 1);

  for (const role of DEMO_ORDERED_ROLES) {
    const actorId = getDemoActorIdForRole(role);
    const actor = sandbox.users.find((u) => u.id === actorId);
    assert.ok(actor, `Missing demo actor for role ${role}`);
    assert.equal(actor.role, role);
    assert.ok(actor.linkedUid?.startsWith('demo_uid_'));
    const caps = buildDemoSessionCapabilitiesForUser(actor, sandbox.takeawayKiosks);
    assert.equal(caps.role, role);
    assert.equal(caps.isActive, true);
    assert.equal(caps.canAccessConfigTab, role !== 'staff');
    assert.equal(caps.canManageUsers, role === 'admin');
  }

  // Verify Demo sandbox hook imports zero Firebase runtime modules
  const demoHookSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/hooks/useDemoSandboxSync.ts'),
    'utf8'
  );
  assert.equal(/from ['"]firebase\//.test(demoHookSrc), false);
  assert.equal(/lib\/firebase/.test(demoHookSrc), false);

  // Verify Firestore rules grant Admin bypass on real-mode adjustment/advance/availability creates
  const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.match(rulesSrc, /match \/attendanceAdjustmentRequests\/\{reqId\}[\s\S]*isAdmin\(\)\s*\|\|/);
  assert.match(rulesSrc, /match \/salaryAdvanceRequests\/\{reqId\}[\s\S]*isAdmin\(\)\s*\|\|/);
  assert.match(rulesSrc, /match \/shiftAvailabilities\/\{availId\}[\s\S]*isAdmin\(\)\s*\|\|/);
});

test('Quản lý Quán (shop_manager) with Xem Danh mục: read-only takeawayKiosks access, non-blocking sync errors & ErrorBoundary logout', () => {
  // 1. firestore.rules: memberCanViewCatalogs() grants get/list ONLY (never create/update/delete) on takeawayKiosks
  const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.match(
    rulesSrc,
    /function memberCanViewCatalogs\(\)\s*\{[\s\S]*isActiveMember\(\)[\s\S]*canViewCatalogs == true/
  );
  const kioskMatch = rulesSrc.match(
    /match \/takeawayKiosks\/\{kioskId\}\s*\{([\s\S]*?)\n\s*match \/kioskShifts\//
  );
  assert.ok(kioskMatch, 'Expected match /takeawayKiosks/{kioskId} block in firestore.rules');
  const kioskRulesBody = kioskMatch[1];
  assert.match(kioskRulesBody, /allow get:[\s\S]*memberCanViewCatalogs\(\)/);
  assert.match(kioskRulesBody, /allow list:[\s\S]*memberCanViewCatalogs\(\)/);
  const writeRulesSlice = kioskRulesBody.slice(kioskRulesBody.indexOf('allow create:'));
  assert.equal(
    writeRulesSlice.includes('memberCanViewCatalogs'),
    false,
    'takeawayKiosks write rules must never allow memberCanViewCatalogs()'
  );

  // 2. server.ts: shop_manager included in canManageAssignedKiosks in both resolveMemberAccess and /api/auth/session-context
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  const serverMatches = serverSrc.match(/role === 'shop_manager'|accessRole === 'shop_manager'/g) || [];
  assert.ok(
    serverMatches.length >= 2,
    'server.ts must include shop_manager when computing canManageAssignedKiosks'
  );

  // 3. useRealtimeSync.ts: secondary collection onSnapshot errors use reportNonFatalSyncError instead of locking app via setFatalError
  const syncSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/hooks/useRealtimeSync.ts'),
    'utf8'
  );
  assert.equal(syncSrc.includes('reportNonFatalSyncError'), true);
  assert.equal(
    syncSrc.includes("reportNonFatalSyncError(err, OperationType.LIST, 'takeawayKiosks'"),
    true,
    'takeawayKiosks listener must report non-fatal sync warnings instead of blocking the app'
  );
  const fatalCalls = syncSrc.match(/setFatalError\(/g) || [];
  assert.equal(
    fatalCalls.length,
    1,
    `Expected setFatalError to be used only for outer auth bootstrap (found ${fatalCalls.length} occurrences)`
  );

  // 4. ErrorBoundary.tsx & main.tsx: app-level ErrorBoundary exposes emergency Đăng xuất button
  const ebSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ErrorBoundary.tsx'),
    'utf8'
  );
  assert.equal(ebSrc.includes('onLogout?:'), true);
  assert.equal(ebSrc.includes('Đăng xuất'), true);
  assert.equal(ebSrc.includes('isAppLevel && this.props.onLogout'), true);

  const mainSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/main.tsx'), 'utf8');
  assert.equal(mainSrc.includes('onLogout={handleEmergencyLogout}'), true);
});
