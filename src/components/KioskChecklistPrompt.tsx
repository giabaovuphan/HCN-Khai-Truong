import React, { useMemo } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardCheck, MinusCircle } from 'lucide-react';
import type {
  KioskChecklistPhase,
  KioskChecklistSubmitInputEntry,
  KioskChecklistTemplate,
} from '../shared/types';
import {
  checklistPhaseLabel,
  evaluateChecklistCompletion,
  resolveEffectiveChecklistItems,
} from '../lib/firestoreValidation';
import { feedbackCategoryLabel } from '../utils/takeawayUtils';

interface KioskChecklistPromptProps {
  kioskId: string;
  phase: KioskChecklistPhase;
  templates: KioskChecklistTemplate[];
  entries: KioskChecklistSubmitInputEntry[];
  onChange: (nextEntries: KioskChecklistSubmitInputEntry[]) => void;
  disabled?: boolean;
}

export const KioskChecklistPrompt: React.FC<KioskChecklistPromptProps> = ({
  kioskId,
  phase,
  templates,
  entries,
  onChange,
  disabled = false,
}) => {
  const { items, source } = useMemo(
    () => resolveEffectiveChecklistItems({ kioskId, phase, templates }),
    [kioskId, phase, templates]
  );

  const evaluation = useMemo(
    () => evaluateChecklistCompletion(items, entries),
    [items, entries]
  );

  const entryMap = useMemo(
    () => new Map(entries.map((entry) => [entry.itemId, entry])),
    [entries]
  );

  const itemMap = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items]
  );

  if (items.length === 0) {
    return null;
  }

  const updateItemStatus = (
    itemId: string,
    status: 'completed' | 'issue_reported' | 'skipped'
  ) => {
    if (disabled) return;
    const def = itemMap.get(itemId);
    if (!def) return;
    const prev = entryMap.get(itemId);
    const nextNote = status === 'issue_reported' ? prev?.issueNote || '' : '';
    const others = entries.filter((e) => e.itemId !== itemId);
    onChange([
      ...others,
      {
        itemId,
        title: def.title,
        required: def.required,
        issueCategory: def.issueCategory,
        status,
        issueNote: nextNote,
      },
    ]);
  };

  const updateIssueNote = (itemId: string, issueNote: string) => {
    if (disabled) return;
    const def = itemMap.get(itemId);
    if (!def) return;
    const prev = entryMap.get(itemId);
    const others = entries.filter((e) => e.itemId !== itemId);
    onChange([
      ...others,
      {
        itemId,
        title: def.title,
        required: def.required,
        issueCategory: def.issueCategory,
        status: prev?.status || 'issue_reported',
        issueNote: issueNote.slice(0, 300),
      },
    ]);
  };

  const sourceText =
    source === 'kiosk_custom' ? 'Mẫu riêng của quầy' : 'Mẫu chuẩn chung';

  return (
    <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ClipboardCheck className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
              {checklistPhaseLabel(phase)}
            </div>
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {sourceText} · Hoàn tất hoặc báo sự cố để tiếp tục
            </div>
          </div>
        </div>

        <div
          className={`text-xs font-mono font-semibold tabular-nums shrink-0 ${
            evaluation.valid
              ? 'text-emerald-700 dark:text-emerald-400'
              : 'text-orange-700 dark:text-orange-400'
          }`}
        >
          {evaluation.completedRequiredCount}/{evaluation.totalRequired} bắt buộc
          {evaluation.issueCount > 0 ? ` · ${evaluation.issueCount} sự cố` : ''}
        </div>
      </div>

      <div className="space-y-2.5">
        {items.map((item, idx) => {
          const current = entryMap.get(item.id);
          const status = current?.status;
          const isCompleted = status === 'completed';
          const isIssue = status === 'issue_reported';
          const isSkipped = status === 'skipped';

          return (
            <div
              key={item.id}
              className={`rounded-xl border p-3 transition-colors space-y-2.5 ${
                isIssue
                  ? 'border-amber-300 dark:border-amber-500/50 bg-amber-50/60 dark:bg-amber-950/20'
                  : isCompleted
                  ? 'border-emerald-200 dark:border-emerald-800/60 bg-white dark:bg-zinc-900'
                  : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 leading-snug">
                    <span className="font-mono text-zinc-400 mr-1.5 tabular-nums">
                      {idx + 1}.
                    </span>
                    <span>{item.title}</span>
                    {item.required && (
                      <span
                        title="Mục bắt buộc"
                        className="text-red-600 dark:text-red-400 ml-1"
                      >
                        *
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {item.required ? 'Bắt buộc' : 'Tùy chọn'}
                    <span aria-hidden="true"> · </span>
                    <span>Nhóm sự cố: {feedbackCategoryLabel(item.issueCategory)}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => updateItemStatus(item.id, 'completed')}
                    className={`min-h-[40px] sm:min-h-[36px] px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap transition-colors ${
                      isCompleted
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-200 hover:border-emerald-500'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Đạt</span>
                  </button>

                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => updateItemStatus(item.id, 'issue_reported')}
                    className={`min-h-[40px] sm:min-h-[36px] px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap transition-colors ${
                      isIssue
                        ? 'border-amber-600 bg-amber-600 text-white'
                        : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-200 hover:border-amber-500'
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>Báo sự cố</span>
                  </button>

                  {!item.required && (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => updateItemStatus(item.id, 'skipped')}
                      className={`min-h-[40px] sm:min-h-[36px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer touch-manipulation whitespace-nowrap transition-colors ${
                        isSkipped
                          ? 'border-zinc-700 bg-zinc-800 text-white dark:border-zinc-300 dark:bg-zinc-200 dark:text-zinc-900'
                          : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      <MinusCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Bỏ qua</span>
                    </button>
                  )}
                </div>
              </div>

              {isIssue && (
                <div className="pt-1 space-y-1">
                  <label className="block text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                    Mô tả ngắn sự cố * (tự động gửi phiếu phản hồi cho Quản lý)
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    disabled={disabled}
                    value={current?.issueNote || ''}
                    onChange={(e) => updateIssueNote(item.id, e.target.value)}
                    placeholder="VD: Hết đá viên / Máy xay phát tiếng ồn lạ / Thiếu ly 500ml..."
                    className="w-full h-10 px-3 text-xs bg-white dark:bg-zinc-950 border border-amber-300 dark:border-amber-600/60 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {!evaluation.valid && evaluation.errorMessage && (
        <div className="text-xs font-medium text-amber-800 dark:text-amber-300 flex items-start gap-1.5 pt-0.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{evaluation.errorMessage}</span>
        </div>
      )}
    </div>
  );
};
