import React from 'react';
import { Home, LayoutGrid, MessagesSquare, User } from 'lucide-react';

export type FloatingDockItemId = 'home' | 'tasks' | 'notifications' | 'profile';

interface FloatingBottomDockProps {
  activeItem: FloatingDockItemId;
  unreadCount: number;
  tasksBadgeCount?: number;
  onSelect: (item: FloatingDockItemId) => void;
}

export const FloatingBottomDock: React.FC<FloatingBottomDockProps> = ({
  activeItem,
  unreadCount,
  tasksBadgeCount = 0,
  onSelect,
}) => {
  const items: Array<{
    id: FloatingDockItemId;
    label: string;
    Icon: typeof Home;
    badge?: number;
  }> = [
    { id: 'home', label: 'Trang chủ', Icon: Home },
    {
      id: 'tasks',
      label: 'Tác vụ',
      Icon: LayoutGrid,
      badge: tasksBadgeCount > 0 ? tasksBadgeCount : undefined,
    },
    {
      id: 'notifications',
      label: 'Tin nhắn',
      Icon: MessagesSquare,
      badge: unreadCount > 0 ? unreadCount : undefined,
    },
    { id: 'profile', label: 'Cá nhân', Icon: User },
  ];

  return (
    <div className="lg:hidden fixed bottom-2.5 left-1/2 -translate-x-1/2 z-40 w-[min(94vw,430px)] pb-safe pointer-events-none">
      <nav
        aria-label="Thanh điều hướng nổi nhân sự"
        className="pointer-events-auto rounded-full bg-[#fdfcfa]/95 dark:bg-[#232427]/95 backdrop-blur-md border border-[#e6dfd3] dark:border-zinc-700/80 shadow-[0_10px_30px_rgba(24,24,27,0.16)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.45)] p-1.5 grid grid-cols-4 gap-1"
      >
        {items.map(({ id, label, Icon, badge }) => {
          const isActive = activeItem === id;
          const dataTourId =
            id === 'home'
              ? 'hub-home-tab'
              : id === 'tasks'
              ? 'hub-tasks-tab'
              : id === 'profile'
              ? 'hub-profile-tab'
              : 'nav-notifications';
          return (
            <button
              key={id}
              type="button"
              data-tour={dataTourId}
              onClick={() => onSelect(id)}
              aria-current={isActive ? 'page' : undefined}
              aria-label={label}
              className={`min-h-[44px] px-1.5 rounded-full flex flex-col items-center justify-center relative cursor-pointer transition-all touch-manipulation whitespace-nowrap ${
                isActive
                  ? 'bg-[#f5ebe0] dark:bg-orange-500/20 text-[#c2410c] dark:text-orange-400 font-semibold shadow-xs'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              <div className="relative flex items-center justify-center">
                <Icon className="w-[18px] h-[18px]" strokeWidth={isActive ? 2.25 : 1.85} />
                {badge !== undefined && badge > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-orange-600 text-white text-[9.5px] font-mono font-bold flex items-center justify-center tabular-nums leading-none shadow-xs">
                    {badge > 99 ? '99+' : badge}
                  </span>
                )}
              </div>
              <span className="text-[10px] leading-none mt-1 tracking-tight truncate max-w-full">
                {label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
