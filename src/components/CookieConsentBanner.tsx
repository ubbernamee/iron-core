import React, { useState } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';
import { openLegalDocs } from '../stores/proStore';

const COOKIE_CONSENT_KEY = 'ironcore_cookie_consent_v1';

interface CookieConsentBannerProps {
  hapticsEnabled: boolean;
}

export const CookieConsentBanner: React.FC<CookieConsentBannerProps> = ({ hapticsEnabled }) => {
  const [choice, setChoice] = useState<string | null>(() => {
    try {
      return localStorage.getItem(COOKIE_CONSENT_KEY);
    } catch {
      return 'accepted';
    }
  });

  if (choice) return null;

  const handleDecision = (value: 'accepted' | 'declined') => {
    NativeiOSBridge.haptic('light', hapticsEnabled);
    try {
      localStorage.setItem(COOKIE_CONSENT_KEY, value);
    } catch {
      // ignore storage quota errors
    }
    setChoice(value);
  };

  return (
    <div
      role="dialog"
      aria-label="Уведомление о файлах cookie"
      className="fixed bottom-[calc(5.2rem+env(safe-area-inset-bottom))] left-3 right-3 sm:left-4 sm:right-auto sm:max-w-sm z-[110] pointer-events-auto"
    >
      <div className="ios-glass-card rounded-2xl p-3.5 border border-[var(--ic-card-border)] shadow-2xl space-y-2.5">
        <p className="text-[11.5px] leading-relaxed luma-muted">
          Мы используем технические файлы cookie и локальное хранилище для работы дневника и
          синхронизации.{' '}
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              openLegalDocs('privacy');
            }}
            className="underline underline-offset-2 luma-title"
          >
            Политика обработки ПДн
          </button>
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleDecision('accepted')}
            className="flex-1 h-8 rounded-xl luma-primary-btn text-[11px] font-semibold active:scale-95 transition-transform"
          >
            Принять
          </button>
          <button
            type="button"
            onClick={() => handleDecision('declined')}
            className="flex-1 h-8 rounded-xl luma-surface-pill text-[11px] font-medium active:scale-95 transition-transform"
          >
            Отказаться
          </button>
        </div>
      </div>
    </div>
  );
};
