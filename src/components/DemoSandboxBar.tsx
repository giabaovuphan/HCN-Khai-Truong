import React, { useState } from 'react';
import { FlaskConical, LogOut, RotateCcw } from 'lucide-react';
import type { DemoSessionInfo, UserRole } from '../shared/types';
import { DEMO_ORDERED_ROLES } from '../demo/demoSandboxData';
import { roleLabel } from '../utils/scheduleUtils';

interface DemoSandboxBarProps {
  demoSession: DemoSessionInfo;
  activeRole: UserRole;
  onChangeRole: (role: UserRole) => void;
  onResetSandbox: () => void;
  onExitDemo: () => void;
}

const COMPACT_ROLE_LABEL: Record<UserRole, string> = {
  admin: 'Admin',
  owner: 'Chủ đầu tư',
  chain_manager: 'QL Chuỗi',
  store_manager: 'QL Cửa hàng',
  shop_manager: 'QL Quầy',
  staff: 'Nhân viên',
};

export const DemoSandboxBar: React.FC<DemoSandboxBarProps> = ({
  demoSession,
  activeRole,
  onChangeRole,
  onResetSandbox,
  onExitDemo,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div
      role="region"
      aria-label="Thanh điều khiển Chế độ Demo"
      className="bg-amber-950 text-amber-50 border-b border-amber-800/70 px-3 sm:px-4 py-1.5"
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-orange-600 text-white text-[11px] font-bold tracking-tight whitespace-nowrap shrink-0">
            <FlaskConical className="w-3 h-3 shrink-0" />
            <span>Demo Sandbox</span>
          </span>
          <span className="text-xs font-medium text-amber-100 truncate">
            {demoSession.displayName || demoSession.username}
          </span>
          <span className="hidden xl:inline text-[11px] text-amber-300/85 whitespace-nowrap">
            · Lưu tạm trên máy, không ảnh hưởng dữ liệu thật
          </span>
        </div>

        {/* Desktop 6-role switcher */}
        <div
          role="group"
          aria-label="Chọn nhanh vai trò trải nghiệm"
          className="hidden lg:flex items-center gap-1 bg-black/30 p-0.5 rounded-lg border border-amber-800/60"
        >
          {DEMO_ORDERED_ROLES.map((role) => {
            const active = activeRole === role;
            return (
              <button
                key={role}
                type="button"
                onClick={() => onChangeRole(role)}
                className={`h-7 px-2.5 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-orange-600 text-white shadow-sm'
                    : 'text-amber-100/80 hover:text-white hover:bg-white/10'
                }`}
              >
                {COMPACT_ROLE_LABEL[role]}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Mobile & Tablet Role Select */}
          <label className="lg:hidden inline-flex items-center gap-1 text-[11px]">
            <span className="sr-only">Vai trò trải nghiệm</span>
            <select
              aria-label="Vai trò trải nghiệm Demo"
              value={activeRole}
              onChange={(e) => onChangeRole(e.target.value as UserRole)}
              className="h-8 px-2 rounded-lg bg-black/40 border border-amber-700/70 text-amber-50 text-xs font-semibold focus:outline-none focus:border-orange-500"
            >
              {DEMO_ORDERED_ROLES.map((role) => (
                <option key={role} value={role} className="bg-zinc-900 text-white">
                  Vai trò: {roleLabel(role)}
                </option>
              ))}
            </select>
          </label>

          {confirmReset ? (
            <div className="inline-flex items-center gap-1 bg-black/40 border border-amber-700 rounded-lg px-1.5 py-0.5">
              <button
                type="button"
                onClick={() => {
                  onResetSandbox();
                  setConfirmReset(false);
                }}
                className="h-7 px-2 rounded bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-bold whitespace-nowrap cursor-pointer"
              >
                Xác nhận đặt lại
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="h-7 px-2 rounded text-amber-200 hover:text-white text-[11px] font-medium whitespace-nowrap cursor-pointer"
              >
                Hủy
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              title="Khôi phục bộ dữ liệu mẫu ban đầu"
              className="h-8 px-2.5 rounded-lg border border-amber-700/70 bg-black/25 hover:bg-black/45 text-amber-100 text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Đặt lại dữ liệu</span>
            </button>
          )}

          <button
            type="button"
            onClick={onExitDemo}
            className="h-8 px-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-amber-700/60 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span>Thoát Demo</span>
          </button>
        </div>
      </div>
    </div>
  );
};
