import type { jsPDF as JsPDFInstance } from 'jspdf';
import type { Assignment, OpeningEvent, ScheduleConflict, UserProfile, WorkSession } from '../shared/types';
import {
  confirmationLabel,
  formatDateRunsSummary,
  formatFullDisplayDate,
  formatSessionsList,
  getGoogleMapsOpenUrl,
  getOpeningEffectiveDates,
  sessionLabel,
} from './scheduleUtils';
import { neutralizeSpreadsheetCell } from '../lib/securityUtils';

interface ExportReportParams {
  openings: OpeningEvent[];
  assignments: Assignment[];
  users: UserProfile[];
  conflicts: ScheduleConflict[];
  dateWindowLabel: string;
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
}: ExportReportParams): Promise<void> {
  const XLSX = await import('xlsx');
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

  // Sheet 1: Openings Summary
  const openingRows = openings.map((op, index) => {
    const opAsgs = assignmentsByOpening.get(op.id) || [];
    const uniqueUsers = Array.from(new Set(opAsgs.map((a) => a.userId)))
      .map((uid) => userMap.get(uid)?.internalName || uid)
      .join(', ');
    const effectiveDates = getOpeningEffectiveDates(op, opAsgs);
    const uniqueDays = new Set(opAsgs.map((a) => a.workDate)).size;

    return {
      STT: index + 1,
      'Khách hàng': neutralizeSpreadsheetCell(op.customerName),
      'Địa điểm': neutralizeSpreadsheetCell(op.locationName),
      'Địa chỉ chi tiết': neutralizeSpreadsheetCell(op.address),
      'Ngày khai trương': formatDateRunsSummary(effectiveDates, true),
      'Số ngày hoạt động': uniqueDays,
      'Trạng thái': op.status === 'active' ? 'Đang hoạt động' : 'Đã hủy',
      'Người phụ trách (PIC)': neutralizeSpreadsheetCell(op.picName || ''),
      'Nhân sự phân công': neutralizeSpreadsheetCell(uniqueUsers || 'Chưa phân công'),
      'Link Google Maps': neutralizeSpreadsheetCell(getGoogleMapsOpenUrl(op)),
      'Ghi chú': neutralizeSpreadsheetCell(op.notes || ''),
    };
  });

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

  const allocationRows: Array<Record<string, unknown>> = [];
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

    allocationRows.push({
      STT: rowIdx++,
      'Nhân sự': neutralizeSpreadsheetCell(user.internalName),
      'Khách hàng': neutralizeSpreadsheetCell(op.customerName),
      'Địa điểm': neutralizeSpreadsheetCell(op.locationName),
      'Trạng thái lịch': op.status === 'active' ? 'Hoạt động' : 'Đã hủy',
      'Số ngày tại địa điểm': dayCount,
      'Chi tiết ngày & buổi': detailText,
      'Xác nhận': statusText,
      'Ghi chú báo bận': neutralizeSpreadsheetCell(busyNotes),
      'Cảnh báo trùng': hasConflict ? 'CÓ TRÙNG LỊCH' : 'Không',
    });
  }

  // Sheet 3: Staff total day summary
  const conflictCountByUser = new Map<string, number>();
  for (const c of conflicts) {
    conflictCountByUser.set(c.userId, (conflictCountByUser.get(c.userId) || 0) + 1);
  }

  const staffSummaryRows = users
    .filter((u) => u.isActive)
    .map((u, idx) => {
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

      return {
        STT: idx + 1,
        'Nhân sự': neutralizeSpreadsheetCell(u.internalName),
        'Tên đăng nhập': neutralizeSpreadsheetCell(u.username),
        'Bộ phận': neutralizeSpreadsheetCell(u.department || '-'),
        'Tổng ngày công': totalDays,
        'Số địa điểm': totalSites,
        'Buổi đã xác nhận': confirmedSlots,
        'Buổi chờ xác nhận': pendingSlots,
        'Buổi báo bận': busySlots,
        'Cảnh báo trùng': conflictCountByUser.get(u.id) || 0,
      };
    });

  const wb = XLSX.utils.book_new();
  const ws1 = XLSX.utils.json_to_sheet(openingRows.length ? openingRows : [{ 'Thông báo': 'Chưa có dữ liệu lịch khai trương' }]);
  const ws2 = XLSX.utils.json_to_sheet(allocationRows.length ? allocationRows : [{ 'Thông báo': 'Chưa có phân công nhân sự' }]);
  const ws3 = XLSX.utils.json_to_sheet(staffSummaryRows.length ? staffSummaryRows : [{ 'Thông báo': 'Chưa có dữ liệu nhân sự' }]);

  ws1['!cols'] = [{ wch: 5 }, { wch: 22 }, { wch: 24 }, { wch: 36 }, { wch: 28 }, { wch: 14 }, { wch: 16 }, { wch: 30 }, { wch: 38 }, { wch: 36 }];
  ws2['!cols'] = [{ wch: 5 }, { wch: 22 }, { wch: 22 }, { wch: 24 }, { wch: 14 }, { wch: 16 }, { wch: 46 }, { wch: 15 }, { wch: 24 }, { wch: 16 }];
  ws3['!cols'] = [{ wch: 5 }, { wch: 22 }, { wch: 16 }, { wch: 18 }, { wch: 15 }, { wch: 14 }, { wch: 16 }, { wch: 16 }, { wch: 14 }, { wch: 14 }];

  XLSX.utils.book_append_sheet(wb, ws1, 'Lịch khai trương');
  XLSX.utils.book_append_sheet(wb, ws2, 'Phân bổ nhân sự');
  XLSX.utils.book_append_sheet(wb, ws3, 'Tổng hợp ngày công');

  const safeStamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `BaoCao_KhaiTruong_${safeStamp}.xlsx`);
  void dateWindowLabel;
}

export async function exportScheduleToPdf({
  openings,
  assignments,
  users,
  conflicts,
  dateWindowLabel,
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
  const generatedAt = new Date().toLocaleString('vi-VN');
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

  // Table 1: Openings
  const openingBody = openings.map((op, i) => {
    const opAsgs = assignmentsByOpening.get(op.id) || [];
    const effectiveDates = getOpeningEffectiveDates(op, opAsgs);
    const staffNames = Array.from(new Set(opAsgs.map((a) => userMap.get(a.userId)?.internalName || a.userId))).join(', ');
    return [
      String(i + 1),
      op.customerName,
      `${op.locationName}\n${op.address}`,
      formatDateRunsSummary(effectiveDates, true),
      op.status === 'active' ? 'Hoạt động' : 'Đã hủy',
      staffNames || 'Chưa phân công',
      op.notes || '-',
    ];
  });

  autoTable(doc, {
    startY: 32,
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

  const lastY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 90;

  doc.setFont(fontName, 'bold');
  doc.setFontSize(11);
  doc.text('CHI TIẾT PHÂN BỔ THEO NHÂN SỰ & SỐ NGÀY TẠI ĐỊA ĐIỂM', 14, lastY + 10);

  autoTable(doc, {
    startY: lastY + 14,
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
    doc.setFont(fontName, 'bold');
    doc.setFontSize(11);
    doc.setTextColor(185, 28, 28);
    doc.text('CẢNH BÁO TRÙNG LỊCH NHÂN SỰ', 14, afterY + 10);

    autoTable(doc, {
      startY: afterY + 14,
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

  const safeStamp = new Date().toISOString().slice(0, 10);
  doc.save(`BaoCao_KhaiTruong_${safeStamp}.pdf`);
}
