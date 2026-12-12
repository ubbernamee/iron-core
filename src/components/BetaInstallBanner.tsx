import React, { useEffect, useState } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';
import { CloseIcon } from './Icons';

interface BetaInstallBannerProps {
  hapticsEnabled: boolean;
}

const DISMISS_KEY = 'ironcore_pwa_install_dismiss_v1';

export const BetaInstallBanner: React.FC<BetaInstallBannerProps> = ({ hapticsEnabled }) => {
  const [mode, setMode] = useState<'none' | 'webview' | 'safari'>('none');

  useEffect(() => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
    const ua = navigator.userAgent || '';
    const isIOS = /iPhone|iPad|iPod/i.test(ua);
    if (!isIOS) return;

    const isStandalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      Boolean((navigator as unknown as { standalone?: boolean }).standalone);
    if (isStandalone) return;

    try {
      const dismissedAt = Number(localStorage.getItem(DISMISS_KEY) || 0);
      if (dismissedAt && Date.now() - dismissedAt < 1000 * 60 * 60 * 24) {
        return;
      }
    } catch {}

    // Detect Telegram / VK / Instagram in-app WebViews where Add to Home Screen is hidden
    const isInAppWebView =
      /Telegram|Instagram|FBAN|FBAV|VKAndroidApp|CriOS|FxiOS|EdgiOS/i.test(ua) ||
      (!/Safari/i.test(ua) && /AppleWebKit/i.test(ua));

    setMode(isInAppWebView ? 'webview' : 'safari');
  }, []);

  if (mode === 'none') return null;

  const dismiss = () => {
    NativeiOSBridge.haptic('light', hapticsEnabled);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {}
    setMode('none');
  };

  return (
    <div className="mb-3 slate-card rounded-2xl px-3.5 py-2.5 border border-[var(--ic-accent-border)] flex items-center justify-between gap-2.5">
      <div className="min-w-0">
        <div className="font-mono text-[9.5px] uppercase tracking-[0.12em] ic-signal-text font-semibold">
          {mode === 'webview' ? 'ОТКРЫТО ВНУТРИ ПРИЛОЖЕНИЯ' : 'УСТАНОВКА НА IPHONE (120 ГЦ)'}
        </div>
        <div className="text-[11px] luma-title leading-snug mt-0.5">
          {mode === 'webview'
            ? 'Нажми ··· / компас → «Открыть в Safari», затем «Поделиться» → «На экран „Домой“».'
            : 'Нажми «Поделиться» внизу Safari → «На экран „Домой“» для офлайна и полного экрана.'}
        </div>
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Скрыть подсказку"
        className="w-7 h-7 rounded-full luma-surface-tile flex items-center justify-center shrink-0 active:scale-90 transition-transform"
      >
        <CloseIcon className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
