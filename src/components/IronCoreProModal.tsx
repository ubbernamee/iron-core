import React, { useState } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';
import {
  closeProPaywall,
  formatTierLabel,
  openLegalDocs,
  refreshEntitlementFromServer,
  useProStore,
} from '../stores/proStore';
import { buildCrashReportText } from '../utils/crashLogger';
import { CheckIcon, CloseIcon } from './Icons';

interface IronCoreProModalProps {
  hapticsEnabled: boolean;
  showToast: (msg: string, ms?: number) => void;
}

type PlanId = 'pro_annual' | 'pro_monthly' | 'pro_lifetime';

const PLANS: readonly {
  id: PlanId;
  title: string;
  price: string;
  sub: string;
  badge?: string;
}[] = [
  {
    id: 'pro_annual',
    title: 'Годовой',
    price: '2 990 ₽',
    sub: '249 ₽ / мес · 7 дней бесплатно',
    badge: 'Выгода 49%',
  },
  {
    id: 'pro_monthly',
    title: 'Месячный',
    price: '490 ₽',
    sub: 'Гибкая оплата · отмена в 1 клик',
  },
  {
    id: 'pro_lifetime',
    title: 'Навсегда',
    price: '6 990 ₽',
    sub: 'Один платёж · без подписок',
  },
];

const PRO_BENEFITS = [
  'Распознавание еды и программ по фото (40/мес в бете)',
  'Автоподбор рабочих весов по разминке и контроль усталости',
  'Видео-сравнение техники и прогресс «До / После»',
  'Ghost Pacer в Dynamic Island и экспорт цикла в PDF / CSV',
  'Облачная синхронизация и живые Co-op комнаты',
];

export const IronCoreProModal: React.FC<IronCoreProModalProps> = ({
  hapticsEnabled,
  showToast,
}) => {
  const { isPaywallOpen, paywallFeature, entitlement } = useProStore();
  const [selectedPlan, setSelectedPlan] = useState<PlanId>('pro_annual');
  const [checking, setChecking] = useState(false);

  if (!isPaywallOpen) return null;

  const isBeta = entitlement.betaMode;
  const checkoutBaseUrl = (import.meta.env.VITE_CHECKOUT_URL as string | undefined) || '';
  const supportTgUrl = (import.meta.env.VITE_SUPPORT_TG_URL as string | undefined) || '';
  const quotaPct = Math.min(100, Math.round((entitlement.aiUsed / Math.max(1, entitlement.aiLimit)) * 100));

  const handleContinue = () => {
    NativeiOSBridge.haptic('medium', hapticsEnabled);
    if (isBeta) {
      closeProPaywall();
      return;
    }
    if (checkoutBaseUrl) {
      const sep = checkoutBaseUrl.includes('?') ? '&' : '?';
      window.open(`${checkoutBaseUrl}${sep}plan=${selectedPlan}`, '_blank', 'noopener,noreferrer');
      showToast('Открыта страница безопасной оплаты', 3000);
      return;
    }
    showToast('Платёжный шлюз подключается через VITE_CHECKOUT_URL', 3500);
  };

  const handleSendBetaFeedback = async () => {
    NativeiOSBridge.haptic('light', hapticsEnabled);
    if (supportTgUrl) {
      window.open(supportTgUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    const ok = await NativeiOSBridge.shareText(
      'IRON CORE Beta — Отзыв / Диагностика',
      buildCrashReportText()
    );
    showToast(ok ? 'Диагностика скопирована для отправки разработчику ✓' : 'Готово', 2600);
  };

  const handleRestore = async () => {
    NativeiOSBridge.haptic('light', hapticsEnabled);
    setChecking(true);
    const updated = await refreshEntitlementFromServer();
    setChecking(false);
    if (updated.isPro) {
      showToast(`Доступ активен: ${formatTierLabel(updated.tier, updated.betaMode)} ✓`, 3000);
      closeProPaywall();
    } else {
      showToast('Активная PRO-подписка для этого аккаунта не найдена', 3000);
    }
  };

  return (
    <div
      style={{ backgroundColor: 'var(--ic-surface)' }}
      className="fixed inset-0 z-[112] flex flex-col justify-between p-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] overflow-y-auto ios-scroll-container"
    >
      <div className="max-w-md w-full mx-auto space-y-5">
        {/* Top Bar */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="font-mono text-[10px] uppercase tracking-[0.16em] ic-signal-text font-semibold">
              {isBeta ? 'ЗАКРЫТАЯ БЕТА · ВСЁ ОТКРЫТО БЕСПЛАТНО' : `IRON CORE PRO · ${formatTierLabel(entitlement.tier)}`}
            </div>
            <h2 className="text-2xl font-semibold tracking-[-0.03em] luma-title mt-0.5">
              {isBeta ? 'Закрытая бета' : 'Расширенные возможности'}
            </h2>
            {isBeta ? (
              <p className="text-xs luma-muted mt-1">
                На время закрытой беты все функции открыты бесплатно. Тестируй в зале и делись обратной связью.
              </p>
            ) : (
              paywallFeature &&
              paywallFeature !== 'IRON CORE PRO' && (
                <p className="text-xs luma-muted mt-1">
                  Открывает доступ к «{paywallFeature}» и всем возможностям PRO.
                </p>
              )
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              closeProPaywall();
            }}
            aria-label="Закрыть"
            className="w-9 h-9 rounded-full luma-surface-pill flex items-center justify-center shrink-0 active:scale-90 transition-transform"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        {/* AI Quota Bar */}
        <div className="slate-well rounded-2xl p-3.5 space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="luma-muted">Распознавание по фото ({entitlement.period})</span>
            <span className="font-mono tabular font-semibold luma-title">
              {entitlement.aiUsed} / {entitlement.aiLimit}
            </span>
          </div>
          <div className="ic-bar-track ic-bar-track--sm w-full">
            <div
              style={
                {
                  '--ic-p': `${Math.max(0, Math.min(1, quotaPct / 100))}`,
                  '--ic-bar-color': 'var(--ic-accent)',
                } as React.CSSProperties
              }
              className={`ic-bar-fill ${quotaPct <= 0 ? '' : quotaPct >= 100 ? 'is-full' : 'is-drift'}`}
            />
          </div>
        </div>

        {/* Unlocked Capabilities */}
        <div className="slate-card rounded-[20px] p-4 space-y-2.5">
          {PRO_BENEFITS.map((b) => (
            <div key={b} className="flex items-start gap-2.5 text-xs">
              <span className="w-4 h-4 rounded-full bg-[var(--ic-accent)] text-[var(--ic-accent-fg)] flex items-center justify-center shrink-0 mt-0.5">
                <CheckIcon className="w-2.5 h-2.5" />
              </span>
              <span className="luma-title leading-snug">{b}</span>
            </div>
          ))}
        </div>

        {/* Plans (hidden during Beta mode) */}
        {!isBeta && (
          <div className="space-y-2">
            {PLANS.map((plan) => {
              const active = selectedPlan === plan.id;
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', hapticsEnabled);
                    setSelectedPlan(plan.id);
                  }}
                  className={`w-full rounded-2xl p-3.5 text-left border transition-[transform,background-color,border-color,color] active:scale-[0.99] flex items-center justify-between gap-3 ${
                    active
                      ? 'bg-[var(--ic-accent-soft)] border-[var(--ic-accent)]'
                      : 'slate-well border-[var(--ic-card-border)]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold luma-title">{plan.title}</span>
                      {plan.badge && (
                        <span className="px-2 py-0.5 rounded-full bg-[var(--ic-accent)] text-[var(--ic-accent-fg)] font-mono text-[9.5px] font-bold">
                          {plan.badge}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] luma-muted mt-0.5">{plan.sub}</div>
                  </div>
                  <div className="font-mono tabular text-sm font-bold luma-title shrink-0">
                    {plan.price}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom CTA + Links */}
      <div className="max-w-md w-full mx-auto pt-4 space-y-2.5">
        {isBeta ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void handleSendBetaFeedback()}
              className="py-3.5 rounded-2xl luma-surface-tile text-xs font-semibold luma-title active:scale-95 transition-transform"
            >
              Сообщить о баге
            </button>
            <button
              type="button"
              onClick={handleContinue}
              className="py-3.5 rounded-2xl luma-primary-btn text-xs font-semibold active:scale-95 transition-transform"
            >
              Продолжить тест
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleContinue}
            className="w-full py-3.5 rounded-2xl luma-primary-btn text-xs font-semibold active:scale-[0.98] transition-transform"
          >
            {entitlement.isPro
              ? 'Управлять подпиской'
              : selectedPlan === 'pro_annual'
              ? 'Попробовать 7 дней бесплатно'
              : 'Оформить IRON CORE PRO'}
          </button>
        )}

        <div className="flex items-center justify-center gap-3 text-[11px] luma-muted">
          {!isBeta && (
            <>
              <button
                type="button"
                disabled={checking}
                onClick={() => void handleRestore()}
                className="hover:opacity-100 underline disabled:opacity-40"
              >
                {checking ? 'Проверка...' : 'Восстановить покупки'}
              </button>
              <span>·</span>
            </>
          )}
          <button
            type="button"
            onClick={() => openLegalDocs('privacy')}
            className="hover:opacity-100 underline"
          >
            Приватность
          </button>
          <span>·</span>
          <button
            type="button"
            onClick={() => openLegalDocs('terms')}
            className="hover:opacity-100 underline"
          >
            Условия
          </button>
        </div>
      </div>
    </div>
  );
};
