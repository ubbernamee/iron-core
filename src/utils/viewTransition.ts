/**
 * Progressive View Transitions API helper for native iOS Safari shared-element morphing.
 * Falls back synchronously on unsupported browsers or when prefers-reduced-motion is active.
 */

type ViewTransitionDocument = {
  startViewTransition?: (cb: () => void | Promise<void>) => { finished: Promise<void> };
};

export function runViewTransition(update: () => void, transitionType?: string): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    update();
    return;
  }

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const doc = document as unknown as ViewTransitionDocument;

  const isMobile = window.innerWidth < 1024;
  if (reduced || isMobile || typeof doc.startViewTransition !== 'function') {
    update();
    return;
  }

  const root = document.documentElement;
  if (transitionType) {
    root.setAttribute('data-vt', transitionType);
  }
  try {
    const vt = doc.startViewTransition(() => {
      update();
    });
    void vt.finished.finally(() => {
      if (transitionType && root.getAttribute('data-vt') === transitionType) {
        root.removeAttribute('data-vt');
      }
    });
  } catch {
    if (transitionType) root.removeAttribute('data-vt');
    update();
  }
}
