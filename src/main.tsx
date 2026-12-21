import React, { lazy, Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { installGlobalCrashHandlers } from './utils/crashLogger';

import { initSavedThemeSync } from './hooks/useThemeSync';

installGlobalCrashHandlers();
initSavedThemeSync();

// Recover once from stale hashed CSS/JS chunks after a new Vercel deployment without reload loops
const PRELOAD_RELOAD_KEY = 'ic_preload_reload_once';
const PRELOAD_RELOAD_WINDOW_MS = 30_000;
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    try {
      const path = window.location.pathname || '/';
      const now = Date.now();
      const raw = window.sessionStorage.getItem(PRELOAD_RELOAD_KEY) || '';
      const sep = raw.lastIndexOf('|');
      const prevPath = sep > 0 ? raw.slice(0, sep) : '';
      const prevAt = sep > 0 ? Number(raw.slice(sep + 1)) : 0;
      const alreadyReloaded = prevPath === path && Number.isFinite(prevAt) && now - prevAt < PRELOAD_RELOAD_WINDOW_MS;
      if (!alreadyReloaded) {
        event.preventDefault();
        window.sessionStorage.setItem(PRELOAD_RELOAD_KEY, `${path}|${now}`);
        window.location.reload();
      }
    } catch {
      // sessionStorage unavailable (private WebView) — let ErrorBoundary handle recovery safely
    }
  });
}

// Load web fonts asynchronously after first paint so iOS Safari never blocks startup on network
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const loadFonts = () => {
    if (document.getElementById('ic-google-fonts')) return;
    const link = document.createElement('link');
    link.id = 'ic-google-fonts';
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700;800&display=swap';
    document.head.appendChild(link);
  };
  const ric = (
    window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void;
    }
  ).requestIdleCallback;
  if (typeof ric === 'function') {
    ric(loadFonts, { timeout: 1400 });
  } else {
    globalThis.setTimeout(loadFonts, 180);
  }
}
import './index.css';
import './styles/ios-optimizations.css';
import './styles/theme-tokens.css';
import './components/landing-page.css';

const LandingPage = lazy(() => import('./components/LandingPage').then((m) => ({ default: m.LandingPage })));
const isLandingRoute = window.location.pathname === '/landing' || window.location.pathname === '/landing/';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {isLandingRoute ? (
      <ErrorBoundary moduleName="Landing">
        <Suspense fallback={<div className="min-h-dvh bg-[#090a0c]" />}>
          <LandingPage />
        </Suspense>
      </ErrorBoundary>
    ) : (
      <ErrorBoundary moduleName="IRON CORE">
        <App />
      </ErrorBoundary>
    )}
  </React.StrictMode>
);

// Idle-preload 3D athlete sculpture binary so opening 3D Muscle Map or Barbell 3D is instant
if (typeof window !== 'undefined') {
  const prewarm3D = () => {
    import('./utils/athleteSculptureLoader')
      .then((m) => m.loadAthleteSculpture())
      .catch(() => {});
  };
  if ('requestIdleCallback' in window) {
    (window as unknown as { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback(prewarm3D, { timeout: 2500 });
  } else {
    setTimeout(prewarm3D, 1400);
  }
}
