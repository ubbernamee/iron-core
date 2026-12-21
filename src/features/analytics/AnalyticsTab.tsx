import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Sparkline1RM } from '../../components/AnalyticsWidgets';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { IOSPopoverSelect } from '../../components/IOSPopoverSelect';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { PrecisionDial } from '../../components/PrecisionDial';
import { BodyTimelineWidget } from '../../components/BodyTimelineWidget';
import { StrengthPassportWidgets } from '../../components/StrengthPassportWidgets';
import { NativeiOSBridge } from '../../engine/iosBridge';
import { fitLoadVelocityProfile } from '../../engine/lvpEngine';
import { openLabModal, useTelemetry80 } from '../../stores/appExternalStores';
import { calculateE1RM, roundToStep } from '../../engine/math';
import {
  ExerciseConfig,
  ExerciseId,
  IOSSettings,
  MuscleGroupId,
  NutritionLog,
  BodyMeasurementEntry,
  WorkoutSessionRecord,
} from '../../types';
import type { UserProfile } from '../../utils/appHelpers';
import { useCoopStore } from '../../stores/coopStore';

const MuscleLoad3D = lazy(() =>
  import('../../components/MuscleLoad3D').then((m) => ({ default: m.MuscleLoad3D }))
);
const AthleteRankCard = lazy(() =>
  import('../../components/AthleteRankCard').then((m) => ({ default: m.AthleteRankCard }))
);

export interface AnalyticsTabProps {
  exercises: ExerciseConfig[];
  handleUpdate1RM: (id: ExerciseId, newVal: string | number) => void;
  sbdTotal: number;
  dotsScore: number;
  userProfile: UserProfile;
  onGenderChange?: (gender: 'male' | 'female') => void;
  nutritionLog: NutritionLog;
  workoutSessions: WorkoutSessionRecord[];
  bodyMeasurements: BodyMeasurementEntry[];
  setBodyMeasurements: React.Dispatch<React.SetStateAction<BodyMeasurementEntry[]>>;
  todayMuscleLoad: Partial<Record<MuscleGroupId, number>>;
  weekMuscleLoad: Partial<Record<MuscleGroupId, number>>;
  iosSettings: IOSSettings;
  setSelectedHistoryDate: React.Dispatch<React.SetStateAction<string | null>>;
  showToast: (msg: string, ms?: number) => void;
  onApplyDeload?: () => void;
  onOpenCycleReport?: () => void;
  onExportCycleCsv?: () => void;
  onBody3DActiveChange?: (active: boolean) => void;
}

const ANALYTICS_SUB_ORDER = { strength: 0, body3d: 1, progress: 2 } as const;

export const AnalyticsTab: React.FC<AnalyticsTabProps> = React.memo(({
  exercises,
  handleUpdate1RM,
  sbdTotal,
  dotsScore,
  userProfile,
  onGenderChange,
  nutritionLog,
  workoutSessions,
  bodyMeasurements = [],
  setBodyMeasurements,
  todayMuscleLoad,
  weekMuscleLoad,
  iosSettings,
  setSelectedHistoryDate,
  showToast,
  onApplyDeload,
  onOpenCycleReport,
  onExportCycleCsv,
  onBody3DActiveChange,
}) => {
  const { acwr, lvpSamples } = useTelemetry80();
  const [calcSubTab, setCalcSubTab] = useState<'strength' | 'body3d' | 'progress'>('strength');
  const [subDir, setSubDir] = useState<'none' | 'left' | 'right'>('none');
  const [calcExId, setCalcExId] = useState<ExerciseId>('bench');
  const coopState = useCoopStore();
  const [bodyOwner, setBodyOwner] = useState<'me' | 'partner'>('me');
  const activeCoopPartner = coopState.isConnected ? coopState.peers[coopState.activePeerIdx] || coopState.peers[0] || null : null;
  const [calcWeight, setCalcWeight] = useState<number>(85);
  const [calcReps, setCalcReps] = useState<number>(5);
  const [prSheenKey, setPrSheenKey] = useState<number>(0);
  const prevIsPrRef = useRef<boolean>(false);

  const selectedCalcEx = exercises.find((e) => e.id === calcExId);
  const liveCalcE1RM = calculateE1RM(calcWeight, calcReps);
  const isCalcPR = Boolean(selectedCalcEx && liveCalcE1RM > selectedCalcEx.oneRepMax);
  const prDeltaKg = selectedCalcEx ? Number((liveCalcE1RM - selectedCalcEx.oneRepMax).toFixed(1)) : 0;

  useEffect(() => {
    if (isCalcPR && !prevIsPrRef.current) {
      setPrSheenKey((k) => k + 1);
      NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
      window.setTimeout(() => NativeiOSBridge.haptic('success', iosSettings.hapticsEnabled), 95);
    }
    prevIsPrRef.current = isCalcPR;
  }, [isCalcPR, iosSettings.hapticsEnabled]);

  useEffect(() => {
    onBody3DActiveChange?.(calcSubTab === 'body3d');
    return () => {
      onBody3DActiveChange?.(false);
    };
  }, [calcSubTab, onBody3DActiveChange]);

  const subTabAnimClass =
    subDir === 'right' ? 'ic-subtab-from-right' : subDir === 'left' ? 'ic-subtab-from-left' : '';

  return (
          <div className="max-w-3xl mx-auto space-y-4 mt-1">
            {/* Understated Monochrome 3-Tab Segmented Control: Сила · 3D-тело · Прогресс */}
            <div className="animate-cascade slate-well rounded-full p-1 border border-[var(--ic-well-border)]" style={{ animationDelay: '20ms' }}>
              <div className="relative grid grid-cols-3">
                <div
                  style={{
                    width: '33.3333%',
                    transform: `translate3d(${calcSubTab === 'strength' ? 0 : calcSubTab === 'body3d' ? 100 : 200}%, 0, 0)`,
                  }}
                  className="magnetic-pill absolute inset-y-0 left-0 px-0.5 pointer-events-none"
                >
                  <div className="w-full h-full rounded-full ic-mono-pill-active" />
                </div>
                {(
                  [
                    { id: 'strength', label: 'Сила' },
                    { id: 'body3d', label: '3D-тело' },
                    { id: 'progress', label: 'Прогресс' },
                  ] as const
                ).map((st) => {
                  const active = calcSubTab === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        if (st.id === calcSubTab) return;
                        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                        setSubDir(
                          ANALYTICS_SUB_ORDER[st.id] > ANALYTICS_SUB_ORDER[calcSubTab] ? 'right' : 'left'
                        );
                        setCalcSubTab(st.id);
                      }}
                      className={`relative z-10 py-2 rounded-full text-xs font-semibold transition-colors ${
                        active ? 'luma-title' : 'luma-muted hover:opacity-100'
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {calcSubTab === 'strength' ? (
              <div key="strength" className={`space-y-4 ${subTabAnimClass}`}>
                <div className="slate-card rounded-[18px] p-5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="text-[15px] font-semibold tracking-[-0.02em] luma-title">База 1ПМ</h2>
                    <span className="text-[11px] luma-muted">Автопересчёт программ</span>
                  </div>
                  <div className="mt-4 space-y-3">
                    {exercises.map((ex) => (
                      <div key={ex.id} className="p-3.5 rounded-2xl slate-well">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-sm font-medium luma-title">{ex.name}</div>
                            <div className="text-[11px] font-mono luma-muted">
                              Гриф {ex.barbellWeight} кг · Шаг 2.5 кг
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleUpdate1RM(ex.id, ex.oneRepMax - 2.5)}
                              className="w-9 h-9 rounded-xl luma-surface-tile font-mono text-xs luma-title active:scale-90 transition-transform"
                            >
                              -2.5
                            </button>
                            <div className="flex items-baseline slate-well border border-[var(--ic-card-border)] rounded-xl px-3 py-1.5">
                              <input
                                type="number" inputMode="decimal"
                                step="2.5"
                                value={ex.oneRepMax || ''}
                                onChange={(e) => handleUpdate1RM(ex.id, e.target.value)}
                                className="w-16 text-center bg-transparent ic-metric-display text-[18px] font-semibold luma-title focus:outline-none"
                              />
                              <span className="text-xs luma-muted font-mono">кг</span>
                            </div>
                            <button
                              onClick={() => handleUpdate1RM(ex.id, ex.oneRepMax + 2.5)}
                              className="w-9 h-9 rounded-xl luma-surface-tile font-mono text-xs luma-title active:scale-90 transition-transform"
                            >
                              +2.5
                            </button>
                          </div>
                        </div>
                        <Sparkline1RM history={ex.history} currentWeight={ex.oneRepMax} id={ex.id} />
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 divide-x divide-[var(--ic-card-border)] mt-5 pt-4 border-t border-[var(--ic-card-border)]">
                    <div className="pr-4">
                      <div className="text-[10.5px] luma-muted">Сумма SBD</div>
                      <div className="ic-metric-display text-[26px] font-semibold luma-title mt-1.5">
                        <AnimatedNumber value={sbdTotal} />
                        <span className="font-sans text-xs font-normal luma-muted ml-1">кг</span>
                      </div>
                    </div>
                    <div className="pl-4">
                      <div className="text-[10.5px] luma-muted">DOTS</div>
                      <div className="ic-metric-display text-[26px] font-semibold luma-title mt-1.5">
                        <AnimatedNumber value={dotsScore} decimals={1} />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="slate-card rounded-[20px] p-5">
                  <h3 className="text-[15px] font-semibold tracking-[-0.02em] luma-title">Расчёт 1ПМ</h3>
                  <div className="mt-3">
                    <IOSPopoverSelect
                      value={calcExId}
                      onChange={(val) => setCalcExId(val as ExerciseId)}
                      options={exercises.map((ex) => ({
                        value: ex.id,
                        label: ex.name,
                        subtitle: `1ПМ ${ex.oneRepMax} кг · гриф ${ex.barbellWeight} кг`,
                      }))}
                      hapticsEnabled={iosSettings.hapticsEnabled}
                      soundEnabled={iosSettings.soundEffectsEnabled}
                      ariaLabel="Выбрать упражнение"
                      className="w-full slate-well rounded-xl px-3.5 py-2.5 text-xs font-medium luma-title"
                    />
                  </div>
                  <div className="space-y-2.5 mt-3">
                    <PrecisionDial
                      label="Рабочий вес"
                      value={calcWeight}
                      min={20}
                      max={300}
                      step={2.5}
                      unit="кг"
                      onChange={setCalcWeight}
                      hapticsEnabled={iosSettings.hapticsEnabled}
                      soundEnabled={iosSettings.soundEffectsEnabled}
                    />
                    <PrecisionDial
                      label="Повторения"
                      value={calcReps}
                      min={1}
                      max={20}
                      step={1}
                      unit="повт."
                      onChange={setCalcReps}
                      hapticsEnabled={iosSettings.hapticsEnabled}
                      soundEnabled={iosSettings.soundEffectsEnabled}
                    />
                  </div>
                  <div
                    key={isCalcPR ? `pr-${prSheenKey}` : 'base'}
                    className={`relative overflow-hidden mt-4 p-4 rounded-2xl slate-well flex items-center justify-between gap-3 transition-colors ${
                      isCalcPR ? 'ic-pr-sheen border-[var(--ic-accent-border)]' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] luma-muted">Расчётный 1ПМ</span>
                        {isCalcPR && (
                          <span className="ic-pr-badge px-2 py-0.5 rounded-full bg-[var(--ic-accent)] text-[var(--ic-accent-fg)] font-mono text-[9px] font-bold tracking-wider uppercase">
                            NEW PR +{prDeltaKg}
                          </span>
                        )}
                      </div>
                      <div className={`ic-metric-display text-[30px] font-semibold mt-1 ${isCalcPR ? 'ic-signal-text' : 'luma-title'}`}>
                        <AnimatedNumber value={liveCalcE1RM} decimals={1} />{' '}
                        <span className="font-sans text-xs font-normal luma-muted">кг</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (isCalcPR) {
                          setPrSheenKey((k) => k + 1);
                          NativeiOSBridge.haptic('success', iosSettings.hapticsEnabled);
                        }
                        handleUpdate1RM(calcExId, roundToStep(liveCalcE1RM, 2.5, 20));
                      }}
                      className="luma-primary-btn px-3.5 py-2.5 rounded-xl text-xs font-semibold shrink-0 active:scale-95 transition-transform"
                    >
                      В базу 1ПМ
                    </button>
                  </div>
                </div>

                {/* PR Predictor lives right alongside 1RM calculator */}
                <StrengthPassportWidgets
                  section="predictor"
                  exercises={exercises}
                  workoutSessions={workoutSessions}
                  athleteName={userProfile.name}
                  sbdTotal={sbdTotal}
                  dotsScore={dotsScore}
                  hapticsEnabled={iosSettings.hapticsEnabled}
                  onToast={(msg, ms) => showToast(msg, ms)}
                />
              </div>
            ) : calcSubTab === 'body3d' ? (
              <div key="body3d" className={`space-y-4 ${subTabAnimClass}`}>
                {/* 3D Muscle Map right at the top (lazy WebGL only when this tab is open) */}
                <ErrorBoundary moduleName="3D-мышцы" compact>
                  <Suspense
                    fallback={
                      <div className="slate-card rounded-[20px] p-5 space-y-4">
                        <div className="flex items-center justify-between">
                          <div className="ic-skeleton h-4 w-40 rounded-lg" />
                          <div className="ic-skeleton h-6 w-24 rounded-full" />
                        </div>
                        <div className="grid grid-cols-[43%_1fr] gap-3 items-center">
                          <div className="space-y-2">
                            <div className="ic-skeleton h-9 w-full rounded-full" />
                            <div className="ic-skeleton h-9 w-full rounded-full" />
                            <div className="ic-skeleton h-9 w-full rounded-full" />
                            <div className="ic-skeleton h-9 w-full rounded-full" />
                          </div>
                          <div className="ic-skeleton h-[330px] w-full rounded-2xl" />
                        </div>
                      </div>
                    }
                  >
                    {iosSettings.winterMode !== false && (() => {
              const winterSessions = workoutSessions.filter((s) => {
                const m = new Date(s.date).getMonth();
                return m === 11 || m === 0 || m === 1;
              });
              const winterTonnageKg = winterSessions.reduce((sum, s) => sum + (s.tonnageKg || 0), 0);
              const targetKg = 50000;
              const pct = Math.min(100, Math.round((winterTonnageKg / targetKg) * 100));
              const tons = (winterTonnageKg / 1000).toFixed(1);
              return (
                <div className="slate-card rounded-[20px] p-4 space-y-2.5 border border-[var(--ic-accent-border)] mb-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-[10px] uppercase tracking-[0.14em] ic-signal-text font-semibold">
                        ЗИМНИЙ СЕЗОН · 2026
                      </div>
                      <div className="text-sm font-semibold luma-title mt-0.5">
                        Цель на зиму: 50 тонн
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono tabular text-base font-bold luma-title">{tons} / 50 т</div>
                      <div className="font-mono text-[10px] luma-muted">{winterSessions.length} трен. · {pct}%</div>
                    </div>
                  </div>
                  <div className="ic-bar-track w-full">
                    <div
                      className={`ic-bar-fill ${pct <= 0 ? '' : pct >= 100 ? 'is-full' : 'is-drift'}`}
                      style={
                        {
                          '--ic-p': `${Math.max(0, Math.min(1, pct / 100))}`,
                          '--ic-bar-color': 'linear-gradient(90deg, #38bdf8 0%, #7dd3fc 58%, #e8a0c4 100%)',
                        } as React.CSSProperties
                      }
                    />
                  </div>
                </div>
              );
            })()}
            {activeCoopPartner && (
              <div className="flex items-center justify-center mb-2">
                <div className="inline-flex items-center gap-0.5 p-0.5 rounded-full slate-well border border-[var(--ic-status-done-border)]">
                  <button
                    type="button"
                    onClick={() => setBodyOwner('me')}
                    className={`ic-press-sm px-3 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                      bodyOwner === 'me' ? 'ic-mono-pill-active luma-title' : 'luma-muted'
                    }`}
                  >
                    Я
                  </button>
                  <button
                    type="button"
                    onClick={() => setBodyOwner('partner')}
                    className={`ic-press-sm px-3 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                      bodyOwner === 'partner' ? 'ic-mono-pill-active text-[var(--ic-status-done-ink)]' : 'luma-muted'
                    }`}
                  >
                    {activeCoopPartner.name} (3D)
                  </button>
                </div>
              </div>
            )}
            <MuscleLoad3D
                      todayLoad={
                        bodyOwner === 'partner' && activeCoopPartner?.todayMuscleLoad
                          ? (activeCoopPartner.todayMuscleLoad as Partial<Record<MuscleGroupId, number>>)
                          : todayMuscleLoad
                      }
                      weekLoad={
                        bodyOwner === 'partner' && activeCoopPartner?.todayMuscleLoad
                          ? (activeCoopPartner.todayMuscleLoad as Partial<Record<MuscleGroupId, number>>)
                          : weekMuscleLoad
                      }
                      hapticsEnabled={iosSettings.hapticsEnabled}
                      userProfile={userProfile}
                      bodyWeightKg={nutritionLog.bodyweight}
                      bodyMeasurements={bodyMeasurements}
                      onGenderChange={onGenderChange}
                      winterMode={iosSettings.winterMode !== false}
                    />
                  </Suspense>
                </ErrorBoundary>

                {/* Compact Body Measurements Strip */}
                <BodyTimelineWidget
                  section="measurements"
                  workoutSessions={workoutSessions}
                  measurements={bodyMeasurements}
                  setMeasurements={setBodyMeasurements}
                  hapticsEnabled={iosSettings.hapticsEnabled}
                  onSelectDate={(dateKey) => setSelectedHistoryDate(dateKey)}
                  onToast={(msg) => showToast(msg, 2500)}
                />
              </div>
            ) : (
              <div key="progress" className={`space-y-4 ${subTabAnimClass}`}>
                {/* 1. Athlete Pass + Compact Inline 9:16 Stories Export */}
                <div className="space-y-2.5">
                  <ErrorBoundary moduleName="Карта атлета" compact>
                    <Suspense
                      fallback={
                        <div className="slate-card rounded-[20px] p-5 space-y-3">
                          <div className="ic-skeleton h-4 w-32 rounded-lg" />
                          <div className="ic-skeleton h-10 w-48 rounded-xl" />
                          <div className="ic-skeleton h-16 w-full rounded-xl" />
                        </div>
                      }
                    >
                      <AthleteRankCard
                        athleteName={userProfile.name}
                        gender={userProfile.gender}
                        bodyweight={nutritionLog.bodyweight}
                        sbdTotal={sbdTotal}
                        dotsScore={dotsScore}
                        exercises={exercises}
                        sessions={workoutSessions}
                        hapticsEnabled={iosSettings.hapticsEnabled}
                        soundEnabled={iosSettings.soundEffectsEnabled}
                        onToast={(msg) => showToast(msg, 3000)}
                      />
                    </Suspense>
                  </ErrorBoundary>

                  <StrengthPassportWidgets
                    section="stories"
                    exercises={exercises}
                    workoutSessions={workoutSessions}
                    athleteName={userProfile.name}
                    sbdTotal={sbdTotal}
                    dotsScore={dotsScore}
                    hapticsEnabled={iosSettings.hapticsEnabled}
                    onToast={(msg, ms) => showToast(msg, ms)}
                  />
                </div>

                {/* 8.0 ACWR Fatigue & Auto-Deload Model (computed in Web Worker) */}
                {acwr && (
                  <div className="slate-card rounded-[20px] p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono text-[10px] uppercase tracking-[0.12em] luma-muted">
                          Индекс усталости · 7д / 28д
                        </div>
                        <div className="text-sm font-semibold luma-title mt-0.5">{acwr.headline}</div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full font-mono tabular text-xs font-bold border ${
                          acwr.zone === 'overload'
                            ? 'bg-[var(--ic-status-danger-bg)] text-[var(--ic-status-danger-ink)] border-[var(--ic-status-danger-border)]'
                            : acwr.zone === 'caution'
                            ? 'bg-[var(--ic-status-warn-bg)] text-[var(--ic-status-warn-ink)] border-[var(--ic-status-warn-border)]'
                            : 'bg-[var(--ic-accent-soft)] ic-signal-text border-[var(--ic-accent-border)]'
                        }`}
                      >
                        {acwr.ratio.toFixed(2)}
                      </span>
                    </div>

                    <p className="text-[11px] luma-muted leading-relaxed">{acwr.advice}</p>

                    <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                      {acwr.weeklyTrend.map((w) => (
                        <div key={w.weekLabel} className="slate-well rounded-xl p-2 text-center">
                          <div className="text-[9.5px] font-mono luma-muted">{w.weekLabel}</div>
                          <div className="font-mono tabular text-[11px] font-semibold luma-title mt-0.5">
                            {w.tonnageKg > 0 ? `${(w.tonnageKg / 1000).toFixed(1)}т` : '—'}
                          </div>
                        </div>
                      ))}
                    </div>

                    {acwr.recommendDeload && onApplyDeload && (
                      <button
                        type="button"
                        onClick={() => {
                          NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
                          onApplyDeload();
                        }}
                        className="w-full py-2.5 rounded-xl luma-primary-btn text-xs font-semibold active:scale-[0.98] transition-transform"
                      >
                        Включить Deload (−15% на цикл)
                      </button>
                    )}
                  </div>
                )}

                {/* 8.0 Load-Velocity Profile (LVP) Summary */}
                {(() => {
                  const benchEx = exercises.find((e) => e.id === 'bench');
                  const reg = fitLoadVelocityProfile(lvpSamples, 'bench', benchEx?.oneRepMax || 100);
                  return (
                    <div className="slate-card rounded-[20px] p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="font-mono text-[10px] uppercase tracking-[0.12em] luma-muted">
                            Профиль скорости и нагрузки
                          </div>
                          <div className="text-sm font-semibold luma-title mt-0.5">
                            Жим · Авто-1ПМ {reg.estimated1RM} кг
                          </div>
                        </div>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded-full luma-surface-tile luma-muted">
                          {reg.sampleCount} зам. · R² {reg.r2}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 text-center font-mono tabular">
                        {[0.6, 0.75, 0.9].map((pct) => {
                          const w = roundToStep((benchEx?.oneRepMax || 100) * pct, 2.5);
                          return (
                            <div key={pct} className="slate-well rounded-xl p-2">
                              <div className="text-[9.5px] luma-muted">{Math.round(pct * 100)}% ({w} кг)</div>
                              <div className="text-xs font-semibold ic-signal-text mt-0.5">
                                {reg.expectedVelocityAt(w)} м/с
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* 8.0 Private OPFS Lab & Swiss Cycle Report Actions */}
                <div className="slate-card rounded-[20px] p-3.5 space-y-2">
                  <div className="font-mono text-[10px] uppercase tracking-[0.12em] luma-muted px-0.5">
                    Лаборатория & Экспорт цикла
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                        openLabModal('video');
                      }}
                      className="py-2.5 px-3 rounded-xl luma-surface-tile text-xs font-semibold luma-title active:scale-95 transition-transform"
                    >
                      Видео A/B · Фото
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                        onOpenCycleReport?.();
                      }}
                      className="py-2.5 px-3 rounded-xl luma-surface-tile text-xs font-semibold luma-title active:scale-95 transition-transform"
                    >
                      Отчёт цикла (PDF)
                    </button>
                  </div>
                  {onExportCycleCsv && (
                    <button
                      type="button"
                      onClick={() => {
                        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                        onExportCycleCsv();
                      }}
                      className="ic-tactile w-full py-2 rounded-xl slate-well text-[11px] font-mono luma-muted hover:opacity-100"
                    >
                      Скачать сырые данные (CSV · Web Worker)
                    </button>
                  )}
                </div>

                {/* 2. 8-Week Load & Deload Engine */}
                <StrengthPassportWidgets
                  section="deload"
                  exercises={exercises}
                  workoutSessions={workoutSessions}
                  athleteName={userProfile.name}
                  sbdTotal={sbdTotal}
                  dotsScore={dotsScore}
                  hapticsEnabled={iosSettings.hapticsEnabled}
                  onToast={(msg, ms) => showToast(msg, ms)}
                />

                {/* 3. 16-Week Activity Heatmap */}
                <BodyTimelineWidget
                  section="heatmap"
                  workoutSessions={workoutSessions}
                  measurements={bodyMeasurements}
                  setMeasurements={setBodyMeasurements}
                  hapticsEnabled={iosSettings.hapticsEnabled}
                  onSelectDate={(dateKey) => setSelectedHistoryDate(dateKey)}
                  onToast={(msg) => showToast(msg, 2500)}
                />
              </div>
            )}
          </div>
  );
});
