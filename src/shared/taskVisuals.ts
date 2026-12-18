import {
  AlarmClock,
  ArrowLeftRight,
  BadgePercent,
  Banknote,
  BookOpen,
  Briefcase,
  Building,
  Building2,
  Calculator,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  CalendarMinus,
  CalendarOff,
  CalendarPlus,
  CalendarRange,
  ClipboardPlus,
  Clock3,
  ClockAlert,
  Database,
  Flag,
  FolderKanban,
  HandCoins,
  ListChecks,
  LocateFixed,
  Map as MapIcon,
  MapPinned,
  MessageSquareWarning,
  MessagesSquare,
  ReceiptText,
  ShieldCheck,
  Store,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

export type TaskActionId =
  | 'op_schedule'
  | 'op_map'
  | 'op_create'
  | 'op_day_off'
  | 'op_remind_24h'
  | 'unified_schedule'
  | 'tk_checkin'
  | 'tk_shift_swap'
  | 'tk_adjust_req'
  | 'tk_availability'
  | 'tk_kiosks'
  | 'tk_map'
  | 'my_salary'
  | 'payroll_estimate'
  | 'tk_salary'
  | 'mgr_adj_queue'
  | 'mgr_sal_queue'
  | 'payroll_config'
  | 'tk_checklists'
  | 'tk_feedback'
  | 'notifications'
  | 'help_guide'
  | 'cat_units'
  | 'cat_shifts'
  | 'cat_job_titles'
  | 'cat_leave_types'
  | 'cfg_users'
  | 'cfg_units'
  | 'cfg_approvals'
  | 'cfg_system';

export type TaskBusinessGroupId =
  | 'opening'
  | 'schedule'
  | 'finance_requests'
  | 'comms'
  | 'catalog'
  | 'admin';

export interface TaskVisualMeta {
  icon: LucideIcon;
  iconName: string;
  group: TaskBusinessGroupId;
  /** Soft group-coordinated container surface + hairline border + high-contrast text (Light & Dark) */
  toneClass: string;
  /** Subtle standalone icon tint for compact monochrome lists (e.g. inactive desktop sidebar items) */
  sidebarIconToneClass: string;
}

export const TASK_VISUALS: Record<TaskActionId, TaskVisualMeta> = {
  // ── Nhóm 1: Khai Trương (Tông ấm: Cam · Ngọc lam · Hổ phách · Đá ấm · San hô) ──
  op_schedule: {
    icon: CalendarRange,
    iconName: 'CalendarRange',
    group: 'opening',
    toneClass:
      'bg-orange-50/95 dark:bg-orange-500/12 border border-orange-200/85 dark:border-orange-500/25 text-[#c2410c] dark:text-orange-300',
    sidebarIconToneClass: 'text-[#c2410c] dark:text-orange-400',
  },
  op_map: {
    icon: MapPinned,
    iconName: 'MapPinned',
    group: 'opening',
    toneClass:
      'bg-teal-50/95 dark:bg-teal-500/12 border border-teal-200/85 dark:border-teal-500/25 text-teal-700 dark:text-teal-300',
    sidebarIconToneClass: 'text-teal-600 dark:text-teal-400',
  },
  op_create: {
    icon: CalendarPlus,
    iconName: 'CalendarPlus',
    group: 'opening',
    toneClass:
      'bg-amber-50/95 dark:bg-amber-500/12 border border-amber-200/85 dark:border-amber-500/25 text-amber-700 dark:text-amber-300',
    sidebarIconToneClass: 'text-amber-600 dark:text-amber-400',
  },
  op_day_off: {
    icon: CalendarOff,
    iconName: 'CalendarOff',
    group: 'opening',
    toneClass:
      'bg-stone-100/95 dark:bg-stone-700/35 border border-stone-200/90 dark:border-stone-600/40 text-stone-700 dark:text-stone-300',
    sidebarIconToneClass: 'text-stone-600 dark:text-stone-400',
  },
  op_remind_24h: {
    icon: ClockAlert,
    iconName: 'ClockAlert',
    group: 'opening',
    toneClass:
      'bg-rose-50/95 dark:bg-rose-500/12 border border-rose-200/85 dark:border-rose-500/25 text-rose-700 dark:text-rose-300',
    sidebarIconToneClass: 'text-rose-600 dark:text-rose-400',
  },

  // ── Nhóm 2: Công việc (Tông xanh dương · Xanh ngọc lơ · Chàm) ──
  unified_schedule: {
    icon: CalendarDays,
    iconName: 'CalendarDays',
    group: 'schedule',
    toneClass:
      'bg-teal-50/95 dark:bg-teal-500/12 border border-teal-200/85 dark:border-teal-500/25 text-teal-700 dark:text-teal-300',
    sidebarIconToneClass: 'text-teal-600 dark:text-teal-400',
  },
  tk_checkin: {
    icon: LocateFixed,
    iconName: 'LocateFixed',
    group: 'schedule',
    toneClass:
      'bg-sky-50/95 dark:bg-sky-500/12 border border-sky-200/85 dark:border-sky-500/25 text-sky-700 dark:text-sky-300',
    sidebarIconToneClass: 'text-sky-600 dark:text-sky-400',
  },
  tk_shift_swap: {
    icon: ArrowLeftRight,
    iconName: 'ArrowLeftRight',
    group: 'schedule',
    toneClass:
      'bg-blue-50/95 dark:bg-blue-500/12 border border-blue-200/85 dark:border-blue-500/25 text-blue-700 dark:text-blue-300',
    sidebarIconToneClass: 'text-blue-600 dark:text-blue-400',
  },
  tk_adjust_req: {
    icon: ClipboardPlus,
    iconName: 'ClipboardPlus',
    group: 'schedule',
    toneClass:
      'bg-cyan-50/95 dark:bg-cyan-500/12 border border-cyan-200/85 dark:border-cyan-500/25 text-cyan-700 dark:text-cyan-300',
    sidebarIconToneClass: 'text-cyan-600 dark:text-cyan-400',
  },
  tk_availability: {
    icon: CalendarClock,
    iconName: 'CalendarClock',
    group: 'schedule',
    toneClass:
      'bg-emerald-50/95 dark:bg-emerald-500/12 border border-emerald-200/85 dark:border-emerald-500/25 text-emerald-700 dark:text-emerald-300',
    sidebarIconToneClass: 'text-emerald-600 dark:text-emerald-400',
  },
  tk_kiosks: {
    icon: Store,
    iconName: 'Store',
    group: 'schedule',
    toneClass:
      'bg-indigo-50/95 dark:bg-indigo-500/12 border border-indigo-200/85 dark:border-indigo-500/25 text-indigo-700 dark:text-indigo-300',
    sidebarIconToneClass: 'text-indigo-600 dark:text-indigo-400',
  },
  tk_map: {
    icon: MapIcon,
    iconName: 'Map',
    group: 'schedule',
    toneClass:
      'bg-blue-50/95 dark:bg-blue-500/12 border border-blue-200/85 dark:border-blue-500/25 text-blue-700 dark:text-blue-300',
    sidebarIconToneClass: 'text-blue-600 dark:text-blue-400',
  },

  // ── Nhóm 3: Đề xuất & Kỳ lương (Tông tài chính dịu: Lục bảo · Bạc hà · Lá mạ · Xanh lá · Vàng duyệt) ──
  my_salary: {
    icon: Wallet,
    iconName: 'Wallet',
    group: 'finance_requests',
    toneClass:
      'bg-emerald-50/95 dark:bg-emerald-500/12 border border-emerald-200/85 dark:border-emerald-500/25 text-emerald-700 dark:text-emerald-300',
    sidebarIconToneClass: 'text-emerald-600 dark:text-emerald-400',
  },
  payroll_estimate: {
    icon: Calculator,
    iconName: 'Calculator',
    group: 'finance_requests',
    toneClass:
      'bg-teal-50/95 dark:bg-teal-500/12 border border-teal-200/85 dark:border-teal-500/25 text-teal-700 dark:text-teal-300',
    sidebarIconToneClass: 'text-teal-600 dark:text-teal-400',
  },
  tk_salary: {
    icon: HandCoins,
    iconName: 'HandCoins',
    group: 'finance_requests',
    toneClass:
      'bg-lime-50/95 dark:bg-lime-500/12 border border-lime-200/85 dark:border-lime-500/25 text-lime-700 dark:text-lime-300',
    sidebarIconToneClass: 'text-lime-600 dark:text-lime-400',
  },
  mgr_adj_queue: {
    icon: CalendarCheck2,
    iconName: 'CalendarCheck2',
    group: 'finance_requests',
    toneClass:
      'bg-green-50/95 dark:bg-green-500/12 border border-green-200/85 dark:border-green-500/25 text-green-700 dark:text-green-300',
    sidebarIconToneClass: 'text-green-600 dark:text-green-400',
  },
  mgr_sal_queue: {
    icon: Banknote,
    iconName: 'Banknote',
    group: 'finance_requests',
    toneClass:
      'bg-amber-50/95 dark:bg-amber-500/12 border border-amber-200/85 dark:border-amber-500/25 text-amber-700 dark:text-amber-300',
    sidebarIconToneClass: 'text-amber-600 dark:text-amber-400',
  },
  payroll_config: {
    icon: BadgePercent,
    iconName: 'BadgePercent',
    group: 'finance_requests',
    toneClass:
      'bg-yellow-50/95 dark:bg-yellow-500/12 border border-yellow-200/85 dark:border-yellow-500/25 text-yellow-700 dark:text-yellow-300',
    sidebarIconToneClass: 'text-yellow-600 dark:text-yellow-400',
  },

  // ── Nhóm 4: Vận hành & Truyền thông (Tông hồng phấn · Hoa cà · Tím dịu) ──
  tk_checklists: {
    icon: ListChecks,
    iconName: 'ListChecks',
    group: 'comms',
    toneClass:
      'bg-fuchsia-50/95 dark:bg-fuchsia-500/12 border border-fuchsia-200/85 dark:border-fuchsia-500/25 text-fuchsia-700 dark:text-fuchsia-300',
    sidebarIconToneClass: 'text-fuchsia-600 dark:text-fuchsia-400',
  },
  tk_feedback: {
    icon: MessageSquareWarning,
    iconName: 'MessageSquareWarning',
    group: 'comms',
    toneClass:
      'bg-pink-50/95 dark:bg-pink-500/12 border border-pink-200/85 dark:border-pink-500/25 text-pink-700 dark:text-pink-300',
    sidebarIconToneClass: 'text-pink-600 dark:text-pink-400',
  },
  notifications: {
    icon: MessagesSquare,
    iconName: 'MessagesSquare',
    group: 'comms',
    toneClass:
      'bg-violet-50/95 dark:bg-violet-500/12 border border-violet-200/85 dark:border-violet-500/25 text-violet-700 dark:text-violet-300',
    sidebarIconToneClass: 'text-violet-600 dark:text-violet-400',
  },
  help_guide: {
    icon: BookOpen,
    iconName: 'BookOpen',
    group: 'comms',
    toneClass:
      'bg-purple-50/95 dark:bg-purple-500/12 border border-purple-200/85 dark:border-purple-500/25 text-purple-700 dark:text-purple-300',
    sidebarIconToneClass: 'text-purple-600 dark:text-purple-400',
  },

  // ── Nhóm 5: Danh mục (Tông ấm trầm · Hổ phách · Xanh cổ vịt · Lam đá) ──
  cat_units: {
    icon: Building2,
    iconName: 'Building2',
    group: 'catalog',
    toneClass:
      'bg-amber-50/95 dark:bg-amber-500/12 border border-amber-200/85 dark:border-amber-500/25 text-amber-700 dark:text-amber-300',
    sidebarIconToneClass: 'text-amber-600 dark:text-amber-400',
  },
  cat_shifts: {
    icon: AlarmClock,
    iconName: 'AlarmClock',
    group: 'catalog',
    toneClass:
      'bg-sky-50/95 dark:bg-sky-500/12 border border-sky-200/85 dark:border-sky-500/25 text-sky-700 dark:text-sky-300',
    sidebarIconToneClass: 'text-sky-600 dark:text-sky-400',
  },
  cat_job_titles: {
    icon: Briefcase,
    iconName: 'Briefcase',
    group: 'catalog',
    toneClass:
      'bg-indigo-50/95 dark:bg-indigo-500/12 border border-indigo-200/85 dark:border-indigo-500/25 text-indigo-700 dark:text-indigo-300',
    sidebarIconToneClass: 'text-indigo-600 dark:text-indigo-400',
  },
  cat_leave_types: {
    icon: CalendarMinus,
    iconName: 'CalendarMinus',
    group: 'catalog',
    toneClass:
      'bg-teal-50/95 dark:bg-teal-500/12 border border-teal-200/85 dark:border-teal-500/25 text-teal-700 dark:text-teal-300',
    sidebarIconToneClass: 'text-teal-600 dark:text-teal-400',
  },

  // ── Nhóm 6: Quản trị & Cấu hình (Tông trung tính dịu: Xám xanh · Xám tro · Xám đá · Trung tính ấm) ──
  cfg_users: {
    icon: Users,
    iconName: 'Users',
    group: 'admin',
    toneClass:
      'bg-slate-100/95 dark:bg-slate-700/35 border border-slate-200/90 dark:border-slate-600/40 text-slate-700 dark:text-slate-300',
    sidebarIconToneClass: 'text-slate-600 dark:text-slate-300',
  },
  cfg_units: {
    icon: Building,
    iconName: 'Building',
    group: 'admin',
    toneClass:
      'bg-zinc-100/95 dark:bg-zinc-700/40 border border-zinc-200/90 dark:border-zinc-600/40 text-zinc-700 dark:text-zinc-300',
    sidebarIconToneClass: 'text-zinc-600 dark:text-zinc-300',
  },
  cfg_approvals: {
    icon: ShieldCheck,
    iconName: 'ShieldCheck',
    group: 'admin',
    toneClass:
      'bg-stone-100/95 dark:bg-stone-700/35 border border-stone-200/90 dark:border-stone-600/40 text-stone-700 dark:text-stone-300',
    sidebarIconToneClass: 'text-stone-600 dark:text-stone-300',
  },
  cfg_system: {
    icon: Database,
    iconName: 'Database',
    group: 'admin',
    toneClass:
      'bg-neutral-100/95 dark:bg-neutral-700/40 border border-neutral-300/85 dark:border-neutral-600/40 text-neutral-700 dark:text-neutral-200',
    sidebarIconToneClass: 'text-neutral-600 dark:text-neutral-300',
  },
};

export interface TaskGroupHeaderVisual {
  icon: LucideIcon;
  iconName: string;
}

/** Distinct parent-group icons on Desktop Sidebar & Workspace tabs so headers never duplicate child icons */
export const TASK_GROUP_VISUALS: Record<'opening' | 'takeaway' | 'payroll' | 'catalog', TaskGroupHeaderVisual> = {
  opening: { icon: Flag, iconName: 'Flag' },
  takeaway: { icon: Clock3, iconName: 'Clock3' },
  payroll: { icon: ReceiptText, iconName: 'ReceiptText' },
  catalog: { icon: FolderKanban, iconName: 'FolderKanban' },
};
