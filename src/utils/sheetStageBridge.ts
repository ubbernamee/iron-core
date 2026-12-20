/**
 * Zero-rerender GPU compositor bridge for iOS sheet background depth.
 * Drives `.app-stage` transform directly inside requestAnimationFrame
 * so dragging or toggling a BottomSheet never triggers React re-renders of App.tsx or heavy tabs.
 * Uses GPU-composited `transform` only (zero border-radius/filter repaints near WebGL).
 */

let stageEl: HTMLElement | null = null;
let rafId: number | null = null;
let cleanupTimerId: number | null = null;
let cleanupListener: ((e: TransitionEvent) => void) | null = null;
let pendingRatio = 1;
let pendingDragging = false;
let pendingOpen = false;
let pendingExitDurMs: number | undefined;
let isReceded = false;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function cancelCleanup(): void {
  if (cleanupTimerId !== null && typeof window !== 'undefined') {
    window.clearTimeout(cleanupTimerId);
    cleanupTimerId = null;
  }
  if (stageEl && cleanupListener) {
    stageEl.removeEventListener('transitionend', cleanupListener);
    cleanupListener = null;
  }
}

function clearStageInlineStyles(el: HTMLElement): void {
  el.style.transform = '';
  el.style.borderRadius = '';
  el.style.transformOrigin = '';
  el.style.willChange = '';
  el.style.transition = '';
  isReceded = false;
}

function applyStageDepthNow(): void {
  rafId = null;
  if (!stageEl) return;
  const el = stageEl;

  if (prefersReducedMotion()) {
    cancelCleanup();
    clearStageInlineStyles(el);
    return;
  }

  if (!pendingOpen && pendingRatio >= 0.999) {
    if (!isReceded) {
      cancelCleanup();
      clearStageInlineStyles(el);
      return;
    }

    cancelCleanup();
    const exitDur =
      typeof pendingExitDurMs === 'number'
        ? `${Math.max(120, Math.min(340, Math.round(pendingExitDurMs)))}ms`
        : 'var(--ic-dur-sheet-exit, 240ms)';
    const fallbackMs =
      typeof pendingExitDurMs === 'number'
        ? Math.max(160, Math.min(400, Math.round(pendingExitDurMs) + 70))
        : 310;

    el.style.transformOrigin = 'center top';
    el.style.willChange = 'transform';
    el.style.transition = `transform ${exitDur} var(--ic-ease-spring, cubic-bezier(0.22, 1, 0.36, 1))`;
    el.style.transform = 'scale(1) translate3d(0, 0, 0)';

    const finalize = () => {
      cancelCleanup();
      if (!pendingOpen && pendingRatio >= 0.999 && stageEl === el) {
        clearStageInlineStyles(el);
      }
    };

    cleanupListener = (e: TransitionEvent) => {
      if (e.target === el && e.propertyName === 'transform') {
        finalize();
      }
    };
    el.addEventListener('transitionend', cleanupListener);
    if (typeof window !== 'undefined') {
      cleanupTimerId = window.setTimeout(finalize, fallbackMs);
    }
    return;
  }

  cancelCleanup();
  const ratio = Math.max(0, Math.min(1, pendingRatio));
  const scale = 0.962 + 0.038 * ratio;
  const translateY = 8 * (1 - ratio);

  isReceded = true;
  el.style.transformOrigin = 'center top';
  el.style.willChange = 'transform';
  el.style.transition = pendingDragging
    ? 'none'
    : 'transform var(--ic-dur-sheet, 340ms) var(--ic-ease-spring, cubic-bezier(0.22, 1, 0.36, 1))';
  el.style.transform = `scale(${scale.toFixed(4)}) translate3d(0, ${translateY.toFixed(2)}px, 0)`;
}

function scheduleApply(): void {
  if (typeof window === 'undefined') return;
  if (rafId !== null) return;
  rafId = window.requestAnimationFrame(applyStageDepthNow);
}

export function registerAppStageElement(el: HTMLElement | null): void {
  if (stageEl && stageEl !== el) {
    cancelCleanup();
  }
  stageEl = el;
  if (el && pendingOpen) {
    scheduleApply();
  }
}

export function setSheetStageOpen(isOpen: boolean, exitDurationMs?: number): void {
  pendingOpen = isOpen;
  pendingDragging = false;
  pendingRatio = isOpen ? 0 : 1;
  pendingExitDurMs = isOpen ? undefined : exitDurationMs;
  scheduleApply();
}

export function setSheetStageDrag(ratio: number, isDragging = false): void {
  pendingRatio = Math.max(0, Math.min(1, ratio));
  pendingDragging = isDragging;
  pendingExitDurMs = undefined;
  if (pendingRatio < 1) {
    pendingOpen = true;
  }
  scheduleApply();
}
