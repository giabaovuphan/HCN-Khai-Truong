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
  { id: 'takeaway', label: 'Công việc' },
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
        'Bấm "Đăng nhập bằng Google". Nếu tài khoản Google chưa gắn vào hồ sơ, hệ thống sẽ mở biểu mẫu Gửi yêu cầu tham gia để Admin, Chủ đầu tư hoặc Quản lý chuỗi duyệt gán vào hồ sơ nhân sự chưa liên kết của bạn.',
      tip: 'Nếu hồ sơ của bạn đã được gán sẵn email Google, hệ thống tự động liên kết ở lần đăng nhập đầu tiên.',
    },
    {
      title: 'Mặc định mở app tại Trang chủ, Lịch tổng hợp & Điều hướng hàng chờ (Ctrl+K)',
      detail:
        'Khi mở ứng dụng, tất cả 6 vai trò đều mặc định vào thẳng Trang chủ với bố cục Tổng quan Khai Trương và Vận hành Công việc & Lương (trừ khi bấm trực tiếp từ thông báo). Các badge số đếm trên Tác vụ, Trang chủ và Thanh bên hiển thị đúng phạm vi quản lý/cá nhân; bấm vào "Yêu cầu chờ duyệt", mục Tác vụ (gồm nhóm Khai Trương, Công việc, Lương & Tính lương, Danh mục và Cấu hình), Thông báo hoặc Ctrl+K sẽ mở thẳng đúng màn hình cần xử lý.',
      tip: 'Trong mục Tác vụ, nhóm Khai Trương luôn đặt ở đầu danh sách, Lịch tổng hợp nằm ngay đầu nhóm Công việc và nhóm Danh mục đặt ngay phía trên Cấu hình.',
    },
    {
      title: 'Hồ sơ tự cập nhật tại Cá nhân & Trung tâm Tin nhắn (Kênh thông báo một chiều)',
      detail:
        'Mở mục Cá nhân để tự cập nhật ảnh đại diện (đồng bộ tại Tin nhắn, Cá nhân, Thanh tiêu đề và Nhân sự), ngày tháng năm sinh, số điện thoại, giới thiệu bản thân, đổi giao diện Sáng / Tối / Thiết bị, chọn phân hệ mặc định hoặc xóa cache PWA. Mở mục Tin nhắn (đặt ngay dưới Yêu cầu chờ duyệt) để dùng tab Cá nhân (Tin nhắn mới), Tạo nhóm mới (2 bước có ảnh đại diện), Kênh thông báo một chiều (chỉ Chủ nhóm/Quản trị viên gửi tin, thành viên chỉ đọc), Thông báo Hệ thống / Chi nhánh, tắt tiếng hội thoại hoặc bật Web Push 18:00 tại Tin nhắn vận hành.',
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
  title: 'Chấm công GPS, Checklist quầy, Đổi/Thay ca & Phiếu lương chính thức',
  subtitle: 'Quy trình chấm công kèm checklist, đổi ca cùng cửa hàng, bổ sung công, ứng lương 2 cấp và xác nhận phiếu lương PDF.',
  requiresModule: 'takeaway',
  steps: [
    {
      title: 'Check-in / Check-out GPS, Lưu ý điểm bán & Checklist mở quầy / đóng ca',
      detail:
        'Bấm nút Chấm công ngay tại Trang chủ hoặc Chấm công GPS. Trước khi Check-in cần xác nhận "Lưu ý điểm bán" và hoàn thành Checklist mở quầy; khi Check-out hoàn thành Checklist đóng ca. Nếu phát hiện hư hỏng/thiếu vật tư ở mục checklist, bấm "Báo sự cố" kèm mô tả — hệ thống tự tạo phiếu Phản hồi điểm bán gửi Quản lý.',
      tip: 'Luôn đứng gần quầy và bật quyền Vị trí trên trình duyệt/PWA để tránh gắn cảnh báo ngoài vùng GPS.',
    },
    {
      title: 'Đổi / Thay ca 1 chiều & 2 chiều cùng Quầy/Cửa hàng',
      detail:
        'Trong tab "Đổi / Thay ca", chọn ca sắp tới để Thay ca cho đồng nghiệp rảnh hoặc Đổi ca 2 chiều với ca của đồng nghiệp cùng quầy/cửa hàng. Đồng nghiệp bấm Nhận ca → Quản lý phê duyệt → hệ thống tự động hoán đổi ca trực.',
    },
    {
      title: 'Lịch tổng hợp (Khai Trương · Quầy · OFF) & Giám sát Checklist Quầy',
      detail:
        'Mục "Lịch tổng hợp" gộp toàn bộ lịch Khai Trương, ca Quầy và ngày OFF trên một bảng Tuần/Tháng thống nhất, tự cảnh báo trùng lịch và hỗ trợ xuất Excel. Mục "Giám sát Checklist" giúp theo dõi tuân thủ checklist mở quầy / đóng ca theo từng Quầy và ngày, lọc nhanh ca Thiếu checklist hoặc Có báo sự cố.',
    },
    {
      title: 'Bổ sung công, Ứng lương 2 cấp & Duyệt hàng loạt theo Cửa hàng',
      detail:
        'Khi quên chấm công/ca phát sinh, nhân viên gửi Đề xuất bổ sung công (tự khóa nếu kỳ lương tháng đã chốt chính thức). Quản lý có bộ lọc nhanh theo Cửa hàng và ô chọn đa dòng để Duyệt hàng loạt / Từ chối hàng loạt cho Bổ sung công, Ứng lương và Đổi/Thay ca. Trong "Lương của tôi", nhân viên tải PDF phiếu lương chính thức và bấm Xác nhận hoặc Báo sai sót.',
      tip: 'Thông tin lương được bảo mật nghiêm ngặt: chỉ chính bạn, Quản lý phụ trách quán/cửa hàng và Owner/Admin mới xem được.',
    },
  ],
};

export const ROLE_USER_GUIDES: Record<UserRole, RoleGuideDefinition> = {
  staff: {
    role: 'staff',
    title: roleLabel('staff'),
    shortLabel: 'Nhân viên',
    shortTagline: 'Chấm công GPS + Checklist, Đổi/Thay ca, Phiếu lương chính thức PDF & Lịch khai trương',
    summary:
      'Tài khoản tác nghiệp tuyến đầu. Mặc định mở ứng dụng tại Trang chủ để chấm công GPS kèm Checklist mở quầy/đóng ca, xem ca làm hôm nay, nhận/gửi Đổi hoặc Thay ca, theo dõi Phiếu lương chính thức (tải PDF, Xác nhận / Báo sai sót) và tham gia Khai Trương.',
    defaultScheduleLabel: 'Tắt mặc định (không xếp lịch khai trương)',
    canGoOpeningPolicy: 'Bật mặc định (Admin / Quản lý chuỗi có thể tắt nếu chỉ làm tại quầy)',
    configAccessLabel:
      'Không thấy mục Cấu hình hệ thống (dùng Cá nhân để chỉnh giao diện/Tips và Thông báo để bật Push 18:00)',
    canDo: [
      'Mở Trang chủ để Check-in / Check-out GPS kèm xác nhận Lưu ý điểm bán và hoàn tất Checklist mở quầy / đóng ca (hoặc Báo sự cố trực tiếp); tra cứu lịch sử Checklist của bản thân tại Giám sát Checklist.',
      'Xem "Lịch tổng hợp" hợp nhất lịch Khai Trương, ca Quầy và ngày OFF cá nhân theo Tuần/Tháng kèm cảnh báo trùng lịch.',
      'Gửi hoặc nhận yêu cầu Thay ca (1 chiều) / Đổi ca (2 chiều) cùng quầy/cửa hàng trong mục Đổi / Thay ca.',
      'Xem mục "Lương của tôi": tạm tính công ca, phụ cấp, thưởng, khấu trừ và bảng Phiếu lương chính thức đã chốt (xem chi tiết, tải PDF, bấm Xác nhận hoặc Báo sai sót).',
      'Gửi Đề xuất bổ sung công khi quên chấm công/ca phát sinh và gửi Đề xuất ứng lương theo quy trình duyệt 2 cấp (bị khóa khi kỳ lương tháng đã chốt chính thức).',
      'Xác nhận tham gia / Báo bận từng ngày cho điểm khai trương và tự đăng ký, chỉnh sửa lịch nghỉ (OFF) kèm Loại ngày nghỉ.',
      'Xem Bản đồ điểm khai trương, Bản đồ Quán/Cửa hàng/Quầy và gửi Phản hồi điểm bán tại quầy được phân công.',
      'Dùng Trung tâm Tin nhắn (đặt dưới Yêu cầu chờ duyệt) với tab Cá nhân để gửi Tin nhắn mới cho đồng nghiệp/quản lý, trao đổi trong nhóm được mời, theo dõi Kênh thông báo một chiều (chỉ đọc, không nhắn/phản hồi), gửi ảnh nhanh, ghim tin quan trọng và Tắt tiếng hội thoại hoặc bật Web Push 18:00.',
      'Tự cập nhật ảnh đại diện, ngày tháng năm sinh, số điện thoại, giới thiệu bản thân, cài đặt giao diện Sáng/Tối/Thiết bị, xem Mã NV/Chức danh và chạy lại Tips tại Cá nhân.',
    ],
    restrictions: [
      'Không tự Tạo nhóm mới, Tạo kênh thông báo hoặc gửi Thông báo hệ thống / thông báo theo chi nhánh (thuộc cấp Quản lý trở lên).',
      'Trong Kênh thông báo một chiều, nhân viên thông thường chỉ đọc và không có quyền gửi tin hay phản hồi lại (trừ khi được Chủ nhóm cấp quyền Quản trị viên kênh).',
      'Không truy cập mục Cấu hình hệ thống, Cấu hình lương hay Chốt/Mở khóa kỳ lương.',
      'Không chỉnh sửa chấm công, bổ sung công hoặc ứng lương thuộc tháng đã được chốt kỳ lương chính thức.',
      'Không xem được bảng lương hay lịch chấm công của nhân viên khác.',
      'Không tạo, sửa, hủy lịch khai trương, không tạo quầy mới và không duyệt đề xuất của người khác.',
    ],
    workflows: [
      SHARED_LOGIN_WORKFLOW,
      SHARED_OPENING_SELF_WORKFLOW,
      SHARED_TAKEAWAY_ATTENDANCE_WORKFLOW,
      {
        id: 'staff-preferences',
        workspace: 'config',
        title: 'Trung tâm Tin nhắn, Kênh thông báo & Hồ sơ Cá nhân',
        subtitle: 'Giao tiếp nội bộ tại tab Cá nhân, theo dõi Kênh thông báo một chiều và tự cập nhật hồ sơ.',
        steps: [
          {
            title: 'Tab Cá nhân (Tin nhắn mới), Kênh thông báo & Tắt tiếng hội thoại',
            detail:
              'Mở mục Tin nhắn để lọc tab Cá nhân hoặc bấm nút + -> Tin nhắn mới gửi tin tới đồng nghiệp/quản lý, gửi ảnh nhanh, trả lời trích dẫn hoặc ghim tin quan trọng. Với Kênh thông báo một chiều, chỉ Chủ nhóm/Quản trị viên được gửi tin, các thành viên khác chỉ đọc. Bấm biểu tượng chuông để Tắt tiếng thông báo đẩy khi cần.',
          },
          {
            title: 'Cập nhật Ảnh đại diện, Ngày sinh, SĐT & Giao diện tại Cá nhân',
            detail:
              'Trong mục Cá nhân, bạn tự đổi ảnh đại diện (đồng bộ tức thì trên Tin nhắn, Thanh tiêu đề và Nhân sự), cập nhật ngày tháng năm sinh, số điện thoại, giới thiệu bản thân, đổi giao diện Sáng/Tối/Thiết bị và chạy lại Tips. Để bật Web Push nhắc lịch 18:00, vào mục Tin nhắn -> Tin nhắn vận hành.',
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
      'Mở app tại Trang chủ 2 cột với Tổng quan ca, Thẻ lương ngày dự kiến, trạng thái chấm công theo ca và Yêu cầu chờ duyệt (bấm để mở thẳng hàng chờ cần xử lý).',
      'Mở "Lịch tổng hợp" xem lịch Khai Trương, ca Quầy và ngày OFF của đội ngũ; dùng "Giám sát Checklist" để lọc ca thiếu checklist hoặc có báo sự cố theo Quầy và ngày (xuất Excel).',
      'Trong Phân ca: Sao chép lịch trực theo tuần, thiết lập Checklist mở quầy/đóng ca chuẩn hoặc riêng theo quầy; xem Báo cáo Chuyên cần tháng (Excel/PDF) trong Chấm công GPS.',
      'Lọc nhanh theo Cửa hàng và tích chọn Duyệt hàng loạt / Từ chối hàng loạt cho Đổi / Thay ca, Bổ sung công và duyệt Cấp 1 ứng lương cho Nhân viên trực thuộc (tự khóa nếu kỳ lương đã chốt).',
      'Truy cập đầy đủ 5 tab "Cấu hình lương" (Ngày công chuẩn quán mình, Mức lương ca, Phụ cấp, Thưởng, Khấu trừ) và "Bảng tính lương dự kiến" cho tất cả Nhân viên thuộc quán đang phụ trách; xem "Lương của tôi" + Phiếu lương chính thức PDF cho chính mình.',
      'Trong Tác vụ (nhóm Khai Trương đầu danh sách): xem lịch, bản đồ, báo/sửa lịch off hộ; tạo lịch & Nhắc 24h nếu được bật quyền.',
      'Mở Trung tâm Tin nhắn (ngay dưới Yêu cầu chờ duyệt) để dùng Tin nhắn mới (tab Cá nhân), Tạo nhóm mới, Tạo kênh thông báo một chiều (Chủ nhóm cấp quyền Quản trị viên gửi tin cho thành viên chỉ định) và gửi Thông báo đến Quán / Cửa hàng / Bộ phận thuộc phạm vi.',
      'Mở Cấu hình -> Nhân sự & Mã NV để khởi tạo Nhân viên mới thuộc quán, sửa thông tin cơ bản, khóa/mở khóa và xem Mã NV tự tăng.',
    ],
    restrictions: [
      'Phân tầng lương 4 cấp: Quản lý quán chỉ xem và tính lương cho Nhân viên thuộc cửa hàng đang quản lý; không xem lương của cấp quản lý khác hay nhân sự ngoài phạm vi.',
      'Không có quyền Chốt kỳ lương tháng chính thức hay Mở khóa kỳ lương (thuộc Quản lý chuỗi, Chủ đầu tư và Admin).',
      'Không sửa/xóa chấm công, phụ cấp hay duyệt ứng lương của tháng đã chốt kỳ lương chính thức.',
      'Không sửa/xóa chấm công của tài khoản cấp Quản lý khác; không tự gắn email Google cho nhân viên.',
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
        title: 'Chuyên cần tháng, Checklist, Đổi ca, Hàng chờ duyệt & Lương trực thuộc',
        subtitle: 'Phạm vi thao tác khóa chặt theo đúng nhân viên bạn phụ trách trực tiếp.',
        requiresModule: 'takeaway',
        steps: [
          {
            title: 'Xếp ca tuần, Checklist quầy & Báo cáo Chuyên cần tháng',
            detail:
              'Trong Phân ca, dùng "Sao chép lịch tuần" để nhân bản lịch ca và cấu hình Checklist mở quầy/đóng ca. Vào Chấm công GPS -> tab "Chuyên cần tháng" để theo dõi đi muộn, về sớm, thiếu check-out và xuất Excel/PDF.',
          },
          {
            title: 'Giám sát Checklist, Lịch tổng hợp & Duyệt hàng loạt theo Cửa hàng',
            detail:
              'Mở Giám sát Checklist để lọc ca thiếu checklist/có sự cố theo ngày; bấm trực tiếp các thẻ có badge trong Tác vụ hoặc Yêu cầu chờ duyệt để mở thẳng hàng chờ, lọc nhanh theo Cửa hàng rồi tích chọn Duyệt hàng loạt cho Đổi/Thay ca, Bổ sung công và Ứng lương Cấp 1.',
          },
          {
            title: 'Thiết lập Cấu hình lương bảo mật & Theo dõi Phiếu lương',
            detail:
              'Vào Tác vụ -> Cấu hình lương để cập nhật ngày công chuẩn quán mình, đơn giá 3 ca, phụ cấp, thưởng và khấu trừ cho tất cả nhân viên thuộc quán đang phụ trách (khi kỳ lương chưa chốt).',
          },
        ],
      },
      {
        id: 'shop-manager-config',
        workspace: 'config',
        title: 'Quản lý nhân sự thuộc quán & Mã NV trong Cấu hình',
        subtitle: 'Khởi tạo hồ sơ nhân viên mới cho quán và kiểm soát trạng thái hoạt động.',
        requiresModule: 'config',
        steps: [
          {
            title: 'Khởi tạo & sửa thông tin cơ bản nhân viên thuộc quán',
            detail:
              'Vào Cấu hình -> Nhân sự & Mã NV để khởi tạo Nhân viên mới thuộc quán bạn phụ trách, gắn Chức danh và Mã NV tự tăng.',
            tip: 'Nhân viên vừa tạo sẽ được Quản lý chuỗi / Chủ đầu tư / Admin duyệt liên kết tài khoản Google khi đăng nhập.',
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
      'Mở ứng dụng tại Trang chủ 2 cột với Tổng quan ngày theo Cửa hàng, Thẻ lương ngày dự kiến, trạng thái chấm công ca và Yêu cầu chờ duyệt kèm số đếm badge.',
      'Dùng "Lịch tổng hợp" kiểm tra trùng lịch Khai Trương – Quầy – OFF toàn cụm Cửa hàng; dùng "Giám sát Checklist" theo dõi tuân thủ mở/đóng quầy theo ngày & sự cố (xuất Excel).',
      'Quản lý các Quầy thuộc nhiều Cửa hàng được giao: bán kính GPS, khung ca mẫu, Lưu ý điểm bán, Checklist mở quầy/đóng ca, Sao chép lịch tuần và xử lý Phản hồi điểm bán.',
      'Xem & xuất Excel/PDF báo cáo Chuyên cần tháng, lọc theo Cửa hàng và Duyệt hàng loạt theo ô chọn cho Đổi / Thay ca, Bổ sung công và Ứng lương Cấp 1.',
      'Mở "Cấu hình lương" và "Bảng tính lương dự kiến" (xuất CSV/Excel) dành cho tất cả Nhân viên thuộc các Cửa hàng đang quản lý; xem "Lương của tôi" + Phiếu lương chính thức PDF cho chính mình.',
      'Trong nhóm Khai Trương đầu mục Tác vụ: xem lịch, bản đồ, báo off hộ; tạo lịch & Nhắc 24h nếu được Admin bật quyền xếp lịch.',
      'Trong Trung tâm Tin nhắn (đặt dưới Yêu cầu chờ duyệt): dùng Tin nhắn mới (tab Cá nhân), Tạo nhóm mới (2 bước kèm ảnh đại diện), Tạo kênh thông báo một chiều (chỉ Chủ nhóm/Quản trị viên được gửi tin) và gửi Thông báo đến các Cửa hàng hoặc Quầy được phân công quản lý.',
      'Trong Cấu hình -> Nhân sự & Mã NV: khởi tạo Quản lý quán & Nhân viên trong các Cửa hàng phụ trách, gán đơn vị và khóa/mở khóa tài khoản thuộc phạm vi.',
    ],
    restrictions: [
      'Phân tầng lương 4 cấp: Quản lý cửa hàng chỉ xem & tính lương cho Nhân viên thuộc các cửa hàng đang quản lý (không xem lương của Quản lý quán / Quản lý chuỗi / CH khác).',
      'Không có quyền Chốt kỳ lương tháng chính thức hoặc Mở khóa kỳ lương (thuộc Quản lý chuỗi, Owner và Admin).',
      'Không sửa/xóa chấm công, phụ cấp hay duyệt ứng lương của tháng đã được chốt kỳ lương chính thức.',
      'Không sửa/xóa công của tài khoản Quản lý khác; không chốt duyệt Cấp 2 ứng lương; không duyệt gán tài khoản Google hay nâng vai trò ngang/cao hơn.',
    ],
    workflows: [
      SHARED_LOGIN_WORKFLOW,
      SHARED_OPENING_SELF_WORKFLOW,
      {
        id: 'store-manager-takeaway-ops',
        workspace: 'takeaway',
        title: 'Phân ca, Sao chép lịch tuần, Checklist, Chuyên cần & Duyệt Cấp 1',
        subtitle: 'Toàn bộ nghiệp vụ Công việc và lương bảo mật trong phạm vi Cửa hàng được giao.',
        requiresModule: 'takeaway',
        steps: [
          {
            title: 'Phân ca, Lưu ý điểm bán, Checklist & Sao chép lịch tuần',
            detail:
              'Mở Phân ca để chọn Quầy thuộc quyền, cấu hình Checklist mở quầy/đóng ca riêng hoặc dùng mẫu chuẩn và Sao chép lịch ca cả tuần nhanh chóng.',
          },
          {
            title: 'Chuyên cần tháng, Đổi/Thay ca, Can thiệp công & Duyệt bổ sung công',
            detail:
              'Trong Chấm công GPS, xem tab Chuyên cần tháng (xuất Excel/PDF), duyệt yêu cầu Đổi/Thay ca, duyệt bổ sung công và tra cứu chi tiết Checklist từng ca của nhân sự thuộc quyền quản lý.',
            tip: 'Hệ thống tự khóa thao tác sửa công/phụ cấp/ứng lương nếu tháng đó đã được Chốt kỳ lương chính thức.',
          },
          {
            title: 'Lịch tổng hợp, Giám sát Checklist & Duyệt hàng loạt theo Cửa hàng',
            detail:
              'Mở Tác vụ -> Lịch tổng hợp hoặc Giám sát Checklist để kiểm tra trùng lịch và ca thiếu checklist; ở hàng chờ Bổ sung công, Ứng lương và Đổi/Thay ca, dùng bộ lọc Cửa hàng và ô chọn để Duyệt hàng loạt nhanh chóng.',
          },
        ],
      },
      {
        id: 'store-manager-config',
        workspace: 'config',
        title: 'Quản lý nhân sự cấp dưới & Mã NV trong Cấu hình',
        subtitle: 'Khởi tạo Quản lý quán và Nhân viên cho các cửa hàng mình phụ trách.',
        requiresModule: 'config',
        steps: [
          {
            title: 'Khởi tạo & cập nhật Quản lý quán / Nhân viên theo Cửa hàng',
            detail:
              'Mở Cấu hình -> Nhân sự & Mã NV để tạo mới hoặc chỉnh sửa Quản lý quán và Nhân viên thuộc các Cửa hàng bạn phụ trách.',
          },
          {
            title: 'Phối hợp duyệt Google & cấp phân hệ',
            detail:
              'Sau khi tạo hồ sơ, nhân sự đăng nhập Google gửi yêu cầu để Quản lý chuỗi, Chủ đầu tư hoặc Admin duyệt gán vào hồ sơ chưa liên kết.',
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
    configAccessLabel: 'Thấy mục Cấu hình (Nhân sự, Duyệt gán Google chờ duyệt) & Toàn quyền nhóm Danh mục (Đơn vị, Ca làm việc, Chức danh, Loại ngày nghỉ)',
    canDo: [
      'Mở app tại Trang chủ 2 cột xem Tổng quan ngày, Thẻ lương ngày dự kiến, Yêu cầu chờ duyệt kèm số đếm badge và trạng thái chấm công ca của cụm Cửa hàng thuộc chuỗi.',
      'Điều phối toàn bộ nhóm Khai Trương (đứng đầu mục Tác vụ) và đối chiếu xung đột với Quầy/OFF trên "Lịch tổng hợp" (xuất Excel).',
      'Quản lý nhóm Danh mục (nằm ngay trên Cấu hình): thêm/sửa/bật-tắt Đơn vị (Cửa hàng, Quán, Quầy kèm GPS & Bộ phận), Ca làm việc, Chức danh và Loại ngày nghỉ.',
      'Quản lý vận hành cụm Cửa hàng được giao: Phân ca, Checklist mở-đóng quầy, "Giám sát Checklist", Sao chép lịch tuần, Chuyên cần tháng (Excel/PDF), lọc Cửa hàng & Duyệt hàng loạt Đổi/Thay ca, Bổ sung công, Ứng lương Cấp 1.',
      'Mở "Cấu hình lương" và "Bảng tính lương dự kiến": Chốt kỳ lương tháng chính thức & Mở khóa khi cần điều chỉnh trong cụm chuỗi, xử lý phiếu lương báo sai sót; xem "Lương của tôi" cho chính mình.',
      'Mở Cấu hình -> Nhân sự & Mã NV và Duyệt Google: khởi tạo/sửa/khóa từ Quản lý cửa hàng trở xuống trong chuỗi, cấp phân hệ truy cập & quyền xem Danh mục cho cấp dưới, và duyệt gán tài khoản Google đang chờ duyệt vào hồ sơ chưa liên kết thuộc phạm vi quản lý.',
      'Mở Trung tâm Tin nhắn (đặt dưới Yêu cầu chờ duyệt) để dùng Tin nhắn mới (tab Cá nhân), Tạo nhóm mới, Tạo kênh thông báo một chiều và gửi Thông báo toàn chuỗi hoặc từng Cửa hàng/Quầy trực thuộc.',
    ],
    restrictions: [
      'Phân tầng lương 4 cấp: chỉ xem, tính và Chốt/Mở khóa kỳ lương trong cụm Cửa hàng thuộc chuỗi được phân công và quản lý trực thuộc (chỉ Admin và Owner có tầm nhìn toàn hệ thống).',
      'Khi kỳ lương tháng đã chốt chính thức, phải Mở khóa kỳ lương (kèm lý do) trước khi điều chỉnh công, phụ cấp hoặc ứng lương tháng đó.',
      'Không tự chốt duyệt Cấp 2 / Chi trả ứng lương và không can thiệp công tài khoản Quản lý ngang/trên cấp.',
      'Khi duyệt tài khoản Google chờ duyệt, chỉ gán vào hồ sơ nhân sự chưa liên kết thuộc phạm vi quản lý (không tạo hồ sơ mới trực tiếp từ hàng chờ Google, không truy cập Hệ thống & Sao lưu JSON).',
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
        title: 'Quản trị cụm CH, Checklist, Chuyên cần, Chốt kỳ lương & Ứng lương',
        subtitle: 'Vận hành quầy, kiểm soát công và chốt kỳ lương chính thức trong phạm vi cụm Cửa hàng.',
        requiresModule: 'takeaway',
        steps: [
          {
            title: 'Lịch tổng hợp, Giám sát Checklist, Duyệt hàng loạt & Chuyên cần tháng',
            detail:
              'Trong Phân ca, cấu hình Checklist chuẩn hoặc theo từng quầy, dùng Sao chép lịch tuần; mở Giám sát Checklist để lọc ca thiếu checklist/sự cố và Lịch tổng hợp để soát trùng ca; dùng lọc Cửa hàng + Duyệt hàng loạt trên các hàng chờ và xem Chuyên cần tháng (Excel/PDF).',
          },
          {
            title: 'Chốt kỳ lương tháng chính thức, Mở khóa & Xử lý phiếu lương báo sai sót',
            detail:
              'Trong Bảng tính lương dự kiến, bấm "Chốt kỳ lương tháng" theo từng Cửa hàng để phát hành Phiếu lương chính thức cho nhân viên (tự khóa sửa công, phụ cấp, ứng lương tháng đó). Nếu có phiếu báo sai sót, lọc "Báo sai sót" để xử lý hoặc Mở khóa kỳ lương khi cần điều chỉnh lại.',
          },
        ],
      },
      {
        id: 'chain-manager-config',
        workspace: 'config',
        title: 'Quản lý nhân sự cấp dưới, Duyệt gán Google & nhóm Danh mục',
        subtitle: 'Khởi tạo cấp dưới, cấp phân hệ từ QL cửa hàng trở xuống và gán tài khoản Google chờ duyệt.',
        requiresModule: 'config',
        steps: [
          {
            title: 'Tạo, sửa, cấp phân hệ & duyệt gán tài khoản Google chờ duyệt',
            detail:
              'Vào Cấu hình -> Nhân sự & Mã NV để khởi tạo hoặc cập nhật Quản lý cửa hàng, Quản lý quán và Nhân viên trong cụm chuỗi, cấp phân hệ truy cập và chỉ định "Quản lý trực tiếp". Vào Duyệt Google & Nhật ký để gán tài khoản Google đang chờ duyệt vào hồ sơ chưa liên kết thuộc phạm vi.',
          },
          {
            title: 'Quản lý nhóm Danh mục (Đơn vị, Ca làm việc, Chức danh, Loại ngày nghỉ)',
            detail:
              'Mở nhóm Danh mục ngay phía trên Cấu hình để quản lý Đơn vị (gắn GPS & Quầy), Ca làm việc, Chức danh và Loại ngày nghỉ dùng chung toàn hệ thống.',
          },
        ],
      },
    ],
  },

  owner: {
    role: 'owner',
    title: roleLabel('owner'),
    shortLabel: 'Owner',
    shortTagline: 'Điều hành toàn chuỗi, Khởi tạo & phân quyền cấp dưới, Duyệt gán Google & Cấu hình lương toàn hệ thống',
    summary:
      'Vai trò lãnh đạo / chủ thương hiệu giám sát toàn chuỗi trên giao diện Web HRM 2 cột và di động. Owner có quyền quản lý nhân sự & phân quyền cấp dưới, duyệt gán tài khoản Google chờ duyệt vào hồ sơ chưa liên kết, Cấu hình & Bảng tính lương dự kiến toàn hệ thống, và chốt duyệt Cấp 2 + Chi trả ứng lương.',
    defaultScheduleLabel: 'Bật mặc định (Cho phép tạo & xếp lịch khai trương)',
    canGoOpeningPolicy: 'Bật mặc định (Owner, Admin và Quản lý chuỗi có thể điều chỉnh)',
    configAccessLabel: 'Thấy mục Cấu hình (Nhân sự cấp dưới & Duyệt gán Google chờ duyệt) + Toàn quyền Cấu hình & Bảng tính lương dự kiến',
    canDo: [
      'Mở app tại Trang chủ 2 cột với Tổng quan ngày toàn chuỗi, Thẻ lương ngày dự kiến, trạng thái chấm công ca và Yêu cầu chờ duyệt kèm số đếm badge.',
      'Mở Cấu hình -> Nhân sự & Mã NV để khởi tạo người dùng mới (từ Quản lý chuỗi trở xuống), chỉnh quyền phân hệ truy cập, quyền xem Danh mục và quyền xếp lịch khai trương cho cấp dưới.',
      'Mở Cấu hình -> Duyệt Google & Nhật ký để gán tài khoản Google đang chờ duyệt vào các hồ sơ nhân sự chưa liên kết trên toàn chuỗi.',
      'Toàn quyền xem "Cấu hình lương" & "Bảng tính lương dự kiến": Chốt kỳ lương tháng chính thức, Mở khóa khi cần điều chỉnh, phát hành Phiếu lương chính thức PDF, giải quyết phiếu lương báo sai sót; xem "Lương của tôi" cho bản thân.',
      'Lọc nhanh theo Cửa hàng và tích chọn Duyệt hàng loạt / Từ chối hàng loạt (kèm phê duyệt Cấp 2 & Đã chi trả Ứng lương, Duyệt công, Đổi/Thay ca) toàn chuỗi.',
      'Toàn quyền điều phối nhóm Khai Trương, xem "Lịch tổng hợp" (Khai Trương · Quầy · OFF) và "Giám sát Checklist" theo quầy/ngày/sự cố; giám sát Sao chép lịch tuần và Chuyên cần tháng Excel/PDF.',
      'Dùng Trung tâm Tin nhắn (đặt dưới Yêu cầu chờ duyệt) để gửi Tin nhắn mới (tab Cá nhân), Tạo nhóm mới, Tạo kênh thông báo một chiều và phát Thông báo toàn hệ thống hoặc theo chuỗi / cửa hàng / quầy / bộ phận; tự cập nhật hồ sơ & ảnh đại diện tại Cá nhân.',
      'Quản lý công toàn hệ thống và xử lý Phản hồi điểm bán.',
    ],
    restrictions: [
      'Khi kỳ lương tháng của cửa hàng đã Chốt chính thức, hệ thống khóa chỉnh sửa công, phụ cấp và ứng lương tháng đó cho đến khi Owner / Quản lý chuỗi / Admin Mở khóa lại.',
      'Không tạo/sửa tài khoản Admin hoặc Owner khác, không truy cập Hệ thống & Sao lưu JSON, và khi duyệt Google chỉ gán vào hồ sơ nhân sự chưa liên kết.',
      'Chỉ xem nhóm Danh mục ở chế độ chỉ đọc nếu được cấp quyền "Cho phép xem nhóm Danh mục".',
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
        title: 'Chốt kỳ lương tháng chính thức, Chốt duyệt Cấp 2 Ứng lương & Giám sát Takeaway',
        subtitle: 'Bao quát mọi Cửa hàng, Quầy, kỳ lương chính thức và dòng tiền ứng lương toàn hệ thống.',
        requiresModule: 'takeaway',
        steps: [
          {
            title: 'Cấu hình lương, Chốt kỳ lương tháng & Xử lý phiếu lương báo sai sót',
            detail:
              'Mở Tác vụ -> Bảng tính lương dự kiến để đối soát Chuyên cần tháng, bấm "Chốt kỳ lương tháng" phát hành Phiếu lương chính thức cho từng Cửa hàng (khóa sửa công, phụ cấp, ứng lương tháng đó), Mở khóa kèm lý do nếu cần sửa và xử lý các phiếu báo sai sót.',
          },
          {
            title: 'Chốt duyệt Cấp 2, Duyệt hàng loạt theo Cửa hàng & Giám sát Checklist/Lịch tổng hợp',
            detail:
              'Bấm badge ở Duyệt ứng lương, Bổ sung công hoặc Phản hồi điểm bán để mở thẳng hàng chờ: lọc Cửa hàng và Duyệt hàng loạt nhiều phiếu cùng lúc, phê duyệt Cấp 2 + Chi trả ứng lương; theo dõi Lịch tổng hợp và Giám sát Checklist toàn chuỗi.',
          },
        ],
      },
      {
        id: 'owner-notifications-prefs',
        workspace: 'config',
        title: 'Trung tâm Tin nhắn nội bộ, Kênh thông báo & Hồ sơ (Cá nhân)',
        subtitle: 'Owner điều hành truyền thông nội bộ toàn hệ thống và tự cập nhật hồ sơ cá nhân.',
        steps: [
          {
            title: 'Tab Cá nhân, Tạo nhóm mới, Kênh thông báo & Web Push tại Trung tâm Tin nhắn',
            detail:
              'Mở mục Tin nhắn để gửi Tin nhắn mới (tab Cá nhân), Tạo nhóm mới (2 bước kèm ảnh đại diện), Tạo kênh thông báo một chiều (chỉ Chủ nhóm/Quản trị viên được nhắn), gửi Thông báo hệ thống hoặc theo từng Cửa hàng/Quầy/Chuỗi; vào Cá nhân để cập nhật ảnh đại diện, ngày sinh, SĐT, giới thiệu hoặc đổi giao diện.',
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
    configAccessLabel: 'Toàn quyền Cấu hình (Nhân sự & Mã NV, Duyệt Google & Nhật ký, Hệ thống & Sao lưu), nhóm Danh mục + Bảng tính & Cấu hình lương toàn hệ thống',
    canDo: [
      'Mở ứng dụng tại Trang chủ Web HRM 2 cột: Tổng quan ca làm việc, Yêu cầu chờ duyệt kèm số đếm badge điều hướng thẳng hàng chờ, thẻ Tổng lương ngày dự kiến & danh sách ca trực tiếp (hỗ trợ Tìm nhanh Ctrl+K).',
      'Mở nhóm Khai Trương đứng đầu mục Tác vụ (Lịch, Bản đồ, Tạo lịch, Báo off, Nhắc 24h) cùng "Lịch tổng hợp" hợp nhất Khai Trương – Quầy – OFF toàn hệ thống.',
      'Toàn quyền nhóm Công việc: Phân ca, Sao chép lịch tuần, Checklist chuẩn & "Giám sát Checklist" theo quầy/ngày/sự cố, Bản đồ Quán/Cửa hàng/Quầy, Chuyên cần tháng (Excel/PDF), lọc Cửa hàng & Duyệt hàng loạt theo ô chọn cho Đổi/Thay ca, Bổ sung công và Ứng lương.',
      'Toàn quyền "Cấu hình lương" & "Bảng tính lương dự kiến": Chốt kỳ lương tháng chính thức, Mở khóa kỳ lương khi cần điều chỉnh, phát hành Phiếu lương chính thức PDF và giải quyết phiếu báo sai sót; xem "Lương của tôi" cho bản thân và chốt duyệt Cấp 2 + Chi trả Ứng lương.',
      'Toàn quyền nhóm Danh mục (nằm ngay trên Cấu hình): quản lý Đơn vị (Cửa hàng, Quán, Quầy kèm GPS & Bộ phận), Ca làm việc, Chức danh và Loại ngày nghỉ dùng chung toàn hệ thống.',
      'Cấu hình -> Nhân sự & Mã NV: tạo/sửa/xóa tài khoản, gán vai trò 6 cấp, Chức danh, cấu hình tiền tố/hậu tố/số bắt đầu Mã NV tự tăng và cấp Mã NV hàng loạt.',
      'Gán "Quản lý trực tiếp", chọn nhiều Cửa hàng phụ trách, cấp phân hệ (Khai Trương / Công việc), bật/tắt "Cho phép xếp lịch khai trương", "Có thể đi khai trương" và "Cho phép xem nhóm Danh mục".',
      'Cấu hình -> Duyệt Google & Nhật ký: duyệt gắn tài khoản Google vào hồ sơ có sẵn hoặc tạo hồ sơ mới; tra cứu Nhật ký thao tác toàn hệ thống.',
      'Cấu hình -> Hệ thống & Sao lưu: đồng bộ quyền truy cập đội ngũ (UID) và Xuất / Nhập tệp sao lưu JSON toàn dữ liệu.',
      'Trung tâm Tin nhắn nội bộ (ngay dưới Yêu cầu chờ duyệt): gửi Tin nhắn mới (tab Cá nhân), Tạo nhóm mới, Tạo kênh thông báo một chiều, phát Thông báo toàn hệ thống hoặc theo Chuỗi / Cửa hàng / Quầy / Bộ phận, ghim tin quan trọng và quản lý tắt tiếng / Web Push.',
    ],
    restrictions: [
      'Không tự hạ vai trò hoặc tự khóa chính tài khoản Quản trị viên đang đăng nhập để tránh mất quyền quản trị hệ thống.',
      'Khi kỳ lương tháng đã chốt chính thức, hệ thống khóa dữ liệu chấm công, phụ cấp và ứng lương tháng đó; cần bấm Mở khóa (kèm lý do) nếu muốn điều chỉnh lại.',
      'Mọi thao tác phân quyền, chốt/mở khóa kỳ lương, duyệt Google, điều chỉnh lương và can thiệp công đều được ghi nhận để phục vụ đối soát.',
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
        title: '02. Phân hệ HRM, Checklist, Chuyên cần tháng & Chốt kỳ lương chính thức',
        subtitle: 'Quản trị toàn bộ Cửa hàng/Quầy, lịch tuần, chấm công, chốt kỳ lương tháng và ứng lương.',
        requiresModule: 'takeaway',
        steps: [
          {
            title: 'Lịch tổng hợp, Giám sát Checklist, Duyệt hàng loạt & Chuyên cần tháng',
            detail:
              'Mở Lịch tổng hợp để theo dõi toàn bộ Khai Trương – Quầy – OFF; dùng Giám sát Checklist lọc theo Quầy, ngày và sự cố; cấu hình GPS, Checklist chuẩn, Sao chép lịch tuần, xem Chuyên cần tháng (Excel/PDF) và lọc Cửa hàng + Duyệt hàng loạt trên các hàng chờ.',
          },
          {
            title: 'Chốt kỳ lương tháng chính thức, Mở khóa, Xử lý sai sót & Duyệt Cấp 2',
            detail:
              'Mở Bảng tính lương dự kiến để Chốt kỳ lương tháng phát hành Phiếu lương chính thức PDF cho nhân viên (tự khóa sửa công, phụ cấp, ứng lương tháng đó), Mở khóa kèm lý do nếu cần điều chỉnh và xử lý phiếu báo sai sót; chốt duyệt Cấp 2 + Chi trả Ứng lương toàn hệ thống.',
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
              'Trong Cấu hình -> Nhân sự & Mã NV, thiết lập tiền tố/số đệm/bước nhảy Mã NV tự động, tích chọn phân hệ (Khai Trương, HRM...) và phân công nhiều Cửa hàng / Quán phụ trách.',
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
        title: '04. Nhóm Danh mục, Duyệt Google & Nhật ký thao tác',
        subtitle: 'Quản trị 4 danh mục dùng chung (Đơn vị, Ca làm việc, Chức danh, Loại ngày nghỉ) và duyệt tài khoản Google.',
        requiresModule: 'config',
        steps: [
          {
            title: 'Quản lý nhóm Danh mục (Đơn vị, Ca làm việc, Chức danh, Loại ngày nghỉ)',
            detail:
              'Mở nhóm Danh mục ngay phía trên Cấu hình để thêm, sửa, bật/tắt Đơn vị (Cửa hàng, Quán, Quầy gắn GPS & Bộ phận), Ca làm việc, Chức danh và Loại ngày nghỉ dùng chung toàn hệ thống.',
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
            title: 'Trung tâm Tin nhắn, Kênh thông báo & Hồ sơ tự cập nhật (Cá nhân)',
            detail:
              'Vào mục Cá nhân để tự cập nhật ảnh đại diện (đồng bộ toàn hệ thống), ngày sinh, SĐT, giới thiệu bản thân, đổi giao diện Sáng/Tối/Thiết bị và xóa cache PWA; mở mục Tin nhắn để dùng tab Cá nhân, Tạo nhóm mới (2 bước có ảnh đại diện), Tạo kênh thông báo một chiều, phát thông báo theo chi nhánh/quán/chuỗi và cấu hình Web Push 18:00.',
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
