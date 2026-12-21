import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';
import {
  TOUR_CHAPTERS,
  computeGuideOffset,
  computeSpotlightRect,
  computeTooltipPosition,
  getOnboardingAssetPaths,
  getTourSteps,
  type ClampedRect,
  type OnboardingGender,
  type OnboardingTourMode,
  type OnboardingTourTabId,
} from '../utils/onboardingTour';

export interface OnboardingTourOverlayProps {
  isOpen: boolean;
  mode?: OnboardingTourMode;
  gender: OnboardingGender;
  activeTab: OnboardingTourTabId;
  hapticsEnabled: boolean;
  onNavigateTab: (tab: OnboardingTourTabId) => void;
  onFinish: (reason?: 'completed' | 'skipped') => void;
}

interface MorphRect extends ClampedRect {
  rx: number;
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function isInsideFixedContainer(el: HTMLElement): boolean {
  let curr: HTMLElement | null = el;
  while (curr && curr !== document.body && curr !== document.documentElement) {
    if (getComputedStyle(curr).position === 'fixed') return true;
    curr = curr.parentElement;
  }
  return false;
}

function scrollPageToTop(): void {
  try {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  } catch {
    window.scrollTo(0, 0);
  }
}

export const OnboardingTourOverlay: React.FC<OnboardingTourOverlayProps> = ({
  isOpen,
  mode = 'full',
  gender,
  activeTab,
  hapticsEnabled,
  onNavigateTab,
  onFinish,
}) => {
  const steps = useMemo(() => getTourSteps(mode), [mode]);
  const [stepIdx, setStepIdx] = useState(0);
  const [targetRect, setTargetRect] = useState<ClampedRect | null>(null);
  const [displayRect, setDisplayRect] = useState<MorphRect | null>(null);
  const displayRectRef = useRef<MorphRect | null>(null);
  const morphRafRef = useRef<number>(0);

  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 390,
    h: typeof window !== 'undefined' ? window.innerHeight : 844,
  }));
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [cardHeight, setCardHeight] = useState(192);
  const lastScrolledStepRef = useRef<string>('');
  const maskId = useId().replace(/:/g, '');

  const safeIdx = Math.min(stepIdx, Math.max(0, steps.length - 1));
  const step = steps[safeIdx];
  const isFirst = safeIdx <= 0;
  const isLast = safeIdx >= steps.length - 1;
  const avatarSrc = useMemo(() => getOnboardingAssetPaths(gender).colorUrl, [gender]);

  const activeChapterIdx = TOUR_CHAPTERS.findIndex((c) => c.id === step.chapterId);

  useEffect(() => {
    setAvatarFailed(false);
  }, [avatarSrc]);

  useEffect(() => {
    if (!isOpen) {
      setStepIdx(0);
      setTargetRect(null);
      setDisplayRect(null);
      displayRectRef.current = null;
      lastScrolledStepRef.current = '';
      return;
    }
    setStepIdx(0);
    lastScrolledStepRef.current = '';
    const mq =
      typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    if (mq) {
      const sync = () => setReducedMotion(mq.matches);
      sync();
      mq.addEventListener?.('change', sync);
      return () => mq.removeEventListener?.('change', sync);
    }
    return undefined;
  }, [isOpen, mode]);

  // Auto-switch active tab when the step targets a different tab
  useEffect(() => {
    if (!isOpen) return;
    if (activeTab !== step.tab) {
      onNavigateTab(step.tab);
    }
  }, [isOpen, step.tab, activeTab, onNavigateTab]);

  const findAnchor = useCallback((): { el: HTMLElement; isPrimary: boolean } | null => {
    if (typeof document === 'undefined') return null;
    const primary = document.querySelector(step.selector) as HTMLElement | null;
    if (primary) return { el: primary, isPrimary: true };
    if (step.fallbackSelector) {
      const fb = document.querySelector(step.fallbackSelector) as HTMLElement | null;
      if (fb) return { el: fb, isPrimary: false };
    }
    return null;
  }, [step.selector, step.fallbackSelector]);

  const measureTarget = useCallback(
    (shouldScroll: boolean) => {
      if (typeof window === 'undefined' || typeof document === 'undefined') return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setViewport((prev) => (prev.w === vw && prev.h === vh ? prev : { w: vw, h: vh }));

      const found = findAnchor();
      if (!found) {
        setTargetRect((prev) => (prev === null ? prev : null));
        return;
      }

      const { el, isPrimary } = found;
      if (shouldScroll && isPrimary && lastScrolledStepRef.current !== step.id) {
        if (!isInsideFixedContainer(el)) {
          const isTopHeaderAnchor =
            step.id === 'coop' ||
            step.id === 'settings' ||
            step.id === 'kitchen-hero' ||
            step.id === 'analytics-body3d' ||
            step.id === 'workout';
          const raw = el.getBoundingClientRect();
          if (isTopHeaderAnchor) {
            if (window.scrollY > 4 || raw.top < 0 || raw.top > vh * 0.45) {
              scrollPageToTop();
            }
          } else if (raw.top < 84 || raw.bottom > vh - 120) {
            try {
              el.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior });
            } catch {
              el.scrollIntoView({ block: 'center' });
            }
          }
        }
        lastScrolledStepRef.current = step.id;
      }

      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        setTargetRect((prev) => (prev === null ? prev : null));
        return;
      }

      const next = computeSpotlightRect(rect, vw, vh, step.padding ?? 6);
      setTargetRect((prev) =>
        prev &&
        Math.abs(prev.x - next.x) < 0.5 &&
        Math.abs(prev.y - next.y) < 0.5 &&
        Math.abs(prev.width - next.width) < 0.5 &&
        Math.abs(prev.height - next.height) < 0.5
          ? prev
          : next
      );
    },
    [findAnchor, step.id, step.padding]
  );

  // Stabilize coordinates after tab switch using rAF + ResizeObserver + short fallback timers
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const run = (scroll = false) => {
      if (!cancelled) measureTarget(scroll);
    };
    const raf1 = requestAnimationFrame(() => run(true));
    const t1 = window.setTimeout(() => run(true), 120);
    const t2 = window.setTimeout(() => run(false), 300);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => run(true));
      const found = findAnchor();
      if (found) ro.observe(found.el);
      if (document.body) ro.observe(document.body);
    }

    const onResizeOrScroll = () => run(false);
    window.addEventListener('resize', onResizeOrScroll, { passive: true });
    window.addEventListener('scroll', onResizeOrScroll, { passive: true, capture: true });

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf1);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      ro?.disconnect();
      window.removeEventListener('resize', onResizeOrScroll);
      window.removeEventListener('scroll', onResizeOrScroll, true);
    };
  }, [isOpen, safeIdx, activeTab, findAnchor, measureTarget]);

  // Smooth SVG mask spotlight morph via lightweight rAF-lerp (zero transition-all, zero backdrop-blur)
  const targetRadius = step.radius ?? 18;
  useEffect(() => {
    if (morphRafRef.current) {
      cancelAnimationFrame(morphRafRef.current);
      morphRafRef.current = 0;
    }

    if (!targetRect) {
      displayRectRef.current = null;
      setDisplayRect(null);
      return;
    }

    const clampedTargetRx = Math.min(targetRadius, targetRect.height / 2, targetRect.width / 2);
    const goal: MorphRect = {
      x: targetRect.x,
      y: targetRect.y,
      width: targetRect.width,
      height: targetRect.height,
      rx: clampedTargetRx,
    };

    const start = displayRectRef.current;
    if (!start || reducedMotion) {
      displayRectRef.current = goal;
      setDisplayRect(goal);
      return;
    }

    if (
      Math.abs(start.x - goal.x) < 0.5 &&
      Math.abs(start.y - goal.y) < 0.5 &&
      Math.abs(start.width - goal.width) < 0.5 &&
      Math.abs(start.height - goal.height) < 0.5 &&
      Math.abs(start.rx - goal.rx) < 0.5
    ) {
      return;
    }

    const durationMs = 240;
    const t0 = performance.now();

    const animate = (now: number) => {
      const elapsed = now - t0;
      const raw = Math.min(1, elapsed / durationMs);
      // Cubic ease-out matching --ic-ease-spring feeling
      const eased = 1 - Math.pow(1 - raw, 3);
      const next: MorphRect = {
        x: lerpNum(start.x, goal.x, eased),
        y: lerpNum(start.y, goal.y, eased),
        width: lerpNum(start.width, goal.width, eased),
        height: lerpNum(start.height, goal.height, eased),
        rx: lerpNum(start.rx, goal.rx, eased),
      };
      displayRectRef.current = next;
      setDisplayRect(next);
      if (raw < 1) {
        morphRafRef.current = requestAnimationFrame(animate);
      } else {
        morphRafRef.current = 0;
      }
    };

    morphRafRef.current = requestAnimationFrame(animate);
    return () => {
      if (morphRafRef.current) {
        cancelAnimationFrame(morphRafRef.current);
        morphRafRef.current = 0;
      }
    };
  }, [targetRect, targetRadius, reducedMotion]);

  useEffect(() => {
    if (!isOpen || !cardRef.current) return;
    const h = cardRef.current.offsetHeight;
    if (h > 0 && Math.abs(h - cardHeight) > 4) {
      setCardHeight(h);
    }
  }, [isOpen, safeIdx, cardHeight]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onFinish('skipped');
      } else if (e.key === 'ArrowRight') {
        if (isLast) onFinish('completed');
        else setStepIdx((i) => Math.min(steps.length - 1, i + 1));
      } else if (e.key === 'Enter') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT') return;
        if (isLast) onFinish('completed');
        else setStepIdx((i) => Math.min(steps.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft' && !isFirst) {
        setStepIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isFirst, isLast, steps.length, onFinish]);

  if (!isOpen) return null;

  const safeTop = viewport.w <= 480 ? 59 : 16;
  const safeBottom = viewport.w <= 480 ? 34 : 20;
  const tooltipPos = computeTooltipPosition(
    targetRect,
    viewport.w,
    viewport.h,
    cardHeight,
    safeTop,
    safeBottom
  );
  const guideOffset = reducedMotion
    ? { x: 0, y: 0 }
    : computeGuideOffset(targetRect, tooltipPos, cardHeight);

  const cardTransition = reducedMotion
    ? 'none'
    : 'transform 260ms cubic-bezier(0.22,1,0.36,1), opacity 200ms ease';

  return (
    <div
      className="fixed inset-0 z-[120]"
      role="dialog"
      aria-modal="true"
      aria-label={`Инструктаж IRON CORE: ${step.chapterLabel}, шаг ${safeIdx + 1} из ${steps.length}`}
      data-tour-overlay="true"
      data-tour-mode={mode}
      data-tour-step={step.id}
    >
      {/* SVG mask spotlight cutout — strictly zero backdrop-blur */}
      <svg
        className="absolute inset-0 w-full h-full pointer-events-auto"
        width={viewport.w}
        height={viewport.h}
        viewBox={`0 0 ${viewport.w} ${viewport.h}`}
        aria-hidden="true"
      >
        <defs>
          <mask id={`ic-spot-${maskId}`}>
            <rect x="0" y="0" width={viewport.w} height={viewport.h} fill="white" />
            {displayRect && (
              <rect
                x={displayRect.x}
                y={displayRect.y}
                width={displayRect.width}
                height={displayRect.height}
                rx={displayRect.rx}
                ry={displayRect.rx}
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width={viewport.w}
          height={viewport.h}
          fill="rgba(0, 0, 0, 0.78)"
          mask={`url(#ic-spot-${maskId})`}
        />
        {displayRect && (
          <rect
            x={displayRect.x}
            y={displayRect.y}
            width={displayRect.width}
            height={displayRect.height}
            rx={displayRect.rx}
            ry={displayRect.rx}
            fill="none"
            stroke="rgba(207, 232, 255, 0.78)"
            strokeWidth="1.5"
          />
        )}
      </svg>

      {/* Positioned compact tooltip card */}
      <div
        ref={cardRef}
        className="absolute rounded-[22px] border border-white/15 bg-[#0e1116] text-white p-4 shadow-[0_18px_48px_rgba(0,0,0,0.65)] pointer-events-auto"
        style={{
          left: 0,
          top: 0,
          width: `${tooltipPos.width}px`,
          transform: `translate3d(${tooltipPos.left}px, ${tooltipPos.top}px, 0)`,
          transition: cardTransition,
        }}
      >
        {/* Chapter progress strip */}
        <div className="grid grid-cols-4 gap-1 mb-3" aria-hidden="true">
          {TOUR_CHAPTERS.map((chapter, cIdx) => {
            const chapterSteps = steps.filter((s) => s.chapterId === chapter.id);
            const chapterDone =
              cIdx < activeChapterIdx ||
              (cIdx === activeChapterIdx &&
                chapterSteps.length > 0 &&
                step.id === chapterSteps[chapterSteps.length - 1]?.id);
            const isCurrent = cIdx === activeChapterIdx;
            return (
              <span
                key={chapter.id}
                className={`h-0.5 rounded-full transition-colors duration-200 ${
                  chapterDone
                    ? 'bg-[#cfe8ff]'
                    : isCurrent
                    ? 'bg-[#cfe8ff]/60'
                    : 'bg-white/15'
                }`}
              />
            );
          })}
        </div>

        <div className="flex items-start gap-3">
          {/* Living 2D circular bust guide — zero WebGL, subtle translate3d toward target */}
          <div
            className="w-11 h-11 rounded-full shrink-0 overflow-hidden border border-[#cfe8ff]/35 bg-[#151a22] flex items-center justify-center"
            style={{
              transform: `translate3d(${guideOffset.x}px, ${guideOffset.y}px, 0)`,
              transition: reducedMotion ? 'none' : 'transform 260ms cubic-bezier(0.22,1,0.36,1)',
            }}
          >
            {!avatarFailed ? (
              <img
                src={avatarSrc}
                alt=""
                onError={() => setAvatarFailed(true)}
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="#cfe8ff"
                strokeWidth="1.5"
                className="w-6 h-6 opacity-80"
                aria-hidden="true"
              >
                <circle cx="12" cy="8.5" r="3.5" />
                <path d="M5 20c1.2-3.5 3.7-5.5 7-5.5s5.8 2 7 5.5" strokeLinecap="round" />
              </svg>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#cfe8ff] truncate">
                {step.chapterLabel} — {safeIdx + 1}/{steps.length}
              </span>
              <button
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', hapticsEnabled);
                  onFinish('skipped');
                }}
                className="shrink-0 text-[11px] font-medium text-white/65 hover:text-white transition-colors"
              >
                Пропустить
              </button>
            </div>

            <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-white leading-snug">
              {step.title}
            </h3>
            <p className="text-xs text-white/75 leading-relaxed mt-1">
              {step.body}
            </p>
          </div>
        </div>

        <div className="mt-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 min-w-0" aria-hidden="true">
            {steps.map((s, idx) => (
              <span
                key={s.id}
                className={`h-1 rounded-full transition-colors duration-200 ${
                  idx === safeIdx
                    ? 'w-4 bg-[#cfe8ff]'
                    : idx < safeIdx
                    ? 'w-1.5 bg-[#cfe8ff]/45'
                    : 'w-1.5 bg-white/15'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isFirst && (
              <button
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', hapticsEnabled);
                  setStepIdx((i) => Math.max(0, i - 1));
                }}
                className="px-3 py-2 rounded-xl border border-white/15 bg-white/5 text-white/85 text-xs font-medium active:scale-[0.97] transition-transform"
              >
                Назад
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic(isLast ? 'medium' : 'light', hapticsEnabled);
                if (isLast) {
                  onFinish('completed');
                } else {
                  setStepIdx((i) => Math.min(steps.length - 1, i + 1));
                }
              }}
              className="px-4 py-2 rounded-xl bg-white text-[#0b0d11] text-xs font-semibold active:scale-[0.97] transition-transform"
            >
              {isLast ? 'Готово' : 'Далее'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
