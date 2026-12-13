import React, { useEffect, useRef } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { NativeiOSBridge } from '../engine/iosBridge';

interface PwaUpdateBannerProps {
  hapticsEnabled: boolean;
}

export const PwaUpdateBanner: React.FC<PwaUpdateBannerProps> = ({ hapticsEnabled }) => {
  const swIntervalRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (swIntervalRef.current !== null) {
        window.clearInterval(swIntervalRef.current);
        swIntervalRef.current = null;
      }
    };
  }, []);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        if (swIntervalRef.current !== null) {
          window.clearInterval(swIntervalRef.current);
        }
        swIntervalRef.current = window.setInterval(() => {
          if (typeof navigator !== 'undefined' && !navigator.onLine) return;
          registration.update().catch(() => {
            // Ignore transient offline / deploy-time sw.js fetch errors
          });
        }, 60 * 30 * 1000);
      }
    },
    onRegisterError() {
      // Ignore benign SW registration errors in private mode / offline
    },
  });

  if (!needRefresh) return null;

  return (
    <div className="fixed top-[calc(3.8rem+env(safe-area-inset-top))] left-0 right-0 px-4 z-50 flex justify-center pointer-events-none">
      <div className="pointer-events-auto ios-glass-card rounded-2xl px-4 py-2.5 flex items-center gap-3 max-w-md w-full animate-cascade">
        <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="text-xs font-bold luma-title">Доступно обновление</div>
          <div className="text-[10px] luma-muted">Новая версия готова к запуску</div>
        </div>
        <button
          onClick={() => {
            NativeiOSBridge.haptic('medium', hapticsEnabled);
            let done = false;
            const proceed = () => {
              if (done) return;
              done = true;
              window.removeEventListener('ironcore:flush-sync-done', proceed);
              void updateServiceWorker(true);
            };
            window.addEventListener('ironcore:flush-sync-done', proceed, { once: true });
            window.dispatchEvent(new CustomEvent('ironcore:flush-sync-before-update'));
            window.setTimeout(proceed, 1200);
          }}
          className="px-3 py-1.5 rounded-xl luma-primary-btn text-xs font-extrabold shrink-0 active:scale-90 transition-transform"
        >
          Обновить
        </button>
        <button
          onClick={() => setNeedRefresh(false)}
          className="luma-muted hover:opacity-100 font-mono text-xs px-1"
          title="Позже"
        >
          ✕
        </button>
      </div>
    </div>
  );
};
