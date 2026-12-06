import React, { useEffect, useRef, useState } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';
import { calculateE1RM, formatTime, roundToStep } from '../engine/math';
import { AnimatedNumber } from './AnimatedNumber';
import { BarbellWebGL3D } from './BarbellWebGL3D';
import { PendingSetInfo } from './DynamicIslandBar';
import { CheckIcon, CloseIcon } from './Icons';
import { PrecisionDial } from './PrecisionDial';
import { useRestTimer } from '../hooks/useRestTimerStore';

interface GymFocusModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeProgramTitle: string;
  dayTitle: string;
  nextPendingSet: PendingSetInfo | null;
  completedCount: number;
  totalCount: number;
  dayTonnage: number;
  timerSec?: number;
  timerTotal?: number;
  timerRunning?: boolean;
  startTimer: (sec: number) => void;
  stopTimer: () => void;
  onCompleteSetWithOutcome: (outcome: 'easy' | 'solid' | 'hard', actualReps?: number) => void;
  onAdjustReadiness: (delta: number) => void;
  readinessShift: number;
  hapticsEnabled: boolean;
  soundEnabled: boolean;
  onOpenSummary?: () => void;
}

export const GymFocusModal: React.FC<GymFocusModalProps> = ({
  isOpen,
  onClose,
  activeProgramTitle,
  dayTitle,
  nextPendingSet,
  completedCount,
  totalCount,
  dayTonnage,
  startTimer,
  stopTimer,
  onCompleteSetWithOutcome,
  onAdjustReadiness,
  readinessShift,
  hapticsEnabled,
  soundEnabled,
  onOpenSummary,
}) => {
  const { timerSec, timerTotal, timerRunning } = useRestTimer();
  const [selectedOutcome, setSelectedOutcome] = useState<'easy' | 'solid' | 'hard'>('solid');
  const [customReps, setCustomReps] = useState<number | null>(null);
  const [coachingHint, setCoachingHint] = useState<string | null>(null);

  // Tactile Slide-to-Complete state
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [slideProgress, setSlideProgress] = useState<number>(0);
  const [isSliding, setIsSliding] = useState<boolean>(false);
  const startXRef = useRef<number>(0);
  const maxTravelRef = useRef<number>(200);
  const hapticThresholdFiredRef = useRef<boolean>(false);

  useEffect(() => {
    setSlideProgress(0);
    setIsSliding(false);
    hapticThresholdFiredRef.current = false;
  }, [nextPendingSet?.setKey, isOpen]);

  if (!isOpen) return null;

  const targetReps = nextPendingSet ? customReps ?? nextPendingSet.reps : 0;
  const liveE1RM =
    nextPendingSet && nextPendingSet.weightKg
      ? calculateE1RM(nextPendingSet.weightKg, targetReps)
      : 0;

  const handleCompleteSet = () => {
    if (!nextPendingSet) return;
    NativeiOSBridge.haptic('success', hapticsEnabled);
    if (soundEnabled) NativeiOSBridge.playPlateClank(true, 0.85);

    if (selectedOutcome === 'easy') {
      setCoachingHint(
        nextPendingSet.weightKg
          ? `Запас есть · e1RM ${liveE1RM} кг. Можно держать темп или добавить +2.5%.`
          : 'Отличный темп! Отдохни 60 сек перед следующим подходом.'
      );
    } else if (selectedOutcome === 'hard') {
      setCoachingHint(
        nextPendingSet.weightKg
          ? `Тяжёлый сет (${roundToStep(nextPendingSet.weightKg - 2.5, 2.5, 20)} кг — запасной вариант).`
          : 'Восстанови дыхание 90–120 сек.'
      );
    } else {
      setCoachingHint(
        nextPendingSet.weightKg
          ? `По плану · e1RM ${liveE1RM} кг. Таймер отдыха запущен.`
          : 'Подход засчитан ✓'
      );
    }

    onCompleteSetWithOutcome(selectedOutcome, targetReps);
    setCustomReps(null);
    setSelectedOutcome('solid');
  };

  const onSlideDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    maxTravelRef.current = Math.max(80, rect.width - 62);
    startXRef.current = e.clientX;
    hapticThresholdFiredRef.current = false;
    setIsSliding(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const onSlideMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isSliding) return;
    const dx = Math.max(0, e.clientX - startXRef.current);
    const ratio = Math.min(1, dx / maxTravelRef.current);
    setSlideProgress(ratio);
    if (ratio >= 0.82 && !hapticThresholdFiredRef.current) {
      hapticThresholdFiredRef.current = true;
      NativeiOSBridge.haptic('medium', hapticsEnabled);
    } else if (ratio < 0.72) {
      hapticThresholdFiredRef.current = false;
    }
  };

  const onSlideUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isSliding) return;
    setIsSliding(false);
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    if (slideProgress >= 0.82) {
      setSlideProgress(1);
      handleCompleteSet();
      window.setTimeout(() => setSlideProgress(0), 240);
    } else {
      setSlideProgress(0);
    }
  };

  const timerRatio =
    timerRunning && timerTotal > 0 ? Math.max(0, Math.min(1, timerSec / timerTotal)) : 0;
  const ringR = 54;
  const ringCirc = 2 * Math.PI * ringR;
  const ringOffset = ringCirc * (1 - timerRatio);

  return (
    <div className="fixed inset-0 z-[75] bg-[#07080a] flex flex-col justify-between p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] overflow-y-auto">
      {/* Top Instrument Bar */}
      <div className="flex items-center justify-between gap-3 max-w-xl w-full mx-auto">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.12em] text-[#c8f550] font-semibold">
            <span className="w-2 h-2 rounded-full bg-[#c8f550] ic-timer-breathe" />
            <span>Режим зала</span>
            <span className="text-white/40">·</span>
            <span className="text-white/80">
              {completedCount}/{totalCount}
            </span>
          </div>
          <div className="text-xs text-white/50 truncate mt-0.5">
            {activeProgramTitle} · {dayTitle}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            NativeiOSBridge.haptic('light', hapticsEnabled);
            onClose();
          }}
          aria-label="Выйти из режима зала"
          className="w-9 h-9 rounded-full luma-surface-pill flex items-center justify-center active:scale-90 transition-transform shrink-0"
        >
          <CloseIcon className="w-4 h-4" />
        </button>
      </div>

      {/* Main Instrument Stage */}
      <div className="max-w-xl w-full mx-auto my-auto space-y-3.5 py-3">
        {/* Circular Apple Watch Ultra Rest Timer when resting */}
        {timerRunning && (
          <div className="slate-card rounded-[24px] p-4 flex items-center justify-between gap-4 ic-collapse-in">
            <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
              <svg className="w-28 h-28 -rotate-90" viewBox="0 0 128 128">
                <circle
                  cx="64"
                  cy="64"
                  r={ringR}
                  fill="none"
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="7"
                />
                <circle
                  cx="64"
                  cy="64"
                  r={ringR}
                  fill="none"
                  stroke={timerSec <= 5 ? '#f59e0b' : '#c8f550'}
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringOffset}
                  className="ic-ring-progress"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-mono tabular text-[22px] font-bold text-white leading-none">
                  {formatTime(timerSec)}
                </span>
                <span className="text-[9px] uppercase tracking-widest text-white/45 mt-1">
                  Отдых
                </span>
              </div>
            </div>

            <div className="flex-1 space-y-2">
              <div className="text-xs font-semibold text-white">Отдых между подходами</div>
              <div className="text-[11px] text-white/50">
                {timerSec <= 10 ? 'Подходи к штанге, фокус на технике' : 'Ровное дыхание перед подходом'}
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => startTimer(timerSec + 30)}
                  className="px-3 py-1.5 rounded-xl luma-surface-tile font-mono text-xs font-semibold active:scale-95"
                >
                  +30с
                </button>
                <button
                  type="button"
                  onClick={stopTimer}
                  className="px-3 py-1.5 rounded-xl luma-surface-tile text-xs font-medium text-white/70 active:scale-95"
                >
                  Пропустить
                </button>
              </div>
            </div>
          </div>
        )}

        {nextPendingSet ? (
          <>
            {/* Live 3D Barbell + Large Monospace Weight Readout */}
            {nextPendingSet.weightKg && nextPendingSet.weightKg >= 20 ? (
              <div className="space-y-2.5">
                <BarbellWebGL3D
                  targetWeight={nextPendingSet.weightKg}
                  barbellWeight={nextPendingSet.barbellWeight}
                  title={`${nextPendingSet.exerciseName} · Подход #${nextPendingSet.setNumber}/${nextPendingSet.totalSetsInBlock}`}
                  hapticsEnabled={hapticsEnabled}
                  soundEnabled={soundEnabled}
                  compact
                />
                <div className="grid grid-cols-3 gap-2">
                  <div className="slate-card min-w-0 overflow-hidden rounded-2xl p-2.5 sm:p-3 text-center">
                    <div className="text-[10px] uppercase tracking-wider luma-muted">Вес</div>
                    <div className="font-mono tabular text-xl font-bold luma-title mt-0.5">
                      <AnimatedNumber value={nextPendingSet.weightKg} />
                      <span className="text-[11px] font-sans font-normal luma-muted ml-0.5">кг</span>
                    </div>
                  </div>
                  <div className="slate-card min-w-0 overflow-hidden rounded-2xl p-2.5 sm:p-3 text-center">
                    <div className="text-[10px] uppercase tracking-wider luma-muted">Повторы</div>
                    <div className="font-mono tabular text-xl font-bold luma-title mt-0.5">
                      {targetReps}
                    </div>
                  </div>
                  <div className="slate-card min-w-0 overflow-hidden rounded-2xl p-2.5 sm:p-3 text-center">
                    <div className="text-[10px] uppercase tracking-wider luma-muted">e1RM</div>
                    <div className="font-mono tabular text-xl font-bold text-[#c8f550] mt-0.5">
                      {liveE1RM}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="slate-card rounded-[24px] p-6 text-center space-y-1.5">
                <div className="text-[11px] uppercase tracking-[0.12em] luma-muted">
                  Подход #{nextPendingSet.setNumber} из {nextPendingSet.totalSetsInBlock}
                </div>
                <div className="text-xl font-semibold luma-title">{nextPendingSet.exerciseName}</div>
                <div className="font-mono tabular text-4xl font-bold text-[#c8f550] pt-1">
                  {nextPendingSet.weightKg ? `${nextPendingSet.weightKg} кг × ` : ''}
                  {targetReps}
                </div>
              </div>
            )}

            {/* Tactile Precision Dial for Reps + Monochrome RPE Selector */}
            <div className="slate-card rounded-[22px] p-3.5 space-y-3">
              <PrecisionDial
                label="Факт повторений"
                value={targetReps}
                min={1}
                max={30}
                step={1}
                unit="повт."
                onChange={(v) => setCustomReps(v)}
                hapticsEnabled={hapticsEnabled}
                soundEnabled={soundEnabled}
              />

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'easy', label: 'Легко', sub: 'Есть запас' },
                    { id: 'solid', label: 'По плану', sub: 'Рабочий сет' },
                    { id: 'hard', label: 'Тяжело', sub: 'На пределе' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      NativeiOSBridge.haptic('light', hapticsEnabled);
                      setSelectedOutcome(opt.id);
                    }}
                    className={`py-2 px-2 rounded-xl text-center transition-all active:scale-95 ${
                      selectedOutcome === opt.id ? 'luma-primary-btn' : 'luma-surface-tile'
                    }`}
                  >
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div className="text-[10px] opacity-70 mt-0.5">{opt.sub}</div>
                  </button>
                ))}
              </div>

              {coachingHint && (
                <div className="p-2.5 rounded-xl slate-well text-xs luma-muted flex items-center justify-between gap-2">
                  <span>{coachingHint}</span>
                  {readinessShift > -5 && (
                    <button
                      type="button"
                      onClick={() => {
                        NativeiOSBridge.haptic('medium', hapticsEnabled);
                        onAdjustReadiness(-2.5);
                        setCoachingHint('Нагрузка дня снижена на -2.5%.');
                      }}
                      className="px-2.5 py-1 rounded-lg luma-surface-tile font-mono text-[10px] shrink-0"
                    >
                      -2.5%
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Tactile Slide-to-Complete Slider (Apple Watch / iPhone Style) */}
            <div
              ref={trackRef}
              className="ic-slide-track relative h-14 rounded-2xl overflow-hidden select-none flex items-center"
            >
              {/* Progressive fill */}
              <div
                style={{
                  width: `${Math.min(100, slideProgress * 100 + 14)}%`,
                  transition: isSliding ? 'none' : 'width 0.28s cubic-bezier(0.22, 1, 0.36, 1)',
                }}
                className="absolute inset-y-0 left-0 bg-[#c8f550]/20 pointer-events-none"
              />

              {/* Centered shimmering instruction */}
              <div
                style={{ opacity: Math.max(0, 1 - slideProgress * 1.45) }}
                className="pointer-events-none w-full text-center text-xs font-semibold tracking-[0.01em] text-white/80 pl-14 pr-4 truncate"
              >
                Свайп — закрыть подход #{nextPendingSet.setNumber}
              </div>

              {/* Draggable Thumb */}
              <div
                onPointerDown={onSlideDown}
                onPointerMove={onSlideMove}
                onPointerUp={onSlideUp}
                onPointerCancel={onSlideUp}
                style={{
                  transform: `translate3d(${slideProgress * maxTravelRef.current}px, 0, 0)`,
                  transition: isSliding ? 'none' : 'transform 0.32s cubic-bezier(0.22, 1, 0.36, 1)',
                  touchAction: 'none',
                }}
                className="absolute left-1.5 top-1.5 bottom-1.5 w-12 rounded-xl bg-[#c8f550] text-[#0b0c0e] flex items-center justify-center shadow-lg cursor-grab active:cursor-grabbing z-10"
              >
                <CheckIcon className="w-5 h-5" />
              </div>
            </div>
          </>
        ) : (
          <div className="slate-card rounded-[24px] p-8 text-center space-y-3">
            <div className="mx-auto w-12 h-12 rounded-full bg-emerald-400/15 border border-emerald-400/35 text-emerald-400 flex items-center justify-center">
              <CheckIcon className="w-6 h-6" />
            </div>
            <div className="text-xl font-semibold luma-title">Тренировка закрыта</div>
            <div className="font-mono tabular text-sm text-[#c8f550]">
              Тоннаж: <AnimatedNumber value={dayTonnage} /> кг · {completedCount} подходов
            </div>
            <div className="flex items-center justify-center gap-2 pt-2">
              {onOpenSummary && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSummary();
                  }}
                  className="luma-primary-btn px-5 py-2.5 rounded-xl text-xs font-semibold active:scale-95 transition-transform"
                >
                  Открыть итоги
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="luma-surface-tile px-5 py-2.5 rounded-xl text-xs font-medium active:scale-95 transition-transform"
              >
                К обзору
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Quick Rest Presets Footer */}
      <div className="max-w-xl w-full mx-auto grid grid-cols-3 gap-2">
        {[
          { label: 'Отдых 60с', sec: 60 },
          { label: 'Отдых 3м', sec: 180 },
          { label: 'Отдых 5м', sec: 300 },
        ].map((t) => (
          <button
            key={t.sec}
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              startTimer(t.sec);
            }}
            className="py-3 rounded-2xl luma-surface-pill font-mono text-xs font-semibold active:scale-95 transition-transform"
          >
            {t.label}
          </button>
        ))}
      </div>
    </div>
  );
};
