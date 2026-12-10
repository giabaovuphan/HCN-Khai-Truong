import React, { useEffect, useMemo, useState } from 'react';
import {
  BadgePercent,
  Bell,
  Building2,
  Calculator,
  CalendarClock,
  CalendarOff,
  CalendarRange,
  ChevronRight,
  ClipboardCheck,
  ClipboardPlus,
  ClockAlert,
  Database,
  HelpCircle,
  History,
  Home,
  LayoutGrid,
  LayoutList,
  Map as MapIcon,
  MessageSquare,
  PlusCircle,
  Search,
  Store,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { ClearableInput } from './ClearableFields';
import type { ConfigSectionId } from './ConfigWorkspaceView';

export interface TaskDirectoryActionItem {
  id: string;
  label: string;
  subtitle: string;
  icon: typeof CalendarRange;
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
  canConfigureUnits?: boolean;
  canAccessSystemConfig?: boolean;
  canScheduleOpenings?: boolean;
  canApproveAdjustments: boolean;
  canApproveSalaryAdvances: boolean;
  canManagePayrollConfig?: boolean;
  attendancePendingCount: number;
  salaryPendingCount: number;
  unreadNotificationsCount: number;
  joinRequestsCount: number;
  upcoming24hPendingCount?: number;
  onOpenTakeawayAttendance: (mode?: 'default' | 'supplemental_scheduled' | 'supplemental_unscheduled') => void;
  onOpenTakeawaySalary: () => void;
  onOpenTakeawayKiosks: () => void;
  onOpenTakeawayMap: () => void;
  onOpenTakeawayFeedback: () => void;
  onOpenOpeningSchedule: () => void;
  onOpenOpeningMap: () => void;
  onOpenCreateOpening?: () => void;
  onOpenDayOff?: () => void;
  onOpenRemind24h?: () => void;
  onOpenNotifications: () => void;
  onOpenConfig: (section?: ConfigSectionId) => void;
  onOpenPayrollConfig?: () => void;
  onOpenPayrollEstimate?: () => void;
  onOpenMySalary?: () => void;
  onOpenUserGuide: () => void;
  onBackHome: () => void;
}

const TASKS_LAYOUT_KEY = 'hcn_tasks_layout_v1';

export const TasksDirectoryView: React.FC<TasksDirectoryViewProps> = ({
  canAccessOpening,
  canAccessTakeaway,
  canAccessConfigTab,
  canConfigureUnits = false,
  canAccessSystemConfig = false,
  canScheduleOpenings = false,
  canApproveAdjustments,
  canApproveSalaryAdvances,
  canManagePayrollConfig = false,
  attendancePendingCount,
  salaryPendingCount,
  unreadNotificationsCount,
  joinRequestsCount,
  upcoming24hPendingCount = 0,
  onOpenTakeawayAttendance,
  onOpenTakeawaySalary,
  onOpenTakeawayKiosks,
  onOpenTakeawayMap,
  onOpenTakeawayFeedback,
  onOpenOpeningSchedule,
  onOpenOpeningMap,
  onOpenCreateOpening,
  onOpenDayOff,
  onOpenRemind24h,
  onOpenNotifications,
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
        {
          id: 'op_schedule',
          label: 'Lịch Khai Trương',
          subtitle: 'Điều phối lịch chạy khai trương',
          icon: CalendarRange,
          toneClass: 'bg-orange-50 dark:bg-orange-500/15 text-[#c2410c] dark:text-orange-400',
          onSelect: onOpenOpeningSchedule,
        },
        {
          id: 'op_map',
          label: 'Bản đồ Khai Trương',
          subtitle: 'Tọa độ các điểm khai trương',
          icon: MapIcon,
          toneClass: 'bg-teal-50 dark:bg-teal-500/15 text-teal-700 dark:text-teal-400',
          onSelect: onOpenOpeningMap,
        },
      ];
      if (canScheduleOpenings && onOpenCreateOpening) {
        openingItems.push({
          id: 'op_create',
          label: 'Tạo lịch khai trương',
          subtitle: 'Thêm sự kiện và phân công nhân sự chạy khai trương',
          icon: PlusCircle,
          toneClass: 'bg-orange-50 dark:bg-orange-500/15 text-[#c2410c] dark:text-orange-400',
          onSelect: onOpenCreateOpening,
        });
      }
      if (onOpenDayOff) {
        openingItems.push({
          id: 'op_day_off',
          label: 'Báo lịch off',
          subtitle: 'Đăng ký ngày nghỉ cá nhân hoặc theo dõi lịch nghỉ',
          icon: CalendarOff,
          toneClass: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400',
          onSelect: onOpenDayOff,
        });
      }
      if (canScheduleOpenings && onOpenRemind24h) {
        openingItems.push({
          id: 'op_remind_24h',
          label: 'Nhắc xác nhận 24h',
          subtitle: 'Gửi nhắc nhanh nhân sự chưa xác nhận lịch sắp tới',
          icon: ClockAlert,
          toneClass: 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400',
          badge: upcoming24hPendingCount > 0 ? upcoming24hPendingCount : undefined,
          onSelect: onOpenRemind24h,
        });
      }
      result.push({
        id: 'opening',
        title: 'Khai Trương',
        items: openingItems,
      });
    }

    if (canAccessTakeaway) {
      const scheduleItems: TaskDirectoryActionItem[] = [
        {
          id: 'tk_checkin',
          label: 'Chấm công GPS',
          subtitle: 'Check-in / Check-out ca Quầy Takeaway',
          icon: ClipboardCheck,
          toneClass: 'bg-orange-50 dark:bg-orange-500/15 text-[#c2410c] dark:text-orange-400',
          badge: attendancePendingCount > 0 ? attendancePendingCount : undefined,
          onSelect: () => onOpenTakeawayAttendance('default'),
        },
        {
          id: 'tk_adjust_req',
          label: 'Đề xuất bổ sung công',
          subtitle: 'Quên chấm công hoặc ca làm phát sinh',
          icon: ClipboardPlus,
          toneClass: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400',
          onSelect: () => onOpenTakeawayAttendance('supplemental_scheduled'),
        },
        {
          id: 'tk_kiosks',
          label: 'Quầy & Phân ca',
          subtitle: 'Lịch trực quầy và điểm bán Takeaway',
          icon: Store,
          toneClass: 'bg-stone-100 dark:bg-zinc-700/60 text-stone-700 dark:text-zinc-200',
          onSelect: onOpenTakeawayKiosks,
        },
        {
          id: 'tk_map',
          label: 'Bản đồ Quầy',
          subtitle: 'Vị trí GPS & bán kính các quầy',
          icon: MapIcon,
          toneClass: 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-400',
          onSelect: onOpenTakeawayMap,
        },
      ];
      result.push({
        id: 'schedule',
        title: 'Chấm công & Lịch làm việc',
        items: scheduleItems,
      });
    }

    if (
      canAccessTakeaway ||
      (canManagePayrollConfig && (onOpenPayrollConfig || onOpenPayrollEstimate)) ||
      onOpenMySalary
    ) {
      const financeItems: TaskDirectoryActionItem[] = [];
      if (onOpenMySalary) {
        financeItems.push({
          id: 'my_salary',
          label: 'Lương của tôi',
          subtitle: 'Mức lương ca, ngày công chuẩn, phụ cấp & thưởng cá nhân',
          icon: Wallet,
          toneClass: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
          onSelect: onOpenMySalary,
        });
      }
      if (canManagePayrollConfig && onOpenPayrollEstimate) {
        financeItems.push({
          id: 'payroll_estimate',
          label: 'Bảng tính lương dự kiến',
          subtitle: 'Tổng hợp lương ca, phụ cấp, thưởng, khấu trừ & dự kiến tháng',
          icon: Calculator,
          toneClass: 'bg-orange-50 dark:bg-orange-500/15 text-[#c2410c] dark:text-orange-400',
          onSelect: onOpenPayrollEstimate,
        });
      }
      if (canAccessTakeaway) {
        financeItems.push({
          id: 'tk_salary',
          label: 'Đề xuất ứng lương',
          subtitle: 'Gửi yêu cầu ứng lương & theo dõi giải ngân',
          icon: Wallet,
          toneClass: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
          badge: salaryPendingCount > 0 ? salaryPendingCount : undefined,
          onSelect: onOpenTakeawaySalary,
        });
        if (canApproveAdjustments) {
          financeItems.push({
            id: 'mgr_adj_queue',
            label: 'Duyệt bổ sung công',
            subtitle: 'Xem xét các ca quên chấm công / phát sinh',
            icon: CalendarClock,
            toneClass: 'bg-orange-50 dark:bg-orange-500/15 text-[#c2410c] dark:text-orange-400',
            badge: attendancePendingCount > 0 ? attendancePendingCount : undefined,
            onSelect: () => onOpenTakeawayAttendance('default'),
          });
        }
        if (canApproveSalaryAdvances) {
          financeItems.push({
            id: 'mgr_sal_queue',
            label: 'Duyệt ứng lương',
            subtitle: 'Phê duyệt Cấp 1 (QL) & Chốt duyệt Cấp 2',
            icon: Wallet,
            toneClass: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400',
            badge: salaryPendingCount > 0 ? salaryPendingCount : undefined,
            onSelect: onOpenTakeawaySalary,
          });
        }
      }
      if (canManagePayrollConfig && onOpenPayrollConfig) {
        financeItems.push({
          id: 'payroll_config',
          label: 'Cấu hình lương',
          subtitle: 'Ngày công chuẩn, lương 3 ca, phụ cấp, thưởng & khấu trừ',
          icon: BadgePercent,
          toneClass: 'bg-orange-50 dark:bg-orange-500/15 text-[#c2410c] dark:text-orange-400',
          onSelect: onOpenPayrollConfig,
        });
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
    if (canAccessTakeaway) {
      commsItems.push({
        id: 'tk_feedback',
        label: 'Phản hồi điểm bán',
        subtitle: 'Báo sự cố thiết bị, vật tư tại quầy',
        icon: MessageSquare,
        toneClass: 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400',
        onSelect: onOpenTakeawayFeedback,
      });
    }
    commsItems.push({
      id: 'notifications',
      label: 'Thông báo & Xác nhận',
      subtitle: 'Tin nội bộ, nhắc ca và cảnh báo đẩy',
      icon: Bell,
      toneClass: 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-400',
      badge: unreadNotificationsCount > 0 ? unreadNotificationsCount : undefined,
      onSelect: onOpenNotifications,
    });
    commsItems.push({
      id: 'help_guide',
      label: 'Cẩm nang sử dụng',
      subtitle: 'Hướng dẫn thao tác theo từng vai trò',
      icon: HelpCircle,
      toneClass: 'bg-orange-50 dark:bg-orange-500/15 text-[#c2410c] dark:text-orange-400',
      onSelect: onOpenUserGuide,
    });
    result.push({
      id: 'comms',
      title: 'Vận hành & Truyền thông',
      items: commsItems,
    });

    if (canAccessConfigTab) {
      const adminItems: TaskDirectoryActionItem[] = [
        {
          id: 'cfg_users',
          label: 'Nhân sự & Mã NV',
          subtitle: 'Quản lý nhân sự, phân quyền & mã tự tăng',
          icon: Users,
          toneClass: 'bg-zinc-100 dark:bg-zinc-700/60 text-zinc-800 dark:text-zinc-200',
          onSelect: () => onOpenConfig('users'),
        },
      ];
      if (canConfigureUnits) {
        adminItems.push({
          id: 'cfg_units',
          label: 'Cửa hàng & Đơn vị',
          subtitle: 'Thiết lập danh mục chi nhánh / kho',
          icon: Building2,
          toneClass: 'bg-stone-100 dark:bg-zinc-700/60 text-stone-700 dark:text-zinc-200',
          onSelect: () => onOpenConfig('units'),
        });
      }
      adminItems.push({
        id: 'cfg_approvals',
        label: 'Duyệt Google & Nhật ký',
        subtitle: 'Duyệt liên kết Google và tra cứu nhật ký hệ thống',
        icon: History,
        toneClass: 'bg-zinc-100 dark:bg-zinc-700/60 text-zinc-700 dark:text-zinc-200',
        badge: joinRequestsCount > 0 ? joinRequestsCount : undefined,
        onSelect: () => onOpenConfig('approvals'),
      });
      if (canAccessSystemConfig) {
        adminItems.push({
          id: 'cfg_system',
          label: 'Hệ thống & Sao lưu',
          subtitle: 'Đồng bộ quyền truy cập và sao lưu JSON',
          icon: Database,
          toneClass: 'bg-orange-50 dark:bg-orange-500/15 text-[#c2410c] dark:text-orange-400',
          onSelect: () => onOpenConfig('system'),
        });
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
    canConfigureUnits,
    canAccessSystemConfig,
    canScheduleOpenings,
    canApproveAdjustments,
    canApproveSalaryAdvances,
    canManagePayrollConfig,
    attendancePendingCount,
    salaryPendingCount,
    unreadNotificationsCount,
    joinRequestsCount,
    upcoming24hPendingCount,
    onOpenTakeawayAttendance,
    onOpenTakeawaySalary,
    onOpenTakeawayKiosks,
    onOpenTakeawayMap,
    onOpenTakeawayFeedback,
    onOpenOpeningSchedule,
    onOpenOpeningMap,
    onOpenCreateOpening,
    onOpenDayOff,
    onOpenRemind24h,
    onOpenNotifications,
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
                        className="relative p-2.5 rounded-2xl hover:bg-[#f6f1e8] dark:hover:bg-zinc-800/70 transition-colors flex flex-col items-center text-center gap-2 cursor-pointer touch-manipulation min-h-[96px]"
                      >
                        <div
                          className={`relative w-12 h-12 rounded-2xl flex items-center justify-center ${item.toneClass}`}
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
