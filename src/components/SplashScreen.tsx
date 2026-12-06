import React, { useEffect, useState } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';

interface SplashScreenProps {
  isReady: boolean;
  hapticsEnabled?: boolean;
  soundEnabled?: boolean;
  onExitStart?: () => void;
}

const WORDMARK_LETTERS = ['I', 'R', 'O', 'N', '\u00A0', 'C', 'O', 'R', 'E'];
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
  const [bootPct, setBootPct] = useState<number>(0);

  const [isWarmStart] = useState<boolean>(() => {
    try {
      if (typeof sessionStorage === 'undefined') return false;
      const seen = sessionStorage.getItem(WARM_START_KEY) === '1';
      if (!seen) sessionStorage.setItem(WARM_START_KEY, '1');
      return seen;
    } catch {
      return false;
    }
  });

  // Smooth 60/120fps requestAnimationFrame boot curve + synchronized kinetic impact
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setBootPct(100);
      const t = window.setTimeout(() => setMinBeatPassed(true), 100);
      return () => window.clearTimeout(t);
    }

    const totalMs = isWarmStart ? 360 : 880;
    const impactMs = isWarmStart ? 130 : 300;
    const startTime = performance.now();
    let impactTriggered = false;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / totalMs);
      // Smooth ease-out-cubic curve so the counter & ruler glide at 120Hz without jumps
      const eased = 1 - Math.pow(1 - progress, 3);
      setBootPct(Math.round(eased * 100));

      if (!impactTriggered && elapsed >= impactMs) {
        impactTriggered = true;
        setImpactFired(true);
        NativeiOSBridge.haptic('medium', hapticsEnabled);
        if (soundEnabled) {
          NativeiOSBridge.playPlateClank(true, 0.88);
        }
      }

      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setBootPct(100);
        setMinBeatPassed(true);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isWarmStart, hapticsEnabled, soundEnabled]);

  useEffect(() => {
    if (!isReady || !minBeatPassed || phase !== 'enter') return;
    setBootPct(100);
    NativeiOSBridge.haptic('light', hapticsEnabled);
    onExitStart?.();
    setPhase('exit');
    const exitMs = isWarmStart ? 320 : 440;
    const t = window.setTimeout(() => setPhase('done'), exitMs);
    return () => window.clearTimeout(t);
  }, [isReady, minBeatPassed, phase, hapticsEnabled, onExitStart, isWarmStart]);

  if (phase === 'done') return null;

  const isExiting = phase === 'exit';

  return (
    <div
      aria-hidden="true"
      className={`ic-wow-splash fixed inset-0 h-[100dvh] z-[120] select-none overflow-hidden touch-none ${
        isWarmStart ? 'ic-wow-warm' : ''
      } ${isExiting ? 'is-exiting pointer-events-none' : ''}`}
    >
      {/* Top & Bottom Mechanical Titanium Shutters */}
      <div className="ic-shutter-panel ic-shutter-top" />
      <div className="ic-shutter-panel ic-shutter-bottom" />

      {/* Center Horizontal Razor Seam Flash right as shutters unlock */}
      <div className="ic-shutter-seam pointer-events-none" />

      {/* Studio Spotlight Beam */}
      <div className="ic-wow-spotlight pointer-events-none" />

      {/* Top-Right Crisp Boot Counter (Safe-Area Aware) */}
      <div className="ic-wow-telemetry pointer-events-none absolute top-[max(1.1rem,env(safe-area-inset-top))] right-5 z-20 flex items-center font-mono tabular text-[11px] tracking-[0.12em]">
        <span className="inline-flex items-baseline font-semibold opacity-85 min-w-[38px] justify-end">
          {bootPct}
          <span className="opacity-50 ml-0.5">%</span>
        </span>
      </div>

      {/* Center Kinetic Stage */}
      <div className="absolute inset-0 z-10 flex flex-col items-center justify-center px-6">
        <div
          className={`ic-wow-core relative flex flex-col items-center ${
            impactFired ? 'ic-impact-jolt' : ''
          }`}
        >
          {/* Dual GPU-only 1px Kinetic Impact Shockwave Rings */}
          {impactFired && (
            <>
              <div className="ic-impact-ring pointer-events-none" />
              <div className="ic-impact-ring ic-impact-ring-2 pointer-events-none" />
            </>
          )}

          {/* iOS-Safe Hardware-Accelerated Barbell Emblem */}
          <div className="ic-emblem-stage mb-5 flex items-center justify-center">
            <div className="ic-wow-emblem-wrap">
              <svg
                width="68"
                height="30"
                viewBox="0 0 66 30"
                fill="none"
                className="ic-wow-emblem block"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="icWowTitaniumGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="currentColor" stopOpacity="0.82" />
                    <stop offset="50%" stopColor="#ffffff" stopOpacity="1" />
                    <stop offset="100%" stopColor="currentColor" stopOpacity="0.82" />
                  </linearGradient>
                </defs>
                <rect x="5" y="14" width="56" height="2" rx="1" fill="url(#icWowTitaniumGrad)" className="ic-wow-shaft" />
                <rect x="15" y="4" width="5" height="22" rx="2" fill="url(#icWowTitaniumGrad)" className="ic-wow-plate-l1" />
                <rect x="9" y="8" width="3.8" height="14" rx="1.8" fill="url(#icWowTitaniumGrad)" opacity="0.72" className="ic-wow-plate-l2" />
                <rect x="46" y="4" width="5" height="22" rx="2" fill="url(#icWowTitaniumGrad)" className="ic-wow-plate-r1" />
                <rect x="53.2" y="8" width="3.8" height="14" rx="1.8" fill="url(#icWowTitaniumGrad)" opacity="0.72" className="ic-wow-plate-r2" />
              </svg>
            </div>
          </div>

          {/* Crisp Wordmark with iOS-Safe Specular Light Glint */}
          <div className="relative overflow-hidden py-1 px-2">
            <div className="ic-splash-wordmark inline-flex items-center text-[26px] sm:text-[31px] font-semibold leading-none">
              {WORDMARK_LETTERS.map((ch, idx) => (
                <span
                  key={idx}
                  style={{
                    animationDelay: `${(isWarmStart ? 30 : 100) + idx * (isWarmStart ? 10 : 22)}ms`,
                  }}
                  className="ic-splash-char inline-block"
                >
                  {ch}
                </span>
              ))}
            </div>
            <div className="ic-wordmark-glint pointer-events-none" />
          </div>

          {/* Calibrated Precision Ruler driven smoothly by rAF bootPct */}
          <div className="mt-5 w-48 flex flex-col items-center">
            <div className="ic-wow-ruler relative w-36 h-[5px] rounded-full overflow-hidden">
              <div
                style={{ transform: `scaleX(${Math.max(0.04, bootPct / 100)})` }}
                className="ic-wow-ruler-fill h-full w-full rounded-full"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
