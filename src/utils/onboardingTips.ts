import type { AppModuleId, TopWorkspace, UserRole } from '../shared/types.ts';
import { normalizeUserRole } from '../lib/firestoreValidation.ts';
import { roleLabel } from './scheduleUtils.ts';

export type OnboardingRoleGroup = 'staff' | 'manager' | 'admin';

export type OnboardingHubMode =
  | 'home'
  | 'tasks'
  | 'profile'
  | 'payroll_config'
  | 'payroll_estimate'
  | 'my_salary'
  | 'unified_schedule'
  | 'checklist_audit'
  | 'catalog'
  | 'workspace';

export type OnboardingAppTab = 'schedule' | 'map' | 'notifications' | 'admin';

export type OnboardingTakeawayTab =
  | 'tk_attendance'
  | 'tk_salary'
  | 'tk_kiosks'
  | 'tk_map'
  | 'tk_feedback'
  | 'notifications';

export interface OnboardingTipStep {
  id: string;
  targetId: string;
  fallbackTargetId?: string;
  requiredHubMode?: OnboardingHubMode;
  requiredWorkspace?: TopWorkspace;
  requiredTab: OnboardingAppTab;
  requiredTakeawayTab?: OnboardingTakeawayTab;
  title: string;
  description: string;
  actionHint: string;
  roles: OnboardingRoleGroup[];
}

export const ONBOARDING_TIPS_VERSION = 6;
export const ONBOARDING_TIPS_STORAGE_PREFIX = 'hcn_onboarding_tips_v1:';

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

interface StoredOnboardingRecord {
  seen: boolean;
  version: number;
  seenAt: string;
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function resolveOnboardingRoleGroup(capabilities: {
  canManageSchedule: boolean;
  canManageUsers: boolean;
  canManageAssignedKiosks?: boolean;
}): OnboardingRoleGroup {
  if (capabilities.canManageUsers) return 'admin';
  if (capabilities.canManageSchedule || capabilities.canManageAssignedKiosks) return 'manager';
  return 'staff';
}

export function onboardingRoleLabel(roleGroup: OnboardingRoleGroup): string {
  if (roleGroup === 'admin') return 'Quản trị viên';
  if (roleGroup === 'manager') return 'Quản lý';
  return 'Nhân viên';
}

export function getOnboardingStorageKey(accountId: string): string {
  const safeId = String(accountId || '').trim().replace(/[^a-zA-Z0-9._-]/g, '_');
  return `${ONBOARDING_TIPS_STORAGE_PREFIX}${safeId || 'guest'}`;
}

export function readOnboardingRecord(
  accountId: string | null | undefined,
  storage: StorageLike | null = getDefaultStorage()
): StoredOnboardingRecord | null {
  const cleanId = String(accountId || '').trim();
  if (!cleanId || !storage) return null;
  try {
    const raw = storage.getItem(getOnboardingStorageKey(cleanId));
    if (!raw) return null;
    if (raw === '1') {
      return { seen: true, version: 1, seenAt: '' };
    }
    const parsed = JSON.parse(raw) as Partial<StoredOnboardingRecord> | null;
    if (!parsed || parsed.seen !== true) return null;
    return {
      seen: true,
      version: typeof parsed.version === 'number' ? parsed.version : 1,
      seenAt: typeof parsed.seenAt === 'string' ? parsed.seenAt : '',
    };
  } catch {
    return null;
  }
}

export function hasSeenOnboardingTips(
  accountId: string | null | undefined,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  const record = readOnboardingRecord(accountId, storage);
  return Boolean(record?.seen && record.version >= ONBOARDING_TIPS_VERSION);
}

export function getOnboardingTipsSeenAt(
  accountId: string | null | undefined,
  storage: StorageLike | null = getDefaultStorage()
): string | null {
  const record = readOnboardingRecord(accountId, storage);
  return record?.seenAt ? record.seenAt : null;
}

export function markOnboardingTipsSeen(
  accountId: string | null | undefined,
  storage: StorageLike | null = getDefaultStorage(),
  nowIso: string = new Date().toISOString()
): StoredOnboardingRecord | null {
  const cleanId = String(accountId || '').trim();
  if (!cleanId || !storage) return null;
  const payload: StoredOnboardingRecord = {
    seen: true,
    version: ONBOARDING_TIPS_VERSION,
    seenAt: nowIso,
  };
  try {
    storage.setItem(getOnboardingStorageKey(cleanId), JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private-mode write errors
  }
  return payload;
}

export function clearOnboardingTipsSeen(
  accountId: string | null | undefined,
  storage: StorageLike | null = getDefaultStorage()
): void {
  const cleanId = String(accountId || '').trim();
  if (!cleanId || !storage) return;
  try {
    storage.removeItem(getOnboardingStorageKey(cleanId));
  } catch {
    // Ignore storage errors
  }
}

const ALL_ONBOARDING_STEPS: OnboardingTipStep[] = [
  {
    id: 'welcome-staff',
    targetId: 'hub-home-tab',
    fallbackTargetId: 'nav-schedule',
    requiredHubMode: 'home',
    requiredTab: 'schedule',
    title: 'Trang chủ HCN Staff — Chấm công, Checklist & Hàng chờ trực tiếp',
    description:
      'Vào thẳng Trang chủ để Check-in/Check-out GPS kèm Checklist mở/đóng quầy, nhận hoặc gửi Đổi/Thay ca, xem Phiếu lương chính thức (PDF) và bấm các ô có badge để nhảy đúng việc cần xử lý.',
    actionHint: 'Dùng thanh Trang chủ · Tác vụ · Tin nhắn · Cá nhân hoặc Ctrl+K trên web để chuyển nhanh.',
    roles: ['staff'],
  },
  {
    id: 'welcome-manager',
    targetId: 'hub-home-tab',
    fallbackTargetId: 'nav-schedule',
    requiredHubMode: 'home',
    requiredTab: 'schedule',
    title: 'Trang chủ Quản lý — Hàng chờ badge & Tổng quan HRM 2 cột',
    description:
      'Theo dõi Tổng quan ca, Thẻ lương ngày dự kiến và Yêu cầu chờ duyệt kèm số đếm badge (Bổ sung công, Ứng lương, Đổi ca, Sự cố điểm bán, Phiếu lương báo sai sót). Hỗ trợ Ctrl+K tìm nhanh.',
    actionHint: 'Bấm badge chờ duyệt hoặc vào Tác vụ để mở thẳng đúng hàng chờ xử lý.',
    roles: ['manager'],
  },
  {
    id: 'welcome-admin',
    targetId: 'hub-home-tab',
    fallbackTargetId: 'nav-schedule',
    requiredHubMode: 'home',
    requiredTab: 'schedule',
    title: 'Trang chủ Quản trị viên — Điều hành & Chốt kỳ lương chính thức',
    description:
      'Quản trị toàn chuỗi với Trang chủ HRM 2 cột, Chuyên cần tháng Excel/PDF, Checklist quầy chuẩn, Chốt/Mở khóa kỳ lương tháng chính thức (khóa công/phụ cấp/ứng lương) và phân quyền 6 vai trò.',
    actionHint: 'Bấm Ctrl+K trên máy tính để mở nhanh mọi hàng chờ và chức năng.',
    roles: ['admin'],
  },
  {
    id: 'schedule-toolbar',
    targetId: 'gantt-toolbar',
    requiredHubMode: 'workspace',
    requiredTab: 'schedule',
    title: 'Tìm kiếm & chuyển khung Tuần / Tháng',
    description:
      'Chuyển nhanh chế độ xem Tuần (-3 / +4 ngày) hoặc cả Tháng, nhảy về Hôm nay, tìm theo tên điểm/nhân sự và lọc "Chỉ lịch của tôi" đồng bộ cả khi xuất Excel/PDF.',
    actionHint: 'Thử bấm Tuần / Tháng hoặc nhập tên cửa hàng, nhân sự vào ô tìm kiếm.',
    roles: ['staff', 'manager', 'admin'],
  },
  {
    id: 'create-opening',
    targetId: 'create-opening-btn',
    requiredHubMode: 'workspace',
    requiredTab: 'schedule',
    title: 'Tạo & điều phối điểm khai trương',
    description:
      'Dán link hoặc tọa độ Google Maps, chọn từng ngày khai trương rồi bấm Lưu và gán nhiều nhân sự theo từng buổi (Sáng, Chiều, Tối, Cả ngày). Hệ thống tự cảnh báo nếu trùng ca hoặc trùng lịch off.',
    actionHint: 'Bấm "Tạo lịch khai trương" bất cứ khi nào có điểm mới cần phân công.',
    roles: ['manager', 'admin'],
  },
  {
    id: 'gantt-board',
    targetId: 'gantt-board',
    requiredHubMode: 'workspace',
    requiredTab: 'schedule',
    title: 'Bảng Gantt & ô OFF tương tác',
    description:
      'Nhấn vào thanh sự kiện để xem địa chỉ, mở chỉ đường và Xác nhận / Báo bận ngay. Nhấn trực tiếp vào bất kỳ ô "OFF" nào để xem rõ buổi nghỉ và lý do.',
    actionHint: 'Kéo ngang trên bảng lịch để xem thêm các ngày lân cận.',
    roles: ['staff', 'manager', 'admin'],
  },
  {
    id: 'dayoff-action',
    targetId: 'dayoff-btn',
    fallbackTargetId: 'gantt-toolbar',
    requiredHubMode: 'workspace',
    requiredTab: 'schedule',
    title: 'Báo lịch off ghi nhận ngay',
    description:
      'Đăng ký nghỉ theo ngày và từng buổi (Sáng, Chiều, Tối hoặc Cả ngày). Hệ thống ghi nhận ngay, tự gộp buổi trùng cùng ngày và cho phép bấm biểu tượng bút để sửa trực tiếp.',
    actionHint: 'Quản lý và Admin có thể chọn báo hộ lịch off cho nhân sự khác.',
    roles: ['staff', 'manager', 'admin'],
  },
  {
    id: 'map-view',
    targetId: 'nav-map',
    requiredHubMode: 'workspace',
    requiredTab: 'map',
    title: 'Bản đồ điểm khai trương',
    description:
      'Quan sát phân bố các điểm khai trương hiện tại và sắp tới trên bản đồ tương tác (các lịch đã qua được tự động ẩn) và mở nhanh chỉ đường Google Maps tới tận cửa hàng.',
    actionHint: 'Nhấn vào từng điểm ghim trên bản đồ để xem ngày diễn ra và nhân sự phụ trách.',
    roles: ['staff', 'manager', 'admin'],
  },
  {
    id: 'notifications-replay',
    targetId: 'nav-notifications',
    fallbackTargetId: 'nav-notifications',
    requiredHubMode: 'workspace',
    requiredTab: 'notifications',
    title: 'Trung tâm Tin nhắn nội bộ, Kênh thông báo & Push 18:00',
    description:
      'Đặt ngay dưới Yêu cầu chờ duyệt trên thanh điều hướng: gộp tab Cá nhân, Nhóm chat, Kênh thông báo một chiều (chỉ Chủ nhóm/Quản trị viên gửi tin), Thông báo hệ thống/chi nhánh và Tin nhắn vận hành kèm Web Push 18:00.',
    actionHint: 'Để tự cập nhật ảnh đại diện, ngày sinh, SĐT hoặc đổi giao diện, hãy vào mục Cá nhân.',
    roles: ['staff', 'manager', 'admin'],
  },
  {
    id: 'admin-users',
    targetId: 'workspace-config-tab',
    fallbackTargetId: 'nav-schedule',
    requiredHubMode: 'workspace',
    requiredTab: 'schedule',
    title: 'Tab Cấu hình, Mã NV, Quản lý trực tiếp & Danh mục',
    description:
      'Tab Cấu hình tập trung quản lý Người dùng (cấp quyền phân hệ, gán Quản lý trực tiếp, cấu hình Mã NV tự tăng), Duyệt Google, Nhật ký thao tác và Sao lưu dữ liệu; nhóm Danh mục quản lý Đơn vị (gắn GPS & Quầy), Ca làm việc, Chức danh và Loại ngày nghỉ.',
    actionHint: 'Bấm tab Cấu hình hoặc mở nhóm Danh mục ngay phía trên Cấu hình.',
    roles: ['admin'],
  },
];

export function buildOnboardingStepsForRole(
  roleGroup: OnboardingRoleGroup,
  canScheduleOpenings: boolean = true
): OnboardingTipStep[] {
  return ALL_ONBOARDING_STEPS.filter((step) => {
    if (!step.roles.includes(roleGroup)) return false;
    if (roleGroup === 'manager' && !canScheduleOpenings && step.id === 'create-opening') {
      return false;
    }
    return true;
  }).map((step) => {
    if (roleGroup === 'manager' && !canScheduleOpenings && step.id === 'welcome-manager') {
      return {
        ...step,
        description:
          'Mặc định mở app tại Trang chủ với Tổng quan ngày, Yêu cầu chờ duyệt và điều phối nhân sự trực thuộc (chế độ xem lịch Khai Trương, báo/sửa lịch off hộ nhân viên và quản lý công đúng phạm vi được giao).',
      };
    }
    return step;
  });
}

export interface InteractiveTourConfig {
  role: UserRole;
  canScheduleOpenings: boolean;
  allowedWorkspaces: AppModuleId[];
  canAccessConfigTab: boolean;
  canManagePayrollConfig?: boolean;
  canApproveSalaryAdvances?: boolean;
}

export function onboardingExactRoleTitle(role: UserRole | string | null | undefined): string {
  return roleLabel(normalizeUserRole(role));
}

export function buildInteractiveTourSteps(config: InteractiveTourConfig): OnboardingTipStep[] {
  const role = normalizeUserRole(config.role);
  const roleGroup: OnboardingRoleGroup =
    role === 'admin'
      ? 'admin'
      : role === 'staff'
      ? 'staff'
      : 'manager';
  const hasOpening = config.allowedWorkspaces.includes('opening');
  const hasTakeaway = config.allowedWorkspaces.includes('takeaway');
  const canConfig = config.canAccessConfigTab;
  const canManagePayroll =
    typeof config.canManagePayrollConfig === 'boolean'
      ? config.canManagePayrollConfig
      : role !== 'staff';

  const steps: OnboardingTipStep[] = [];

  const homeIntroMap: Record<UserRole, { title: string; description: string; hint: string }> = {
    staff: {
      title: 'Trang chủ mặc định — Điểm xuất phát mỗi ngày',
      description:
        'Mọi tài khoản khi mở app đều vào thẳng Trang chủ. Tại đây bạn chấm công GPS 1 chạm, xem ca làm việc hôm nay, lịch khai trương sắp tới và lối tắt Lương của tôi (xem chi tiết tạm tính từng ca).',
      hint: 'Trên web, bạn có thể dùng menu bên trái có thể thu gọn hoặc nhấn Ctrl+K để mở nhanh bất kỳ mục nào.',
    },
    shop_manager: {
      title: 'Trang chủ Quản lý quán — Tổng quan HRM & Thẻ lương ngày',
      description: config.canScheduleOpenings
        ? 'Giao diện Trang chủ 2 cột mới hiển thị Tổng quan ca, thẻ Tổng lương ngày dự kiến và trạng thái Check-in/out theo ca của Nhân viên trực thuộc, đồng thời kết nối nhanh lịch Khai Trương.'
        : 'Giao diện Trang chủ 2 cột mới hiển thị Tổng quan ca, thẻ Tổng lương ngày dự kiến và danh sách Check-in/out từng ca của Nhân viên thuộc quyền quản lý trực tiếp.',
      hint: 'Quyền xem & tính lương của Quản lý quán áp dụng cho Nhân viên thuộc cửa hàng / quầy phụ trách.',
    },
    store_manager: {
      title: 'Trang chủ Quản lý cửa hàng — Tổng quan & Lương dự kiến',
      description: config.canScheduleOpenings
        ? 'Trang chủ 2 cột hiển thị Tổng quan ngày theo Cửa hàng phụ trách, thẻ Tổng lương ngày dự kiến (nhấn > để mở Bảng tính lương dự kiến cho Nhân viên cửa hàng) và lối tắt điều phối Khai Trương.'
        : 'Trang chủ 2 cột hiển thị Tổng quan ngày theo các Cửa hàng phụ trách, thẻ Tổng lương ngày dự kiến và bảng chấm công thời gian thực của Nhân viên trực thuộc.',
      hint: 'Dùng bộ lọc đơn vị + nút Lọc ngay trên đầu Trang chủ để kiểm tra nhanh từng Cửa hàng.',
    },
    chain_manager: {
      title: 'Trang chủ Quản lý chuỗi — Bao quát cụm CH & QL trực thuộc',
      description:
        'Trang chủ 2 cột tổng hợp Tổng quan ngày, thẻ Tổng lương ngày dự kiến cho các Cửa hàng thuộc chuỗi cùng Quản lý cửa hàng & Quản lý quán trực thuộc, đồng thời điều phối Khai Trương toàn chuỗi.',
      hint: 'Nhấn mũi tên > trên thẻ cam để mở Bảng tính lương dự kiến cho toàn cụm cửa hàng và quản lý trực thuộc.',
    },
    owner: {
      title: 'Trang chủ Owner — Giám sát & Tính lương toàn chuỗi',
      description:
        'Trang chủ 2 cột cung cấp Tổng quan ngày toàn hệ thống, thẻ Tổng lương ngày dự kiến theo thời gian thực, trạng thái ca trực và quyền xem/tính lương + chốt duyệt Cấp 2 cho toàn bộ nhân sự.',
      hint: 'Dùng thanh Tìm kiếm chức năng Ctrl+K hoặc bộ lọc đơn vị để đối chiếu nhanh từng cửa hàng.',
    },
    admin: {
      title: 'Trang chủ Quản trị viên — Toàn quyền điều hành HRM',
      description:
        'Mở app mặc định tại Trang chủ 2 cột mới với Tổng quan ngày, thẻ Tổng lương ngày dự kiến toàn hệ thống, Bảng tính lương dự kiến, Cấu hình lương, nhóm Khai Trương đầu danh mục Tác vụ và Quản trị 6 vai trò.',
      hint: 'Dùng thanh bên thu gọn hoặc phím tắt Ctrl+K để di chuyển tức thì trên phiên bản web.',
    },
  };

  const intro = homeIntroMap[role];
  steps.push({
    id: `welcome-${role}`,
    targetId: 'home-hero-card',
    fallbackTargetId: 'hub-home-tab',
    requiredHubMode: 'home',
    requiredTab: 'schedule',
    title: intro.title,
    description: intro.description,
    actionHint: intro.hint,
    roles: [roleGroup],
  });

  steps.push({
    id: 'hub-tasks-nav',
    targetId: 'hub-tasks-tab',
    fallbackTargetId: 'tasks-directory-header',
    requiredHubMode: 'tasks',
    requiredTab: 'schedule',
    title: 'Trung tâm Tác vụ — Badge đếm & Mở thẳng hàng chờ',
    description:
      'Các ô Tác vụ hiển thị số đếm badge theo đúng phạm vi của bạn (Duyệt công, Duyệt ứng lương, Đổi/Thay ca, Sự cố điểm bán, Phiếu lương cần xác nhận/báo sai sót). Bấm vào sẽ mở thẳng đúng hàng chờ đang cần xử lý.',
    actionHint: 'Bấm Ctrl+K trên web hoặc dùng thanh tìm nhanh ngay trong Tác vụ.',
    roles: [roleGroup],
  });

  steps.push({
    id: 'tasks-my-salary',
    targetId: 'task-item-my_salary',
    fallbackTargetId: 'tasks-directory-header',
    requiredHubMode: 'tasks',
    requiredTab: 'schedule',
    title: 'Lương của tôi — Phiếu lương chính thức PDF & Xác nhận',
    description:
      'Xem bảng công ca tạm tính và mục Phiếu lương chính thức đã chốt của bạn: tải bản PDF chi tiết, rồi bấm "Xác nhận" đúng số liệu hoặc "Báo sai sót" gửi Quản lý rà soát.',
    actionHint: 'Khi có phiếu lương mới chốt, badge cam hiện trực tiếp trên mục Lương của tôi.',
    roles: [roleGroup],
  });

  if (hasOpening || hasTakeaway) {
    steps.push({
      id: 'tasks-unified-schedule',
      targetId: 'task-item-unified_schedule',
      fallbackTargetId: 'hub-tasks-tab',
      requiredHubMode: 'tasks',
      requiredTab: 'schedule',
      title: 'Lịch tổng hợp — Gộp Khai Trương, HRM & Ngày OFF',
      description:
        role === 'staff'
          ? 'Xem toàn bộ ca trực HRM (Quán / Cửa hàng / Quầy), điểm Khai Trương và ngày OFF của bạn trên cùng 1 lịch Tuần hoặc Tháng, tự cảnh báo trùng lịch và mở nhanh bản đồ.'
          : 'Hợp nhất lịch Khai Trương, lịch trực HRM và ngày OFF theo Tuần/Tháng, lọc theo Quán/Cửa hàng/Nhân sự/Trùng lịch và xuất báo cáo Excel chỉ với 1 chạm.',
      actionHint: 'Chọn Lịch tổng hợp trong Tác vụ hoặc trên thanh menu để đối chiếu chéo toàn đội.',
      roles: [roleGroup],
    });
  }

  if (hasTakeaway) {
    steps.push({
      id: 'tasks-checklist-audit',
      targetId: 'task-item-tk_checklists',
      fallbackTargetId: 'hub-tasks-tab',
      requiredHubMode: 'tasks',
      requiredTab: 'schedule',
      title: 'Giám sát Checklist Quầy theo ngày & sự cố',
      description:
        role === 'staff'
          ? 'Tra cứu lại lịch sử Checklist mở quầy và đóng ca theo từng ngày làm việc của bạn cùng trạng thái sự cố đã báo.'
          : 'Theo dõi tỷ lệ hoàn thành Checklist mở quầy / đóng ca theo Cửa hàng, Quầy và khoảng ngày; lọc ngay các ca Thiếu checklist hoặc Có báo sự cố để xử lý kịp thời.',
      actionHint: 'Bấm trực tiếp vào từng dòng để xem chi tiết từng mục kiểm tra hoặc nhảy sang sự cố điểm bán.',
      roles: [roleGroup],
    });
  }

  if (canManagePayroll) {
    steps.push({
      id: 'tasks-payroll-config',
      targetId: 'task-item-payroll_estimate',
      fallbackTargetId: 'task-item-payroll_config',
      requiredHubMode: 'tasks',
      requiredTab: 'schedule',
      title: 'Cấu hình lương & Chốt kỳ lương tháng chính thức',
      description:
        role === 'admin' || role === 'owner' || role === 'chain_manager'
          ? 'Trong Bảng tính lương dự kiến, bạn có thể Chốt kỳ lương tháng chính thức theo từng Cửa hàng (tự động khóa sửa công, phụ cấp và ứng lương tháng đó), Mở khóa kèm lý do khi cần điều chỉnh và lọc nhanh các phiếu báo sai sót.'
          : 'Quản lý Cấu hình lương & Bảng tính lương dự kiến cho Nhân viên thuộc các Cửa hàng / quầy bạn phụ trách. Tháng đã được Chủ đầu tư/QL chuỗi/Admin chốt kỳ sẽ tự động khóa an toàn.',
      actionHint: 'Bấm badge đỏ/cam trên Bảng tính lương dự kiến để lọc thẳng các phiếu báo sai sót.',
      roles: [roleGroup],
    });
  }

  if (hasOpening) {
    steps.push({
      id: 'opening-toolbar',
      targetId: 'gantt-toolbar',
      requiredHubMode: 'workspace',
      requiredWorkspace: 'opening',
      requiredTab: 'schedule',
      title: 'Khai Trương — Tìm kiếm, Tuần/Tháng & Lọc của tôi',
      description:
        'Chuyển khung Tuần (-3 / +4 ngày) hoặc Tháng, nhảy về Hôm nay, tìm theo điểm/nhân sự và bật "Chỉ lịch của tôi" đồng bộ với xuất Excel/PDF.',
      actionHint: 'Thử bấm Tuần / Tháng hoặc gõ tên cửa hàng, nhân sự vào ô tìm kiếm.',
      roles: [roleGroup],
    });

    if (config.canScheduleOpenings) {
      steps.push({
        id: 'opening-create',
        targetId: 'create-opening-btn',
        fallbackTargetId: 'gantt-toolbar',
        requiredHubMode: 'workspace',
        requiredWorkspace: 'opening',
        requiredTab: 'schedule',
        title: 'Tạo & điều phối điểm khai trương',
        description:
          'Dán link Google Maps, chọn từng ngày rời rạc trên lịch rồi gán nhân sự có cờ "Có thể đi khai trương" theo từng buổi. Hệ thống tự cảnh báo trùng ca Takeaway hoặc ngày nghỉ.',
        actionHint: 'Bấm "Tạo lịch khai trương" bất cứ khi nào phát sinh điểm mới.',
        roles: [roleGroup],
      });
    }

    steps.push({
      id: 'opening-gantt',
      targetId: 'gantt-board',
      requiredHubMode: 'workspace',
      requiredWorkspace: 'opening',
      requiredTab: 'schedule',
      title: 'Bảng Gantt & Xác nhận từng ngày',
      description:
        'Chạm thanh sự kiện để mở Google Maps, xem đồng đội và Xác nhận / Báo bận theo từng ngày hoặc cả đợt. Nhân sự đã hết lịch từ hôm nay trở đi được gom gọn xuống cuối bảng.',
      actionHint: 'Chạm trực tiếp vào ô "OFF" bất kỳ để xem buổi nghỉ và lý do.',
      roles: [roleGroup],
    });

    steps.push({
      id: 'opening-dayoff',
      targetId: 'dayoff-btn',
      fallbackTargetId: 'gantt-toolbar',
      requiredHubMode: 'workspace',
      requiredWorkspace: 'opening',
      requiredTab: 'schedule',
      title: 'Báo lịch off theo buổi',
      description:
        'Đăng ký nghỉ theo ngày và từng buổi (Sáng, Chiều, Tối, Cả ngày). Các buổi cùng ngày được tự gộp và có thể sửa lại trực tiếp.',
      actionHint:
        role === 'staff'
          ? 'Đăng ký sớm ngày nghỉ để Quản lý nắm thông tin khi xếp lịch.'
          : 'Các cấp Quản lý và Admin có thể chọn báo/sửa lịch off hộ nhân sự khác.',
      roles: [roleGroup],
    });

    if (config.canScheduleOpenings) {
      steps.push({
        id: 'opening-remind-24h',
        targetId: 'remind-24h-btn',
        fallbackTargetId: 'remind-24h-btn-mobile',
        requiredHubMode: 'workspace',
        requiredWorkspace: 'opening',
        requiredTab: 'schedule',
        title: 'Nhắc xác nhận ca trong 24 giờ tới',
        description:
          'Quét toàn bộ ca đang diễn ra hoặc bắt đầu trong 24 giờ tới chưa được xác nhận, xem trước danh sách rồi gửi thông báo đẩy Web Push đồng loạt.',
        actionHint: 'Dùng nút Nhắc lịch trước giờ chốt quân đi điểm.',
        roles: [roleGroup],
      });
    }

    steps.push({
      id: 'opening-map',
      targetId: 'nav-map',
      requiredHubMode: 'workspace',
      requiredWorkspace: 'opening',
      requiredTab: 'map',
      title: 'Bản đồ các điểm khai trương sắp tới',
      description:
        'Quan sát phân bố các điểm đang hoạt động từ hôm nay trở đi (lịch đã qua tự ẩn), tự tách cụm khi điểm gần nhau và mở chỉ đường 1 chạm.',
      actionHint: 'Chạm vào điểm ghim để xem nhanh danh sách ngày và nhân sự phụ trách.',
      roles: [roleGroup],
    });
  }

  if (hasTakeaway) {
    steps.push({
      id: 'takeaway-workspace',
      targetId: 'workspace-takeaway-tab',
      fallbackTargetId: 'hub-tasks-tab',
      requiredHubMode: 'workspace',
      requiredWorkspace: 'takeaway',
      requiredTab: 'schedule',
      requiredTakeawayTab: 'tk_attendance',
      title: 'Chấm công GPS, Checklist quầy, Chuyên cần & Duyệt hàng loạt',
      description:
        role === 'staff'
          ? 'Check-in / Check-out GPS kèm xác nhận Lưu ý điểm bán và Checklist mở quầy / đóng ca (báo sự cố trực tiếp nếu hỏng thiết bị/thiếu vật tư), gửi bổ sung công và ứng lương 2 cấp.'
          : 'Theo dõi log công GPS kèm lịch sử Checklist từng ca, xem Chuyên cần tháng (Excel/PDF), lọc nhanh theo Cửa hàng và tích chọn Duyệt hàng loạt / Từ chối hàng loạt bổ sung công và ứng lương.',
      actionHint:
        role === 'staff'
          ? 'Luôn đứng trong bán kính GPS quầy và hoàn tất Checklist trước khi vào/kết thúc ca.'
          : 'Dùng bộ lọc Cửa hàng và ô chọn "Chọn tất cả hợp lệ" trên hàng chờ để xử lý nhanh cuối ngày.',
      roles: [roleGroup],
    });

    steps.push({
      id: 'takeaway-shift-swap',
      targetId: 'nav-tk_shift_swap',
      fallbackTargetId: 'hub-tasks-tab',
      requiredHubMode: 'workspace',
      requiredWorkspace: 'takeaway',
      requiredTab: 'schedule',
      requiredTakeawayTab: 'tk_attendance',
      title: 'Đổi / Thay ca & Duyệt hàng loạt theo Cửa hàng',
      description:
        role === 'staff'
          ? 'Gửi đề xuất Thay ca (1 chiều) hoặc Đổi ca (2 chiều) với đồng nghiệp cùng quầy/cửa hàng, hoặc bấm Nhận ca khi có lời mời mới.'
          : 'Lọc yêu cầu Đổi / Thay ca theo Cửa hàng, tích chọn nhiều phiếu hợp lệ để Duyệt hàng loạt hoặc Từ chối hàng loạt (tự động khóa nếu kỳ lương tháng đã chốt).',
      actionHint: 'Mở nhanh từ mục Đổi / Thay ca trong Tác vụ hoặc Thanh bên.',
      roles: [roleGroup],
    });

    steps.push({
      id: 'takeaway-kiosks',
      targetId: 'nav-tk_kiosks',
      fallbackTargetId: 'hub-tasks-tab',
      requiredHubMode: 'workspace',
      requiredWorkspace: 'takeaway',
      requiredTab: 'schedule',
      requiredTakeawayTab: 'tk_kiosks',
      title: 'Phân ca — Sao chép lịch tuần & Mẫu Checklist',
      description:
        role === 'staff'
          ? 'Tra cứu lịch trực tại các Quầy thuộc phạm vi tham gia, khung giờ ca, địa chỉ và quy định Lưu ý điểm bán.'
          : 'Phân ca trực nhanh theo Quầy & Ca làm việc, dùng nút Sao chép lịch tuần để nhân bản ca nhanh và cấu hình Mẫu Checklist mở quầy / đóng ca. Quản lý thông tin & GPS Quầy tại Danh mục -> Đơn vị.',
      actionHint: 'Checklist báo sự cố sẽ tự động tạo Phản hồi điểm bán gửi Quản lý.',
      roles: [roleGroup],
    });

    steps.push({
      id: 'takeaway-feedback',
      targetId: 'nav-tk_feedback',
      fallbackTargetId: 'hub-tasks-tab',
      requiredHubMode: 'workspace',
      requiredWorkspace: 'takeaway',
      requiredTab: 'schedule',
      requiredTakeawayTab: 'tk_feedback',
      title: 'Phản hồi điểm bán & Badge sự cố chưa xong',
      description:
        role === 'staff'
          ? 'Gửi nhanh sự cố thiếu vật tư hoặc hỏng thiết bị tại quầy (hoặc tự tạo từ Checklist) để Quản lý nắm thông tin kịp thời.'
          : 'Tiếp nhận sự cố từ quầy hoặc Checklist báo sự cố; bấm trực tiếp badge trên Tác vụ để mở đúng danh sách sự cố chưa xong.',
      actionHint: 'Mỗi phản hồi luôn gắn rõ Quầy để dễ truy vết và tổng hợp.',
      roles: [roleGroup],
    });
  }

  if (canConfig) {
    steps.push({
      id: 'config-workspace',
      targetId: 'workspace-config-tab',
      fallbackTargetId: 'hub-tasks-tab',
      requiredHubMode: 'workspace',
      requiredWorkspace: 'config',
      requiredTab: 'schedule',
      title: 'Tab Cấu hình, Mã NV & Gán Quản lý trực tiếp',
      description:
        role === 'admin'
          ? 'Quản trị toàn hệ thống: cấp phân hệ (Khai Trương / Công việc), cấu hình Mã nhân viên (Mã NV) tự tăng, gán Quản lý trực tiếp để phân quyền lương/chấm công, quản lý nhóm Danh mục (Đơn vị, Ca làm việc, Chức danh, Loại ngày nghỉ), Duyệt Google, Nhật ký và Sao lưu JSON.'
          : role === 'owner'
          ? 'Khởi tạo và chỉnh quyền người dùng cấp dưới, cấp phân hệ truy cập và duyệt gán tài khoản Google đang chờ duyệt vào hồ sơ chưa liên kết.'
          : role === 'chain_manager'
          ? 'Quản lý nhóm Danh mục (Đơn vị, Ca làm việc, Chức danh, Loại ngày nghỉ), khởi tạo cấp dưới trong chuỗi, cấp phân hệ từ Quản lý cửa hàng trở xuống và duyệt gán tài khoản Google chờ duyệt vào hồ sơ chưa liên kết thuộc phạm vi.'
          : role === 'store_manager'
          ? 'Khởi tạo Quản lý quán và Nhân viên trong các Cửa hàng quản lý, chỉnh thông tin cơ bản và khóa/mở khóa trong phạm vi.'
          : 'Khởi tạo Nhân viên mới trong Quán đang phụ trách, sửa thông tin cơ bản và khóa/mở khóa nhân viên thuộc quán.',
      actionHint:
        role === 'admin' || role === 'owner' || role === 'chain_manager'
          ? 'Tài khoản Google chờ duyệt có thể gán trực tiếp vào hồ sơ nhân sự chưa liên kết tại Duyệt Google & Nhật ký.'
          : 'Hồ sơ nhân viên mới tạo sẽ được Quản lý chuỗi / Chủ đầu tư / Admin duyệt gán tài khoản Google khi đăng nhập.',
      roles: [roleGroup],
    });
  }

  if (hasOpening || hasTakeaway) {
    steps.push({
      id: 'messages-hub-step',
      targetId: 'nav-notifications',
      fallbackTargetId: 'hub-home-tab',
      requiredHubMode: 'workspace',
      requiredWorkspace: hasOpening ? 'opening' : 'takeaway',
      requiredTab: 'notifications',
      requiredTakeawayTab: !hasOpening && hasTakeaway ? 'notifications' : undefined,
      title: 'Trung tâm Tin nhắn — Cá nhân, Nhóm & Kênh thông báo',
      description:
        role === 'staff'
          ? 'Truy cập nhanh ngay dưới Yêu cầu chờ duyệt: lọc tab Cá nhân, tham gia nhóm, theo dõi Kênh thông báo một chiều (chỉ đọc, không nhắn/phản hồi), gửi ảnh nhanh, ghim tin quan trọng và Tắt tiếng hội thoại.'
          : 'Bấm nút + để mở Tác vụ gồm Tin nhắn mới, Tạo nhóm mới (2 bước có ảnh đại diện), Tạo kênh thông báo một chiều (chỉ Chủ nhóm/Quản trị viên được gửi tin) và Thông báo Hệ thống / Chi nhánh.',
      actionHint:
        role === 'staff'
          ? 'Bấm nút + để mở Tin nhắn mới hoặc bấm biểu tượng chuông để Tắt/Bật tiếng.'
          : 'Trong Kênh thông báo, Chủ nhóm có thể cấp quyền Quản trị viên gửi tin cho thành viên được chọn.',
      roles: [roleGroup],
    });
  }

  steps.push({
    id: 'profile-preferences-step',
    targetId: 'profile-replay-tips',
    fallbackTargetId: 'hub-profile-tab',
    requiredHubMode: 'profile',
    requiredTab: 'schedule',
    title: 'Mục Cá nhân — Hồ sơ tự cập nhật, Ảnh đại diện & Giao diện',
    description:
      'Tự cập nhật ảnh đại diện (đồng bộ tại Tin nhắn, Cá nhân, Thanh tiêu đề và Nhân sự), ngày tháng năm sinh, số điện thoại và giới thiệu bản thân; kèm chọn phân hệ mặc định, đổi giao diện Sáng/Tối/Thiết bị, xóa cache PWA và mở lại Hướng dẫn nhanh.',
    actionHint: 'Thiết lập Web Push 18:00 và chuông báo nằm tại mục Tin nhắn -> Tin nhắn vận hành.',
    roles: [roleGroup],
  });

  steps.push({
    id: 'help-guide-btn-step',
    targetId: 'help-guide-btn',
    fallbackTargetId: 'hub-home-tab',
    requiredHubMode: 'home',
    requiredTab: 'schedule',
    title: 'Mở Cẩm nang 6 vai trò bất cứ lúc nào',
    description:
      'Bấm nút Trợ giúp ở thanh tiêu đề trên cùng để mở Cẩm nang chi tiết cho toàn bộ 6 vai trò và mọi tính năng mới (Trang chủ, Tác vụ, Lương bảo mật, Chấm công, Khai Trương, Cấu hình).',
    actionHint: 'Hoàn tất hướng dẫn để bắt đầu làm việc ngay tại Trang chủ.',
    roles: [roleGroup],
  });

  return steps;
}
