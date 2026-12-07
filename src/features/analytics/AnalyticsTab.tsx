import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Sparkline1RM } from '../../components/AnalyticsWidgets';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { PrecisionDial } from '../../components/PrecisionDial';
import { BodyTimelineWidget } from '../../components/BodyTimelineWidget';
import { StrengthPassportWidgets } from '../../components/StrengthPassportWidgets';
import { NativeiOSBridge } from '../../engine/iosBridge';
import { calculateE1RM, calculatePlatesPerSide, roundToStep } from '../../engine/math';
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
  nutritionLog: NutritionLog;
  workoutSessions: WorkoutSessionRecord[];
  bodyMeasurements: BodyMeasurementEntry[];
  setBodyMeasurements: React.Dispatch<React.SetStateAction<BodyMeasurementEntry[]>>;
  todayMuscleLoad: Partial<Record<MuscleGroupId, number>>;
  weekMuscleLoad: Partial<Record<MuscleGroupId, number>>;
  iosSettings: IOSSettings;
  setSelectedHistoryDate: React.Dispatch<React.SetStateAction<string | null>>;
  showToast: (msg: string, ms?: number) => void;
}

export const AnalyticsTab: React.FC<AnalyticsTabProps> = React.memo(({
  exercises,
  handleUpdate1RM,
  sbdTotal,
  dotsScore,
  userProfile,
  nutritionLog,
  workoutSessions,
  bodyMeasurements = [],
  setBodyMeasurements,
  todayMuscleLoad,
  weekMuscleLoad,
  iosSettings,
  setSelectedHistoryDate,
  showToast,
}) => {
  const [calcSubTab, setCalcSubTab] = useState<'strength' | 'body3d' | 'progress'>('strength');
  const [plannerExId, setPlannerExId] = useState<ExerciseId>('bench');
  const [plannerGoalKg, setPlannerGoalKg] = useState<number>(100);
  const [calcExId, setCalcExId] = useState<ExerciseId>('bench');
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

  return (
          <div className="max-w-3xl mx-auto space-y-4 mt-1">
            {/* Understated Monochrome 3-Tab Segmented Control: Сила · 3D-тело · Прогресс */}
            <div className="animate-cascade slate-well rounded-full p-1 border border-white/[0.06]" style={{ animationDelay: '20ms' }}>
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
                        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                        NativeiOSBridge.playTick(iosSettings.soundEffectsEnabled);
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
              <div key="strength" className="space-y-4 ic-tab-from-left">
                <div className="slate-card rounded-[20px] p-5">
                  <h2 className="text-sm font-semibold text-slate-50">Твои 1ПМ: Жим, Присед, Становая</h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Любое изменение мгновенно пересчитывает веса во всех программах.
                  </p>
                  <div className="mt-4 space-y-3">
                    {exercises.map((ex) => (
                      <div key={ex.id} className="p-3.5 rounded-2xl slate-well">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-sm font-medium text-slate-50">{ex.name}</div>
                            <div className="text-[11px] font-mono text-slate-400">
                              Гриф {ex.barbellWeight} кг · Шаг 2.5 кг
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleUpdate1RM(ex.id, ex.oneRepMax - 2.5)}
                              className="w-9 h-9 rounded-xl bg-slate-900 font-mono text-xs text-slate-200 active:scale-90 transition-transform"
                            >
                              -2.5
                            </button>
                            <div className="flex items-baseline bg-slate-950/90 border border-slate-400/15 rounded-xl px-3 py-1.5">
                              <input
                                type="number"
                                step="2.5"
                                value={ex.oneRepMax || ''}
                                onChange={(e) => handleUpdate1RM(ex.id, e.target.value)}
                                className="w-16 text-center bg-transparent font-mono tabular text-base font-bold text-violet-300 focus:outline-none"
                              />
                              <span className="text-xs text-slate-400 font-mono">кг</span>
                            </div>
                            <button
                              onClick={() => handleUpdate1RM(ex.id, ex.oneRepMax + 2.5)}
                              className="w-9 h-9 rounded-xl bg-slate-900 font-mono text-xs text-slate-200 active:scale-90 transition-transform"
                            >
                              +2.5
                            </button>
                          </div>
                        </div>
                        <Sparkline1RM history={ex.history} currentWeight={ex.oneRepMax} id={ex.id} />
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-3 mt-4 pt-4 border-t border-slate-400/10">
                    <div className="p-3.5 rounded-2xl slate-well">
                      <div className="text-[10px] uppercase text-slate-400">Сумма троеборья (SBD)</div>
                      <div className="font-mono tabular text-xl font-bold text-slate-50 mt-1">
                        <AnimatedNumber value={sbdTotal} /> кг
                      </div>
                    </div>
                    <div className="p-3.5 rounded-2xl slate-well">
                      <div className="text-[10px] uppercase text-slate-400">Коэффициент DOTS</div>
                      <div className="font-mono tabular text-xl font-bold text-violet-300 mt-1">
                        <AnimatedNumber value={dotsScore} decimals={1} />
                      </div>
                    </div>
                  </div>
                </div>

                {/* PR Forecast & 3-Attempt Meet Planner */}
                {(() => {
                  const targetEx = exercises.find((e) => e.id === plannerExId) || exercises[0];
                  const cur1RM = targetEx?.oneRepMax || 0;
                  const hist = targetEx?.history || [];
                  let weeklyRate = 1.25;
                  if (hist.length >= 2) {
                    const first = hist[0];
                    const last = hist[hist.length - 1];
                    const daysDiff = Math.max(
                      7,
                      (new Date(last.date).getTime() - new Date(first.date).getTime()) / (1000 * 60 * 60 * 24)
                    );
                    const gain = last.weight - first.weight;
                    if (gain > 0) {
                      weeklyRate = Math.max(0.5, Math.min(5, (gain / daysDiff) * 7));
                    }
                  }
                  const kgLeft = Math.max(0, plannerGoalKg - cur1RM);
                  const weeksEst = kgLeft > 0 ? Math.ceil(kgLeft / weeklyRate) : 0;
                  const attempts = [
                    { label: '1-я · Уверенная', pct: 92, kg: roundToStep(cur1RM * 0.92, 2.5, 20) },
                    { label: '2-я · Рабочий макс', pct: 97, kg: roundToStep(cur1RM * 0.97, 2.5, 20) },
                    { label: '3-я · Новый PR', pct: 102, kg: roundToStep(Math.max(cur1RM * 1.02, cur1RM + 2.5), 2.5, 20) },
                  ];
                  return (
                    <div className="slate-card rounded-[20px] p-5 space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-[10px] font-mono uppercase tracking-widest text-sky-300 font-bold">
                            Прогноз и проходка
                          </div>
                          <h3 className="text-sm font-semibold text-slate-50 mt-0.5">План на рекорд</h3>
                        </div>
                        <select
                          value={plannerExId}
                          onChange={(e) => {
                            const nextId = e.target.value as ExerciseId;
                            setPlannerExId(nextId);
                            const found = exercises.find((x) => x.id === nextId);
                            if (found) setPlannerGoalKg(Math.ceil((found.oneRepMax + 10) / 5) * 5);
                          }}
                          className="slate-well rounded-xl px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none"
                        >
                          {exercises.map((ex) => (
                            <option key={ex.id} value={ex.id} className="bg-slate-950">
                              {ex.shortName}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="p-3 rounded-2xl slate-well flex items-center justify-between gap-3">
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-slate-400">Цель (кг)</div>
                          <div className="flex items-center gap-1.5 mt-1">
                            <input
                              type="number"
                              step="2.5"
                              value={plannerGoalKg || ''}
                              onChange={(e) => setPlannerGoalKg(parseFloat(e.target.value) || 0)}
                              className="w-16 bg-slate-950/80 border border-slate-400/15 rounded-lg px-2 py-1 font-mono text-sm font-bold text-sky-300 focus:outline-none"
                            />
                            <span className="font-mono text-xs text-slate-400">кг</span>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[10px] uppercase tracking-wider text-slate-400">Ориентир</div>
                          <div className="font-mono text-sm font-extrabold text-slate-50 mt-1">
                            {kgLeft <= 0 ? 'Цель достигнута ✓' : `~${weeksEst} нед.`}
                          </div>
                          {kgLeft > 0 && (
                            <div className="text-[11px] luma-muted">
                              +{kgLeft.toFixed(1)} кг · ~{weeklyRate.toFixed(1)} кг/нед
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                          Раскладка 3 попыток проходки:
                        </div>
                        {attempts.map((att, idx) => {
                          const { plates } = calculatePlatesPerSide(att.kg, targetEx?.barbellWeight || 20);
                          return (
                            <div
                              key={att.pct}
                              className="px-3 py-2 rounded-xl slate-well flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-slate-100">{att.label}</div>
                                <div className="text-[11px] luma-muted">
                                  {att.pct}% · блины: {plates.map((p) => p.label).join('+') || 'гриф'}
                                </div>
                              </div>
                              <span
                                className={`font-mono tabular text-sm font-extrabold shrink-0 ${
                                  idx === 2 ? 'text-sky-300' : 'text-slate-100'
                                }`}
                              >
                                {att.kg} кг
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                <div className="slate-card rounded-[20px] p-5">
                  <h3 className="text-sm font-semibold text-slate-50">Калькулятор e1RM (Эпли / Бжицки)</h3>
                  <div className="mt-3">
                    <select
                      value={calcExId}
                      onChange={(e) => setCalcExId(e.target.value as ExerciseId)}
                      className="w-full slate-well rounded-xl px-3 py-2.5 text-xs text-slate-100 focus:outline-none"
                    >
                      {exercises.map((ex) => (
                        <option key={ex.id} value={ex.id} className="bg-slate-950">
                          {ex.name}
                        </option>
                      ))}
                    </select>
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
                      isCalcPR ? 'ic-pr-sheen border-[#c8f550]/40' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] luma-muted">Расчётный 1ПМ</span>
                        {isCalcPR && (
                          <span className="ic-pr-badge px-2 py-0.5 rounded-full bg-[#c8f550] text-[#0b0d11] font-mono text-[9px] font-bold tracking-wider uppercase">
                            NEW PR +{prDeltaKg}
                          </span>
                        )}
                      </div>
                      <div className={`font-mono tabular text-2xl font-bold mt-0.5 ${isCalcPR ? 'text-[#c8f550]' : 'luma-title'}`}>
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
              <div key="body3d" className="space-y-4 ic-tab-from-right">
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
                    <MuscleLoad3D
                      todayLoad={todayMuscleLoad}
                      weekLoad={weekMuscleLoad}
                      hapticsEnabled={iosSettings.hapticsEnabled}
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
              <div key="progress" className="space-y-4 ic-tab-from-right">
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
