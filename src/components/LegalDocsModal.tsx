import React, { useEffect, useState } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';
import { closeLegalDocs, LegalTabId, useProStore } from '../stores/proStore';
import { CloseIcon } from './Icons';

interface LegalDocsModalProps {
  hapticsEnabled: boolean;
}

export const LegalDocsModal: React.FC<LegalDocsModalProps> = ({ hapticsEnabled }) => {
  const { isLegalOpen, legalTab } = useProStore();
  const [tab, setTab] = useState<LegalTabId>(legalTab);

  useEffect(() => {
    setTab(legalTab);
  }, [legalTab, isLegalOpen]);

  if (!isLegalOpen) return null;

  return (
    <div
      style={{ backgroundColor: 'var(--ic-surface)' }}
      className="fixed inset-0 z-[118] flex flex-col pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]"
    >
      <div className="max-w-xl w-full mx-auto px-4 pb-3 flex items-center justify-between gap-3 border-b border-[var(--ic-card-border)]">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] ic-signal-text font-semibold">
            IRON CORE · ПРАВОВАЯ ИНФОРМАЦИЯ
          </div>
          <h2 className="text-lg font-semibold luma-title">Документы и поддержка</h2>
        </div>
        <button
          type="button"
          onClick={() => {
            NativeiOSBridge.haptic('light', hapticsEnabled);
            closeLegalDocs();
          }}
          aria-label="Закрыть"
          className="w-9 h-9 rounded-full luma-surface-pill flex items-center justify-center active:scale-90 transition-transform"
        >
          <CloseIcon className="w-4 h-4" />
        </button>
      </div>

      <div className="max-w-xl w-full mx-auto px-4 pt-3">
        <div className="slate-well rounded-full p-1 grid grid-cols-3 gap-1 border border-[var(--ic-card-border)]">
          {([
            { id: 'privacy', label: 'Приватность' },
            { id: 'terms', label: 'Оферта' },
            { id: 'subscription', label: 'Подписка' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('light', hapticsEnabled);
                setTab(t.id);
              }}
              className={`py-1.5 rounded-full text-[11px] font-semibold transition-all ${
                tab === t.id ? 'ic-mono-pill-active luma-title' : 'luma-muted'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto ios-scroll-container max-w-xl w-full mx-auto px-4 py-4 space-y-3 text-xs luma-muted leading-relaxed">
        {tab === 'privacy' && (
          <div className="slate-card rounded-[20px] p-4 space-y-2.5">
            <h3 className="text-sm font-semibold luma-title">Политика конфиденциальности</h3>
            <p>
              <strong className="luma-title">Локальное хранение по умолчанию:</strong> дневник тренировок, 1ПМ, питание, фото формы и видео подходов хранятся локально на вашем устройстве (IndexedDB и приватный OPFS-сейф).
            </p>
            <p>
              <strong className="luma-title">Облако и шифрование:</strong> при включении синхронизации данные передаются по HTTPS в защищённое хранилище Supabase с привязкой к вашей учётной записи (RLS). Бэкапы поддерживают сквозное шифрование AES-256-GCM.
            </p>
            <p>
              <strong className="luma-title">Никакой рекламы и трекеров:</strong> приложение не содержит рекламных SDK и не продаёт данные третьим лицам. Технические отчёты об ошибках автоматически очищаются от email, токенов и паролей перед отправкой.
            </p>
          </div>
        )}

        {tab === 'terms' && (
          <div className="slate-card rounded-[20px] p-4 space-y-2.5">
            <h3 className="text-sm font-semibold luma-title">Пользовательское соглашение (Оферта)</h3>
            <p>
              IRON CORE является инструментом учёта силовых тренировок и питания. Расчёты 1ПМ, LVP, индекса усталости ACWR и КБЖУ носят информационный характер и не заменяют консультацию врача или тренера.
            </p>
            <p>
              Пользователь самостоятельно оценивает своё физическое состояние и безопасность выполняемых упражнений.
            </p>
          </div>
        )}

        {tab === 'subscription' && (
          <div className="slate-card rounded-[20px] p-4 space-y-2.5">
            <h3 className="text-sm font-semibold luma-title">Условия подписки и отмена</h3>
            <p>
              <strong className="luma-title">Пробный период:</strong> годовой тариф включает 7 дней бесплатного тестирования. Вы можете отменить подписку до окончания пробного периода без списания средств.
            </p>
            <p>
              <strong className="luma-title">Отмена в любой момент:</strong> управление и отмена подписки доступны в 1 клик в личном кабинете платёжного провайдера (или в «Настройки Apple ID → Подписки» при покупке через App Store). Доступ к PRO сохраняется до конца оплаченного периода.
            </p>
            <p>
              <strong className="luma-title">Квоты AI:</strong> тариф PRO включает 180 AI-сканирований еды и программ в календарный месяц (бесплатный тариф — 10 сканов в месяц).
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
