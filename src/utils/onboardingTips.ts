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

export const ONBOARDING_TIPS_VERSION = 3;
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
    title: 'Trang chủ mặc định HCN Staff (Web & Di động)',
    description:
      'Mỗi khi mở app, bạn vào thẳng Trang chủ để chấm công GPS 1 chạm, xem ca hôm nay, lịch khai trương và mở nhanh mục Lương của tôi (kèm bảng tính công theo ca). Trên bản web có thêm thanh tìm kiếm nhanh Ctrl+K.',
    actionHint: 'Dùng thanh Trang chủ · Tác vụ · Thông báo · Cá nhân hoặc Ctrl+K trên web để chuyển nhanh.',
    roles: ['staff'],
  },
  {
    id: 'welcome-manager',
    targetId: 'hub-home-tab',
    fallbackTargetId: 'nav-schedule',
    requiredHubMode: 'home',
    requiredTab: 'schedule',
    title: 'Trang chủ Quản lý — Giao diện HRM Web mới',
    description:
      'Mặc định mở app tại Trang chủ với giao diện 2 cột trên web: Thống kê ca & 8 chỉ số chuyên cần bên trái, thẻ Tổng lương ngày dự kiến & Trạng thái chấm công từng ca bên phải. Hỗ trợ thanh bên thu gọn và Ctrl+K.',
    actionHint: 'Mở Tác vụ (nhóm Khai Trương nằm đầu tiên) để vào Lịch, Bản đồ, Nhắc 24h và Bảng tính lương dự kiến.',
    roles: ['manager'],
  },
  {
    id: 'welcome-admin',
    targetId: 'hub-home-tab',
    fallbackTargetId: 'nav-schedule',
    requiredHubMode: 'home',
    requiredTab: 'schedule',
    title: 'Trang chủ Quản trị viên — Tổng quan HRM toàn chuỗi',
    description:
      'Mở app tại Trang chủ với Tổng quan ngày toàn chuỗi, thẻ Tổng lương ngày dự kiến, danh sách ca trực theo quầy, Cấu hình lương & Bảng tính lương dự kiến toàn hệ thống cùng phân quyền 6 vai trò.',
    actionHint: 'Bấm Ctrl+K trên máy tính để tìm nhanh bất kỳ tính năng nào trong hệ thống.',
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
    title: 'Thông báo, Push 18:00 & Chuông báo thiết bị',
    description:
      'Tại đây bạn xem hộp thư xác nhận ca, bật thông báo đẩy nền (kể cả trên iPhone Màn hình chính), nhận nhắc lịch 18:00 mỗi tối và tùy chỉnh pop-up/chuông/rung cho riêng thiết bị này.',
    actionHint: 'Để đổi giao diện Sáng/Tối/Thiết bị hoặc mở lại Tips nhanh, hãy vào mục Cá nhân.',
    roles: ['staff', 'manager', 'admin'],
  },
  {
    id: 'admin-users',
    targetId: 'workspace-config-tab',
    fallbackTargetId: 'nav-schedule',
    requiredHubMode: 'workspace',
    requiredTab: 'schedule',
    title: 'Tab Cấu hình, Mã NV, Quản lý trực tiếp & Đơn vị',
    description:
      'Tab Cấu hình tập trung quản lý Người dùng (cấp quyền phân hệ, gán Quản lý trực tiếp, cấu hình Mã NV tự tăng), Danh mục Đơn vị, Duyệt Google, Nhật ký thao tác và Sao lưu dữ liệu.',
    actionHint: 'Bấm tab Cấu hình hoặc vào Tác vụ -> Nhân sự & Mã NV để quản trị hệ thống.',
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
    title: 'Trung tâm Tác vụ — Nhóm Khai Trương đặt lên hàng đầu',
    description:
      'Trong Tác vụ, toàn bộ nghiệp vụ Khai Trương (Lịch, Bản đồ, Tạo lịch, Báo lịch off, Nhắc xác nhận 24h) được tách thành nhóm riêng ngay đầu danh sách, tiếp theo là Chấm công, Lương & Cấu hình.',
    actionHint: 'Bấm Ctrl+K trên web hoặc dùng thanh tìm nhanh ngay trong Tác vụ để lọc tức thì.',
    roles: [roleGroup],
  });

  steps.push({
    id: 'tasks-my-salary',
    targetId: 'task-item-my_salary',
    fallbackTargetId: 'tasks-directory-header',
    requiredHubMode: 'tasks',
    requiredTab: 'schedule',
    title: 'Lương của tôi — Công ca tạm tính & Minh bạch tuyệt đối',
    description:
      'Xem lương chỉ đọc của riêng bạn kèm chi tiết tạm tính từng ca đã xếp/đã chấm, ngày công chuẩn, đơn giá 3 ca, phụ cấp, thưởng, khấu trừ và ứng lương. Chỉ bạn và cấp quản lý phụ trách theo phân tầng mới xem được.',
    actionHint: 'Mở trực tiếp từ Tác vụ hoặc mục Lương & Tính lương trên thanh bên.',
    roles: [roleGroup],
  });

  if (canManagePayroll) {
    steps.push({
      id: 'tasks-payroll-config',
      targetId: 'task-item-payroll_config',
      fallbackTargetId: 'tasks-directory-header',
      requiredHubMode: 'tasks',
      requiredTab: 'schedule',
      title: 'Cấu hình lương & Bảng tính lương dự kiến phân tầng 4 cấp',
      description:
        role === 'admin' || role === 'owner'
          ? 'Thiết lập đơn giá và mở Bảng tính lương dự kiến (xuất CSV) cho toàn hệ thống. Phân tầng quyền xem/tính lương: Admin & Owner (tất cả) → Quản lý chuỗi (cửa hàng chuỗi + QL cửa hàng/QL quán/NV) → QL cửa hàng/QL quán (NV thuộc CH).'
          : role === 'chain_manager'
          ? 'Quản lý Cấu hình lương & Bảng tính lương dự kiến cho các Cửa hàng thuộc chuỗi, bao gồm cả Quản lý cửa hàng, Quản lý quán và Nhân viên trực thuộc chuỗi bạn phụ trách.'
          : 'Quản lý Cấu hình lương & Bảng tính lương dự kiến cho Nhân viên thuộc các Cửa hàng / quầy bạn quản lý (tự động tách biệt dữ liệu của cấp quản lý khác).',
      actionHint: 'Bấm từ Tác vụ hoặc mũi tên > trên thẻ cam Tổng lương ngày dự kiến tại Trang chủ.',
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
      fallbackTargetId: 'nav-tk_attendance',
      requiredHubMode: 'workspace',
      requiredWorkspace: 'takeaway',
      requiredTab: 'schedule',
      requiredTakeawayTab: 'tk_attendance',
      title: 'Quầy Takeaway — Chấm công GPS, Bổ sung công & Ứng lương',
      description:
        role === 'staff'
          ? 'Check-in / Check-out GPS sau khi đọc Lưu ý điểm bán, gửi đề xuất bổ sung công khi quên chấm hoặc làm phát sinh và gửi yêu cầu ứng lương qua quy trình duyệt 2 cấp.'
          : role === 'owner' || role === 'admin'
          ? 'Quản lý chấm công toàn hệ thống, xem/sửa công cho nhân viên, duyệt bổ sung công và thực hiện duyệt chốt Cấp 2 + Chi trả cho các yêu cầu ứng lương.'
          : 'Xếp ca, kiểm tra chấm công GPS và chỉ can thiệp công (thêm/sửa/xóa/duyệt bổ sung công) cho nhân viên thuộc quyền quản lý trực tiếp; đồng thời duyệt Cấp 1 các đề xuất ứng lương.',
      actionHint: 'Luôn đứng trong bán kính GPS quầy và bật quyền Định vị trước khi chấm công.',
      roles: [roleGroup],
    });

    steps.push({
      id: 'takeaway-kiosks',
      targetId: 'nav-tk_kiosks',
      requiredHubMode: 'workspace',
      requiredWorkspace: 'takeaway',
      requiredTab: 'schedule',
      requiredTakeawayTab: 'tk_kiosks',
      title: 'Quản lý quầy & Lưu ý điểm bán',
      description:
        role === 'staff'
          ? 'Tra cứu thông tin các Quầy thuộc phạm vi tham gia, khung giờ ca, địa chỉ và quy định Lưu ý điểm bán.'
          : role === 'store_manager' || role === 'chain_manager'
          ? 'Quản lý các Quầy thuộc nhiều Cửa hàng được giao, cấu hình bán kính GPS (10m–5.000m), khung ca mẫu và Lưu ý điểm bán.'
          : 'Quản trị toàn bộ Quầy gom theo từng Cửa hàng, thiết lập tọa độ GPS, khung ca mẫu và nội dung Lưu ý điểm bán.',
      actionHint: 'Bán kính GPS linh hoạt giúp nhận biết chấm công đúng vị trí quầy.',
      roles: [roleGroup],
    });

    steps.push({
      id: 'takeaway-feedback',
      targetId: 'nav-tk_feedback',
      requiredHubMode: 'workspace',
      requiredWorkspace: 'takeaway',
      requiredTab: 'schedule',
      requiredTakeawayTab: 'tk_feedback',
      title: 'Phản hồi điểm bán theo quy trình',
      description:
        role === 'staff'
          ? 'Gửi nhanh sự cố thiếu vật tư hoặc hỏng thiết bị tại quầy để Quản lý nắm thông tin kịp thời.'
          : 'Tiếp nhận phản hồi từ nhân viên tại quầy và cập nhật trạng thái xử lý (Mới gửi → Đang xử lý → Đã giải quyết).',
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
          ? 'Quản trị toàn hệ thống: cấp phân hệ (Khai Trương / Takeaway), cấu hình Mã nhân viên (Mã NV) tự tăng, gán Quản lý trực tiếp để phân quyền lương/chấm công, quản lý Đơn vị, Duyệt Google, Nhật ký và Sao lưu JSON.'
          : role === 'chain_manager'
          ? 'Quản lý Đơn vị trong cụm Cửa hàng được giao, tạo/sửa/khóa QL cửa hàng trực thuộc & Nhân viên, gán Quản lý trực tiếp và bật/tắt cờ "Có thể đi khai trương".'
          : role === 'store_manager'
          ? 'Tạo mới, sửa thông tin cơ bản, phân công Cửa hàng trong phạm vi và khóa/mở khóa nhân viên trùng ít nhất 1 Cửa hàng chung; xem Nhật ký thao tác cá nhân.'
          : 'Tạo mới, sửa thông tin cơ bản và khóa/mở khóa nhân viên trùng Cửa hàng, cùng Bộ phận hoặc do bạn khởi tạo; xem Nhật ký thao tác cá nhân.',
      actionHint:
        role === 'admin'
          ? 'Gán đúng "Quản lý trực tiếp" hoặc Cửa hàng/Bộ phận để phân quyền chấm công và lương chính xác.'
          : 'Tài khoản nhân viên do Quản lý tạo sẽ cần Admin duyệt gắn Google để đăng nhập.',
      roles: [roleGroup],
    });
  }

  steps.push({
    id: 'profile-preferences-step',
    targetId: 'profile-replay-tips',
    fallbackTargetId: 'hub-profile-tab',
    requiredHubMode: 'profile',
    requiredTab: 'schedule',
    title: 'Mục Cá nhân — Giao diện, Phân hệ mặc định & Tips',
    description:
      'Quản lý thông tin hồ sơ, Mã NV, chọn phân hệ mặc định khi mở app, đổi giao diện Sáng/Tối/Thiết bị, kiểm tra phiên bản, làm mới cache PWA và mở lại Hướng dẫn nhanh. Thiết lập Web Push 18:00 và chuông báo nằm tại mục Thông báo.',
    actionHint: 'Mỗi cài đặt chỉ đặt ở một vị trí rõ ràng để bạn thao tác nhanh và không bị trùng lặp.',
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
