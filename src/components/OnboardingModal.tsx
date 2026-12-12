import React, { useMemo, useState } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';
import { SeasonPhase, TrainingProgram } from '../types';
import { CheckIcon } from './Icons';
import { PrecisionDial } from './PrecisionDial';

export interface OnboardingCalibrationResult {
  name: string;
  gender: 'male' | 'female';
  bodyweightKg: number;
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
  const [gender, setGender] = useState<'male' | 'female'>('male');
  const [bodyweightKg, setBodyweightKg] = useState(initialBodyweight || 78);
  const [seasonPhase, setSeasonPhase] = useState<SeasonPhase>('maintain');
  const [bench1RM, setBench1RM] = useState(initialBench || 100);
  const [squat1RM, setSquat1RM] = useState(initialSquat || 130);
  const [deadlift1RM, setDeadlift1RM] = useState(initialDeadlift || 150);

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

  const targetKcal = useMemo(() => {
    const base = Math.round(bodyweightKg * (gender === 'female' ? 28 : 31));
    if (seasonPhase === 'bulk') return base + 320;
    if (seasonPhase === 'cut') return Math.max(1450, base - 380);
    return base;
  }, [bodyweightKg, gender, seasonPhase]);

  const targetProtein = Math.round(bodyweightKg * 2.0);

  if (!isOpen) return null;

  return (
    <div
      style={{ backgroundColor: 'var(--ic-surface)' }}
      className="fixed inset-0 z-[115] flex flex-col justify-between p-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] overflow-y-auto"
    >
      {/* Top Progress Rail */}
      <div className="max-w-md w-full mx-auto space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] ic-signal-text font-semibold">
            IRON CORE 8.0 · КАЛИБРОВКА {step}/3
          </span>
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              onSkip();
            }}
            className="text-xs luma-muted hover:opacity-100"
          >
            Пропустить
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className={`h-1 rounded-full transition-colors ${
                n <= step ? 'bg-[var(--ic-accent)]' : 'bg-[var(--ic-card-border)]'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Main Calibration Body */}
      <div className="max-w-md w-full mx-auto my-auto py-5 space-y-5">
        {step === 1 && (
          <div className="space-y-4">
            <div>
              <h2 className="text-2xl font-semibold tracking-[-0.03em] luma-title">
                Настроим систему под тебя
              </h2>
              <p className="text-xs luma-muted mt-1">
                Займёт 15 секунд — пересчитаем рабочие веса, DOTS и норму КБЖУ.
              </p>
            </div>

            <div className="space-y-2.5">
              <input
                type="text"
                placeholder="Твоё имя (необязательно)"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full slate-well rounded-xl px-3.5 py-2.5 text-base luma-title focus:outline-none"
              />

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
                    }}
                    className={`py-2.5 rounded-xl text-xs font-semibold transition-all ${
                      gender === g.id ? 'bg-[var(--ic-accent)] text-[var(--ic-accent-fg)]' : 'slate-well luma-muted'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>

              <PrecisionDial
                label="Вес тела"
                value={bodyweightKg}
                min={40}
                max={160}
                step={0.5}
                unit="кг"
                onChange={setBodyweightKg}
                hapticsEnabled={hapticsEnabled}
              />

              <div className="grid grid-cols-3 gap-1.5">
                {([
                  { id: 'bulk', label: 'Набор' },
                  { id: 'maintain', label: 'Сила / Норма' },
                  { id: 'cut', label: 'Сушка' },
                ] as const).map((ph) => (
                  <button
                    key={ph.id}
                    type="button"
                    onClick={() => {
                      NativeiOSBridge.haptic('light', hapticsEnabled);
                      setSeasonPhase(ph.id);
                    }}
                    className={`py-2.5 rounded-xl text-[11px] font-semibold transition-all ${
                      seasonPhase === ph.id
                        ? 'bg-[var(--ic-accent)] text-[var(--ic-accent-fg)]'
                        : 'slate-well luma-muted'
                    }`}
                  >
                    {ph.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div>
              <h2 className="text-2xl font-semibold tracking-[-0.03em] luma-title">
                Ориентиры 1ПМ
              </h2>
              <p className="text-xs luma-muted mt-1">
                Прокрути линейки под свои максимумы — программы сразу пересчитают проценты.
              </p>
            </div>

            <div className="space-y-2.5">
              <PrecisionDial
                label="Жим лёжа (1ПМ)"
                value={bench1RM}
                min={30}
                max={260}
                step={2.5}
                unit="кг"
                onChange={setBench1RM}
                hapticsEnabled={hapticsEnabled}
              />
              <PrecisionDial
                label="Присед со штангой (1ПМ)"
                value={squat1RM}
                min={40}
                max={340}
                step={2.5}
                unit="кг"
                onChange={setSquat1RM}
                hapticsEnabled={hapticsEnabled}
              />
              <PrecisionDial
                label="Становая тяга (1ПМ)"
                value={deadlift1RM}
                min={50}
                max={380}
                step={2.5}
                unit="кг"
                onChange={setDeadlift1RM}
                hapticsEnabled={hapticsEnabled}
              />
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[var(--ic-accent-soft)] border border-[var(--ic-accent-border)] ic-signal-text flex items-center justify-center">
              <CheckIcon className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-2xl font-semibold tracking-[-0.03em] luma-title">
                Система откалибрована
              </h2>
              <p className="text-xs luma-muted mt-1">
                Всё готово к первой тренировке. Любой параметр можно изменить в любой момент.
              </p>
            </div>

            <div className="slate-card rounded-[20px] p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="luma-muted">Сумма SBD</span>
                <span className="font-mono tabular font-bold ic-signal-text">
                  {Math.round(bench1RM + squat1RM + deadlift1RM)} кг
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="luma-muted">Стартовый цикл</span>
                <span className="font-semibold luma-title truncate max-w-[60%]">
                  {recommendedProgram?.title || 'Базовый цикл'}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="luma-muted">Суточная цель</span>
                <span className="font-mono tabular font-semibold luma-title">
                  {targetKcal} ккал · Б {targetProtein} г
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Action Bar */}
      <div className="max-w-md w-full mx-auto flex items-center gap-2">
        {step > 1 && (
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              setStep((s) => (s === 3 ? 2 : 1));
            }}
            className="px-5 py-3.5 rounded-2xl luma-surface-tile text-xs font-semibold luma-title active:scale-95"
          >
            Назад
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            NativeiOSBridge.haptic('medium', hapticsEnabled);
            if (step < 3) {
              setStep((s) => (s === 1 ? 2 : 3));
            } else {
              onComplete({
                name: name.trim() || 'Атлет',
                gender,
                bodyweightKg,
                seasonPhase,
                bench1RM,
                squat1RM,
                deadlift1RM,
                recommendedProgramId: recommendedProgram?.id || programs[0]?.id || '',
              });
            }
          }}
          className="flex-1 py-3.5 rounded-2xl luma-primary-btn text-xs font-semibold active:scale-[0.98] transition-transform"
        >
          {step < 3 ? 'Далее' : 'Запустить IRON CORE 8.0'}
        </button>
      </div>
    </div>
  );
};
