import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Compass,
  Info,
  Lock,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AppModuleId, TopWorkspace, UserRole } from '../shared/types';
import { APP_VERSION_DISPLAY_TAG } from '../shared/appVersion';
import { normalizeUserRole } from '../lib/firestoreValidation';
import {
  defaultGuideFilterForWorkspace,
  getModuleDisplayName,
  GUIDE_WORKSPACE_FILTERS,
  isWorkspaceModuleVisibleInGuide,
  ROLE_GUIDE_ORDER,
  searchAndFilterRoleGuide,
  type GuideWorkspaceFilter,
} from '../utils/roleUserGuide';
import { ClearableInput } from './ClearableFields';

interface RoleUserGuideModalProps {
  isOpen: boolean;
  currentUserRole: UserRole;
  allowedWorkspaces: AppModuleId[];
  canAccessConfigTab: boolean;
  activeWorkspace?: TopWorkspace;
  onClose: () => void;
  onStartInteractiveTour?: () => void;
}

export const RoleUserGuideModal: React.FC<RoleUserGuideModalProps> = ({
  isOpen,
  currentUserRole,
  allowedWorkspaces,
  canAccessConfigTab,
  activeWorkspace,
  onClose,
  onStartInteractiveTour,
}) => {
  const normalizedOwnRole = normalizeUserRole(currentUserRole);
  const [selectedRole, setSelectedRole] = useState<UserRole>(normalizedOwnRole);
  const [workspaceFilter, setWorkspaceFilter] = useState<GuideWorkspaceFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setSelectedRole(normalizedOwnRole);
    setWorkspaceFilter(
      activeWorkspace ? defaultGuideFilterForWorkspace(activeWorkspace) : 'all'
    );
    setSearchQuery('');
  }, [isOpen, normalizedOwnRole, activeWorkspace]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const guideResult = useMemo(
    () =>
      searchAndFilterRoleGuide({
        role: selectedRole,
        workspaceFilter,
        query: searchQuery,
      }),
    [selectedRole, workspaceFilter, searchQuery]
  );

  if (!isOpen) return null;

  const { definition, workflows, filteredCanDo, filteredRestrictions } = guideResult;
  const isViewingOwnRole = selectedRole === normalizedOwnRole;
  const hasSearchOrFilter = searchQuery.trim().length > 0 || workspaceFilter !== 'all';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="role-user-guide-title"
      className="fixed inset-0 z-[65] flex items-center justify-center p-2 sm:p-4 lg:p-6 bg-zinc-950/70 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[92dvh] bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Top Modal Header */}
        <div className="bg-zinc-950 text-white border-b border-zinc-800 px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-orange-600 text-white flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="role-user-guide-title"
                className="text-sm sm:text-base font-bold text-white truncate"
              >
                Cẩm nang Hướng dẫn Sử dụng
              </h2>
              <div className="text-[11px] text-zinc-400 flex items-center gap-1.5 flex-wrap">
                <span>Đủ 6 vai trò · 3 phân hệ</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-orange-400">
                  {APP_VERSION_DISPLAY_TAG}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onStartInteractiveTour && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartInteractiveTour();
                }}
                className="min-h-[44px] sm:min-h-0 sm:h-9 px-3 sm:px-3.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap touch-manipulation"
              >
                <Compass className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Chạy Tips tương tác</span>
                <span className="sm:hidden">Tips</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cẩm nang hướng dẫn"
              className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:w-9 sm:h-9 w-11 h-11 rounded-xl border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer touch-manipulation"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sticky Role Switcher & Search Controls */}
        <div className="bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 px-4 sm:px-5 py-3 space-y-2.5 shrink-0">
          {/* 6-Role Switcher */}
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            {ROLE_GUIDE_ORDER.map((r) => {
              const item = searchAndFilterRoleGuide({ role: r }).definition;
              const isSelected = selectedRole === r;
              const isSelf = normalizedOwnRole === r;
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => setSelectedRole(r)}
                  className={`min-h-[44px] sm:min-h-0 sm:h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors touch-manipulation ${
                    isSelected
                      ? 'bg-orange-600 border-orange-600 text-white'
                      : 'bg-zinc-50 dark:bg-zinc-800/70 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <span>{item.shortLabel}</span>
                  {isSelf && (
                    <span
                      className={`text-[10px] font-normal ${
                        isSelected ? 'text-orange-100' : 'text-orange-600 dark:text-orange-400'
                      }`}
                    >
                      (Bạn)
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Workspace Filter & Search Row */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
            <div
              role="group"
              aria-label="Lọc hướng dẫn theo phân hệ"
              className="inline-flex items-center p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl overflow-x-auto max-w-full"
            >
              {GUIDE_WORKSPACE_FILTERS.map((f) => {
                const active = workspaceFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setWorkspaceFilter(f.id)}
                    className={`min-h-[40px] sm:min-h-0 sm:h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'bg-orange-600 text-white'
                        : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>

            <div className="w-full md:w-72 shrink-0">
              <ClearableInput
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onClear={() => setSearchQuery('')}
                clearButtonLabel="Xóa từ khóa tìm hướng dẫn"
                leftIcon={<Search className="w-4 h-4 text-zinc-400" />}
                placeholder="Tìm: GPS, lịch off, duyệt Google..."
                className="w-full h-10 sm:h-9 pl-9 pr-8 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-orange-500/40"
              />
            </div>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {!isViewingOwnRole && (
            <div className="bg-amber-50/80 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-500/35 rounded-xl px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs text-amber-950 dark:text-amber-100">
              <div className="flex items-start gap-2 min-w-0">
                <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <span>
                  Bạn đang xem hướng dẫn của vai trò <strong>{definition.title}</strong> để tham khảo phối hợp. Vai trò thực tế trên tài khoản của bạn là{' '}
                  <strong>{searchAndFilterRoleGuide({ role: normalizedOwnRole }).definition.title}</strong>.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRole(normalizedOwnRole)}
                className="text-xs font-semibold text-amber-800 dark:text-amber-300 underline shrink-0 cursor-pointer whitespace-nowrap"
              >
                Về vai trò của tôi
              </button>
            </div>
          )}

          {/* Role Overview Header Card */}
          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5 flex-wrap">
                  <span className="text-orange-600 dark:text-orange-400 font-semibold">
                    {definition.title}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{definition.shortTagline}</span>
                </div>
                <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed mt-2">
                  {definition.summary}
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-zinc-200/80 dark:border-zinc-800 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div>
                <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Quyền xếp lịch khai trương
                </div>
                <div className="font-medium text-zinc-900 dark:text-zinc-100 mt-0.5 leading-snug">
                  {definition.defaultScheduleLabel}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Công tắc đi khai trương
                </div>
                <div className="font-medium text-zinc-900 dark:text-zinc-100 mt-0.5 leading-snug">
                  {definition.canGoOpeningPolicy}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Phạm vi tab Cấu hình
                </div>
                <div className="font-medium text-zinc-900 dark:text-zinc-100 mt-0.5 leading-snug">
                  {definition.configAccessLabel}
                </div>
              </div>
            </div>
          </section>

          {/* Capability Matrix (2 columns on desktop) */}
          {(filteredCanDo.length > 0 || filteredRestrictions.length > 0) && (
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    Được phép thao tác
                  </h3>
                  <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400 ml-auto">
                    {filteredCanDo.length}
                  </span>
                </div>
                {filteredCanDo.length > 0 ? (
                  <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                    {filteredCanDo.map((item, idx) => (
                      <li
                        key={idx}
                        className="py-2 first:pt-1 last:pb-0 flex items-start gap-2 text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed"
                      >
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Không có mục nào khớp từ khóa tìm kiếm.
                  </p>
                )}
              </div>

              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    Giới hạn &amp; Phạm vi
                  </h3>
                  <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400 ml-auto">
                    {filteredRestrictions.length}
                  </span>
                </div>
                {filteredRestrictions.length > 0 ? (
                  <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                    {filteredRestrictions.map((item, idx) => (
                      <li
                        key={idx}
                        className="py-2 first:pt-1 last:pb-0 flex items-start gap-2 text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed"
                      >
                        <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Không có mục giới hạn nào khớp từ khóa tìm kiếm.
                  </p>
                )}
              </div>
            </section>
          )}

          {/* Detailed Workflow Sections */}
          {workflows.length > 0 ? (
            <section className="space-y-3.5">
              {workflows.map((wf, sectionIdx) => {
                const userHasModule = isWorkspaceModuleVisibleInGuide(
                  wf.requiresModule,
                  allowedWorkspaces,
                  canAccessConfigTab
                );
                const workspaceName =
                  wf.workspace === 'overview'
                    ? 'Tổng quan'
                    : wf.workspace === 'opening'
                    ? 'Khai Trương'
                    : wf.workspace === 'takeaway'
                    ? 'Quầy Takeaway'
                    : 'Cấu hình';

                return (
                  <article
                    key={wf.id}
                    className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden"
                  >
                    <div className="p-4 border-b border-zinc-200/80 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono tabular-nums text-orange-600 dark:text-orange-400 font-semibold">
                            {String(sectionIdx + 1).padStart(2, '0')}.
                          </span>
                          <span>{workspaceName}</span>
                          {wf.requiresModule && isViewingOwnRole && !userHasModule && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-amber-700 dark:text-amber-400 font-medium">
                                Tài khoản bạn chưa bật {getModuleDisplayName(wf.requiresModule)}
                              </span>
                            </>
                          )}
                        </div>
                        <h3 className="text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-100 mt-0.5">
                          {wf.title}
                        </h3>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {wf.subtitle}
                        </p>
                      </div>
                    </div>

                    <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800">
                      {wf.steps.map((step, stepIdx) => (
                        <div key={stepIdx} className="p-4 space-y-1.5">
                          <div className="flex items-start gap-2.5">
                            <span className="font-mono tabular-nums text-xs font-bold text-orange-600 dark:text-orange-400 pt-0.5 shrink-0">
                              {String(stepIdx + 1).padStart(2, '0')}
                            </span>
                            <div className="min-w-0 flex-1">
                              <h4 className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                {step.title}
                              </h4>
                              <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed mt-1">
                                {step.detail}
                              </p>
                              {step.tip && (
                                <div className="mt-2 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200/80 dark:border-zinc-700/70 text-[11px] sm:text-xs text-zinc-600 dark:text-zinc-300">
                                  <span className="font-semibold text-orange-600 dark:text-orange-400">
                                    Mẹo:{' '}
                                  </span>
                                  {step.tip}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </article>
                );
              })}
            </section>
          ) : (
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-8 text-center space-y-3">
              <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Không tìm thấy hướng dẫn phù hợp
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Thử đổi từ khóa hoặc chọn lại bộ lọc phân hệ để xem đầy đủ tài liệu của vai trò{' '}
                <strong>{definition.title}</strong>.
              </p>
              {hasSearchOrFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setWorkspaceFilter('all');
                  }}
                  className="min-h-[44px] sm:min-h-0 sm:h-9 px-4 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Xem tất cả hướng dẫn</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
