import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';

export interface FloatingDockTab<T extends string = string> {
  id: T;
  label: string;
  icon: React.ReactNode;
}

interface FloatingTabDockProps<T extends string = string> {
  tabs: FloatingDockTab<T>[];
  activeTab: T;
  onSelectTab: (nextTab: T, dir: 'left' | 'right') => void;
  hapticsEnabled: boolean;
  soundEnabled: boolean;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function FloatingTabDock<T extends string = string>({
  tabs,
  activeTab,
  onSelectTab,
  hapticsEnabled,
}: FloatingTabDockProps<T>) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const sliderRef = useRef<HTMLDivElement | null>(null);
  const capsuleRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const startXRef = useRef<number>(0);
  const movedRef = useRef<boolean>(false);
  const isDraggingRef = useRef<boolean>(false);
  const dragPctRef = useRef<number | null>(null);
  const dragRafRef = useRef<number | null>(null);
  const suppressClickUntilRef = useRef<number>(0);
  const lastPreviewIdxRef = useRef<number>(-1);
  const prevActiveTabRef = useRef<T>(activeTab);
  const popSeqRef = useRef<number>(0);

  if (prevActiveTabRef.current !== activeTab) {
    prevActiveTabRef.current = activeTab;
    popSeqRef.current += 1;
  }

  const count = Math.max(1, tabs.length);
  const activeIdx = Math.max(
    0,
    tabs.findIndex((t) => t.id === activeTab)
  );

  const setCapsuleDraggingVisual = (dragging: boolean) => {
    const capsule = capsuleRef.current;
    if (!capsule) return;
    capsule.classList.toggle('ic-dock-pill-dragging', dragging);
    capsule.classList.toggle('scale-[1.045]', dragging);
    capsule.classList.toggle('scale-100', !dragging);
  };

  const applySliderPosition = (pct: number, immediate: boolean) => {
    const slider = sliderRef.current;
    if (!slider) return;
    const reduced = prefersReducedMotion();
    slider.style.transition =
      immediate || reduced
        ? 'none'
        : 'transform var(--ic-dur-sheet, 340ms) var(--ic-ease-spring, cubic-bezier(0.22, 1, 0.36, 1))';
    slider.style.willChange = immediate ? 'transform' : '';
    slider.style.transform = `translate3d(${pct.toFixed(2)}%, 0, 0)`;
  };

  // Keep slider aligned with activeIdx whenever not actively dragging.
  // Transform is owned by the DOM (not the style prop) so re-renders mid-drag never snap it back.
  const sliderMountedRef = useRef<boolean>(false);
  useLayoutEffect(() => {
    if (isDraggingRef.current) return;
    applySliderPosition(activeIdx * 100, !sliderMountedRef.current);
    sliderMountedRef.current = true;
  }, [activeIdx, count]);

  useEffect(() => {
    return () => {
      if (dragRafRef.current !== null) {
        cancelAnimationFrame(dragRafRef.current);
        dragRafRef.current = null;
      }
    };
  }, []);

  const selectByIndex = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(count - 1, nextIdx));
    const nextTab = tabs[clamped];
    if (!nextTab || nextTab.id === activeTab) return;
    const dir: 'left' | 'right' = clamped > activeIdx ? 'right' : 'left';
    NativeiOSBridge.haptic('light', hapticsEnabled);
    onSelectTab(nextTab.id, dir);
  };

  const computeDragPosition = (clientX: number) => {
    const track = trackRef.current;
    if (!track) return null;
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const slotW = rect.width / count;
    const rawSlot = (clientX - rect.left) / slotW - 0.5;
    const maxSlot = count - 1;
    let elasticSlot = rawSlot;
    if (rawSlot < 0) {
      elasticSlot = rawSlot * 0.24;
    } else if (rawSlot > maxSlot) {
      elasticSlot = maxSlot + (rawSlot - maxSlot) * 0.24;
    }
    const snappedIdx = Math.max(0, Math.min(maxSlot, Math.floor((clientX - rect.left) / slotW)));
    return { elasticPct: elasticSlot * 100, snappedIdx };
  };

  const flushDragFrame = () => {
    dragRafRef.current = null;
    if (!isDraggingRef.current || dragPctRef.current === null) return;
    applySliderPosition(dragPctRef.current, true);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    pointerIdRef.current = e.pointerId;
    startXRef.current = e.clientX;
    movedRef.current = false;
    lastPreviewIdxRef.current = activeIdx;
    // IMPORTANT: Do NOT call setPointerCapture on pointerdown — capturing on the parent
    // swallows click events from child <button> elements. Capture only once dragging starts.
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    const dx = Math.abs(e.clientX - startXRef.current);
    if (!movedRef.current && dx > 8) {
      movedRef.current = true;
      isDraggingRef.current = true;
      setCapsuleDraggingVisual(true);
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {}
    }
    if (!movedRef.current) return;

    const pos = computeDragPosition(e.clientX);
    if (!pos) return;
    dragPctRef.current = pos.elasticPct;
    if (dragRafRef.current === null) {
      dragRafRef.current = requestAnimationFrame(flushDragFrame);
    }

    if (pos.snappedIdx !== lastPreviewIdxRef.current) {
      lastPreviewIdxRef.current = pos.snappedIdx;
      selectByIndex(pos.snappedIdx);
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}

    if (dragRafRef.current !== null) {
      cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = null;
    }

    const wasDragging = movedRef.current;
    pointerIdRef.current = null;
    movedRef.current = false;
    isDraggingRef.current = false;
    dragPctRef.current = null;
    setCapsuleDraggingVisual(false);

    if (wasDragging) {
      suppressClickUntilRef.current = performance.now() + 120;
      const pos = computeDragPosition(e.clientX);
      if (pos) {
        selectByIndex(pos.snappedIdx);
        applySliderPosition(pos.snappedIdx * 100, false);
        return;
      }
    }
    applySliderPosition(activeIdx * 100, false);
  };

  return (
    <div className="ic-vt-chrome-dock fixed bottom-[calc(0.85rem+var(--sab))] left-0 right-0 px-4 z-50 pointer-events-none flex justify-center">
      <nav
        aria-label="Основная навигация"
        className="pointer-events-auto luma-floating-nav relative rounded-full p-[5px] w-full max-w-[276px] touch-none select-none"
      >
        <div
          ref={trackRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
          className="relative grid"
        >
          {/* Interactive 1:1 iOS 18 Draggable Tonal Capsule (zero re-render rAF drag) */}
          <div
            ref={sliderRef}
            aria-hidden="true"
            style={{ width: `${100 / count}%` }}
            className="liquid-nav-slider absolute inset-y-0 left-0 pointer-events-none"
          >
            <div
              ref={capsuleRef}
              className="liquid-nav-capsule w-full h-full rounded-full transition-transform duration-200 scale-100"
            />
          </div>

          {tabs.map((tab, idx) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-tour={`tab-${tab.id}`}
                onClick={() => {
                  if (performance.now() < suppressClickUntilRef.current) return;
                  selectByIndex(idx);
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`ic-press-sm relative z-10 py-2 px-1 rounded-full flex flex-col items-center justify-center gap-1 focus:outline-none cursor-pointer ${
                  isActive ? 'luma-nav-active' : 'luma-nav-idle'
                }`}
              >
                <span
                  key={isActive && popSeqRef.current > 0 ? `${tab.id}-${popSeqRef.current}` : tab.id}
                  className={`flex items-center justify-center ${
                    isActive && popSeqRef.current > 0 ? 'liquid-tab-icon-active' : ''
                  }`}
                >
                  {tab.icon}
                </span>
                <span className="text-[10px] leading-none font-medium tracking-[-0.01em]">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
