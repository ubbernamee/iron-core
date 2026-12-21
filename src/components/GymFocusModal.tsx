import React, { useEffect, useRef, useState } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';
import { calculateE1RM, formatTime, roundToStep } from '../engine/math';
import { useRestTimer } from '../hooks/useRestTimerStore';
import { useEdgeSwipeBack } from '../hooks/useEdgeSwipeBack';
import { isMotionSensorSupported, requestMotionSensorPermission, SensorVbtSnapshot, startSensorVbtSession } from '../services/motionSensors';
import { evaluateWarmupAutoRegulation, WarmupAutoRegResult } from '../engine/lvpEngine';
import { recordLvpMeasurement, telemetry80Store } from '../stores/appExternalStores';
import { AnimatedNumber } from './AnimatedNumber';
import { BarbellWebGL3D } from './BarbellWebGL3D';
import { PendingSetInfo } from './DynamicIslandBar';
import { CheckIcon, ChevronLeftIcon, CloseIcon } from './Icons';
import { PrecisionDial } from './PrecisionDial';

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
  gender?: 'male' | 'female';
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
  gender = 'male',
}) => {
  const { timerSec, timerTotal, timerRunning } = useRestTimer();
  const [selectedOutcome, setSelectedOutcome] = useState<'easy' | 'solid' | 'hard'>('solid');
  const [customReps, setCustomReps] = useState<number | null>(null);
  const [coachingHint, setCoachingHint] = useState<string | null>(null);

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

  const slideProgressRef = useRef<number>(0);
  const [sensorActive, setSensorActive] = useState(false);
  const [sensorVbt, setSensorVbt] = useState<SensorVbtSnapshot>({
    repsCount: 0,
    lastRepVelocityMs: 0,
    peakVelocityMs: 0,
    liveAccelG: 0,
    phase: 'idle',
  });
  const [sensorHint, setSensorHint] = useState<string>('');
  const [lvpInsight, setLvpInsight] = useState<WarmupAutoRegResult | null>(null);

  useEffect(() => {
    if (!isOpen || !sensorActive) return;
    const stop = startSensorVbtSession((snap) => {
      setSensorVbt(snap);
      if (snap.repsCount > 0 && snap.lastRepVelocityMs >= 0.15 && nextPendingSet?.weightKg && nextPendingSet.weightKg >= 20) {
        const estBase1RM =
          nextPendingSet.effectivePct > 25
            ? Math.round(nextPendingSet.weightKg / (nextPendingSet.effectivePct / 100))
            : Math.round(nextPendingSet.weightKg * 1.25);
        const samples = telemetry80Store.getSnapshot().lvpSamples;
        const insight = evaluateWarmupAutoRegulation(
          samples,
          nextPendingSet.exerciseName,
          nextPendingSet.weightKg,
          snap.lastRepVelocityMs,
          estBase1RM
        );
        setLvpInsight(insight);
      }
    });
    return () => stop();
  }, [isOpen, sensorActive, nextPendingSet?.exerciseName, nextPendingSet?.weightKg, nextPendingSet?.effectivePct]);

  useEffect(() => {
    if (!isOpen && sensorActive) setSensorActive(false);
  }, [isOpen, sensorActive]);

  const handleToggleSensorVbt = async () => {
    NativeiOSBridge.haptic('light', hapticsEnabled);
    if (sensorActive) {
      setSensorActive(false);
      setSensorHint('');
      return;
    }
    if (!isMotionSensorSupported()) {
      setSensorHint('Акселерометр недоступен на этом устройстве');
      return;
    }
    const ok = await requestMotionSensorPermission();
    if (!ok) {
      setSensorHint('Разреши доступ к датчикам движения в iOS');
      return;
    }
    setSensorVbt({ repsCount: 0, lastRepVelocityMs: 0, peakVelocityMs: 0, liveAccelG: 0, phase: 'idle' });
    setSensorHint('');
    setSensorActive(true);
  };
  const edgeSwipe = useEdgeSwipeBack({ enabled: isOpen, onBack: onClose, hapticsEnabled });

  if (!isOpen) return null;

  const targetReps = nextPendingSet ? customReps ?? nextPendingSet.reps : 0;
  const liveE1RM =
    nextPendingSet && nextPendingSet.weightKg
      ? calculateE1RM(nextPendingSet.weightKg, targetReps)
      : 0;

  const handleCompleteSet = () => {
    if (!nextPendingSet) return;
    NativeiOSBridge.haptic('success', hapticsEnabled);

    if (selectedOutcome === 'easy') {
      setCoachingHint(
        nextPendingSet.weightKg
          ? `Запас есть · e1RM ${liveE1RM} кг. Можно добавить +2.5%`
          : 'Отличный темп · отдых 60с'
      );
    } else if (selectedOutcome === 'hard') {
      setCoachingHint(
        nextPendingSet.weightKg
          ? `На пределе · запасной вес ${roundToStep(nextPendingSet.weightKg - 2.5, 2.5, 20)} кг`
          : 'Восстанови дыхание 90–120с'
      );
    } else {
      setCoachingHint(
        nextPendingSet.weightKg
          ? `По плану · e1RM ${liveE1RM} кг`
          : 'Подход засчитан'
      );
    }

    if (sensorActive && sensorVbt.peakVelocityMs >= 0.15 && nextPendingSet.weightKg && nextPendingSet.weightKg >= 20) {
      recordLvpMeasurement(nextPendingSet.exerciseName, nextPendingSet.weightKg, sensorVbt.peakVelocityMs);
    }
    setLvpInsight(null);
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
    slideProgressRef.current = 0;
    setIsSliding(true);
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {}
  };

  const onSlideMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isSliding) return;
    const dx = Math.max(0, e.clientX - startXRef.current);
    const ratio = Math.min(1, dx / maxTravelRef.current);
    slideProgressRef.current = ratio;
    setSlideProgress(ratio);
    if (ratio >= 0.82 && !hapticThresholdFiredRef.current) {
      hapticThresholdFiredRef.current = true;
      NativeiOSBridge.haptic('heavy', hapticsEnabled);
    }
  };

  const onSlideUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isSliding) return;
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}
    setIsSliding(false);
    if (slideProgressRef.current >= 0.78) {
      slideProgressRef.current = 1;
      setSlideProgress(1);
      handleCompleteSet();
      window.setTimeout(() => {
        slideProgressRef.current = 0;
        setSlideProgress(0);
      }, 220);
    } else {
      slideProgressRef.current = 0;
      setSlideProgress(0);
    }
  };

  const timerRatio = timerTotal > 0 ? Math.max(0, Math.min(1, timerSec / timerTotal)) : 0;
  const isFinalCountdown = timerRunning && timerSec <= 10;

  return (
    <div
      {...edgeSwipe.handlers}
      style={{ backgroundColor: 'var(--ic-surface)', ...edgeSwipe.style }}
      className="fixed inset-0 z-[75] flex flex-col justify-between p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] overflow-y-auto"
    >
      {edgeSwipe.dragX > 10 && (
        <div
          aria-hidden="true"
          style={{ opacity: Math.min(1, edgeSwipe.dragX / 72) }}
          className="ic-edge-swipe-pill fixed left-2 top-1/2 -translate-y-1/2 z-50 pointer-events-none"
        >
          <ChevronLeftIcon className="w-4 h-4" />
        </div>
      )}
      {/* Top Swiss Industrial HUD Header */}
      <div className="max-w-xl w-full mx-auto space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] font-semibold">
              <span
                className={`w-2 h-2 rounded-full ic-timer-breathe ${
                  isFinalCountdown ? 'bg-[#ff5a1f]' : 'bg-[var(--ic-accent)]'
                }`}
              />
              <span className="ic-signal-text">РЕЖИМ ЗАЛА</span>
              <span className="opacity-35">/</span>
              <span className="luma-title tabular-nums">
                {completedCount} ИЗ {totalCount}
              </span>
            </div>
            <div className="text-xs luma-muted truncate mt-0.5">
              {activeProgramTitle} · {dayTitle}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleToggleSensorVbt()}
              className={`px-2.5 h-9 rounded-full font-mono text-[10px] font-semibold active:scale-95 transition-[transform,background-color,border-color,color] ${
                sensorActive
                  ? 'bg-[var(--ic-accent)] text-[var(--ic-accent-fg)]'
                  : 'luma-surface-pill luma-muted'
              }`}
              title="Датчик скорости и повторов на iPhone"
            >
              {sensorActive ? 'Датчик · ВКЛ' : 'Датчик скорости'}
            </button>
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
        </div>

        {/* Camera-Free Accelerometer VBT Telemetry Strip */}
        {(sensorActive || sensorHint) && (
          <div className="slate-card rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3 ic-collapse-in">
            {sensorActive ? (
              <>
                <div className="flex items-center gap-3 font-mono tabular">
                  <div>
                    <div className="text-[9px] uppercase tracking-wider luma-muted">Повторы</div>
                    <div className="text-base font-bold luma-title leading-tight">{sensorVbt.repsCount}</div>
                  </div>
                  <div>
                    <div className="text-[9px] uppercase tracking-wider luma-muted">Скорость</div>
                    <div className="text-base font-bold ic-signal-text leading-tight">
                      {sensorVbt.lastRepVelocityMs > 0 ? `${sensorVbt.lastRepVelocityMs.toFixed(2)}` : '—'}
                      <span className="text-[10px] font-normal luma-muted ml-0.5">м/с</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] uppercase tracking-wider luma-muted">Пик</div>
                    <div className="text-sm font-semibold luma-title leading-tight">
                      {sensorVbt.peakVelocityMs > 0 ? `${sensorVbt.peakVelocityMs.toFixed(2)}` : '—'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', hapticsEnabled);
                    setSensorVbt({ repsCount: 0, lastRepVelocityMs: 0, peakVelocityMs: 0, liveAccelG: 0, phase: 'idle' });
                  }}
                  className="px-2.5 py-1.5 rounded-xl luma-surface-tile text-[10px] font-mono luma-muted active:scale-95 shrink-0"
                >
                  Сброс
                </button>
              </>
            ) : (
              <div className="text-[11px] luma-muted">{sensorHint}</div>
            )}
          </div>
        )}

        {lvpInsight && (
          <div className="slate-well rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2.5 border border-[var(--ic-accent-border)] ic-collapse-in">
            <div className="min-w-0">
              <div className="font-mono text-[10px] uppercase tracking-wider ic-signal-text font-semibold">
                Оценка максимума дня: {lvpInsight.dailyEstimated1RM} кг
              </div>
              <div className="text-[11px] luma-title truncate mt-0.5">{lvpInsight.verdict}</div>
            </div>
            {lvpInsight.suggestedLoadDeltaKg !== 0 && (
              <button
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('medium', hapticsEnabled);
                  onAdjustReadiness(lvpInsight.suggestedLoadDeltaKg > 0 ? 2.5 : -2.5);
                  setLvpInsight(null);
                }}
                className="px-2.5 py-1.5 rounded-xl bg-[var(--ic-accent)] text-[var(--ic-accent-fg)] font-mono text-[10px] font-bold shrink-0 active:scale-95"
              >
                {lvpInsight.suggestedLoadDeltaKg > 0 ? '+2.5%' : '−2.5%'}
              </button>
            )}
          </div>
        )}

        {/* Full-Width Collapsible Top Rest Timer HUD Bar */}
        {timerRunning && (
          <div className="slate-card rounded-2xl p-4 space-y-3 ic-collapse-in">
            <div className="flex items-end justify-between gap-3">
              <div>
                <div className="ic-hud-label">
                  {isFinalCountdown ? 'ПОДХОДИ К ШТАНГЕ' : 'ОТДЫХ МЕЖДУ ПОДХОДАМИ'}
                </div>
                <div
                  className={`font-mono tabular text-[44px] leading-none font-bold tracking-[-0.04em] mt-1 ${
                    isFinalCountdown ? 'text-[#ff5a1f]' : 'luma-title'
                  }`}
                >
                  {formatTime(timerSec)}
                </div>
              </div>
              <div className="flex items-center gap-1.5 pb-1">
                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', hapticsEnabled);
                    startTimer(timerSec + 30);
                  }}
                  className="px-3 py-2 rounded-xl luma-surface-tile font-mono text-xs font-semibold active:scale-95"
                >
                  +30с
                </button>
                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', hapticsEnabled);
                    stopTimer();
                  }}
                  className="px-3 py-2 rounded-xl luma-surface-tile text-xs font-medium luma-muted active:scale-95"
                >
                  Сброс
                </button>
              </div>
            </div>
            <div className="ic-telemetry-track w-full h-[5px]">
              <div
                style={{
                  transform: `scaleX(${timerRatio})`,
                  transformOrigin: 'left center',
                  backgroundColor: isFinalCountdown ? '#ff5a1f' : 'var(--ic-accent)',
                  transition: 'transform 0.35s linear',
                }}
                className="w-full h-full rounded-full"
              />
            </div>
          </div>
        )}
      </div>

      {/* Center Minimalist Active Lift Stage */}
      <div className="max-w-xl w-full mx-auto my-auto space-y-4 py-3">
        {nextPendingSet ? (
          <>
            <div className="text-center space-y-0.5">
              <div className="ic-hud-label">
                ПОДХОД #{nextPendingSet.setNumber} ИЗ {nextPendingSet.totalSetsInBlock}
              </div>
              <h2 className="text-xl sm:text-2xl font-semibold tracking-[-0.025em] luma-title">
                {nextPendingSet.exerciseName}
              </h2>
            </div>

            {nextPendingSet.weightKg && nextPendingSet.weightKg >= 20 && (
              <BarbellWebGL3D
                targetWeight={nextPendingSet.weightKg}
                barbellWeight={nextPendingSet.barbellWeight}
                title={`${nextPendingSet.exerciseName} · #${nextPendingSet.setNumber}`}
                hapticsEnabled={hapticsEnabled}
                soundEnabled={soundEnabled}
                gender={gender}
                compact
                embedded
              />
            )}

            {/* Swiss Industrial 3-Column Instrument Readout */}
            <div className="ic-hud-grid grid-cols-3 text-center">
              <div className="ic-hud-cell">
                <div className="ic-hud-label">Вес</div>
                <div className="ic-hud-value text-2xl sm:text-3xl font-bold mt-1">
                  {nextPendingSet.weightKg ? (
                    <>
                      <AnimatedNumber value={nextPendingSet.weightKg} />
                      <span className="font-sans text-xs font-normal luma-muted ml-0.5">кг</span>
                    </>
                  ) : (
                    <span className="text-base luma-muted">Свой</span>
                  )}
                </div>
              </div>
              <div className="ic-hud-cell">
                <div className="ic-hud-label">Повторы</div>
                <div className="ic-hud-value text-2xl sm:text-3xl font-bold mt-1">{targetReps}</div>
              </div>
              <div className="ic-hud-cell">
                <div className="ic-hud-label">e1RM</div>
                <div className="ic-hud-value text-2xl sm:text-3xl font-bold ic-signal-text mt-1">
                  {liveE1RM > 0 ? liveE1RM : '—'}
                </div>
              </div>
            </div>

            {/* Compact Reps Dial & Effort Selector */}
            <div className="slate-card rounded-2xl p-3.5 space-y-3">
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
                    { id: 'easy', label: 'Легко' },
                    { id: 'solid', label: 'По плану' },
                    { id: 'hard', label: 'Тяжело' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      NativeiOSBridge.haptic('light', hapticsEnabled);
                      setSelectedOutcome(opt.id);
                    }}
                    className={`py-2 rounded-xl text-xs font-semibold transition-[transform,background-color,border-color,color] active:scale-95 ${
                      selectedOutcome === opt.id ? 'luma-primary-btn' : 'luma-surface-tile luma-muted'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {coachingHint && (
                <div className="px-3 py-2 rounded-xl slate-well text-[11px] luma-muted flex items-center justify-between gap-2">
                  <span>{coachingHint}</span>
                  {readinessShift > -5 && (
                    <button
                      type="button"
                      onClick={() => {
                        NativeiOSBridge.haptic('medium', hapticsEnabled);
                        onAdjustReadiness(-2.5);
                        setCoachingHint('Нагрузка дня снижена на −2.5%');
                      }}
                      className="px-2 py-1 rounded-lg luma-surface-tile font-mono text-[10px] shrink-0"
                    >
                      −2.5%
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Dual Ergonomics: Slide-to-Complete Track + Instant Tap Finish Button */}
            <div className="space-y-2">
              <div
                ref={trackRef}
                className="ic-slide-track relative h-14 rounded-2xl overflow-hidden select-none flex items-center"
              >
                <div
                  style={{
                    width: `${Math.min(100, slideProgress * 100 + 14)}%`,
                    transition: isSliding ? 'none' : 'width 0.28s cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                  className="absolute inset-y-0 left-0 bg-[var(--ic-accent-soft)] pointer-events-none"
                />
                <div
                  style={{ opacity: Math.max(0, 1 - slideProgress * 1.45) }}
                  className="pointer-events-none w-full text-center text-xs font-semibold luma-title opacity-85 pl-14 pr-4 truncate"
                >
                  Свайп — закрыть подход #{nextPendingSet.setNumber}
                </div>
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
                  className="absolute left-1.5 top-1.5 bottom-1.5 w-12 rounded-xl bg-[var(--ic-accent)] text-[var(--ic-accent-fg)] flex items-center justify-center shadow-lg cursor-grab active:cursor-grabbing z-10"
                >
                  <CheckIcon className="w-5 h-5" />
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="slate-card rounded-[24px] p-8 text-center space-y-3">
            <div className="mx-auto w-12 h-12 rounded-full bg-emerald-400/15 border border-emerald-400/35 text-emerald-400 flex items-center justify-center">
              <CheckIcon className="w-6 h-6" />
            </div>
            <div className="text-xl font-semibold luma-title">Тренировка закрыта</div>
            <div className="font-mono tabular text-sm ic-signal-text">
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

      {/* Minimal Rest Presets Footer */}
      <div className="max-w-xl w-full mx-auto grid grid-cols-3 gap-2">
        {[
          { label: '60с', sec: 60 },
          { label: '3 мин', sec: 180 },
          { label: '5 мин', sec: 300 },
        ].map((t) => (
          <button
            key={t.sec}
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              startTimer(t.sec);
            }}
            className="py-2.5 rounded-xl luma-surface-pill font-mono text-xs font-semibold active:scale-95 transition-transform"
          >
            {t.label}
          </button>
        ))}
      </div>
    </div>
  );
};
