import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';
import {
  TOUR_STEPS,
  computeSpotlightRect,
  computeTooltipPosition,
  getOnboardingAssetPaths,
  type ClampedRect,
  type OnboardingGender,
  type OnboardingTourTabId,
} from '../utils/onboardingTour';

export interface OnboardingTourOverlayProps {
  isOpen: boolean;
  gender: OnboardingGender;
  activeTab: OnboardingTourTabId;
  hapticsEnabled: boolean;
  onNavigateTab: (tab: OnboardingTourTabId) => void;
  onFinish: () => void;
}

export const OnboardingTourOverlay: React.FC<OnboardingTourOverlayProps> = ({
  isOpen,
  gender,
  activeTab,
  hapticsEnabled,
  onNavigateTab,
  onFinish,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [targetRect, setTargetRect] = useState<ClampedRect | null>(null);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 390,
    h: typeof window !== 'undefined' ? window.innerHeight : 844,
  }));
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [cardHeight, setCardHeight] = useState(176);
  const maskId = useId().replace(/:/g, '');

  const step = TOUR_STEPS[Math.min(stepIdx, TOUR_STEPS.length - 1)];
  const isLast = stepIdx >= TOUR_STEPS.length - 1;
  const avatarSrc = useMemo(() => getOnboardingAssetPaths(gender).colorUrl, [gender]);

  useEffect(() => {
    setAvatarFailed(false);
  }, [avatarSrc]);

  useEffect(() => {
    if (!isOpen) {
      setStepIdx(0);
      return;
    }
    const mq = typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    if (mq) {
      const sync = () => setReducedMotion(mq.matches);
      sync();
      mq.addEventListener?.('change', sync);
      return () => mq.removeEventListener?.('change', sync);
    }
    return undefined;
  }, [isOpen]);

  // Switch active tab when the step targets a different tab
  useEffect(() => {
    if (!isOpen) return;
    if (activeTab !== step.tab) {
      onNavigateTab(step.tab);
    }
  }, [isOpen, step.tab, activeTab, onNavigateTab]);

  const measureTarget = useCallback(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    setViewport((prev) => (prev.w === vw && prev.h === vh ? prev : { w: vw, h: vh }));

    const primary = document.querySelector(step.selector) as HTMLElement | null;
    const fallback =
      !primary && step.fallbackSelector
        ? (document.querySelector(step.fallbackSelector) as HTMLElement | null)
        : null;
    const el = primary || fallback;

    if (!el) {
      setTargetRect(null);
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      setTargetRect(null);
      return;
    }

    setTargetRect(computeSpotlightRect(rect, vw, vh, step.padding ?? 6));
  }, [step.selector, step.fallbackSelector, step.padding]);

  // Re-measure target after tab changes, layout settles, scrolls, or resizes
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const run = () => {
      if (!cancelled) measureTarget();
    };
    const raf = requestAnimationFrame(run);
    const t1 = window.setTimeout(run, 120);
    const t2 = window.setTimeout(run, 320);

    window.addEventListener('resize', run, { passive: true });
    window.addEventListener('scroll', run, { passive: true, capture: true });

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('resize', run);
      window.removeEventListener('scroll', run, true);
    };
  }, [isOpen, stepIdx, activeTab, measureTarget]);

  useEffect(() => {
    if (!isOpen || !cardRef.current) return;
    const h = cardRef.current.offsetHeight;
    if (h > 0 && Math.abs(h - cardHeight) > 4) {
      setCardHeight(h);
    }
  }, [isOpen, stepIdx, cardHeight]);

  // ESC skips cleanly on desktop
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onFinish();
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        if (isLast) onFinish();
        else setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isLast, onFinish]);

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
  const cutoutRadius = step.radius ?? 18;
  const transitionStyle = reducedMotion
    ? 'none'
    : 'transform 260ms cubic-bezier(0.22,1,0.36,1), opacity 200ms ease';

  return (
    <div
      className="fixed inset-0 z-[120]"
      role="dialog"
      aria-modal="true"
      aria-label={`Инструктаж IRON CORE: шаг ${stepIdx + 1} из ${TOUR_STEPS.length}`}
      data-tour-overlay="true"
    >
      {/* SVG mask spotlight cutout — zero backdrop-blur */}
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
            {targetRect && (
              <rect
                x={targetRect.x}
                y={targetRect.y}
                width={targetRect.width}
                height={targetRect.height}
                rx={Math.min(cutoutRadius, targetRect.height / 2, targetRect.width / 2)}
                ry={Math.min(cutoutRadius, targetRect.height / 2, targetRect.width / 2)}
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
        {targetRect && (
          <rect
            x={targetRect.x}
            y={targetRect.y}
            width={targetRect.width}
            height={targetRect.height}
            rx={Math.min(cutoutRadius, targetRect.height / 2, targetRect.width / 2)}
            ry={Math.min(cutoutRadius, targetRect.height / 2, targetRect.width / 2)}
            fill="none"
            stroke="rgba(207, 232, 255, 0.72)"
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
          transition: transitionStyle,
        }}
      >
        <div className="flex items-start gap-3">
          {/* 2D circular bust avatar — zero WebGL */}
          <div className="w-11 h-11 rounded-full shrink-0 overflow-hidden border border-[#cfe8ff]/35 bg-[#151a22] flex items-center justify-center">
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
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#cfe8ff]">
                Инструктаж · {stepIdx + 1}/{TOUR_STEPS.length}
              </span>
              <button
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', hapticsEnabled);
                  onFinish();
                }}
                className="text-[11px] font-medium text-white/60 hover:text-white transition-colors"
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

        <div className="mt-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {TOUR_STEPS.map((s, idx) => (
              <span
                key={s.id}
                className={`h-1 rounded-full transition-colors ${
                  idx === stepIdx
                    ? 'w-5 bg-[#cfe8ff]'
                    : idx < stepIdx
                    ? 'w-2 bg-[#cfe8ff]/45'
                    : 'w-2 bg-white/15'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic(isLast ? 'medium' : 'light', hapticsEnabled);
              if (isLast) {
                onFinish();
              } else {
                setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1));
              }
            }}
            className="px-4 py-2 rounded-xl bg-white text-[#0b0d11] text-xs font-semibold active:scale-[0.97] transition-transform"
          >
            {isLast ? 'Готово' : 'Далее'}
          </button>
        </div>
      </div>
    </div>
  );
};
