import type { jsPDF as JsPDFInstance } from 'jspdf';
import type {
  Assignment,
  KioskAttendance,
  OfficialPayslip,
  OpeningEvent,
  ScheduleConflict,
  TakeawayKiosk,
  TakeawayStore,
  UserProfile,
  WorkSession,
} from '../shared/types';
import { payslipAckStatusLabel } from '../lib/firestoreValidation';
import {
  confirmationLabel,
  formatDateRunsSummary,
  formatDateTime24h,
  formatFullDisplayDate,
  formatSessionsList,
  formatYMD,
  getGoogleMapsOpenUrl,
  getOpeningEffectiveDates,
  roleLabel,
  sessionLabel,
} from './scheduleUtils';
import {
  attendanceCheckInStatusLabel,
  attendanceCheckOutStatusLabel,
  formatCurrencyVND,
  formatDurationMinutes,
  formatWorkedDuration,
  summarizeAttendancesForPdfReport,
  type MonthlyPunctualityReport,
  type MonthlyPunctualityStaffRow,
} from './takeawayUtils';
import type { EstimatedPayrollRow, EstimatedPayrollSummary } from './payrollUtils';
import { neutralizeSpreadsheetCell } from '../lib/securityUtils';

export interface ExportMonthlyPunctualityParams {
  report: MonthlyPunctualityReport;
  scopeLabel?: string;
  filterSummary?: string;
}

export interface ExportEstimatedPayrollParams {
  summary: EstimatedPayrollSummary;
  scopeLabel?: string;
  filterSummary?: string;
}

export function buildPayrollExportRowNote(row: EstimatedPayrollRow): string {
  const notes: string[] = [];
  if (row.isCrossStoreCover) {
    notes.push('Ca tăng cường (không cộng phụ cấp đơn vị gốc)');
  }
  if (row.isMultiStoreSharedAdjustments) {
    notes.push('Đa đơn vị (phụ cấp/ứng tính chung tháng)');
  }
  if ((row.anomalyShiftCount ?? 0) > 0) {
    notes.push(`${row.anomalyShiftCount} ca lỗi giờ vào/ra (tạm giữ 0h)`);
  }
  if (!row.hasRateConfigured) {
    notes.push('Chưa cấu hình đơn giá');
  }
  return notes.join('; ');
}

interface ExportReportParams {
  openings: OpeningEvent[];
  assignments: Assignment[];
  users: UserProfile[];
  conflicts: ScheduleConflict[];
  dateWindowLabel: string;
  filterSummary?: string;
}

export interface ExportAttendancePdfParams {
  attendances: KioskAttendance[];
  users: UserProfile[];
  kiosks: TakeawayKiosk[];
  stores?: TakeawayStore[];
  periodLabel: string;
  scopeLabel?: string;
  filterSummary?: string;
}

let cachedRegularFontBase64: string | null = null;
let cachedBoldFontBase64: string | null = null;

async function fetchFontAsBase64(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Không tải được font ${url}`);
  const buffer = await res.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function ensureVietnameseFonts(doc: JsPDFInstance): Promise<boolean> {
  try {
    if (!cachedRegularFontBase64) {
      cachedRegularFontBase64 = await fetchFontAsBase64('/fonts/DejaVuSans.ttf');
    }
    if (!cachedBoldFontBase64) {
      cachedBoldFontBase64 = await fetchFontAsBase64('/fonts/DejaVuSans-Bold.ttf');
    }
    doc.addFileToVFS('DejaVuSans.ttf', cachedRegularFontBase64);
    doc.addFont('DejaVuSans.ttf', 'DejaVuSans', 'normal');
    doc.addFileToVFS('DejaVuSans-Bold.ttf', cachedBoldFontBase64);
    doc.addFont('DejaVuSans-Bold.ttf', 'DejaVuSans', 'bold');
    doc.setFont('DejaVuSans', 'normal');
    return true;
  } catch {
    return false;
  }
}

export function resolvePdfSectionHeadingY(
  lastY: number,
  pageHeight: number,
  options?: { gap?: number; minRequiredHeight?: number; topMargin?: number }
): { needsPageBreak: boolean; headingY: number; tableStartY: number } {
  const gap = options?.gap ?? 10;
  const minRequiredHeight = options?.minRequiredHeight ?? 28;
  const topMargin = options?.topMargin ?? 16;
  const candidateY = lastY + gap;
  if (candidateY + minRequiredHeight > pageHeight) {
    return {
      needsPageBreak: true,
      headingY: topMargin,
      tableStartY: topMargin + 4,
    };
  }
  return {
    needsPageBreak: false,
    headingY: candidateY,
    tableStartY: candidateY + 4,
  };
}

function addPdfPageFooters(doc: JsPDFInstance, fontName: string, footerLabel: string): void {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont(fontName, 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(footerLabel, 14, pageHeight - 7);
    doc.text(`Trang ${i} / ${pageCount}`, pageWidth - 14, pageHeight - 7, { align: 'right' });
  }
}

export function formatLocalExportFileDate(date: Date = new Date()): string {
  return formatYMD(date);
}

function summarizeAssignmentsByDate(list: Assignment[], shortDate = false): string {
  const byDate = new Map<string, WorkSession[]>();
  const sorted = [...list].sort((x, y) => x.workDate.localeCompare(y.workDate));
  for (const item of sorted) {
    const arr = byDate.get(item.workDate) || [];
    arr.push(item.session);
    byDate.set(item.workDate, arr);
  }
  return Array.from(byDate.entries())
    .map(([d, sessions]) => {
      const dateStr = shortDate ? formatFullDisplayDate(d).slice(0, 5) : formatFullDisplayDate(d);
      return `${dateStr} (${formatSessionsList(sessions)})`;
    })
    .join('; ');
}

export async function exportScheduleToExcel({
  openings,
  assignments,
  users,
  conflicts,
  dateWindowLabel,
  filterSummary,
}: ExportReportParams): Promise<void> {
  const excelModule = await import('exceljs');
  const ExcelJS =
    (excelModule as unknown as { default?: typeof excelModule }).default || excelModule;

  const userMap = new Map(users.map((u) => [u.id, u]));
  const openingMap = new Map(openings.map((o) => [o.id, o]));
  const assignmentsByOpening = new Map<string, Assignment[]>();
  const activeAssignmentsByUser = new Map<string, Assignment[]>();
  for (const a of assignments) {
    const byOp = assignmentsByOpening.get(a.openingId);
    if (byOp) byOp.push(a);
    else assignmentsByOpening.set(a.openingId, [a]);

    if (openingMap.get(a.openingId)?.status === 'active') {
      const byUser = activeAssignmentsByUser.get(a.userId);
      if (byUser) byUser.push(a);
      else activeAssignmentsByUser.set(a.userId, [a]);
    }
  }

  const conflictedIds = new Set<string>();
  for (const c of conflicts) {
    conflictedIds.add(c.assignmentAId);
    conflictedIds.add(c.assignmentBId);
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'HCN Staff';
  workbook.created = new Date();

  const generatedAtLabel = formatDateTime24h(new Date());
  const applySheetContextBanner = (
    ws: {
      columnCount: number;
      spliceRows: (start: number, deleteCount: number, ...rows: unknown[][]) => void;
      mergeCells: (top: number, left: number, bottom: number, right: number) => void;
      getRow: (n: number) => {
        height?: number;
        getCell: (col: number) => { font?: Record<string, unknown>; fill?: unknown };
        eachCell?: (fn: (cell: { fill?: unknown; font?: unknown }) => void) => void;
      };
    },
    sheetTitle: string
  ) => {
    const colSpan = Math.max(1, ws.columnCount || 6);
    const metaLines: Array<Array<string | number | boolean>> = [
      [neutralizeSpreadsheetCell(`HCN KHAI TRƯƠNG — ${sheetTitle}`)],
      [neutralizeSpreadsheetCell(`Khung thời gian: ${dateWindowLabel || 'Tất cả'}   |   Xuất lúc: ${generatedAtLabel}`)],
    ];
    if (filterSummary && filterSummary.trim()) {
      metaLines.push([neutralizeSpreadsheetCell(`Bộ lọc áp dụng: ${filterSummary.trim()}`)]);
    }
    metaLines.push(['']);
    ws.spliceRows(1, 0, ...metaLines);
    for (let r = 1; r <= metaLines.length - 1; r++) {
      if (colSpan > 1) ws.mergeCells(r, 1, r, colSpan);
      const cell = ws.getRow(r).getCell(1);
      if (r === 1) {
        cell.font = { bold: true, size: 12, color: { argb: 'FF18181B' } };
      } else if (r === 2) {
        cell.font = { size: 9.5, color: { argb: 'FF475569' } };
      } else {
        cell.font = { italic: true, size: 9, color: { argb: 'FFC2410C' } };
      }
    }
    const headerRowIndex = metaLines.length + 1;
    const headerRow = ws.getRow(headerRowIndex);
    headerRow.eachCell?.((cell) => {
      cell.font = { bold: true, color: { argb: 'FF18181B' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF4F4F5' },
      };
    });
  };

  // Sheet 1: Openings Summary
  const ws1 = workbook.addWorksheet('Lịch khai trương');
  ws1.columns = [
    { header: 'STT', key: 'stt', width: 6 },
    { header: 'Khách hàng', key: 'customerName', width: 22 },
    { header: 'Địa điểm', key: 'locationName', width: 24 },
    { header: 'Địa chỉ chi tiết', key: 'address', width: 36 },
    { header: 'Ngày khai trương', key: 'openingDates', width: 28 },
    { header: 'Số ngày hoạt động', key: 'activeDays', width: 16 },
    { header: 'Trạng thái', key: 'status', width: 16 },
    { header: 'Người phụ trách (PIC)', key: 'picName', width: 24 },
    { header: 'Nhân sự phân công', key: 'staffNames', width: 34 },
    { header: 'Link Google Maps', key: 'mapsUrl', width: 38 },
    { header: 'Ghi chú', key: 'notes', width: 36 },
  ];

  if (openings.length === 0) {
    ws1.addRow({ customerName: 'Chưa có dữ liệu lịch khai trương' });
  } else {
    openings.forEach((op, index) => {
      const opAsgs = assignmentsByOpening.get(op.id) || [];
      const uniqueUsers = Array.from(new Set(opAsgs.map((a) => a.userId)))
        .map((uid) => userMap.get(uid)?.internalName || uid)
        .join(', ');
      const effectiveDates = getOpeningEffectiveDates(op, opAsgs);
      const uniqueDays = new Set(opAsgs.map((a) => a.workDate)).size;

      ws1.addRow({
        stt: index + 1,
        customerName: neutralizeSpreadsheetCell(op.customerName),
        locationName: neutralizeSpreadsheetCell(op.locationName),
        address: neutralizeSpreadsheetCell(op.address || 'Chưa cập nhật địa chỉ'),
        openingDates: formatDateRunsSummary(effectiveDates, true),
        activeDays: uniqueDays,
        status: op.status === 'active' ? 'Đang hoạt động' : 'Đã hủy',
        picName: neutralizeSpreadsheetCell(op.picName || ''),
        staffNames: neutralizeSpreadsheetCell(uniqueUsers || 'Chưa phân công'),
        mapsUrl: neutralizeSpreadsheetCell(getGoogleMapsOpenUrl(op) || '-'),
        notes: neutralizeSpreadsheetCell(op.notes || ''),
      });
    });
  }
  applySheetContextBanner(ws1, 'LỊCH KHAI TRƯƠNG');

  // Sheet 2: Per-person at each location breakdown
  const personLocationMap = new Map<string, Assignment[]>();
  for (const a of assignments) {
    const op = openingMap.get(a.openingId);
    if (!op) continue;
    const key = `${a.userId}|${a.openingId}`;
    const arr = personLocationMap.get(key) || [];
    arr.push(a);
    personLocationMap.set(key, arr);
  }

  const ws2 = workbook.addWorksheet('Phân bổ nhân sự');
  ws2.columns = [
    { header: 'STT', key: 'stt', width: 6 },
    { header: 'Nhân sự', key: 'staffName', width: 22 },
    { header: 'Khách hàng', key: 'customerName', width: 22 },
    { header: 'Địa điểm', key: 'locationName', width: 24 },
    { header: 'Trạng thái lịch', key: 'openingStatus', width: 14 },
    { header: 'Số ngày tại địa điểm', key: 'dayCount', width: 18 },
    { header: 'Chi tiết ngày & buổi', key: 'detailText', width: 46 },
    { header: 'Xác nhận', key: 'confirmation', width: 15 },
    { header: 'Ghi chú báo bận', key: 'busyNotes', width: 24 },
    { header: 'Cảnh báo trùng', key: 'conflict', width: 16 },
  ];

  let rowIdx = 1;
  for (const [key, list] of personLocationMap.entries()) {
    const [uid, oid] = key.split('|');
    const user = userMap.get(uid);
    const op = openingMap.get(oid);
    if (!user || !op) continue;
    const dayCount = new Set(list.map((s) => s.workDate)).size;
    const detailText = summarizeAssignmentsByDate(list, false);
    const hasBusy = list.some((s) => s.confirmationStatus === 'busy');
    const allConfirmed = list.every((s) => s.confirmationStatus === 'confirmed');
    const statusText = hasBusy ? 'Có báo bận' : allConfirmed ? 'Đã xác nhận' : 'Chờ xác nhận';
    const busyNotes = Array.from(new Set(list.map((s) => s.busyNote).filter(Boolean))).join('; ');
    const hasConflict = list.some((s) => conflictedIds.has(s.id));

    ws2.addRow({
      stt: rowIdx++,
      staffName: neutralizeSpreadsheetCell(user.internalName),
      customerName: neutralizeSpreadsheetCell(op.customerName),
      locationName: neutralizeSpreadsheetCell(op.locationName),
      openingStatus: op.status === 'active' ? 'Hoạt động' : 'Đã hủy',
      dayCount,
      detailText,
      confirmation: statusText,
      busyNotes: neutralizeSpreadsheetCell(busyNotes),
      conflict: hasConflict ? 'CÓ TRÙNG LỊCH' : 'Không',
    });
  }
  if (rowIdx === 1) {
    ws2.addRow({ staffName: 'Chưa có phân công nhân sự' });
  }
  applySheetContextBanner(ws2, 'PHÂN BỔ NHÂN SỰ');

  // Sheet 3: Staff total day summary
  const conflictCountByUser = new Map<string, number>();
  for (const c of conflicts) {
    conflictCountByUser.set(c.userId, (conflictCountByUser.get(c.userId) || 0) + 1);
  }

  const activeUsers = users.filter((u) => u.isActive);
  const ws3 = workbook.addWorksheet('Tổng hợp ngày công');
  ws3.columns = [
    { header: 'STT', key: 'stt', width: 6 },
    { header: 'Nhân sự', key: 'staffName', width: 22 },
    { header: 'Tên đăng nhập', key: 'username', width: 16 },
    { header: 'Bộ phận', key: 'department', width: 18 },
    { header: 'Tổng ngày công', key: 'totalDays', width: 15 },
    { header: 'Số địa điểm', key: 'totalSites', width: 14 },
    { header: 'Buổi đã xác nhận', key: 'confirmedSlots', width: 16 },
    { header: 'Buổi chờ xác nhận', key: 'pendingSlots', width: 16 },
    { header: 'Buổi báo bận', key: 'busySlots', width: 14 },
    { header: 'Cảnh báo trùng', key: 'conflictCount', width: 14 },
  ];

  if (activeUsers.length === 0) {
    ws3.addRow({ staffName: 'Chưa có dữ liệu nhân sự' });
  } else {
    activeUsers.forEach((u, idx) => {
      const activeAsgs = activeAssignmentsByUser.get(u.id) || [];
      const totalDays = new Set(activeAsgs.map((a) => a.workDate)).size;
      const totalSites = new Set(activeAsgs.map((a) => a.openingId)).size;
      let confirmedSlots = 0;
      let pendingSlots = 0;
      let busySlots = 0;
      for (const a of activeAsgs) {
        if (a.confirmationStatus === 'confirmed') confirmedSlots++;
        else if (a.confirmationStatus === 'pending') pendingSlots++;
        else if (a.confirmationStatus === 'busy') busySlots++;
      }

      ws3.addRow({
        stt: idx + 1,
        staffName: neutralizeSpreadsheetCell(u.internalName),
        username: neutralizeSpreadsheetCell(u.username),
        department: neutralizeSpreadsheetCell(u.department || '-'),
        totalDays,
        totalSites,
        confirmedSlots,
        pendingSlots,
        busySlots,
        conflictCount: conflictCountByUser.get(u.id) || 0,
      });
    });
  }
  applySheetContextBanner(ws3, 'TỔNG HỢP NGÀY CÔNG');

  const safeStamp = formatLocalExportFileDate();
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `BaoCao_KhaiTruong_${safeStamp}.xlsx`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function exportScheduleToPdf({
  openings,
  assignments,
  users,
  conflicts,
  dateWindowLabel,
  filterSummary,
}: ExportReportParams): Promise<void> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const hasUnicodeFont = await ensureVietnameseFonts(doc);
  const fontName = hasUnicodeFont ? 'DejaVuSans' : 'helvetica';

  const userMap = new Map(users.map((u) => [u.id, u]));
  const openingMap = new Map(openings.map((o) => [o.id, o]));
  const assignmentsByOpening = new Map<string, Assignment[]>();
  for (const a of assignments) {
    const arr = assignmentsByOpening.get(a.openingId);
    if (arr) arr.push(a);
    else assignmentsByOpening.set(a.openingId, [a]);
  }

  // Header
  doc.setFont(fontName, 'bold');
  doc.setFontSize(15);
  doc.setTextColor(24, 24, 27);
  doc.text('HCN KHAI TRƯƠNG — BÁO CÁO ĐIỀU PHỐI NHÂN SỰ', 14, 16);

  doc.setFont(fontName, 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  const generatedAt = formatDateTime24h(new Date());
  doc.text(`Khung thời gian: ${dateWindowLabel}   |   Xuất lúc: ${generatedAt}`, 14, 22);

  const activeOpeningsCount = openings.filter((o) => o.status === 'active').length;
  const activePersonnelCount = new Set(
    assignments.filter((a) => openingMap.get(a.openingId)?.status === 'active').map((a) => a.userId)
  ).size;
  doc.text(
    `Sự kiện đang hoạt động: ${activeOpeningsCount}   |   Nhân sự tham gia: ${activePersonnelCount}   |   Cảnh báo trùng lịch: ${conflicts.length}`,
    14,
    27
  );

  let firstTableStartY = 32;
  if (filterSummary && filterSummary.trim()) {
    doc.setFontSize(8.5);
    doc.setTextColor(194, 65, 12);
    doc.text(`Bộ lọc áp dụng: ${filterSummary.trim()}`, 14, firstTableStartY);
    firstTableStartY += 4.5;
  }
  if (!hasUnicodeFont) {
    doc.setFontSize(8);
    doc.setTextColor(185, 28, 28);
    doc.text('Luu y: Khong tai duoc phong chu tieng Viet (vui long ket noi mang va xuat lai).', 14, firstTableStartY);
    firstTableStartY += 4.5;
  }

  // Table 1: Openings
  const openingBody = openings.map((op, i) => {
    const opAsgs = assignmentsByOpening.get(op.id) || [];
    const effectiveDates = getOpeningEffectiveDates(op, opAsgs);
    const staffNames = Array.from(new Set(opAsgs.map((a) => userMap.get(a.userId)?.internalName || a.userId))).join(', ');
    return [
      String(i + 1),
      op.customerName,
      `${op.locationName}\n${op.address || 'Chưa cập nhật địa chỉ'}`,
      formatDateRunsSummary(effectiveDates, true),
      op.status === 'active' ? 'Hoạt động' : 'Đã hủy',
      staffNames || 'Chưa phân công',
      op.notes || '-',
    ];
  });

  autoTable(doc, {
    startY: firstTableStartY,
    head: [['STT', 'Khách hàng', 'Địa điểm & Địa chỉ', 'Ngày khai trương', 'Trạng thái', 'Nhân sự phân công', 'Ghi chú']],
    body: openingBody.length ? openingBody : [['-', 'Chưa có lịch khai trương', '', '', '', '', '']],
    styles: {
      font: fontName,
      fontSize: 8.5,
      cellPadding: 2.5,
      textColor: [24, 24, 27],
      overflow: 'linebreak',
    },
    headStyles: {
      font: fontName,
      fontStyle: 'bold',
      fillColor: [24, 24, 27],
      textColor: [255, 255, 255],
    },
    alternateRowStyles: { fillColor: [250, 250, 250] },
    columnStyles: {
      0: { cellWidth: 11, halign: 'center' },
      1: { cellWidth: 34 },
      2: { cellWidth: 60 },
      3: { cellWidth: 40 },
      4: { cellWidth: 22 },
      5: { cellWidth: 52 },
      6: { cellWidth: 50 },
    },
  });

  // Table 2: Per-person allocation & total days at each location
  const personLocationMap = new Map<string, Assignment[]>();
  for (const a of assignments) {
    const op = openingMap.get(a.openingId);
    if (!op || op.status !== 'active') continue;
    const key = `${a.userId}|${a.openingId}`;
    const arr = personLocationMap.get(key) || [];
    arr.push(a);
    personLocationMap.set(key, arr);
  }

  const allocBody: string[][] = [];
  let idx = 1;
  for (const [key, list] of personLocationMap.entries()) {
    const [uid, oid] = key.split('|');
    const u = userMap.get(uid);
    const op = openingMap.get(oid);
    if (!u || !op) continue;
    const daysCount = new Set(list.map((s) => s.workDate)).size;
    const daysDetail = summarizeAssignmentsByDate(list, true);
    const hasBusy = list.some((s) => s.confirmationStatus === 'busy');
    const allConf = list.every((s) => s.confirmationStatus === 'confirmed');

    allocBody.push([
      String(idx++),
      u.internalName,
      `${op.customerName} · ${op.locationName}`,
      `${daysCount} ngày`,
      daysDetail,
      confirmationLabel(hasBusy ? 'busy' : allConf ? 'confirmed' : 'pending'),
    ]);
  }

  const pageHeight = doc.internal.pageSize.getHeight();
  const lastY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 90;
  const allocSection = resolvePdfSectionHeadingY(lastY, pageHeight);
  if (allocSection.needsPageBreak) {
    doc.addPage();
  }

  doc.setFont(fontName, 'bold');
  doc.setFontSize(11);
  doc.setTextColor(24, 24, 27);
  doc.text('CHI TIẾT PHÂN BỔ THEO NHÂN SỰ & SỐ NGÀY TẠI ĐỊA ĐIỂM', 14, allocSection.headingY);

  autoTable(doc, {
    startY: allocSection.tableStartY,
    margin: { bottom: 14 },
    head: [['STT', 'Nhân sự', 'Khách hàng / Địa điểm', 'Số ngày', 'Chi tiết ngày & buổi', 'Xác nhận']],
    body: allocBody.length ? allocBody : [['-', 'Chưa có dữ liệu phân công', '', '', '', '']],
    styles: {
      font: fontName,
      fontSize: 8.5,
      cellPadding: 2.5,
      textColor: [24, 24, 27],
    },
    headStyles: {
      font: fontName,
      fontStyle: 'bold',
      fillColor: [234, 88, 12],
      textColor: [255, 255, 255],
    },
    alternateRowStyles: { fillColor: [250, 250, 250] },
    columnStyles: {
      0: { cellWidth: 11, halign: 'center' },
      1: { cellWidth: 44 },
      2: { cellWidth: 70 },
      3: { cellWidth: 20, halign: 'center' },
      4: { cellWidth: 94 },
      5: { cellWidth: 30 },
    },
  });

  if (conflicts.length > 0) {
    const afterY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 140;
    const conflictSection = resolvePdfSectionHeadingY(afterY, pageHeight);
    if (conflictSection.needsPageBreak) {
      doc.addPage();
    }
    doc.setFont(fontName, 'bold');
    doc.setFontSize(11);
    doc.setTextColor(185, 28, 28);
    doc.text('CẢNH BÁO TRÙNG LỊCH NHÂN SỰ', 14, conflictSection.headingY);

    autoTable(doc, {
      startY: conflictSection.tableStartY,
      margin: { bottom: 14 },
      head: [['Nhân sự', 'Ngày', 'Lịch 1', 'Lịch 2']],
      body: conflicts.map((c) => [
        c.userName,
        formatFullDisplayDate(c.workDate),
        `${c.openingAName} (${sessionLabel(c.sessionA)})`,
        `${c.openingBName} (${sessionLabel(c.sessionB)})`,
      ]),
      styles: { font: fontName, fontSize: 8.5, cellPadding: 2.5, textColor: [15, 23, 42] },
      headStyles: { font: fontName, fontStyle: 'bold', fillColor: [220, 38, 38], textColor: [255, 255, 255] },
    });
  }

  addPdfPageFooters(doc, fontName, `HCN Khai Trương · ${dateWindowLabel}`);
  const safeStamp = formatLocalExportFileDate();
  doc.save(`BaoCao_KhaiTruong_${safeStamp}.pdf`);
}

function formatAttendanceClock(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export async function exportAttendanceToPdf({
  attendances,
  users,
  kiosks,
  stores = [],
  periodLabel,
  scopeLabel,
  filterSummary,
}: ExportAttendancePdfParams): Promise<void> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const hasUnicodeFont = await ensureVietnameseFonts(doc);
  const fontName = hasUnicodeFont ? 'DejaVuSans' : 'helvetica';

  const userMap = new Map(users.map((u) => [u.id, u]));
  const kioskMap = new Map(kiosks.map((k) => [k.id, k]));
  const storeMap = new Map(stores.map((s) => [s.id, s]));

  const sortedAttendances = [...attendances].sort((a, b) => {
    const byDate = b.workDate.localeCompare(a.workDate);
    if (byDate !== 0) return byDate;
    return (b.checkInAt || '').localeCompare(a.checkInAt || '');
  });

  const summary = summarizeAttendancesForPdfReport(sortedAttendances, users);
  const generatedAt = formatDateTime24h(new Date());

  // Header
  doc.setFont(fontName, 'bold');
  doc.setFontSize(15);
  doc.setTextColor(24, 24, 27);
  doc.text('HCN STAFF — BÁO CÁO BẢNG CHẤM CÔNG NHÂN SỰ', 14, 16);

  doc.setFont(fontName, 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  const metaParts = [`Thời gian: ${periodLabel}`];
  if (scopeLabel && scopeLabel.trim()) {
    metaParts.push(`Phạm vi: ${scopeLabel.trim()}`);
  }
  metaParts.push(`Xuất lúc: ${generatedAt}`);
  doc.text(metaParts.join('   |   '), 14, 22);

  doc.text(
    `Tổng lượt công: ${summary.totalRecords}   |   Nhân sự: ${summary.uniqueStaffCount}   |   Tổng giờ làm: ${formatDurationMinutes(summary.totalWorkedMinutes)}   |   Đi trễ: ${summary.lateCount}   |   Ra sớm: ${summary.earlyCheckoutCount}   |   Cảnh báo GPS: ${summary.gpsWarningCount}`,
    14,
    27
  );

  let startY = 32;
  if (filterSummary && filterSummary.trim()) {
    doc.setFontSize(8.5);
    doc.setTextColor(194, 65, 12);
    doc.text(`Bộ lọc áp dụng: ${filterSummary.trim()}`, 14, startY);
    startY += 4.5;
  }
  if (!hasUnicodeFont) {
    doc.setFontSize(8);
    doc.setTextColor(185, 28, 28);
    doc.text('Luu y: Khong tai duoc phong chu tieng Viet (vui long ket noi mang va xuat lai).', 14, startY);
    startY += 4.5;
  }

  // Table 1: Detailed attendance records
  const detailRows = sortedAttendances.map((att, index) => {
    const staff = userMap.get(att.userId);
    const kiosk = kioskMap.get(att.kioskId);
    const store = kiosk?.storeId ? storeMap.get(kiosk.storeId) : undefined;
    const staffDisplay = staff?.staffCode
      ? `${staff.staffCode} · ${staff.internalName}`
      : staff?.internalName || att.userId;
    const kioskDisplay = kiosk
      ? `${kiosk.code} - ${kiosk.name}${store ? `\n${store.name}` : ''}`
      : att.kioskId;
    const shiftDisplay = `${att.shiftName}\n(${att.expectedStartTime}–${att.expectedEndTime})`;

    const checkInLine = att.checkInAt
      ? `${formatAttendanceClock(att.checkInAt)}\n${attendanceCheckInStatusLabel(att.checkInStatus)}`
      : 'Chưa vào ca';
    const checkOutLine = att.checkOutAt
      ? `${formatAttendanceClock(att.checkOutAt)}\n${attendanceCheckOutStatusLabel(att.checkOutStatus)}`
      : att.checkInAt
      ? 'Đang làm / Chưa ra'
      : '—';

    const noteParts: string[] = [];
    if (att.checkInGpsWarning) {
      noteParts.push(
        `GPS vào ngoài vùng${
          att.checkInDistanceMeters != null ? ` (${Math.round(att.checkInDistanceMeters)}m)` : ''
        }`
      );
    }
    if (att.checkOutGpsWarning) {
      noteParts.push(
        `GPS ra ngoài vùng${
          att.checkOutDistanceMeters != null ? ` (${Math.round(att.checkOutDistanceMeters)}m)` : ''
        }`
      );
    }
    if (att.sourceType === 'supplemental_request') {
      noteParts.push('Bổ sung qua duyệt');
    } else if (att.sourceType === 'manual_manager') {
      noteParts.push(`QL ghi/sửa${att.editedByName ? ` (${att.editedByName})` : ''}`);
    }
    if (att.checkInNote) noteParts.push(`Vào: ${att.checkInNote}`);
    if (att.checkOutNote) noteParts.push(`Ra: ${att.checkOutNote}`);

    return [
      String(index + 1),
      staffDisplay,
      kioskDisplay,
      `${formatFullDisplayDate(att.workDate)}\n${shiftDisplay}`,
      checkInLine,
      checkOutLine,
      formatWorkedDuration(att.checkInAt, att.checkOutAt),
      noteParts.length > 0 ? noteParts.join(' · ') : 'Hợp lệ',
    ];
  });

  autoTable(doc, {
    startY,
    head: [
      [
        'STT',
        'Nhân sự',
        'Quầy / Đơn vị',
        'Ngày & Ca làm việc',
        'Check-in',
        'Check-out',
        'Thời lượng',
        'GPS & Ghi chú',
      ],
    ],
    body: detailRows.length
      ? detailRows
      : [['-', 'Chưa có bản ghi chấm công khớp bộ lọc hiện tại', '', '', '', '', '', '']],
    styles: {
      font: fontName,
      fontSize: 8,
      cellPadding: 2.2,
      textColor: [24, 24, 27],
      overflow: 'linebreak',
    },
    headStyles: {
      font: fontName,
      fontStyle: 'bold',
      fillColor: [24, 24, 27],
      textColor: [255, 255, 255],
    },
    alternateRowStyles: { fillColor: [250, 250, 250] },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 40 },
      2: { cellWidth: 42 },
      3: { cellWidth: 38 },
      4: { cellWidth: 30 },
      5: { cellWidth: 30 },
      6: { cellWidth: 22, halign: 'center' },
      7: { cellWidth: 57 },
    },
  });

  // Table 2: Per-staff summary
  const pageHeight = doc.internal.pageSize.getHeight();
  const lastY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 100;
  const summarySection = resolvePdfSectionHeadingY(lastY, pageHeight);
  if (summarySection.needsPageBreak) {
    doc.addPage();
  }
  doc.setFont(fontName, 'bold');
  doc.setFontSize(11);
  doc.setTextColor(24, 24, 27);
  doc.text('TỔNG HỢP CHẤM CÔNG THEO NHÂN SỰ', 14, summarySection.headingY);

  const staffRows = summary.staffSummaries.map((item, i) => [
    String(i + 1),
    item.staffCode || '—',
    item.staffName,
    item.department || '—',
    String(item.totalShifts),
    String(item.completedShifts),
    formatDurationMinutes(item.totalWorkedMinutes),
    String(item.lateCount),
    String(item.earlyCheckoutCount),
    String(item.gpsWarningCount),
  ]);

  autoTable(doc, {
    startY: summarySection.tableStartY,
    margin: { bottom: 14 },
    head: [
      [
        'STT',
        'Mã NV',
        'Nhân sự',
        'Bộ phận',
        'Số ca',
        'Hoàn tất',
        'Tổng giờ làm',
        'Đi trễ',
        'Ra sớm',
        'Cảnh báo GPS',
      ],
    ],
    body: staffRows.length
      ? staffRows
      : [['-', '-', 'Chưa có dữ liệu tổng hợp', '', '', '', '', '', '', '']],
    styles: {
      font: fontName,
      fontSize: 8.5,
      cellPadding: 2.3,
      textColor: [24, 24, 27],
    },
    headStyles: {
      font: fontName,
      fontStyle: 'bold',
      fillColor: [234, 88, 12],
      textColor: [255, 255, 255],
    },
    alternateRowStyles: { fillColor: [250, 250, 250] },
    columnStyles: {
      0: { cellWidth: 11, halign: 'center' },
      1: { cellWidth: 24, halign: 'center' },
      2: { cellWidth: 52 },
      3: { cellWidth: 42 },
      4: { cellWidth: 18, halign: 'center' },
      5: { cellWidth: 22, halign: 'center' },
      6: { cellWidth: 32, halign: 'center' },
      7: { cellWidth: 20, halign: 'center' },
      8: { cellWidth: 20, halign: 'center' },
      9: { cellWidth: 28, halign: 'center' },
    },
  });

  addPdfPageFooters(doc, fontName, `HCN Staff · Bảng chấm công · ${periodLabel}`);
  const safeStamp = formatLocalExportFileDate();
  doc.save(`BangChamCong_HCN_${safeStamp}.pdf`);
}

export async function exportEstimatedPayrollToExcel({
  summary,
  scopeLabel,
  filterSummary,
}: ExportEstimatedPayrollParams): Promise<void> {
  const excelModule = await import('exceljs');
  const ExcelJS =
    (excelModule as unknown as { default?: typeof excelModule }).default || excelModule;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'HCN Staff';
  workbook.created = new Date();

  const ws = workbook.addWorksheet(`Lương ${summary.targetMonth}`);
  ws.columns = [
    { header: 'STT', key: 'stt', width: 6 },
    { header: 'Mã NV', key: 'code', width: 12 },
    { header: 'Nhân sự', key: 'name', width: 24 },
    { header: 'Chức vụ', key: 'role', width: 18 },
    { header: 'Đơn vị', key: 'store', width: 24 },
    { header: 'Công chuẩn', key: 'stdDays', width: 12 },
    { header: 'Ca đã chấm', key: 'workedShifts', width: 12 },
    { header: 'Tổng ca lịch', key: 'scheduledShifts', width: 13 },
    { header: 'Giờ thực tế', key: 'workedHours', width: 12 },
    { header: 'Lương ca đến nay', key: 'workedPay', width: 17 },
    { header: 'Lương ca dự kiến', key: 'projectedPay', width: 17 },
    { header: 'Phụ cấp', key: 'allowances', width: 14 },
    { header: 'Thưởng', key: 'bonuses', width: 14 },
    { header: 'Khấu trừ', key: 'deductions', width: 14 },
    { header: 'Đã ứng', key: 'advances', width: 14 },
    { header: 'Thực lĩnh tạm tính', key: 'netToDate', width: 19 },
    { header: 'Dự kiến cả tháng', key: 'netProjected', width: 19 },
    { header: 'Ghi chú đối chiếu', key: 'note', width: 34 },
  ];

  const vndCols = [10, 11, 12, 13, 14, 15, 16, 17];
  if (summary.rows.length === 0) {
    ws.addRow({ name: 'Chưa có dữ liệu lương khớp bộ lọc' });
  } else {
    summary.rows.forEach((row, index) => {
      const added = ws.addRow({
        stt: index + 1,
        code: neutralizeSpreadsheetCell(row.user.staffCode || ''),
        name: neutralizeSpreadsheetCell(row.user.internalName),
        role: neutralizeSpreadsheetCell(
          row.user.jobTitleName
            ? `${roleLabel(row.role)} · ${row.user.jobTitleName}`
            : roleLabel(row.role)
        ),
        store: neutralizeSpreadsheetCell(row.primaryStoreName),
        stdDays: row.standardDays,
        workedShifts: row.workedShiftCount,
        scheduledShifts: row.scheduledShiftCount,
        workedHours: row.workedHoursTotal,
        workedPay: row.workedShiftPayVnd,
        projectedPay: row.projectedShiftPayVnd,
        allowances: row.allowancesVnd,
        bonuses: row.bonusesVnd,
        deductions: row.deductionsVnd,
        advances: row.advancesVnd,
        netToDate: row.estimatedNetToDateVnd,
        netProjected: row.projectedMonthlyNetVnd,
        note: neutralizeSpreadsheetCell(buildPayrollExportRowNote(row) || 'Hợp lệ'),
      });
      for (const colIdx of vndCols) {
        added.getCell(colIdx).numFmt = '#,##0';
      }
    });

    const totalRow = ws.addRow({
      name: `TỔNG CỘNG (${summary.staffCount} nhân sự)`,
      workedPay: summary.totalWorkedShiftPayVnd,
      projectedPay: summary.totalProjectedShiftPayVnd,
      allowances: summary.totalAllowancesVnd,
      bonuses: summary.totalBonusesVnd,
      deductions: summary.totalDeductionsVnd,
      advances: summary.totalAdvancesVnd,
      netToDate: summary.totalEstimatedNetToDateVnd,
      netProjected: summary.totalProjectedMonthlyNetVnd,
    });
    totalRow.eachCell((cell, colNumber) => {
      cell.font = { bold: true, color: { argb: 'FF18181B' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF7ED' } };
      if (vndCols.includes(colNumber)) cell.numFmt = '#,##0';
    });
  }

  const generatedAtLabel = formatDateTime24h(new Date());
  const metaParts = [`Kỳ lương: ${summary.targetMonth}`];
  if (scopeLabel && scopeLabel.trim()) metaParts.push(`Phạm vi: ${scopeLabel.trim()}`);
  metaParts.push(`Xuất lúc: ${generatedAtLabel}`);
  const metaLines: Array<Array<string | number | boolean>> = [
    [neutralizeSpreadsheetCell(`HCN STAFF — BẢNG TÍNH LƯƠNG DỰ KIẾN THÁNG ${summary.targetMonth}`)],
    [neutralizeSpreadsheetCell(metaParts.join('   |   '))],
  ];
  if (filterSummary && filterSummary.trim()) {
    metaLines.push([neutralizeSpreadsheetCell(`Bộ lọc áp dụng: ${filterSummary.trim()}`)]);
  }
  metaLines.push(['']);
  ws.spliceRows(1, 0, ...metaLines);
  for (let r = 1; r <= metaLines.length - 1; r++) {
    ws.mergeCells(r, 1, r, 18);
    const cell = ws.getRow(r).getCell(1);
    if (r === 1) cell.font = { bold: true, size: 12, color: { argb: 'FF18181B' } };
    else if (r === 2) cell.font = { size: 9.5, color: { argb: 'FF475569' } };
    else cell.font = { italic: true, size: 9, color: { argb: 'FFC2410C' } };
  }
  const headerRow = ws.getRow(metaLines.length + 1);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FF18181B' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4F4F5' } };
  });

  const safeStamp = formatLocalExportFileDate();
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `BangLuongDuKien_${summary.targetMonth}_${safeStamp}.xlsx`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function exportEstimatedPayrollToPdf({
  summary,
  scopeLabel,
  filterSummary,
}: ExportEstimatedPayrollParams): Promise<void> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const hasUnicodeFont = await ensureVietnameseFonts(doc);
  const fontName = hasUnicodeFont ? 'DejaVuSans' : 'helvetica';
  const generatedAt = formatDateTime24h(new Date());

  doc.setFont(fontName, 'bold');
  doc.setFontSize(14.5);
  doc.setTextColor(24, 24, 27);
  doc.text(`HCN STAFF — BẢNG TÍNH LƯƠNG DỰ KIẾN THÁNG ${summary.targetMonth}`, 14, 15);

  doc.setFont(fontName, 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  const metaParts = [`Nhân sự: ${summary.staffCount} (${summary.configuredStaffCount} đã có đơn giá)`];
  if (scopeLabel && scopeLabel.trim()) metaParts.push(`Phạm vi: ${scopeLabel.trim()}`);
  metaParts.push(`Xuất lúc: ${generatedAt}`);
  doc.text(metaParts.join('   |   '), 14, 21);

  doc.text(
    `Lương ca đến nay: ${formatCurrencyVND(summary.totalWorkedShiftPayVnd)}   |   Phụ cấp & Thưởng: +${formatCurrencyVND(summary.totalAllowancesVnd + summary.totalBonusesVnd)}   |   Khấu trừ & Ứng: -${formatCurrencyVND(summary.totalDeductionsVnd + summary.totalAdvancesVnd)}   |   Thực lĩnh tạm tính: ${formatCurrencyVND(summary.totalEstimatedNetToDateVnd)}`,
    14,
    26
  );

  let startY = 31;
  if (filterSummary && filterSummary.trim()) {
    doc.setFontSize(8.5);
    doc.setTextColor(194, 65, 12);
    doc.text(`Bộ lọc áp dụng: ${filterSummary.trim()}`, 14, startY);
    startY += 4.5;
  }
  if (!hasUnicodeFont) {
    doc.setFontSize(8);
    doc.setTextColor(185, 28, 28);
    doc.text('Luu y: Khong tai duoc phong chu tieng Viet (vui long ket noi mang va xuat lai).', 14, startY);
    startY += 4.5;
  }

  const fmtVnd = (n: number) => Math.round(n).toLocaleString('vi-VN');
  const bodyRows = summary.rows.map((r, i) => [
    String(i + 1),
    r.user.staffCode ? `${r.user.staffCode}\n${r.user.internalName}` : r.user.internalName,
    `${
      r.user.jobTitleName
        ? `${roleLabel(r.role)} (${r.user.jobTitleName})`
        : roleLabel(r.role)
    }\n${r.primaryStoreName}`,
    `${r.workedShiftCount}/${r.scheduledShiftCount}\n(${r.workedHoursTotal}h)`,
    fmtVnd(r.workedShiftPayVnd),
    fmtVnd(r.allowancesVnd + r.bonusesVnd),
    fmtVnd(r.deductionsVnd),
    fmtVnd(r.advancesVnd),
    fmtVnd(r.estimatedNetToDateVnd),
    fmtVnd(r.projectedMonthlyNetVnd),
    buildPayrollExportRowNote(r) || 'Hợp lệ',
  ]);

  if (summary.rows.length > 0) {
    bodyRows.push([
      '',
      `TỔNG (${summary.staffCount})`,
      '',
      '',
      fmtVnd(summary.totalWorkedShiftPayVnd),
      fmtVnd(summary.totalAllowancesVnd + summary.totalBonusesVnd),
      fmtVnd(summary.totalDeductionsVnd),
      fmtVnd(summary.totalAdvancesVnd),
      fmtVnd(summary.totalEstimatedNetToDateVnd),
      fmtVnd(summary.totalProjectedMonthlyNetVnd),
      '',
    ]);
  }

  autoTable(doc, {
    startY,
    margin: { bottom: 14 },
    head: [
      [
        'STT',
        'Nhân sự',
        'Vai trò / Đơn vị',
        'Ca / Giờ',
        'Lương ca',
        'PC + Thưởng',
        'Khấu trừ',
        'Đã ứng',
        'Tạm tính',
        'Dự kiến tháng',
        'Ghi chú',
      ],
    ],
    body: bodyRows.length
      ? bodyRows
      : [['-', 'Chưa có dữ liệu lương khớp bộ lọc', '', '', '', '', '', '', '', '', '']],
    styles: {
      font: fontName,
      fontSize: 7.5,
      cellPadding: 2,
      textColor: [24, 24, 27],
      overflow: 'linebreak',
    },
    headStyles: {
      font: fontName,
      fontStyle: 'bold',
      fillColor: [24, 24, 27],
      textColor: [255, 255, 255],
    },
    alternateRowStyles: { fillColor: [250, 250, 250] },
    didParseCell(data) {
      if (summary.rows.length > 0 && data.section === 'body' && data.row.index === bodyRows.length - 1) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = [255, 247, 237];
      }
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 34 },
      2: { cellWidth: 36 },
      3: { cellWidth: 18, halign: 'center' },
      4: { cellWidth: 22, halign: 'right' },
      5: { cellWidth: 22, halign: 'right' },
      6: { cellWidth: 19, halign: 'right' },
      7: { cellWidth: 19, halign: 'right' },
      8: { cellWidth: 23, halign: 'right' },
      9: { cellWidth: 24, halign: 'right' },
      10: { cellWidth: 43 },
    },
  });

  addPdfPageFooters(doc, fontName, `HCN Staff · Bảng lương dự kiến · ${summary.targetMonth}`);
  const safeStamp = formatLocalExportFileDate();
  doc.save(`BangLuongDuKien_${summary.targetMonth}_${safeStamp}.pdf`);
}

export async function exportOfficialPayslipToPdf(params: {
  payslip: OfficialPayslip;
}): Promise<void> {
  const { payslip } = params;
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const hasUnicodeFont = await ensureVietnameseFonts(doc);
  const fontName = hasUnicodeFont ? 'DejaVuSans' : 'helvetica';
  const generatedAt = formatDateTime24h(new Date());

  const [yearPart, monthPart] = (payslip.targetMonth || '').split('-');
  const monthLabel = monthPart && yearPart ? `${monthPart}/${yearPart}` : payslip.targetMonth;

  doc.setFont(fontName, 'bold');
  doc.setFontSize(15);
  doc.setTextColor(24, 24, 27);
  doc.text(`PHIẾU LƯƠNG CHÍNH THỨC THÁNG ${monthLabel}`, 14, 16);

  doc.setFont(fontName, 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `HCN Staff · Đơn vị: ${payslip.storeName || payslip.storeId} · Lần chốt #${payslip.revision}`,
    14,
    22.5
  );
  doc.text(
    `Chốt kỳ lúc: ${formatDateTime24h(payslip.closedAt)} bởi ${payslip.closedByName || 'Quản lý'} · Xuất PDF: ${generatedAt}`,
    14,
    27.5
  );

  let yPos = 33;
  if (!hasUnicodeFont) {
    doc.setFontSize(8);
    doc.setTextColor(185, 28, 28);
    doc.text('Luu y: Khong tai duoc phong chu tieng Viet (vui long ket noi mang va xuat lai).', 14, yPos);
    yPos += 5;
  }

  autoTable(doc, {
    startY: yPos,
    theme: 'grid',
    head: [['Thông tin nhân sự', 'Giá trị', 'Tổng hợp công & Trạng thái', 'Giá trị']],
    body: [
      [
        'Họ và tên',
        payslip.userName,
        'Ngày công chuẩn',
        `${payslip.standardDays} ngày`,
      ],
      [
        'Mã nhân viên',
        payslip.userCode || '—',
        'Số ca đã làm / Xếp lịch',
        `${payslip.workedShiftCount}/${payslip.scheduledShiftCount} ca`,
      ],
      [
        'Chức danh',
        roleLabel(payslip.role),
        'Tổng giờ công thực tế',
        `${payslip.workedHoursTotal} giờ`,
      ],
      [
        'Đơn vị chi trả',
        payslip.storeName || payslip.storeId,
        'Xác nhận nhân sự',
        payslipAckStatusLabel(payslip.staffAckStatus),
      ],
    ],
    styles: { font: fontName, fontSize: 8.5, cellPadding: 2.2, textColor: [24, 24, 27] },
    headStyles: { font: fontName, fontStyle: 'bold', fillColor: [24, 24, 27], textColor: [255, 255, 255] },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 34, fillColor: [249, 250, 251] },
      1: { cellWidth: 57 },
      2: { fontStyle: 'bold', cellWidth: 46, fillColor: [249, 250, 251] },
      3: { cellWidth: 45 },
    },
  });

  const afterInfoY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || yPos + 35) + 6;
  const fmtSignedVnd = (n: number, sign: '+' | '-' | '' = '') =>
    `${sign}${Math.round(n).toLocaleString('vi-VN')} đ`;

  autoTable(doc, {
    startY: afterInfoY,
    theme: 'grid',
    head: [['Hạng mục thu nhập & khấu trừ', 'Số tiền (VND)']],
    body: [
      ['1. Tổng lương ca làm việc thực tế', fmtSignedVnd(payslip.workedShiftPayVnd, '+')],
      ['2. Tổng phụ cấp tháng', fmtSignedVnd(payslip.allowancesVnd, '+')],
      ['3. Tổng thưởng tháng', fmtSignedVnd(payslip.bonusesVnd, '+')],
      ['4. Tổng khấu trừ / phạt', fmtSignedVnd(payslip.deductionsVnd, '-')],
      ['5. Đã tạm ứng lương được duyệt', fmtSignedVnd(payslip.advancesVnd, '-')],
      ['THỰC LĨNH CHÍNH THỨC', fmtSignedVnd(payslip.netPayVnd)],
    ],
    styles: { font: fontName, fontSize: 9, cellPadding: 2.5, textColor: [24, 24, 27] },
    headStyles: { font: fontName, fontStyle: 'bold', fillColor: [194, 65, 12], textColor: [255, 255, 255] },
    columnStyles: {
      0: { cellWidth: 132 },
      1: { cellWidth: 50, halign: 'right', fontStyle: 'bold' },
    },
    didParseCell(data) {
      if (data.section === 'body' && data.row.index === 5) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = [255, 247, 237];
        data.cell.styles.textColor = [194, 65, 12];
      }
    },
  });

  let cursorY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || afterInfoY + 48) + 6;

  if (payslip.lineItems.length > 0) {
    const kindName = (k: OfficialPayslip['lineItems'][number]['kind']) =>
      k === 'allowance'
        ? 'Phụ cấp'
        : k === 'bonus'
        ? 'Thưởng'
        : k === 'deduction'
        ? 'Khấu trừ'
        : 'Ứng lương';

    autoTable(doc, {
      startY: cursorY,
      head: [['Loại khoản', 'Nội dung chi tiết', 'Ghi chú', 'Số tiền']],
      body: payslip.lineItems.map((item) => [
        kindName(item.kind),
        item.title,
        item.note || '—',
        fmtSignedVnd(
          item.amount,
          item.kind === 'deduction' || item.kind === 'advance' ? '-' : '+'
        ),
      ]),
      styles: { font: fontName, fontSize: 8, cellPadding: 2, textColor: [24, 24, 27] },
      headStyles: { font: fontName, fontStyle: 'bold', fillColor: [63, 63, 70], textColor: [255, 255, 255] },
      columnStyles: {
        0: { cellWidth: 26 },
        1: { cellWidth: 68 },
        2: { cellWidth: 54 },
        3: { cellWidth: 34, halign: 'right' },
      },
    });
    cursorY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || cursorY + 25) + 6;
  }

  if (payslip.shiftSummaries.length > 0) {
    autoTable(doc, {
      startY: cursorY,
      head: [['Ngày', 'Quầy', 'Ca làm', 'Giờ ca', 'Giờ công', 'Đơn giá', 'Thành tiền']],
      body: payslip.shiftSummaries.map((s) => [
        s.workDate,
        s.kioskName || s.kioskId,
        s.shiftName,
        `${s.startTime}-${s.endTime}`,
        s.hasCheckedIn ? `${s.workedHours}h` : 'Chưa chấm',
        `${Math.round(s.rateAmount).toLocaleString('vi-VN')}/${s.unitType === 'per_hour' ? 'h' : 'ca'}`,
        `${Math.round(s.payVnd).toLocaleString('vi-VN')} đ`,
      ]),
      styles: { font: fontName, fontSize: 7.5, cellPadding: 1.8, textColor: [24, 24, 27] },
      headStyles: { font: fontName, fontStyle: 'bold', fillColor: [24, 24, 27], textColor: [255, 255, 255] },
      alternateRowStyles: { fillColor: [250, 250, 250] },
      columnStyles: {
        0: { cellWidth: 22 },
        1: { cellWidth: 35 },
        2: { cellWidth: 30 },
        3: { cellWidth: 22, halign: 'center' },
        4: { cellWidth: 19, halign: 'right' },
        5: { cellWidth: 26, halign: 'right' },
        6: { cellWidth: 28, halign: 'right' },
      },
    });
    cursorY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || cursorY + 30) + 6;
  }

  if (payslip.staffAckNote || payslip.managerResolutionNote) {
    const noteLines: string[] = [];
    if (payslip.staffAckNote) {
      noteLines.push(`Phản hồi nhân viên: ${payslip.staffAckNote}`);
    }
    if (payslip.managerResolutionNote) {
      noteLines.push(
        `Giải đáp quản lý (${payslip.resolvedByName || 'Quản lý'}): ${payslip.managerResolutionNote}`
      );
    }
    doc.setFont(fontName, 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(63, 63, 70);
    doc.text(doc.splitTextToSize(noteLines.join('\n'), 180), 14, Math.min(cursorY, 270));
  }

  addPdfPageFooters(doc, fontName, `HCN Staff · Phiếu lương chính thức · ${payslip.targetMonth}`);
  const safeUser = (payslip.userCode || payslip.userId).replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`PhieuLuong_${payslip.targetMonth}_${safeUser}_v${payslip.revision}.pdf`);
}

export function formatPunctualityRateLabel(ratePct: number | null): string {
  if (ratePct === null || !Number.isFinite(ratePct)) return '—';
  return `${ratePct.toFixed(1)}%`;
}

export function buildMonthlyPunctualityRowNote(row: MonthlyPunctualityStaffRow): string {
  const parts: string[] = [];
  if (row.anomalyCount > 0) parts.push(`${row.anomalyCount} ca lỗi giờ vào/ra`);
  if (row.missingCheckoutCount > 0) parts.push(`${row.missingCheckoutCount} ca thiếu check-out`);
  if (row.missedShiftCount > 0) parts.push(`${row.missedShiftCount} ca chưa vào ca`);
  if (row.gpsWarningCount > 0) parts.push(`${row.gpsWarningCount} cảnh báo GPS`);
  return parts.join('; ');
}

export async function exportMonthlyPunctualityToExcel({
  report,
  scopeLabel,
  filterSummary,
}: ExportMonthlyPunctualityParams): Promise<void> {
  const excelModule = await import('exceljs');
  const ExcelJS =
    (excelModule as unknown as { default?: typeof excelModule }).default || excelModule;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'HCN Staff';
  workbook.created = new Date();

  const generatedAtLabel = formatDateTime24h(new Date());
  const applyBanner = (
    ws: {
      columnCount: number;
      spliceRows: (start: number, deleteCount: number, ...rows: unknown[][]) => void;
      mergeCells: (top: number, left: number, bottom: number, right: number) => void;
      getRow: (n: number) => {
        getCell: (col: number) => { font?: Record<string, unknown>; fill?: unknown };
        eachCell?: (fn: (cell: { fill?: unknown; font?: unknown }) => void) => void;
      };
    },
    title: string,
    colSpan: number
  ) => {
    const metaParts = [`Kỳ thống kê: ${report.monthYM}`];
    if (scopeLabel && scopeLabel.trim()) metaParts.push(`Phạm vi: ${scopeLabel.trim()}`);
    metaParts.push(`Xuất lúc: ${generatedAtLabel}`);
    const metaLines: Array<Array<string | number | boolean>> = [
      [neutralizeSpreadsheetCell(`HCN STAFF — ${title}`)],
      [neutralizeSpreadsheetCell(metaParts.join('   |   '))],
    ];
    if (filterSummary && filterSummary.trim()) {
      metaLines.push([neutralizeSpreadsheetCell(`Bộ lọc áp dụng: ${filterSummary.trim()}`)]);
    }
    metaLines.push(['']);
    ws.spliceRows(1, 0, ...metaLines);
    for (let r = 1; r <= metaLines.length - 1; r++) {
      if (colSpan > 1) ws.mergeCells(r, 1, r, colSpan);
      const cell = ws.getRow(r).getCell(1);
      if (r === 1) cell.font = { bold: true, size: 12, color: { argb: 'FF18181B' } };
      else if (r === 2) cell.font = { size: 9.5, color: { argb: 'FF475569' } };
      else cell.font = { italic: true, size: 9, color: { argb: 'FFC2410C' } };
    }
    const headerRow = ws.getRow(metaLines.length + 1);
    headerRow.eachCell?.((cell) => {
      cell.font = { bold: true, color: { argb: 'FF18181B' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4F4F5' } };
    });
  };

  // Sheet 1: Per-staff punctuality summary
  const ws1 = workbook.addWorksheet(`Chuyên cần ${report.monthYM}`);
  ws1.columns = [
    { header: 'STT', key: 'stt', width: 6 },
    { header: 'Mã NV', key: 'staffCode', width: 12 },
    { header: 'Nhân sự', key: 'staffName', width: 24 },
    { header: 'Đơn vị', key: 'storeName', width: 22 },
    { header: 'Bộ phận', key: 'department', width: 16 },
    { header: 'Ca lịch đến nay', key: 'scheduled', width: 14 },
    { header: 'Đã check-in', key: 'checkedIn', width: 12 },
    { header: 'Đúng giờ / Sớm', key: 'onTime', width: 14 },
    { header: 'Đi muộn (lần)', key: 'lateCount', width: 13 },
    { header: 'Tổng phút muộn', key: 'lateMinutes', width: 15 },
    { header: 'Ra ca sớm', key: 'earlyOut', width: 12 },
    { header: 'Thiếu check-out', key: 'missingOut', width: 14 },
    { header: 'Cảnh báo GPS', key: 'gpsWarn', width: 13 },
    { header: 'Quên vào ca', key: 'missedShift', width: 12 },
    { header: 'Giờ làm thực tế', key: 'workedText', width: 16 },
    { header: 'Tỷ lệ đúng giờ', key: 'punctualityRate', width: 14 },
    { header: 'Ghi chú lưu ý', key: 'note', width: 32 },
  ];

  if (report.rows.length === 0) {
    ws1.addRow({ staffName: 'Chưa có dữ liệu chuyên cần trong tháng đã chọn' });
  } else {
    report.rows.forEach((r, idx) => {
      ws1.addRow({
        stt: idx + 1,
        staffCode: neutralizeSpreadsheetCell(r.staffCode || '—'),
        staffName: neutralizeSpreadsheetCell(r.staffName),
        storeName: neutralizeSpreadsheetCell(r.primaryStoreName),
        department: neutralizeSpreadsheetCell(r.department || '—'),
        scheduled: r.scheduledToDateCount,
        checkedIn: r.checkedInCount,
        onTime: r.onTimeCount,
        lateCount: r.lateCount,
        lateMinutes: r.totalLateMinutes,
        earlyOut: r.earlyCheckoutCount,
        missingOut: r.missingCheckoutCount,
        gpsWarn: r.gpsWarningCount,
        missedShift: r.missedShiftCount,
        workedText: formatDurationMinutes(r.workedMinutes),
        punctualityRate: formatPunctualityRateLabel(r.punctualityRatePct),
        note: neutralizeSpreadsheetCell(buildMonthlyPunctualityRowNote(r) || 'Đạt chuẩn'),
      });
    });

    const totalRow = ws1.addRow({
      staffName: `TỔNG CỘNG (${report.staffCount} nhân sự)`,
      scheduled: report.totalScheduledToDate,
      checkedIn: report.totalCheckedIn,
      onTime: report.totalOnTime,
      lateCount: report.totalLateCount,
      lateMinutes: report.totalLateMinutes,
      earlyOut: report.totalEarlyCheckoutCount,
      missingOut: report.totalMissingCheckoutCount,
      gpsWarn: report.totalGpsWarningCount,
      missedShift: report.totalMissedShiftCount,
      workedText: formatDurationMinutes(report.totalWorkedMinutes),
      punctualityRate: formatPunctualityRateLabel(report.overallPunctualityRatePct),
      note:
        report.totalAnomalyCount > 0 ? `${report.totalAnomalyCount} ca lỗi giờ vào/ra` : '',
    });
    totalRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FF18181B' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF7ED' } };
    });
  }
  applyBanner(ws1, `TỔNG HỢP CHUYÊN CẦN & ĐI MUỘN THÁNG ${report.monthYM}`, 17);

  // Sheet 2: Per-kiosk breakdown
  const ws2 = workbook.addWorksheet('Theo điểm bán');
  ws2.columns = [
    { header: 'STT', key: 'stt', width: 6 },
    { header: 'Mã quầy', key: 'code', width: 14 },
    { header: 'Tên quầy', key: 'name', width: 28 },
    { header: 'Đơn vị', key: 'storeName', width: 22 },
    { header: 'Ca lịch đến nay', key: 'scheduled', width: 15 },
    { header: 'Đã check-in', key: 'checkedIn', width: 13 },
    { header: 'Đúng giờ', key: 'onTime', width: 12 },
    { header: 'Đi muộn', key: 'lateCount', width: 12 },
    { header: 'Tổng phút muộn', key: 'lateMinutes', width: 15 },
    { header: 'Ra sớm', key: 'earlyOut', width: 12 },
    { header: 'Thiếu check-out', key: 'missingOut', width: 14 },
    { header: 'Cảnh báo GPS', key: 'gpsWarn', width: 14 },
    { header: 'Quên vào ca', key: 'missedShift', width: 13 },
    { header: 'Tỷ lệ đúng giờ', key: 'punctualityRate', width: 15 },
  ];

  if (report.kioskSummaries.length === 0) {
    ws2.addRow({ name: 'Chưa có dữ liệu điểm bán trong tháng' });
  } else {
    report.kioskSummaries.forEach((k, idx) => {
      ws2.addRow({
        stt: idx + 1,
        code: neutralizeSpreadsheetCell(k.kioskCode),
        name: neutralizeSpreadsheetCell(k.kioskName),
        storeName: neutralizeSpreadsheetCell(k.storeName),
        scheduled: k.scheduledToDateCount,
        checkedIn: k.checkedInCount,
        onTime: k.onTimeCount,
        lateCount: k.lateCount,
        lateMinutes: k.totalLateMinutes,
        earlyOut: k.earlyCheckoutCount,
        missingOut: k.missingCheckoutCount,
        gpsWarn: k.gpsWarningCount,
        missedShift: k.missedShiftCount,
        punctualityRate: formatPunctualityRateLabel(k.punctualityRatePct),
      });
    });
  }
  applyBanner(ws2, `CHUYÊN CẦN THEO ĐIỂM BÁN THÁNG ${report.monthYM}`, 14);

  const safeStamp = formatLocalExportFileDate();
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `ChuyenCanThang_${report.monthYM}_${safeStamp}.xlsx`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function exportMonthlyPunctualityToPdf({
  report,
  scopeLabel,
  filterSummary,
}: ExportMonthlyPunctualityParams): Promise<void> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const hasUnicodeFont = await ensureVietnameseFonts(doc);
  const fontName = hasUnicodeFont ? 'DejaVuSans' : 'helvetica';
  const generatedAt = formatDateTime24h(new Date());

  doc.setFont(fontName, 'bold');
  doc.setFontSize(14.5);
  doc.setTextColor(24, 24, 27);
  doc.text(`HCN STAFF — BÁO CÁO CHUYÊN CẦN & ĐI MUỘN THÁNG ${report.monthYM}`, 14, 15);

  doc.setFont(fontName, 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  const metaParts = [`Nhân sự: ${report.staffCount}`];
  if (scopeLabel && scopeLabel.trim()) metaParts.push(`Phạm vi: ${scopeLabel.trim()}`);
  metaParts.push(`Xuất lúc: ${generatedAt}`);
  doc.text(metaParts.join('   |   '), 14, 21);

  doc.text(
    `Tỷ lệ đúng giờ: ${formatPunctualityRateLabel(report.overallPunctualityRatePct)}   |   Đã chấm / Lịch: ${report.totalCheckedIn}/${report.totalScheduledToDate}   |   Đi muộn: ${report.totalLateCount} lần (${report.totalLateMinutes} phút)   |   Ra sớm: ${report.totalEarlyCheckoutCount}   |   Thiếu ra/Vắng: ${report.totalMissingCheckoutCount + report.totalMissedShiftCount}   |   GPS: ${report.totalGpsWarningCount}`,
    14,
    26
  );

  let startY = 31;
  if (filterSummary && filterSummary.trim()) {
    doc.setFontSize(8.5);
    doc.setTextColor(194, 65, 12);
    doc.text(`Bộ lọc áp dụng: ${filterSummary.trim()}`, 14, startY);
    startY += 4.5;
  }
  if (!hasUnicodeFont) {
    doc.setFontSize(8);
    doc.setTextColor(185, 28, 28);
    doc.text('Luu y: Khong tai duoc phong chu tieng Viet (vui long ket noi mang va xuat lai).', 14, startY);
    startY += 4.5;
  }

  const staffBodyRows = report.rows.map((r, i) => [
    String(i + 1),
    r.staffCode ? `${r.staffCode}\n${r.staffName}` : r.staffName,
    r.primaryStoreName,
    `${r.checkedInCount}/${r.scheduledToDateCount}`,
    String(r.onTimeCount),
    r.lateCount > 0 ? `${r.lateCount} (${r.totalLateMinutes}p)` : '0',
    String(r.earlyCheckoutCount),
    String(r.missingCheckoutCount),
    String(r.gpsWarningCount),
    String(r.missedShiftCount),
    formatDurationMinutes(r.workedMinutes),
    formatPunctualityRateLabel(r.punctualityRatePct),
    buildMonthlyPunctualityRowNote(r) || 'Đạt chuẩn',
  ]);

  if (report.rows.length > 0) {
    staffBodyRows.push([
      '',
      `TỔNG (${report.staffCount})`,
      '',
      `${report.totalCheckedIn}/${report.totalScheduledToDate}`,
      String(report.totalOnTime),
      report.totalLateCount > 0
        ? `${report.totalLateCount} (${report.totalLateMinutes}p)`
        : '0',
      String(report.totalEarlyCheckoutCount),
      String(report.totalMissingCheckoutCount),
      String(report.totalGpsWarningCount),
      String(report.totalMissedShiftCount),
      formatDurationMinutes(report.totalWorkedMinutes),
      formatPunctualityRateLabel(report.overallPunctualityRatePct),
      report.totalAnomalyCount > 0 ? `${report.totalAnomalyCount} ca lỗi giờ` : '',
    ]);
  }

  autoTable(doc, {
    startY,
    margin: { bottom: 14 },
    head: [
      [
        'STT',
        'Nhân sự',
        'Đơn vị',
        'Chấm/Lịch',
        'Đúng giờ',
        'Muộn (phút)',
        'Ra sớm',
        'Thiếu ra',
        'GPS',
        'Quên vào',
        'Giờ làm',
        'Tỷ lệ',
        'Ghi chú',
      ],
    ],
    body: staffBodyRows.length
      ? staffBodyRows
      : [['-', 'Chưa có dữ liệu chuyên cần trong tháng đã chọn', '', '', '', '', '', '', '', '', '', '', '']],
    styles: {
      font: fontName,
      fontSize: 7.5,
      cellPadding: 2,
      textColor: [24, 24, 27],
      overflow: 'linebreak',
    },
    headStyles: {
      font: fontName,
      fontStyle: 'bold',
      fillColor: [24, 24, 27],
      textColor: [255, 255, 255],
    },
    alternateRowStyles: { fillColor: [250, 250, 250] },
    didParseCell(data) {
      if (
        report.rows.length > 0 &&
        data.section === 'body' &&
        data.row.index === staffBodyRows.length - 1
      ) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = [255, 247, 237];
      }
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 36 },
      2: { cellWidth: 30 },
      3: { cellWidth: 18, halign: 'center' },
      4: { cellWidth: 16, halign: 'center' },
      5: { cellWidth: 22, halign: 'center' },
      6: { cellWidth: 14, halign: 'center' },
      7: { cellWidth: 16, halign: 'center' },
      8: { cellWidth: 12, halign: 'center' },
      9: { cellWidth: 16, halign: 'center' },
      10: { cellWidth: 22, halign: 'center' },
      11: { cellWidth: 16, halign: 'center' },
      12: { cellWidth: 42 },
    },
  });

  if (report.kioskSummaries.length > 0) {
    const pageHeight = doc.internal.pageSize.getHeight();
    const lastY =
      (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 100;
    const section = resolvePdfSectionHeadingY(lastY, pageHeight);
    if (section.needsPageBreak) {
      doc.addPage();
    }
    doc.setFont(fontName, 'bold');
    doc.setFontSize(11);
    doc.setTextColor(24, 24, 27);
    doc.text('CHUYÊN CẦN THEO TỪNG QUẦY / ĐIỂM BÁN', 14, section.headingY);

    autoTable(doc, {
      startY: section.tableStartY,
      margin: { bottom: 14 },
      head: [
        [
          'STT',
          'Quầy',
          'Đơn vị',
          'Chấm/Lịch',
          'Đúng giờ',
          'Đi muộn (phút)',
          'Ra sớm',
          'Thiếu ra',
          'Cảnh báo GPS',
          'Quên vào',
          'Tỷ lệ đúng giờ',
        ],
      ],
      body: report.kioskSummaries.map((k, idx) => [
        String(idx + 1),
        `${k.kioskCode} · ${k.kioskName}`,
        k.storeName,
        `${k.checkedInCount}/${k.scheduledToDateCount}`,
        String(k.onTimeCount),
        k.lateCount > 0 ? `${k.lateCount} (${k.totalLateMinutes}p)` : '0',
        String(k.earlyCheckoutCount),
        String(k.missingCheckoutCount),
        String(k.gpsWarningCount),
        String(k.missedShiftCount),
        formatPunctualityRateLabel(k.punctualityRatePct),
      ]),
      styles: {
        font: fontName,
        fontSize: 8,
        cellPadding: 2.2,
        textColor: [24, 24, 27],
      },
      headStyles: {
        font: fontName,
        fontStyle: 'bold',
        fillColor: [234, 88, 12],
        textColor: [255, 255, 255],
      },
      alternateRowStyles: { fillColor: [250, 250, 250] },
    });
  }

  addPdfPageFooters(doc, fontName, `HCN Staff · Chuyên cần tháng · ${report.monthYM}`);
  const safeStamp = formatLocalExportFileDate();
  doc.save(`ChuyenCanThang_${report.monthYM}_${safeStamp}.pdf`);
}

export async function exportUnifiedScheduleToExcel(params: {
  items: Array<{
    workDate: string;
    source: 'opening' | 'takeaway' | 'dayoff';
    userCode: string;
    userName: string;
    storeName: string;
    title: string;
    subtitle: string;
    timeLabel: string;
    statusLabel: string;
    hasConflict: boolean;
    conflictReasons: string[];
  }>;
  periodLabel: string;
  scopeLabel?: string;
}): Promise<void> {
  const excelModule = await import('exceljs');
  const ExcelJS =
    (excelModule as unknown as { default?: typeof excelModule }).default || excelModule;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'HCN Staff';
  workbook.created = new Date();

  const ws = workbook.addWorksheet('Lịch tổng hợp');
  ws.columns = [
    { header: 'STT', key: 'stt', width: 6 },
    { header: 'Ngày', key: 'workDate', width: 14 },
    { header: 'Phân hệ', key: 'source', width: 15 },
    { header: 'Mã NV', key: 'userCode', width: 12 },
    { header: 'Nhân sự', key: 'userName', width: 24 },
    { header: 'Đơn vị / Cửa hàng', key: 'storeName', width: 24 },
    { header: 'Điểm / Quầy / Nội dung', key: 'title', width: 32 },
    { header: 'Ca / Chi tiết', key: 'subtitle', width: 28 },
    { header: 'Khung giờ / Buổi', key: 'timeLabel', width: 16 },
    { header: 'Trạng thái', key: 'statusLabel', width: 18 },
    { header: 'Cảnh báo trùng lịch', key: 'conflict', width: 36 },
  ];

  const sourceText = (s: 'opening' | 'takeaway' | 'dayoff') =>
    s === 'opening' ? 'Khai Trương' : s === 'takeaway' ? 'HRM' : 'Ngày nghỉ OFF';

  if (params.items.length === 0) {
    ws.addRow({ title: 'Không có lịch trình khớp bộ lọc hiện tại' });
  } else {
    params.items.forEach((item, index) => {
      const row = ws.addRow({
        stt: index + 1,
        workDate: neutralizeSpreadsheetCell(formatFullDisplayDate(item.workDate)),
        source: neutralizeSpreadsheetCell(sourceText(item.source)),
        userCode: neutralizeSpreadsheetCell(item.userCode || ''),
        userName: neutralizeSpreadsheetCell(item.userName),
        storeName: neutralizeSpreadsheetCell(item.storeName),
        title: neutralizeSpreadsheetCell(item.title),
        subtitle: neutralizeSpreadsheetCell(item.subtitle),
        timeLabel: neutralizeSpreadsheetCell(item.timeLabel),
        statusLabel: neutralizeSpreadsheetCell(item.statusLabel),
        conflict: neutralizeSpreadsheetCell(
          item.hasConflict ? item.conflictReasons.join('; ') : 'Hợp lệ'
        ),
      });
      if (item.hasConflict) {
        row.getCell(11).font = { bold: true, color: { argb: 'FFB91C1C' } };
      }
    });
  }

  const headerRow = ws.getRow(1);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FF18181B' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4F4F5' } };
  });

  const generatedAtLabel = formatDateTime24h(new Date());
  const metaTitle = `HCN STAFF — LỊCH TỔNG HỢP (${params.periodLabel})`;
  const metaSub = `${params.scopeLabel ? `Phạm vi: ${params.scopeLabel}   |   ` : ''}Xuất lúc: ${generatedAtLabel}`;
  ws.spliceRows(1, 0, [neutralizeSpreadsheetCell(metaTitle)], [neutralizeSpreadsheetCell(metaSub)], ['']);
  ws.mergeCells(1, 1, 1, 11);
  ws.mergeCells(2, 1, 2, 11);
  ws.getRow(1).getCell(1).font = { bold: true, size: 12, color: { argb: 'FF18181B' } };
  ws.getRow(2).getCell(1).font = { size: 9.5, color: { argb: 'FF475569' } };

  const safeStamp = formatLocalExportFileDate();
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `LichTongHop_HCN_${safeStamp}.xlsx`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportChecklistComplianceToExcel(params: {
  rows: Array<{
    workDate: string;
    kioskCode: string;
    kioskName: string;
    storeName: string;
    userCode: string;
    userName: string;
    shiftName: string;
    openingSub: { completedCount: number; totalItems: number; issueCount: number } | null;
    closingSub: { completedCount: number; totalItems: number; issueCount: number } | null;
    openingTemplateCount: number;
    closingTemplateCount: number;
    checkInAt: string | null;
    checkOutAt: string | null;
    totalIssues: number;
    status: 'compliant' | 'has_issues' | 'missing_checklist';
  }>;
  periodLabel: string;
  scopeLabel?: string;
}): Promise<void> {
  const excelModule = await import('exceljs');
  const ExcelJS =
    (excelModule as unknown as { default?: typeof excelModule }).default || excelModule;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'HCN Staff';
  workbook.created = new Date();

  const ws = workbook.addWorksheet('Giám sát Checklist');
  ws.columns = [
    { header: 'STT', key: 'stt', width: 6 },
    { header: 'Ngày', key: 'workDate', width: 14 },
    { header: 'Cửa hàng', key: 'storeName', width: 22 },
    { header: 'Quầy', key: 'kioskName', width: 24 },
    { header: 'Mã NV', key: 'userCode', width: 12 },
    { header: 'Nhân sự', key: 'userName', width: 24 },
    { header: 'Ca làm việc', key: 'shiftName', width: 18 },
    { header: 'Checklist Mở quầy', key: 'openingStatus', width: 22 },
    { header: 'Checklist Đóng ca', key: 'closingStatus', width: 22 },
    { header: 'Số sự cố', key: 'totalIssues', width: 11 },
    { header: 'Đánh giá', key: 'overall', width: 20 },
  ];

  const statusText = (s: 'compliant' | 'has_issues' | 'missing_checklist') =>
    s === 'has_issues' ? 'Có báo sự cố' : s === 'missing_checklist' ? 'Thiếu checklist' : 'Đạt chuẩn';

  if (params.rows.length === 0) {
    ws.addRow({ kioskName: 'Không có lượt checklist khớp bộ lọc hiện tại' });
  } else {
    params.rows.forEach((r, index) => {
      const openText = r.openingSub
        ? `${r.openingSub.completedCount}/${r.openingSub.totalItems} đạt${
            r.openingSub.issueCount > 0 ? ` (${r.openingSub.issueCount} sự cố)` : ''
          }`
        : r.checkInAt && r.openingTemplateCount > 0
        ? 'Chưa nộp mở quầy'
        : '—';
      const closeText = r.closingSub
        ? `${r.closingSub.completedCount}/${r.closingSub.totalItems} đạt${
            r.closingSub.issueCount > 0 ? ` (${r.closingSub.issueCount} sự cố)` : ''
          }`
        : r.checkOutAt && r.closingTemplateCount > 0
        ? 'Chưa nộp đóng ca'
        : r.checkOutAt
        ? '—'
        : 'Chưa check-out';

      ws.addRow({
        stt: index + 1,
        workDate: neutralizeSpreadsheetCell(formatFullDisplayDate(r.workDate)),
        storeName: neutralizeSpreadsheetCell(r.storeName),
        kioskName: neutralizeSpreadsheetCell(`${r.kioskCode ? `${r.kioskCode} · ` : ''}${r.kioskName}`),
        userCode: neutralizeSpreadsheetCell(r.userCode || ''),
        userName: neutralizeSpreadsheetCell(r.userName),
        shiftName: neutralizeSpreadsheetCell(r.shiftName),
        openingStatus: neutralizeSpreadsheetCell(openText),
        closingStatus: neutralizeSpreadsheetCell(closeText),
        totalIssues: r.totalIssues,
        overall: neutralizeSpreadsheetCell(statusText(r.status)),
      });
    });
  }

  const headerRow = ws.getRow(1);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FF18181B' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4F4F5' } };
  });

  const generatedAtLabel = formatDateTime24h(new Date());
  const metaTitle = `HCN STAFF — BÁO CÁO GIÁM SÁT CHECKLIST (${params.periodLabel})`;
  const metaSub = `${params.scopeLabel ? `Phạm vi: ${params.scopeLabel}   |   ` : ''}Xuất lúc: ${generatedAtLabel}`;
  ws.spliceRows(1, 0, [neutralizeSpreadsheetCell(metaTitle)], [neutralizeSpreadsheetCell(metaSub)], ['']);
  ws.mergeCells(1, 1, 1, 11);
  ws.mergeCells(2, 1, 2, 11);
  ws.getRow(1).getCell(1).font = { bold: true, size: 12, color: { argb: 'FF18181B' } };
  ws.getRow(2).getCell(1).font = { size: 9.5, color: { argb: 'FF475569' } };

  const safeStamp = formatLocalExportFileDate();
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `GiamSatChecklist_HCN_${safeStamp}.xlsx`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}


