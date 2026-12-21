import React from 'react';
import { ChevronDownIcon, CloseIcon, PlusIcon } from '../../../components/Icons';
import { NativeiOSBridge } from '../../../engine/iosBridge';
import type { MealTemplate, ShoppingItem } from '../../../types';
import type { PrepIngredientsSummary } from '../../../utils/kitchenEngine';

export interface MealPrepCardProps {
  mealPrepPlan: Record<string, string[]>;
  setMealPrepPlan: React.Dispatch<React.SetStateAction<Record<string, string[]>>>;
  mealTemplates: MealTemplate[];
  dayTonnage: number;
  showMealPrep: boolean;
  setShowMealPrep: React.Dispatch<React.SetStateAction<boolean>>;
  prepDayKey: string;
  setPrepDayKey: React.Dispatch<React.SetStateAction<string>>;
  prepBatchDays: 2 | 3;
  setPrepBatchDays: React.Dispatch<React.SetStateAction<2 | 3>>;
  prepSummary: PrepIngredientsSummary;
  setShoppingList: React.Dispatch<React.SetStateAction<ShoppingItem[]>>;
  onBuildWeeklyShopping: () => void;
  onCookRecipe: (meal: MealTemplate) => void;
  hapticsEnabled: boolean;
  showToast: (msg: string, ms?: number) => void;
}

const WEEK_DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

export const MealPrepCard: React.FC<MealPrepCardProps> = React.memo(({
  mealPrepPlan,
  setMealPrepPlan,
  mealTemplates,
  dayTonnage,
  showMealPrep,
  setShowMealPrep,
  prepDayKey,
  setPrepDayKey,
  prepBatchDays,
  setPrepBatchDays,
  prepSummary,
  setShoppingList,
  onBuildWeeklyShopping,
  onCookRecipe,
  hapticsEnabled,
  showToast,
}) => {
  const totalPlanned = Object.values(mealPrepPlan).flat().length;

  return (
    <div className="slate-card rounded-[20px] p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold luma-title">План питания на неделю</div>
          <div className="text-[11px] luma-muted font-mono tabular">
            {totalPlanned} блюд запланировано
            {dayTonnage > 0 ? ` · сегодня ${dayTonnage} кг` : ''}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            NativeiOSBridge.haptic('light', hapticsEnabled);
            setShowMealPrep((v) => !v);
          }}
          aria-expanded={showMealPrep}
          className="ic-press-sm luma-surface-pill h-8 px-3 rounded-full text-xs font-medium inline-flex items-center gap-1.5 shrink-0"
        >
          <span>{showMealPrep ? 'Свернуть' : 'Открыть'}</span>
          <ChevronDownIcon
            className={`w-3 h-3 transition-transform duration-200 ${showMealPrep ? 'rotate-180' : ''}`}
          />
        </button>
      </div>

      <div className={`ic-accordion !mt-0 ${showMealPrep ? 'is-open' : ''}`} aria-hidden={!showMealPrep}>
        <div className="ic-accordion-inner">
          <div className="space-y-3 pt-3">
            <div className="grid grid-cols-7 gap-1">
              {WEEK_DAYS.map((d) => {
                const cnt = (mealPrepPlan[d] || []).length;
                const active = prepDayKey === d;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      NativeiOSBridge.haptic('light', hapticsEnabled);
                      setPrepDayKey(d);
                    }}
                    className={`ic-press-sm py-1.5 rounded-xl text-[11px] font-semibold flex flex-col items-center ${
                      active ? 'luma-primary-btn' : 'luma-surface-tile luma-muted'
                    }`}
                  >
                    <span>{d}</span>
                    <span className="font-mono tabular text-[9px] opacity-75">{cnt}</span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5">
              {(mealPrepPlan[prepDayKey] || []).map((mId, idx) => {
                const m = mealTemplates.find((x) => x.id === mId);
                if (!m) return null;
                return (
                  <div
                    key={`${mId}-${idx}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl slate-well text-xs"
                  >
                    <span className="luma-title truncate">{m.name}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          NativeiOSBridge.haptic('light', hapticsEnabled);
                          onCookRecipe(m);
                        }}
                        className="ic-press-sm px-2 py-0.5 rounded-full luma-surface-pill text-[10px] font-semibold ic-signal-text"
                      >
                        Готовить
                      </button>
                      <span className="font-mono tabular text-[11px] luma-muted">{m.kcal} ккал</span>
                      <button
                        type="button"
                        onClick={() =>
                          setMealPrepPlan((prev) => ({
                            ...prev,
                            [prepDayKey]: (prev[prepDayKey] || []).filter((_, i) => i !== idx),
                          }))
                        }
                        aria-label={`Убрать ${m.name}`}
                        className="luma-muted hover:text-[var(--ic-status-danger-ink)] transition-colors"
                      >
                        <CloseIcon className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {mealTemplates.slice(0, 8).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', hapticsEnabled);
                    setMealPrepPlan((prev) => ({
                      ...prev,
                      [prepDayKey]: [...(prev[prepDayKey] || []), m.id],
                    }));
                  }}
                  className="ic-press-sm shrink-0 px-2.5 py-1.5 rounded-full luma-surface-tile text-[11px] luma-title inline-flex items-center gap-1"
                >
                  <PlusIcon className="w-2.5 h-2.5 luma-muted shrink-0" />
                  <span>{m.name.slice(0, 22)}</span>
                </button>
              ))}
            </div>

            {/* 2-3 Day Batch Multiplier & Missing-from-Fridge Diff */}
            <div className="slate-well rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold luma-title">Заготовка наперёд</span>
                <div className="ic-readiness-dial relative inline-grid grid-cols-2 p-0.5 rounded-full">
                  <div
                    aria-hidden="true"
                    style={{
                      width: 'calc((100% - 4px) / 2)',
                      transform: `translate3d(${prepBatchDays === 3 ? 100 : 0}%, 0, 0)`,
                    }}
                    className="ic-segmented-thumb pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 rounded-full bg-[var(--ic-accent)]"
                  />
                  {([2, 3] as const).map((d) => {
                    const active = prepBatchDays === d;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          NativeiOSBridge.haptic('light', hapticsEnabled);
                          setPrepBatchDays(d);
                        }}
                        className={`ic-press-sm relative z-10 px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold text-center whitespace-nowrap transition-colors ${
                          active ? 'text-[var(--ic-accent-fg)]' : 'luma-muted hover:opacity-100'
                        }`}
                      >
                        {d} дня
                      </button>
                    );
                  })}
                </div>
              </div>
              {(prepSummary.missing.length > 0 || prepSummary.inFridge.length > 0) && (
                <div className="text-[10.5px] luma-muted font-mono tabular">
                  Докупить: <span className="luma-title font-semibold">{prepSummary.missing.length}</span> · Уже в Базе:{' '}
                  <span className="text-[var(--ic-status-done-ink)] font-semibold">{prepSummary.inFridge.length}</span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={prepSummary.missing.length === 0}
                onClick={() => {
                  NativeiOSBridge.haptic('success', hapticsEnabled);
                  setShoppingList((prev) => {
                    const existing = new Set(prev.map((x) => x.text.toLowerCase()));
                    const next = [...prev];
                    for (const item of prepSummary.missing) {
                      if (!existing.has(item.toLowerCase())) {
                        next.unshift({
                          id: `prep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                          text: item,
                          recipeName: `Заготовка (${prepBatchDays} дн.)`,
                          done: false,
                        });
                        existing.add(item.toLowerCase());
                      }
                    }
                    return next;
                  });
                  showToast(`Добавлено ${prepSummary.missing.length} поз. на ${prepBatchDays} дн. (без Базы)`, 2400);
                }}
                className="ic-press-sm luma-primary-btn w-full h-10 rounded-xl text-xs font-semibold disabled:opacity-40 font-mono tabular"
              >
                Докупить на {prepBatchDays} дн. ({prepSummary.missing.length})
              </button>
              <button
                type="button"
                disabled={totalPlanned === 0}
                onClick={onBuildWeeklyShopping}
                className="ic-press-sm luma-surface-pill w-full h-10 rounded-xl text-xs font-semibold luma-title disabled:opacity-40"
              >
                Весь список на неделю
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
