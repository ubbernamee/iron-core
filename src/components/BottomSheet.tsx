import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { NativeiOSBridge } from '../engine/iosBridge';
import { setSheetStageDrag, setSheetStageOpen } from '../utils/sheetStageBridge';
import { CloseIcon } from './Icons';

let openBottomSheetCount = 0;

const DEFAULT_EXIT_MS = 240;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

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
  const [mounted, setMounted] = useState(isOpen);
  if (isOpen && !mounted) {
    setMounted(true);
  }

  const titleId = useId();

  const backdropRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);

  const openRegisteredRef = useRef(false);
  const isDraggingRef = useRef(false);
  const dragRafRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const lastYRef = useRef<number>(0);
  const lastTsRef = useRef<number>(0);
  const velocityYRef = useRef<number>(0);
  const dragYRef = useRef<number>(0);
  const exitDurMsRef = useRef<number>(DEFAULT_EXIT_MS);
  const exitFlickRef = useRef<boolean>(false);

  const enterRaf1Ref = useRef<number | null>(null);
  const enterRaf2Ref = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const exitListenerRef = useRef<((e: TransitionEvent) => void) | null>(null);
  const mouseListenersCleanupRef = useRef<(() => void) | null>(null);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const onDragProgressRef = useRef(onDragProgress);
  onDragProgressRef.current = onDragProgress;

  const cancelEnterRafs = () => {
    if (enterRaf1Ref.current !== null) {
      cancelAnimationFrame(enterRaf1Ref.current);
      enterRaf1Ref.current = null;
    }
    if (enterRaf2Ref.current !== null) {
      cancelAnimationFrame(enterRaf2Ref.current);
      enterRaf2Ref.current = null;
    }
  };

  const cancelExitWatch = () => {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    if (sheetRef.current && exitListenerRef.current) {
      sheetRef.current.removeEventListener('transitionend', exitListenerRef.current);
      exitListenerRef.current = null;
    }
  };

  const cancelDragRaf = () => {
    if (dragRafRef.current !== null) {
      cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = null;
    }
  };

  const detachMouseListeners = () => {
    if (mouseListenersCleanupRef.current) {
      mouseListenersCleanupRef.current();
      mouseListenersCleanupRef.current = null;
    }
  };

  const releaseOpenLock = (exitDurationMs?: number) => {
    if (!openRegisteredRef.current) return;
    openRegisteredRef.current = false;
    openBottomSheetCount = Math.max(0, openBottomSheetCount - 1);
    if (openBottomSheetCount === 0) {
      document.body.style.overflow = '';
      setSheetStageOpen(false, exitDurationMs);
    }
  };

  const applyDragFrame = () => {
    dragRafRef.current = null;
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    const content = contentRef.current;
    const dy = dragYRef.current;
    const clampedDown = Math.max(0, dy);
    const backdropAlpha = Math.max(0, 1 - clampedDown / 340);
    const contentAlpha = Math.max(0.55, 1 - clampedDown / 520);

    if (sheet) {
      sheet.style.transition = 'none';
      sheet.style.transform = `translate3d(0, ${dy.toFixed(1)}px, 0)`;
    }
    if (backdrop) {
      backdrop.style.transition = 'none';
      backdrop.style.opacity = backdropAlpha.toFixed(3);
    }
    if (content) {
      content.style.transition = 'none';
      content.style.opacity = contentAlpha.toFixed(3);
    }
  };

  useEffect(() => {
    if (!mounted) return;

    const reduced = prefersReducedMotion();

    if (isOpen) {
      cancelExitWatch();
      cancelEnterRafs();
      cancelDragRaf();
      isDraggingRef.current = false;
      dragYRef.current = 0;
      exitDurMsRef.current = DEFAULT_EXIT_MS;
      exitFlickRef.current = false;

      if (!openRegisteredRef.current) {
        openRegisteredRef.current = true;
        openBottomSheetCount += 1;
        document.body.style.overflow = 'hidden';
      }
      setSheetStageOpen(true);
      onDragProgressRef.current?.(0);

      const applyOpenVisuals = () => {
        const sheet = sheetRef.current;
        const backdrop = backdropRef.current;
        const content = contentRef.current;
        if (backdrop) {
          backdrop.style.transition = reduced
            ? 'none'
            : 'opacity var(--ic-dur-sheet, 340ms) var(--ic-ease-spring, cubic-bezier(0.22, 1, 0.36, 1))';
          backdrop.style.opacity = '1';
        }
        if (sheet) {
          sheet.style.transition = reduced
            ? 'none'
            : 'transform var(--ic-dur-sheet, 340ms) var(--ic-ease-spring, cubic-bezier(0.22, 1, 0.36, 1))';
          sheet.style.transform = 'translate3d(0, 0, 0)';
        }
        if (content) {
          content.style.transition = reduced ? 'none' : 'opacity var(--ic-dur-ui, 240ms) ease';
          content.style.opacity = '1';
        }
      };

      if (reduced) {
        applyOpenVisuals();
      } else {
        enterRaf1Ref.current = requestAnimationFrame(() => {
          enterRaf1Ref.current = null;
          enterRaf2Ref.current = requestAnimationFrame(() => {
            enterRaf2Ref.current = null;
            applyOpenVisuals();
          });
        });
      }

      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          exitDurMsRef.current = DEFAULT_EXIT_MS;
          exitFlickRef.current = false;
          onCloseRef.current();
        }
      };
      window.addEventListener('keydown', onKeyDown);

      return () => {
        cancelEnterRafs();
        window.removeEventListener('keydown', onKeyDown);
      };
    }

    // isOpen === false while mounted === true -> play smooth exit transition, then unmount
    cancelEnterRafs();
    cancelDragRaf();
    detachMouseListeners();
    isDraggingRef.current = false;
    startYRef.current = null;

    const exitMs = reduced ? 0 : exitDurMsRef.current;
    releaseOpenLock(exitMs || undefined);
    onDragProgressRef.current?.(1);

    if (reduced || !sheetRef.current) {
      exitDurMsRef.current = DEFAULT_EXIT_MS;
      exitFlickRef.current = false;
      setMounted(false);
      return;
    }

    cancelExitWatch();
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    const content = contentRef.current;
    const exitEase = exitFlickRef.current
      ? 'var(--ic-ease-spring, cubic-bezier(0.22, 1, 0.36, 1))'
      : 'var(--ic-ease-exit, cubic-bezier(0.4, 0, 1, 1))';

    if (backdrop) {
      backdrop.style.transition = `opacity ${exitMs}ms ${exitEase}`;
      backdrop.style.opacity = '0';
    }
    if (content) {
      content.style.transition = `opacity ${Math.min(exitMs, 180)}ms ${exitEase}`;
      content.style.opacity = '0';
    }
    sheet.style.transition = `transform ${exitMs}ms ${exitEase}`;
    sheet.style.transform = 'translate3d(0, 100%, 0)';

    const finishExit = () => {
      cancelExitWatch();
      dragYRef.current = 0;
      exitDurMsRef.current = DEFAULT_EXIT_MS;
      exitFlickRef.current = false;
      setMounted(false);
    };

    exitListenerRef.current = (e: TransitionEvent) => {
      if (e.target === sheet && e.propertyName === 'transform') {
        finishExit();
      }
    };
    sheet.addEventListener('transitionend', exitListenerRef.current);
    exitTimerRef.current = window.setTimeout(finishExit, exitMs + 70);

    return () => {
      cancelExitWatch();
    };
  }, [isOpen, mounted]);

  // Safety cleanup if parent unmounts BottomSheet abruptly while open
  useEffect(() => {
    return () => {
      cancelEnterRafs();
      cancelExitWatch();
      cancelDragRaf();
      detachMouseListeners();
      releaseOpenLock();
    };
  }, []);

  const beginDrag = (clientY: number, isMouse = false) => {
    cancelEnterRafs();
    cancelExitWatch();
    startYRef.current = clientY;
    lastYRef.current = clientY;
    lastTsRef.current = performance.now();
    velocityYRef.current = 0;
    dragYRef.current = 0;
    isDraggingRef.current = true;

    if (sheetRef.current) sheetRef.current.style.transition = 'none';
    if (backdropRef.current) backdropRef.current.style.transition = 'none';
    if (contentRef.current) contentRef.current.style.transition = 'none';

    if (isMouse) {
      detachMouseListeners();
      const onWinMove = (e: PointerEvent) => {
        if (e.pointerType === 'mouse') moveDrag(e.clientY);
      };
      const onWinUp = (e: PointerEvent) => {
        if (e.pointerType === 'mouse') endDrag();
      };
      window.addEventListener('pointermove', onWinMove);
      window.addEventListener('pointerup', onWinUp);
      window.addEventListener('pointercancel', onWinUp);
      mouseListenersCleanupRef.current = () => {
        window.removeEventListener('pointermove', onWinMove);
        window.removeEventListener('pointerup', onWinUp);
        window.removeEventListener('pointercancel', onWinUp);
      };
    }
  };

  const moveDrag = (clientY: number) => {
    if (startYRef.current === null || !isDraggingRef.current) return;
    const now = performance.now();
    const dt = Math.max(1, now - lastTsRef.current);
    const instantV = (clientY - lastYRef.current) / dt;
    velocityYRef.current = velocityYRef.current * 0.55 + instantV * 0.45;
    lastYRef.current = clientY;
    lastTsRef.current = now;

    const rawDelta = clientY - startYRef.current;
    const delta = rawDelta < 0 ? -Math.min(28, Math.pow(-rawDelta, 0.72) * 0.5) : rawDelta;
    dragYRef.current = delta;

    if (dragRafRef.current === null) {
      dragRafRef.current = requestAnimationFrame(applyDragFrame);
    }

    const ratio = Math.min(1, Math.max(0, delta) / 260);
    setSheetStageDrag(ratio, true);
    onDragProgressRef.current?.(ratio);
  };

  const endDrag = () => {
    if (startYRef.current === null) return;
    cancelDragRaf();
    detachMouseListeners();
    isDraggingRef.current = false;

    const dy = dragYRef.current;
    const vy = velocityYRef.current;
    startYRef.current = null;
    velocityYRef.current = 0;

    const isFlickDismiss = dy >= 28 && vy >= 0.52;
    if (dy > 95 || isFlickDismiss) {
      const dynamicMs = Math.max(170, Math.min(280, Math.round(280 - Math.max(0, vy) * 90)));
      exitDurMsRef.current = dynamicMs;
      exitFlickRef.current = isFlickDismiss;
      NativeiOSBridge.haptic('light', hapticsEnabled);
      onCloseRef.current();
    } else {
      dragYRef.current = 0;
      const reduced = prefersReducedMotion();
      if (sheetRef.current) {
        sheetRef.current.style.transition = reduced
          ? 'none'
          : 'transform var(--ic-dur-sheet, 340ms) var(--ic-ease-spring, cubic-bezier(0.22, 1, 0.36, 1))';
        sheetRef.current.style.transform = 'translate3d(0, 0, 0)';
      }
      if (backdropRef.current) {
        backdropRef.current.style.transition = reduced
          ? 'none'
          : 'opacity var(--ic-dur-sheet, 340ms) var(--ic-ease-spring, cubic-bezier(0.22, 1, 0.36, 1))';
        backdropRef.current.style.opacity = '1';
      }
      if (contentRef.current) {
        contentRef.current.style.transition = reduced ? 'none' : 'opacity var(--ic-dur-ui, 240ms) ease';
        contentRef.current.style.opacity = '1';
      }
      setSheetStageDrag(0, false);
      onDragProgressRef.current?.(0);
    }
  };

  if (!mounted) return null;

  const isInteractiveTarget = (target: EventTarget | null): boolean =>
    Boolean(target instanceof HTMLElement && target.closest('button, a, input, select, textarea'));

  const requestClose = () => {
    exitDurMsRef.current = DEFAULT_EXIT_MS;
    exitFlickRef.current = false;
    NativeiOSBridge.haptic('light', hapticsEnabled);
    onClose();
  };

  const sheetNode = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center touch-none"
    >
      {/* Dedicated GPU-composited backdrop layer (opacity only) */}
      <div
        ref={backdropRef}
        aria-hidden="true"
        onClick={requestClose}
        className="ic-sheet-backdrop absolute inset-0"
      />

      {/* Sheet Panel */}
      <div
        ref={sheetRef}
        onClick={(e) => e.stopPropagation()}
        style={{
          background: 'var(--ic-sheet-bg)',
          boxShadow: 'var(--ic-sheet-shadow)',
        }}
        className="ic-sheet-panel relative z-10 w-full max-w-lg rounded-t-[24px] sm:rounded-[20px] max-h-[88dvh] flex flex-col border border-b-0 sm:border-b border-[var(--ic-sheet-border)] will-change-transform"
      >
        {/* Drag Handle & Header */}
        <div
          onTouchStart={(e) => {
            if (isInteractiveTarget(e.target)) return;
            beginDrag(e.touches[0].clientY, false);
          }}
          onTouchMove={(e) => moveDrag(e.touches[0].clientY)}
          onTouchEnd={endDrag}
          onTouchCancel={endDrag}
          onPointerDown={(e) => {
            if (e.pointerType !== 'mouse' || e.button !== 0 || isInteractiveTarget(e.target)) return;
            beginDrag(e.clientY, true);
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
              <h3
                id={titleId}
                className="text-[17px] font-semibold tracking-[-0.02em] luma-title leading-snug truncate"
              >
                {title}
              </h3>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                requestClose();
              }}
              aria-label="Закрыть"
              className="ic-press-sm w-8 h-8 rounded-full luma-surface-pill flex items-center justify-center shrink-0"
            >
              <CloseIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div
          ref={contentRef}
          style={{
            WebkitOverflowScrolling: 'touch',
          }}
          className="ic-sheet-content ios-scroll-container overscroll-contain touch-pan-y px-5 pt-3 pb-[max(1.75rem,calc(1.25rem+env(safe-area-inset-bottom)))] flex-1"
        >
          {children}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(sheetNode, document.body) : sheetNode;
};
