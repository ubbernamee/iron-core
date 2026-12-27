import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';
import { SeasonPhase, TrainingProgram } from '../types';
import { getOnboardingHeightCm, saveOnboardingHeightCm } from '../utils/onboardingTour';
import { clampOnBlur, parseNumericDraft, sanitizeNumericDraft } from '../utils/numericInput';
import { ErrorBoundary } from './ErrorBoundary';

const DepthScannerCanvas = lazy(() =>
  import('./DepthScannerCanvas').then((m) => ({ default: m.DepthScannerCanvas }))
);

export interface OnboardingCalibrationResult {
  name: string;
  gender: 'male' | 'female';
  bodyweightKg: number;
  heightCm?: number;
  seasonPhase: SeasonPhase;
  bench1RM: number;
  squat1RM: number;
  deadlift1RM: number;
  recommendedProgramId: string;
}

interface OnboardingModalProps {
  isOpen: boolean;
  programs: TrainingProgram[];
  initialName: string;
  initialGender?: 'male' | 'female';
  initialBodyweight: number;
  initialBench: number;
  initialSquat: number;
  initialDeadlift: number;
  hapticsEnabled: boolean;
  onComplete: (result: OnboardingCalibrationResult) => void;
  onSkip: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  isOpen,
  programs,
  initialName,
  initialGender = 'male',
  initialBodyweight,
  initialBench,
  initialSquat,
  initialDeadlift,
  hapticsEnabled,
  onComplete,
  onSkip,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState(initialName === 'Атлет' ? '' : initialName);
  const [gender, setGender] = useState<'male' | 'female'>(initialGender);
  const [seasonPhase, setSeasonPhase] = useState<SeasonPhase>('maintain');
  const [heightCm, setHeightCm] = useState(() => getOnboardingHeightCm(178));
  const [bodyweightKg, setBodyweightKg] = useState(initialBodyweight || 78);
  const [squat1RM, setSquat1RM] = useState(initialSquat || 130);
  const [bench1RM, setBench1RM] = useState(initialBench || 100);
  const [deadlift1RM, setDeadlift1RM] = useState(initialDeadlift || 150);

  const [heightDraft, setHeightDraft] = useState(() => String(getOnboardingHeightCm(178)));
  const [bwDraft, setBwDraft] = useState(() => String(initialBodyweight || 78));
  const [squatDraft, setSquatDraft] = useState(() => String(initialSquat || 130));
  const [benchDraft, setBenchDraft] = useState(() => String(initialBench || 100));
  const [deadliftDraft, setDeadliftDraft] = useState(() => String(initialDeadlift || 150));

  // Light impulse & virtual light direction for DepthScannerCanvas
  const [pulseSeq, setPulseSeq] = useState(0);
  const [lightBias, setLightBias] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const triggerPulse = (x = 0, y = 0) => {
    setLightBias({ x, y });
    setPulseSeq((s) => s + 1);
  };

  const recommendedProgram = useMemo(() => {
    if (programs.length === 0) return null;
    if (seasonPhase === 'bulk') {
      return programs.find((p) => /гипертроф|масс|ppl|сплит/i.test(p.title)) || programs[0];
    }
    if (seasonPhase === 'cut') {
      return programs.find((p) => /фулбоди|full|верх|сушк/i.test(p.title)) || programs[0];
    }
    return programs.find((p) => /сил|жим|шейко|wendler|5\/3\/1/i.test(p.title)) || programs[0];
  }, [programs, seasonPhase]);

  const liveSquat = parseNumericDraft(squatDraft) ?? squat1RM;
  const liveBench = parseNumericDraft(benchDraft) ?? bench1RM;
  const liveDeadlift = parseNumericDraft(deadliftDraft) ?? deadlift1RM;
  const sbdTotal = Math.round(liveSquat + liveBench + liveDeadlift);

  const commitHeight = () => {
    const next = clampOnBlur(heightDraft, { min: 130, max: 230, fallback: heightCm, integer: true });
    setHeightCm(next);
    setHeightDraft(String(next));
    return next;
  };
  const commitBw = () => {
    const next = clampOnBlur(bwDraft, { min: 35, max: 200, fallback: bodyweightKg });
    setBodyweightKg(next);
    setBwDraft(String(next));
    return next;
  };
  const commitSquat = () => {
    const next = clampOnBlur(squatDraft, { min: 20, max: 380, fallback: squat1RM });
    setSquat1RM(next);
    setSquatDraft(String(next));
    return next;
  };
  const commitBench = () => {
    const next = clampOnBlur(benchDraft, { min: 20, max: 280, fallback: bench1RM });
    setBench1RM(next);
    setBenchDraft(String(next));
    return next;
  };
  const commitDeadlift = () => {
    const next = clampOnBlur(deadliftDraft, { min: 20, max: 420, fallback: deadlift1RM });
    setDeadlift1RM(next);
    setDeadliftDraft(String(next));
    return next;
  };

  // Sync saved gender when reopening calibration from Settings
  useEffect(() => {
    if (isOpen) {
      setGender(initialGender);
    }
  }, [isOpen, initialGender]);

  // Lock document scroll while Phase 1 is open (removes native iOS right scroll indicator)
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const docEl = document.documentElement;
    const body = document.body;
    const prevDocOverflow = docEl.style.overflow;
    const prevDocOverscroll = docEl.style.overscrollBehavior;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyOverscroll = body.style.overscrollBehavior;
    docEl.style.overflow = 'hidden';
    docEl.style.overscrollBehavior = 'none';
    body.style.overflow = 'hidden';
    body.style.overscrollBehavior = 'none';
    return () => {
      docEl.style.overflow = prevDocOverflow;
      docEl.style.overscrollBehavior = prevDocOverscroll;
      body.style.overflow = prevBodyOverflow;
      body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 h-[100dvh] z-[115] bg-black text-white flex flex-col justify-between overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Калибровка профиля IRON CORE"
      data-onboarding-phase="1"
    >
      {/* Background 2.5D pure WebGL Depth Scanner (zero Three.js, zero backdrop-blur) */}
      <ErrorBoundary moduleName="DepthScanner" fallback={<div className="absolute inset-0 z-0 bg-black" />}>
        <Suspense fallback={<div className="absolute inset-0 z-0 bg-black" />}>
          <DepthScannerCanvas
            gender={gender}
            pulseSeq={pulseSeq}
            lightBiasX={lightBias.x}
            lightBiasY={lightBias.y}
          />
        </Suspense>
      </ErrorBoundary>

      {/* Top Safe-Area Chrome — strictly above top vignette (z-20) */}
      <div className="relative z-20 w-full max-w-md mx-auto px-5 pt-[max(1rem,env(safe-area-inset-top))] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-[#cfe8ff]/90" aria-hidden="true" />
          <span
            className="font-mono text-[10px] uppercase tracking-[0.18em] text-white/90 font-semibold"
            style={{ textShadow: '0 1px 6px rgba(0,0,0,0.85)' }}
          >
            Калибровка · {step}/3
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            NativeiOSBridge.haptic('light', hapticsEnabled);
            onSkip();
          }}
          className="px-3.5 py-1.5 rounded-full border border-white/25 bg-black/80 text-xs font-medium text-white/90 hover:text-white hover:bg-black/95 active:scale-[0.97] transition-transform"
        >
          Пропустить
        </button>
      </div>

      {/* Bottom Compact Calibration Card (zero backdrop-blur over WebGL) */}
      <div className="relative z-20 w-full max-w-md mx-auto px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] shrink-0">
        <div className="max-h-[calc(100dvh-5.5rem)] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden rounded-[24px] border border-white/15 bg-[#0b0e13]/95 p-4 space-y-3.5 shadow-[0_20px_60px_rgba(0,0,0,0.85)]">
          {/* Progress rail */}
          <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className={`h-0.5 rounded-full transition-colors ${
                  n <= step ? 'bg-[#cfe8ff]' : 'bg-white/15'
                }`}
              />
            ))}
          </div>

          {step === 1 && (
            <div className="space-y-3">
              <div>
                <h2 className="text-[19px] font-semibold tracking-[-0.025em] text-white leading-tight">
                  Профиль и цель
                </h2>
                <p className="text-xs text-white/60 mt-0.5">
                  Модель и фаза цикла.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {([
                  { id: 'male', label: 'Мужчина' },
                  { id: 'female', label: 'Женщина' },
                ] as const).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      NativeiOSBridge.haptic('light', hapticsEnabled);
                      setGender(g.id);
                      triggerPulse(g.id === 'male' ? -0.35 : 0.35, 0.15);
                    }}
                    className={`py-2.5 rounded-xl text-xs font-semibold border transition-colors ${
                      gender === g.id
                        ? 'bg-white text-[#0b0d11] border-white'
                        : 'bg-[#141820] text-white/70 border-white/10 hover:text-white'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {([
                  { id: 'bulk', label: 'Набор', bias: -0.4 },
                  { id: 'maintain', label: 'Сила', bias: 0 },
                  { id: 'cut', label: 'Сушка', bias: 0.4 },
                ] as const).map((ph) => (
                  <button
                    key={ph.id}
                    type="button"
                    onClick={() => {
                      NativeiOSBridge.haptic('light', hapticsEnabled);
                      setSeasonPhase(ph.id);
                      triggerPulse(ph.bias, 0.25);
                    }}
                    className={`py-2 rounded-xl text-xs font-medium border transition-colors ${
                      seasonPhase === ph.id
                        ? 'bg-[#cfe8ff]/15 text-[#cfe8ff] border-[#cfe8ff]/50'
                        : 'bg-[#141820] text-white/65 border-white/10 hover:text-white'
                    }`}
                  >
                    {ph.label}
                  </button>
                ))}
              </div>

              <input
                type="text"
                placeholder="Имя (необязательно)"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#141820] px-3.5 py-2.5 text-base text-white placeholder:text-white/35 focus:outline-none focus:border-[#cfe8ff]/50"
              />
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <div>
                <h2 className="text-[19px] font-semibold tracking-[-0.025em] text-white leading-tight">
                  Базовые параметры
                </h2>
                <p className="text-xs text-white/60 mt-0.5">
                  Для DOTS и нормы КБЖУ.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block rounded-xl border border-white/10 bg-[#141820] px-3 py-2.5">
                  <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-white/50">
                    Рост (см)
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={heightDraft}
                    onChange={(e) => {
                      setHeightDraft(sanitizeNumericDraft(e.target.value, false));
                      triggerPulse(-0.25, 0.35);
                    }}
                    onBlur={commitHeight}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                    }}
                    className="mt-1 w-full bg-transparent text-base font-mono font-semibold text-white tabular-nums focus:outline-none"
                  />
                </label>

                <label className="block rounded-xl border border-white/10 bg-[#141820] px-3 py-2.5">
                  <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-white/50">
                    Вес (кг)
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={bwDraft}
                    onChange={(e) => {
                      setBwDraft(sanitizeNumericDraft(e.target.value, true));
                      triggerPulse(0.25, -0.15);
                    }}
                    onBlur={commitBw}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                    }}
                    className="mt-1 w-full bg-transparent text-base font-mono font-semibold text-white tabular-nums focus:outline-none"
                  />
                </label>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <div className="flex items-end justify-between gap-2">
                <div>
                  <h2 className="text-[19px] font-semibold tracking-[-0.025em] text-white leading-tight">
                    Рабочие максимумы
                  </h2>
                  <p className="text-xs text-white/60 mt-0.5">
                    База для процентов и блинов.
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-[#cfe8ff] tabular-nums shrink-0">
                  Σ {sbdTotal} кг
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <label className="block rounded-xl border border-white/10 bg-[#141820] px-2.5 py-2">
                  <span className="block font-mono text-[10px] uppercase tracking-[0.1em] text-white/50">
                    Присед
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={squatDraft}
                    onChange={(e) => {
                      setSquatDraft(sanitizeNumericDraft(e.target.value, true));
                      triggerPulse(-0.45, -0.4);
                    }}
                    onBlur={commitSquat}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                    }}
                    className="mt-1 w-full bg-transparent text-base font-mono font-semibold text-white tabular-nums focus:outline-none"
                  />
                </label>

                <label className="block rounded-xl border border-white/10 bg-[#141820] px-2.5 py-2">
                  <span className="block font-mono text-[10px] uppercase tracking-[0.1em] text-white/50">
                    Жим
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={benchDraft}
                    onChange={(e) => {
                      setBenchDraft(sanitizeNumericDraft(e.target.value, true));
                      triggerPulse(0, 0.3);
                    }}
                    onBlur={commitBench}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                    }}
                    className="mt-1 w-full bg-transparent text-base font-mono font-semibold text-white tabular-nums focus:outline-none"
                  />
                </label>

                <label className="block rounded-xl border border-white/10 bg-[#141820] px-2.5 py-2">
                  <span className="block font-mono text-[10px] uppercase tracking-[0.1em] text-white/50">
                    Тяга
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={deadliftDraft}
                    onChange={(e) => {
                      setDeadliftDraft(sanitizeNumericDraft(e.target.value, true));
                      triggerPulse(0.45, -0.35);
                    }}
                    onBlur={commitDeadlift}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                    }}
                    className="mt-1 w-full bg-transparent text-base font-mono font-semibold text-white tabular-nums focus:outline-none"
                  />
                </label>
              </div>
            </div>
          )}

          {/* Action Bar */}
          <div className="flex items-center gap-2 pt-0.5">
            {step > 1 && (
              <button
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', hapticsEnabled);
                  setStep((s) => (s === 3 ? 2 : 1));
                }}
                className="px-4 py-3 rounded-xl border border-white/10 bg-[#141820] text-xs font-semibold text-white/80 hover:text-white active:scale-[0.97] transition-transform"
              >
                Назад
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('medium', hapticsEnabled);
                if (step < 3) {
                  if (step === 2) {
                    commitHeight();
                    commitBw();
                  }
                  setStep((s) => (s === 1 ? 2 : 3));
                  triggerPulse(0, step === 1 ? 0.15 : -0.2);
                } else {
                  const finalHeight = commitHeight();
                  const finalBw = commitBw();
                  const finalSquat = commitSquat();
                  const finalBench = commitBench();
                  const finalDeadlift = commitDeadlift();
                  saveOnboardingHeightCm(finalHeight);
                  onComplete({
                    name: name.trim() || 'Атлет',
                    gender,
                    bodyweightKg: finalBw,
                    heightCm: finalHeight,
                    seasonPhase,
                    bench1RM: finalBench,
                    squat1RM: finalSquat,
                    deadlift1RM: finalDeadlift,
                    recommendedProgramId: recommendedProgram?.id || programs[0]?.id || '',
                  });
                }
              }}
              className="flex-1 py-3 rounded-xl bg-white text-[#0b0d11] text-xs font-semibold active:scale-[0.98] transition-transform"
            >
              {step < 3 ? 'Далее' : 'Начать инструктаж'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
