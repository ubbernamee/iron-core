import React, { useEffect } from 'react';
import { SparklesIcon } from './Icons';
import { useLandingMotion } from './landing/useLandingMotion';

type ScreenProps = {
  label: string;
  children: React.ReactNode;
  className?: string;
  tilt?: boolean;
  fan?: 'left' | 'center' | 'right';
};

function PhoneFrame({ label, children, className = '', tilt = false, fan }: ScreenProps) {
  return (
    <div
      className={`landing-phone ${className}`}
      role="img"
      aria-label={label}
      data-lp-tilt={tilt ? '' : undefined}
      data-lp-fan={fan}
    >
      <div className="landing-phone__island" />
      <div className="landing-phone__status"><span>9:41</span><span>● ● ▰</span></div>
      <div className="landing-phone__screen">
        {children}
        <div className="landing-phone__glare" aria-hidden="true" />
      </div>
      <div className="landing-phone__home" />
    </div>
  );
}

function WorkoutScreen({ tilt = false, fan }: { tilt?: boolean; fan?: 'left' | 'center' | 'right' }) {
  return (
    <PhoneFrame label="Макет экрана IRON CORE с планом силовой тренировки" tilt={tilt} fan={fan}>
      <div className="landing-phone__eyebrow">ПЛАН · НЕДЕЛЯ 1</div>
      <h3>Силовая база</h3>
      <p className="landing-phone__muted">День A · 4 упражнения</p>
      <div className="landing-phone__exercise landing-phone__exercise--active">
        <span>Приседания со штангой</span><b>4 × 6</b><small>82,5 кг · активный подход</small>
      </div>
      <div className="landing-phone__exercise"><span>Жим лёжа</span><b>4 × 8</b><small>60 кг</small></div>
      <div className="landing-phone__exercise"><span>Тяга штанги</span><b>3 × 8</b><small>52,5 кг</small></div>
      <div className="landing-phone__timer">
        <span><i className="landing-pulse-dot" aria-hidden="true" />Отдых</span>
        <b className="lp-tabular">02:00</b>
        <span>Запустить таймер</span>
      </div>
    </PhoneFrame>
  );
}

function NutritionScreen({ tilt = false, fan }: { tilt?: boolean; fan?: 'left' | 'center' | 'right' }) {
  return (
    <PhoneFrame
      label="Макет экрана IRON CORE с дневником питания"
      className="landing-phone--nutrition"
      tilt={tilt}
      fan={fan}
    >
      <div className="landing-phone__eyebrow">ПИТАНИЕ · СЕГОДНЯ</div>
      <h3>Рацион дня</h3>
      <div className="landing-nutrition-ring">
        <svg className="landing-ring-svg" viewBox="0 0 120 120" aria-hidden="true">
          <circle className="landing-ring-track" cx="60" cy="60" r="50" />
          <circle className="landing-ring-fill" cx="60" cy="60" r="50" data-lp-ring-fill="" />
        </svg>
        <span className="landing-nutrition-ring__value">
          <b className="lp-tabular" data-lp-kcal="">1&nbsp;640</b>
          <small>из 2 200 ккал</small>
        </span>
      </div>
      <div className="landing-macros"><span><b>Белки</b>112 г</span><span><b>Жиры</b>58 г</span><span><b>Углеводы</b>176 г</span></div>
      <div className="landing-phone__meal"><span>Завтрак</span><b>Овсяная каша</b><small>420 ккал</small></div>
      <div className="landing-phone__meal"><span>Обед</span><b>Курица с рисом</b><small>610 ккал</small></div>
    </PhoneFrame>
  );
}

function ProfileScreen({ tilt = false, fan }: { tilt?: boolean; fan?: 'left' | 'center' | 'right' }) {
  return (
    <PhoneFrame
      label="Макет экрана IRON CORE с профилем и облачной синхронизацией"
      className="landing-phone--profile"
      tilt={tilt}
      fan={fan}
    >
      <div className="landing-phone__eyebrow">ПРОФИЛЬ · ДАННЫЕ</div>
      <h3>Твой прогресс</h3>
      <div className="landing-profile-row"><span>Цель</span><b>Сила и выносливость</b></div>
      <div className="landing-profile-row"><span>Программа</span><b>Силовая база</b></div>
      <div className="landing-profile-row"><span>Тренировок</span><b>История занятий</b></div>
      <div className="landing-sync"><i aria-hidden="true" /> Данные хранятся на устройстве</div>
      <div className="landing-data-panel"><div><i /><i /><i /><span>iron core · backup</span></div><b>Резервная копия</b><small>Синхронизация через Supabase</small></div>
    </PhoneFrame>
  );
}

export function LandingPage() {
  const rootRef = useLandingMotion();

  useEffect(() => {
    if (document.getElementById('ic-landing-fonts')) return;
    const link = document.createElement('link');
    link.id = 'ic-landing-fonts';
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Urbanist:wght@400;500;600;700&family=DM+Mono:wght@400;500&display=swap';
    document.head.appendChild(link);
  }, []);

  return (
    <div className="landing-page" ref={rootRef}>
      <a className="landing-skip" href="#main-content">Перейти к содержимому</a>

      <div className="landing-progress-track" aria-hidden="true">
        <div className="landing-progress-fill" data-lp-progress="" />
      </div>

      <header className="landing-header">
        <a className="landing-brand" href="#top" aria-label="IRON CORE — наверх">
          <span className="landing-brand__mark" aria-hidden="true">+</span>
          <span>IRON CORE</span>
        </a>
        <nav className="landing-nav" aria-label="Разделы страницы">
          <a href="#training">Тренировки</a>
          <a href="#nutrition">Питание</a>
          <a href="#data">Данные</a>
        </nav>
        <div className="landing-header__right">
          <span className="landing-counter" data-lp-counter="" aria-hidden="true">
            <i className="landing-counter__dot" />
            <span data-lp-counter-value="">01 / 03</span>
          </span>
          <a className="landing-header__cta" href="/">Открыть приложение <span aria-hidden="true">↗</span></a>
        </div>
      </header>

      <main id="main-content">
        <section className="landing-hero" id="top" data-enter data-lp-section="top">
          <div className="landing-hero__copy">
            <p className="landing-kicker" data-lp-reveal=""><span /> Тренировки и питание в одном приложении</p>
            <h1>
              <span className="lp-mask" data-lp-reveal="">
                <span className="lp-mask__inner">Силовые тренировки.</span>
              </span>
              <span className="lp-mask" data-lp-reveal="" style={{ ['--lp-delay' as string]: '70ms' }}>
                <span className="lp-mask__inner">Питание.</span>
              </span>
              <span className="lp-mask" data-lp-reveal="" style={{ ['--lp-delay' as string]: '140ms' }}>
                <span className="lp-mask__inner"><em className="landing-hero__accent">В одном месте.</em></span>
              </span>
            </h1>
            <p className="landing-hero__lead" data-lp-reveal="" style={{ ['--lp-delay' as string]: '200ms' }}>
              IRON CORE помогает вести программу, рассчитывать рабочие веса и записывать рацион. Данные можно хранить на устройстве.
            </p>
            <a className="landing-button" href="/" data-lp-reveal="" style={{ ['--lp-delay' as string]: '250ms' }}>
              Открыть IRON CORE <span aria-hidden="true">↗</span>
            </a>
            <p className="landing-hero__note" data-lp-reveal="" style={{ ['--lp-delay' as string]: '290ms' }}>
              Приложение для силовых тренировок и учёта питания
            </p>
          </div>
          <div className="landing-hero__visual" role="group" aria-label="Экраны приложения IRON CORE">
            <div className="landing-visual__glow" aria-hidden="true" />
            <WorkoutScreen tilt fan="left" />
            <NutritionScreen tilt fan="center" />
            <ProfileScreen tilt fan="right" />
            <span className="landing-visual__spark landing-visual__spark--one" aria-hidden="true"><SparklesIcon className="w-[1em] h-[1em]" /></span>
            <span className="landing-visual__spark landing-visual__spark--two" aria-hidden="true"><SparklesIcon className="w-[1em] h-[1em]" /></span>
          </div>
          <div className="landing-hero__edge" aria-hidden="true">
            <span>IRON CORE · СИЛОВЫЕ ТРЕНИРОВКИ</span>
            <span data-lp-hero-count="">01 / 03</span>
          </div>
        </section>

        <section className="landing-section landing-section--training" id="training" data-lp-section="training">
          <div className="landing-section__intro">
            <p className="landing-kicker" data-lp-reveal="">01 · ПРОГРАММЫ</p>
            <h2>
              <span className="lp-mask" data-lp-reveal="">
                <span className="lp-mask__inner">План тренировки</span>
              </span>
              <span className="lp-mask" data-lp-reveal="" style={{ ['--lp-delay' as string]: '80ms' }}>
                <span className="lp-mask__inner">с понятными весами.</span>
              </span>
            </h2>
            <p data-lp-reveal="" style={{ ['--lp-delay' as string]: '140ms' }}>
              IRON CORE рассчитывает рабочие веса от одноповторного максимума и помогает отмечать подходы по ходу занятия.
            </p>
            <a className="landing-text-link" href="/" data-lp-reveal="" style={{ ['--lp-delay' as string]: '190ms' }}>
              Перейти к тренировке <span aria-hidden="true">↗</span>
            </a>
          </div>
          <div className="landing-section__art landing-section__art--training lp-grain" data-lp-reveal="training-art">
            <WorkoutScreen tilt />
            <div className="landing-data-chip">
              <span>РАСЧЁТ ВЕСА</span>
              <b>от 1ПМ</b>
              <small>Для каждого упражнения</small>
            </div>
          </div>
        </section>

        <section className="landing-section landing-section--nutrition" id="nutrition" data-lp-section="nutrition">
          <div className="landing-section__art landing-section__art--nutrition lp-grain" data-lp-reveal="nutrition-art">
            <NutritionScreen tilt />
            <div className="landing-recipe-card">
              <span className="landing-recipe-card__icon" aria-hidden="true">◒</span>
              <div><b>Рацион и рецепты</b><small>Дневник питания и КБЖУ</small></div>
              <span aria-hidden="true">↗</span>
            </div>
          </div>
          <div className="landing-section__intro">
            <p className="landing-kicker" data-lp-reveal="">02 · ПИТАНИЕ</p>
            <h2>
              <span className="lp-mask" data-lp-reveal="">
                <span className="lp-mask__inner">Рацион рядом</span>
              </span>
              <span className="lp-mask" data-lp-reveal="" style={{ ['--lp-delay' as string]: '80ms' }}>
                <span className="lp-mask__inner">с планом занятий.</span>
              </span>
            </h2>
            <p data-lp-reveal="" style={{ ['--lp-delay' as string]: '140ms' }}>
              Записывай приёмы пищи, следи за калориями и макронутриентами. Рецепты и список покупок находятся в той же кухонной вкладке.
            </p>
            <a className="landing-text-link" href="/" data-lp-reveal="" style={{ ['--lp-delay' as string]: '190ms' }}>
              Открыть кухню <span aria-hidden="true">↗</span>
            </a>
          </div>
        </section>

        <section className="landing-section landing-section--data" id="data" data-lp-section="data">
          <div className="landing-section__intro">
            <p className="landing-kicker" data-lp-reveal="">03 · ИСТОРИЯ И ДАННЫЕ</p>
            <h2>
              <span className="lp-mask" data-lp-reveal="">
                <span className="lp-mask__inner">Твои занятия</span>
              </span>
              <span className="lp-mask" data-lp-reveal="" style={{ ['--lp-delay' as string]: '80ms' }}>
                <span className="lp-mask__inner">и настройки.</span>
              </span>
            </h2>
            <p data-lp-reveal="" style={{ ['--lp-delay' as string]: '140ms' }}>
              Сохраняй историю тренировок на устройстве. При подключённом Supabase доступны облачная резервная копия и совместный зал.
            </p>
            <a className="landing-text-link" href="/" data-lp-reveal="" style={{ ['--lp-delay' as string]: '190ms' }}>
              Посмотреть приложение <span aria-hidden="true">↗</span>
            </a>
          </div>
          <div className="landing-section__art landing-section__art--data lp-grain" data-lp-reveal="data-art">
            <ProfileScreen tilt />
            <div className="landing-data-grid">
              <div><span>РАСЧЁТЫ</span><b>1ПМ</b></div>
              <div><span>ПЛАНЫ</span><b>Программы</b></div>
              <div><span>ПИТАНИЕ</span><b>КБЖУ</b></div>
              <div><span>СИНХРОНИЗАЦИЯ</span><b>Supabase</b></div>
            </div>
          </div>
        </section>

        <section className="landing-close lp-grain" data-lp-section="close">
          <div>
            <p className="landing-kicker" data-lp-reveal="">IRON CORE</p>
            <h2>
              <span className="lp-mask" data-lp-reveal="">
                <span className="lp-mask__inner">Открой приложение</span>
              </span>
              <span className="lp-mask" data-lp-reveal="" style={{ ['--lp-delay' as string]: '80ms' }}>
                <span className="lp-mask__inner">и начни с плана.</span>
              </span>
            </h2>
          </div>
          <a className="landing-button landing-button--magnet" href="/" data-lp-magnet="">
            Открыть IRON CORE <span aria-hidden="true">↗</span>
          </a>
          <span className="landing-close__plus" aria-hidden="true">+</span>
        </section>
      </main>
      <footer className="landing-footer">
        <a className="landing-brand" href="#top">
          <span className="landing-brand__mark" aria-hidden="true">+</span>
          <span>IRON CORE</span>
        </a>
        <span>
          <a href="/?legal=privacy">Политика</a> · <a href="/?legal=consent">Согласие на ПДн</a> ·{' '}
          <a href="/?legal=terms">Пользовательское соглашение</a> ·{' '}
          <a href="mailto:support@ironcore.app">support@ironcore.app</a>
        </span>
        <a href="/">Перейти в приложение <span aria-hidden="true">↗</span></a>
      </footer>
    </div>
  );
}
