import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ClipboardCheck,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type {
  KioskChecklistItemDefinition,
  KioskChecklistPhase,
  KioskChecklistTemplate,
  KioskChecklistTemplateInput,
  KioskFeedbackCategory,
  TakeawayKiosk,
} from '../shared/types';
import {
  DEFAULT_GLOBAL_CHECKLIST_CLOSING_ITEMS,
  DEFAULT_GLOBAL_CHECKLIST_OPENING_ITEMS,
  VALID_FEEDBACK_CATEGORIES,
} from '../lib/firestoreValidation';
import { feedbackCategoryLabel } from '../utils/takeawayUtils';

interface ChecklistTemplateModalProps {
  open: boolean;
  mode: 'global' | 'kiosk';
  kiosk?: TakeawayKiosk | null;
  templates: KioskChecklistTemplate[];
  onClose: () => void;
  onSave: (input: KioskChecklistTemplateInput) => Promise<void>;
}

function cloneItems(items: KioskChecklistItemDefinition[]): KioskChecklistItemDefinition[] {
  return items.map((item) => ({ ...item }));
}

export const ChecklistTemplateModal: React.FC<ChecklistTemplateModalProps> = ({
  open,
  mode,
  kiosk = null,
  templates,
  onClose,
  onSave,
}) => {
  const [phaseTab, setPhaseTab] = useState<KioskChecklistPhase>('opening');
  const [useGlobalDefault, setUseGlobalDefault] = useState(true);
  const [openingItems, setOpeningItems] = useState<KioskChecklistItemDefinition[]>([]);
  const [closingItems, setClosingItems] = useState<KioskChecklistItemDefinition[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const globalResolved = useMemo(() => {
    const globalTpl = templates.find((t) => t.id === 'global' || t.scopeType === 'global');
    return {
      opening: globalTpl?.openingItems?.length
        ? cloneItems(globalTpl.openingItems)
        : cloneItems(DEFAULT_GLOBAL_CHECKLIST_OPENING_ITEMS),
      closing: globalTpl?.closingItems?.length
        ? cloneItems(globalTpl.closingItems)
        : cloneItems(DEFAULT_GLOBAL_CHECKLIST_CLOSING_ITEMS),
    };
  }, [templates]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setPhaseTab('opening');
    if (mode === 'global') {
      setUseGlobalDefault(false);
      setOpeningItems(cloneItems(globalResolved.opening));
      setClosingItems(cloneItems(globalResolved.closing));
      return;
    }

    const kioskTpl = kiosk
      ? templates.find(
          (t) => t.id === kiosk.id || (t.scopeType === 'kiosk' && t.kioskId === kiosk.id)
        )
      : undefined;

    if (kioskTpl) {
      setUseGlobalDefault(Boolean(kioskTpl.useGlobalDefault));
      setOpeningItems(
        kioskTpl.openingItems.length > 0
          ? cloneItems(kioskTpl.openingItems)
          : cloneItems(globalResolved.opening)
      );
      setClosingItems(
        kioskTpl.closingItems.length > 0
          ? cloneItems(kioskTpl.closingItems)
          : cloneItems(globalResolved.closing)
      );
    } else {
      setUseGlobalDefault(true);
      setOpeningItems(cloneItems(globalResolved.opening));
      setClosingItems(cloneItems(globalResolved.closing));
    }
  }, [open, mode, kiosk, templates, globalResolved]);

  if (!open) return null;

  const isEditingKiosk = mode === 'kiosk' && Boolean(kiosk);
  const activeItems = phaseTab === 'opening' ? openingItems : closingItems;
  const setActiveItems = phaseTab === 'opening' ? setOpeningItems : setClosingItems;
  const prefix = phaseTab === 'opening' ? 'open' : 'close';

  const handleAddItem = () => {
    const nextId = `${prefix}_${Date.now().toString(36).slice(-5)}_${activeItems.length + 1}`;
    setActiveItems((prev) => [
      ...prev,
      {
        id: nextId,
        title: '',
        required: true,
        issueCategory: 'other',
      },
    ]);
  };

  const handleUpdateItem = (
    index: number,
    patch: Partial<KioskChecklistItemDefinition>
  ) => {
    setActiveItems((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    );
  };

  const handleMoveItem = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= activeItems.length) return;
    setActiveItems((prev) => {
      const copy = [...prev];
      const [removed] = copy.splice(index, 1);
      copy.splice(target, 0, removed);
      return copy;
    });
  };

  const handleDeleteItem = (index: number) => {
    setActiveItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleLoadDefaults = () => {
    if (mode === 'global') {
      setOpeningItems(cloneItems(DEFAULT_GLOBAL_CHECKLIST_OPENING_ITEMS));
      setClosingItems(cloneItems(DEFAULT_GLOBAL_CHECKLIST_CLOSING_ITEMS));
    } else {
      setUseGlobalDefault(false);
      setOpeningItems(cloneItems(globalResolved.opening));
      setClosingItems(cloneItems(globalResolved.closing));
    }
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanedOpening = openingItems
      .map((it) => ({ ...it, title: it.title.trim() }))
      .filter((it) => it.title.length > 0);
    const cleanedClosing = closingItems
      .map((it) => ({ ...it, title: it.title.trim() }))
      .filter((it) => it.title.length > 0);

    if ((!isEditingKiosk || !useGlobalDefault) && cleanedOpening.length === 0 && cleanedClosing.length === 0) {
      setError('Vui lòng thêm ít nhất 1 đầu việc có nội dung cho Checklist mở quầy hoặc đóng ca.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        kioskId: isEditingKiosk && kiosk ? kiosk.id : 'global',
        useGlobalDefault: isEditingKiosk ? useGlobalDefault : false,
        openingItems: cleanedOpening,
        closingItems: cleanedClosing,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể lưu cấu hình Checklist.'
      );
    } finally {
      setSaving(false);
    }
  };

  const readOnlyGlobalPreview = isEditingKiosk && useGlobalDefault;
  const displayedItems = readOnlyGlobalPreview
    ? phaseTab === 'opening'
      ? globalResolved.opening
      : globalResolved.closing
    : activeItems;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="checklist-template-modal-title"
      className="fixed inset-0 z-50 bg-zinc-950/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]"
      >
        <div className="px-5 py-4 bg-zinc-950 dark:bg-[#232427] text-white border-b border-zinc-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-orange-400">
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Checklist vận hành điểm bán</span>
            </div>
            <h3
              id="checklist-template-modal-title"
              className="text-base font-semibold truncate mt-0.5"
            >
              {isEditingKiosk && kiosk
                ? `Checklist quầy ${kiosk.code} · ${kiosk.name}`
                : 'Bộ mẫu Checklist chuẩn chung toàn hệ thống'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cấu hình checklist"
            className="min-w-[44px] min-h-[44px] rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {isEditingKiosk && (
            <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setUseGlobalDefault(true)}
                  className={`min-h-[42px] px-3 py-2 rounded-xl border text-left text-xs transition-colors cursor-pointer ${
                    useGlobalDefault
                      ? 'border-orange-600 bg-orange-50 dark:bg-orange-950/30 text-orange-800 dark:text-orange-300 font-semibold'
                      : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  <div>Dùng bộ mẫu chuẩn chung</div>
                  <div className="text-[11px] font-normal opacity-80 mt-0.5">
                    Tự động đồng bộ khi hệ thống cập nhật mẫu chuẩn
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setUseGlobalDefault(false)}
                  className={`min-h-[42px] px-3 py-2 rounded-xl border text-left text-xs transition-colors cursor-pointer ${
                    !useGlobalDefault
                      ? 'border-orange-600 bg-orange-50 dark:bg-orange-950/30 text-orange-800 dark:text-orange-300 font-semibold'
                      : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  <div>Tùy chỉnh riêng cho quầy này</div>
                  <div className="text-[11px] font-normal opacity-80 mt-0.5">
                    Thêm, sửa hoặc đổi mục bắt buộc riêng của quầy
                  </div>
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Chọn giai đoạn checklist"
              className="inline-flex p-1 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 gap-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={phaseTab === 'opening'}
                onClick={() => setPhaseTab('opening')}
                className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  phaseTab === 'opening'
                    ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                Mở quầy (Check-in) ·{' '}
                <span className="font-mono tabular-nums">
                  {readOnlyGlobalPreview ? globalResolved.opening.length : openingItems.length}
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={phaseTab === 'closing'}
                onClick={() => setPhaseTab('closing')}
                className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  phaseTab === 'closing'
                    ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                Đóng ca (Check-out) ·{' '}
                <span className="font-mono tabular-nums">
                  {readOnlyGlobalPreview ? globalResolved.closing.length : closingItems.length}
                </span>
              </button>
            </div>

            {!readOnlyGlobalPreview && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleLoadDefaults}
                  className="min-h-[36px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{isEditingKiosk ? 'Nạp từ mẫu chung' : 'Khôi phục mặc định'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleAddItem}
                  className="min-h-[36px] px-3 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Thêm đầu việc</span>
                </button>
              </div>
            )}
          </div>

          {displayedItems.length === 0 ? (
            <div className="p-6 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 text-center text-xs text-zinc-500 dark:text-zinc-400">
              Chưa có đầu việc nào trong giai đoạn này. Bấm &ldquo;Thêm đầu việc&rdquo; để thiết lập.
            </div>
          ) : (
            <div className="space-y-2.5">
              {displayedItems.map((item, idx) => (
                <div
                  key={`${phaseTab}_${item.id}_${idx}`}
                  className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 space-y-2"
                >
                  {readOnlyGlobalPreview ? (
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="font-medium text-zinc-900 dark:text-zinc-100">
                        <span className="font-mono text-zinc-400 mr-1.5 tabular-nums">
                          {idx + 1}.
                        </span>
                        {item.title}
                      </div>
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400 whitespace-nowrap shrink-0">
                        {item.required ? 'Bắt buộc' : 'Tùy chọn'} ·{' '}
                        {feedbackCategoryLabel(item.issueCategory)}
                      </span>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-semibold text-zinc-400 tabular-nums w-5 shrink-0">
                          {idx + 1}.
                        </span>
                        <input
                          type="text"
                          maxLength={160}
                          value={item.title}
                          onChange={(e) => handleUpdateItem(idx, { title: e.target.value })}
                          placeholder="Nhập nội dung đầu việc cần kiểm tra..."
                          className="flex-1 h-9 px-2.5 text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                        />
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveItem(idx, -1)}
                            aria-label="Di chuyển lên"
                            className="w-8 h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 disabled:opacity-40 flex items-center justify-center text-zinc-600 dark:text-zinc-300 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === activeItems.length - 1}
                            onClick={() => handleMoveItem(idx, 1)}
                            aria-label="Di chuyển xuống"
                            className="w-8 h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 disabled:opacity-40 flex items-center justify-center text-zinc-600 dark:text-zinc-300 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteItem(idx)}
                            aria-label="Xóa đầu việc"
                            className="w-8 h-8 rounded-lg border border-red-200 dark:border-red-900/60 bg-white dark:bg-zinc-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="pl-7 flex flex-wrap items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={item.required}
                            onChange={(e) =>
                              handleUpdateItem(idx, { required: e.target.checked })
                            }
                            className="w-4 h-4 accent-orange-600 rounded cursor-pointer"
                          />
                          <span>Bắt buộc nhân viên xử lý mới chốt công</span>
                        </label>

                        <div className="flex items-center gap-1.5 text-xs">
                          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            Nhóm phản hồi:
                          </span>
                          <select
                            value={item.issueCategory}
                            onChange={(e) =>
                              handleUpdateItem(idx, {
                                issueCategory: e.target.value as KioskFeedbackCategory,
                              })
                            }
                            className="h-8 px-2 text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-800 dark:text-zinc-100"
                          >
                            {VALID_FEEDBACK_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {feedbackCategoryLabel(cat)}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-5 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{saving ? 'Đang lưu...' : 'Lưu cấu hình Checklist'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
