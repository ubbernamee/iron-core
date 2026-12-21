import React, { useMemo, useState } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';
import { DraftNumberInput } from './DraftNumberInput';
import { calculatePlatesPerSide, roundToStep } from '../engine/math';
import { ExerciseConfig, ExerciseId, WorkoutSessionRecord } from '../types';
import { AccentPreset, VisualTheme } from '../utils/appHelpers';
import { shareOrDownloadStory9x16 } from '../utils/storyCard9x16';

interface StrengthPassportWidgetsProps {
  section?: 'all' | 'predictor' | 'deload' | 'stories';
  exercises: ExerciseConfig[];
  workoutSessions: WorkoutSessionRecord[];
  athleteName: string;
  sbdTotal: number;
  dotsScore: number;
  visualTheme?: VisualTheme;
  accentPreset?: AccentPreset;
  hapticsEnabled: boolean;
  onToast: (msg: string, ms?: number) => void;
}

export const StrengthPassportWidgets: React.FC<StrengthPassportWidgetsProps> = ({
  section = 'all',
  exercises,
  workoutSessions,
  athleteName,
  sbdTotal,
  dotsScore,
  visualTheme = 'graphite',
  accentPreset = 'lime',
  hapticsEnabled,
  onToast,
}) => {
  const [selectedLift, setSelectedLift] = useState<ExerciseId>('bench');
  const currentLift = exercises.find((e) => e.id === selectedLift) || exercises[0];
  const cur1RM = currentLift?.oneRepMax || 100;
  const barbellKg = currentLift?.barbellWeight || 20;

  // Per-exercise goal map so switching Присед / Жим / Тяга remembers each lift's goal
  const [goalByLift, setGoalByLift] = useState<Record<string, number>>({});
  const defaultGoal = Math.ceil((cur1RM + 10) / 5) * 5;
  const targetKg = goalByLift[selectedLift] ?? defaultGoal;
  const setTargetKg = (nextVal: number) => {
    const clamped = Math.max(barbellKg, Math.min(450, Math.round(nextVal * 2) / 2));
    setGoalByLift((prev) => ({ ...prev, [selectedLift]: clamped }));
  };

  const [exportingPeriod, setExportingPeriod] = useState<'month' | 'year' | null>(null);

  // 1. Deload Engine: 8-week weekly tonnage bars + fatigue / peak status
  const weeklyData = useMemo(() => {
    const now = new Date();
    const weeks: { label: string; tonnage: number; sessions: number }[] = [];

    for (let i = 7; i >= 0; i--) {
      const end = new Date(now);
      end.setHours(23, 59, 59, 999);
      end.setDate(end.getDate() - i * 7);
      const start = new Date(end);
      start.setDate(start.getDate() - 6);
      start.setHours(0, 0, 0, 0);

      let tonnage = 0;
      let count = 0;
      for (const s of workoutSessions) {
        const d = new Date(s.date);
        if (!Number.isNaN(d.getTime()) && d >= start && d <= end) {
          tonnage += Number(s.tonnageKg) || 0;
          count += 1;
        }
      }
      weeks.push({
        label: i === 0 ? 'Тек.' : `-${i}н`,
        tonnage: Math.round(tonnage),
        sessions: count,
      });
    }

    const maxTonnage = Math.max(1000, ...weeks.map((w) => w.tonnage));
    const recent3 = weeks.slice(-3);
    const avgBase =
      weeks.slice(0, 5).reduce((s, w) => s + w.tonnage, 0) /
      Math.max(1, weeks.slice(0, 5).filter((w) => w.tonnage > 0).length);

    const curWeekTonnage = weeks[7].tonnage;
    const prevWeekTonnage = weeks[6].tonnage;
    const consecutiveHeavy = recent3.filter((w) => w.tonnage > 0 && w.tonnage >= avgBase * 1.12).length;

    let status: { label: string; hint: string; tone: 'good' | 'peak' | 'deload' } = {
      label: 'Плавный рост',
      hint: 'Нагрузка сбалансирована — можно держать рабочий объём и прибавлять по +2.5 кг.',
      tone: 'good',
    };

    if (consecutiveHeavy >= 3 || (avgBase > 0 && curWeekTonnage > avgBase * 1.38)) {
      status = {
        label: 'Пора Deload',
        hint: 'Накоплена усталость за последние недели. Снизь объём на 30–35% на 1 неделю для суперкомпенсации.',
        tone: 'deload',
      };
    } else if (
      prevWeekTonnage > 0 &&
      curWeekTonnage > 0 &&
      curWeekTonnage < prevWeekTonnage * 0.72 &&
      prevWeekTonnage >= avgBase
    ) {
      status = {
        label: 'Пик формы',
        hint: 'Объём снижен после тяжёлого блока — отличное окно для проходки нового 1ПМ.',
        tone: 'peak',
      };
    }

    return { weeks, maxTonnage, status };
  }, [workoutSessions]);

  // 2. Unified PR Predictor & 3-Attempt Meet Planner
  const plan = useMemo(() => {
    const hist = currentLift?.history || [];
    const recentSessions = weeklyData.weeks.slice(-4).reduce((s, w) => s + w.sessions, 0);
    const weeklyFreq = recentSessions / 4;
    const baseRate = selectedLift === 'bench' ? 0.85 : 1.35;
    const freqFactor = weeklyFreq >= 3 ? 1.15 : weeklyFreq >= 1.5 ? 1.0 : 0.85;
    let weeklyGainKg = Number((baseRate * freqFactor).toFixed(2));

    if (hist.length >= 2) {
      const first = hist[0];
      const last = hist[hist.length - 1];
      const daysDiff = Math.max(
        7,
        (new Date(last.date).getTime() - new Date(first.date).getTime()) / (1000 * 60 * 60 * 24)
      );
      const gain = last.weight - first.weight;
      if (gain > 0) {
        weeklyGainKg = Number(Math.max(0.5, Math.min(4.5, (gain / daysDiff) * 7)).toFixed(2));
      }
    }

    const kgLeft = Math.max(0, Number((targetKg - cur1RM).toFixed(1)));
    const weeksNeeded = kgLeft > 0 ? Math.max(1, Math.ceil(kgLeft / weeklyGainKg)) : 0;
    const etaDate = new Date();
    etaDate.setDate(etaDate.getDate() + weeksNeeded * 7);

    // 3-attempt progression anchored to current 1RM and target PR
    const attempt3Kg = roundToStep(
      kgLeft > 0 ? Math.min(targetKg, Math.max(cur1RM * 1.025, cur1RM + 2.5)) : Math.max(cur1RM * 1.02, cur1RM + 2.5),
      2.5,
      barbellKg
    );
    const attempts = [
      {
        label: '1-я · Уверенная',
        pct: 92,
        kg: roundToStep(cur1RM * 0.92, 2.5, barbellKg),
      },
      {
        label: '2-я · Рабочий макс',
        pct: 97,
        kg: roundToStep(cur1RM * 0.97, 2.5, barbellKg),
      },
      {
        label: '3-я · Новый PR',
        pct: Math.round((attempt3Kg / Math.max(1, cur1RM)) * 100),
        kg: attempt3Kg,
      },
    ];

    return {
      kgLeft,
      weeklyGainKg,
      weeksNeeded,
      etaLabel: etaDate.toLocaleDateString('ru-RU', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
      attempts,
    };
  }, [currentLift, cur1RM, targetKg, barbellKg, selectedLift, weeklyData.weeks]);

  const handleExportStory = async (period: 'month' | 'year') => {
    NativeiOSBridge.haptic('medium', hapticsEnabled);
    setExportingPeriod(period);
    try {
      const ok = await shareOrDownloadStory9x16({
        period,
        athleteName,
        sbdTotal,
        dotsScore,
        exercises,
        sessions: workoutSessions,
        visualTheme:
          (document.documentElement.getAttribute('data-theme') as VisualTheme) || visualTheme,
        accentPreset,
      });
      if (ok) {
        NativeiOSBridge.haptic('success', hapticsEnabled);
        onToast(
          period === 'month' ? 'Карточка месяца 9:16 готова' : 'Итоги года 9:16 готовы',
          2500
        );
      }
    } finally {
      setExportingPeriod(null);
    }
  };

  const sliderMin = Math.max(barbellKg, Math.floor(cur1RM / 5) * 5);
  const sliderMax = Math.max(sliderMin + 50, Math.ceil((cur1RM + 60) / 5) * 5);

  return (
    <div className="space-y-4">
      {/* 1. Unified PR Planner & Forecast Card */}
      {(section === 'all' || section === 'predictor') && (
        <div className="slate-card rounded-[20px] p-4 sm:p-5 space-y-3.5">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-[15px] font-semibold tracking-[-0.02em] luma-title">
              План на рекорд
            </h3>
            <span className="font-mono tabular text-[11px] luma-muted">
              +{plan.weeklyGainKg} кг/нед
            </span>
          </div>

          {/* Lift Selector */}
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'squat', label: 'Присед' },
                { id: 'bench', label: 'Жим' },
                { id: 'deadlift', label: 'Тяга' },
              ] as { id: ExerciseId; label: string }[]
            ).map((lf) => (
              <button
                key={lf.id}
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', hapticsEnabled);
                  setSelectedLift(lf.id);
                }}
                className={`py-1.5 rounded-xl text-xs font-semibold transition-colors active:scale-95 ${
                  selectedLift === lf.id
                    ? 'ic-mono-pill-active luma-title'
                    : 'luma-surface-tile luma-muted'
                }`}
              >
                {lf.label}
              </button>
            ))}
          </div>

          {/* Target Input + Timeline Forecast */}
          <div className="p-3 rounded-2xl slate-well space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[10px] uppercase tracking-wider luma-muted">
                  Цель (сейчас {cur1RM} кг)
                </div>
                <div className="flex items-center gap-1.5 mt-1">
                  <DraftNumberInput
                    allowDecimal
                    min={0}
                    max={600}
                    fallback={cur1RM}
                    value={targetKg}
                    onCommit={(val) => setTargetKg(val)}
                    onLiveChange={(parsed) => {
                      if (parsed !== null && parsed >= 0) setTargetKg(parsed);
                    }}
                    className="w-20 bg-transparent border border-[var(--ic-card-border)] rounded-lg px-2 py-1 ic-metric-display text-[18px] font-semibold luma-title focus:outline-none"
                  />
                  <span className="font-mono text-xs luma-muted">кг</span>
                </div>
              </div>

              <div className="text-right">
                <div className="text-[10px] uppercase tracking-wider luma-muted">Ориентир</div>
                <div className="font-mono tabular text-sm font-bold luma-title mt-1">
                  {plan.kgLeft <= 0 ? 'В цели' : `~${plan.weeksNeeded} нед.`}
                </div>
                <div className="text-[11px] luma-muted mt-0.5">
                  {plan.kgLeft <= 0
                    ? 'Доступна новая цель'
                    : `${plan.etaLabel} (+${plan.kgLeft} кг)`}
                </div>
              </div>
            </div>

            <input
              type="range"
              min={sliderMin}
              max={sliderMax}
              step={2.5}
              value={Math.min(sliderMax, Math.max(sliderMin, targetKg))}
              onChange={(e) => setTargetKg(Number(e.target.value))}
              aria-label="Целевой вес рекорда"
              className="ic-luxury-slider w-full"
            />
          </div>

          {/* 3-Attempt Meet Progression with Plate Breakdown */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-mono uppercase tracking-wider luma-muted">
              3 попытки
            </div>
            {plan.attempts.map((att, idx) => {
              const { plates } = calculatePlatesPerSide(att.kg, barbellKg);
              return (
                <div
                  key={`${att.label}-${idx}`}
                  className="px-3 py-2 rounded-xl slate-well flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold luma-title">{att.label}</div>
                    <div className="text-[11px] luma-muted truncate">
                      {att.pct}% · блины: {plates.map((p) => p.label).join('+') || 'гриф'}
                    </div>
                  </div>
                  <span
                    className={`font-mono tabular text-sm font-bold shrink-0 ${
                      idx === 2 ? 'ic-signal-text' : 'luma-title'
                    }`}
                  >
                    {att.kg} кг
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. Deload Engine (8-Week Load vs Recovery) */}
      {(section === 'all' || section === 'deload') && (
        <div className="slate-card rounded-[20px] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[14px] font-semibold luma-title">Нагрузка и Deload</h3>
              <div className="text-[11px] luma-muted mt-0.5">8 недель</div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full font-mono text-[10px] font-bold ${
                weeklyData.status.tone === 'deload'
                  ? 'bg-[#ff5a1f]/20 text-[#ff5a1f]'
                  : weeklyData.status.tone === 'peak'
                    ? 'bg-[var(--ic-accent-soft)] ic-signal-text'
                    : 'bg-emerald-500/15 text-emerald-400'
              }`}
            >
              {weeklyData.status.label}
            </span>
          </div>

          {/* 8-Week Bar Chart */}
          <div className="grid grid-cols-8 gap-1.5 items-end h-24 pt-2">
            {weeklyData.weeks.map((w, idx) => {
              const pct = Math.max(8, Math.round((w.tonnage / weeklyData.maxTonnage) * 100));
              const isCurrent = idx === weeklyData.weeks.length - 1;
              return (
                <div key={w.label} className="flex flex-col items-center gap-1 h-full justify-end">
                  <div className="w-full flex-1 flex items-end">
                    <div
                      style={{ height: `${w.tonnage > 0 ? pct : 6}%` }}
                      className={`w-full rounded-t-md transition-colors ${
                        isCurrent
                          ? weeklyData.status.tone === 'deload'
                            ? 'bg-[#ff5a1f]'
                            : 'bg-[var(--ic-accent)]'
                          : w.tonnage > 0
                            ? 'bg-white/25'
                            : 'bg-white/[0.06]'
                      }`}
                      title={`${w.tonnage} кг · ${w.sessions} трен.`}
                    />
                  </div>
                  <span className="font-mono text-[9px] luma-muted">{w.label}</span>
                </div>
              );
            })}
          </div>

          <div className="text-[11px] luma-muted leading-relaxed pt-1 border-t border-[var(--ic-card-border)]">
            {weeklyData.status.hint}
          </div>
        </div>
      )}

      {/* 3. Compact Inline Stories 9:16 Bar */}
      {(section === 'all' || section === 'stories') && (
        <div className="slate-well rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 border border-white/[0.06]">
          <span className="text-xs font-medium luma-muted">Экспорт сторис 9:16</span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={exportingPeriod !== null}
              onClick={() => handleExportStory('month')}
              className="px-3 py-1.5 rounded-full ic-mono-btn text-[11px] font-semibold active:scale-95 transition-[transform,opacity] disabled:opacity-50"
            >
              {exportingPeriod === 'month' ? 'Сборка...' : 'За месяц'}
            </button>
            <button
              type="button"
              disabled={exportingPeriod !== null}
              onClick={() => handleExportStory('year')}
              className="px-3 py-1.5 rounded-full luma-surface-tile text-[11px] font-medium luma-muted hover:luma-title active:scale-95 transition-[transform,opacity] disabled:opacity-50"
            >
              {exportingPeriod === 'year' ? 'Сборка...' : 'За год'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
