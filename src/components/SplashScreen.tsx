import React, { useEffect, useMemo, useState } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';

interface SplashScreenProps {
  isReady: boolean;
  hapticsEnabled?: boolean;
  onExitStart?: () => void;
}

const WORDMARK_LETTERS = ['I', 'R', 'O', 'N', '\u00A0', 'C', 'O', 'R', 'E'];

const SPLASH_SLOGANS = [
  'Сила в системе',
  'Без лишнего. Только вес.',
  'Тяжелее, чем вчера',
  'Дисциплина решает всё',
  'Каждый подход имеет значение',
];

const WARM_START_KEY = 'ironcore_splash_warm_v1';

export const SplashScreen: React.FC<SplashScreenProps> = React.memo(({
  isReady,
  hapticsEnabled = false,
  onExitStart,
}) => {
  const [phase, setPhase] = useState<'enter' | 'exit' | 'done'>('enter');
  const [minBeatPassed, setMinBeatPassed] = useState(false);

  const isWarmStart = useMemo(() => {
    try {
      if (typeof sessionStorage === 'undefined') return false;
      const seen = sessionStorage.getItem(WARM_START_KEY) === '1';
      if (!seen) sessionStorage.setItem(WARM_START_KEY, '1');
      return seen;
    } catch {
      return false;
    }
  }, []);

  const slogan = useMemo(() => {
    const idx = Math.floor(Math.random() * SPLASH_SLOGANS.length);
    return SPLASH_SLOGANS[idx];
  }, []);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const minDelay = prefersReduced ? 140 : isWarmStart ? 360 : 880;
    const t = window.setTimeout(() => setMinBeatPassed(true), minDelay);
    return () => window.clearTimeout(t);
  }, [isWarmStart]);

  useEffect(() => {
    if (!isReady || !minBeatPassed || phase !== 'enter') return;
    NativeiOSBridge.haptic('light', hapticsEnabled);
    onExitStart?.();
    setPhase('exit');
    const exitMs = isWarmStart ? 280 : 420;
    const t = window.setTimeout(() => setPhase('done'), exitMs);
    return () => window.clearTimeout(t);
  }, [isReady, minBeatPassed, phase, hapticsEnabled, onExitStart, isWarmStart]);

  if (phase === 'done') return null;

  return (
    <div
      aria-hidden="true"
      className={`ic-splash-overlay fixed inset-0 z-[120] flex flex-col items-center justify-center select-none overflow-hidden ${
        isWarmStart ? 'ic-splash-warm' : ''
      } ${phase === 'exit' ? 'ic-splash-exit pointer-events-none' : ''}`}
    >
      {/* Whisper-quiet radial studio light */}
      <div className="ic-splash-glow pointer-events-none" />

      <div className="ic-splash-core relative z-10 flex flex-col items-center px-6">
        {/* Precision Kinetic Barbell Monolith Emblem with Titanium Sheen */}
        <div className="mb-5 flex items-center justify-center">
          <svg
            width="60"
            height="28"
            viewBox="0 0 60 28"
            fill="none"
            className="ic-splash-emblem overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="icTitaniumSheen" x1="-100%" y1="0%" x2="200%" y2="100%">
                <stop offset="0%" stopColor="currentColor" stopOpacity="0.82" />
                <stop offset="44%" stopColor="currentColor" stopOpacity="0.82" />
                <stop offset="50%" stopColor="#ffffff" stopOpacity="1" />
                <stop offset="56%" stopColor="currentColor" stopOpacity="0.82" />
                <stop offset="100%" stopColor="currentColor" stopOpacity="0.82" />
                <animate
                  attributeName="x1"
                  from="-120%"
                  to="120%"
                  dur="0.75s"
                  begin="0.22s"
                  fill="freeze"
                />
                <animate
                  attributeName="x2"
                  from="0%"
                  to="240%"
                  dur="0.75s"
                  begin="0.22s"
                  fill="freeze"
                />
              </linearGradient>
            </defs>
            <rect
              x="5"
              y="13"
              width="50"
              height="2"
              rx="1"
              fill="url(#icTitaniumSheen)"
              className="ic-splash-shaft"
            />
            <rect
              x="14"
              y="4"
              width="4.5"
              height="20"
              rx="2"
              fill="url(#icTitaniumSheen)"
              className="ic-splash-plate-l1"
            />
            <rect
              x="8.5"
              y="7.5"
              width="3.5"
              height="13"
              rx="1.75"
              fill="url(#icTitaniumSheen)"
              opacity="0.7"
              className="ic-splash-plate-l2"
            />
            <rect
              x="41.5"
              y="4"
              width="4.5"
              height="20"
              rx="2"
              fill="url(#icTitaniumSheen)"
              className="ic-splash-plate-r1"
            />
            <rect
              x="48"
              y="7.5"
              width="3.5"
              height="13"
              rx="1.75"
              fill="url(#icTitaniumSheen)"
              opacity="0.7"
              className="ic-splash-plate-r2"
            />
          </svg>
        </div>

        {/* Staggered Letter-by-Letter Kinetic Wordmark with Metallic Sheen */}
        <div className="overflow-hidden py-1">
          <div className="ic-splash-wordmark inline-flex items-center text-[25px] sm:text-[29px] font-semibold leading-none">
            {WORDMARK_LETTERS.map((ch, idx) => (
              <span
                key={idx}
                style={{ animationDelay: `${(isWarmStart ? 40 : 110) + idx * (isWarmStart ? 14 : 28)}ms` }}
                className="ic-splash-char inline-block"
              >
                {ch}
              </span>
            ))}
          </div>
        </div>

        {/* Calibrated Hardware Progress Rail + Grounded Slogan */}
        <div className="mt-5 w-44 flex flex-col items-center gap-2.5">
          <div className="ic-splash-rail relative w-32 h-[2px] rounded-full overflow-hidden">
            <div className={`ic-splash-bar h-full rounded-full ${isReady ? 'is-ready' : ''}`} />
          </div>

          <div className="h-4 flex items-center justify-center overflow-hidden">
            <span className="ic-splash-context text-[11px] font-medium tracking-[0.06em] uppercase whitespace-nowrap">
              {slogan}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
});
