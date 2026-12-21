import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { BarcodeScannerSheet } from '../../components/BarcodeScannerSheet';
import { suggestMacroFinishers } from '../../utils/macroFinisher';
import { CookModeModal } from '../../components/CookModeModal';
import {
  aggregatePrepIngredients,
  detectWorkoutFuelProfile,
  findDepletedFridgeMatches,
  getTopFrequentMealsForSlot,
} from '../../utils/kitchenEngine';
import {
  CartIcon,
  CheckIcon,
  CloseIcon,
  DropletIcon,
  PlusIcon,
  RotateCcwIcon,
  SparklesIcon,
  TrashIcon,
} from '../../components/Icons';
import { FRIDGE_PRODUCTS } from '../../data/defaults';
import { NativeiOSBridge } from '../../engine/iosBridge';
import {
  IOSSettings,
  MealTemplate,
  NutritionDayRecord,
  NutritionLog,
  SeasonPhase,
  ShoppingItem,
} from '../../types';
import {
  DAILY_SUPPLEMENTS,
  generateChefRecipe,
  getMealSlot,
  type KitchenSubTab,
  type MealSlot,
} from '../../utils/appHelpers';

export interface FridgeMatchedRecipe extends MealTemplate {
  hits: number;
}

export interface KitchenTabProps {
  kitchenSubTab: KitchenSubTab;
  setKitchenSubTab: React.Dispatch<React.SetStateAction<KitchenSubTab>>;
  targetKcal: number;
  targetProtein: number;
  dayTonnage?: number;
  tonnageBonusKcal?: number;
  seasonPhase: SeasonPhase;
  setSeasonPhase: React.Dispatch<React.SetStateAction<SeasonPhase>>;
  mealPrepPlan: Record<string, string[]>;
  setMealPrepPlan: React.Dispatch<React.SetStateAction<Record<string, string[]>>>;
  nutritionLog: NutritionLog;
  setNutritionLog: React.Dispatch<React.SetStateAction<NutritionLog>>;
  nutritionTotals: { kcal: number; p: number; f: number; c: number };
  waterMl: number;
  setWaterMl: React.Dispatch<React.SetStateAction<number>>;
  supplementsDone: Record<string, boolean>;
  setSupplementsDone: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  mealTemplates: MealTemplate[];
  setMealTemplates: React.Dispatch<React.SetStateAction<MealTemplate[]>>;
  fridgeMatchedRecipes: FridgeMatchedRecipe[];
  selectedFridgeItems: string[];
  setSelectedFridgeItems: React.Dispatch<React.SetStateAction<string[]>>;
  toggleFridgeItem: (id: string) => void;
  chefRecipe: MealTemplate | null;
  setChefRecipe: React.Dispatch<React.SetStateAction<MealTemplate | null>>;
  shoppingList: ShoppingItem[];
  setShoppingList: React.Dispatch<React.SetStateAction<ShoppingItem[]>>;
  newShoppingInput: string;
  setNewShoppingInput: React.Dispatch<React.SetStateAction<string>>;
  handleAddManualShoppingItem: () => void;
  prevNutritionDay: NutritionDayRecord | null;
  nutritionDays?: NutritionDayRecord[];
  todayWorkoutTitle?: string;
  todayWorkoutExercises?: string[];
  handleRepeatYesterdayMeals: () => void;
  addMealToLog: (meal: MealTemplate, scale?: number) => void;
  setIsQuickAddMealOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setRecipePortionScale: React.Dispatch<React.SetStateAction<number>>;
  setActiveRecipeSheet: React.Dispatch<React.SetStateAction<MealTemplate | null>>;
  recipesContent?: React.ReactNode;
  iosSettings: IOSSettings;
  showToast: (msg: string, ms?: number) => void;
}

const MEAL_SLOT_SHARE: Record<MealSlot, number> = {
  Завтрак: 0.25,
  Обед: 0.35,
  Ужин: 0.28,
  Перекус: 0.12,
};

const MealSlotGlyph: React.FC<{ slot: MealSlot; className?: string }> = ({
  slot,
  className = 'w-4 h-4',
}) => {
  if (slot === 'Завтрак') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
        <path d="M12 3v3" />
        <path d="m4.93 10.93 2.12 2.12" />
        <path d="M2 18h20" />
        <path d="M19.07 10.93l-2.12 2.12" />
        <path d="M16 18a4 4 0 0 0-8 0" />
      </svg>
    );
  }
  if (slot === 'Обед') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2" />
        <path d="M12 20v2" />
        <path d="m4.93 4.93 1.41 1.41" />
        <path d="m17.66 17.66 1.41 1.41" />
        <path d="M2 12h2" />
        <path d="M20 12h2" />
      </svg>
    );
  }
  if (slot === 'Ужин') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
        <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="7" />
      <path d="M12 9v6" />
      <path d="M9 12h6" />
    </svg>
  );
};

export const KitchenTab: React.FC<KitchenTabProps> = React.memo(({
  kitchenSubTab,
  setKitchenSubTab,
  targetKcal,
  targetProtein,
  dayTonnage = 0,
  tonnageBonusKcal = 0,
  seasonPhase,
  setSeasonPhase,
  mealPrepPlan,
  setMealPrepPlan,
  nutritionLog,
  setNutritionLog,
  nutritionTotals,
  waterMl,
  setWaterMl,
  supplementsDone,
  setSupplementsDone,
  mealTemplates,
  setMealTemplates,
  fridgeMatchedRecipes,
  selectedFridgeItems,
  setSelectedFridgeItems,
  toggleFridgeItem,
  chefRecipe,
  setChefRecipe,
  shoppingList,
  setShoppingList,
  newShoppingInput,
  setNewShoppingInput,
  handleAddManualShoppingItem,
  prevNutritionDay,
  nutritionDays = [],
  todayWorkoutTitle = '',
  todayWorkoutExercises = [],
  handleRepeatYesterdayMeals,
  addMealToLog,
  setIsQuickAddMealOpen,
  setRecipePortionScale,
  setActiveRecipeSheet,
  recipesContent,
  iosSettings,
  showToast,
}) => {
  const [subDir, setSubDir] = useState<'none' | 'left' | 'right'>('none');
  const [expandedSlot, setExpandedSlot] = useState<MealSlot | null>(null);
  const [isBarcodeOpen, setIsBarcodeOpen] = useState<boolean>(false);
  const [showProteinFinisher, setShowProteinFinisher] = useState<boolean>(false);
  const [waterPulseKey, setWaterPulseKey] = useState<number>(0);
  const [waterTrainingBoost, setWaterTrainingBoost] = useState<boolean>(false);
  const [showMealPrep, setShowMealPrep] = useState<boolean>(false);
  const [prepDayKey, setPrepDayKey] = useState<string>('Пн');
  const [prepBatchDays, setPrepBatchDays] = useState<2 | 3>(3);
  const [cookModeRecipe, setCookModeRecipe] = useState<MealTemplate | null>(null);
  const [autoDeductFridge, setAutoDeductFridge] = useState<boolean>(true);
  const [lowStockPrompt, setLowStockPrompt] = useState<string[]>([]);

  const workoutFuel = useMemo(
    () =>
      detectWorkoutFuelProfile(
        todayWorkoutTitle,
        todayWorkoutExercises,
        targetKcal,
        targetProtein,
        seasonPhase
      ),
    [todayWorkoutTitle, todayWorkoutExercises, targetKcal, targetProtein, seasonPhase]
  );

  const frequentBySlot = useMemo(
    () => ({
      Завтрак: getTopFrequentMealsForSlot('Завтрак', nutritionDays, mealTemplates),
      Обед: getTopFrequentMealsForSlot('Обед', nutritionDays, mealTemplates),
      Ужин: getTopFrequentMealsForSlot('Ужин', nutritionDays, mealTemplates),
      Перекус: getTopFrequentMealsForSlot('Перекус', nutritionDays, mealTemplates),
    }),
    [nutritionDays, mealTemplates]
  );

  const prepSummary = useMemo(() => {
    const dayMealIds = mealPrepPlan[prepDayKey] || [];
    const fallbackIds = dayMealIds.length > 0 ? dayMealIds : Object.values(mealPrepPlan).flat();
    return aggregatePrepIngredients(fallbackIds, prepBatchDays, mealTemplates, selectedFridgeItems);
  }, [mealPrepPlan, prepDayKey, prepBatchDays, mealTemplates, selectedFridgeItems]);

  const handleLogWithFridgeCheck = (meal: MealTemplate, scale = 1) => {
    addMealToLog(meal, scale);
    if (autoDeductFridge && selectedFridgeItems.length > 0) {
      const matched = findDepletedFridgeMatches(meal, selectedFridgeItems);
      if (matched.length > 0) {
        setLowStockPrompt(matched.slice(0, 2));
      }
    }
  };
  

  const handleBuildWeeklyShopping = () => {
    const allIds = Object.values(mealPrepPlan).flat();
    if (allIds.length === 0) return;
    const ingList: string[] = [];
    allIds.forEach((id) => {
      const meal = mealTemplates.find((m) => m.id === id);
      if (!meal) return;
      meal.ingredients
        .split(',')
        .map((s) => s.trim().replace(/\.$/, ''))
        .filter(Boolean)
        .forEach((ing) => ingList.push(ing));
    });
    NativeiOSBridge.haptic('success', iosSettings.hapticsEnabled);
    setShoppingList((prev) => {
      const existing = new Set(prev.map((i) => i.text.toLowerCase()));
      const additions: ShoppingItem[] = [];
      ingList.forEach((txt, idx) => {
        if (!existing.has(txt.toLowerCase())) {
          existing.add(txt.toLowerCase());
          additions.push({
            id: `prep-shop-${Date.now()}-${idx}`,
            text: txt,
            recipeName: 'План на неделю',
            done: false,
          });
        }
      });
      return [...additions, ...prev];
    });
    showToast('Список покупок на неделю собран', 2500);
    setKitchenSubTab('shopping');
  };
  const prevWaterPctRef = useRef<number>(0);

  const eatenKcal = Math.round(nutritionTotals.kcal);
  const remainKcal = Math.max(0, targetKcal - eatenKcal);
  const remainProt = Math.max(0, targetProtein - Math.round(nutritionTotals.p));
  const targetFat = Math.max(45, Math.round((nutritionLog.bodyweight || 78) * 0.9));
  const targetCarbs = Math.max(80, Math.round((targetKcal - targetProtein * 4 - targetFat * 9) / 4));

  const kcalRatio = Math.min(1, eatenKcal / Math.max(1, targetKcal));
  const protPct = Math.min(100, Math.round((nutritionTotals.p / Math.max(1, targetProtein)) * 100));
  const fatPct = Math.min(100, Math.round((nutritionTotals.f / Math.max(1, targetFat)) * 100));
  const carbPct = Math.min(100, Math.round((nutritionTotals.c / Math.max(1, targetCarbs)) * 100));

  const effectiveBodyweight = nutritionLog.bodyweight || 78;
  const baseWaterTargetMl = Math.max(1800, Math.round((effectiveBodyweight * 35) / 50) * 50);
  const waterTargetMl = baseWaterTargetMl + (waterTrainingBoost ? 500 : 0);
  const waterRemainingMl = Math.max(0, waterTargetMl - waterMl);
  const waterPct = Math.min(100, Math.round((waterMl / waterTargetMl) * 100));

  useEffect(() => {
    if (prevWaterPctRef.current < 100 && waterPct >= 100) {
      NativeiOSBridge.haptic('success', iosSettings.hapticsEnabled);
      showToast('Норма воды выполнена', 2200);
    }
    prevWaterPctRef.current = waterPct;
  }, [waterPct, iosSettings.hapticsEnabled, showToast]);

  const kitchenSubTabs: { id: KitchenSubTab; label: string; badge?: number }[] = [
    { id: 'ration', label: 'Дневник' },
    { id: 'recipes', label: 'Рецепты' },
    { id: 'fridge', label: 'База', badge: fridgeMatchedRecipes.length },
    { id: 'shopping', label: 'Покупки', badge: shoppingList.filter((i) => !i.done).length },
  ];
  const activeSubIdx = Math.max(
    0,
    kitchenSubTabs.findIndex((t) => t.id === kitchenSubTab)
  );

  const groupedEntries: Record<MealSlot, { item: MealTemplate; origIdx: number }[]> = {
    Завтрак: [],
    Обед: [],
    Ужин: [],
    Перекус: [],
  };
  nutritionLog.entries.forEach((item, origIdx) => {
    groupedEntries[getMealSlot(item.category)].push({ item, origIdx });
  });

  const handleSelectSubTab = (nextId: KitchenSubTab) => {
    const nextIdx = kitchenSubTabs.findIndex((t) => t.id === nextId);
    if (nextId === kitchenSubTab) return;
    setSubDir(nextIdx > activeSubIdx ? 'right' : 'left');
    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
    setKitchenSubTab(nextId);
  };

  const removeEntryByIndex = (origIdx: number) => {
    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
    setNutritionLog((prev) => ({
      ...prev,
      entries: prev.entries.filter((_, i) => i !== origIdx),
    }));
  };

  const getMissingIngredients = (meal: MealTemplate): { total: number; missing: string[] } => {
    const parts = meal.ingredients
      .split(',')
      .map((s) => s.trim().replace(/\.$/, ''))
      .filter(Boolean);
    const activeKeywords = FRIDGE_PRODUCTS.filter((p) => selectedFridgeItems.includes(p.id)).flatMap((p) =>
      p.keywords.map((k) => k.toLowerCase())
    );
    const missing = parts.filter((part) => {
      const low = part.toLowerCase();
      return !activeKeywords.some((kw) => low.includes(kw));
    });
    return { total: parts.length, missing };
  };

  const addMissingToShopping = (meal: MealTemplate, missing: string[]) => {
    if (missing.length === 0) return;
    NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
    setShoppingList((prev) => {
      const existing = new Set(prev.map((i) => i.text.toLowerCase()));
      const additions: ShoppingItem[] = [];
      missing.forEach((txt, idx) => {
        if (!existing.has(txt.toLowerCase())) {
          additions.push({
            id: `shop-miss-${Date.now()}-${idx}`,
            text: txt,
            recipeName: meal.name,
            done: false,
          });
        }
      });
      return [...additions, ...prev];
    });
    showToast(`В покупки: +${missing.length}`, 2000);
  };

  // Open 260-degree Arc Gauge Geometry
  const arcR = 54;
  const arcCircumference = 2 * Math.PI * arcR;
  const arcSpan = arcCircumference * 0.72;
  const arcFill = arcSpan * kcalRatio;

  return (
    <div className="max-w-3xl mx-auto space-y-5 mt-1">
      {/* Understated Monochrome 4-Tab Segmented Control */}
      <div className="slate-well rounded-full p-1 border border-[var(--ic-well-border)]">
        <div className="relative grid grid-cols-4">
          <div
            style={{
              width: '25%',
              transform: `translate3d(${activeSubIdx * 100}%, 0, 0)`,
            }}
            className="magnetic-pill absolute inset-y-0 left-0 px-0.5 pointer-events-none"
          >
            <div className="w-full h-full rounded-full ic-mono-pill-active" />
          </div>
          {kitchenSubTabs.map((st) => {
            const active = kitchenSubTab === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => handleSelectSubTab(st.id)}
                className={`relative z-10 min-w-0 px-1 py-2 rounded-full text-[11px] font-semibold transition-colors flex items-center justify-center gap-1 ${
                  active ? 'luma-title' : 'luma-muted hover:opacity-100'
                }`}
              >
                <span className="truncate">{st.label}</span>
                {st.badge !== undefined && st.badge > 0 && (
                  <span
                    className={`shrink-0 px-1.5 rounded-full font-mono tabular text-[9.5px] ${
                      active ? 'bg-[var(--ic-nav-active-bg)] luma-title' : 'bg-[var(--ic-pill-bg)] luma-muted'
                    }`}
                  >
                    {st.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ================= SUB-TAB: РЕЦЕПТЫ ================= */}
      {kitchenSubTab === 'recipes' && recipesContent && (
        <div
          key="recipes"
          className={subDir === 'right' ? 'ic-subtab-from-right' : subDir === 'left' ? 'ic-subtab-from-left' : ''}
        >
          {recipesContent}
        </div>
      )}

      {/* ================= SUB-TAB 1: ДНЕВНИК ================= */}
      {kitchenSubTab === 'ration' && (
        <div
          key="ration"
          className={`space-y-5 ${subDir === 'right' ? 'ic-subtab-from-right' : subDir === 'left' ? 'ic-subtab-from-left' : ''}`}
        >
          {/* Workout-Synced Fuel Banner (Auto Carb Cycling + Pre/Post-Workout Windows) */}
          <div className="slate-card rounded-[20px] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-[var(--ic-accent)] shrink-0" />
                <span className="text-xs font-semibold luma-title truncate">
                  Питание на день · {workoutFuel.label}
                </span>
              </div>
              <span className="font-mono tabular text-[10.5px] font-semibold px-2 py-0.5 rounded-full luma-surface-pill ic-signal-text shrink-0">
                {workoutFuel.carbDeltaPct >= 0 ? `+${workoutFuel.carbDeltaPct}%` : `${workoutFuel.carbDeltaPct}%`} углев.
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="slate-well rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-1">
                <span className="luma-muted">До зала (1.5ч)</span>
                <span className="font-mono tabular font-semibold luma-title">
                  У {workoutFuel.preWorkoutCarbs}г · Б {workoutFuel.preWorkoutProtein}г
                </span>
              </div>
              <div className="slate-well rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-1">
                <span className="luma-muted">После зала</span>
                <span className="font-mono tabular font-semibold luma-title">
                  Б {workoutFuel.postWorkoutProtein}г · У {workoutFuel.postWorkoutCarbs}г
                </span>
              </div>
            </div>
          </div>

          {lowStockPrompt.length > 0 && (
            <div className="slate-card rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 border border-amber-400/25">
              <div className="text-[11px] luma-title min-w-0 truncate">
                Заканчивается в Базе: <span className="font-semibold">{lowStockPrompt.join(', ')}</span>?
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('success', iosSettings.hapticsEnabled);
                    setShoppingList((prev) => {
                      const existing = new Set(prev.map((x) => x.text.toLowerCase()));
                      const next = [...prev];
                      for (const fid of lowStockPrompt) {
                        const prod = FRIDGE_PRODUCTS.find((fp) => fp.id === fid);
                        const label = prod ? prod.label : fid;
                        if (!existing.has(label.toLowerCase())) {
                          next.unshift({
                            id: `low-${Date.now()}-${fid}`,
                            text: label,
                            recipeName: 'База',
                            done: false,
                          });
                          existing.add(label.toLowerCase());
                        }
                      }
                      return next;
                    });
                    setLowStockPrompt([]);
                    showToast('Добавлено в список покупок ✓', 2000);
                  }}
                  className="luma-primary-btn px-2.5 py-1 rounded-lg text-[10.5px] font-semibold active:scale-95"
                >
                  + В покупки
                </button>
                <button
                  type="button"
                  onClick={() => setLowStockPrompt([])}
                  aria-label="Закрыть"
                  className="w-6 h-6 rounded-full luma-muted hover:text-[var(--ic-ink)] flex items-center justify-center"
                >
                  <CloseIcon className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* 1. СВОДКА (Clean Open Arc + Monochrome Telemetry) */}
          <div className="slate-card rounded-[20px] p-5 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[16px] font-semibold tracking-[-0.02em] luma-title">Сводка</h2>
              <div className="flex items-center gap-1.5">
                <div className="ic-readiness-dial relative inline-grid grid-cols-2 p-0.5 rounded-full">
                  <div
                    aria-hidden="true"
                    style={{
                      width: 'calc((100% - 4px) / 2)',
                      transform: `translate3d(${nutritionLog.dayType === 'rest' ? 100 : 0}%, 0, 0)`,
                    }}
                    className="ic-segmented-thumb pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 rounded-full bg-[var(--ic-accent)]"
                  />
                  {(
                    [
                      { id: 'workout', label: 'Тренировка' },
                      { id: 'rest', label: 'Отдых' },
                    ] as const
                  ).map((mode) => {
                    const active = nutritionLog.dayType === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => {
                          NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                          setNutritionLog((p) => ({ ...p, dayType: mode.id }));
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
                    onClick={handleRepeatYesterdayMeals}
                    className="luma-surface-pill w-8 h-8 rounded-full flex items-center justify-center active:scale-90 transition-transform"
                    title="Повторить вчерашний день"
                  >
                    <RotateCcwIcon className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Open 260° Arc Gauge */}
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              <div className="text-center">
                <div className="font-mono tabular text-[17px] font-semibold luma-title">
                  <AnimatedNumber value={eatenKcal} />
                </div>
                <div className="text-[11px] luma-muted mt-0.5">Съедено</div>
              </div>

              <div className="relative w-36 h-36 flex items-center justify-center">
                <svg className="w-36 h-36" viewBox="0 0 132 132">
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
                      stroke="var(--ic-accent)"
                      strokeWidth="7.5"
                      strokeLinecap="round"
                      strokeDasharray={`${arcFill} ${arcCircumference}`}
                      className="ic-ring-progress"
                    />
                  </g>
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center pt-1">
                  <span className="font-mono tabular text-[28px] font-bold tracking-[-0.03em] luma-title leading-none">
                    <AnimatedNumber value={remainKcal} />
                  </span>
                  <span className="text-[11px] luma-muted mt-1">Осталось</span>
                </div>
              </div>

              <div className="text-center">
                <div className="font-mono tabular text-[17px] font-semibold luma-title">
                  {targetKcal}
                </div>
                <div className="text-[11px] luma-muted mt-0.5">
                  {tonnageBonusKcal > 0 ? `+${tonnageBonusKcal} за тоннаж` : 'Цель'}
                </div>
              </div>
            </div>

            {/* Season Phase Selector (Bulk / Maintain / Cut) */}
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--ic-card-border)]">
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
                        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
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

            {/* 3 Restrained Macro Columns */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-4 pt-2 border-t border-[var(--ic-divider)]">
              {[
                {
                  label: 'Углеводы',
                  cur: Math.round(nutritionTotals.c),
                  target: targetCarbs,
                  pct: carbPct,
                  color: 'var(--ic-bar-tertiary)',
                },
                {
                  label: 'Белки',
                  cur: Math.round(nutritionTotals.p),
                  target: targetProtein,
                  pct: protPct,
                  color: 'var(--ic-accent)',
                },
                {
                  label: 'Жиры',
                  cur: Math.round(nutritionTotals.f),
                  target: targetFat,
                  pct: fatPct,
                  color: 'var(--ic-bar-secondary)',
                },
              ].map((m) => (
                <div key={m.label} className="min-w-0 space-y-1.5">
                  <div className="flex items-baseline justify-between gap-1">
                    <span className="text-[11px] luma-muted truncate">{m.label}</span>
                  </div>
                  <div className="ic-telemetry-track w-full">
                    <div
                      style={{
                        transform: `scaleX(${Math.max(0, Math.min(1, m.pct / 100))})`,
                        backgroundColor: m.color,
                      }}
                      className="ic-bar-gpu w-full h-full rounded-full"
                    />
                  </div>
                  <div className="font-mono tabular text-[10.5px] sm:text-[11px] luma-title font-medium whitespace-nowrap">
                    {m.cur} <span className="luma-muted font-normal">/ {m.target} г</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 2. ПИТАНИЕ (Clean InsetGrouped Rows with Minimal Vector Ring + Monochrome "+") */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 px-1 flex-wrap">
              <h3 className="text-[15px] font-semibold tracking-[-0.015em] luma-title">Питание</h3>
              <div className="flex items-center gap-2">
                {remainProt > 8 && (
                  <button
                    type="button"
                    onClick={() => {
                      NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                      setShowProteinFinisher((v) => !v);
                    }}
                    className={`ic-tactile px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                      showProteinFinisher ? 'luma-primary-btn' : 'bg-[var(--ic-accent-soft)] ic-signal-text'
                    }`}
                  >
                    Добить белок ({remainProt} г)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    setIsBarcodeOpen(true);
                  }}
                  className="px-2.5 py-1 rounded-full luma-surface-tile text-[11px] font-medium luma-title active:scale-95"
                >
                  Штрихкод
                </button>
                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    setIsQuickAddMealOpen(true);
                  }}
                  className="text-xs font-medium luma-muted hover:opacity-100 transition-opacity"
                >
                  + Записать
                </button>
              </div>
            </div>

            {showProteinFinisher && remainProt > 8 && (
              <div className="slate-card rounded-[20px] p-3.5 space-y-2.5 ic-collapse-in">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold luma-title">
                      Добить остаток: {remainProt} г белка · {remainKcal} ккал
                    </div>
                    <div className="text-[10px] luma-muted">
                      Подобрано из твоих рецептов и чистых источников белка
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowProteinFinisher(false)}
                    aria-label="Закрыть"
                    className="w-7 h-7 rounded-full luma-muted hover:text-[var(--ic-ink)] flex items-center justify-center shrink-0"
                  >
                    <CloseIcon className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="space-y-1.5">
                  {suggestMacroFinishers(remainProt, remainKcal, mealTemplates, selectedFridgeItems).map((opt) => (
                    <div
                      key={opt.id}
                      className="slate-well rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-semibold luma-title truncate">{opt.title}</span>
                          {opt.fromFridge && (
                            <span className="px-1.5 py-0.5 rounded-full bg-[var(--ic-status-done-bg)] border border-[var(--ic-status-done-border)] text-[9px] font-semibold text-[var(--ic-status-done-ink)] shrink-0">
                              Из Базы
                            </span>
                          )}
                        </div>
                        <div className="font-mono tabular text-[10px] luma-muted">
                          {opt.kcal} ккал · Б {opt.p} · Ж {opt.f} · У {opt.c}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          NativeiOSBridge.haptic('success', iosSettings.hapticsEnabled);
                          setNutritionLog((prev) => ({
                            ...prev,
                            entries: [
                              ...prev.entries,
                              {
                                id: `fin-${Date.now()}`,
                                uid: Date.now(),
                                category: 'Перекус',
                                name: opt.title,
                                kcal: opt.kcal,
                                p: opt.p,
                                f: opt.f,
                                c: opt.c,
                                portionNote: opt.subtitle || 'Добор белка',
                                ingredients: opt.title,
                                steps: '',
                              },
                            ],
                          }));
                          setShowProteinFinisher(false);
                          showToast(`+${opt.p} г белка добавлено в рацион`, 2200);
                        }}
                        className="luma-primary-btn px-2.5 py-1.5 rounded-lg text-[11px] font-semibold shrink-0 active:scale-95"
                      >
                        + В рацион
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="slate-card rounded-[20px] divide-y divide-[var(--ic-divider)] overflow-hidden">
              {(['Завтрак', 'Обед', 'Ужин', 'Перекус'] as MealSlot[]).map((slot) => {
                const rows = groupedEntries[slot];
                const slotKcal = rows.reduce((s, r) => s + r.item.kcal, 0);
                const slotTarget = Math.round(targetKcal * MEAL_SLOT_SHARE[slot]);
                const slotRatio = Math.min(1, slotKcal / Math.max(1, slotTarget));
                const miniR = 18;
                const miniC = 2 * Math.PI * miniR;
                const isExpanded = expandedSlot === slot;
                const previewText = rows.length > 0 ? rows.map((r) => r.item.name).join(', ') : null;

                return (
                  <div key={slot}>
                    <div
                      onClick={() => {
                        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                        setExpandedSlot(isExpanded ? null : slot);
                      }}
                      className="px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-white/[0.02] transition-colors"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="relative w-10 h-10 shrink-0 flex items-center justify-center">
                          <svg className="w-10 h-10 -rotate-90" viewBox="0 0 42 42">
                            <circle
                              cx="21"
                              cy="21"
                              r={miniR}
                              fill="none"
                              stroke="var(--ic-track-bg)"
                              strokeWidth="2.5"
                            />
                            <circle
                              cx="21"
                              cy="21"
                              r={miniR}
                              fill="none"
                              stroke={slotKcal > 0 ? 'var(--ic-accent)' : 'transparent'}
                              strokeWidth="2.5"
                              strokeLinecap="round"
                              strokeDasharray={miniC}
                              strokeDashoffset={miniC * (1 - slotRatio)}
                              className="ic-ring-progress"
                            />
                          </svg>
                          <span className={`absolute ${slotKcal > 0 ? 'luma-title' : 'luma-muted'}`}>
                            <MealSlotGlyph slot={slot} className="w-4 h-4" />
                          </span>
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-baseline gap-2 min-w-0 flex-wrap">
                            <span className="text-[14px] font-semibold luma-title">{slot}</span>
                            <span className="font-mono tabular text-[11px] luma-muted">
                              {slotKcal} / {slotTarget} ккал
                            </span>
                          </div>
                          {previewText && (
                            <div className="text-xs luma-muted truncate mt-0.5">{previewText}</div>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                          setIsQuickAddMealOpen(true);
                        }}
                        aria-label={`Добавить в ${slot}`}
                        className="w-8 h-8 rounded-full luma-surface-pill flex items-center justify-center shrink-0 active:scale-90 transition-transform"
                      >
                        <PlusIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className={`ic-accordion !mt-0 ${isExpanded ? 'is-open' : ''}`} aria-hidden={!isExpanded}>
                      <div className="ic-accordion-inner">
                        <div className="px-4 pb-3 pt-1.5 space-y-2 bg-[var(--ic-well-bg)]">
                          {/* Zero-Friction Slot Controls: Repeat Yesterday + Top 3 Frequent */}
                          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                            {prevNutritionDay &&
                              prevNutritionDay.entries.some((e) => getMealSlot(e.category) === slot) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const yEntries = prevNutritionDay.entries.filter(
                                      (e) => getMealSlot(e.category) === slot
                                    );
                                    NativeiOSBridge.haptic('success', iosSettings.hapticsEnabled);
                                    yEntries.forEach((ye) => handleLogWithFridgeCheck(ye, 1));
                                    showToast(`Повторили вчерашний ${slot.toLowerCase()} ✓`, 1800);
                                  }}
                                  className="shrink-0 px-2.5 py-1 rounded-full luma-surface-pill text-[10.5px] font-semibold luma-title active:scale-95"
                                >
                                  ↺ Вчерашний
                                </button>
                              )}
                            {frequentBySlot[slot].map((fm) => (
                              <button
                                key={`fq-${slot}-${fm.id}`}
                                type="button"
                                onClick={() => {
                                  NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                                  handleLogWithFridgeCheck({ ...fm, category: slot }, 1);
                                }}
                                className="shrink-0 px-2.5 py-1 rounded-full luma-surface-tile text-[10.5px] luma-title active:scale-95"
                              >
                                + {fm.name.slice(0, 18)}
                              </button>
                            ))}
                          </div>
                            {rows.map(({ item, origIdx }) => (
                              <div
                                key={item.uid || `${item.id}-${origIdx}`}
                                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--ic-pill-bg)] text-xs"
                              >
                                <div className="min-w-0">
                                  <div className="font-medium luma-title truncate">{item.name}</div>
                                  <div className="font-mono tabular text-[10px] luma-muted">
                                    Б {item.p} · Ж {item.f} · У {item.c}
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className="font-mono tabular font-medium luma-title">
                                    {item.kcal} ккал
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => removeEntryByIndex(origIdx)}
                                    aria-label="Удалить"
                                    className="w-6 h-6 rounded-full hover:bg-[var(--ic-pill-hover)] luma-muted flex items-center justify-center"
                                  >
                                    <TrashIcon className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            ))}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. ВЕС И ВОДА (Two Balanced Matte Titanium Instrument Cards) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Weight Stepper */}
            <div className="slate-card rounded-[20px] p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold luma-title">Вес тела</span>
                <span className="font-mono tabular text-[11px] luma-muted">
                  Б {targetProtein} г
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 py-1">
                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    setNutritionLog((prev) => ({
                      ...prev,
                      bodyweight: Math.max(35, Number(((prev.bodyweight || 78) - 0.5).toFixed(1))),
                    }));
                  }}
                  aria-label="Уменьшить вес"
                  className="w-9 h-9 rounded-full luma-surface-pill text-base font-medium flex items-center justify-center active:scale-90 transition-transform"
                >
                  −
                </button>
                <div className="font-mono tabular text-[26px] font-bold luma-title tracking-[-0.03em]">
                  <AnimatedNumber value={nutritionLog.bodyweight || 78} decimals={1} />
                  <span className="font-sans text-xs font-normal luma-muted ml-1">кг</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    setNutritionLog((prev) => ({
                      ...prev,
                      bodyweight: Math.min(200, Number(((prev.bodyweight || 78) + 0.5).toFixed(1))),
                    }));
                  }}
                  aria-label="Увеличить вес"
                  className="w-9 h-9 rounded-full luma-surface-pill text-base font-medium flex items-center justify-center active:scale-90 transition-transform"
                >
                  +
                </button>
              </div>
            </div>

            {/* Water Tracker (Bodyweight-calibrated daily norm + Gym Day +0.5L) */}
            <div className="slate-card rounded-[20px] p-4 flex flex-col justify-between gap-2.5">
              <div className="flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold luma-title">
                  <DropletIcon className="w-3.5 h-3.5 luma-muted" />
                  <span>Вода</span>
                </span>
                <span
                  className="font-mono tabular text-[11px] luma-muted"
                  title={`35 мл × ${effectiveBodyweight} кг${waterTrainingBoost ? ' + 500 мл за тренировку' : ''}`}
                >
                  {(waterTargetMl / 1000).toFixed(2)} л
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    setWaterMl((w) => Math.max(0, w - 250));
                  }}
                  disabled={waterMl <= 0}
                  aria-label="Убавить 250 мл"
                  className="w-9 h-9 rounded-full luma-surface-pill text-base font-medium flex items-center justify-center disabled:opacity-35 active:scale-90 transition-transform"
                >
                  −
                </button>
                <div className="text-center">
                  <div className="font-mono tabular text-[22px] font-bold luma-title leading-none">
                    <AnimatedNumber value={waterMl} />
                    <span className="font-sans text-xs font-normal luma-muted ml-1">мл</span>
                  </div>
                  <div className="text-[10px] luma-muted mt-1 leading-none">
                    {waterRemainingMl > 0
                      ? `Ещё ${(waterRemainingMl / 1000).toFixed(2)} л`
                      : 'Норма выполнена ✓'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
                    setWaterMl((w) => w + 250);
                    setWaterPulseKey((k) => k + 1);
                  }}
                  aria-label="Добавить 250 мл"
                  className="w-9 h-9 rounded-full luma-primary-btn flex items-center justify-center active:scale-90 transition-transform"
                >
                  <PlusIcon className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    setWaterTrainingBoost((v) => !v);
                  }}
                  className={`ic-tactile px-2 py-1 rounded-full text-[10px] font-medium ${
                    waterTrainingBoost
                      ? 'bg-[var(--ic-accent-soft)] text-[var(--ic-ink)] border border-[var(--ic-accent-border)]'
                      : 'luma-surface-tile luma-muted'
                  }`}
                >
                  {waterTrainingBoost ? 'Зал +0.5 л ✓' : '+ Зал 0.5 л'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
                    setWaterMl((w) => w + 500);
                    setWaterPulseKey((k) => k + 1);
                  }}
                  className="ic-press-sm px-2 py-1 rounded-full luma-surface-tile text-[10px] font-mono font-semibold luma-title"
                >
                  +500 мл
                </button>
              </div>

              <div className="ic-telemetry-track w-full">
                <div
                  style={{
                    transform: `scaleX(${Math.max(0, Math.min(1, waterPct / 100))})`,
                    backgroundColor: waterPct >= 100 ? 'var(--ic-accent)' : 'var(--ic-ink)',
                  }}
                  className="ic-bar-gpu relative w-full h-full rounded-full overflow-hidden"
                >
                  {waterPulseKey > 0 && (
                    <span key={waterPulseKey} className="ic-water-shimmer pointer-events-none absolute inset-0" />
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 3.5. НЕДЕЛЬНЫЙ MEAL PREP ПЛАНИРОВЩИК */}
          <div className="slate-card rounded-[20px] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold luma-title">План питания на неделю</div>
                <div className="text-[11px] luma-muted">
                  {Object.values(mealPrepPlan).flat().length} блюд запланировано
                  {dayTonnage > 0 ? ` · сегодня ${dayTonnage} кг` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                  setShowMealPrep((v) => !v);
                }}
                className="luma-surface-pill h-8 px-3 rounded-full text-xs font-medium active:scale-95"
              >
                {showMealPrep ? 'Свернуть' : 'Открыть'}
              </button>
            </div>

            {showMealPrep && (
              <div className="space-y-3 pt-1 ic-collapse-in">
                <div className="grid grid-cols-7 gap-1">
                  {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((d) => {
                    const cnt = (mealPrepPlan[d] || []).length;
                    const active = prepDayKey === d;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setPrepDayKey(d)}
                        className={`py-1.5 rounded-xl text-[11px] font-semibold flex flex-col items-center ${
                          active ? 'luma-primary-btn' : 'luma-surface-tile luma-muted'
                        }`}
                      >
                        <span>{d}</span>
                        <span className="font-mono text-[9px] opacity-75">{cnt}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-1.5">
                  {(mealPrepPlan[prepDayKey] || []).map((mId, idx) => {
                    const m = mealTemplates.find((x) => x.id === mId);
                    if (!m) return null;
                    return (
                      <div key={`${mId}-${idx}`} className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl slate-well text-xs">
                        <span className="luma-title truncate">{m.name}</span>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                              setCookModeRecipe(m);
                            }}
                            className="px-2 py-0.5 rounded-full luma-surface-pill text-[10px] font-semibold ic-signal-text active:scale-95"
                          >
                            Готовить
                          </button>
                          <span className="font-mono text-[11px] luma-muted">{m.kcal} ккал</span>
                          <button
                            type="button"
                            onClick={() =>
                              setMealPrepPlan((prev) => ({
                                ...prev,
                                [prepDayKey]: (prev[prepDayKey] || []).filter((_, i) => i !== idx),
                              }))
                            }
                            className="luma-muted hover:text-rose-400"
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
                        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                        setMealPrepPlan((prev) => ({
                          ...prev,
                          [prepDayKey]: [...(prev[prepDayKey] || []), m.id],
                        }));
                      }}
                      className="shrink-0 px-2.5 py-1.5 rounded-full luma-surface-tile text-[11px] luma-title active:scale-95"
                    >
                      + {m.name.slice(0, 22)}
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
                              NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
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
                    <div className="text-[10.5px] luma-muted">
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
                      NativeiOSBridge.haptic('success', iosSettings.hapticsEnabled);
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
                      showToast(`Добавлено ${prepSummary.missing.length} поз. на ${prepBatchDays} дн. (без Базы) ✓`, 2400);
                    }}
                    className="luma-primary-btn w-full h-10 rounded-xl text-xs font-semibold disabled:opacity-40 active:scale-[0.98]"
                  >
                    Докупить на {prepBatchDays} дн. ({prepSummary.missing.length})
                  </button>
                  <button
                    type="button"
                    disabled={Object.values(mealPrepPlan).flat().length === 0}
                    onClick={handleBuildWeeklyShopping}
                    className="luma-surface-pill w-full h-10 rounded-xl text-xs font-semibold luma-title disabled:opacity-40 active:scale-[0.98]"
                  >
                    Весь список на неделю
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 4. БАДы (Clean Monochrome Toggle Grid) */}
          <div className="slate-card rounded-[20px] p-4 space-y-2.5">
            <div className="text-xs font-semibold luma-title">БАДы</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {DAILY_SUPPLEMENTS.map((sup) => {
                const done = Boolean(supplementsDone[sup.id]);
                return (
                  <button
                    key={sup.id}
                    type="button"
                    onClick={() => {
                      NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                      setSupplementsDone((prev) => ({ ...prev, [sup.id]: !done }));
                    }}
                    className={`ic-tactile min-w-0 overflow-hidden px-3 py-2 rounded-xl text-left flex items-center gap-2 transition-colors ${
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
      )}

      {/* ================= SUB-TAB 2: ХОЛОДИЛЬНИК ================= */}
      {kitchenSubTab === 'fridge' && (
        <div
          key="fridge"
          className={`space-y-4 ${subDir === 'right' ? 'ic-subtab-from-right' : subDir === 'left' ? 'ic-subtab-from-left' : ''}`}
        >
          <div className="slate-card rounded-[20px] p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold luma-title">Продукты под рукой</h2>
              {selectedFridgeItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    setSelectedFridgeItems([]);
                    setChefRecipe(null);
                  }}
                  className="text-xs luma-muted hover:opacity-100 underline"
                >
                  Сбросить
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {FRIDGE_PRODUCTS.map((prod) => {
                const active = selectedFridgeItems.includes(prod.id);
                return (
                  <button
                    key={prod.id}
                    type="button"
                    onClick={() => toggleFridgeItem(prod.id)}
                    className={`ic-tactile px-3 py-1.5 rounded-full text-xs font-medium transition-colors inline-flex items-center gap-1.5 ${
                      active ? 'luma-primary-btn font-semibold' : 'luma-surface-pill luma-muted'
                    }`}
                  >
                    {active && <CheckIcon className="w-3 h-3" />}
                    <span>{prod.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
                const generated = generateChefRecipe(selectedFridgeItems, remainKcal, remainProt);
                setChefRecipe(generated);
              }}
              className="luma-primary-btn w-full h-11 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
            >
              <SparklesIcon className="w-4 h-4" />
              <span>Подобрать блюдо из выбранного</span>
            </button>

            {chefRecipe && (
              <div className="ic-grouped-section p-3.5 space-y-2.5 ic-collapse-in">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono tabular text-[11px] luma-muted">
                      {chefRecipe.kcal} ккал · Б {chefRecipe.p} · Ж {chefRecipe.f} · У {chefRecipe.c}
                    </div>
                    <div className="text-sm font-semibold luma-title mt-0.5">{chefRecipe.name}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setChefRecipe(null)}
                    aria-label="Скрыть"
                    className="w-7 h-7 rounded-full luma-surface-pill flex items-center justify-center shrink-0"
                  >
                    <CloseIcon className="w-3 h-3" />
                  </button>
                </div>
                <p className="text-xs luma-title opacity-85">{chefRecipe.ingredients}</p>
                <p className="text-[11px] luma-muted leading-relaxed">{chefRecipe.steps}</p>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMealTemplates((prev) => [chefRecipe, ...prev]);
                      showToast('Сохранено в рецепты');
                    }}
                    className="luma-surface-tile py-2 rounded-xl text-xs font-semibold active:scale-95"
                  >
                    В рецепты
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      addMealToLog(chefRecipe, 1);
                      showToast(`+ ${chefRecipe.name}`);
                    }}
                    className="luma-primary-btn py-2 rounded-xl text-xs font-semibold active:scale-95"
                  >
                    + В дневник
                  </button>
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-[var(--ic-divider)] space-y-2">
              <div className="ic-grouped-label !px-0">
                Подходящие рецепты ({fridgeMatchedRecipes.length})
              </div>
              <div className="ic-grouped-section">
                {fridgeMatchedRecipes.map((m) => {
                  const { total, missing } = getMissingIngredients(m);
                  const haveCount = Math.max(m.hits, total - missing.length);
                  return (
                    <div
                      key={m.id}
                      onClick={() => {
                        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                        setRecipePortionScale(1);
                        setActiveRecipeSheet(m);
                      }}
                      className="ic-grouped-row ic-tactile cursor-pointer flex items-center justify-between gap-2.5 hover:bg-white/[0.02]"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold luma-title truncate">{m.name}</div>
                        <div className="flex items-center gap-2 mt-0.5 text-[11px] font-mono tabular">
                          <span className="ic-signal-text font-semibold">
                            {haveCount}/{Math.max(haveCount, total)}
                          </span>
                          <span className="luma-muted">· {m.kcal} ккал · Б {m.p} г</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {missing.length > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              addMissingToShopping(m, missing);
                            }}
                            className="h-7 px-2.5 rounded-lg luma-surface-tile text-[10px] font-medium inline-flex items-center gap-1 active:scale-95"
                          >
                            <CartIcon className="w-3 h-3" />
                            <span>+{missing.length}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            addMealToLog(m, 1);
                            showToast(`+ ${m.name}`, 2000);
                          }}
                          className="w-7 h-7 rounded-lg luma-primary-btn flex items-center justify-center active:scale-90"
                        >
                          <PlusIcon className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= SUB-TAB 3: ПОКУПКИ ================= */}
      {kitchenSubTab === 'shopping' && (
        <div
          key="shopping"
          className={`slate-card rounded-[20px] p-4 space-y-3.5 ${
            subDir === 'right' ? 'ic-subtab-from-right' : subDir === 'left' ? 'ic-subtab-from-left' : ''
          }`}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold luma-title">
              Список покупок ({shoppingList.filter((i) => !i.done).length})
            </h3>
            {shoppingList.some((i) => i.done) && (
              <button
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                  setShoppingList((prev) => prev.filter((i) => !i.done));
                }}
                className="text-xs luma-muted hover:opacity-100 underline"
              >
                Убрать купленное
              </button>
            )}
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Добавить продукт..."
              value={newShoppingInput}
              onChange={(e) => setNewShoppingInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAddManualShoppingItem()}
              className="flex-1 slate-well rounded-xl px-3 py-2.5 text-xs luma-title placeholder:opacity-50 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddManualShoppingItem}
              aria-label="Добавить"
              className="luma-primary-btn w-10 rounded-xl flex items-center justify-center active:scale-90 shrink-0"
            >
              <PlusIcon className="w-4 h-4" />
            </button>
          </div>

          {shoppingList.length === 0 ? (
            <div className="py-8 px-4 text-center text-xs luma-muted">Список пуст</div>
          ) : (
            <div className="ic-grouped-section">
              {[...shoppingList]
                .sort((a, b) => Number(a.done) - Number(b.done))
                .map((item) => (
                  <div
                    key={item.id}
                    onClick={() => {
                      NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                      setShoppingList((prev) =>
                        prev.map((it) => (it.id === item.id ? { ...it, done: !it.done } : it))
                      );
                    }}
                    className={`ic-grouped-row ic-tactile text-xs flex items-center justify-between gap-2.5 cursor-pointer transition-opacity duration-300 ${
                      item.done ? 'opacity-45' : 'opacity-100'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-4 h-4 rounded-md flex items-center justify-center shrink-0 ${
                          item.done ? 'bg-[var(--ic-accent)] text-[var(--ic-accent-fg)]' : 'border border-[var(--ic-card-active-border)]'
                        }`}
                      >
                        {item.done && <CheckIcon className="w-2.5 h-2.5" />}
                      </span>
                      <div className="min-w-0">
                        <span className={`ic-strike-text luma-title truncate block ${item.done ? 'is-done' : ''}`}>
                          {item.text}
                        </span>
                        {item.recipeName && (
                          <span className="text-[10px] luma-muted truncate block">{item.recipeName}</span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShoppingList((prev) => prev.filter((it) => it.id !== item.id));
                      }}
                      aria-label="Удалить"
                      className="w-6 h-6 rounded-full hover:bg-[var(--ic-pill-hover)] luma-muted flex items-center justify-center shrink-0"
                    >
                      <CloseIcon className="w-3 h-3" />
                    </button>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}
      <CookModeModal
        recipe={cookModeRecipe}
        onClose={() => setCookModeRecipe(null)}
        hapticsEnabled={iosSettings.hapticsEnabled}
        soundEnabled={iosSettings.soundEffectsEnabled}
        winterMode={iosSettings.winterMode !== false}
        onLogRecipe={(rec: MealTemplate, sc: number) => handleLogWithFridgeCheck(rec, sc)}
      />

      <BarcodeScannerSheet
        isOpen={isBarcodeOpen}
        onClose={() => setIsBarcodeOpen(false)}
        hapticsEnabled={iosSettings.hapticsEnabled}
        onAddFood={(food) => {
          setNutritionLog((prev) => ({
            ...prev,
            entries: [
              ...prev.entries,
              {
                id: `bc-${Date.now()}`,
                uid: Date.now(),
                category: 'Перекус',
                name: food.name,
                kcal: food.kcal,
                p: food.p,
                f: food.f,
                c: food.c,
                portionNote: `${food.grams} г`,
                ingredients: food.name,
                steps: '',
              },
            ],
          }));
          showToast(`Добавлено: ${food.name}`, 2400);
        }}
      />
    </div>
  );
});