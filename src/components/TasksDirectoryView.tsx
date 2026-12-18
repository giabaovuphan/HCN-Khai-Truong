import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronRight,
  Home,
  LayoutGrid,
  LayoutList,
  Search,
  X,
  type LucideIcon,
} from 'lucide-react';
import { TASK_VISUALS, type TaskActionId } from '../shared/taskVisuals';
import { ClearableInput } from './ClearableFields';
import type { CatalogSubTab } from './CatalogWorkspaceView';
import type { ConfigSectionId } from './ConfigWorkspaceView';

export interface TaskDirectoryActionItem {
  id: TaskActionId;
  label: string;
  subtitle: string;
  icon: LucideIcon;
  toneClass: string;
  badge?: number;
  onSelect: () => void;
}

export interface TaskDirectoryGroup {
  id: string;
  title: string;
  items: TaskDirectoryActionItem[];
}

interface TasksDirectoryViewProps {
  canAccessOpening: boolean;
  canAccessTakeaway: boolean;
  canAccessConfigTab: boolean;
  canViewCatalogs?: boolean;
  canConfigureUnits?: boolean;
  canAccessSystemConfig?: boolean;
  canScheduleOpenings?: boolean;
  canApproveAdjustments: boolean;
  canApproveSalaryAdvances: boolean;
  canManagePayrollConfig?: boolean;
  attendancePendingCount: number;
  shiftSwapPendingCount?: number;
  salaryPendingCount: number;
  feedbackPendingCount?: number;
  unconfirmedPayslipCount?: number;
  disputedPayslipCount?: number;
  unreadNotificationsCount: number;
  joinRequestsCount: number;
  upcoming24hPendingCount?: number;
  checklistAlertCount?: number;
  onOpenUnifiedSchedule?: () => void;
  onOpenChecklistAudit?: () => void;
  onOpenTakeawayAttendance: (
    mode?:
      | 'default'
      | 'adjustment_queue'
      | 'supplemental_scheduled'
      | 'supplemental_unscheduled'
      | 'monthly_punctuality'
      | 'shift_swap'
  ) => void;
  onOpenTakeawaySalary: (mode?: 'default' | 'pending_queue' | 'create') => void;
  onOpenTakeawayKiosks: () => void;
  onOpenShiftAvailability?: () => void;
  onOpenTakeawayMap: () => void;
  onOpenTakeawayFeedback: (mode?: 'default' | 'unresolved') => void;
  onOpenOpeningSchedule: () => void;
  onOpenOpeningMap: () => void;
  onOpenCreateOpening?: () => void;
  onOpenDayOff?: () => void;
  onOpenRemind24h?: () => void;
  onOpenNotifications: () => void;
  onOpenCatalog?: (tab?: CatalogSubTab) => void;
  onOpenConfig: (section?: ConfigSectionId) => void;
  onOpenPayrollConfig?: () => void;
  onOpenPayrollEstimate?: (options?: { ackFilter?: 'all' | 'disputed' }) => void;
  onOpenMySalary?: (options?: { focusOfficial?: boolean }) => void;
  onOpenUserGuide: () => void;
  onBackHome: () => void;
}

const TASKS_LAYOUT_KEY = 'hcn_tasks_layout_v1';

function buildTaskItem(
  id: TaskActionId,
  label: string,
  subtitle: string,
  onSelect: () => void,
  badge?: number
): TaskDirectoryActionItem {
  const visual = TASK_VISUALS[id];
  return {
    id,
    label,
    subtitle,
    icon: visual.icon,
    toneClass: visual.toneClass,
    badge,
    onSelect,
  };
}

export const TasksDirectoryView: React.FC<TasksDirectoryViewProps> = ({
  canAccessOpening,
  canAccessTakeaway,
  canAccessConfigTab,
  canViewCatalogs = false,
  canAccessSystemConfig = false,
  canScheduleOpenings = false,
  canApproveAdjustments,
  canApproveSalaryAdvances,
  canManagePayrollConfig = false,
  attendancePendingCount,
  shiftSwapPendingCount = 0,
  salaryPendingCount,
  feedbackPendingCount = 0,
  unconfirmedPayslipCount = 0,
  disputedPayslipCount = 0,
  unreadNotificationsCount,
  joinRequestsCount,
  upcoming24hPendingCount = 0,
  checklistAlertCount = 0,
  onOpenUnifiedSchedule,
  onOpenChecklistAudit,
  onOpenTakeawayAttendance,
  onOpenTakeawaySalary,
  onOpenTakeawayKiosks,
  onOpenShiftAvailability,
  onOpenTakeawayMap,
  onOpenTakeawayFeedback,
  onOpenOpeningSchedule,
  onOpenOpeningMap,
  onOpenCreateOpening,
  onOpenDayOff,
  onOpenRemind24h,
  onOpenNotifications,
  onOpenCatalog,
  onOpenConfig,
  onOpenPayrollConfig,
  onOpenPayrollEstimate,
  onOpenMySalary,
  onOpenUserGuide,
  onBackHome,
}) => {
  const [layoutMode, setLayoutMode] = useState<'grid' | 'list'>(() => {
    if (typeof window === 'undefined') return 'grid';
    try {
      return window.localStorage.getItem(TASKS_LAYOUT_KEY) === 'list' ? 'list' : 'grid';
    } catch {
      return 'grid';
    }
  });
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    try {
      window.localStorage.setItem(TASKS_LAYOUT_KEY, layoutMode);
    } catch {
      // Ignore storage error
    }
  }, [layoutMode]);

  const groups = useMemo<TaskDirectoryGroup[]>(() => {
    const result: TaskDirectoryGroup[] = [];

    if (canAccessOpening) {
      const openingItems: TaskDirectoryActionItem[] = [
        buildTaskItem(
          'op_schedule',
          'Lịch Khai Trương',
          'Điều phối lịch chạy khai trương',
          onOpenOpeningSchedule
        ),
        buildTaskItem(
          'op_map',
          'Bản đồ Khai Trương',
          'Tọa độ các điểm khai trương',
          onOpenOpeningMap
        ),
      ];
      if (canScheduleOpenings && onOpenCreateOpening) {
        openingItems.push(
          buildTaskItem(
            'op_create',
            'Tạo lịch khai trương',
            'Thêm sự kiện và phân công nhân sự chạy khai trương',
            onOpenCreateOpening
          )
        );
      }
      if (onOpenDayOff) {
        openingItems.push(
          buildTaskItem(
            'op_day_off',
            'Báo lịch off',
            'Đăng ký ngày nghỉ cá nhân hoặc theo dõi lịch nghỉ',
            onOpenDayOff
          )
        );
      }
      if (canScheduleOpenings && onOpenRemind24h) {
        openingItems.push(
          buildTaskItem(
            'op_remind_24h',
            'Nhắc xác nhận 24h',
            'Gửi nhắc nhanh nhân sự chưa xác nhận lịch sắp tới',
            onOpenRemind24h,
            upcoming24hPendingCount > 0 ? upcoming24hPendingCount : undefined
          )
        );
      }
      result.push({
        id: 'opening',
        title: 'Khai Trương',
        items: openingItems,
      });
    }

    if (canAccessOpening || canAccessTakeaway) {
      const scheduleItems: TaskDirectoryActionItem[] = [];
      if (onOpenUnifiedSchedule) {
        scheduleItems.push(
          buildTaskItem(
            'unified_schedule',
            'Lịch tổng hợp',
            'Gộp Khai Trương, ca làm việc & Lịch OFF',
            onOpenUnifiedSchedule
          )
        );
      }
      if (canAccessTakeaway) {
        scheduleItems.push(
          buildTaskItem(
            'tk_checkin',
            'Chấm công GPS',
            'Check-in / Check-out ca làm việc',
            () => onOpenTakeawayAttendance('default'),
            attendancePendingCount > 0 ? attendancePendingCount : undefined
          ),
          buildTaskItem(
            'tk_adjust_req',
            'Đề xuất bổ sung công',
            'Quên chấm công hoặc ca làm phát sinh',
            () => onOpenTakeawayAttendance('supplemental_scheduled')
          ),
          buildTaskItem(
            'tk_shift_swap',
            'Đổi / Thay ca',
            'Thay ca hoặc đổi ca 2 chiều cùng quầy/cửa hàng',
            () => onOpenTakeawayAttendance('shift_swap'),
            shiftSwapPendingCount > 0 ? shiftSwapPendingCount : undefined
          ),
          buildTaskItem(
            'tk_kiosks',
            'Phân ca',
            'Xếp lịch trực & quản lý ca làm việc theo tuần',
            onOpenTakeawayKiosks
          ),
          ...(onOpenShiftAvailability
            ? [
                buildTaskItem(
                  'tk_availability',
                  'Lịch rảnh theo ca',
                  'Đăng ký ca rảnh hàng tuần & xem nhân sự sẵn sàng',
                  onOpenShiftAvailability
                ),
              ]
            : []),
          buildTaskItem(
            'tk_map',
            'Bản đồ',
            'Vị trí GPS các Quán, Cửa hàng & Quầy',
            onOpenTakeawayMap
          )
        );
      }
      if (scheduleItems.length > 0) {
        result.push({
          id: 'schedule',
          title: 'Công việc',
          items: scheduleItems,
        });
      }
    }

    if (
      canAccessTakeaway ||
      (canManagePayrollConfig && (onOpenPayrollConfig || onOpenPayrollEstimate)) ||
      onOpenMySalary
    ) {
      const financeItems: TaskDirectoryActionItem[] = [];
      if (onOpenMySalary) {
        financeItems.push(
          buildTaskItem(
            'my_salary',
            'Lương của tôi',
            unconfirmedPayslipCount > 0
              ? `${unconfirmedPayslipCount} phiếu lương chính thức chờ xác nhận`
              : 'Mức lương ca, ngày công chuẩn, phụ cấp & thưởng cá nhân',
            () => onOpenMySalary({ focusOfficial: unconfirmedPayslipCount > 0 }),
            unconfirmedPayslipCount > 0 ? unconfirmedPayslipCount : undefined
          )
        );
      }
      if (canManagePayrollConfig && onOpenPayrollEstimate) {
        financeItems.push(
          buildTaskItem(
            'payroll_estimate',
            'Bảng tính lương dự kiến',
            disputedPayslipCount > 0
              ? `${disputedPayslipCount} phiếu lương đang báo sai sót cần xử lý`
              : 'Tổng hợp lương ca, phụ cấp, thưởng, khấu trừ & dự kiến tháng',
            () =>
              onOpenPayrollEstimate({
                ackFilter: disputedPayslipCount > 0 ? 'disputed' : 'all',
              }),
            disputedPayslipCount > 0 ? disputedPayslipCount : undefined
          )
        );
      }
      if (canAccessTakeaway) {
        financeItems.push(
          buildTaskItem(
            'tk_salary',
            'Đề xuất ứng lương',
            'Gửi yêu cầu ứng lương & theo dõi giải ngân',
            () => onOpenTakeawaySalary('default'),
            salaryPendingCount > 0 ? salaryPendingCount : undefined
          )
        );
        if (canApproveAdjustments) {
          financeItems.push(
            buildTaskItem(
              'mgr_adj_queue',
              'Duyệt bổ sung công',
              'Xem xét các ca quên chấm công / phát sinh',
              () => onOpenTakeawayAttendance('adjustment_queue'),
              attendancePendingCount > 0 ? attendancePendingCount : undefined
            )
          );
        }
        if (canApproveSalaryAdvances) {
          financeItems.push(
            buildTaskItem(
              'mgr_sal_queue',
              'Duyệt ứng lương',
              'Phê duyệt Cấp 1 (QL) & Chốt duyệt Cấp 2',
              () => onOpenTakeawaySalary('pending_queue'),
              salaryPendingCount > 0 ? salaryPendingCount : undefined
            )
          );
        }
      }
      if (canManagePayrollConfig && onOpenPayrollConfig) {
        financeItems.push(
          buildTaskItem(
            'payroll_config',
            'Cấu hình lương',
            'Ngày công chuẩn, lương 3 ca, phụ cấp, thưởng & khấu trừ',
            onOpenPayrollConfig
          )
        );
      }
      if (financeItems.length > 0) {
        result.push({
          id: 'finance_requests',
          title: 'Đề xuất & Kỳ lương',
          items: financeItems,
        });
      }
    }

    const commsItems: TaskDirectoryActionItem[] = [];
    if (canAccessTakeaway && onOpenChecklistAudit) {
      commsItems.push(
        buildTaskItem(
          'tk_checklists',
          'Giám sát Checklist',
          checklistAlertCount > 0
            ? `${checklistAlertCount} ca thiếu checklist hoặc có báo sự cố`
            : 'Theo dõi checklist mở/đóng quầy theo ngày & sự cố',
          onOpenChecklistAudit,
          checklistAlertCount > 0 ? checklistAlertCount : undefined
        )
      );
    }
    if (canAccessTakeaway) {
      commsItems.push(
        buildTaskItem(
          'tk_feedback',
          'Phản hồi điểm bán',
          feedbackPendingCount > 0
            ? `${feedbackPendingCount} sự cố điểm bán đang chờ xử lý`
            : 'Báo sự cố thiết bị, vật tư tại quầy',
          () => onOpenTakeawayFeedback(feedbackPendingCount > 0 ? 'unresolved' : 'default'),
          feedbackPendingCount > 0 ? feedbackPendingCount : undefined
        )
      );
    }
    commsItems.push(
      buildTaskItem(
        'notifications',
        'Tin nhắn & Thông báo',
        'Tin nhắn cá nhân, nhóm, kênh thông báo & vận hành',
        onOpenNotifications,
        unreadNotificationsCount > 0 ? unreadNotificationsCount : undefined
      )
    );
    commsItems.push(
      buildTaskItem(
        'help_guide',
        'Cẩm nang sử dụng',
        'Hướng dẫn thao tác theo từng vai trò',
        onOpenUserGuide
      )
    );
    result.push({
      id: 'comms',
      title: 'Vận hành & Truyền thông',
      items: commsItems,
    });

    if (canViewCatalogs && onOpenCatalog) {
      result.push({
        id: 'catalog',
        title: 'Danh mục',
        items: [
          buildTaskItem(
            'cat_units',
            'Đơn vị',
            'Quản lý Quán, Cửa hàng, Quầy (GPS) & Bộ phận',
            () => onOpenCatalog('units')
          ),
          buildTaskItem(
            'cat_shifts',
            'Ca làm việc',
            'Danh mục khung giờ ca dùng chung khi phân ca',
            () => onOpenCatalog('shifts')
          ),
          buildTaskItem(
            'cat_job_titles',
            'Chức danh',
            'Danh mục chức danh dùng trong hồ sơ nhân sự',
            () => onOpenCatalog('job_titles')
          ),
          buildTaskItem(
            'cat_leave_types',
            'Loại ngày nghỉ',
            'Danh mục loại nghỉ phép dùng khi báo lịch off',
            () => onOpenCatalog('leave_types')
          ),
        ],
      });
    }

    if (canAccessConfigTab) {
      const adminItems: TaskDirectoryActionItem[] = [
        buildTaskItem(
          'cfg_users',
          'Nhân sự & Mã NV',
          'Quản lý nhân sự, phân quyền & mã tự tăng',
          () => onOpenConfig('users')
        ),
        buildTaskItem(
          'cfg_approvals',
          'Duyệt Google & Nhật ký',
          'Duyệt liên kết Google và tra cứu nhật ký hệ thống',
          () => onOpenConfig('approvals'),
          joinRequestsCount > 0 ? joinRequestsCount : undefined
        ),
      ];
      if (canAccessSystemConfig) {
        adminItems.push(
          buildTaskItem(
            'cfg_system',
            'Hệ thống & Sao lưu',
            'Đồng bộ quyền truy cập và sao lưu JSON',
            () => onOpenConfig('system')
          )
        );
      }
      result.push({
        id: 'admin',
        title: 'Quản trị & Cấu hình',
        items: adminItems,
      });
    }

    return result;
  }, [
    canAccessOpening,
    canAccessTakeaway,
    canAccessConfigTab,
    canViewCatalogs,
    canAccessSystemConfig,
    canScheduleOpenings,
    canApproveAdjustments,
    canApproveSalaryAdvances,
    canManagePayrollConfig,
    attendancePendingCount,
    shiftSwapPendingCount,
    salaryPendingCount,
    feedbackPendingCount,
    unconfirmedPayslipCount,
    disputedPayslipCount,
    unreadNotificationsCount,
    joinRequestsCount,
    upcoming24hPendingCount,
    checklistAlertCount,
    onOpenUnifiedSchedule,
    onOpenChecklistAudit,
    onOpenTakeawayAttendance,
    onOpenTakeawaySalary,
    onOpenTakeawayKiosks,
    onOpenShiftAvailability,
    onOpenTakeawayMap,
    onOpenTakeawayFeedback,
    onOpenOpeningSchedule,
    onOpenOpeningMap,
    onOpenCreateOpening,
    onOpenDayOff,
    onOpenRemind24h,
    onOpenNotifications,
    onOpenCatalog,
    onOpenConfig,
    onOpenPayrollConfig,
    onOpenPayrollEstimate,
    onOpenMySalary,
    onOpenUserGuide,
  ]);

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return groups;
    return groups
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (item) =>
            item.label.toLowerCase().includes(q) ||
            item.subtitle.toLowerCase().includes(q)
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [groups, searchQuery]);

  return (
    <div className="space-y-4">
      {/* Header matching Tác vụ screenshot with List/Grid toggle */}
      <div
        data-tour="tasks-directory-header"
        className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 px-4 py-3 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              Tác vụ
            </h2>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Chọn nhanh chức năng chấm công, đề xuất và điều phối
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Tìm kiếm tác vụ"
              title="Tìm nhanh tác vụ"
              className={`min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center cursor-pointer transition-colors touch-manipulation ${
                searchOpen || searchQuery
                  ? 'border-orange-500 bg-orange-50 dark:bg-orange-500/15 text-[#c2410c] dark:text-orange-400'
                  : 'border-[#e6dfd3] dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200'
              }`}
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setLayoutMode((m) => (m === 'grid' ? 'list' : 'grid'))}
              aria-label={
                layoutMode === 'grid'
                  ? 'Chuyển sang hiển thị Danh sách'
                  : 'Chuyển sang hiển thị Lưới 3 cột'
              }
              title={layoutMode === 'grid' ? 'Đổi sang Danh sách' : 'Đổi sang Lưới'}
              className="min-w-[40px] min-h-[40px] px-2.5 rounded-xl border border-[#e6dfd3] dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-orange-500/70 text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer touch-manipulation"
            >
              {layoutMode === 'grid' ? (
                <>
                  <LayoutList className="w-4 h-4 text-[#c2410c] dark:text-orange-400" />
                  <span className="hidden sm:inline">Danh sách</span>
                </>
              ) : (
                <>
                  <LayoutGrid className="w-4 h-4 text-[#c2410c] dark:text-orange-400" />
                  <span className="hidden sm:inline">Lưới</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onBackHome}
              aria-label="Về Trang chủ"
              title="Về Trang chủ"
              className="hidden sm:inline-flex min-w-[40px] min-h-[40px] rounded-xl border border-[#e6dfd3] dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-orange-500/70 items-center justify-center text-[#c2410c] dark:text-orange-400 cursor-pointer touch-manipulation"
            >
              <Home className="w-4 h-4" />
            </button>
          </div>
        </div>

        {searchOpen && (
          <div className="flex items-center gap-2">
            <ClearableInput
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onClear={() => setSearchQuery('')}
              clearButtonLabel="Xóa từ khóa tìm tác vụ"
              placeholder="Tìm tác vụ: chấm công, ứng lương, lịch..."
              className="w-full h-10 px-3 text-xs bg-white dark:bg-zinc-950 border border-[#dfd5c5] dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100"
            />
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSearchOpen(false);
              }}
              aria-label="Đóng tìm kiếm"
              className="min-w-[40px] min-h-[40px] rounded-xl border border-[#e6dfd3] dark:border-zinc-700 flex items-center justify-center text-zinc-500 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Groups */}
      {filteredGroups.length === 0 ? (
        <div className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-8 text-center space-y-2">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Không tìm thấy tác vụ phù hợp với &ldquo;{searchQuery}&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="text-xs font-semibold text-[#c2410c] dark:text-orange-400 hover:underline cursor-pointer"
          >
            Xem tất cả tác vụ
          </button>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredGroups.map((group) => (
            <section
              key={group.id}
              className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 overflow-hidden"
            >
              <div className="px-4 pt-3.5 pb-2">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  {group.title}
                </h3>
              </div>

              {layoutMode === 'grid' ? (
                <div className="p-3 pt-1 grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-2">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-tour={`task-item-${item.id}`}
                        onClick={item.onSelect}
                        className="group relative p-2.5 rounded-2xl hover:bg-[#f6f1e8] dark:hover:bg-zinc-800/70 transition-colors flex flex-col items-center text-center gap-2 cursor-pointer touch-manipulation min-h-[96px]"
                      >
                        <div
                          className={`relative w-12 h-12 rounded-2xl flex items-center justify-center transition-transform duration-150 group-hover:scale-[1.03] ${item.toneClass}`}
                        >
                          <Icon className="w-5 h-5" />
                          {item.badge !== undefined && item.badge > 0 && (
                            <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-orange-600 text-white text-[10px] font-mono font-bold tabular-nums flex items-center justify-center">
                              {item.badge > 99 ? '99+' : item.badge}
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200 leading-snug line-clamp-2">
                          {item.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="divide-y divide-[#efe8dc] dark:divide-zinc-800">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-tour={`task-item-${item.id}`}
                        onClick={item.onSelect}
                        className="w-full px-4 py-3 hover:bg-[#f6f1e8] dark:hover:bg-zinc-800/60 transition-colors flex items-center justify-between gap-3 text-left cursor-pointer touch-manipulation min-h-[54px]"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${item.toneClass}`}
                          >
                            <Icon className="w-[18px] h-[18px]" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                              {item.label}
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                              {item.subtitle}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {item.badge !== undefined && item.badge > 0 && (
                            <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-orange-600 text-white text-[11px] font-mono font-bold tabular-nums flex items-center justify-center">
                              {item.badge > 99 ? '99+' : item.badge}
                            </span>
                          )}
                          <ChevronRight className="w-4 h-4 text-zinc-400" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
