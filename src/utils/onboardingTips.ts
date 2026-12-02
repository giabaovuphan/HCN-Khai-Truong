import type { AppModuleId, TopWorkspace, UserRole } from '../shared/types.ts';
import { normalizeUserRole } from '../lib/firestoreValidation.ts';
import { roleLabel } from './scheduleUtils.ts';

export type OnboardingRoleGroup = 'staff' | 'manager' | 'admin';

export type OnboardingAppTab = 'schedule' | 'map' | 'notifications' | 'admin';

export type OnboardingTakeawayTab =
  | 'tk_attendance'
  | 'tk_kiosks'
  | 'tk_map'
  | 'tk_feedback'
  | 'notifications';

export interface OnboardingTipStep {
  id: string;
  targetId: string;
  fallbackTargetId?: string;
  requiredWorkspace?: TopWorkspace;
  requiredTab: OnboardingAppTab;
  requiredTakeawayTab?: OnboardingTakeawayTab;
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
    targetId: 'workspace-config-tab',
    fallbackTargetId: 'nav-schedule',
    requiredTab: 'schedule',
    title: 'Tab Cấu hình, phân quyền phân hệ & đơn vị',
    description:
      'Tab Cấu hình ở thanh phân hệ trên cùng tập trung quản lý Người dùng (cấp quyền Khai Trương / Quầy Takeaway và phân hệ mặc định), Danh mục Quán/Cửa hàng/Bộ phận, Duyệt Google, Nhật ký thao tác và Sao lưu dữ liệu.',
    actionHint: 'Bấm tab Cấu hình bên phải thanh phân hệ để quản trị người dùng, đơn vị và hệ thống.',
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

export interface InteractiveTourConfig {
  role: UserRole;
  canScheduleOpenings: boolean;
  allowedWorkspaces: AppModuleId[];
  canAccessConfigTab: boolean;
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

  const steps: OnboardingTipStep[] = [];

  if (hasOpening) {
    const roleWelcomeMap: Record<UserRole, { title: string; description: string; hint: string }> = {
      staff: {
        title: 'Chào mừng Nhân viên đến Khai Trương',
        description:
          'Bạn xem được lịch các điểm khai trương mình tham gia, đồng đội cùng điểm, bản đồ chỉ đường và tự quản lý lịch nghỉ (OFF) cá nhân.',
        hint: 'Thanh điều hướng giúp chuyển nhanh giữa Lịch trình, Bản đồ và Thông báo.',
      },
      shop_manager: {
        title: 'Chào mừng Quản lý quán',
        description: config.canScheduleOpenings
          ? 'Bạn quản lý đội ngũ khai trương theo Bộ phận, nhiều Cửa hàng được chọn hoặc nhân sự mình tạo; có quyền tạo & xếp lịch khai trương và báo off hộ.'
          : 'Bạn theo dõi toàn bộ lịch khai trương, báo/sửa lịch off hộ nhân sự và tạo mới/quản lý nhân viên thuộc Bộ phận hoặc Cửa hàng chung trong tab Cấu hình.',
        hint: 'Quản lý quán không gán quầy Takeaway mà tập trung điều phối nhân sự khai trương của mình.',
      },
      store_manager: {
        title: 'Chào mừng Quản lý cửa hàng',
        description: config.canScheduleOpenings
          ? 'Bạn phụ trách nhiều Cửa hàng được giao, các Quầy trực thuộc và nhân sự có ít nhất 1 Cửa hàng chung, đồng thời được phép xếp lịch khai trương.'
          : 'Bạn theo dõi toàn bộ lịch khai trương, báo lịch off hộ và quản lý quầy/nhân viên thuộc nhiều Cửa hàng được Admin hoặc Quản lý chuỗi giao.',
        hint: 'Phạm vi nhân sự và quầy của bạn tự động lọc theo tập Cửa hàng được phân công.',
      },
      chain_manager: {
        title: 'Chào mừng Quản lý chuỗi',
        description:
          'Bạn điều phối Khai Trương toàn chuỗi, đồng thời quản lý cụm nhiều Cửa hàng được giao cùng các Quản lý cửa hàng trực thuộc, Quầy Takeaway và nhân sự trong phạm vi.',
        hint: 'Lịch Khai Trương hiển thị toàn chuỗi, còn Quầy Takeaway và Nhân sự lọc theo các Cửa hàng bạn phụ trách.',
      },
      owner: {
        title: 'Chào mừng Owner',
        description:
          'Bạn giám sát và điều hành toàn chuỗi Khai Trương & Quầy Takeaway (xếp lịch, nhắc lịch 24h, xuất báo cáo Excel/PDF, xem mọi quầy và phản hồi).',
        hint: 'Tùy chỉnh giao diện, thông báo đẩy và phân hệ mặc định nằm ngay trong tab Thông báo.',
      },
      admin: {
        title: 'Chào mừng Quản trị viên',
        description:
          'Bạn có toàn quyền điều phối Khai Trương, Quầy Takeaway và toàn bộ tab Cấu hình (cấp phân hệ cho tài khoản, duyệt liên kết Google, Đơn vị, Nhật ký và Sao lưu).',
        hint: 'Chuyển nhanh giữa 3 không gian làm việc ngay trên thanh phân hệ ở đầu ứng dụng.',
      },
    };

    const intro = roleWelcomeMap[role];
    steps.push({
      id: `welcome-${role}`,
      targetId: 'nav-schedule',
      fallbackTargetId: 'workspace-opening-tab',
      requiredWorkspace: 'opening',
      requiredTab: 'schedule',
      title: intro.title,
      description: intro.description,
      actionHint: intro.hint,
      roles: [roleGroup],
    });

    steps.push({
      id: 'opening-toolbar',
      targetId: 'gantt-toolbar',
      requiredWorkspace: 'opening',
      requiredTab: 'schedule',
      title: 'Tìm kiếm, khung Tuần/Tháng & Lọc của tôi',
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
      requiredWorkspace: 'opening',
      requiredTab: 'map',
      title: 'Bản đồ các điểm khai trương sắp tới',
      description:
        'Quan sát phân bố các điểm đang hoạt động từ hôm nay trở đi (lịch đã qua tự ẩn), tự tách cụm khi điểm gần nhau và mở chỉ đường 1 chạm.',
      actionHint: 'Chạm vào điểm ghim để xem nhanh danh sách ngày và nhân sự phụ trách.',
      roles: [roleGroup],
    });

    steps.push({
      id: 'opening-notifications',
      targetId: 'replay-tips-card',
      fallbackTargetId: 'nav-notifications',
      requiredWorkspace: 'opening',
      requiredTab: 'notifications',
      title: 'Thông báo, Giao diện & Cẩm nang',
      description:
        'Bật thông báo nền 18:00, cấu hình chuông/pop-up riêng từng máy, đổi giao diện Sáng/Tối, chọn phân hệ mặc định và mở lại Tips hoặc Cẩm nang 6 vai trò.',
      actionHint: 'Nếu dùng iPhone/iPad, nhớ Thêm app vào Màn hình chính từ Safari trước.',
      roles: [roleGroup],
    });
  }

  if (hasTakeaway) {
    steps.push({
      id: 'takeaway-workspace',
      targetId: 'workspace-takeaway-tab',
      requiredWorkspace: 'takeaway',
      requiredTab: 'schedule',
      requiredTakeawayTab: 'tk_attendance',
      title: 'Phân hệ Quầy Takeaway — Chấm công & Ca',
      description:
        role === 'staff'
          ? 'Xem ca làm tại quầy, đọc & xác nhận Lưu ý điểm bán bắt buộc trước khi Check-in và đối chiếu vị trí GPS trong bán kính quầy.'
          : 'Xếp ca nhân sự theo khung ca từng quầy (tự cảnh báo trùng lịch Khai Trương), theo dõi giờ Check-in/Check-out thực tế và cờ cảnh báo ngoài vùng GPS.',
      actionHint: 'Luôn đứng gần quầy và bật quyền Định vị trước khi chấm công.',
      roles: [roleGroup],
    });

    steps.push({
      id: 'takeaway-kiosks',
      targetId: 'nav-tk_kiosks',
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
      requiredWorkspace: 'config',
      requiredTab: 'schedule',
      title: 'Tab Cấu hình theo đúng phạm vi vai trò',
      description:
        role === 'admin'
          ? 'Quản trị toàn hệ thống: cấp quyền đa phân hệ (Khai Trương / Takeaway) và nhiều Cửa hàng cho từng người, quản lý Đơn vị, Duyệt Google, Nhật ký và Sao lưu JSON.'
          : role === 'chain_manager'
          ? 'Quản lý Đơn vị trong cụm Cửa hàng được giao, tạo/sửa/khóa và phân công Cửa hàng cho Quản lý cửa hàng trực thuộc & Nhân viên, kèm bật/tắt cờ "Có thể đi khai trương".'
          : role === 'store_manager'
          ? 'Tạo mới, sửa thông tin cơ bản, phân công Cửa hàng trong phạm vi và khóa/mở khóa nhân viên trùng ít nhất 1 Cửa hàng chung; xem Nhật ký thao tác cá nhân.'
          : 'Tạo mới, sửa thông tin cơ bản và khóa/mở khóa nhân viên trùng Cửa hàng, cùng Bộ phận hoặc do bạn khởi tạo; xem Nhật ký thao tác và chỉnh giao diện cá nhân.',
      actionHint:
        role === 'admin'
          ? 'Nhớ tích chọn phân hệ "Quầy Takeaway" cho những nhân sự cần chấm công tại quầy.'
          : 'Tài khoản nhân viên do Quản lý tạo sẽ cần Admin duyệt gắn Google để đăng nhập.',
      roles: [roleGroup],
    });
  }

  steps.push({
    id: 'help-guide-btn-step',
    targetId: 'help-guide-btn',
    requiredWorkspace: hasOpening ? 'opening' : hasTakeaway ? 'takeaway' : 'config',
    requiredTab: 'schedule',
    title: 'Mở Cẩm nang 6 vai trò bất cứ lúc nào',
    description:
      'Bấm nút Trợ giúp ở thanh trên cùng để mở Cẩm nang chi tiết cho cả 3 phân hệ (Khai Trương, Quầy Takeaway, Cấu hình), mặc định đúng vai trò bạn và cho phép tra cứu chéo sang vai trò khác.',
    actionHint: 'Có ô tìm kiếm từ khóa giúp tra nhanh quy trình khi cần.',
    roles: [roleGroup],
  });

  return steps;
}

