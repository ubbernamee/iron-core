import React, { useState } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';
import {
  APPLE_AUTH_ENABLED,
  OAuthProviderId,
  sendCloudEmailLink,
  signInWithOAuthProvider,
} from '../services/cloudSync';
import { openLegalDocs } from '../stores/proStore';

import {
  hasPassedAuthGate,
  markAuthGatePassed,
  savePendingLegalConsents,
} from '../utils/authGate';

export { hasPassedAuthGate, markAuthGatePassed };

interface AuthGateScreenProps {
  isOpen: boolean;
  hapticsEnabled: boolean;
  onContinueGuest: () => void;
}

export const AuthGateScreen: React.FC<AuthGateScreenProps> = ({
  isOpen,
  hapticsEnabled,
  onContinueGuest,
}) => {
  const [loadingProvider, setLoadingProvider] = useState<OAuthProviderId | null>(null);
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [email, setEmail] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [termsChecked, setTermsChecked] = useState(false);
  const [pdnChecked, setPdnChecked] = useState(false);

  if (!isOpen) return null;

  const canProceed = termsChecked && pdnChecked;

  const handleOAuth = async (provider: OAuthProviderId) => {
    if (!canProceed) {
      NativeiOSBridge.haptic('heavy', hapticsEnabled);
      setStatusMsg({
        ok: false,
        text: 'Отметьте оба согласия ниже, чтобы продолжить.',
      });
      return;
    }
    if (provider === 'apple' && !APPLE_AUTH_ENABLED) {
      NativeiOSBridge.haptic('light', hapticsEnabled);
      setStatusMsg({
        ok: true,
        text: 'Вход через Apple находится на подключении. Пока используй Google или вход по почте.',
      });
      return;
    }
    NativeiOSBridge.haptic('medium', hapticsEnabled);
    setStatusMsg(null);
    setLoadingProvider(provider);
    const nowIso = new Date().toISOString();
    savePendingLegalConsents(nowIso, nowIso);
    markAuthGatePassed();
    const res = await signInWithOAuthProvider(provider);
    if (!res.ok) {
      setLoadingProvider(null);
      setStatusMsg({
        ok: false,
        text: res.message || 'Не удалось запустить вход. Попробуй снова или продолжи без аккаунта.',
      });
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canProceed) {
      NativeiOSBridge.haptic('heavy', hapticsEnabled);
      setStatusMsg({
        ok: false,
        text: 'Отметьте оба согласия ниже, чтобы продолжить.',
      });
      return;
    }
    if (!email.trim() || emailBusy) return;
    NativeiOSBridge.haptic('light', hapticsEnabled);
    setEmailBusy(true);
    setStatusMsg(null);
    const res = await sendCloudEmailLink(email);
    setEmailBusy(false);
    setStatusMsg({ ok: res.ok, text: res.message });
    if (res.ok) {
      const nowIso = new Date().toISOString();
      savePendingLegalConsents(nowIso, nowIso);
      markAuthGatePassed();
    }
  };

  return (
    <div
      style={{
        backgroundColor: 'var(--ic-surface, #0f1115)',
        backgroundImage:
          'radial-gradient(85% 42% at 50% -6%, rgba(255, 255, 255, 0.085) 0%, rgba(255, 255, 255, 0.02) 42%, transparent 74%)',
      }}
      className="fixed inset-0 z-[115] flex flex-col justify-between overflow-y-auto px-5 pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(1.75rem,env(safe-area-inset-bottom))] select-none"
    >
      {/* Top Studio Header & Monolith Emblem */}
      <div className="max-w-sm w-full mx-auto flex flex-col items-center text-center pt-6 sm:pt-10">
        <div
          className="relative w-[78px] h-[78px] rounded-[22px] overflow-hidden mb-6"
          style={{
            boxShadow:
              '0 18px 44px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(255, 255, 255, 0.14), inset 0 1px 0 rgba(255, 255, 255, 0.24)',
          }}
        >
          <img
            src="./icon-192.png"
            alt="IRON CORE"
            className="w-full h-full object-cover"
            draggable={false}
          />
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full mb-4 border border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.04)]">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400/90" aria-hidden="true" />
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--ic-ink-soft,#d6dae2)] font-semibold">
            IRON CORE · ОТКРЫТАЯ БЕТА
          </span>
        </div>

        <h1
          className="text-[32px] leading-[1.08] font-bold tracking-[-0.03em] mb-2.5"
          style={{
            background: 'linear-gradient(180deg, #ffffff 0%, #c8ced8 100%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
          }}
        >
          IRON CORE
        </h1>

        <p className="text-[14px] leading-[1.45] text-[var(--ic-ink-muted,#8b93a1)] max-w-[290px]">
          Дневник силовых тренировок, рабочих весов и питания.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-1.5 mt-5">
          {['Рабочие веса', 'Дневник питания', 'Офлайн-доступ'].map((chip) => (
            <span
              key={chip}
              className="px-2.5 py-1 rounded-full text-[11px] font-mono tracking-[0.04em] text-[var(--ic-ink-soft,#d6dae2)] border border-[var(--ic-card-border,rgba(255,255,255,0.085))] bg-[var(--ic-card-bg,#181b21)]"
            >
              {chip}
            </span>
          ))}
        </div>
      </div>

      {/* Bottom Luxury Auth Dock */}
      <div className="max-w-sm w-full mx-auto pt-8 flex flex-col gap-3">
        {/* Google Primary CTA */}
        <button
          type="button"
          disabled={!canProceed || loadingProvider !== null}
          onClick={() => handleOAuth('google')}
          className="w-full h-[54px] rounded-[16px] bg-white text-[#0b0c0f] font-semibold text-[15px] tracking-[-0.01em] flex items-center justify-center gap-2.5 active:scale-[0.98] transition-[transform,opacity] disabled:opacity-45 disabled:cursor-not-allowed"
          style={{
            boxShadow: '0 10px 28px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.9)',
          }}
        >
          <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
            <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
          </svg>
          <span>{loadingProvider === 'google' ? 'Переход в Google…' : 'Войти через Google'}</span>
        </button>

        {/* Apple Secondary / Coming Soon Placeholder */}
        <button
          type="button"
          disabled={!canProceed || loadingProvider !== null}
          onClick={() => handleOAuth('apple')}
          className={`w-full h-[54px] rounded-[16px] font-semibold text-[15px] tracking-[-0.01em] flex items-center justify-center gap-2.5 active:scale-[0.98] transition-[transform,background-color,border-color,color,opacity] border disabled:opacity-45 disabled:cursor-not-allowed ${
            APPLE_AUTH_ENABLED
              ? 'text-[var(--ic-ink,#ffffff)] border-[var(--ic-card-border,rgba(255,255,255,0.11))]'
              : 'text-[var(--ic-ink-muted,#8b93a1)] border-[rgba(255,255,255,0.07)]'
          }`}
          style={{
            backgroundColor: APPLE_AUTH_ENABLED ? 'var(--ic-card-bg, #181b21)' : 'rgba(24, 27, 33, 0.58)',
            boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.05)',
          }}
        >
          <svg className="w-[18px] h-[18px] -mt-[2px] opacity-80" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
          </svg>
          <span>{loadingProvider === 'apple' ? 'Переход в Apple…' : 'Войти через Apple'}</span>
          {!APPLE_AUTH_ENABLED && (
            <span className="ml-1 px-2 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-[0.12em] bg-[rgba(255,255,255,0.07)] text-[var(--ic-ink-soft,#d6dae2)] border border-[rgba(255,255,255,0.08)]">
              Скоро
            </span>
          )}
        </button>

        {/* Optional Email Magic Link */}
        {!showEmailForm ? (
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              setShowEmailForm(true);
            }}
            className="w-full py-2.5 text-[13px] font-medium text-[var(--ic-ink-soft,#d6dae2)] hover:text-white transition-colors"
          >
            Войти по электронной почте
          </button>
        ) : (
          <form onSubmit={handleEmailSubmit} className="flex gap-2 mt-0.5">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="flex-1 h-[46px] px-3.5 rounded-[14px] text-[14px] text-[var(--ic-ink,#ffffff)] placeholder:text-[var(--ic-ink-muted,#8b93a1)] bg-[var(--ic-well-bg,#111318)] border border-[var(--ic-card-border,rgba(255,255,255,0.1))] focus:outline-none focus:border-[rgba(255,255,255,0.28)]"
            />
            <button
              type="submit"
              disabled={!canProceed || emailBusy}
              className="px-4 h-[46px] rounded-[14px] bg-[var(--ic-pill-bg,#1f232b)] border border-[var(--ic-pill-border,rgba(255,255,255,0.12))] text-[13px] font-semibold text-white active:scale-95 transition-transform disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {emailBusy ? '…' : 'Отправить'}
            </button>
          </form>
        )}

        {statusMsg && (
          <div
            className={`px-3.5 py-2.5 rounded-[12px] text-[12px] leading-snug border ${
              statusMsg.ok
                ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-200'
                : 'bg-rose-500/10 border-rose-400/30 text-rose-200'
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        {/* Calm Guest / Offline Mode */}
        <div className="pt-2 border-t border-[rgba(255,255,255,0.06)] flex flex-col items-center gap-3">
          <button
            type="button"
            disabled={!canProceed}
            onClick={() => {
              if (!canProceed) return;
              NativeiOSBridge.haptic('light', hapticsEnabled);
              const nowIso = new Date().toISOString();
              savePendingLegalConsents(nowIso, nowIso);
              markAuthGatePassed();
              onContinueGuest();
            }}
            className="text-[13px] font-medium text-[var(--ic-ink-muted,#8b93a1)] hover:text-[var(--ic-ink,#ffffff)] transition-colors py-1 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Продолжить без аккаунта
          </button>

          <div className="flex flex-col gap-2.5 w-full max-w-[330px] pt-0.5">
            <label className="flex items-start gap-2.5 text-left cursor-pointer select-none">
              <input
                type="checkbox"
                checked={termsChecked}
                onChange={(e) => {
                  NativeiOSBridge.haptic('light', hapticsEnabled);
                  setTermsChecked(e.target.checked);
                  if (e.target.checked && pdnChecked && statusMsg && !statusMsg.ok) {
                    setStatusMsg(null);
                  }
                }}
                className="mt-0.5 w-4 h-4 rounded accent-emerald-400 shrink-0 cursor-pointer"
              />
              <span className="text-[11px] leading-relaxed text-[var(--ic-ink-muted,#8b93a1)]">
                Я принимаю{' '}
                <button
                  type="button"
                  onClick={(ev) => {
                    ev.preventDefault();
                    NativeiOSBridge.haptic('light', hapticsEnabled);
                    openLegalDocs('terms');
                  }}
                  className="underline underline-offset-2 text-[var(--ic-ink-soft,#d6dae2)] hover:text-white transition-colors"
                >
                  Пользовательское соглашение
                </button>
              </span>
            </label>

            <label className="flex items-start gap-2.5 text-left cursor-pointer select-none">
              <input
                type="checkbox"
                checked={pdnChecked}
                onChange={(e) => {
                  NativeiOSBridge.haptic('light', hapticsEnabled);
                  setPdnChecked(e.target.checked);
                  if (e.target.checked && termsChecked && statusMsg && !statusMsg.ok) {
                    setStatusMsg(null);
                  }
                }}
                className="mt-0.5 w-4 h-4 rounded accent-emerald-400 shrink-0 cursor-pointer"
              />
              <span className="text-[11px] leading-relaxed text-[var(--ic-ink-muted,#8b93a1)]">
                Я даю{' '}
                <button
                  type="button"
                  onClick={(ev) => {
                    ev.preventDefault();
                    NativeiOSBridge.haptic('light', hapticsEnabled);
                    openLegalDocs('consent');
                  }}
                  className="underline underline-offset-2 text-[var(--ic-ink-soft,#d6dae2)] hover:text-white transition-colors"
                >
                  Согласие на обработку персональных данных
                </button>{' '}
                и ознакомлен(а) с{' '}
                <button
                  type="button"
                  onClick={(ev) => {
                    ev.preventDefault();
                    NativeiOSBridge.haptic('light', hapticsEnabled);
                    openLegalDocs('privacy');
                  }}
                  className="underline underline-offset-2 text-[var(--ic-ink-soft,#d6dae2)] hover:text-white transition-colors"
                >
                  Политикой обработки ПДн
                </button>
              </span>
            </label>
          </div>
        </div>
      </div>
    </div>
  );
};
