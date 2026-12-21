import React, { useEffect, useState } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';
import { closeLegalDocs, LegalTabId, useProStore } from '../stores/proStore';
import { CloseIcon } from './Icons';

interface LegalDocsModalProps {
  hapticsEnabled: boolean;
}

const OPERATOR_NAME =
  (import.meta.env.VITE_LEGAL_OPERATOR_NAME as string | undefined)?.trim() ||
  'Администрация сервиса IRON CORE (реквизиты самозанятого / ИП указываются до старта платных подписок)';
const OPERATOR_INN = (import.meta.env.VITE_LEGAL_INN as string | undefined)?.trim() || '';
const SUPPORT_EMAIL =
  (import.meta.env.VITE_SUPPORT_EMAIL as string | undefined)?.trim() || 'support@ironcore.app';
const SUPPORT_TG_URL =
  (import.meta.env.VITE_SUPPORT_TG_URL as string | undefined)?.trim() || '';
const EFFECTIVE_DATE = '12 декабря 2026 г.';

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
      className="fixed inset-0 z-[123] flex flex-col pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]"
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
        <div className="slate-well rounded-full p-1 grid grid-cols-4 gap-1 border border-[var(--ic-card-border)]">
          {([
            { id: 'privacy', label: 'Приватность' },
            { id: 'consent', label: 'Согласие' },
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
              className={`py-1.5 rounded-full text-[11px] font-semibold transition-colors ${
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
          <div className="slate-card rounded-[20px] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold luma-title">Политика конфиденциальности</h3>
              <span className="font-mono text-[10px] luma-muted">Ред. от {EFFECTIVE_DATE}</span>
            </div>

            <p>
              Настоящая Политика составлена в соответствии с требованиями Федерального закона от
              27.07.2006 № 152-ФЗ «О персональных данных» и определяет порядок обработки и защиты
              данных пользователей веб-приложения IRON CORE.
            </p>

            <div className="space-y-1">
              <div className="font-semibold luma-title">1. Какие данные обрабатываются</div>
              <p>
                <strong className="luma-title">Локально на устройстве:</strong> дневник тренировок,
                рабочие веса, замеры тела, дневник питания, выбранный аватар, а также фото и видео
                техники хранятся непосредственно в памяти вашего устройства.
              </p>
              <p>
                <strong className="luma-title">При входе в аккаунт (Google / Apple / Email):</strong>{' '}
                адрес электронной почты, технический идентификатор учётной записи и синхронизируемые
                записи тренировок. Пароли от Google или Apple сервис не получает и не хранит.
              </p>
            </div>

            <div className="space-y-1">
              <div className="font-semibold luma-title">2. Цели обработки и защита данных</div>
              <p>
                Данные используются исключительно для работы приложения, облачной синхронизации
                между вашими устройствами, восстановления резервных копий и технической поддержки.
                Передача осуществляется по защищённому протоколу HTTPS; доступ к облачным записям
                ограничен на уровне учётной записи владельца.
              </p>
              <p>
                Приложение не содержит рекламных трекеров и не продаёт персональные данные третьим
                лицам. Автоматические технические отчёты о сбоях очищаются от email, токенов и
                личных заметок до отправки.
              </p>
            </div>

            <div className="space-y-1">
              <div className="font-semibold luma-title">3. Права пользователя и удаление данных</div>
              <p>
                Вы вправе в любой момент экспортировать свои данные (Настройки → Данные → Бэкап),
                отозвать согласие на обработку и запросить полное удаление учётной записи и облачных
                данных, написав в поддержку. Запрос исполняется в срок до 10 рабочих дней.
              </p>
            </div>
          </div>
        )}

        
        {tab === 'consent' && (
          <section className="space-y-3">
            <h3 className="text-sm font-semibold luma-title">
              Согласие на обработку персональных данных
            </h3>
            <p>
              Настоящим я, действуя свободно, своей волей и в своём интересе, в соответствии со ст. 9
              Федерального закона от 27.07.2006 № 152-ФЗ «О персональных данных», даю согласие
              Оператору ({OPERATOR_NAME}
              {OPERATOR_INN ? `, ИНН ${OPERATOR_INN}` : ''}) на обработку моих персональных данных
              при использовании веб-приложения и PWA IRON CORE.
            </p>
            <p className="font-semibold luma-title">1. Перечень данных</p>
            <p>
              Адрес электронной почты, имя/псевдоним, аватар профиля, антропометрические параметры
              (вес, рост, пол, возраст), дневник тренировок и питания, а также технические данные
              сессии и файлы cookie (при наличии согласия в баннере cookie).
            </p>
            <p className="font-semibold luma-title">2. Цели и способы обработки</p>
            <p>
              Регистрация и авторизация, расчёт тренировочных весов и норм КБЖУ, облачная
              синхронизация между устройствами, техническая поддержка и улучшение стабильности
              сервиса. Обработка осуществляется автоматизированным способом (сбор, запись,
              систематизация, хранение, обновление, обезличивание, удаление).
            </p>
            <p className="font-semibold luma-title">3. Срок действия и отзыв</p>
            <p>
              Согласие действует до момента удаления аккаунта или отзыва согласия. Вы можете
              отозвать согласие в любой момент, написав на{' '}
              <a href={`mailto:${SUPPORT_EMAIL}`} className="underline ic-signal-text">
                {SUPPORT_EMAIL}
              </a>{' '}
              или удалив данные в настройках приложения.
            </p>
          </section>
        )}

        {tab === 'terms' && (
          <div className="slate-card rounded-[20px] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold luma-title">Публичная оферта и соглашение</h3>
              <span className="font-mono text-[10px] luma-muted">Ред. от {EFFECTIVE_DATE}</span>
            </div>

            <p>
              Настоящий документ является официальным предложением (публичной офертой в смысле
              ст. 437 ГК РФ) на использование веб-приложения IRON CORE. Начало использования сервиса
              или регистрация аккаунта означает полное принятие условий настоящей Оферты.
            </p>

            <div className="space-y-1">
              <div className="font-semibold luma-title">1. Предмет соглашения</div>
              <p>
                Оператор предоставляет Пользователю право использования функционала IRON CORE для
                ведения дневника силовых тренировок, расчёта рабочих весов, учёта питания и анализа
                собственного прогресса на условиях простой неисключительной лицензии.
              </p>
            </div>

            <div className="space-y-1">
              <div className="font-semibold luma-title">2. Отказ от медицинской ответственности</div>
              <p>
                IRON CORE не является медицинским изделием и не оказывает медицинских или
                тренерских услуг. Все расчёты рабочих весов, максимумов (1ПМ), нагрузки и КБЖУ носят
                исключительно справочный характер. Пользователь самостоятельно оценивает состояние
                своего здоровья, технику и безопасность упражнений и обязуется проконсультироваться
                с врачом при наличии противопоказаний.
              </p>
            </div>

            <div className="space-y-1">
              <div className="font-semibold luma-title">3. Интеллектуальные права и ограничения</div>
              <p>
                Дизайн, программный код, 3D-материалы и структура программ тренировок принадлежат
                правообладателю IRON CORE. Запрещается копирование, декомпиляция, автоматизированный
                парсинг и коммерческая перепродажа доступа к сервису без письменного согласия.
              </p>
            </div>

            <div className="space-y-1">
              <div className="font-semibold luma-title">4. Ограничение ответственности</div>
              <p>
                Сервис предоставляется по принципу «как есть» (as is). Оператор принимает разумные
                меры для бесперебойной работы, но не несёт ответственности за сбои связи, потерю
                локальных данных при очистке кэша браузера без включённой синхронизации или бэкапа.
              </p>
            </div>
          </div>
        )}

        {tab === 'subscription' && (
          <div className="slate-card rounded-[20px] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold luma-title">Условия подписки и возврата</h3>
              <span className="font-mono text-[10px] luma-muted">Ред. от {EFFECTIVE_DATE}</span>
            </div>

            <div className="space-y-1">
              <div className="font-semibold luma-title">1. Закрытая бета и тарифы</div>
              <p>
                В период закрытого бета-тестирования расширенные функции предоставляются бесплатно.
                Актуальная стоимость, состав тарифа PRO и лимиты распознавания по фото указываются
                на экране оформления подписки непосредственно перед оплатой.
              </p>
            </div>

            <div className="space-y-1">
              <div className="font-semibold luma-title">2. Пробный период и автопродление</div>
              <p>
                Если выбранный тариф включает бесплатный пробный период, вы можете отменить подписку
                до его окончания без списания средств. При наличии автопродления списание происходит
                автоматически за 24 часа до конца оплаченного периода, если подписка не отменена
                заранее.
              </p>
            </div>

            <div className="space-y-1">
              <div className="font-semibold luma-title">3. Отмена подписки и возврат средств</div>
              <p>
                Отменить подписку можно в любой момент в личном кабинете платёжного провайдера (или
                в «Настройки Apple ID → Подписки» при оформлении через App Store). После отмены
                доступ к функциям PRO сохраняется до конца оплаченного срока.
              </p>
              <p>
                Возврат денежных средств за неиспользованный период или при технической ошибке
                списания осуществляется в соответствии с Законом РФ «О защите прав потребителей» по
                обращению в поддержку с указанием email аккаунта и даты платежа (срок рассмотрения —
                до 10 календарных дней).
              </p>
            </div>
          </div>
        )}

        {/* Operator details & Support */}
        <div className="slate-card rounded-[20px] p-4 space-y-2 border border-[var(--ic-card-border)]">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] luma-muted font-semibold">
            Оператор и поддержка
          </div>
          <p className="luma-title font-medium">{OPERATOR_NAME}</p>
          {OPERATOR_INN && <p className="font-mono text-[11px]">ИНН: {OPERATOR_INN}</p>}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="px-3 py-1.5 rounded-xl luma-surface-tile luma-title text-[11px] font-medium"
            >
              {SUPPORT_EMAIL}
            </a>
            {SUPPORT_TG_URL && (
              <a
                href={SUPPORT_TG_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-xl luma-surface-tile luma-title text-[11px] font-medium"
              >
                Поддержка в Telegram
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
