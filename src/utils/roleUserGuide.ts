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
  title: 'Đăng nhập Google, phân hệ được cấp & giao diện',
  subtitle: 'Áp dụng cho mọi tài khoản ngay khi truy cập ứng dụng trên web hoặc PWA di động.',
  steps: [
    {
      title: 'Đăng nhập lần đầu & chờ Admin duyệt liên kết Google',
      detail:
        'Bấm "Đăng nhập bằng Google". Nếu tài khoản Google chưa gắn vào hồ sơ nhân sự, hệ thống sẽ mở biểu mẫu Gửi yêu cầu tham gia để Admin duyệt ghép vào hồ sơ của bạn hoặc tạo mới.',
      tip: 'Nếu tài khoản của bạn đã được Admin gán sẵn email trước đó, hệ thống tự động liên kết ở lần đăng nhập đầu tiên.',
    },
    {
      title: 'Hiển thị phân hệ theo quyền Admin cấp',
      detail:
        'Thanh trên cùng chỉ hiển thị các phân hệ bạn được Admin mở quyền (Khai Trương, Quầy Takeaway, và Cấu hình đối với Quản lý/Admin). Tài khoản cũ mặc định chỉ mở Khai Trương; phân hệ chưa được cấp sẽ ẩn hoàn toàn.',
      tip: 'Nếu được cấp từ 2 phân hệ trở lên, bạn có thể chọn "Phân hệ mặc định khi mở ứng dụng" trong mục Thông báo hoặc Cấu hình.',
    },
    {
      title: 'Chế độ Sáng / Tối / Theo thiết bị & Chuông báo',
      detail:
        'Đổi giao diện nhanh ở đáy thanh bên máy tính, nút góc phải trên di động hoặc trong Thông báo/Cấu hình. Bật Thông báo nền (Web Push) và cấu hình Pop-up, Chuông, Rung riêng cho từng thiết bị.',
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
  title: 'Chấm công GPS Quầy Takeaway & Gửi phản hồi điểm bán',
  subtitle: 'Quy trình vào ca, xác nhận lưu ý điểm bán và báo cáo sự cố tại quầy.',
  requiresModule: 'takeaway',
  steps: [
    {
      title: 'Kiểm tra ca làm & Bắt buộc đọc "Lưu ý điểm bán"',
      detail:
        'Trong mục Chấm công & Ca, xem danh sách ca được phân công theo ngày/quầy. Khi bấm Check-in vào ca, hộp thoại Lưu ý điểm bán sẽ bật lên — bạn phải đọc và đánh dấu "Tôi đã đọc & hiểu rõ lưu ý điểm bán" trước khi chốt giờ vào ca.',
    },
    {
      title: 'Đối chiếu vị trí GPS theo bán kính quầy',
      detail:
        'Hệ thống tự đo khoảng cách GPS hiện tại tới tọa độ quầy (so với bán kính cho phép, ví dụ 150m). Nếu đứng ngoài vùng quy định, hệ thống sẽ gắn cảnh báo GPS và yêu cầu ghi chú giải trình kèm giờ chấm công.',
      tip: 'Luôn đứng gần quầy và bật quyền Vị trí trên trình duyệt/PWA trước khi bấm Check-in hoặc Check-out.',
    },
    {
      title: 'Xem Bản đồ điểm bán & Gửi phản hồi tại quầy',
      detail:
        'Dùng tab Bản đồ quầy để mở chỉ đường tới quầy Takeaway. Nếu phát sinh thiếu vật tư, hỏng thiết bị hay sự cố vận hành, mở tab Phản hồi điểm bán để tạo phản hồi gắn đúng quầy cho Quản lý xử lý.',
    },
  ],
};

export const ROLE_USER_GUIDES: Record<UserRole, RoleGuideDefinition> = {
  staff: {
    role: 'staff',
    title: roleLabel('staff'),
    shortLabel: 'Nhân viên',
    shortTagline: 'Tham gia điểm khai trương, chấm công GPS tại quầy & báo lịch off cá nhân',
    summary:
      'Tài khoản tác nghiệp tuyến đầu. Nhân viên có thể làm việc và được gán cùng lúc tại nhiều Cửa hàng; xem đúng các lịch trình khai trương và ca Takeaway của mình, xác nhận tham gia hoặc báo bận theo từng ngày, tự đăng ký lịch off, chấm công GPS và gửi phản hồi điểm bán.',
    defaultScheduleLabel: 'Tắt mặc định (không xếp lịch khai trương)',
    canGoOpeningPolicy: 'Bật mặc định (Admin / Quản lý chuỗi có thể tắt nếu chỉ làm tại quầy)',
    configAccessLabel: 'Không thấy tab Cấu hình (dùng tab Thông báo để chỉnh giao diện & phân hệ mặc định)',
    canDo: [
      'Xem các điểm khai trương mà mình được phân công và xem danh sách đồng đội đi cùng điểm.',
      'Có thể thuộc cùng lúc nhiều Cửa hàng — mọi Quản lý phụ trách ít nhất 1 Cửa hàng chung đều có thể xem, xếp ca và quản lý thông tin cơ bản của bạn.',
      'Xác nhận tham gia hoặc Báo bận từng ngày/toàn đợt cho điểm khai trương.',
      'Tự đăng ký, chỉnh sửa và xóa lịch nghỉ (OFF) cá nhân theo từng buổi.',
      'Xem Bản đồ các điểm khai trương sắp tới và Bản đồ quầy Takeaway.',
      'Chấm công Check-in / Check-out GPS tại Quầy Takeaway sau khi xác nhận Lưu ý điểm bán.',
      'Gửi Phản hồi điểm bán tại quầy được phân công và theo dõi trạng thái xử lý.',
      'Cài đặt thông báo đẩy Web Push, âm thanh chuông/pop-up, giao diện Sáng/Tối và phân hệ mặc định tại tab Thông báo.',
    ],
    restrictions: [
      'Không thấy tab Cấu hình trên thanh phân hệ và không thể tạo/sửa người dùng hay đơn vị.',
      'Không thể tạo, sửa, hủy lịch khai trương hoặc xem toàn bộ lịch của nhân sự ở điểm khác mình không tham gia.',
      'Không thể tạo quầy, xếp ca Takeaway hoặc đổi trạng thái xử lý phản hồi của người khác.',
      'Chỉ nhìn thấy các phân hệ đã được Quản trị viên bật trong hồ sơ tài khoản.',
    ],
    workflows: [
      SHARED_LOGIN_WORKFLOW,
      SHARED_OPENING_SELF_WORKFLOW,
      SHARED_TAKEAWAY_ATTENDANCE_WORKFLOW,
      {
        id: 'staff-preferences',
        workspace: 'config',
        title: 'Thiết lập cá nhân tại tab Thông báo (thay cho Cấu hình)',
        subtitle: 'Nhân viên không mở tab Cấu hình nhưng vẫn có toàn bộ tùy chỉnh thiết bị trong tab Thông báo.',
        steps: [
          {
            title: 'Chọn phân hệ mặc định khi mở app',
            detail:
              'Nếu được cấp cả Khai Trương và Quầy Takeaway, chọn phân hệ bạn dùng thường xuyên nhất ngay đầu tab Thông báo để mỗi lần mở app vào thẳng màn hình đó.',
          },
          {
            title: 'Bật thông báo nền 18:00 & nghe thử chuông báo',
            detail:
              'Kích hoạt Web Push (trên iPhone/iPad cần Thêm vào Màn hình chính từ Safari trước) và bật công tắc nhắc lịch 18:00 chiều tối hôm trước.',
          },
        ],
      },
    ],
  },

  shop_manager: {
    role: 'shop_manager',
    title: roleLabel('shop_manager'),
    shortLabel: 'Quản lý quán',
    shortTagline: 'Chọn nhiều Cửa hàng/Bộ phận quản lý nhân sự Khai Trương; không gán quầy Takeaway',
    summary:
      'Vai trò quản lý chuyên trách đội ngũ khai trương theo Bộ phận, các Cửa hàng được chọn (đa cửa hàng) hoặc nhân sự do mình khởi tạo (không gắn phạm vi quầy Takeaway). Có toàn quyền xem lịch trình khai trương, báo lịch off hộ nhân sự và tự khởi tạo/quản lý thông tin cơ bản cho nhân viên trùng ít nhất 1 Cửa hàng trong tab Cấu hình.',
    defaultScheduleLabel: 'Tắt mặc định (Admin bật "Cho phép xếp lịch khai trương" khi cần)',
    canGoOpeningPolicy: 'Bật mặc định (chỉ Admin hoặc Quản lý chuỗi được điều chỉnh)',
    configAccessLabel: 'Thấy tab Cấu hình (gồm Người dùng thuộc quyền, Nhật ký của bạn & Thông báo/Giao diện)',
    canDo: [
      'Xem toàn bộ lịch trình khai trương trên Gantt, Bản đồ điểm khai trương và danh sách sự kiện.',
      'Đăng ký, chỉnh sửa hoặc xóa lịch off hộ nhân sự khác.',
      'Nếu được Admin bật "Cho phép tạo & xếp lịch khai trương": được tạo/sửa/hủy/khôi phục điểm khai trương, gán nhân sự và bấm Nhắc lịch 24h.',
      'Mở tab Cấu hình -> Người dùng để chọn nhiều Cửa hàng khi tạo/sửa Nhân viên thuộc quyền (trùng ít nhất 1 Cửa hàng chung, cùng Bộ phận hoặc do chính mình tạo) và khóa/mở khóa tài khoản; các Cửa hàng ngoài phạm vi của nhân viên được giữ nguyên.',
      'Xem Nhật ký thao tác của chính mình và cấu hình thông báo/giao diện cá nhân trong tab Cấu hình.',
    ],
    restrictions: [
      'Không gắn danh sách Quầy Takeaway nên không điều phối mục Quản lý quầy hay xếp ca Takeaway (trừ khi được phân công như nhân sự thường nếu Admin bật Quầy Takeaway).',
      'Trong Cấu hình -> Người dùng, chỉ nhìn thấy và thao tác được với Nhân viên có ít nhất 1 Cửa hàng chung, cùng Bộ phận hoặc do mình tạo ra — không sửa được quản lý khác, không gỡ Cửa hàng thuộc quản lý khác, không đổi vai trò hay bật tắt phân hệ.',
      'Nhân viên mới tạo chỉ được dùng khi Quản trị viên duyệt gán liên kết tài khoản Google.',
      'Không truy cập mục Đơn vị, Duyệt Google hay Sao lưu JSON toàn hệ thống.',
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
              'Khi được Admin mở công tắc "Cho phép xếp lịch khai trương", bấm "Tạo lịch khai trương", dán link hoặc tọa độ Google Maps, chọn từng ngày diễn ra trên lịch rồi gán nhân sự có cờ "Có thể đi khai trương" theo từng buổi. Dùng nút "Nhắc lịch" để quét các ca chưa xác nhận trong 24h tới.',
            tip: 'Nếu chưa thấy nút "Tạo lịch khai trương", hãy nhờ Admin bật quyền xếp lịch trong tab Cấu hình -> Người dùng.',
          },
        ],
      },
      SHARED_TAKEAWAY_ATTENDANCE_WORKFLOW,
      {
        id: 'shop-manager-config',
        workspace: 'config',
        title: 'Quản lý nhân sự thuộc Bộ phận trong tab Cấu hình',
        subtitle: 'Tạo nhanh hồ sơ nhân viên mới để Admin duyệt gắn Google và kiểm soát trạng thái hoạt động.',
        requiresModule: 'config',
        steps: [
          {
            title: 'Tạo mới & sửa thông tin cơ bản nhân viên thuộc quyền',
            detail:
              'Vào Cấu hình -> Người dùng (danh sách chỉ hiển thị nhân sự cùng Bộ phận hoặc do bạn khởi tạo). Bấm Thêm nhân viên, nhập Tên nội bộ, Tên đăng nhập và chọn Đơn vị/Bộ phận tương ứng.',
            tip: 'Nhân viên vừa tạo sẽ mặc định bật phân hệ Khai Trương; mọi yêu cầu mở thêm Quầy Takeaway hoặc gắn email Google sẽ do Admin hoàn tất.',
          },
          {
            title: 'Khóa / Mở khóa tài khoản & xem Nhật ký thao tác',
            detail:
              'Khi nhân sự nghỉ việc hoặc tạm ngưng đi làm, mở chi tiết nhân viên để Khóa tài khoản. Chuyển sang mục "Duyệt Google & Nhật ký" trong Cấu hình để kiểm tra lịch sử các thao tác bạn đã thực hiện.',
          },
        ],
      },
    ],
  },

  store_manager: {
    role: 'store_manager',
    title: roleLabel('store_manager'),
    shortLabel: 'QL cửa hàng',
    shortTagline: 'Quản lý nhiều Cửa hàng được giao, các Quầy trực thuộc & nhân sự trùng Cửa hàng',
    summary:
      'Quản lý trực tiếp theo phân cấp đa Cửa hàng → Quầy Takeaway do Admin hoặc Quản lý chuỗi cấp trên phân công. Một Quản lý cửa hàng có thể phụ trách nhiều Cửa hàng; có toàn quyền điều phối quầy, xếp ca, kiểm duyệt chấm công GPS và xử lý phản hồi cho mọi Quầy thuộc các Cửa hàng mình phụ trách, đồng thời quản lý nhân viên có ít nhất 1 Cửa hàng chung.',
    defaultScheduleLabel: 'Tắt mặc định (Admin bật "Cho phép xếp lịch khai trương" khi cần)',
    canGoOpeningPolicy: 'Bật mặc định (chỉ Admin hoặc Quản lý chuỗi được điều chỉnh)',
    configAccessLabel: 'Thấy tab Cấu hình (Người dùng trùng Cửa hàng, Nhật ký của bạn & Thông báo/Giao diện)',
    canDo: [
      'Nếu được cấp phân hệ Quầy Takeaway: quản lý các Quầy thuộc nhiều Cửa hàng được giao (sửa thông tin quầy, bán kính GPS, Lưu ý điểm bán, khung ca mẫu).',
      'Xếp ca làm việc theo khung ca từng quầy (mặc định lọc nhân viên thuộc Cửa hàng của quầy kèm tùy chọn mượn nhân sự cửa hàng khác; tự cảnh báo trùng ca hoặc trùng lịch khai trương).',
      'Theo dõi lịch sử Chấm công GPS (bao gồm cờ cảnh báo ngoài vùng GPS) và xử lý Phản hồi điểm bán cho các Quầy thuộc tập Cửa hàng mình phụ trách.',
      'Trong Khai Trương: xem toàn bộ lịch trình, báo lịch off hộ nhân sự; tạo/sửa lịch khai trương nếu được Admin bật quyền xếp lịch.',
      'Trong Cấu hình -> Người dùng: tạo mới, sửa thông tin cơ bản, gán nhiều Cửa hàng trong phạm vi mình và khóa/mở khóa nhân viên có ít nhất 1 Cửa hàng trùng khớp (các Cửa hàng ngoài phạm vi của nhân viên vẫn được giữ nguyên).',
    ],
    restrictions: [
      'Không xem/sửa được Quầy, Ca làm, Chấm công hay Phản hồi của các Cửa hàng không được Admin hoặc Quản lý chuỗi phân công.',
      'Không tự tạo/xóa danh mục Đơn vị hay tự đổi phân công Cửa hàng của chính mình.',
      'Không tự gán liên kết Google cho nhân viên, không nâng vai trò hoặc cấp quyền phân hệ (chỉ Admin làm được).',
    ],
    workflows: [
      SHARED_LOGIN_WORKFLOW,
      SHARED_OPENING_SELF_WORKFLOW,
      {
        id: 'store-manager-takeaway-ops',
        workspace: 'takeaway',
        title: 'Vận hành Quầy thuộc Cửa hàng: Cấu hình điểm bán, Xếp ca & Xử lý phản hồi',
        subtitle: 'Toàn bộ nghiệp vụ Quầy Takeaway trong phạm vi các Cửa hàng được Admin giao.',
        requiresModule: 'takeaway',
        steps: [
          {
            title: 'Thiết lập Quầy, bán kính GPS & Lưu ý điểm bán',
            detail:
              'Mở tab Quản lý quầy. Khi tạo hoặc sửa quầy, chọn đúng Cửa hàng thuộc quyền bạn, dán link hoặc tọa độ Google Maps, cài bán kính chấm công (10m–5.000m), khung ca mẫu (giờ vào/ra, cho phép Check-in sớm, trễ cho phép) và nội dung "Lưu ý điểm bán" bắt buộc nhân viên phải đọc khi vào ca.',
          },
          {
            title: 'Xếp ca cho nhân viên & kiểm tra xung đột chéo phân hệ',
            detail:
              'Trong tab Chấm công & Ca, chọn Quầy và Ngày để xếp ca từ khung ca mẫu. Hệ thống tự động kiểm tra nếu nhân viên đã có ca tại quầy khác hoặc có lịch đi Khai Trương cùng ngày.',
            tip: 'Dùng chế độ Theo dõi Chấm công GPS để kiểm tra khoảng cách thực tế khi nhân viên Check-in/Check-out.',
          },
          {
            title: 'Tiếp nhận & cập nhật trạng thái Phản hồi điểm bán',
            detail:
              'Vào tab Phản hồi điểm bán để xem các sự cố tại quầy thuộc Cửa hàng mình và chuyển trạng thái từ "Mới gửi" → "Đang xử lý" → "Đã giải quyết" kèm ghi chú phản hồi.',
          },
        ],
      },
      {
        id: 'store-manager-config',
        workspace: 'config',
        title: 'Quản lý nhân viên thuộc Cửa hàng trong tab Cấu hình',
        subtitle: 'Khởi tạo hồ sơ nhân sự cho quầy của mình và theo dõi nhật ký thao tác cá nhân.',
        requiresModule: 'config',
        steps: [
          {
            title: 'Tạo mới & cập nhật nhân viên theo Cửa hàng',
            detail:
              'Mở Cấu hình -> Người dùng. Danh sách tự lọc chỉ còn nhân viên thuộc Cửa hàng bạn quản lý hoặc do bạn tạo. Khi thêm mới, chọn đúng Cửa hàng của bạn để nhân viên tự nhận phân vùng.',
          },
          {
            title: 'Nhờ Admin duyệt Google & cấp phân hệ Quầy Takeaway',
            detail:
              'Sau khi bạn tạo hồ sơ nhân sự mới, nhân viên đó cần đăng nhập Google và gửi yêu cầu liên kết (hoặc bạn báo Admin gắn email), đồng thời Admin tích chọn phân hệ "Quầy Takeaway" cho nhân viên để họ chấm công trên app.',
          },
        ],
      },
    ],
  },

  chain_manager: {
    role: 'chain_manager',
    title: roleLabel('chain_manager'),
    shortLabel: 'Quản lý chuỗi',
    shortTagline: 'Điều hành Khai Trương toàn chuỗi, quản lý cụm nhiều Cửa hàng & cấp QL cửa hàng trực thuộc',
    summary:
      'Cấp quản lý cụm nhiều Cửa hàng và là quản lý cấp trên trực tiếp của các Quản lý cửa hàng trực thuộc. Trên Khai Trương, Quản lý chuỗi điều phối toàn hệ thống và bật/tắt cờ "Có thể đi khai trương". Trên Quầy Takeaway và tab Cấu hình, phạm vi của Quản lý chuỗi giới hạn theo danh sách nhiều Cửa hàng được Admin phân công.',
    defaultScheduleLabel: 'Bật mặc định (Cho phép tạo & xếp lịch khai trương)',
    canGoOpeningPolicy: 'Bật mặc định + ĐƯỢC PHÉP bật/tắt quyền đi khai trương cho nhân sự',
    configAccessLabel: 'Thấy tab Cấu hình (Người dùng trực thuộc cụm CH, Đơn vị được giao, Nhật ký của bạn & Thông báo/Giao diện)',
    canDo: [
      'Điều phối toàn bộ lịch Khai Trương trên cả nước (tạo, sửa, hủy, khôi phục lịch, gán nhân sự, gửi nhắc lịch 24h và báo off hộ).',
      'Quản lý cụm nhiều Cửa hàng được Admin giao: tạo quầy mới trong các Cửa hàng đó, chỉnh sửa GPS/bán kính/lưu ý quầy, xếp ca, theo dõi chấm công và xử lý Phản hồi điểm bán thuộc phạm vi mình.',
      'Là cấp trên trực tiếp của Quản lý cửa hàng trực thuộc: được tạo mới tài khoản Quản lý cửa hàng (tự mở sẵn phân hệ Takeaway) hoặc Nhân viên, chỉnh sửa thông tin, khóa/mở khóa và phân công danh sách Cửa hàng phụ trách nằm trong tập Cửa hàng của mình.',
      'Trong Cấu hình -> Đơn vị: cập nhật thông tin và bật/tắt hoạt động các Cửa hàng thuộc phạm vi phụ trách.',
      'Trong Cấu hình -> Người dùng: bật/tắt công tắc "Có thể đi khai trương" (canGoOpening) để lọc danh sách ứng viên phù hợp khi xếp lịch khai trương; tự động giữ nguyên các Cửa hàng ngoài phạm vi của cấp dưới khi cập nhật.',
    ],
    restrictions: [
      'Trong Quầy Takeaway và Cấu hình (Người dùng / Đơn vị), chỉ thấy và thao tác được với các Cửa hàng, Quầy, Quản lý cửa hàng và Nhân viên thuộc tập Cửa hàng mình được Admin gán (chỉ Admin và Owner có tầm nhìn Takeaway toàn chuỗi).',
      'Không tạo/xóa mới danh mục Cửa hàng/Đơn vị toàn hệ thống và không chỉnh sửa Quản lý chuỗi khác, Quản lý quán, Owner hoặc Admin.',
      'Không có quyền duyệt gán tài khoản Google vào hồ sơ nhân sự, không nâng vai trò lên Owner/Admin và không bật/tắt quyền phân hệ hay Xuất/Nhập JSON sao lưu.',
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
              'Bấm "Tạo lịch khai trương", nhập địa điểm Google Maps, chọn từng ngày diễn ra và phân công nhân sự theo từng buổi (Sáng, Chiều, Tối, Cả ngày). Danh sách ứng viên tự ẩn các nhân sự đã tắt cờ "Có thể đi khai trương" để tránh gán nhầm nhân sự chỉ trực quầy.',
          },
          {
            title: 'Nhắc lịch 24h & Khôi phục lịch đã hủy',
            detail:
              'Bấm nút "Nhắc lịch" trên thanh công cụ Gantt để xem trước toàn bộ điểm/nhân sự đang "Chờ xác nhận" trong 24h tới rồi gửi thông báo đẩy hàng loạt. Có thể khôi phục lịch đã hủy kèm xem trước xung đột.',
          },
        ],
      },
      {
        id: 'chain-manager-takeaway',
        workspace: 'takeaway',
        title: 'Quản trị cụm Cửa hàng & Quầy Takeaway được phân công',
        subtitle: 'Tạo quầy, xếp ca, kiểm duyệt chấm công GPS và xử lý phản hồi trong phạm vi nhiều Cửa hàng được giao.',
        requiresModule: 'takeaway',
        steps: [
          {
            title: 'Tạo & cấu hình các Quầy thuộc cụm Cửa hàng phụ trách',
            detail:
              'Trong Quản lý quầy, bạn nhìn thấy toàn bộ quầy thuộc các Cửa hàng mình được gán. Có thể bấm "Tạo quầy mới" gắn vào Cửa hàng trong phạm vi, cài bán kính GPS, khung ca mẫu và Lưu ý điểm bán.',
          },
          {
            title: 'Xếp ca, giám sát Chấm công GPS & Phản hồi điểm bán',
            detail:
              'Khi xếp ca tại một quầy, danh sách tự lọc nhân viên thuộc Cửa hàng đó (bao gồm nhân viên làm nhiều cửa hàng) kèm tùy chọn hiện thêm nhân sự cửa hàng khác. Theo dõi log chấm công và xử lý mọi phản hồi thuộc cụm Cửa hàng của mình.',
          },
        ],
      },
      {
        id: 'chain-manager-config',
        workspace: 'config',
        title: 'Quản lý QL cửa hàng trực thuộc, Nhân viên & Đơn vị trong Cấu hình',
        subtitle: 'Phân cấp quản trị trực tiếp theo cụm Cửa hàng và giữ nguyên Cửa hàng ngoài phạm vi của cấp dưới.',
        requiresModule: 'config',
        steps: [
          {
            title: 'Tạo, sửa, khóa & phân công Cửa hàng cho QL cửa hàng và Nhân viên',
            detail:
              'Vào Cấu hình -> Người dùng. Bạn chỉ thấy các Quản lý cửa hàng và Nhân viên có ít nhất 1 Cửa hàng trùng phạm vi của bạn (hoặc do bạn vừa tạo). Khi tạo hoặc sửa, chọn vai trò Quản lý cửa hàng hay Nhân viên rồi tick các Cửa hàng trong phạm vi để giao việc; các Cửa hàng ngoài phạm vi do QL chuỗi khác giao sẽ tự động được bảo toàn.',
          },
          {
            title: 'Cập nhật Đơn vị được giao & Bật/tắt "Có thể đi khai trương"',
            detail:
              'Vào Cấu hình -> Đơn vị để sửa thông tin hoặc tạm ngưng Cửa hàng thuộc cụm mình, và dùng công tắc "Có thể đi khai trương" trên hồ sơ nhân sự để lọc đội ngũ đi điểm.',
          },
        ],
      },
    ],
  },

  owner: {
    role: 'owner',
    title: roleLabel('owner'),
    shortLabel: 'Owner',
    shortTagline: 'Giám sát toàn chuỗi Khai Trương & Takeaway ở cấp điều hành, không dùng tab Cấu hình',
    summary:
      'Vai trò lãnh đạo / chủ đầu tư giám sát và điều phối toàn bộ hoạt động vận hành trên cả Khai Trương và Quầy Takeaway (xếp lịch khai trương mặc định bật, xem/điều hành mọi quầy, chấm công, bản đồ, phản hồi và xuất báo cáo Excel/PDF). Owner tập trung hoàn toàn vào điều hành tác nghiệp và không tham gia quản trị cấu hình tài khoản hệ thống.',
    defaultScheduleLabel: 'Bật mặc định (Cho phép tạo & xếp lịch khai trương)',
    canGoOpeningPolicy: 'Bật mặc định (chỉ Admin hoặc Quản lý chuỗi được điều chỉnh)',
    configAccessLabel: 'Không thấy tab Cấu hình (giữ tab Thông báo để xem tin, chỉnh giao diện & phân hệ mặc định)',
    canDo: [
      'Toàn quyền điều phối lịch Khai Trương: tạo, sửa, hủy, khôi phục lịch, xếp nhân sự, gửi nhắc lịch 24h, báo off hộ và xuất báo cáo Excel/PDF.',
      'Toàn quyền vận hành hệ thống Quầy Takeaway: quản lý mọi quầy (không giới hạn Cửa hàng), xếp ca, theo dõi chấm công GPS toàn chuỗi, xem Bản đồ và xử lý mọi Phản hồi điểm bán.',
      'Xem tổng quan số liệu thống kê chưa hoàn thành và cảnh báo trùng lịch chéo giữa hai phân hệ.',
      'Tùy chỉnh giao diện Sáng/Tối, thông báo đẩy và phân hệ mặc định cá nhân ngay trong tab Thông báo.',
    ],
    restrictions: [
      'Không thấy tab Cấu hình: không tạo/sửa/xóa tài khoản nhân sự, không chỉnh danh mục Đơn vị, không duyệt liên kết Google và không chạy Sao lưu JSON.',
      'Mọi yêu cầu mở quyền phân hệ mới cho tài khoản hoặc cấp quyền quản trị hệ thống sẽ do Quản trị viên thực hiện.',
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
            title: 'Theo dõi 4 thẻ thống kê & lập lịch khai trương',
            detail:
              'Xem ngay số điểm khai trương đang/sắp diễn ra, tổng ca và cảnh báo trùng lịch từ hôm nay trở đi. Có thể trực tiếp tạo/chỉnh sửa lịch khai trương hoặc nhắc lịch xác nhận 24h.',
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
        title: 'Giám sát Quầy Takeaway, Chấm công & Phản hồi điểm bán',
        subtitle: 'Bao quát toàn bộ các Cửa hàng và Quầy Takeaway trên bản đồ và bảng ca.',
        requiresModule: 'takeaway',
        steps: [
          {
            title: 'Kiểm soát điểm bán & ca làm toàn hệ thống',
            detail:
              'Theo dõi hoạt động từng Cửa hàng/Quầy trên tab Quản lý quầy và Bản đồ, kiểm tra tỷ lệ đúng giờ/đi trễ hoặc cảnh báo GPS ở tab Chấm công & Ca.',
          },
          {
            title: 'Chỉ đạo xử lý Phản hồi điểm bán',
            detail:
              'Theo dõi các phản hồi tồn đọng từ các quầy và cập nhật trạng thái xử lý trực tiếp khi cần.',
          },
        ],
      },
      {
        id: 'owner-notifications-prefs',
        workspace: 'config',
        title: 'Tùy chọn cá nhân của Owner (tại tab Thông báo)',
        subtitle: 'Owner không truy cập tab Cấu hình mà dùng trực tiếp tab Thông báo trong phân hệ làm việc.',
        steps: [
          {
            title: 'Chọn phân hệ mặc định & giao diện',
            detail:
              'Vào tab Thông báo ở Khai Trương hoặc Quầy Takeaway để đặt phân hệ mở sẵn khi vào app, chuyển đổi Sáng/Tối/Theo thiết bị và bật chuông nhắc lịch 18:00.',
          },
        ],
      },
    ],
  },

  admin: {
    role: 'admin',
    title: roleLabel('admin'),
    shortLabel: 'Quản trị viên',
    shortTagline: 'Toàn quyền hệ thống: 2 phân hệ tác nghiệp + Cấu hình phân quyền, Google & Sao lưu',
    summary:
      'Quản trị viên cao nhất có toàn quyền trên mọi phân hệ và toàn bộ tab Cấu hình. Là vai trò duy nhất được quyền cấp phát phân hệ truy cập (`Khai Trương`, `Quầy Takeaway`), duyệt liên kết tài khoản Google vào hồ sơ nhân sự, đổi vai trò 6 cấp, bật/tắt quyền xếp lịch khai trương, xem Nhật ký thao tác toàn hệ thống và Sao lưu/Phục hồi dữ liệu JSON.',
    defaultScheduleLabel: 'Bật mặc định (Toàn quyền tạo, xếp & xóa lịch khai trương)',
    canGoOpeningPolicy: 'Bật mặc định + Toàn quyền bật/tắt cho mọi nhân sự',
    configAccessLabel: 'Toàn quyền 5 mục trong tab Cấu hình (Người dùng, Đơn vị, Duyệt Google & Nhật ký, Hệ thống & Sao lưu, Thông báo & Giao diện)',
    canDo: [
      'Vận hành đầy đủ mọi chức năng của Khai Trương (bao gồm xóa vĩnh viễn lịch khai trương) và Quầy Takeaway (quản lý quầy, ca, chấm công, bản đồ, phản hồi).',
      'Cấu hình -> Người dùng: tạo/sửa/xóa tài khoản, gán vai trò 6 cấp, chọn nhiều Cửa hàng phụ trách cho QL chuỗi, QL cửa hàng, QL quán và Nhân viên; bật/tắt "Cho phép xếp lịch khai trương" và "Có thể đi khai trương".',
      'Cấp quyền truy cập nhiều phân hệ (Khai Trương / Quầy Takeaway) và đặt Phân hệ mặc định cho từng người dùng (tài khoản cũ mặc định chỉ bật Khai Trương cho tới khi Admin cấp thêm).',
      'Cấu hình -> Đơn vị: quản lý danh mục dùng chung gồm Cửa hàng, Quán và Bộ phận (chỉ Admin và Owner có tầm nhìn Takeaway toàn chuỗi; Admin tạo/xóa danh mục gốc).',
      'Cấu hình -> Duyệt Google & Nhật ký: duyệt gắn tài khoản Google gửi yêu cầu vào hồ sơ có sẵn hoặc tạo hồ sơ mới; xem Nhật ký thao tác bất biến của toàn hệ thống.',
      'Cấu hình -> Hệ thống & Sao lưu: chạy Đồng bộ quyền truy cập đội ngũ (UID) và Xuất / Nhập tệp sao lưu JSON toàn dữ liệu.',
    ],
    restrictions: [
      'Không tự hạ vai trò hoặc tự khóa chính tài khoản Quản trị viên đang đăng nhập để tránh mất quyền quản trị hệ thống.',
      'Khi chuyển đổi giữa hai phân hệ, các thao tác duyệt Google và chỉnh phân quyền luôn được ghi lại trong Nhật ký thao tác để kiểm tra về sau.',
    ],
    workflows: [
      SHARED_LOGIN_WORKFLOW,
      {
        id: 'admin-opening-ops',
        workspace: 'opening',
        title: '01. Điều phối toàn trình phân hệ Khai Trương',
        subtitle: 'Tạo, chỉnh sửa, hủy/khôi phục hoặc xóa vĩnh viễn lịch khai trương và nhắc lịch 24h.',
        requiresModule: 'opening',
        steps: [
          {
            title: 'Tạo, xếp lịch, khôi phục & xóa lịch khai trương',
            detail:
              'Admin có toàn quyền quản trị các điểm khai trương trên Gantt và Bản đồ: tạo điểm mới kèm Google Maps, gán ứng viên đủ cờ "Có thể đi khai trương", báo/sửa lịch off hộ bất kỳ nhân sự nào, khôi phục lịch đã hủy hoặc xóa vĩnh viễn lịch sai.',
          },
          {
            title: 'Nhắc xác nhận 24h & Xuất báo cáo Excel / PDF',
            detail:
              'Dùng nút "Nhắc lịch" để gửi thông báo đẩy hàng loạt tới các ca sắp diễn ra trong 24h chưa xác nhận, hoặc xuất báo cáo Excel/PDF theo bộ lọc hiện tại.',
          },
        ],
      },
      {
        id: 'admin-takeaway-ops',
        workspace: 'takeaway',
        title: '02. Điều hành toàn hệ thống Quầy Takeaway',
        subtitle: 'Quản trị toàn bộ Cửa hàng/Quầy, xếp ca, kiểm tra chấm công GPS và xử lý phản hồi.',
        requiresModule: 'takeaway',
        steps: [
          {
            title: 'Quản lý Quầy, khung ca mẫu & Lưu ý điểm bán',
            detail:
              'Tạo và cấu hình mọi Quầy Takeaway gom theo Cửa hàng, đặt tọa độ GPS, bán kính chấm công (10m–5.000m), khung ca mẫu và Lưu ý điểm bán bắt buộc nhân viên xác nhận trước Check-in.',
          },
          {
            title: 'Xếp ca, giám sát Chấm công GPS & Phản hồi điểm bán',
            detail:
              'Xếp ca toàn chuỗi (kèm cảnh báo trùng lịch Khai Trương), kiểm tra các bản ghi ngoài vùng GPS hoặc đi trễ/về sớm, xem Bản đồ quầy và cập nhật trạng thái Phản hồi điểm bán.',
          },
        ],
      },
      {
        id: 'admin-config-users',
        workspace: 'config',
        title: '03. Quản lý Người dùng & Cấp quyền Phân hệ',
        subtitle: 'Thiết lập vai trò 6 cấp, phân công đa Cửa hàng và danh sách phân hệ được phép dùng.',
        requiresModule: 'config',
        steps: [
          {
            title: 'Chọn phân hệ được dùng & phân hệ mặc định cho nhân sự',
            detail:
              'Trong Cấu hình -> Người dùng (khi tạo mới, sửa hoặc duyệt Google), tích chọn các phân hệ nhân sự được truy cập (Khai Trương, Quầy Takeaway...) và chọn Phân hệ mặc định khi mở app. Những phân hệ không được chọn sẽ ẩn hoàn toàn khỏi giao diện của nhân sự đó.',
            tip: 'Tài khoản đã có trước bản cập nhật v3.2.0 mặc định chỉ bật Khai Trương — hãy mở Chỉnh sửa để cấp thêm Quầy Takeaway cho các nhân sự làm việc tại quầy.',
          },
          {
            title: 'Phân quyền 6 vai trò, đa Cửa hàng & 2 công tắc Khai Trương',
            detail:
              'Gán đúng vai trò (Quản trị viên, Owner toàn chuỗi; QL chuỗi, QL cửa hàng, QL quán và Nhân viên có thể chọn nhiều Cửa hàng phụ trách cùng lúc). Điều chỉnh riêng 2 công tắc: "Có thể đi khai trương" (hiện trong danh sách ứng viên) và "Cho phép tạo & xếp lịch khai trương" (mặc định tắt với QL cửa hàng/QL quán/Nhân viên).',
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
              'Mở Cấu hình -> Đơn vị để thêm, sửa, lọc theo phân loại và tắt/bật trạng thái hoạt động. Đơn vị loại "Cửa hàng" dùng để gom nhóm Quầy Takeaway và gán phạm vi cho Quản lý cửa hàng; loại "Quán" và "Bộ phận" dùng gắn nhân sự và Quản lý quán.',
          },
          {
            title: 'Duyệt yêu cầu liên kết Google & tra cứu Nhật ký thao tác',
            detail:
              'Mở Cấu hình -> Duyệt Google & Nhật ký (cũng hiện số huy hiệu chờ duyệt ngay trên tab Cấu hình). Bạn có thể ghép tài khoản Google mới vào hồ sơ nhân sự do Quản lý tạo sẵn hoặc duyệt tạo hồ sơ mới kèm cấp luôn phân hệ. Phía dưới là dòng thời gian Nhật ký thao tác toàn hệ thống có bộ lọc và ô tìm kiếm.',
          },
        ],
      },
      {
        id: 'admin-config-system',
        workspace: 'config',
        title: '05. Hệ thống & Sao lưu JSON + Thông báo cá nhân',
        subtitle: 'Đồng bộ quyền truy cập đội ngũ, sao lưu định kỳ và tùy chỉnh thiết bị.',
        requiresModule: 'config',
        steps: [
          {
            title: 'Xuất / Phục hồi JSON & Đồng bộ quyền truy cập',
            detail:
              'Trong Cấu hình -> Hệ thống & Sao lưu, bấm "Đồng bộ quyền truy cập" nếu cần làm mới liên kết UID toàn bộ nhân sự đang hoạt động, hoặc xuất/nhập bản sao lưu JSON trước các đợt bảo trì lớn.',
          },
          {
            title: 'Thông báo & Giao diện thiết bị',
            detail:
              'Trong Cấu hình -> Thông báo & Giao diện, tùy chỉnh Web Push, pop-up/chuông/rung, giao diện Sáng/Tối và phân hệ mặc định khi đăng nhập.',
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
