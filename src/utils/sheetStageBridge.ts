/**
 * Zero-rerender GPU compositor bridge for iOS sheet background depth.
 * Drives `.app-stage` transform & border-radius directly inside requestAnimationFrame
 * so dragging a BottomSheet never triggers React re-renders of App.tsx or heavy tabs.
 */

let stageEl: HTMLElement | null = null;
let rafId: number | null = null;
let pendingRatio = 1;
let pendingDragging = false;
let pendingOpen = false;

function applyStageDepthNow(): void {
  rafId = null;
  if (!stageEl) return;

  if (!pendingOpen && pendingRatio >= 0.999) {
    stageEl.style.transform = '';
    stageEl.style.borderRadius = '';
    stageEl.style.transformOrigin = '';
    stageEl.style.willChange = '';
    stageEl.style.transition = '';
    return;
  }

  const ratio = Math.max(0, Math.min(1, pendingRatio));
  const scale = 0.962 + 0.038 * ratio;
  const translateY = 8 * (1 - ratio);
  const radius = Math.round(24 * (1 - ratio));

  stageEl.style.transformOrigin = 'center top';
  stageEl.style.willChange = 'transform';
  stageEl.style.transition = pendingDragging
    ? 'none'
    : 'transform 0.36s var(--spring-ios), border-radius 0.36s var(--spring-ios)';
  stageEl.style.transform = `scale(${scale.toFixed(4)}) translate3d(0, ${translateY.toFixed(2)}px, 0)`;
  stageEl.style.borderRadius = `${radius}px`;
}

function scheduleApply(): void {
  if (typeof window === 'undefined') return;
  if (rafId !== null) return;
  rafId = window.requestAnimationFrame(applyStageDepthNow);
}

export function registerAppStageElement(el: HTMLElement | null): void {
  stageEl = el;
  if (el && pendingOpen) {
    scheduleApply();
  }
}

export function setSheetStageOpen(isOpen: boolean): void {
  pendingOpen = isOpen;
  pendingDragging = false;
  pendingRatio = isOpen ? 0 : 1;
  scheduleApply();
}

export function setSheetStageDrag(ratio: number, isDragging = false): void {
  pendingRatio = Math.max(0, Math.min(1, ratio));
  pendingDragging = isDragging;
  if (pendingRatio < 1) {
    pendingOpen = true;
  }
  scheduleApply();
}
