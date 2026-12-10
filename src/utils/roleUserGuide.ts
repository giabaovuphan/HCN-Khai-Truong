import type { AppModuleId, TopWorkspace, UserRole } from '../shared/types.ts';
import {
  APP_MODULES,
  canAccessConfigTabRole,
  canApproveGoogleLinkRole,
  canCreateStaffRole,
  canEditGoOpeningRole,
  canEditSchedulePermissionRole,
  defaultCanScheduleOpeningsForRole,
  normalizeUserRole,
} from './../lib/firestoreValidation.ts';
import { roleLabel } from './scheduleUtils.ts';

export type GuideWorkspaceFilter = 'all' | 'overview' | 'opening' | 'takeaway' | 'config';

export interface RoleGuideWorkflowStep {
  title: string;
  detail: string;
  tip?: string;
}

export interface RoleGuideWorkflowSection {
  id: string;
  workspace: Exclude<GuideWorkspaceFilter, 'all'>;
  title: string;
  subtitle: string;
  requiresModule?: AppModuleId | 'config';
  steps: RoleGuideWorkflowStep[];
}

export interface RoleGuideDefinition {
  role: UserRole;
  title: string;
  shortLabel: string;
  shortTagline: string;
  summary: string;
  defaultScheduleLabel: string;
  canGoOpeningPolicy: string;
  configAccessLabel: string;
  canDo: string[];
  restrictions: string[];
  workflows: RoleGuideWorkflowSection[];
}

export const ROLE_GUIDE_ORDER: UserRole[] = [
  'staff',
  'shop_manager',
  'store_manager',
  'chain_manager',
  'owner',
  'admin',
];

export const GUIDE_WORKSPACE_FILTERS: Array<{
  id: GuideWorkspaceFilter;
  label: string;
}> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'overview', label: 'Tổng quan & Quyền' },
  { id: 'opening', label: 'Khai Trương' },
  { id: 'takeaway', label: 'Quầy Takeaway' },
  { id: 'config', label: 'Cấu hình' },
];

const SHARED_LOGIN_WORKFLOW: RoleGuideWorkflowSection = {
  id: 'shared-auth-navigation',
  workspace: 'overview',
  title: 'Đăng nhập Google, Trang chủ mặc định & Điều hướng mới',
  subtitle: 'Áp dụng cho toàn bộ 6 vai trò ngay khi mở ứng dụng trên web hoặc PWA di động.',
  steps: [
    {
      title: 'Đăng nhập lần đầu & liên kết hồ sơ nhân sự',
      detail:
        'Bấm "Đăng nhập bằng Google". Nếu tài khoản Google chưa gắn vào hồ sơ, hệ thống sẽ mở biểu mẫu Gửi yêu cầu tham gia để Admin duyệt ghép vào hồ sơ nhân sự của bạn hoặc tạo mới.',
      tip: 'Nếu hồ sơ của bạn đã được Admin gán sẵn email Google, hệ thống tự động liên kết ở lần đăng nhập đầu tiên.',
    },
    {
      title: 'Mặc định mở app tại Trang chủ & Giao diện Web HRM mới (Ctrl+K)',
      detail:
        'Khi mở ứng dụng, tất cả 6 vai trò đều mặc định vào thẳng Trang chủ (trừ khi bấm trực tiếp từ thông báo đi tới lịch khai trương). Trên máy tính, menu trái có thể thu gọn kết hợp thanh tìm kiếm nhanh Ctrl+K và bố cục Trang chủ 2 cột (Thống kê ca + Thẻ lương ngày dự kiến & danh sách chấm công theo ca).',
      tip: 'Trong mục Tác vụ, nhóm Khai Trương (Lịch, Bản đồ, Tạo lịch, Báo off, Nhắc xác nhận 24h) được đặt tách riêng ở vị trí đầu tiên.',
    },
    {
      title: 'Tùy chỉnh giao diện tại Cá nhân & Bật đẩy tại Thông báo',
      detail:
        'Mở mục Cá nhân để đổi giao diện Sáng / Tối / Thiết bị, chọn phân hệ mặc định, xem Mã NV, kiểm tra phiên bản/xóa cache PWA hoặc mở lại Hướng dẫn nhanh. Để bật Web Push nhắc lịch 18:00 và pop-up/chuông/rung theo máy, vào mục Thông báo.',
    },
  ],
};

const SHARED_OPENING_SELF_WORKFLOW: RoleGuideWorkflowSection = {
  id: 'opening-self-ops',
  workspace: 'opening',
  title: 'Xem lịch Khai Trương, Xác nhận / Báo bận & Báo lịch off',
  subtitle: 'Thao tác hằng ngày trên biểu đồ Gantt, Bản đồ và quản lý ngày nghỉ cá nhân.',
  requiresModule: 'opening',
  steps: [
    {
      title: 'Đọc biểu đồ Gantt & lọc "Chỉ lịch của tôi"',
      detail:
        'Chuyển nhanh khung Tuần (-3 / +4 ngày) hoặc cả Tháng, nhảy về Hôm nay, tìm theo tên điểm/nhân sự. Các nhân sự đã hết lịch từ hôm nay trở đi được gom gọn xuống cuối bảng để màn hình thoáng hơn.',
    },
    {
      title: 'Xác nhận ca hoặc Báo bận linh hoạt từng ngày',
      detail:
        'Nhấn trực tiếp vào thanh điểm khai trương hoặc thẻ thông báo để xem địa chỉ, đồng đội cùng đi, mở Google Maps và chọn Xác nhận tham gia hoặc Báo bận cho toàn đợt hay từng ngày cụ thể (có thể ghi lý do bận).',
      tip: 'Chỉ những nhân sự được bật công tắc "Có thể đi khai trương" và chưa báo bận mới tiếp tục nhận nhắc lịch tự động lúc 18:00.',
    },
    {
      title: 'Báo lịch off & sửa trực tiếp trên ô OFF',
      detail:
        'Bấm nút "Báo lịch off", chọn ngày và buổi nghỉ (Sáng, Chiều, Tối hoặc Cả ngày) rồi lưu — hệ thống tự gộp các buổi cùng ngày và cho phép chạm trực tiếp vào ô "OFF" trên Gantt để xem lý do hoặc chỉnh sửa.',
    },
    {
      title: 'Theo dõi Bản đồ điểm khai trương',
      detail:
        'Tab Bản đồ hiển thị các điểm khai trương đang hoạt động từ hôm nay trở đi (các lịch đã qua được tự động ẩn), gom cụm theo khu vực và rẽ nhánh khi điểm gần nhau để mở chỉ đường 1 chạm.',
    },
  ],
};

const SHARED_TAKEAWAY_ATTENDANCE_WORKFLOW: RoleGuideWorkflowSection = {
  id: 'takeaway-attendance-feedback',
  workspace: 'takeaway',
  title: 'Chấm công GPS, Bổ sung công, Lương của tôi & Ứng lương 2 cấp',
  subtitle: 'Quy trình chấm công tại quầy, tra cứu lương bảo mật cá nhân, gửi đề xuất và phản hồi điểm bán.',
  requiresModule: 'takeaway',
  steps: [
    {
      title: 'Check-in / Check-out GPS & Bắt buộc đọc "Lưu ý điểm bán"',
      detail:
        'Bấm nút Chấm công ngay tại Trang chủ hoặc trong Chấm công & Ca. Trước khi vào ca, hộp thoại Lưu ý điểm bán sẽ mở — hãy đánh dấu đã đọc để chốt giờ Check-in và đối chiếu GPS theo bán kính quầy.',
      tip: 'Luôn đứng gần quầy và bật quyền Vị trí trên trình duyệt/PWA để tránh gắn cảnh báo ngoài vùng GPS.',
    },
    {
      title: 'Gửi Đề xuất bổ sung công & Theo dõi Lương của tôi (chỉ đọc)',
      detail:
        'Nếu quên chấm công hoặc có ca làm phát sinh, chọn Đề xuất bổ sung công để Quản lý trực tiếp phê duyệt. Để xem ngày công chuẩn, đơn giá 3 ca, phụ cấp, thưởng và khấu trừ cá nhân, mở mục "Lương của tôi" (chỉ đọc) từ Trang chủ hoặc Tác vụ.',
      tip: 'Thông tin lương được bảo mật nghiêm ngặt: chỉ chính bạn, Quản lý cấp trên trực tiếp phụ trách và Owner/Admin mới xem được.',
    },
    {
      title: 'Đề xuất Ứng lương 2 cấp & Phản hồi điểm bán',
      detail:
        'Yêu cầu Ứng lương đi qua 2 bước phê duyệt: Quản lý trực tiếp/đơn vị duyệt Cấp 1 → Owner/Admin chốt duyệt Cấp 2 → Đánh dấu Chi trả. Nếu phát sinh sự cố tại quầy, mở Phản hồi điểm bán để báo Quản lý xử lý.',
    },
  ],
};

export const ROLE_USER_GUIDES: Record<UserRole, RoleGuideDefinition> = {
  staff: {
    role: 'staff',
    title: roleLabel('staff'),
    shortLabel: 'Nhân viên',
    shortTagline: 'Trang chủ chấm công GPS, xem Lương của tôi chỉ đọc, bổ sung công & lịch khai trương',
    summary:
      'Tài khoản tác nghiệp tuyến đầu. Mặc định mở ứng dụng tại Trang chủ để chấm công GPS 1 chạm, xem ca làm hôm nay, lịch khai trương và mở nhanh mục Lương của tôi chỉ đọc. Nhân viên có thể thuộc nhiều Cửa hàng hoặc gắn dưới một Quản lý trực tiếp, gửi bổ sung công, ứng lương 2 cấp và tự quản lý ngày nghỉ.',
    defaultScheduleLabel: 'Tắt mặc định (không xếp lịch khai trương)',
    canGoOpeningPolicy: 'Bật mặc định (Admin / Quản lý chuỗi có thể tắt nếu chỉ làm tại quầy)',
    configAccessLabel:
      'Không thấy mục Cấu hình hệ thống (dùng Cá nhân để chỉnh giao diện/Tips và Thông báo để bật Push 18:00)',
    canDo: [
      'Mở ứng dụng tại Trang chủ để Check-in / Check-out GPS nhanh, xem ca trong ngày và lịch khai trương sắp tới.',
      'Xem mục "Lương của tôi" (chỉ đọc) trong Trang chủ hoặc Tác vụ: ngày công chuẩn, đơn giá 3 ca, phụ cấp, thưởng, khấu trừ và lịch sử ứng lương.',
      'Có thể thuộc nhiều Cửa hàng hoặc được gắn Quản lý trực tiếp — chỉ chính bạn, Quản lý trực tiếp phụ trách và Owner/Admin mới xem được dữ liệu lương của bạn.',
      'Gửi Đề xuất bổ sung công khi quên chấm công/ca phát sinh và gửi Đề xuất ứng lương theo quy trình duyệt 2 cấp.',
      'Xác nhận tham gia / Báo bận từng ngày cho điểm khai trương và tự đăng ký, chỉnh sửa lịch nghỉ (OFF) cá nhân.',
      'Xem Bản đồ điểm khai trương, Bản đồ Quầy Takeaway và gửi Phản hồi điểm bán tại quầy được phân công.',
      'Cài đặt giao diện Sáng/Tối/Thiết bị, xem Mã NV và chạy lại Tips tại Cá nhân; bật Web Push 18:00 và chuông báo tại Thông báo.',
    ],
    restrictions: [
      'Không truy cập mục Cấu hình hệ thống, Cấu hình lương hay sửa trực tiếp bảng công đã chốt.',
      'Không xem được bảng lương hay lịch chấm công của nhân viên khác.',
      'Không tạo, sửa, hủy lịch khai trương, không tạo quầy mới và không duyệt đề xuất của người khác.',
      'Chỉ nhìn thấy các phân hệ đã được Quản trị viên kích hoạt trong hồ sơ tài khoản.',
    ],
    workflows: [
      SHARED_LOGIN_WORKFLOW,
      SHARED_OPENING_SELF_WORKFLOW,
      SHARED_TAKEAWAY_ATTENDANCE_WORKFLOW,
      {
        id: 'staff-preferences',
        workspace: 'config',
        title: 'Quản lý thông tin, Giao diện (Cá nhân) & Web Push (Thông báo)',
        subtitle: 'Mỗi cài đặt cá nhân của Nhân viên nằm tại đúng 1 màn hình chuyên biệt.',
        steps: [
          {
            title: 'Kiểm tra Mã NV, Đổi giao diện & Chọn Phân hệ mặc định tại Cá nhân',
            detail:
              'Trong mục Cá nhân, bạn xem được Mã NV, vai trò, đơn vị công tác, chọn phân hệ mặc định khi mở app, đổi giao diện Sáng/Tối/Thiết bị, xóa cache PWA và bấm "Xem lại hướng dẫn nhanh".',
          },
          {
            title: 'Bật thông báo nền 18:00 & thử chuông tại mục Thông báo',
            detail:
              'Mở mục Thông báo để kích hoạt Web Push (trên iPhone/iPad nhớ Thêm app vào Màn hình chính từ Safari trước), bật nhắc lịch 18:00 và chỉnh pop-up/chuông/rung theo thiết bị.',
          },
        ],
      },
    ],
  },

  shop_manager: {
    role: 'shop_manager',
    title: roleLabel('shop_manager'),
    shortLabel: 'Quản lý quán',
    shortTagline: 'Trang chủ Tổng quan, quản lý công & lương bảo mật đúng nhân sự trực thuộc, điều phối Khai Trương',
    summary:
      'Vai trò quản lý chuyên trách theo Bộ phận, Cửa hàng được giao hoặc nhân sự gắn trực tiếp dưới quyền. Mặc định mở app tại Trang chủ 2 cột để theo dõi Tổng quan ca, Thẻ lương ngày dự kiến và trạng thái Check-in/out; được cấu hình & tính lương dự kiến riêng cho Nhân viên thuộc cửa hàng đang quản lý.',
    defaultScheduleLabel: 'Tắt mặc định (Admin bật "Cho phép xếp lịch khai trương" khi cần)',
    canGoOpeningPolicy: 'Bật mặc định (chỉ Admin hoặc Quản lý chuỗi được điều chỉnh)',
    configAccessLabel: 'Thấy mục Cấu hình (Nhân sự & Mã NV thuộc quyền, Cấu hình & Bảng tính lương NV trực thuộc)',
    canDo: [
      'Mở app tại Trang chủ 2 cột với Tổng quan ca, Thẻ lương ngày dự kiến, trạng thái chấm công theo ca và Yêu cầu chờ duyệt.',
      'Truy cập "Cấu hình lương" và "Bảng tính lương dự kiến" cho Nhân viên thuộc các cửa hàng / bộ phận đang quản lý; xem "Lương của tôi" cho chính mình.',
      'Can thiệp chấm công (thêm, sửa, xóa công, duyệt bổ sung công) và duyệt Cấp 1 ứng lương cho Nhân viên trực thuộc.',
      'Trong Tác vụ (nhóm Khai Trương đầu danh sách): xem lịch, bản đồ, báo/sửa lịch off hộ; tạo lịch & Nhắc 24h nếu được bật quyền.',
      'Mở Cấu hình -> Nhân sự & Mã NV để tạo mới, chọn Cửa hàng, khóa/mở khóa và xem Mã NV tự tăng của nhân viên thuộc quyền.',
    ],
    restrictions: [
      'Phân tầng lương 4 cấp: Quản lý quán chỉ xem và tính lương cho Nhân viên thuộc cửa hàng đang quản lý; không xem lương của cấp quản lý khác hay nhân sự ngoài phạm vi.',
      'Không sửa/xóa chấm công của tài khoản cấp Quản lý khác.',
      'Không tự gắn email Google cho nhân viên, không đổi vai trò và không truy cập Đơn vị hệ thống hay Sao lưu JSON.',
    ],
    workflows: [
      SHARED_LOGIN_WORKFLOW,
      {
        id: 'shop-manager-opening-ops',
        workspace: 'opening',
        title: 'Theo dõi lịch Khai Trương, báo off hộ & điều phối (khi được cấp quyền)',
        subtitle: 'Phối hợp nhân sự đi khai trương theo dõi trùng ca và cảnh báo ngày nghỉ.',
        requiresModule: 'opening',
        steps: [
          {
            title: 'Theo dõi tổng quan lịch trình & báo lịch off hộ',
            detail:
              'Mở Lịch trình để xem toàn bộ nhân sự và phát hiện cảnh báo trùng ca. Bấm "Báo lịch off" và chọn tên nhân viên thuộc đội ngũ để nhập hộ ngày/buổi nghỉ.',
          },
          {
            title: 'Tạo điểm khai trương & Nhắc lịch 24h (nếu Admin đã bật quyền xếp lịch)',
            detail:
              'Khi được Admin mở công tắc "Cho phép xếp lịch khai trương", bấm "Tạo lịch khai trương", dán link hoặc tọa độ Google Maps, chọn từng ngày diễn ra rồi gán nhân sự có cờ "Có thể đi khai trương".',
            tip: 'Nếu chưa thấy nút "Tạo lịch khai trương", hãy nhờ Admin bật quyền xếp lịch trong Cấu hình -> Nhân sự & Mã NV.',
          },
        ],
      },
      {
        id: 'shop-manager-payroll-attendance',
        workspace: 'takeaway',
        title: 'Quản lý công, duyệt bổ sung công & Cấu hình lương trực thuộc',
        subtitle: 'Phạm vi thao tác khóa chặt theo đúng nhân viên bạn phụ trách trực tiếp.',
        requiresModule: 'takeaway',
        steps: [
          {
            title: 'Can thiệp chấm công & duyệt đề xuất trong phạm vi trực tiếp',
            detail:
              'Từ Trang chủ hoặc Tác vụ -> Chấm công GPS / Duyệt bổ sung công, bạn chỉ thấy và thao tác được trên các nhân viên thuộc Bộ phận/Cửa hàng chung, do bạn tạo hoặc gán Quản lý trực tiếp là bạn.',
          },
          {
            title: 'Thiết lập Cấu hình lương bảo mật & Duyệt ứng lương Cấp 1',
            detail:
              'Vào Tác vụ -> Cấu hình lương để cập nhật ngày công chuẩn, đơn giá 3 ca, phụ cấp, thưởng/khấu trừ cho nhân sự trực thuộc. Duyệt Cấp 1 các phiếu ứng lương trước khi chuyển lên Owner/Admin duyệt Cấp 2.',
          },
        ],
      },
      {
        id: 'shop-manager-config',
        workspace: 'config',
        title: 'Quản lý nhân sự thuộc quyền & Mã NV trong Cấu hình',
        subtitle: 'Tạo nhanh hồ sơ nhân viên mới để Admin duyệt gắn Google và kiểm soát trạng thái.',
        requiresModule: 'config',
        steps: [
          {
            title: 'Tạo mới & sửa thông tin cơ bản nhân viên thuộc quyền',
            detail:
              'Vào Cấu hình -> Nhân sự & Mã NV. Hệ thống tự gán Quản lý trực tiếp là bạn và cấp Mã NV tự tăng theo cấu hình của hệ thống.',
            tip: 'Nhân viên vừa tạo sẽ cần Admin duyệt liên kết tài khoản Google và bật thêm phân hệ cần thiết.',
          },
          {
            title: 'Khóa / Mở khóa tài khoản & xem Nhật ký thao tác',
            detail:
              'Khi nhân sự tạm ngưng hoặc nghỉ việc, mở chi tiết nhân viên để Khóa tài khoản và tra cứu lại lịch sử thao tác của bạn trong Cấu hình.',
          },
        ],
      },
    ],
  },

  store_manager: {
    role: 'store_manager',
    title: roleLabel('store_manager'),
    shortLabel: 'QL cửa hàng',
    shortTagline: 'Trang chủ Tổng quan đa Cửa hàng, Quầy trực thuộc, chấm công & Cấu hình lương bảo mật',
    summary:
      'Quản lý trực tiếp theo phân cấp đa Cửa hàng → Quầy Takeaway do Admin hoặc Quản lý chuỗi phân công. Mặc định mở app tại Trang chủ 2 cột với Tổng quan theo Cửa hàng, Thẻ lương ngày dự kiến và danh sách ca trực; được Cấu hình lương & mở Bảng tính lương dự kiến cho Nhân viên thuộc các cửa hàng đang quản lý.',
    defaultScheduleLabel: 'Tắt mặc định (Admin bật "Cho phép xếp lịch khai trương" khi cần)',
    canGoOpeningPolicy: 'Bật mặc định (chỉ Admin hoặc Quản lý chuỗi được điều chỉnh)',
    configAccessLabel: 'Thấy mục Cấu hình (Nhân sự & Mã NV, Cấu hình lương & Bảng tính lương dự kiến cho NV thuộc CH)',
    canDo: [
      'Mở ứng dụng tại Trang chủ 2 cột với Tổng quan ngày theo Cửa hàng, Thẻ lương ngày dự kiến và danh sách Check-in/out theo ca.',
      'Quản lý các Quầy thuộc nhiều Cửa hàng được giao: bán kính GPS, khung ca mẫu, Lưu ý điểm bán, xếp ca và xử lý Phản hồi điểm bán.',
      'Can thiệp chấm công và duyệt ứng lương Cấp 1 cho Nhân viên thuộc các Cửa hàng phụ trách.',
      'Mở "Cấu hình lương" và "Bảng tính lương dự kiến" (xuất CSV) dành cho Nhân viên thuộc các Cửa hàng đang quản lý; xem "Lương của tôi" cho chính mình.',
      'Trong nhóm Khai Trương đầu mục Tác vụ: xem lịch, bản đồ, báo off hộ; tạo lịch & Nhắc 24h nếu được Admin bật quyền xếp lịch.',
      'Trong Cấu hình -> Nhân sự & Mã NV: tạo mới, gán Cửa hàng trong phạm vi và khóa/mở khóa nhân viên chung Cửa hàng.',
    ],
    restrictions: [
      'Phân tầng lương 4 cấp: Quản lý cửa hàng chỉ xem & tính lương cho Nhân viên thuộc các cửa hàng đang quản lý (không xem lương của Quản lý quán / Quản lý chuỗi / CH khác).',
      'Không sửa/xóa công của tài khoản Quản lý khác; không chốt duyệt Cấp 2 hoặc đánh dấu Chi trả ứng lương (thuộc Owner/Admin).',
      'Không tự tạo/xóa danh mục Đơn vị, không duyệt Google link, không nâng vai trò hoặc cấp quyền phân hệ.',
    ],
    workflows: [
      SHARED_LOGIN_WORKFLOW,
      SHARED_OPENING_SELF_WORKFLOW,
      {
        id: 'store-manager-takeaway-ops',
        workspace: 'takeaway',
        title: 'Vận hành Quầy, Quản lý công, Cấu hình lương & Duyệt Cấp 1',
        subtitle: 'Toàn bộ nghiệp vụ Quầy Takeaway và lương bảo mật trong phạm vi Cửa hàng được giao.',
        requiresModule: 'takeaway',
        steps: [
          {
            title: 'Thiết lập Quầy, bán kính GPS & Lưu ý điểm bán',
            detail:
              'Mở Quản lý quầy. Chọn đúng Cửa hàng thuộc quyền bạn, dán tọa độ Google Maps, cài bán kính GPS (10m–5.000m), khung ca mẫu và "Lưu ý điểm bán" bắt buộc nhân viên xác nhận trước Check-in.',
          },
          {
            title: 'Xếp ca, Can thiệp công & Duyệt bổ sung công nhân viên trực thuộc',
            detail:
              'Trong Chấm công & Ca, xếp ca cho quầy (có cảnh báo trùng lịch Khai Trương), theo dõi log GPS và thực hiện thêm/sửa/xóa công hoặc duyệt bổ sung công đối với nhân viên thuộc quyền quản lý trực tiếp.',
            tip: 'Hệ thống tự chặn thao tác can thiệp công lên nhân sự không thuộc Cửa hàng hoặc không do bạn phụ trách.',
          },
          {
            title: 'Cấu hình lương bảo mật, Duyệt ứng lương Cấp 1 & Xử lý phản hồi',
            detail:
              'Mở Tác vụ -> Cấu hình lương để nhập ngày công chuẩn, đơn giá 3 ca, phụ cấp/thưởng/khấu trừ cho nhân viên trực thuộc; duyệt Cấp 1 các đề xuất ứng lương và cập nhật trạng thái Phản hồi điểm bán.',
          },
        ],
      },
      {
        id: 'store-manager-config',
        workspace: 'config',
        title: 'Quản lý nhân viên thuộc Cửa hàng & Mã NV trong Cấu hình',
        subtitle: 'Khởi tạo hồ sơ nhân sự cho quầy của mình và theo dõi nhật ký thao tác cá nhân.',
        requiresModule: 'config',
        steps: [
          {
            title: 'Tạo mới & cập nhật nhân viên theo Cửa hàng',
            detail:
              'Mở Cấu hình -> Nhân sự & Mã NV. Danh sách chỉ hiển thị nhân viên thuộc Cửa hàng bạn quản lý hoặc do bạn phụ trách trực tiếp; khi tạo mới, Cửa hàng và Quản lý trực tiếp tự động gắn theo phạm vi của bạn.',
          },
          {
            title: 'Phối hợp Admin duyệt Google & cấp phân hệ',
            detail:
              'Sau khi tạo hồ sơ, nhân viên đăng nhập Google gửi yêu cầu để Admin duyệt ghép hồ sơ và bật phân hệ Quầy Takeaway / Khai Trương phù hợp.',
          },
        ],
      },
    ],
  },

  chain_manager: {
    role: 'chain_manager',
    title: roleLabel('chain_manager'),
    shortLabel: 'Quản lý chuỗi',
    shortTagline: 'Trang chủ cụm Cửa hàng, Khai Trương toàn chuỗi, Cấu hình lương & QL trực thuộc',
    summary:
      'Cấp quản lý cụm nhiều Cửa hàng thuộc chuỗi và cấp trên trực tiếp của Quản lý cửa hàng, Quản lý quán cùng Nhân viên thuộc chuỗi. Mặc định mở app tại Trang chủ 2 cột; toàn quyền điều phối Khai Trương, quản lý cụm CH Takeaway, duyệt ứng lương Cấp 1, Cấu hình lương & Bảng tính lương dự kiến cho cả quản lý trực thuộc và nhân viên trong chuỗi.',
    defaultScheduleLabel: 'Bật mặc định (Cho phép tạo & xếp lịch khai trương)',
    canGoOpeningPolicy: 'Bật mặc định + ĐƯỢC PHÉP bật/tắt quyền đi khai trương cho nhân sự',
    configAccessLabel: 'Thấy mục Cấu hình (Nhân sự & Mã NV trong cụm CH, gán Quản lý trực tiếp, Cấu hình & Tính lương cụm chuỗi)',
    canDo: [
      'Mở app tại Trang chủ 2 cột xem Tổng quan ngày, Thẻ lương ngày dự kiến và trạng thái chấm công ca của cụm Cửa hàng thuộc chuỗi.',
      'Điều phối toàn bộ nhóm Khai Trương (đứng đầu mục Tác vụ): Lịch, Bản đồ, Tạo lịch khai trương, Báo lịch off và Nhắc xác nhận 24h.',
      'Quản lý cụm Cửa hàng được giao: tạo quầy mới, cấu hình GPS/khung ca, xếp ca, can thiệp công nhân viên, duyệt ứng lương Cấp 1 và xử lý Phản hồi điểm bán.',
      'Mở "Cấu hình lương" và "Bảng tính lương dự kiến" cho các cửa hàng thuộc chuỗi, bao gồm cả Quản lý cửa hàng, Quản lý quán và Nhân viên trực thuộc; xem "Lương của tôi" cho chính mình.',
      'Là cấp trên trực tiếp của QL cửa hàng & QL quán trực thuộc: tạo/sửa/khóa, gán "Quản lý trực tiếp", bật/tắt cờ đi khai trương và sửa Đơn vị được giao.',
    ],
    restrictions: [
      'Phân tầng lương 4 cấp: chỉ xem & tính lương trong cụm Cửa hàng thuộc chuỗi được phân công và quản lý trực thuộc (chỉ Admin và Owner có tầm nhìn toàn hệ thống).',
      'Không tự chốt duyệt Cấp 2 / Chi trả ứng lương và không can thiệp công tài khoản Quản lý ngang/trên cấp.',
      'Không tạo/xóa mới danh mục Cửa hàng hệ thống, không duyệt Google link, không bật/tắt quyền phân hệ hay Sao lưu JSON.',
    ],
    workflows: [
      SHARED_LOGIN_WORKFLOW,
      {
        id: 'chain-manager-opening',
        workspace: 'opening',
        title: 'Điều phối Khai Trương toàn chuỗi & Nhắc lịch 24h',
        subtitle: 'Lập kế hoạch khai trương đa điểm, kiểm tra trùng ca và nhắc xác nhận đồng loạt.',
        requiresModule: 'opening',
        steps: [
          {
            title: 'Tạo lịch khai trương & chọn ứng viên đủ điều kiện',
            detail:
              'Bấm "Tạo lịch khai trương", nhập địa điểm Google Maps, chọn từng ngày diễn ra và phân công nhân sự theo từng buổi. Hệ thống tự ẩn người tắt cờ "Có thể đi khai trương" để tránh gán nhầm nhân sự chỉ trực quầy.',
          },
          {
            title: 'Nhắc lịch 24h & Khôi phục lịch đã hủy',
            detail:
              'Bấm nút "Nhắc lịch" để xem trước các ca "Chờ xác nhận" trong 24h tới rồi gửi Web Push đồng loạt, hoặc khôi phục lịch đã hủy kèm kiểm tra trùng ca.',
          },
        ],
      },
      {
        id: 'chain-manager-takeaway',
        workspace: 'takeaway',
        title: 'Quản trị cụm Cửa hàng, Chấm công, Cấu hình lương & Ứng lương',
        subtitle: 'Vận hành quầy, kiểm soát công và thiết lập lương bảo mật trong phạm vi cụm Cửa hàng được giao.',
        requiresModule: 'takeaway',
        steps: [
          {
            title: 'Tạo & cấu hình các Quầy thuộc cụm Cửa hàng phụ trách',
            detail:
              'Trong Quản lý quầy, tạo quầy mới gắn vào Cửa hàng thuộc cụm mình, cài bán kính GPS, khung ca mẫu và Lưu ý điểm bán.',
          },
          {
            title: 'Can thiệp công, Duyệt Cấp 1 & Cấu hình lương trong phạm vi',
            detail:
              'Xếp ca, chỉnh sửa công / duyệt bổ sung công cho nhân viên thuộc cụm; duyệt ứng lương Cấp 1 và cấu hình ngày công chuẩn, đơn giá 3 ca, phụ cấp/thưởng/khấu trừ trong mục Cấu hình lương.',
          },
        ],
      },
      {
        id: 'chain-manager-config',
        workspace: 'config',
        title: 'Quản lý QL cửa hàng trực thuộc, Nhân viên & Quản lý trực tiếp',
        subtitle: 'Phân cấp quản trị trực tiếp theo cụm Cửa hàng và bảo toàn dữ liệu ngoài phạm vi.',
        requiresModule: 'config',
        steps: [
          {
            title: 'Tạo, sửa, gán Cửa hàng & gán Quản lý trực tiếp',
            detail:
              'Vào Cấu hình -> Nhân sự & Mã NV để tạo hoặc cập nhật Quản lý cửa hàng và Nhân viên thuộc cụm, chọn các Cửa hàng phụ trách và chỉ định "Quản lý trực tiếp" để phân quyền lương/chấm công chính xác.',
          },
          {
            title: 'Cập nhật Đơn vị được giao & Bật/tắt "Có thể đi khai trương"',
            detail:
              'Vào Cấu hình -> Đơn vị để sửa thông tin hoặc tạm ngưng Cửa hàng thuộc cụm mình, và điều chỉnh công tắc "Có thể đi khai trương" trên hồ sơ nhân sự.',
          },
        ],
      },
    ],
  },

  owner: {
    role: 'owner',
    title: roleLabel('owner'),
    shortLabel: 'Owner',
    shortTagline: 'Trang chủ điều hành toàn chuỗi, Cấu hình lương toàn hệ thống & Chốt duyệt Cấp 2 Ứng lương',
    summary:
      'Vai trò lãnh đạo / chủ thương hiệu giám sát toàn chuỗi trên giao diện Web HRM 2 cột và di động. Cùng với Admin, Owner giữ quyền xem và tính lương (Cấu hình lương & Bảng tính lương dự kiến) cho toàn bộ nhân sự trong hệ thống, chốt duyệt Cấp 2 + Chi trả ứng lương mà không cần thao tác kỹ thuật hệ thống.',
    defaultScheduleLabel: 'Bật mặc định (Cho phép tạo & xếp lịch khai trương)',
    canGoOpeningPolicy: 'Bật mặc định (chỉ Admin hoặc Quản lý chuỗi được điều chỉnh)',
    configAccessLabel: 'Không dùng Cấu hình kỹ thuật hệ thống; có toàn quyền Cấu hình & Bảng tính lương dự kiến toàn hệ thống',
    canDo: [
      'Mở app tại Trang chủ 2 cột với Tổng quan ngày toàn chuỗi, Thẻ lương ngày dự kiến và trạng thái chấm công ca theo thời gian thực.',
      'Toàn quyền xem và thiết lập "Cấu hình lương" + "Bảng tính lương dự kiến" (xuất CSV) cho toàn bộ nhân sự ở mọi cấp.',
      'Thực hiện phê duyệt Cấp 2 (chốt duyệt cuối) và đánh dấu Đã chi trả đối với các đề xuất Ứng lương toàn chuỗi.',
      'Toàn quyền điều phối nhóm Khai Trương (đầu mục Tác vụ) và vận hành Quầy Takeaway.',
      'Quản lý công toàn hệ thống và xử lý Phản hồi điểm bán; tùy chỉnh giao diện & phân hệ mặc định tại Cá nhân, bật thông báo đẩy tại Thông báo.',
    ],
    restrictions: [
      'Không truy cập Cấu hình kỹ thuật hệ thống (tạo/xóa tài khoản, chỉnh danh mục Đơn vị gốc, duyệt liên kết Google hay Sao lưu JSON — thuộc Quản trị viên).',
      'Không tự nâng vai trò hay thay đổi phân quyền phân hệ của tài khoản.',
    ],
    workflows: [
      SHARED_LOGIN_WORKFLOW,
      {
        id: 'owner-opening-oversight',
        workspace: 'opening',
        title: 'Điều hành & Xuất báo cáo Khai Trương toàn hệ thống',
        subtitle: 'Giám sát tiến độ khai trương, xung đột lịch trình và xuất file báo cáo tổng hợp.',
        requiresModule: 'opening',
        steps: [
          {
            title: 'Theo dõi thống kê & lập lịch khai trương toàn chuỗi',
            detail:
              'Xem ngay số điểm khai trương đang/sắp diễn ra, cảnh báo trùng lịch từ hôm nay trở đi; tạo/sửa điểm khai trương hoặc bấm Nhắc lịch xác nhận 24h.',
          },
          {
            title: 'Xuất báo cáo Excel / PDF theo bộ lọc',
            detail:
              'Dùng ô tìm kiếm hoặc bộ lọc trên thanh công cụ để thu hẹp dữ liệu cần xem rồi bấm Xuất Excel / PDF — file xuất tự động đồng bộ đúng danh sách đang hiển thị.',
          },
        ],
      },
      {
        id: 'owner-takeaway-oversight',
        workspace: 'takeaway',
        title: 'Giám sát Takeaway, Cấu hình lương toàn chuỗi & Chốt duyệt Cấp 2 Ứng lương',
        subtitle: 'Bao quát mọi Cửa hàng, Quầy, quỹ lương và dòng tiền ứng lương trên toàn hệ thống.',
        requiresModule: 'takeaway',
        steps: [
          {
            title: 'Cấu hình lương toàn hệ thống & Lương của tôi',
            detail:
              'Mở Tác vụ -> Cấu hình lương để thiết lập ngày công chuẩn, đơn giá 3 ca và biến động phụ cấp/thưởng/khấu trừ cho mọi Cửa hàng/nhân sự.',
          },
          {
            title: 'Chốt duyệt Cấp 2 & Chi trả Ứng lương + Giám sát công/phản hồi',
            detail:
              'Kiểm tra danh sách ứng lương đã qua Quản lý duyệt Cấp 1 để bấm Duyệt chốt Cấp 2 và xác nhận Chi trả; giám sát chấm công GPS và chỉ đạo xử lý Phản hồi điểm bán toàn chuỗi.',
          },
        ],
      },
      {
        id: 'owner-notifications-prefs',
        workspace: 'config',
        title: 'Tùy chỉnh Giao diện (Cá nhân) & Thông báo đẩy (Thông báo)',
        subtitle: 'Owner quản lý thiết lập cá nhân tách bạch tại Cá nhân và Thông báo.',
        steps: [
          {
            title: 'Đổi giao diện, phân hệ mặc định & xem lại Tips tại Cá nhân; bật Web Push tại Thông báo',
            detail:
              'Mở mục Cá nhân để chuyển đổi Sáng/Tối/Thiết bị, chọn phân hệ mặc định, xóa cache PWA và chạy lại Hướng dẫn nhanh; vào Thông báo để bật Web Push nhắc lịch 18:00 và thử chuông báo.',
          },
        ],
      },
    ],
  },

  admin: {
    role: 'admin',
    title: roleLabel('admin'),
    shortLabel: 'Quản trị viên',
    shortTagline: 'Toàn quyền hệ thống: Web HRM 2 cột, Khai Trương (đầu Tác vụ), Bảng tính & Cấu hình lương, Quản trị',
    summary:
      'Quản trị viên cao nhất có toàn quyền trên mọi hub (Trang chủ Web HRM 2 cột, Tác vụ với nhóm Khai Trương ở đầu, Thông báo, Cá nhân), phím tắt Ctrl+K, Cấu hình lương & Bảng tính lương dự kiến toàn hệ thống và tab Cấu hình. Là vai trò duy nhất cấp phân hệ, duyệt liên kết Google, đổi vai trò 6 cấp, thiết lập quy tắc Mã NV tự tăng, gán Quản lý trực tiếp toàn chuỗi, xem Nhật ký kiểm toán và Sao lưu/Phục hồi JSON.',
    defaultScheduleLabel: 'Bật mặc định (Toàn quyền tạo, xếp & xóa lịch khai trương)',
    canGoOpeningPolicy: 'Bật mặc định + Toàn quyền bật/tắt cho mọi nhân sự',
    configAccessLabel: 'Toàn quyền Cấu hình (Nhân sự & Mã NV, Đơn vị, Duyệt Google & Nhật ký, Hệ thống & Sao lưu) + Bảng tính & Cấu hình lương toàn hệ thống',
    canDo: [
      'Mở ứng dụng tại Trang chủ Web HRM 2 cột: Tổng quan ca làm việc, bộ lọc nhanh, thẻ Tổng lương ngày dự kiến & danh sách ca trực tiếp toàn hệ thống (hỗ trợ Tìm nhanh Ctrl+K).',
      'Mở nhóm Khai Trương đứng đầu mục Tác vụ (Lịch, Bản đồ, Tạo lịch, Báo off, Nhắc 24h) với toàn quyền điều phối toàn chuỗi.',
      'Toàn quyền "Cấu hình lương" & "Bảng tính lương dự kiến" toàn hệ thống (Admin -> Chủ thương hiệu -> Quản lý chuỗi -> Quản lý cửa hàng/quán), xem "Lương của tôi", duyệt chốt Cấp 2 + Chi trả đề xuất Ứng lương và can thiệp công nhân sự.',
      'Cấu hình -> Nhân sự & Mã NV: tạo/sửa/xóa tài khoản, gán vai trò 6 cấp, cấu hình tiền tố/hậu tố/số bắt đầu Mã NV tự tăng và cấp Mã NV hàng loạt.',
      'Gán "Quản lý trực tiếp", chọn nhiều Cửa hàng phụ trách, cấp phân hệ (Khai Trương / Takeaway), bật/tắt "Cho phép xếp lịch khai trương" và "Có thể đi khai trương".',
      'Cấu hình -> Cửa hàng & Đơn vị: quản lý toàn bộ danh mục Cửa hàng, Quán và Bộ phận dùng chung toàn chuỗi.',
      'Cấu hình -> Duyệt Google & Nhật ký: duyệt gắn tài khoản Google vào hồ sơ có sẵn hoặc tạo hồ sơ mới; tra cứu Nhật ký thao tác toàn hệ thống.',
      'Cấu hình -> Hệ thống & Sao lưu: đồng bộ quyền truy cập đội ngũ (UID) và Xuất / Nhập tệp sao lưu JSON toàn dữ liệu.',
    ],
    restrictions: [
      'Không tự hạ vai trò hoặc tự khóa chính tài khoản Quản trị viên đang đăng nhập để tránh mất quyền quản trị hệ thống.',
      'Mọi thao tác phân quyền, duyệt Google, điều chỉnh lương và can thiệp công đều được ghi nhận để phục vụ đối soát.',
    ],
    workflows: [
      SHARED_LOGIN_WORKFLOW,
      {
        id: 'admin-opening-ops',
        workspace: 'opening',
        title: '01. Điều phối nhóm Khai Trương (đầu mục Tác vụ)',
        subtitle: 'Truy cập nhanh 5 công cụ: Lịch, Bản đồ, Tạo lịch, Báo off và Nhắc 24h.',
        requiresModule: 'opening',
        steps: [
          {
            title: 'Lịch, Bản đồ, Tạo lịch & Báo off ở nhóm Khai Trương đầu danh mục Tác vụ',
            detail:
              'Admin có toàn quyền quản trị các điểm khai trương ngay tại nhóm đầu tiên trong Tác vụ hoặc Sidebar: mở Lịch & Bản đồ, tạo điểm mới kèm Google Maps, gán ứng viên đủ cờ "Có thể đi khai trương", báo/sửa lịch off hộ bất kỳ nhân sự nào, khôi phục lịch đã hủy hoặc xóa vĩnh viễn lịch sai.',
          },
          {
            title: 'Nhắc xác nhận 24h & Xuất báo cáo Excel / PDF',
            detail:
              'Dùng mục "Nhắc xác nhận 24h" (hoặc nút Nhắc lịch) để gửi thông báo đẩy hàng loạt tới các ca sắp diễn ra trong 24h chưa xác nhận, hoặc xuất báo cáo Excel/PDF theo bộ lọc hiện tại.',
          },
        ],
      },
      {
        id: 'admin-takeaway-ops',
        workspace: 'takeaway',
        title: '02. Trang chủ Web HRM, Bảng tính lương dự kiến & Duyệt Ứng lương Cấp 2',
        subtitle: 'Quản trị toàn bộ Cửa hàng/Quầy, xếp ca, chấm công GPS, dự toán lương và ứng lương.',
        requiresModule: 'takeaway',
        steps: [
          {
            title: 'Theo dõi Trang chủ 2 cột, Tổng quan Khai Trương & Quầy Takeaway',
            detail:
              'Trên máy tính, Trang chủ hiển thị Tổng quan Khai Trương riêng biệt đồng bộ theo kỳ lọc ngày, Tổng quan ca làm việc, 8 chỉ số vi phạm/ca, Vận hành Quầy & Lương, thẻ Tổng lương ngày dự kiến và danh sách ca trực tiếp. Vào Tác vụ -> Quầy & Chấm công để đặt GPS, bán kính (10m–5.000m), khung ca mẫu và Lưu ý điểm bán.',
          },
          {
            title: 'Bảng tính lương dự kiến, Cấu hình lương, Lương của tôi & Duyệt Cấp 2',
            detail:
              'Mở Tác vụ -> Bảng tính lương dự kiến (hoặc bấm trực tiếp thẻ Tổng lương ngày dự kiến trên Trang chủ) để xem dự toán công + ca + phụ cấp/thưởng/khấu trừ và xuất CSV cho mọi cấp; dùng Cấu hình lương để thiết lập đơn giá, xem mục Lương của tôi chỉ đọc và chốt duyệt Cấp 2 + Chi trả Ứng lương.',
          },
        ],
      },
      {
        id: 'admin-config-users',
        workspace: 'config',
        title: '03. Quản lý Nhân sự, Mã NV tự tăng & Gán Quản lý trực tiếp',
        subtitle: 'Thiết lập vai trò 6 cấp, Mã NV, phân cấp quản lý trực tiếp và phân hệ được phép dùng.',
        requiresModule: 'config',
        steps: [
          {
            title: 'Cấu hình quy tắc Mã NV tự tăng & Cấp quyền phân hệ',
            detail:
              'Trong Cấu hình -> Nhân sự & Mã NV, thiết lập tiền tố/số đệm/bước nhảy Mã NV tự động, tích chọn phân hệ (Khai Trương, Quầy Takeaway...) và phân công nhiều Cửa hàng phụ trách.',
            tip: 'Mỗi nhân sự đều có thể cấp bù Mã NV hàng loạt chỉ bằng 1 chạm nếu hồ sơ cũ chưa có mã.',
          },
          {
            title: 'Gán Quản lý trực tiếp, vai trò 6 cấp & 2 công tắc Khai Trương',
            detail:
              'Chỉ định đúng "Quản lý trực tiếp" để khóa quyền xem Cấu hình lương và quyền can thiệp công chính xác; bật/tắt riêng 2 công tắc "Có thể đi khai trương" và "Cho phép tạo & xếp lịch khai trương".',
          },
        ],
      },
      {
        id: 'admin-config-units-approvals',
        workspace: 'config',
        title: '04. Danh mục Đơn vị, Duyệt Google & Nhật ký thao tác',
        subtitle: 'Tổ chức danh mục thống nhất và kiểm soát truy cập Google theo đúng quy trình.',
        requiresModule: 'config',
        steps: [
          {
            title: 'Tổ chức danh mục Đơn vị (Cửa hàng / Quán / Bộ phận)',
            detail:
              'Mở Cấu hình -> Đơn vị để thêm, sửa, lọc theo phân loại và tắt/bật trạng thái hoạt động. Đơn vị loại "Cửa hàng" dùng gom nhóm Quầy Takeaway và phân vùng Quản lý; loại "Quán" và "Bộ phận" dùng gắn nhân sự và Quản lý quán.',
          },
          {
            title: 'Duyệt yêu cầu liên kết Google & tra cứu Nhật ký thao tác',
            detail:
              'Mở Cấu hình -> Duyệt Google & Nhật ký để ghép tài khoản Google mới vào hồ sơ nhân sự do Quản lý tạo sẵn hoặc duyệt tạo hồ sơ mới kèm cấp phân hệ, đồng thời tra cứu Nhật ký thao tác bất biến toàn hệ thống.',
          },
        ],
      },
      {
        id: 'admin-config-system',
        workspace: 'config',
        title: '05. Hệ thống & Sao lưu JSON + Cá nhân / Thông báo',
        subtitle: 'Đồng bộ quyền truy cập đội ngũ, sao lưu định kỳ và tùy chỉnh thiết bị.',
        requiresModule: 'config',
        steps: [
          {
            title: 'Xuất / Phục hồi JSON & Đồng bộ quyền truy cập',
            detail:
              'Trong Cấu hình -> Hệ thống & Sao lưu, bấm "Đồng bộ quyền truy cập" nếu cần làm mới liên kết UID toàn bộ nhân sự đang hoạt động, hoặc xuất/nhập bản sao lưu JSON trước các đợt bảo trì lớn.',
          },
          {
            title: 'Tùy chỉnh giao diện tại Cá nhân & Thông báo đẩy tại Thông báo',
            detail:
              'Vào mục Cá nhân để đổi giao diện Sáng/Tối/Thiết bị, chọn phân hệ mặc định, xóa cache PWA và chạy lại Hướng dẫn nhanh; mở Thông báo để cấu hình Web Push 18:00 và pop-up/chuông/rung theo thiết bị.',
          },
        ],
      },
    ],
  },
};

export function getRoleGuideDefinition(role?: UserRole | string | null): RoleGuideDefinition {
  const normalized = normalizeUserRole(role);
  return ROLE_USER_GUIDES[normalized] || ROLE_USER_GUIDES.staff;
}

export function searchAndFilterRoleGuide(params: {
  role: UserRole;
  workspaceFilter?: GuideWorkspaceFilter;
  query?: string;
}): {
  definition: RoleGuideDefinition;
  workflows: RoleGuideWorkflowSection[];
  filteredCanDo: string[];
  filteredRestrictions: string[];
} {
  const definition = getRoleGuideDefinition(params.role);
  const filter = params.workspaceFilter || 'all';
  const q = String(params.query || '')
    .trim()
    .toLowerCase();

  const workflows = definition.workflows
    .filter((wf) => filter === 'all' || wf.workspace === filter)
    .map((wf) => {
      if (!q) return wf;
      const sectionHeaderMatches =
        wf.title.toLowerCase().includes(q) || wf.subtitle.toLowerCase().includes(q);
      if (sectionHeaderMatches) return wf;
      const matchedSteps = wf.steps.filter(
        (step) =>
          step.title.toLowerCase().includes(q) ||
          step.detail.toLowerCase().includes(q) ||
          (step.tip && step.tip.toLowerCase().includes(q))
      );
      if (matchedSteps.length === 0) return null;
      return {
        ...wf,
        steps: matchedSteps,
      };
    })
    .filter((item): item is RoleGuideWorkflowSection => item !== null);

  const filteredCanDo = q
    ? definition.canDo.filter((line) => line.toLowerCase().includes(q))
    : definition.canDo;
  const filteredRestrictions = q
    ? definition.restrictions.filter((line) => line.toLowerCase().includes(q))
    : definition.restrictions;

  return {
    definition,
    workflows,
    filteredCanDo,
    filteredRestrictions,
  };
}

export function isWorkspaceModuleVisibleInGuide(
  requiresModule: AppModuleId | 'config' | undefined,
  allowedWorkspaces: AppModuleId[],
  canAccessConfigTab: boolean
): boolean {
  if (!requiresModule) return true;
  if (requiresModule === 'config') return canAccessConfigTab;
  return allowedWorkspaces.includes(requiresModule);
}

export function getModuleDisplayName(moduleId: AppModuleId | 'config'): string {
  if (moduleId === 'config') return 'Cấu hình';
  return APP_MODULES.find((m) => m.id === moduleId)?.label || moduleId;
}

export function summarizeRoleCapabilitiesMatrix(role: UserRole): {
  role: UserRole;
  canCreateStaff: boolean;
  canApproveGoogleLink: boolean;
  canEditGoOpening: boolean;
  canEditSchedulePermission: boolean;
  defaultCanScheduleOpenings: boolean;
  canAccessConfigTab: boolean;
} {
  const normalized = normalizeUserRole(role);
  return {
    role: normalized,
    canCreateStaff: canCreateStaffRole(normalized),
    canApproveGoogleLink: canApproveGoogleLinkRole(normalized),
    canEditGoOpening: canEditGoOpeningRole(normalized),
    canEditSchedulePermission: canEditSchedulePermissionRole(normalized),
    defaultCanScheduleOpenings: defaultCanScheduleOpeningsForRole(normalized),
    canAccessConfigTab: canAccessConfigTabRole(normalized),
  };
}

export function defaultGuideFilterForWorkspace(ws: TopWorkspace): GuideWorkspaceFilter {
  if (ws === 'takeaway') return 'takeaway';
  if (ws === 'config') return 'config';
  return 'opening';
}
