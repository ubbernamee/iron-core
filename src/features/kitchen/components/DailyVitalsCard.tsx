import React from 'react';
import { AnimatedNumber } from '../../../components/AnimatedNumber';
import { CheckIcon, DropletIcon, PlusIcon } from '../../../components/Icons';
import { NativeiOSBridge } from '../../../engine/iosBridge';
import type { NutritionLog } from '../../../types';
import { DAILY_SUPPLEMENTS } from '../../../utils/appHelpers';

export interface DailyVitalsCardProps {
  bodyweight: number;
  targetProtein: number;
  setNutritionLog: React.Dispatch<React.SetStateAction<NutritionLog>>;
  waterMl: number;
  setWaterMl: React.Dispatch<React.SetStateAction<number>>;
  waterTargetMl: number;
  waterRemainingMl: number;
  waterPct: number;
  waterTrainingBoost: boolean;
  setWaterTrainingBoost: React.Dispatch<React.SetStateAction<boolean>>;
  waterPulseKey: number;
  setWaterPulseKey: React.Dispatch<React.SetStateAction<number>>;
  supplementsDone: Record<string, boolean>;
  setSupplementsDone: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  hapticsEnabled: boolean;
}

export const DailyVitalsCard: React.FC<DailyVitalsCardProps> = React.memo(({
  bodyweight,
  targetProtein,
  setNutritionLog,
  waterMl,
  setWaterMl,
  waterTargetMl,
  waterRemainingMl,
  waterPct,
  waterTrainingBoost,
  setWaterTrainingBoost,
  waterPulseKey,
  setWaterPulseKey,
  supplementsDone,
  setSupplementsDone,
  hapticsEnabled,
}) => {
  const effectiveBodyweight = bodyweight || 78;
  const doneSupplementsCount = DAILY_SUPPLEMENTS.filter((s) => Boolean(supplementsDone[s.id])).length;

  return (
    <div className="slate-card rounded-[20px]">
      <div className="rounded-[20px] overflow-hidden divide-y divide-[var(--ic-divider)]">
      {/* Row 1: Bodyweight Stepper */}
      <div className="px-4 py-3.5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-semibold luma-title">Вес тела</div>
          <div className="font-mono tabular text-[11px] luma-muted mt-0.5">
            Норма белка · Б {targetProtein} г
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              setNutritionLog((prev) => ({
                ...prev,
                bodyweight: Math.max(35, Number(((prev.bodyweight || 78) - 0.5).toFixed(1))),
              }));
            }}
            aria-label="Уменьшить вес на 0.5 кг"
            className="ic-press-sm w-9 h-9 rounded-full luma-surface-pill text-base font-medium flex items-center justify-center"
          >
            −
          </button>
          <div className="font-mono tabular text-[20px] font-bold luma-title tracking-[-0.02em] min-w-[74px] text-center">
            <AnimatedNumber value={effectiveBodyweight} decimals={1} />
            <span className="font-sans text-[11px] font-normal luma-muted ml-1">кг</span>
          </div>
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              setNutritionLog((prev) => ({
                ...prev,
                bodyweight: Math.min(200, Number(((prev.bodyweight || 78) + 0.5).toFixed(1))),
              }));
            }}
            aria-label="Увеличить вес на 0.5 кг"
            className="ic-press-sm w-9 h-9 rounded-full luma-surface-pill text-base font-medium flex items-center justify-center"
          >
            +
          </button>
        </div>
      </div>

      {/* Row 2: Water Tracker */}
      <div className="px-4 py-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold luma-title">
            <DropletIcon className="w-3.5 h-3.5 luma-muted" />
            <span>Вода</span>
          </span>
          <span
            className="font-mono tabular text-[11px] luma-muted inline-flex items-center gap-1"
            title={`35 мл × ${effectiveBodyweight} кг${waterTrainingBoost ? ' + 500 мл за тренировку' : ''}`}
          >
            {waterRemainingMl > 0 ? (
              <span>
                Ещё {(waterRemainingMl / 1000).toFixed(2)} л · цель {(waterTargetMl / 1000).toFixed(2)} л
              </span>
            ) : (
              <span className="text-[var(--ic-status-done-ink)] font-semibold inline-flex items-center gap-1">
                <CheckIcon className="w-3 h-3" />
                <span>Норма {(waterTargetMl / 1000).toFixed(2)} л</span>
              </span>
            )}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('light', hapticsEnabled);
                setWaterMl((w) => Math.max(0, w - 250));
              }}
              disabled={waterMl <= 0}
              aria-label="Убавить 250 мл"
              className="ic-press-sm w-9 h-9 rounded-full luma-surface-pill text-base font-medium flex items-center justify-center disabled:opacity-35"
            >
              −
            </button>
            <div className="font-mono tabular text-[20px] font-bold luma-title leading-none min-w-[78px] text-center">
              <AnimatedNumber value={waterMl} />
              <span className="font-sans text-[11px] font-normal luma-muted ml-1">мл</span>
            </div>
            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('medium', hapticsEnabled);
                setWaterMl((w) => w + 250);
                setWaterPulseKey((k) => k + 1);
              }}
              aria-label="Добавить 250 мл"
              className="ic-press-sm w-9 h-9 rounded-full luma-primary-btn flex items-center justify-center"
            >
              <PlusIcon className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('light', hapticsEnabled);
                setWaterTrainingBoost((v) => !v);
              }}
              className={`ic-tactile px-2.5 py-1.5 rounded-full text-[10.5px] font-medium inline-flex items-center gap-1 ${
                waterTrainingBoost
                  ? 'bg-[var(--ic-accent-soft)] text-[var(--ic-ink)] border border-[var(--ic-accent-border)]'
                  : 'luma-surface-tile luma-muted'
              }`}
            >
              {waterTrainingBoost && <CheckIcon className="w-2.5 h-2.5" />}
              <span>{waterTrainingBoost ? 'Зал +0.5 л' : '+ Зал 0.5 л'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('medium', hapticsEnabled);
                setWaterMl((w) => w + 500);
                setWaterPulseKey((k) => k + 1);
              }}
              className="ic-press-sm px-2.5 py-1.5 rounded-full luma-surface-tile text-[10.5px] font-mono tabular font-semibold luma-title"
            >
              +500 мл
            </button>
          </div>
        </div>

        {(() => {
          const p = Math.max(0, Math.min(1, waterPct / 100));
          const stateCls = p <= 0 ? '' : p >= 1 ? 'is-full' : 'is-drift';
          // Subtle non-breaking marks strictly at real round liter steps (up to 3)
          const stepMl = waterTargetMl <= 1800 ? 500 : 1000;
          const marks: number[] = [];
          if (waterTargetMl > stepMl) {
            for (let ml = stepMl; ml < waterTargetMl - 100; ml += stepMl) {
              marks.push((ml / waterTargetMl) * 100);
              if (marks.length >= 3) break;
            }
          }
          return (
            <div className="ic-bar-track w-full">
              {marks.map((pctPos) => (
                <span
                  key={pctPos}
                  aria-hidden="true"
                  className="ic-bar-mark"
                  style={{ left: `${pctPos.toFixed(2)}%` }}
                />
              ))}
              <div
                style={
                  {
                    '--ic-p': `${p}`,
                    '--ic-bar-color': waterPct >= 100 ? 'var(--ic-accent)' : 'var(--ic-ink)',
                  } as React.CSSProperties
                }
                className={`ic-bar-fill ${stateCls}`}
              >
                {waterPulseKey > 0 && <span key={waterPulseKey} className="ic-bar-sheen" />}
              </div>
            </div>
          );
        })()}
      </div>

      {/* Row 3: Compact Supplements Grid */}
      <div className="px-4 py-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold luma-title">БАДы</span>
          <span className="font-mono tabular text-[11px] luma-muted">
            {doneSupplementsCount} / {DAILY_SUPPLEMENTS.length}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          {DAILY_SUPPLEMENTS.map((sup) => {
            const done = Boolean(supplementsDone[sup.id]);
            return (
              <button
                key={sup.id}
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', hapticsEnabled);
                  setSupplementsDone((prev) => ({ ...prev, [sup.id]: !done }));
                }}
                className={`ic-tactile min-w-0 overflow-hidden px-2.5 py-2 rounded-xl text-left flex items-center gap-2 transition-colors ${
                  done ? 'bg-[var(--ic-accent-soft)] border border-[var(--ic-accent-border)]' : 'luma-surface-tile'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-md flex items-center justify-center shrink-0 ${
                    done ? 'bg-[var(--ic-accent)] text-[var(--ic-accent-fg)]' : 'border border-[var(--ic-card-active-border)]'
                  }`}
                >
                  {done && <CheckIcon className="w-2.5 h-2.5" />}
                </span>
                <span className={`text-xs font-medium truncate ${done ? 'luma-title' : 'luma-muted'}`}>
                  {sup.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      </div>
    </div>
  );
});
