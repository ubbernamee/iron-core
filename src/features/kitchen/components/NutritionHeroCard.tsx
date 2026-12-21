import React, { useState } from 'react';
import { AnimatedNumber } from '../../../components/AnimatedNumber';
import { ChevronDownIcon, RotateCcwIcon } from '../../../components/Icons';
import { NativeiOSBridge } from '../../../engine/iosBridge';
import type { NutritionDayRecord, SeasonPhase } from '../../../types';
import type { WorkoutFuelProfile } from '../../../utils/kitchenEngine';

export interface NutritionHeroCardProps {
  workoutFuel: WorkoutFuelProfile;
  dayType: 'workout' | 'rest';
  onChangeDayType: (dayType: 'workout' | 'rest') => void;
  seasonPhase: SeasonPhase;
  setSeasonPhase: React.Dispatch<React.SetStateAction<SeasonPhase>>;
  prevNutritionDay: NutritionDayRecord | null;
  onRepeatYesterday: () => void;
  eatenKcal: number;
  targetKcal: number;
  remainKcal: number;
  tonnageBonusKcal: number;
  nutritionTotals: { kcal: number; p: number; f: number; c: number };
  targetProtein: number;
  targetFat: number;
  targetCarbs: number;
  hapticsEnabled: boolean;
}

type HeroMetricMode = 'remaining' | 'eaten';

export const NutritionHeroCard: React.FC<NutritionHeroCardProps> = React.memo(({
  workoutFuel,
  dayType,
  onChangeDayType,
  seasonPhase,
  setSeasonPhase,
  prevNutritionDay,
  onRepeatYesterday,
  eatenKcal,
  targetKcal,
  remainKcal,
  tonnageBonusKcal,
  nutritionTotals,
  targetProtein,
  targetFat,
  targetCarbs,
  hapticsEnabled,
}) => {
  const [heroMode, setHeroMode] = useState<HeroMetricMode>('remaining');
  const [fuelExpanded, setFuelExpanded] = useState<boolean>(false);

  const safeTargetKcal = Math.max(1, targetKcal);
  const overKcal = Math.max(0, eatenKcal - targetKcal);
  const kcalRatio = Math.min(1, eatenKcal / safeTargetKcal);
  const kcalPct = Math.round((eatenKcal / safeTargetKcal) * 100);

  const arcR = 54;
  const arcCircumference = 2 * Math.PI * arcR;
  const arcSpan = arcCircumference * 0.72;
  const arcFill = arcSpan * kcalRatio;

  const protCur = Math.round(nutritionTotals.p);
  const fatCur = Math.round(nutritionTotals.f);
  const carbCur = Math.round(nutritionTotals.c);

  const macros = [
    {
      label: 'Белки',
      cur: protCur,
      target: targetProtein,
      pct: Math.min(100, Math.round((nutritionTotals.p / Math.max(1, targetProtein)) * 100)),
      color: 'var(--ic-accent)',
    },
    {
      label: 'Жиры',
      cur: fatCur,
      target: targetFat,
      pct: Math.min(100, Math.round((nutritionTotals.f / Math.max(1, targetFat)) * 100)),
      color: 'var(--ic-bar-secondary)',
    },
    {
      label: 'Углеводы',
      cur: carbCur,
      target: targetCarbs,
      pct: Math.min(100, Math.round((nutritionTotals.c / Math.max(1, targetCarbs)) * 100)),
      color: 'var(--ic-bar-tertiary)',
    },
  ];

  const toggleHeroMode = () => {
    NativeiOSBridge.haptic('light', hapticsEnabled);
    setHeroMode((prev) => (prev === 'remaining' ? 'eaten' : 'remaining'));
  };

  return (
    <div data-tour="kitchen-hero" className="slate-card rounded-[20px] p-4 sm:p-5 space-y-4">
      {/* Top Bar: Compact Fuel Pill + Day Type Switch + Repeat Yesterday */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              setFuelExpanded((v) => !v);
            }}
            aria-expanded={fuelExpanded}
            className="ic-tactile luma-surface-pill max-w-full px-2.5 py-1.5 rounded-full inline-flex items-center gap-1.5 min-w-0"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--ic-accent)] shrink-0" />
            <span className="text-[11px] font-semibold luma-title truncate">
              {workoutFuel.label}
            </span>
            <span className="font-mono tabular text-[10.5px] font-semibold ic-signal-text shrink-0">
              {workoutFuel.carbDeltaPct >= 0 ? `+${workoutFuel.carbDeltaPct}%` : `${workoutFuel.carbDeltaPct}%`} У
            </span>
            <ChevronDownIcon
              className={`w-3 h-3 luma-muted shrink-0 transition-transform duration-200 ${
                fuelExpanded ? 'rotate-180' : ''
              }`}
            />
          </button>

          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            <div className="ic-readiness-dial relative inline-grid grid-cols-2 p-0.5 rounded-full">
              <div
                aria-hidden="true"
                style={{
                  width: 'calc((100% - 4px) / 2)',
                  transform: `translate3d(${dayType === 'rest' ? 100 : 0}%, 0, 0)`,
                }}
                className="ic-segmented-thumb pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 rounded-full bg-[var(--ic-accent)]"
              />
              {(
                [
                  { id: 'workout', label: 'Тренировка' },
                  { id: 'rest', label: 'Отдых' },
                ] as const
              ).map((mode) => {
                const active = dayType === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => {
                      NativeiOSBridge.haptic('light', hapticsEnabled);
                      onChangeDayType(mode.id);
                    }}
                    className={`ic-press-sm relative z-10 px-2.5 py-1 rounded-full text-[11px] text-center whitespace-nowrap transition-colors ${
                      active ? 'text-[var(--ic-accent-fg)] font-semibold' : 'luma-muted font-medium hover:opacity-100'
                    }`}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>

            {prevNutritionDay && prevNutritionDay.entries.length > 0 && (
              <button
                type="button"
                onClick={onRepeatYesterday}
                aria-label="Повторить вчерашний день"
                title="Повторить вчерашний день"
                className="luma-surface-pill w-8 h-8 rounded-full flex items-center justify-center active:scale-90 transition-transform"
              >
                <RotateCcwIcon className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Pre/Post-Workout Fuel Windows */}
        <div className={`ic-accordion !mt-0 ${fuelExpanded ? 'is-open' : ''}`} aria-hidden={!fuelExpanded}>
          <div className="ic-accordion-inner">
            <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
              <div className="slate-well rounded-xl px-2.5 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-1 min-w-0">
                <span className="luma-muted truncate">До зала (1.5ч)</span>
                <span className="font-mono tabular font-semibold luma-title whitespace-nowrap">
                  У {workoutFuel.preWorkoutCarbs}г · Б {workoutFuel.preWorkoutProtein}г
                </span>
              </div>
              <div className="slate-well rounded-xl px-2.5 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-1 min-w-0">
                <span className="luma-muted truncate">После зала</span>
                <span className="font-mono tabular font-semibold luma-title whitespace-nowrap">
                  Б {workoutFuel.postWorkoutProtein}г · У {workoutFuel.postWorkoutCarbs}г
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive 260-deg Arc Gauge (Tap toggles Remaining / Eaten) */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <div className="text-center min-w-0">
          <div
            className={`font-mono tabular text-[17px] font-semibold ${
              heroMode === 'eaten' && overKcal > 0 ? 'text-[var(--ic-status-warn-ink)]' : 'luma-title'
            }`}
          >
            {heroMode === 'remaining' ? (
              <AnimatedNumber value={eatenKcal} />
            ) : overKcal > 0 ? (
              <>
                +<AnimatedNumber value={overKcal} />
              </>
            ) : (
              <AnimatedNumber value={remainKcal} />
            )}
          </div>
          <div className="text-[11px] luma-muted mt-0.5">
            {heroMode === 'remaining' ? 'Съедено' : overKcal > 0 ? 'Перебор' : 'Осталось'}
          </div>
        </div>

        <button
          type="button"
          onClick={toggleHeroMode}
          aria-pressed={heroMode === 'eaten'}
          aria-label="Переключить режим отображения калорий: осталось или съедено"
          className="ic-press-sm group relative w-36 h-36 flex items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ic-accent)]"
        >
          <svg className="w-36 h-36" viewBox="0 0 132 132" aria-hidden="true">
            <g transform="rotate(140 66 66)">
              <circle
                cx="66"
                cy="66"
                r={arcR}
                fill="none"
                stroke="var(--ic-track-bg)"
                strokeWidth="7.5"
                strokeLinecap="round"
                strokeDasharray={`${arcSpan} ${arcCircumference}`}
              />
              <circle
                cx="66"
                cy="66"
                r={arcR}
                fill="none"
                stroke={overKcal > 0 ? 'var(--ic-status-warn-ink)' : 'var(--ic-accent)'}
                strokeWidth="7.5"
                strokeLinecap="round"
                strokeDasharray={`${arcFill} ${arcCircumference}`}
                className="ic-ring-progress"
              />
            </g>
          </svg>
          <div
            key={heroMode}
            className="ic-collapse-in absolute inset-0 flex flex-col items-center justify-center pt-1.5"
          >
            <span
              className={`font-mono tabular text-[28px] font-bold tracking-[-0.03em] leading-none ${
                heroMode === 'remaining' && overKcal > 0 ? 'text-[var(--ic-status-warn-ink)]' : 'luma-title'
              }`}
            >
              {heroMode === 'remaining' ? (
                overKcal > 0 ? (
                  <>
                    +<AnimatedNumber value={overKcal} />
                  </>
                ) : (
                  <AnimatedNumber value={remainKcal} />
                )
              ) : (
                <AnimatedNumber value={eatenKcal} />
              )}
            </span>
            <span className="text-[11px] luma-muted mt-1 font-medium">
              {heroMode === 'remaining'
                ? overKcal > 0
                  ? 'Перебор'
                  : 'Осталось'
                : `Съедено · ${kcalPct}%`}
            </span>
            <span className="flex items-center gap-1 mt-2" aria-hidden="true">
              <span
                className={`w-1 h-1 rounded-full transition-opacity ${
                  heroMode === 'remaining' ? 'bg-[var(--ic-accent)] opacity-100' : 'bg-[var(--ic-ink-muted)] opacity-40'
                }`}
              />
              <span
                className={`w-1 h-1 rounded-full transition-opacity ${
                  heroMode === 'eaten' ? 'bg-[var(--ic-accent)] opacity-100' : 'bg-[var(--ic-ink-muted)] opacity-40'
                }`}
              />
            </span>
          </div>
        </button>

        <div className="text-center min-w-0">
          <div className="font-mono tabular text-[17px] font-semibold luma-title">
            {targetKcal}
          </div>
          <div className="text-[11px] luma-muted mt-0.5 truncate">
            {tonnageBonusKcal > 0 ? (
              <>
                <span className="font-mono tabular">+{tonnageBonusKcal}</span> тоннаж
              </>
            ) : (
              'Цель'
            )}
          </div>
        </div>
      </div>

      {/* Season Phase Selector (Cut / Maintain / Bulk) */}
      <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[var(--ic-divider)]">
        <span className="text-[11px] luma-muted">Фаза сезона</span>
        <div className="slate-well relative inline-grid grid-cols-3 p-0.5 rounded-full border border-[var(--ic-card-border)]">
          <div
            aria-hidden="true"
            style={{
              width: 'calc((100% - 4px) / 3)',
              transform: `translate3d(${
                (seasonPhase === 'cut' ? 0 : seasonPhase === 'maintain' ? 1 : 2) * 100
              }%, 0, 0)`,
            }}
            className="ic-segmented-thumb pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 rounded-full bg-[var(--ic-accent)]"
          />
          {(
            [
              { id: 'cut', label: 'Сушка' },
              { id: 'maintain', label: 'Норма' },
              { id: 'bulk', label: 'Набор' },
            ] as const
          ).map((ph) => {
            const active = seasonPhase === ph.id;
            return (
              <button
                key={ph.id}
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', hapticsEnabled);
                  setSeasonPhase(ph.id);
                }}
                className={`ic-press-sm relative z-10 px-2.5 py-1 rounded-full text-[11px] text-center whitespace-nowrap transition-colors ${
                  active ? 'text-[var(--ic-accent-fg)] font-semibold' : 'luma-muted font-medium hover:opacity-100'
                }`}
              >
                {ph.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3 Macro Columns (synchronized with Remaining / Eaten mode) */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-4 pt-2.5 border-t border-[var(--ic-divider)]">
        {macros.map((m) => {
          const rem = m.target - m.cur;
          const isOver = rem < 0;
          return (
            <div key={m.label} className="min-w-0 space-y-1.5">
              <div className="flex items-baseline justify-between gap-1">
                <span className="text-[11px] luma-muted truncate">{m.label}</span>
              </div>
              <div className="ic-bar-track ic-bar-track--sm w-full">
                {(() => {
                  const p = Math.max(0, Math.min(1, m.pct / 100));
                  const stateCls = p <= 0 ? '' : p >= 1 ? 'is-full' : 'is-drift';
                  return (
                    <div
                      style={
                        {
                          '--ic-p': `${p}`,
                          '--ic-bar-color': isOver ? 'var(--ic-status-warn-ink)' : m.color,
                        } as React.CSSProperties
                      }
                      className={`ic-bar-fill ${stateCls}`}
                    />
                  );
                })()}
              </div>
              <div className="font-mono tabular text-[10.5px] sm:text-[11px] font-medium whitespace-nowrap">
                {heroMode === 'remaining' ? (
                  isOver ? (
                    <span className="text-[var(--ic-status-warn-ink)]">+{Math.abs(rem)} г</span>
                  ) : (
                    <span className="luma-title">
                      <span className="luma-muted font-normal">ост. </span>
                      {rem} г
                    </span>
                  )
                ) : (
                  <span className="luma-title">
                    {m.cur} <span className="luma-muted font-normal">/ {m.target} г</span>
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});
