import React, { useEffect, useMemo, useState } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';
import { AnimatedNumber } from './AnimatedNumber';

interface SplashScreenProps {
  isReady: boolean;
  hapticsEnabled?: boolean;
  soundEnabled?: boolean;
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

const WARM_START_KEY = 'ironcore_splash_warm_v2';

export const SplashScreen: React.FC<SplashScreenProps> = React.memo(({
  isReady,
  hapticsEnabled = false,
  soundEnabled = false,
  onExitStart,
}) => {
  const [phase, setPhase] = useState<'enter' | 'exit' | 'done'>('enter');
  const [minBeatPassed, setMinBeatPassed] = useState(false);
  const [impactFired, setImpactFired] = useState(false);
  const [bootPct, setBootPct] = useState<number>(12);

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

  // Precision Boot Telemetry odometer sequence + Kinetic Impact trigger
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setBootPct(100);
      const t = window.setTimeout(() => setMinBeatPassed(true), 140);
      return () => window.clearTimeout(t);
    }

    const impactDelay = isWarmStart ? 150 : 340;
    const midDelay = isWarmStart ? 110 : 220;
    const highDelay = isWarmStart ? 240 : 620;
    const minDelay = isWarmStart ? 440 : 1040;

    const tMid = window.setTimeout(() => setBootPct(48), midDelay);
    const tImpact = window.setTimeout(() => {
      setImpactFired(true);
      setBootPct(84);
      NativeiOSBridge.haptic('medium', hapticsEnabled);
      if (soundEnabled) {
        NativeiOSBridge.playPlateClank(true, 0.88);
      }
    }, impactDelay);
    const tHigh = window.setTimeout(() => setBootPct(100), highDelay);
    const tMin = window.setTimeout(() => setMinBeatPassed(true), minDelay);

    return () => {
      window.clearTimeout(tMid);
      window.clearTimeout(tImpact);
      window.clearTimeout(tHigh);
      window.clearTimeout(tMin);
    };
  }, [isWarmStart, hapticsEnabled, soundEnabled]);

  // Mechanical Titanium Shutter Exit once data is hydrated & choreography finishes
  useEffect(() => {
    if (!isReady || !minBeatPassed || phase !== 'enter') return;
    setBootPct(100);
    NativeiOSBridge.haptic('light', hapticsEnabled);
    onExitStart?.();
    setPhase('exit');
    const exitMs = isWarmStart ? 360 : 520;
    const t = window.setTimeout(() => setPhase('done'), exitMs);
    return () => window.clearTimeout(t);
  }, [isReady, minBeatPassed, phase, hapticsEnabled, onExitStart, isWarmStart]);

  if (phase === 'done') return null;

  const isExiting = phase === 'exit';

  return (
    <div
      aria-hidden="true"
      className={`ic-wow-splash fixed inset-0 z-[120] select-none overflow-hidden ${
        isWarmStart ? 'ic-wow-warm' : ''
      } ${isExiting ? 'is-exiting pointer-events-none' : ''}`}
    >
      {/* Top & Bottom Mechanical Titanium Shutters (split cleanly along horizontal centerline) */}
      <div className="ic-shutter-panel ic-shutter-top" />
      <div className="ic-shutter-panel ic-shutter-bottom" />

      {/* Center Horizontal Razor Seam Flash right as shutters unlock */}
      <div className="ic-shutter-seam pointer-events-none" />

      {/* Diagonal Studio Spotlight Beam sweeping out of deep OLED black */}
      <div className="ic-wow-spotlight pointer-events-none" />

      {/* Precision Boot Telemetry HUD (Top-Right Corner) */}
      <div className="ic-wow-telemetry pointer-events-none fixed top-[max(1.1rem,env(safe-area-inset-top))] right-5 z-20 flex items-center gap-2.5 font-mono tabular text-[10px] tracking-[0.14em] uppercase">
        <span className="opacity-50">
          {bootPct >= 100 && isReady ? 'READY' : 'CALIBRATING'}
        </span>
        <span className="inline-flex items-baseline font-semibold opacity-90 min-w-[34px] justify-end">
          <AnimatedNumber value={bootPct} />
          <span className="opacity-55 ml-0.5">%</span>
        </span>
      </div>

      {/* Center Kinetic Stage */}
      <div className="fixed inset-0 z-10 flex flex-col items-center justify-center px-6">
        <div
          className={`ic-wow-core relative flex flex-col items-center ${
            impactFired ? 'ic-impact-jolt' : ''
          }`}
        >
          {/* 1px Kinetic Impact Shockwave Ring */}
          {impactFired && <div className="ic-impact-ring pointer-events-none" />}

          {/* 3D Perspective Unfold from Vertical Edge-On Line -> Full Barbell */}
          <div className="ic-emblem-stage mb-5 flex items-center justify-center">
            <svg
              width="66"
              height="30"
              viewBox="0 0 66 30"
              fill="none"
              className="ic-wow-emblem overflow-visible"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="icWowTitaniumSheen" x1="-100%" y1="0%" x2="200%" y2="100%">
                  <stop offset="0%" stopColor="currentColor" stopOpacity="0.78" />
                  <stop offset="44%" stopColor="currentColor" stopOpacity="0.78" />
                  <stop offset="50%" stopColor="#ffffff" stopOpacity="1" />
                  <stop offset="56%" stopColor="currentColor" stopOpacity="0.78" />
                  <stop offset="100%" stopColor="currentColor" stopOpacity="0.78" />
                  <animate
                    attributeName="x1"
                    from="-130%"
                    to="130%"
                    dur="0.82s"
                    begin="0.28s"
                    fill="freeze"
                  />
                  <animate
                    attributeName="x2"
                    from="0%"
                    to="250%"
                    dur="0.82s"
                    begin="0.28s"
                    fill="freeze"
                  />
                </linearGradient>
              </defs>

              {/* Center Shaft */}
              <rect
                x="5"
                y="14"
                width="56"
                height="2"
                rx="1"
                fill="url(#icWowTitaniumSheen)"
                className="ic-wow-shaft"
              />
              {/* Left Inner Plate (slams inward) */}
              <rect
                x="15"
                y="4"
                width="5"
                height="22"
                rx="2"
                fill="url(#icWowTitaniumSheen)"
                className="ic-wow-plate-l1"
              />
              {/* Left Outer Plate */}
              <rect
                x="9"
                y="8"
                width="3.8"
                height="14"
                rx="1.8"
                fill="url(#icWowTitaniumSheen)"
                opacity="0.72"
                className="ic-wow-plate-l2"
              />
              {/* Right Inner Plate (slams inward) */}
              <rect
                x="46"
                y="4"
                width="5"
                height="22"
                rx="2"
                fill="url(#icWowTitaniumSheen)"
                className="ic-wow-plate-r1"
              />
              {/* Right Outer Plate */}
              <rect
                x="53.2"
                y="8"
                width="3.8"
                height="14"
                rx="1.8"
                fill="url(#icWowTitaniumSheen)"
                opacity="0.72"
                className="ic-wow-plate-r2"
              />
            </svg>
          </div>

          {/* Staggered Spotlight-Lit Titanium Wordmark */}
          <div className="overflow-hidden py-1">
            <div className="ic-splash-wordmark inline-flex items-center text-[26px] sm:text-[31px] font-semibold leading-none">
              {WORDMARK_LETTERS.map((ch, idx) => (
                <span
                  key={idx}
                  style={{
                    animationDelay: `${(isWarmStart ? 50 : 150) + idx * (isWarmStart ? 14 : 26)}ms`,
                  }}
                  className="ic-splash-char inline-block"
                >
                  {ch}
                </span>
              ))}
            </div>
          </div>

          {/* Calibrated Precision Ruler + Slogan */}
          <div className="mt-5 w-48 flex flex-col items-center gap-2.5">
            <div className="ic-wow-ruler relative w-36 h-[5px] rounded-full overflow-hidden">
              <div
                style={{ transform: `scaleX(${Math.max(0.08, bootPct / 100)})` }}
                className="ic-wow-ruler-fill h-full w-full rounded-full"
              />
            </div>

            <div className="h-4 flex items-center justify-center overflow-hidden">
              <span className="ic-splash-context text-[11px] font-medium tracking-[0.07em] uppercase whitespace-nowrap">
                {slogan}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
