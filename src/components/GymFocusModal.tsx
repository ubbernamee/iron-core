import React, { useEffect, useRef, useState } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';
import { calculateE1RM, calculatePlatesPerSide, formatTime, roundToStep } from '../engine/math';
import { useRestTimer } from '../hooks/useRestTimerStore';
import { useEdgeSwipeBack } from '../hooks/useEdgeSwipeBack';
import { isMotionSensorSupported, requestMotionSensorPermission, SensorVbtSnapshot, startSensorVbtSession } from '../services/motionSensors';
import { evaluateWarmupAutoRegulation, WarmupAutoRegResult } from '../engine/lvpEngine';
import { recordLvpMeasurement, telemetry80Store } from '../stores/appExternalStores';
import { AnimatedNumber } from './AnimatedNumber';
import { BarbellWebGL3D } from './BarbellWebGL3D';
import { ErrorBoundary } from './ErrorBoundary';
import { PendingSetInfo } from './DynamicIslandBar';
import { CheckIcon, ChevronLeftIcon, CloseIcon, Cube3DIcon, MoreHorizontalIcon } from './Icons';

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
  onCompleteSetWithOutcome: (
    outcome: 'easy' | 'solid' | 'hard',
    actualReps?: number,
    overrideWeightKg?: number
  ) => void;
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
  const [weightOverrideKg, setWeightOverrideKg] = useState<number | null>(null);
  const [barbellOverrideKg, setBarbellOverrideKg] = useState<number | null>(null);
  const [show3D, setShow3D] = useState<boolean>(false);
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const [coachingHint, setCoachingHint] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setWeightOverrideKg(null);
    setBarbellOverrideKg(null);
    setCustomReps(null);
    setMenuOpen(false);
  }, [nextPendingSet?.setKey, isOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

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

  const hasBarbellWeight = nextPendingSet?.weightKg != null && nextPendingSet.weightKg > 0;
  const displayWeight = hasBarbellWeight
    ? (weightOverrideKg ?? nextPendingSet.weightKg!)
    : 0;
  const displayBarbell = barbellOverrideKg ?? nextPendingSet?.barbellWeight ?? 20;
  const displayWeightRef = useRef(displayWeight);
  displayWeightRef.current = displayWeight;

  useEffect(() => {
    if (!isOpen || !sensorActive) return;
    const stop = startSensorVbtSession((snap) => {
      setSensorVbt(snap);
      const currentWeight = displayWeightRef.current;
      const activeWeight = currentWeight > 0 ? currentWeight : nextPendingSet?.weightKg;
      if (snap.repsCount > 0 && snap.lastRepVelocityMs >= 0.15 && activeWeight && activeWeight >= 10 && nextPendingSet) {
        const estBase1RM =
          nextPendingSet.effectivePct > 25
            ? Math.round(activeWeight / (nextPendingSet.effectivePct / 100))
            : Math.round(activeWeight * 1.25);
        const samples = telemetry80Store.getSnapshot().lvpSamples;
        const insight = evaluateWarmupAutoRegulation(
          samples,
          nextPendingSet.exerciseName,
          activeWeight,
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
  const liveE1RM = displayWeight > 0 ? calculateE1RM(displayWeight, targetReps) : 0;
  const plateBreakdown =
    displayWeight >= displayBarbell
      ? calculatePlatesPerSide(displayWeight, displayBarbell)
      : { plates: [], perSideKg: 0 };

  const adjustWeight = (delta: number) => {
    if (!hasBarbellWeight) return;
    NativeiOSBridge.haptic('light', hapticsEnabled);
    const next = roundToStep(Math.max(displayBarbell, displayWeight + delta), 2.5, displayBarbell);
    setWeightOverrideKg(next);
  };

  const adjustReps = (delta: number) => {
    if (!nextPendingSet) return;
    NativeiOSBridge.haptic('light', hapticsEnabled);
    const next = Math.max(1, Math.min(30, targetReps + delta));
    setCustomReps(next);
  };

  const handleCompleteSet = () => {
    if (!nextPendingSet) return;
    NativeiOSBridge.haptic('success', hapticsEnabled);

    if (selectedOutcome === 'easy') {
      setCoachingHint(
        displayWeight > 0
          ? `Запас есть · Расч. 1ПМ ${liveE1RM} кг. Можно добавить +2.5%`
          : 'Отличный темп · отдых 60с'
      );
    } else if (selectedOutcome === 'hard') {
      setCoachingHint(
        displayWeight > 0
          ? `На пределе · запасной вес ${roundToStep(displayWeight - 2.5, 2.5, displayBarbell)} кг`
          : 'Восстанови дыхание 90–120с'
      );
    } else {
      setCoachingHint(
        displayWeight > 0
          ? `По плану · Расч. 1ПМ ${liveE1RM} кг`
          : 'Подход засчитан'
      );
    }

    if (sensorActive && sensorVbt.peakVelocityMs >= 0.15 && displayWeight >= 20) {
      recordLvpMeasurement(nextPendingSet.exerciseName, displayWeight, sensorVbt.peakVelocityMs);
    }
    setLvpInsight(null);
    const effectiveOverrideWeight =
      hasBarbellWeight &&
      weightOverrideKg != null &&
      weightOverrideKg > 0 &&
      weightOverrideKg !== nextPendingSet.weightKg
        ? weightOverrideKg
        : undefined;
    onCompleteSetWithOutcome(selectedOutcome, targetReps, effectiveOverrideWeight);
    setWeightOverrideKg(null);
    setBarbellOverrideKg(null);
    setCustomReps(null);
    setSelectedOutcome('solid');
  };

  const timerRatio = timerTotal > 0 ? Math.max(0, Math.min(1, timerSec / timerTotal)) : 0;
  const isFinalCountdown = timerRunning && timerSec <= 10;

  return (
    <div
      {...edgeSwipe.handlers}
      style={{ backgroundColor: 'var(--ic-surface)', ...edgeSwipe.style }}
      className="fixed inset-0 z-[75] flex flex-col justify-between overflow-y-auto overscroll-contain"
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

      {/* Clean First-Screen Header */}
      <div className="max-w-lg w-full mx-auto px-4 pt-[max(1rem,env(safe-area-inset-top))] space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 pt-0.5">
            <h2 className="text-[1.15rem] leading-tight font-semibold tracking-[-0.02em] text-[var(--ic-ink)] truncate">
              {nextPendingSet ? nextPendingSet.exerciseName : dayTitle}
            </h2>
            <div className="font-mono tabular-nums text-[11px] font-medium text-[var(--ic-ink-muted)] mt-1">
              {nextPendingSet ? (
                <>Подход {nextPendingSet.setNumber} из {nextPendingSet.totalSetsInBlock}</>
              ) : (
                <>{activeProgramTitle} · {completedCount} из {totalCount}</>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', hapticsEnabled);
                  setMenuOpen((prev) => !prev);
                }}
                aria-label="Дополнительные действия"
                aria-expanded={menuOpen}
                className={`min-w-[44px] min-h-[44px] rounded-full luma-surface-pill flex items-center justify-center active:scale-95 transition-transform ${
                  sensorActive ? 'border-[var(--ic-accent-border)] text-[var(--ic-accent)]' : 'text-[var(--ic-ink-soft)]'
                }`}
              >
                <MoreHorizontalIcon className="w-5 h-5" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 rounded-2xl p-1.5 z-40 shadow-xl"
                  style={{
                    backgroundColor: 'var(--ic-card-solid)',
                    border: '1px solid var(--ic-card-border)',
                  }}
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      void handleToggleSensorVbt();
                    }}
                    className={`w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between gap-2 text-left text-[13px] font-medium active:scale-[0.98] transition-transform ${
                      sensorActive
                        ? 'bg-[var(--ic-accent-soft)] border border-[var(--ic-accent-border)] text-[var(--ic-ink)]'
                        : 'text-[var(--ic-ink)] hover:bg-[var(--ic-pill-bg)]'
                    }`}
                  >
                    <span>Датчик скорости</span>
                    <span
                      className={`font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                        sensorActive
                          ? 'bg-[var(--ic-accent)] text-[var(--ic-accent-fg)]'
                          : 'text-[var(--ic-ink-muted)]'
                      }`}
                    >
                      {sensorActive ? 'ВКЛ' : 'ВЫКЛ'}
                    </span>
                  </button>
                  <div className="my-1 border-t border-[var(--ic-divider)]" />
                  <div className="px-3 py-1.5 text-[11px] text-[var(--ic-ink-muted)] truncate">
                    {activeProgramTitle} · {dayTitle}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('light', hapticsEnabled);
                onClose();
              }}
              aria-label="Выйти из режима зала"
              className="min-w-[44px] min-h-[44px] rounded-full luma-surface-pill flex items-center justify-center active:scale-90 transition-transform shrink-0"
            >
              <CloseIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Camera-Free Accelerometer VBT Telemetry Strip (shown only when active) */}
        {(sensorActive || sensorHint) && (
          <div
            className="rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3 ic-collapse-in"
            style={{
              backgroundColor: 'var(--ic-card-bg)',
              border: '1px solid var(--ic-card-border)',
            }}
          >
            {sensorActive ? (
              <>
                <div className="flex items-center gap-4 font-mono tabular">
                  <div>
                    <div className="text-[9px] uppercase tracking-wider text-[var(--ic-ink-muted)]">Повторы</div>
                    <div className="text-base font-bold text-[var(--ic-ink)] leading-tight">{sensorVbt.repsCount}</div>
                  </div>
                  <div>
                    <div className="text-[9px] uppercase tracking-wider text-[var(--ic-ink-muted)]">Скорость</div>
                    <div className="text-base font-bold text-[var(--ic-signal)] leading-tight">
                      {sensorVbt.lastRepVelocityMs > 0 ? `${sensorVbt.lastRepVelocityMs.toFixed(2)}` : '—'}
                      <span className="text-[10px] font-normal text-[var(--ic-ink-muted)] ml-0.5">м/с</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] uppercase tracking-wider text-[var(--ic-ink-muted)]">Пик</div>
                    <div className="text-sm font-semibold text-[var(--ic-ink)] leading-tight">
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
                  className="min-h-[36px] px-3 rounded-xl luma-surface-pill text-[11px] font-mono text-[var(--ic-ink-muted)] active:scale-95 shrink-0"
                >
                  Сброс
                </button>
              </>
            ) : (
              <div className="text-[12px] text-[var(--ic-ink-muted)]">{sensorHint}</div>
            )}
          </div>
        )}

        {sensorActive && lvpInsight && (
          <div
            className="rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2.5 ic-collapse-in"
            style={{
              backgroundColor: 'var(--ic-card-bg)',
              border: '1px solid var(--ic-accent-border)',
            }}
          >
            <div className="min-w-0">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--ic-signal)] font-semibold">
                Оценка максимума дня: {lvpInsight.dailyEstimated1RM} кг
              </div>
              <div className="text-[12px] text-[var(--ic-ink)] truncate mt-0.5">{lvpInsight.verdict}</div>
            </div>
            {lvpInsight.suggestedLoadDeltaKg !== 0 && (
              <button
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('medium', hapticsEnabled);
                  onAdjustReadiness(lvpInsight.suggestedLoadDeltaKg > 0 ? 2.5 : -2.5);
                  setLvpInsight(null);
                }}
                className="min-h-[36px] px-3 rounded-xl bg-[var(--ic-accent)] text-[var(--ic-accent-fg)] font-mono text-[11px] font-bold shrink-0 active:scale-95"
              >
                {lvpInsight.suggestedLoadDeltaKg > 0 ? '+2.5%' : '−2.5%'}
              </button>
            )}
          </div>
        )}

        {/* Slim Rest Timer Bar */}
        {timerRunning && (
          <div
            className="rounded-2xl px-4 py-3 space-y-2.5 ic-collapse-in"
            style={{
              backgroundColor: 'var(--ic-card-bg)',
              border: '1px solid var(--ic-card-border)',
            }}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.14em] font-semibold text-[var(--ic-ink-muted)]">
                  {isFinalCountdown ? 'ПОДХОДИ К ШТАНГЕ' : 'ОТДЫХ'}
                </div>
                <div
                  className="font-mono tabular text-[2rem] leading-none font-bold tracking-[-0.04em] mt-1"
                  style={{ color: isFinalCountdown ? 'var(--ic-status-warn-ink)' : 'var(--ic-ink)' }}
                >
                  {formatTime(timerSec)}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', hapticsEnabled);
                    startTimer(timerSec + 30);
                  }}
                  className="min-h-[44px] px-3 rounded-xl luma-surface-pill font-mono text-xs font-semibold active:scale-95 transition-transform"
                >
                  +30с
                </button>
                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', hapticsEnabled);
                    stopTimer();
                  }}
                  className="min-h-[44px] px-3 rounded-xl luma-surface-pill text-xs font-medium text-[var(--ic-ink-muted)] active:scale-95 transition-transform"
                >
                  Сброс
                </button>
              </div>
            </div>
            <div className="ic-bar-track w-full">
              <div
                style={
                  {
                    '--ic-p': `${Math.max(0, Math.min(1, timerRatio))}`,
                    '--ic-bar-color': isFinalCountdown ? 'var(--ic-status-warn-ink)' : 'var(--ic-accent)',
                  } as React.CSSProperties
                }
                className={`ic-bar-fill ic-bar-fill--timer ${timerRatio > 0 ? 'is-timer' : ''}`}
              />
            </div>
          </div>
        )}
      </div>

      {/* Center Single-Surface Active Set Card */}
      <div className="max-w-lg w-full mx-auto px-4 py-4 my-auto">
        {nextPendingSet ? (
          <div
            className="rounded-[26px] overflow-hidden"
            style={{
              backgroundColor: 'var(--ic-card-bg)',
              border: '1px solid var(--ic-card-border)',
              borderTopColor: 'var(--ic-rim-top)',
              boxShadow: 'var(--ic-card-shadow)',
            }}
          >
            {/* Weight Stepper */}
            <div className="p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] font-semibold text-[var(--ic-ink-muted)]">
                  Вес на штанге
                </span>
                {liveE1RM > 0 && (
                  <span className="font-mono tabular-nums text-[11px] font-medium text-[var(--ic-ink-muted)]">
                    Расч. 1ПМ{' '}
                    <span className="text-[var(--ic-ink)] font-semibold">{liveE1RM} кг</span>
                  </span>
                )}
              </div>

              {hasBarbellWeight ? (
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => adjustWeight(-2.5)}
                    aria-label="Уменьшить вес на 2.5 кг"
                    className="min-w-[64px] min-h-[44px] rounded-2xl luma-surface-pill font-mono text-sm font-semibold text-[var(--ic-ink)] active:scale-95 transition-transform"
                  >
                    −2.5
                  </button>
                  <div className="flex-1 text-center font-mono tabular-nums">
                    <span className="text-[2.25rem] sm:text-[2.5rem] leading-none font-bold tracking-[-0.04em] text-[var(--ic-ink)]">
                      <AnimatedNumber value={displayWeight} />
                    </span>
                    <span className="text-sm font-sans font-medium text-[var(--ic-ink-muted)] ml-1.5">кг</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => adjustWeight(2.5)}
                    aria-label="Увеличить вес на 2.5 кг"
                    className="min-w-[64px] min-h-[44px] rounded-2xl luma-surface-pill font-mono text-sm font-semibold text-[var(--ic-ink)] active:scale-95 transition-transform"
                  >
                    +2.5
                  </button>
                </div>
              ) : (
                <div className="py-2 text-center font-mono text-xl font-semibold text-[var(--ic-ink)]">
                  Свой вес
                </div>
              )}

              {/* Compact Plate Preview Row + 3D Toggle */}
              {hasBarbellWeight && displayWeight >= displayBarbell && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                    {plateBreakdown.plates.length > 0 ? (
                      <>
                        {plateBreakdown.plates.map((plate, idx) => (
                          <span
                            key={`${plate.weight}-${idx}`}
                            className="inline-flex items-center justify-center min-w-[26px] h-6 px-1.5 rounded-md font-mono tabular-nums text-[10px] font-bold"
                            style={{
                              backgroundColor: plate.color,
                              border: `1px solid ${plate.edge}`,
                              color: plate.weight === 15 || plate.weight === 5 || plate.weight === 2.5 ? '#111214' : '#ffffff',
                            }}
                          >
                            {plate.label}
                          </span>
                        ))}
                        <span className="font-mono tabular-nums text-[11px] text-[var(--ic-ink-muted)] ml-0.5">
                          / стор.
                        </span>
                      </>
                    ) : (
                      <span className="font-mono text-[11px] text-[var(--ic-ink-muted)]">
                        Пустой гриф {displayBarbell} кг
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      NativeiOSBridge.haptic('light', hapticsEnabled);
                      setShow3D((prev) => !prev);
                    }}
                    className={`min-h-[36px] px-3 rounded-full font-mono text-[11px] font-semibold flex items-center gap-1.5 shrink-0 active:scale-95 transition-transform ${
                      show3D
                        ? 'bg-[var(--ic-accent-soft)] border border-[var(--ic-accent-border)] text-[var(--ic-ink)]'
                        : 'luma-surface-pill text-[var(--ic-ink-soft)]'
                    }`}
                  >
                    <Cube3DIcon className="w-3.5 h-3.5" />
                    <span>{show3D ? 'Скрыть 3D' : '3D / Блины'}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Collapsible Interactive 3D Barbell */}
            {show3D && hasBarbellWeight && displayWeight >= displayBarbell && (
              <div className="border-t border-[var(--ic-divider)] px-3 py-3 ic-collapse-in">
                <ErrorBoundary moduleName="3D-штанга" compact>
                  <BarbellWebGL3D
                    embedded
                    embeddedMode="gym"
                    compact
                    targetWeight={displayWeight}
                    barbellWeight={displayBarbell}
                    onWeightChange={setWeightOverrideKg}
                    onBarbellWeightChange={setBarbellOverrideKg}
                    title={`${nextPendingSet.exerciseName} · #${nextPendingSet.setNumber}`}
                    hapticsEnabled={hapticsEnabled}
                    soundEnabled={soundEnabled}
                    gender={gender}
                  />
                </ErrorBoundary>
              </div>
            )}

            {/* Reps Stepper */}
            <div className="px-4 sm:px-5 py-4 border-t border-[var(--ic-divider)] flex items-center justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.14em] font-semibold text-[var(--ic-ink-muted)]">
                  Повторения
                </div>
                <div className="text-[11px] text-[var(--ic-ink-muted)] mt-0.5 tabular-nums">
                  План: {nextPendingSet.reps}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => adjustReps(-1)}
                  aria-label="Уменьшить повторения"
                  className="min-w-[48px] min-h-[44px] rounded-2xl luma-surface-pill font-mono text-lg font-semibold text-[var(--ic-ink)] active:scale-95 transition-transform"
                >
                  −
                </button>
                <div className="min-w-[48px] text-center font-mono tabular-nums text-[1.65rem] leading-none font-bold text-[var(--ic-ink)]">
                  {targetReps}
                </div>
                <button
                  type="button"
                  onClick={() => adjustReps(1)}
                  aria-label="Увеличить повторения"
                  className="min-w-[48px] min-h-[44px] rounded-2xl luma-surface-pill font-mono text-lg font-semibold text-[var(--ic-ink)] active:scale-95 transition-transform"
                >
                  +
                </button>
              </div>
            </div>

            {/* Effort Pills */}
            <div className="px-4 sm:px-5 py-4 border-t border-[var(--ic-divider)] space-y-2.5">
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] font-semibold text-[var(--ic-ink-muted)]">
                Ощущение
              </div>
              <div className="grid grid-cols-3 gap-2">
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
                    className={`min-h-[44px] rounded-2xl text-[13px] font-semibold transition-[transform,background-color,border-color,color] active:scale-95 ${
                      selectedOutcome === opt.id
                        ? 'bg-[var(--ic-accent-soft)] border border-[var(--ic-accent-border)] text-[var(--ic-ink)]'
                        : 'luma-surface-pill text-[var(--ic-ink-muted)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Optional Coaching Hint (hairline-separated, no box-in-box) */}
            {coachingHint && (
              <div className="px-4 sm:px-5 py-3 border-t border-[var(--ic-divider)] text-[12px] text-[var(--ic-ink-muted)] flex items-center justify-between gap-2">
                <span className="truncate">{coachingHint}</span>
                {readinessShift > -5 && (
                  <button
                    type="button"
                    onClick={() => {
                      NativeiOSBridge.haptic('medium', hapticsEnabled);
                      onAdjustReadiness(-2.5);
                      setCoachingHint('Нагрузка дня снижена на −2.5%');
                    }}
                    className="min-h-[36px] px-2.5 rounded-xl luma-surface-pill font-mono text-[11px] text-[var(--ic-ink)] shrink-0 active:scale-95 transition-transform"
                  >
                    −2.5%
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <div
            className="rounded-[26px] p-8 text-center space-y-3"
            style={{
              backgroundColor: 'var(--ic-card-bg)',
              border: '1px solid var(--ic-card-border)',
              borderTopColor: 'var(--ic-rim-top)',
              boxShadow: 'var(--ic-card-shadow)',
            }}
          >
            <div
              className="mx-auto w-12 h-12 rounded-full flex items-center justify-center"
              style={{
                backgroundColor: 'var(--ic-status-done-bg)',
                border: '1px solid var(--ic-status-done-border)',
                color: 'var(--ic-status-done-ink)',
              }}
            >
              <CheckIcon className="w-6 h-6" />
            </div>
            <div className="text-xl font-semibold text-[var(--ic-ink)]">Тренировка закрыта</div>
            <div className="font-mono tabular text-sm text-[var(--ic-signal)]">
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
                  className="luma-primary-btn min-h-[44px] px-5 rounded-2xl text-xs font-semibold active:scale-95 transition-transform"
                >
                  Открыть итоги
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="luma-surface-pill min-h-[44px] px-5 rounded-2xl text-xs font-medium active:scale-95 transition-transform"
              >
                К обзору
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Sticky Gradient Footer: Primary CTA + Slim Rest Presets */}
      <div
        className="sticky bottom-0 z-20 pt-6 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
        style={{
          background: 'linear-gradient(to top, var(--ic-surface) 74%, transparent 100%)',
        }}
      >
        <div className="max-w-lg w-full mx-auto space-y-2.5">
          {nextPendingSet && (
            <button
              type="button"
              onClick={handleCompleteSet}
              className="luma-primary-btn w-full min-h-[52px] rounded-2xl text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
            >
              <CheckIcon className="w-4 h-4" />
              <span>Завершить подход</span>
            </button>
          )}
          <div className="grid grid-cols-3 gap-2">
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
                className="min-h-[44px] rounded-xl luma-surface-pill font-mono text-xs font-semibold active:scale-95 transition-transform"
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
