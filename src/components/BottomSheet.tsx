import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { NativeiOSBridge } from '../engine/iosBridge';
import { setSheetStageDrag, setSheetStageOpen } from '../utils/sheetStageBridge';
import { CloseIcon } from './Icons';

let openBottomSheetCount = 0;

interface BottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onDragProgress?: (ratio: number) => void;
  title: string;
  subtitle?: string;
  hapticsEnabled: boolean;
  children: React.ReactNode;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  isOpen,
  onClose,
  onDragProgress,
  title,
  subtitle,
  hapticsEnabled,
  children,
}) => {
  const [entered, setEntered] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [exitDurMs, setExitDurMs] = useState(340);

  const startYRef = useRef<number | null>(null);
  const lastYRef = useRef<number>(0);
  const lastTsRef = useRef<number>(0);
  const velocityYRef = useRef<number>(0);
  const dragYRef = useRef<number>(0);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (isOpen) {
      setDragY(0);
      dragYRef.current = 0;
      setIsDragging(false);
      setExitDurMs(340);
      setSheetStageOpen(true);
      onDragProgress?.(0);
      openBottomSheetCount += 1;
      document.body.style.overflow = 'hidden';
      const raf = requestAnimationFrame(() => setEntered(true));
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') onCloseRef.current();
      };
      window.addEventListener('keydown', onKeyDown);
      return () => {
        cancelAnimationFrame(raf);
        window.removeEventListener('keydown', onKeyDown);
        openBottomSheetCount = Math.max(0, openBottomSheetCount - 1);
        if (openBottomSheetCount === 0) {
          document.body.style.overflow = '';
          setSheetStageOpen(false);
        }
      };
    } else {
      setEntered(false);
      setDragY(0);
      dragYRef.current = 0;
      setIsDragging(false);
      if (openBottomSheetCount === 0) {
        document.body.style.overflow = '';
        setSheetStageOpen(false);
      }
      onDragProgress?.(1);
    }
  }, [isOpen]);

  const beginDrag = (clientY: number) => {
    startYRef.current = clientY;
    lastYRef.current = clientY;
    lastTsRef.current = performance.now();
    velocityYRef.current = 0;
    dragYRef.current = 0;
    setIsDragging(true);
  };

  const moveDrag = (clientY: number) => {
    if (startYRef.current === null) return;
    const now = performance.now();
    const dt = Math.max(1, now - lastTsRef.current);
    const instantV = (clientY - lastYRef.current) / dt;
    velocityYRef.current = velocityYRef.current * 0.55 + instantV * 0.45;
    lastYRef.current = clientY;
    lastTsRef.current = now;

    const rawDelta = clientY - startYRef.current;
    const delta = rawDelta < 0 ? -Math.min(28, Math.pow(-rawDelta, 0.72) * 0.5) : rawDelta;
    dragYRef.current = delta;
    setDragY(delta);
    const ratio = Math.min(1, Math.max(0, delta) / 260);
    setSheetStageDrag(ratio, true);
    onDragProgress?.(ratio);
  };

  const endDrag = () => {
    if (startYRef.current === null) return;
    setIsDragging(false);
    const dy = dragYRef.current;
    const vy = velocityYRef.current;

    const isFlickDismiss = dy >= 28 && vy >= 0.52;
    if (dy > 95 || isFlickDismiss) {
      const dynamicMs = Math.max(170, Math.min(340, Math.round(330 - Math.max(0, vy) * 110)));
      setExitDurMs(dynamicMs);
      NativeiOSBridge.haptic('light', hapticsEnabled);
      onCloseRef.current();
    } else {
      dragYRef.current = 0;
      setDragY(0);
      setSheetStageDrag(0, false);
      onDragProgress?.(0);
    }
    startYRef.current = null;
    velocityYRef.current = 0;
  };

  // Track mouse drags across the full viewport so leaving the header bar never leaves the sheet stuck
  useEffect(() => {
    if (!isDragging) return;
    const onWinMove = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') moveDrag(e.clientY);
    };
    const onWinUp = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') endDrag();
    };
    window.addEventListener('pointermove', onWinMove);
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinUp);
    return () => {
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', onWinUp);
      window.removeEventListener('pointercancel', onWinUp);
    };
  }, [isDragging]);

  if (!isOpen) return null;

  const isInteractiveTarget = (target: EventTarget | null): boolean =>
    Boolean(target instanceof HTMLElement && target.closest('button, a, input, select, textarea'));

  const clampedDown = Math.max(0, dragY);
  const backdropOpacity = entered ? Math.max(0, 0.78 * (1 - clampedDown / 340)) : 0;
  const contentOpacity = entered ? Math.max(0.55, 1 - clampedDown / 520) : 0;
  const sheetTransform = !entered ? 'translate3d(0, 100%, 0)' : `translate3d(0, ${dragY}px, 0)`;

  const sheetNode = (
    <div
      onClick={() => {
        NativeiOSBridge.haptic('light', hapticsEnabled);
        onClose();
      }}
      style={{
        backgroundColor: `rgba(2, 4, 9, ${backdropOpacity})`,
        transition: isDragging ? 'none' : `background-color ${exitDurMs}ms var(--spring-ios)`,
      }}
      className="fixed inset-0 backdrop-blur-md z-[80] flex items-end sm:items-center justify-center touch-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          transform: sheetTransform,
          transition: isDragging ? 'none' : `transform ${exitDurMs}ms var(--spring-ios)`,
          background: 'var(--ic-sheet-bg)',
          borderTop: '1px solid var(--ic-sheet-border)',
          boxShadow: 'var(--ic-sheet-shadow)',
        }}
        className="w-full max-w-lg rounded-t-[24px] sm:rounded-[20px] max-h-[88dvh] flex flex-col will-change-transform"
      >
        {/* Drag Handle & Header */}
        <div
          onTouchStart={(e) => {
            if (isInteractiveTarget(e.target)) return;
            beginDrag(e.touches[0].clientY);
          }}
          onTouchMove={(e) => moveDrag(e.touches[0].clientY)}
          onTouchEnd={endDrag}
          onTouchCancel={endDrag}
          onPointerDown={(e) => {
            if (e.pointerType !== 'mouse' || e.button !== 0 || isInteractiveTarget(e.target)) return;
            beginDrag(e.clientY);
          }}
          className="pt-2.5 pb-3.5 px-5 cursor-grab active:cursor-grabbing select-none shrink-0 touch-none border-b border-[var(--ic-card-border)]"
        >
          <div className="w-9 h-1 rounded-full bg-current opacity-20 mx-auto mb-3" />
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              {subtitle && (
                <div className="text-[11px] font-medium luma-muted truncate">
                  {subtitle}
                </div>
              )}
              <h3 className="text-[17px] font-semibold tracking-[-0.02em] luma-title leading-snug truncate">
                {title}
              </h3>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                NativeiOSBridge.haptic('light', hapticsEnabled);
                onClose();
              }}
              aria-label="Закрыть"
              className="w-8 h-8 rounded-full luma-surface-pill flex items-center justify-center shrink-0 active:scale-90 transition-transform"
            >
              <CloseIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div
          style={{
            WebkitOverflowScrolling: 'touch',
            opacity: contentOpacity,
            transition: isDragging ? 'none' : 'opacity 0.26s ease',
          }}
          className="ios-scroll-container touch-pan-y px-5 pt-3 pb-[max(1.75rem,calc(1.25rem+env(safe-area-inset-bottom)))] flex-1"
        >
          {children}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(sheetNode, document.body) : sheetNode;
};
