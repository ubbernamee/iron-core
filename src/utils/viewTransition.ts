/**
 * Progressive View Transitions API helper for native shared-element morphing.
 * Falls back synchronously on mobile (< 1024px for WebGL 60 FPS safety),
 * unsupported browsers, or when prefers-reduced-motion is active.
 * Returns `true` when a native View Transition was started, `false` otherwise.
 */

type ViewTransitionDocument = {
  startViewTransition?: (cb: () => void | Promise<void>) => { finished: Promise<void> };
};

export function runViewTransition(
  update: (usedNativeVt: boolean) => void,
  transitionType?: string
): boolean {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    update(false);
    return false;
  }

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const doc = document as unknown as ViewTransitionDocument;

  const isMobile = window.innerWidth < 1024;
  if (reduced || isMobile || typeof doc.startViewTransition !== 'function') {
    update(false);
    return false;
  }

  const root = document.documentElement;
  if (transitionType) {
    root.setAttribute('data-vt', transitionType);
  }
  try {
    const vt = doc.startViewTransition(() => {
      update(true);
    });
    void vt.finished.finally(() => {
      if (transitionType && root.getAttribute('data-vt') === transitionType) {
        root.removeAttribute('data-vt');
      }
    });
    return true;
  } catch {
    if (transitionType) root.removeAttribute('data-vt');
    update(false);
    return false;
  }
}
