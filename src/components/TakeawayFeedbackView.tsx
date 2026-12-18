import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  MessageSquarePlus,
  Send,
  Store,
} from 'lucide-react';
import type {
  KioskFeedback,
  KioskFeedbackCategory,
  KioskFeedbackPayloadInput,
  KioskFeedbackPriority,
  KioskFeedbackStatus,
  SessionCapabilities,
  TakeawayKiosk,
  UserProfile,
} from '../shared/types';
import { formatFullDisplayDate, formatYMD } from '../utils/scheduleUtils';
import {
  canUserManageKiosk,
  feedbackCategoryLabel,
  feedbackPriorityLabel,
  feedbackStatusLabel,
} from '../utils/takeawayUtils';
import { ClearableInput, ClearableTextarea } from './ClearableFields';
import { DateInputDMY } from './DateTimeInputs';
import type { FeedbackViewTrigger } from '../utils/taskNavigation';

interface TakeawayFeedbackViewProps {
  sessionCapabilities: SessionCapabilities;
  kiosks: TakeawayKiosk[];
  feedbacks: KioskFeedback[];
  users: UserProfile[];
  initialTrigger?: FeedbackViewTrigger | null;
  onCreateFeedback: (payload: KioskFeedbackPayloadInput) => Promise<void>;
  onUpdateFeedbackStatus: (params: {
    feedbackId: string;
    status: KioskFeedbackStatus;
    resolutionNote: string;
  }) => Promise<void>;
}

const CATEGORIES: KioskFeedbackCategory[] = [
  'location',
  'equipment',
  'customer_sales',
  'security_parking',
  'other',
];

const PRIORITIES: KioskFeedbackPriority[] = ['low', 'medium', 'high'];

export const TakeawayFeedbackView: React.FC<TakeawayFeedbackViewProps> = ({
  sessionCapabilities,
  kiosks,
  feedbacks,
  users,
  initialTrigger = null,
  onCreateFeedback,
  onUpdateFeedbackStatus,
}) => {
  const todayYMD = useMemo(() => formatYMD(new Date()), []);
  const kioskMap = useMemo(() => new Map(kiosks.map((k) => [k.id, k])), [kiosks]);
  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const activeKiosks = useMemo(() => kiosks.filter((k) => k.isActive), [kiosks]);

  // Create form state
  const [formExpanded, setFormExpanded] = useState(true);
  const [kioskId, setKioskId] = useState<string>(
    () => activeKiosks[0]?.id || kiosks[0]?.id || ''
  );
  const [workDate, setWorkDate] = useState<string>(todayYMD);
  const [category, setCategory] = useState<KioskFeedbackCategory>('location');
  const [priority, setPriority] = useState<KioskFeedbackPriority>('medium');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Filter state
  const [statusFilter, setStatusFilter] = useState<'all' | 'unresolved' | KioskFeedbackStatus>('all');
  const [kioskFilter, setKioskFilter] = useState<string>('all');

  useEffect(() => {
    if (!initialTrigger) return;
    if (initialTrigger.kind === 'unresolved') {
      setStatusFilter('unresolved');
      setKioskFilter(
        initialTrigger.kioskId && kiosks.some((k) => k.id === initialTrigger.kioskId)
          ? initialTrigger.kioskId
          : 'all'
      );
      if (sessionCapabilities.canManageAssignedKiosks) {
        setFormExpanded(false);
      }
      window.setTimeout(() => {
        document
          .getElementById('feedback-list-section')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    } else {
      setStatusFilter('all');
      setKioskFilter('all');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTrigger?.nonce]);

  // Resolution state keyed by feedbackId
  const [resolutionDrafts, setResolutionDrafts] = useState<
    Record<string, { status: KioskFeedbackStatus; resolutionNote: string }>
  >({});
  const [savingFeedbackId, setSavingFeedbackId] = useState<string | null>(null);

  const filteredFeedbacks = useMemo(() => {
    return feedbacks.filter((fb) => {
      if (statusFilter === 'unresolved') {
        if (fb.status !== 'open' && fb.status !== 'in_progress') return false;
      } else if (statusFilter !== 'all' && fb.status !== statusFilter) {
        return false;
      }
      if (kioskFilter !== 'all' && fb.kioskId !== kioskFilter) return false;
      return true;
    });
  }, [feedbacks, statusFilter, kioskFilter]);

  async function handleSubmitFeedback(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const chosenKioskId = kioskId || activeKiosks[0]?.id || kiosks[0]?.id || '';
    if (!chosenKioskId) {
      setFormError('Chưa có quầy Takeaway để gửi phản hồi.');
      return;
    }
    if (!title.trim()) {
      setFormError('Vui lòng nhập tiêu đề phản hồi.');
      return;
    }
    if (!description.trim()) {
      setFormError('Vui lòng mô tả chi tiết tình trạng tại điểm bán.');
      return;
    }

    setSubmitting(true);
    try {
      await onCreateFeedback({
        kioskId: chosenKioskId,
        workDate: workDate || todayYMD,
        category,
        priority,
        title: title.trim(),
        description: description.trim(),
      });
      setTitle('');
      setDescription('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể gửi phản hồi.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveResolution(fb: KioskFeedback) {
    const draft = resolutionDrafts[fb.id] || {
      status: fb.status,
      resolutionNote: fb.resolutionNote,
    };
    setSavingFeedbackId(fb.id);
    try {
      await onUpdateFeedbackStatus({
        feedbackId: fb.id,
        status: draft.status,
        resolutionNote: draft.resolutionNote.trim(),
      });
    } finally {
      setSavingFeedbackId(null);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* Staff Feedback Submission Form */}
      <section className="lg:col-span-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageSquarePlus className="w-4 h-4 text-orange-600" />
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Gửi phản hồi về điểm bán
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setFormExpanded((v) => !v)}
            className="lg:hidden text-xs font-medium text-orange-600 dark:text-orange-400 cursor-pointer"
          >
            {formExpanded ? 'Thu gọn' : 'Mở form'}
          </button>
        </div>

        {formExpanded && (
          <form onSubmit={handleSubmitFeedback} className="p-4 space-y-3.5">
            {formError && (
              <div className="p-2.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 rounded-lg text-xs text-red-700 dark:text-red-300">
                {formError}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Điểm làm việc (Quán / Cửa hàng / Quầy)
              </label>
              <div className="relative">
                <Store className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={kioskId || activeKiosks[0]?.id || kiosks[0]?.id || ''}
                  onChange={(e) => setKioskId(e.target.value)}
                  className="w-full h-10 pl-9 pr-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                >
                  {(activeKiosks.length > 0 ? activeKiosks : kiosks).map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.code} — {k.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Ngày ghi nhận
                </label>
                <DateInputDMY
                  value={workDate}
                  onChange={(next) => setWorkDate(next)}
                  ariaLabel="Ngày ghi nhận"
                  className="w-full"
                  inputClassName="w-full h-10 pl-2.5 pr-8 text-xs font-mono tabular-nums bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Mức độ ưu tiên
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as KioskFeedbackPriority)}
                  className="w-full h-10 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                >
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {feedbackPriorityLabel(p)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Phân loại vấn đề
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as KioskFeedbackCategory)}
                className="w-full h-10 px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {feedbackCategoryLabel(c)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Tiêu đề phản hồi <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <ClearableInput
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onClear={() => setTitle('')}
                clearButtonLabel="Xóa tiêu đề"
                placeholder="VD: Ô cắm điện quầy chập chờn / Khung giờ 7h-8h đông khách"
                className="w-full h-10 px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Mô tả chi tiết <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <ClearableTextarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                onClear={() => setDescription('')}
                clearButtonLabel="Xóa nội dung mô tả"
                placeholder="Ghi rõ hiện trạng mặt bằng, thiết bị, lượng khách hoặc đề xuất cải thiện cho quản lý..."
                className="w-full p-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || kiosks.length === 0}
              className="w-full min-h-[44px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-55 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>{submitting ? 'Đang gửi...' : 'Gửi phản hồi điểm bán'}</span>
            </button>
          </form>
        )}
      </section>

      {/* Feedback Feed & Scoped Management */}
      <section
        id="feedback-list-section"
        className="lg:col-span-7 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden scroll-mt-16"
      >
        <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Danh sách phản hồi điểm bán ({filteredFeedbacks.length})
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {sessionCapabilities.canManageAssignedKiosks
                  ? 'Quản lý theo dõi hiện trạng và cập nhật hướng xử lý cho từng quầy'
                  : 'Theo dõi trạng thái xử lý các phản hồi bạn đã gửi'}
              </p>
            </div>

            <select
              value={kioskFilter}
              onChange={(e) => setKioskFilter(e.target.value)}
              aria-label="Lọc phản hồi theo quầy"
              className="h-9 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-800 dark:text-zinc-100"
            >
              <option value="all">Tất cả quầy</option>
              {kiosks.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.code} — {k.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'Tất cả' },
                { id: 'unresolved', label: 'Chưa xong' },
                { id: 'open', label: 'Mới tiếp nhận' },
                { id: 'in_progress', label: 'Đang xử lý' },
                { id: 'resolved', label: 'Đã khắc phục' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`min-h-[40px] sm:min-h-0 sm:h-8 px-3 rounded-lg text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 touch-manipulation ${
                  statusFilter === opt.id
                    ? 'bg-orange-600 text-white'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {filteredFeedbacks.length === 0 ? (
          <div className="p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
            Chưa có phản hồi điểm bán nào phù hợp với bộ lọc.
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {filteredFeedbacks.map((fb) => {
              const kiosk = kioskMap.get(fb.kioskId);
              const reporter = userMap.get(fb.userId);
              const canResolve = canUserManageKiosk(
                sessionCapabilities.role,
                sessionCapabilities.assignedKioskIds,
                fb.kioskId,
                sessionCapabilities.assignedStoreIds,
                kiosk?.storeId
              );
              const draft = resolutionDrafts[fb.id] || {
                status: fb.status,
                resolutionNote: fb.resolutionNote,
              };

              return (
                <div key={fb.id} className="p-4 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className="font-mono font-bold text-orange-700 dark:text-orange-400">
                          {kiosk?.code || fb.kioskId}
                        </span>
                        <span aria-hidden="true" className="text-zinc-400">·</span>
                        <span className="font-medium text-zinc-700 dark:text-zinc-300">
                          {kiosk?.name || 'Quầy Takeaway'}
                        </span>
                        <span aria-hidden="true" className="text-zinc-400">·</span>
                        <span className="font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                          {formatFullDisplayDate(fb.workDate)}
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mt-1">
                        {fb.title}
                      </h3>
                    </div>

                    <div className="text-right shrink-0 text-xs">
                      <span
                        className={`font-semibold ${
                          fb.status === 'resolved'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : fb.status === 'in_progress'
                            ? 'text-blue-700 dark:text-blue-400'
                            : 'text-orange-700 dark:text-orange-400'
                        }`}
                      >
                        {feedbackStatusLabel(fb.status)}
                      </span>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                        {feedbackCategoryLabel(fb.category)} · Ưu tiên{' '}
                        <span
                          className={
                            fb.priority === 'high'
                              ? 'text-red-600 dark:text-red-400 font-semibold'
                              : ''
                          }
                        >
                          {feedbackPriorityLabel(fb.priority)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-zinc-700 dark:text-zinc-300 whitespace-pre-line leading-relaxed">
                    {fb.description}
                  </p>

                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Người gửi: <strong className="text-zinc-700 dark:text-zinc-200">{reporter?.internalName || fb.userId}</strong>
                  </div>

                  {fb.resolutionNote && !canResolve && (
                    <div className="p-2.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-500/40 text-xs text-emerald-900 dark:text-emerald-200 flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                      <div>
                        <span className="font-semibold">Phản hồi từ quản lý: </span>
                        <span>{fb.resolutionNote}</span>
                      </div>
                    </div>
                  )}

                  {canResolve && (
                    <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <select
                        value={draft.status}
                        onChange={(e) =>
                          setResolutionDrafts((prev) => ({
                            ...prev,
                            [fb.id]: {
                              status: e.target.value as KioskFeedbackStatus,
                              resolutionNote: draft.resolutionNote,
                            },
                          }))
                        }
                        aria-label="Cập nhật trạng thái xử lý"
                        className="h-9 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 shrink-0"
                      >
                        <option value="open">Mới tiếp nhận</option>
                        <option value="in_progress">Đang xử lý</option>
                        <option value="resolved">Đã khắc phục</option>
                      </select>

                      <input
                        type="text"
                        value={draft.resolutionNote}
                        onChange={(e) =>
                          setResolutionDrafts((prev) => ({
                            ...prev,
                            [fb.id]: {
                              status: draft.status,
                              resolutionNote: e.target.value,
                            },
                          }))
                        }
                        placeholder="Nhập ghi chú xử lý / phương án khắc phục..."
                        className="flex-1 h-9 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                      />

                      <button
                        type="button"
                        disabled={savingFeedbackId === fb.id}
                        onClick={() => void handleSaveResolution(fb)}
                        className="h-9 px-3 rounded-lg bg-orange-600 hover:bg-orange-700 disabled:opacity-55 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        {savingFeedbackId === fb.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>Lưu xử lý</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
