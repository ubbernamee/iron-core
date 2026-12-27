import React, { useEffect, useState } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';
import { closeLegalDocs, LegalTabId, useProStore } from '../stores/proStore';
import { CloseIcon } from './Icons';

export const LEGAL_OPERATOR = {
  fullName: '[ФИО]',
  email: '[email]',
  domain: '[домен]',
  effectiveDate: '09.01.2027',
} as const;

interface LegalDocsModalProps {
  hapticsEnabled: boolean;
}

const DOC_TABS = [
  { id: 'terms', label: 'Соглашение' },
  { id: 'privacy', label: 'Политика' },
  { id: 'consent', label: 'Согласие' },
] as const;

export const LegalDocsModal: React.FC<LegalDocsModalProps> = ({ hapticsEnabled }) => {
  const { isLegalOpen, legalTab } = useProStore();
  const [tab, setTab] = useState<LegalTabId>(legalTab === 'subscription' ? 'terms' : legalTab);

  useEffect(() => {
    setTab(legalTab === 'subscription' ? 'terms' : legalTab);
  }, [legalTab, isLegalOpen]);

  if (!isLegalOpen) return null;

  const { fullName, email, domain, effectiveDate } = LEGAL_OPERATOR;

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
        <div className="slate-well rounded-full p-1 grid grid-cols-3 gap-1 border border-[var(--ic-card-border)]">
          {DOC_TABS.map((t) => (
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
        {tab === 'terms' && (
          <div className="slate-card rounded-[20px] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold luma-title">Пользовательское соглашение</h3>
              <span className="font-mono text-[10px] luma-muted shrink-0">
                Редакция от {effectiveDate}
              </span>
            </div>

            <div className="space-y-1">
              <div className="font-semibold luma-title">1. Общие положения</div>
              <p>
                1.1. Настоящее Пользовательское соглашение регулирует отношения между физическим
                лицом {fullName} («Администрация»), предоставляющим доступ к веб-приложению Iron
                Core по адресу https://{domain} («Сервис»), и пользователем («Пользователь»).
              </p>
              <p>
                1.2. Использование Сервиса и регистрация означают полное принятие условий
                Соглашения.
              </p>
              <p>
                1.3. Сервис предназначен для лиц старше 18 лет (либо используется с согласия
                законных представителей).
              </p>
              <p>
                1.4. На этапе открытого бета-тестирования Сервис предоставляется бесплатно.
                Соглашение не является публичной офертой на оказание платных услуг.
              </p>
            </div>

            <div className="space-y-1">
              <div className="font-semibold luma-title">2. Функционал Сервиса</div>
              <p>
                2.1. Сервис является инструментом для ведения дневника тренировок, расчета рабочих
                весов (1ПМ), 3D-визуализации штанги и нагрузки мышц, совместных тренировок (Co-op)
                и учета питания (КБЖУ).
              </p>
              <p>
                2.2. Сервис предоставляется по принципу «как есть» (as is). Администрация не
                гарантирует бесперебойную работу и отсутствие ошибок в период беты.
              </p>
            </div>

            <div className="space-y-1">
              <div className="font-semibold luma-title">
                3. Медицинский дисклеймер и ограничение ответственности
              </div>
              <p>
                3.1. Сервис не является медицинским изделием, не оказывает медицинских услуг и не
                заменяет консультацию врача или тренера.
              </p>
              <p>
                3.2. Все расчеты весов, программы, показатели восстановления, 3D-визуализации и
                данные по питанию носят исключительно справочный характер.
              </p>
              <p>
                3.3. Пользователь самостоятельно оценивает состояние своего здоровья.
                Администрация не несет ответственности за травмы, ухудшение здоровья или иной вред,
                возникший при использовании Сервиса.
              </p>
            </div>

            <div className="space-y-1">
              <div className="font-semibold luma-title">4. Права и обязанности</div>
              <p>
                4.1. Пользователь обязуется не предпринимать попыток взлома, парсинга или нарушения
                работы Сервиса.
              </p>
              <p>
                4.2. Все элементы дизайна, код, 3D-модели и тексты принадлежат Администрации.
              </p>
            </div>

            <div className="space-y-1">
              <div className="font-semibold luma-title">5. Контакты</div>
              <p>
                Контакты: {email}. Соглашение регулируется законодательством РФ.
              </p>
            </div>
          </div>
        )}

        {tab === 'privacy' && (
          <div className="slate-card rounded-[20px] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold luma-title">
                Политика обработки персональных данных
              </h3>
              <span className="font-mono text-[10px] luma-muted shrink-0">
                Редакция от {effectiveDate}
              </span>
            </div>

            <div className="space-y-1">
              <div className="font-semibold luma-title">1. Общие положения</div>
              <p>
                1.1. Политика разработана в соответствии с 152-ФЗ «О персональных данных» для
                сервиса Iron Core (https://{domain}).
              </p>
              <p>
                1.2. Оператор ПДн: физическое лицо {fullName}, e-mail: {email}.
              </p>
            </div>

            <div className="space-y-1">
              <div className="font-semibold luma-title">2. Собираемые данные</div>
              <ul className="list-disc pl-4 space-y-1">
                <li>Учетные данные: e-mail, имя/никнейм.</li>
                <li>
                  Данные тренировок и профиля: подходы, веса, программы, антропометрия (рост, вес —
                  при добровольном вводе), дневник питания (КБЖУ).
                </li>
                <li>
                  Технические данные: cookie, localStorage/IndexedDB для офлайн-работы, IP-адрес,
                  тип браузера/устройства, дата и время принятия согласий.
                </li>
              </ul>
              <p className="pt-1">
                Оператор не собирает специальные категории ПДн (медицинские диагнозы и сведения о
                заболеваниях).
              </p>
            </div>

            <div className="space-y-1">
              <div className="font-semibold luma-title">3. Цели обработки</div>
              <p>
                Регистрация, синхронизация прогресса, работа Co-op режима, техподдержка и
                безопасность.
              </p>
            </div>

            <div className="space-y-1">
              <div className="font-semibold luma-title">4. Хранение и защита</div>
              <p>
                Базы данных граждан РФ размещаются на серверах в РФ. Применяется шифрование HTTPS и
                разграничение доступа. Передача третьим лицам не осуществляется, кроме случаев,
                предусмотренных законом РФ.
              </p>
            </div>

            <div className="space-y-1">
              <div className="font-semibold luma-title">5. Удаление данных</div>
              <p>
                Данные хранятся до удаления аккаунта. Пользователь может удалить аккаунт и все
                данные в «Настройки» -&gt; «Удалить аккаунт и данные» или написав на {email}{' '}
                (удаление в течение 10 рабочих дней).
              </p>
            </div>
          </div>
        )}

        {tab === 'consent' && (
          <div className="slate-card rounded-[20px] p-4 space-y-3">
            <h3 className="text-sm font-semibold luma-title">
              Согласие на обработку персональных данных
            </h3>
            <p>
              Я свободно, своей волей и в своем интересе даю согласие физическому лицу {fullName}{' '}
              (Оператор сервиса Iron Core, https://{domain}, e-mail: {email}) на обработку моих
              персональных данных:
            </p>
            <p>
              1. Перечень: e-mail, имя/никнейм, данные о тренировках, параметрах тела (рост, вес) и
              питании, технические данные (cookie, IP-адрес, метаданные сессии).
            </p>
            <p>
              2. Цели: создание аккаунта, работа функционала Iron Core, облачная синхронизация,
              режим Co-op и техподдержка.
            </p>
            <p>
              3. Действия: сбор, запись, систематизация, накопление, хранение (на серверах в РФ),
              уточнение, использование, обезличивание, блокирование и удаление (включая
              автоматизированную обработку).
            </p>
            <p>
              4. Срок и отзыв: действует до удаления аккаунта в настройках Сервиса или направления
              письменного отзыва на {email}.
            </p>
            <p>
              Подтверждаю, что ознакомлен(а) с Политикой обработки персональных данных сервиса Iron
              Core.
            </p>
          </div>
        )}

        <div className="slate-card rounded-[20px] p-4 space-y-1.5 border border-[var(--ic-card-border)]">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] luma-muted font-semibold">
            Оператор и поддержка
          </div>
          <p className="luma-title font-medium">{fullName}</p>
          <p className="text-[11px] luma-muted">
            https://{domain} · {email}
          </p>
        </div>
      </div>
    </div>
  );
};
