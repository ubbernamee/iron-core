import React, { useRef, useState } from 'react';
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

export function FloatingTabDock<T extends string = string>({
  tabs,
  activeTab,
  onSelectTab,
  hapticsEnabled,
  soundEnabled,
}: FloatingTabDockProps<T>) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const startXRef = useRef<number>(0);
  const movedRef = useRef<boolean>(false);
  const suppressClickUntilRef = useRef<number>(0);
  const lastPreviewIdxRef = useRef<number>(-1);

  const [isDragging, setIsDragging] = useState(false);
  const [dragPct, setDragPct] = useState<number | null>(null);

  const count = Math.max(1, tabs.length);
  const activeIdx = Math.max(
    0,
    tabs.findIndex((t) => t.id === activeTab)
  );

  const selectByIndex = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(count - 1, nextIdx));
    const nextTab = tabs[clamped];
    if (!nextTab || nextTab.id === activeTab) return;
    const dir: 'left' | 'right' = clamped > activeIdx ? 'right' : 'left';
    NativeiOSBridge.haptic('light', hapticsEnabled);
    NativeiOSBridge.playTick(soundEnabled);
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
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {}
    }
    if (!movedRef.current) return;

    const pos = computeDragPosition(e.clientX);
    if (!pos) return;
    setDragPct(pos.elasticPct);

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

    const wasDragging = movedRef.current;
    pointerIdRef.current = null;
    movedRef.current = false;

    if (wasDragging) {
      suppressClickUntilRef.current = performance.now() + 120;
      const pos = computeDragPosition(e.clientX);
      if (pos) {
        selectByIndex(pos.snappedIdx);
      }
    }
    setIsDragging(false);
    setDragPct(null);
  };

  const sliderTranslatePct = dragPct !== null ? dragPct : activeIdx * 100;

  return (
    <div className="fixed bottom-[calc(0.85rem+env(safe-area-inset-bottom))] left-0 right-0 px-4 z-50 pointer-events-none flex justify-center">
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
          className="relative grid grid-cols-3"
        >
          {/* Interactive 1:1 iOS 18 Draggable Tonal Capsule */}
          <div
            aria-hidden="true"
            style={{
              width: `${100 / count}%`,
              transform: `translate3d(${sliderTranslatePct}%, 0, 0)`,
              transition: isDragging
                ? 'none'
                : 'transform 0.36s cubic-bezier(0.22, 1, 0.36, 1)',
            }}
            className="absolute inset-y-0 left-0 pointer-events-none will-change-transform"
          >
            <div
              className={`liquid-nav-capsule w-full h-full rounded-full transition-transform duration-200 ${
                isDragging ? 'scale-[1.045] ic-dock-pill-dragging' : 'scale-100'
              }`}
            />
          </div>

          {tabs.map((tab, idx) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (performance.now() < suppressClickUntilRef.current) return;
                  selectByIndex(idx);
                }}
                className={`relative z-10 py-2 px-1 rounded-full flex flex-col items-center justify-center gap-1 transition-colors duration-200 active:scale-95 focus:outline-none cursor-pointer ${
                  isActive ? 'luma-nav-active' : 'luma-nav-idle'
                }`}
              >
                <span
                  className={`flex items-center justify-center transition-transform duration-200 ${
                    isActive ? 'scale-[1.04]' : 'scale-100'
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
