export type OnboardingRoleGroup = 'staff' | 'manager' | 'admin';

export type OnboardingAppTab = 'schedule' | 'map' | 'notifications' | 'admin';

export interface OnboardingTipStep {
  id: string;
  targetId: string;
  fallbackTargetId?: string;
  requiredTab: OnboardingAppTab;
  title: string;
  description: string;
  actionHint: string;
  roles: OnboardingRoleGroup[];
}

export const ONBOARDING_TIPS_VERSION = 1;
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
      return { seen: true, version: ONBOARDING_TIPS_VERSION, seenAt: '' };
    }
    const parsed = JSON.parse(raw) as Partial<StoredOnboardingRecord> | null;
    if (!parsed || parsed.seen !== true) return null;
    return {
      seen: true,
      version: typeof parsed.version === 'number' ? parsed.version : ONBOARDING_TIPS_VERSION,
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
    targetId: 'nav-schedule',
    requiredTab: 'schedule',
    title: 'Chào mừng đến HCN Khai Trương',
    description:
      'Với vai trò Nhân viên, bạn xem được các điểm khai trương mình tham gia, đồng đội cùng điểm, bản đồ chỉ đường và tự quản lý lịch nghỉ cá nhân.',
    actionHint: 'Thanh điều hướng giúp bạn chuyển nhanh giữa Lịch trình, Bản đồ và Thông báo.',
    roles: ['staff'],
  },
  {
    id: 'welcome-manager',
    targetId: 'nav-schedule',
    requiredTab: 'schedule',
    title: 'Chào mừng đến HCN Khai Trương',
    description:
      'Với vai trò Quản lý, bạn theo dõi toàn bộ lịch trình của Quản lý và Nhân viên, điều phối điểm khai trương, xem xung đột và nhập hộ lịch off.',
    actionHint: 'Thanh điều hướng giúp chuyển nhanh giữa Lịch trình, Bản đồ và Thông báo.',
    roles: ['manager'],
  },
  {
    id: 'welcome-admin',
    targetId: 'nav-schedule',
    requiredTab: 'schedule',
    title: 'Chào mừng Quản trị viên',
    description:
      'Bạn có toàn quyền điều phối toàn bộ lịch trình Quản lý & Nhân viên, quản lý nhân sự, duyệt tài khoản tham gia và sao lưu dữ liệu.',
    actionHint: 'Dùng thanh điều hướng để chuyển qua lại giữa 4 phân hệ chính của ứng dụng.',
    roles: ['admin'],
  },
  {
    id: 'schedule-toolbar',
    targetId: 'gantt-toolbar',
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
    requiredTab: 'map',
    title: 'Bản đồ điểm khai trương',
    description:
      'Quan sát phân bố các điểm khai trương hiện tại và sắp tới trên bản đồ tương tác (các lịch đã qua được tự động ẩn) và mở nhanh chỉ đường Google Maps tới tận cửa hàng.',
    actionHint: 'Nhấn vào từng điểm ghim trên bản đồ để xem ngày diễn ra và nhân sự phụ trách.',
    roles: ['staff', 'manager', 'admin'],
  },
  {
    id: 'notifications-replay',
    targetId: 'replay-tips-card',
    fallbackTargetId: 'nav-notifications',
    requiredTab: 'notifications',
    title: 'Thông báo, Giao diện & Xem lại Tips',
    description:
      'Tại đây bạn có thể bật thông báo đẩy nền (kể cả trên iPhone Màn hình chính), nhận nhắc lịch 18:00 mỗi tối, đổi giao diện Sáng/Tối/Thiết bị và mở lại hướng dẫn này khi cần.',
    actionHint: 'Bấm nút "Xem lại hướng dẫn (Tips)" ngay trong thẻ này bất cứ lúc nào.',
    roles: ['staff', 'manager', 'admin'],
  },
  {
    id: 'admin-users',
    targetId: 'nav-admin',
    requiredTab: 'admin',
    title: 'Quản trị nhân sự & khóa an toàn',
    description:
      'Duyệt yêu cầu tham gia, liên kết Gmail nhân viên, phân quyền Quản lý / Nhân viên. Khi khóa tài khoản đang có lịch khai trương sắp tới, app sẽ cảnh báo danh sách lịch trước khi xác nhận.',
    actionHint: 'Chỉ tài khoản Quản trị viên mới thấy và thao tác được mục Tài khoản này.',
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
          'Với vai trò Quản lý (chế độ xem & lịch off), bạn theo dõi toàn bộ lịch trình của Quản lý và Nhân viên, xem cảnh báo trùng lịch và báo/sửa lịch off hộ nhân viên.',
      };
    }
    return step;
  });
}
