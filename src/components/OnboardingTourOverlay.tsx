import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Check, ChevronLeft, ChevronRight, Compass, X } from 'lucide-react';
import type { TopWorkspace } from '../shared/types';
import type {
  OnboardingAppTab,
  OnboardingHubMode,
  OnboardingRoleGroup,
  OnboardingTakeawayTab,
  OnboardingTipStep,
} from '../utils/onboardingTips';
import { onboardingRoleLabel } from '../utils/onboardingTips';

interface OnboardingTourOverlayProps {
  isOpen: boolean;
  steps: OnboardingTipStep[];
  roleGroup: OnboardingRoleGroup;
  tourRoleTitle?: string;
  activeHubMode?: OnboardingHubMode;
  activeWorkspace?: TopWorkspace;
  activeTab: OnboardingAppTab;
  onRequestHubMode?: (mode: OnboardingHubMode) => void;
  onRequestWorkspace?: (workspace: TopWorkspace) => void;
  onRequestTab: (tab: OnboardingAppTab) => void;
  onRequestTakeawayTab?: (tab: OnboardingTakeawayTab) => void;
  onOpenUserGuide?: () => void;
  onSkip: () => void;
  onComplete: () => void;
}

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function findFirstVisibleTourElement(targetId: string): HTMLElement | null {
  if (typeof document === 'undefined' || !targetId) return null;
  const nodes = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${targetId}"]`));
  for (const el of nodes) {
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') continue;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return el;
    }
  }
  return null;
}

export const OnboardingTourOverlay: React.FC<OnboardingTourOverlayProps> = ({
  isOpen,
  steps,
  roleGroup,
  tourRoleTitle,
  activeHubMode,
  activeWorkspace,
  activeTab,
  onRequestHubMode,
  onRequestWorkspace,
  onRequestTab,
  onRequestTakeawayTab,
  onOpenUserGuide,
  onSkip,
  onComplete,
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [viewport, setViewport] = useState<{ width: number; height: number }>(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));
  const lastScrolledStepKeyRef = useRef<string>('');

  const currentStep = steps[stepIndex] || null;

  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
      lastScrolledStepKeyRef.current = '';
    } else {
      setTargetRect(null);
    }
  }, [isOpen]);

  // Clamp stepIndex if steps shrink dynamically
  useEffect(() => {
    if (stepIndex >= steps.length && steps.length > 0) {
      setStepIndex(steps.length - 1);
    }
  }, [stepIndex, steps.length]);

  // Switch hubMode, workspace & tab automatically when a step requires a different destination
  useEffect(() => {
    if (!isOpen || !currentStep) return;
    const targetHubMode: OnboardingHubMode = currentStep.requiredHubMode ?? 'workspace';
    if (activeHubMode && activeHubMode !== targetHubMode && onRequestHubMode) {
      onRequestHubMode(targetHubMode);
    }
    if (targetHubMode === 'workspace') {
      if (
        currentStep.requiredWorkspace &&
        activeWorkspace &&
        activeWorkspace !== currentStep.requiredWorkspace &&
        onRequestWorkspace
      ) {
        onRequestWorkspace(currentStep.requiredWorkspace);
      }
      if (
        currentStep.requiredWorkspace === 'takeaway' &&
        currentStep.requiredTakeawayTab &&
        onRequestTakeawayTab
      ) {
        onRequestTakeawayTab(currentStep.requiredTakeawayTab);
      } else if (
        (!currentStep.requiredWorkspace || currentStep.requiredWorkspace === 'opening') &&
        activeTab !== currentStep.requiredTab
      ) {
        onRequestTab(currentStep.requiredTab);
      }
    }
  }, [
    isOpen,
    currentStep,
    activeHubMode,
    activeWorkspace,
    activeTab,
    onRequestHubMode,
    onRequestWorkspace,
    onRequestTab,
    onRequestTakeawayTab,
  ]);

  const measureCurrentTarget = useCallback(
    (shouldScrollIntoView: boolean) => {
      if (!isOpen || !currentStep || typeof window === 'undefined') {
        setTargetRect(null);
        return;
      }

      setViewport({ width: window.innerWidth, height: window.innerHeight });

      const el =
        findFirstVisibleTourElement(currentStep.targetId) ||
        (currentStep.fallbackTargetId ? findFirstVisibleTourElement(currentStep.fallbackTargetId) : null);

      if (!el) {
        setTargetRect(null);
        return;
      }

      const stepKey = `${currentStep.id}|${activeHubMode || ''}|${activeTab}`;
      if (shouldScrollIntoView && lastScrolledStepKeyRef.current !== stepKey) {
        lastScrolledStepKeyRef.current = stepKey;
        const rectBefore = el.getBoundingClientRect();
        const isFullyInView =
          rectBefore.top >= 64 &&
          rectBefore.bottom <= window.innerHeight - 80 &&
          rectBefore.left >= 0 &&
          rectBefore.right <= window.innerWidth;

        if (!isFullyInView) {
          const reducedMotion =
            typeof window.matchMedia === 'function' &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          el.scrollIntoView({
            behavior: reducedMotion ? 'auto' : 'smooth',
            block: 'center',
            inline: 'nearest',
          });
        }
      }

      const rect = el.getBoundingClientRect();
      const pad = 6;
      const top = Math.max(4, rect.top - pad);
      const left = Math.max(4, rect.left - pad);
      const maxWidth = Math.max(32, window.innerWidth - left - 4);
      const maxHeight = Math.max(32, window.innerHeight - top - 4);

      setTargetRect({
        top,
        left,
        width: Math.min(rect.width + pad * 2, maxWidth),
        height: Math.min(rect.height + pad * 2, maxHeight),
      });
    },
    [isOpen, currentStep, activeHubMode, activeTab]
  );

  useLayoutEffect(() => {
    if (!isOpen || !currentStep) return;

    measureCurrentTarget(true);

    // Re-measure after lazy chunks, hub transitions, and scroll animations settle
    const t1 = window.setTimeout(() => measureCurrentTarget(true), 90);
    const t2 = window.setTimeout(() => measureCurrentTarget(false), 320);
    const t3 = window.setTimeout(() => measureCurrentTarget(false), 650);

    const handleReposition = () => measureCurrentTarget(false);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, currentStep, activeHubMode, activeWorkspace, activeTab, measureCurrentTarget]);

  const handleNext = useCallback(() => {
    if (stepIndex >= steps.length - 1) {
      onComplete();
    } else {
      setStepIndex((prev) => prev + 1);
    }
  }, [stepIndex, steps.length, onComplete]);

  const handlePrev = useCallback(() => {
    setStepIndex((prev) => Math.max(0, prev - 1));
  }, []);

  // Keyboard navigation (Escape, Left, Right)
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onSkip();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        handleNext();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        handlePrev();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onSkip, handleNext, handlePrev]);

  const popoverStyle = useMemo((): React.CSSProperties => {
    const isMobile = viewport.width < 640;
    const cardMaxWidth = isMobile ? Math.min(viewport.width - 24, 420) : 384;

    if (!targetRect) {
      return {
        position: 'fixed',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        width: `${cardMaxWidth}px`,
      };
    }

    if (isMobile) {
      const targetInBottomHalf = targetRect.top + targetRect.height / 2 > viewport.height * 0.56;
      if (targetInBottomHalf) {
        return {
          position: 'fixed',
          left: '12px',
          right: '12px',
          bottom: `${Math.max(88, viewport.height - targetRect.top + 14)}px`,
          maxWidth: '420px',
          marginLeft: 'auto',
          marginRight: 'auto',
        };
      }
      return {
        position: 'fixed',
        left: '12px',
        right: '12px',
        bottom: 'max(76px, calc(env(safe-area-inset-bottom) + 72px))',
        maxWidth: '420px',
        marginLeft: 'auto',
        marginRight: 'auto',
      };
    }

    // Desktop / tablet smart placement around spotlight rect
    const margin = 14;
    const estimatedCardHeight = 250;
    const spaceBelow = viewport.height - (targetRect.top + targetRect.height);
    const spaceAbove = targetRect.top;
    const spaceRight = viewport.width - (targetRect.left + targetRect.width);
    const spaceLeft = targetRect.left;

    // Prefer right if spotlight is a tall sidebar item or tall board left-aligned
    if (targetRect.height > viewport.height * 0.45 && spaceRight >= cardMaxWidth + margin * 2) {
      return {
        position: 'fixed',
        top: `${Math.max(16, Math.min(targetRect.top + 16, viewport.height - estimatedCardHeight - 16))}px`,
        left: `${targetRect.left + targetRect.width + margin}px`,
        width: `${cardMaxWidth}px`,
      };
    }

    // If tall element fills most of width/height (like gantt-board), float nicely near top-right/bottom-right inside safe area
    if (spaceBelow < estimatedCardHeight + margin && spaceAbove < estimatedCardHeight + margin && spaceRight < cardMaxWidth + margin && spaceLeft < cardMaxWidth + margin) {
      return {
        position: 'fixed',
        bottom: '24px',
        right: '24px',
        width: `${cardMaxWidth}px`,
      };
    }

    const clampedLeft = Math.max(
      16,
      Math.min(targetRect.left, viewport.width - cardMaxWidth - 16)
    );

    if (spaceBelow >= estimatedCardHeight + margin) {
      return {
        position: 'fixed',
        top: `${targetRect.top + targetRect.height + margin}px`,
        left: `${clampedLeft}px`,
        width: `${cardMaxWidth}px`,
      };
    }

    if (spaceAbove >= estimatedCardHeight + margin) {
      return {
        position: 'fixed',
        bottom: `${viewport.height - targetRect.top + margin}px`,
        left: `${clampedLeft}px`,
        width: `${cardMaxWidth}px`,
      };
    }

    if (spaceRight >= cardMaxWidth + margin) {
      return {
        position: 'fixed',
        top: `${Math.max(16, Math.min(targetRect.top, viewport.height - estimatedCardHeight - 16))}px`,
        left: `${targetRect.left + targetRect.width + margin}px`,
        width: `${cardMaxWidth}px`,
      };
    }

    return {
      position: 'fixed',
      bottom: '24px',
      right: '24px',
      width: `${cardMaxWidth}px`,
    };
  }, [targetRect, viewport]);

  if (!isOpen || !currentStep) return null;

  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;
  const roleTitle = tourRoleTitle || onboardingRoleLabel(roleGroup);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-tour-title"
      className="fixed inset-0 z-[70]"
    >
      {/* Click-blocking backdrop scrim (when no target cutout is matched, paint full scrim) */}
      <div
        onClick={onSkip}
        className={`fixed inset-0 transition-opacity duration-200 ${
          targetRect ? 'bg-transparent' : 'bg-zinc-950/75 backdrop-blur-[1px]'
        }`}
        aria-hidden="true"
      />

      {/* Spotlight Cutout Ring */}
      {targetRect && (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            top: `${targetRect.top}px`,
            left: `${targetRect.left}px`,
            width: `${targetRect.width}px`,
            height: `${targetRect.height}px`,
            boxShadow: '0 0 0 9999px rgba(20, 21, 23, 0.66)',
          }}
          className="rounded-xl ring-2 ring-orange-500 pointer-events-none transition-all duration-200"
        />
      )}

      {/* Guided Tour Popover Card */}
      <div
        style={popoverStyle}
        onClick={(e) => e.stopPropagation()}
        className="z-[72] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-2xl shadow-2xl p-4 sm:p-5 text-zinc-900 dark:text-zinc-100 transition-all duration-200"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-orange-600 text-white flex items-center justify-center shrink-0">
              <Compass className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5 flex-wrap">
                <span className="text-orange-700 dark:text-orange-400 font-semibold">
                  Tips · {roleTitle}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Bước {stepIndex + 1}/{steps.length}
                </span>
              </div>
              <h3
                id="onboarding-tour-title"
                className="text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-100 leading-snug mt-0.5"
              >
                {currentStep.title}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onSkip}
            aria-label="Đóng hướng dẫn"
            title="Đóng hướng dẫn (Esc)"
            className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 w-11 h-11 rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center shrink-0 cursor-pointer touch-manipulation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed mt-3">
          {currentStep.description}
        </p>

        <div className="mt-2.5 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200/80 dark:border-zinc-700/70 text-[11px] sm:text-xs text-zinc-600 dark:text-zinc-300">
          <span className="font-semibold text-orange-700 dark:text-orange-400">Mẹo: </span>
          {currentStep.actionHint}
        </div>

        {/* Step Progress Strip */}
        <div className="mt-3.5 flex items-center gap-1" aria-hidden="true">
          {steps.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStepIndex(idx)}
              aria-label={`Đi tới bước ${idx + 1}: ${s.title}`}
              className={`h-1.5 rounded-sm transition-all cursor-pointer ${
                idx === stepIndex
                  ? 'flex-[2] bg-orange-600'
                  : idx < stepIndex
                  ? 'flex-1 bg-orange-300 dark:bg-orange-700'
                  : 'flex-1 bg-zinc-200 dark:bg-zinc-700'
              }`}
            />
          ))}
        </div>

        {/* Controls */}
        <div className="mt-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onSkip}
              className="min-h-[44px] px-3 rounded-xl text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer touch-manipulation whitespace-nowrap"
            >
              Bỏ qua
            </button>
            {onOpenUserGuide && (
              <button
                type="button"
                onClick={() => {
                  onSkip();
                  onOpenUserGuide();
                }}
                className="min-h-[44px] px-2.5 rounded-xl text-xs font-medium text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-950/40 inline-flex items-center gap-1 cursor-pointer touch-manipulation whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span>Cẩm nang</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={handlePrev}
                className="min-h-[44px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer touch-manipulation whitespace-nowrap"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Quay lại</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleNext}
              className="min-h-[44px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap"
            >
              <span>{isLast ? 'Hoàn tất' : 'Tiếp theo'}</span>
              {isLast ? <Check className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
