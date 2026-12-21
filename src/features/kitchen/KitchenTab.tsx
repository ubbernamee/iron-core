import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
const BarcodeScannerSheet = lazy(() => import('../../components/BarcodeScannerSheet').then((m) => ({ default: m.BarcodeScannerSheet })));
const CookModeModal = lazy(() => import('../../components/CookModeModal').then((m) => ({ default: m.CookModeModal })));
import { CloseIcon } from '../../components/Icons';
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
import { getMealSlot, type KitchenSubTab, type MealSlot } from '../../utils/appHelpers';
import {
  aggregatePrepIngredients,
  detectWorkoutFuelProfile,
  findDepletedFridgeMatches,
  getDefaultMealSlotByHour,
  getTopFrequentMealsForSlot,
} from '../../utils/kitchenEngine';
import { DailyVitalsCard } from './components/DailyVitalsCard';
import { FridgeChefSubTab } from './components/FridgeChefSubTab';
import { MacroFinisherCard } from './components/MacroFinisherCard';
import { MealPrepCard } from './components/MealPrepCard';
import { MealSlotsCard } from './components/MealSlotsCard';
import { NutritionHeroCard } from './components/NutritionHeroCard';
import { QuickLogBar } from './components/QuickLogBar';
import { ShoppingSubTab } from './components/ShoppingSubTab';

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
  addMealToLog: (meal: MealTemplate, scale?: number, targetSlot?: MealSlot) => void;
  setIsQuickAddMealOpen: React.Dispatch<React.SetStateAction<boolean>>;
  onOpenQuickAdd?: (slot?: MealSlot) => void;
  handleFoodPhotoUpload?: (file?: File) => Promise<void>;
  aiFoodLoading?: boolean;
  setRecipePortionScale: React.Dispatch<React.SetStateAction<number>>;
  setActiveRecipeSheet: React.Dispatch<React.SetStateAction<MealTemplate | null>>;
  recipesContent?: React.ReactNode;
  iosSettings: IOSSettings;
  showToast: (msg: string, ms?: number) => void;
}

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
  onOpenQuickAdd,
  handleFoodPhotoUpload,
  aiFoodLoading = false,
  setRecipePortionScale,
  setActiveRecipeSheet,
  recipesContent,
  iosSettings,
  showToast,
}) => {
  const [subDir, setSubDir] = useState<'none' | 'left' | 'right'>('none');
  const [expandedSlot, setExpandedSlot] = useState<MealSlot | null>(null);
  const [quickLogSlot, setQuickLogSlot] = useState<MealSlot>(() => getDefaultMealSlotByHour());
  const [isBarcodeOpen, setIsBarcodeOpen] = useState<boolean>(false);
  const [showProteinFinisher, setShowProteinFinisher] = useState<boolean>(false);
  const [waterPulseKey, setWaterPulseKey] = useState<number>(0);
  const [waterTrainingBoost, setWaterTrainingBoost] = useState<boolean>(false);
  const [showMealPrep, setShowMealPrep] = useState<boolean>(false);
  const [prepDayKey, setPrepDayKey] = useState<string>('Пн');
  const [prepBatchDays, setPrepBatchDays] = useState<2 | 3>(3);
  const [cookModeRecipe, setCookModeRecipe] = useState<MealTemplate | null>(null);
  const [lowStockPrompt, setLowStockPrompt] = useState<string[]>([]);
  const prevWaterPctRef = useRef<number>(0);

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

  const handleLogWithFridgeCheck = (meal: MealTemplate, scale = 1, targetSlot?: MealSlot) => {
    addMealToLog(meal, scale, targetSlot);
    if (selectedFridgeItems.length > 0) {
      const matched = findDepletedFridgeMatches(meal, selectedFridgeItems);
      if (matched.length > 0) {
        setLowStockPrompt(matched.slice(0, 2));
      }
    }
  };

  const yesterdayEntriesForQuickSlot = useMemo(() => {
    if (!prevNutritionDay) return [];
    return prevNutritionDay.entries.filter((e) => getMealSlot(e.category) === quickLogSlot);
  }, [prevNutritionDay, quickLogSlot]);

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

  const eatenKcal = Math.round(nutritionTotals.kcal);
  const remainKcal = Math.max(0, targetKcal - eatenKcal);
  const remainProt = Math.max(0, targetProtein - Math.round(nutritionTotals.p));
  const effectiveBodyweight = nutritionLog.bodyweight || 78;
  const targetFat = Math.max(45, Math.round(effectiveBodyweight * 0.9));
  const targetCarbs = Math.max(80, Math.round((targetKcal - targetProtein * 4 - targetFat * 9) / 4));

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

  const groupedEntries = useMemo(() => {
    const grouped: Record<MealSlot, { item: MealTemplate; origIdx: number }[]> = {
      Завтрак: [],
      Обед: [],
      Ужин: [],
      Перекус: [],
    };
    nutritionLog.entries.forEach((item, origIdx) => {
      grouped[getMealSlot(item.category)].push({ item, origIdx });
    });
    return grouped;
  }, [nutritionLog.entries]);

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

  const subAnimClass =
    subDir === 'right' ? 'ic-subtab-from-right' : subDir === 'left' ? 'ic-subtab-from-left' : '';

  return (
    <div className="max-w-3xl mx-auto space-y-4 mt-1">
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
        <div key="recipes" className={subAnimClass}>
          {recipesContent}
        </div>
      )}

      {/* ================= SUB-TAB 1: ДНЕВНИК ================= */}
      {kitchenSubTab === 'ration' && (
        <div key="ration" className={`space-y-4 ${subAnimClass}`}>
          {lowStockPrompt.length > 0 && (
            <div className="slate-card rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 border border-[var(--ic-status-warn-border)]">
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
                    showToast('Добавлено в список покупок', 2000);
                  }}
                  className="ic-press-sm luma-primary-btn px-2.5 py-1 rounded-lg text-[10.5px] font-semibold"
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

          {/* 1. Interactive Nutrition Hero + Fuel Accordion */}
          <NutritionHeroCard
            workoutFuel={workoutFuel}
            dayType={nutritionLog.dayType}
            onChangeDayType={(dayType) => setNutritionLog((p) => ({ ...p, dayType }))}
            seasonPhase={seasonPhase}
            setSeasonPhase={setSeasonPhase}
            prevNutritionDay={prevNutritionDay}
            onRepeatYesterday={handleRepeatYesterdayMeals}
            eatenKcal={eatenKcal}
            targetKcal={targetKcal}
            remainKcal={remainKcal}
            tonnageBonusKcal={tonnageBonusKcal}
            nutritionTotals={nutritionTotals}
            targetProtein={targetProtein}
            targetFat={targetFat}
            targetCarbs={targetCarbs}
            hapticsEnabled={iosSettings.hapticsEnabled}
          />

          {/* 2. Quick 1-Tap Log Bar + Meal Slots + Optional Protein Finisher */}
          <div className="space-y-2.5">
            <QuickLogBar
              activeSlot={quickLogSlot}
              onChangeActiveSlot={setQuickLogSlot}
              frequentMeals={frequentBySlot[quickLogSlot]}
              yesterdaySlotEntries={yesterdayEntriesForQuickSlot}
              remainProt={remainProt}
              showProteinFinisher={showProteinFinisher}
              onToggleProteinFinisher={() => setShowProteinFinisher((v) => !v)}
              onOpenQuickAdd={(slot) => {
                if (onOpenQuickAdd) {
                  onOpenQuickAdd(slot);
                } else {
                  setIsQuickAddMealOpen(true);
                }
              }}
              onOpenBarcode={() => setIsBarcodeOpen(true)}
              onUploadFoodPhoto={handleFoodPhotoUpload}
              aiFoodLoading={aiFoodLoading}
              onLogMeal={handleLogWithFridgeCheck}
              hapticsEnabled={iosSettings.hapticsEnabled}
              showToast={showToast}
            />

            <MealSlotsCard
              groupedEntries={groupedEntries}
              targetKcal={targetKcal}
              expandedSlot={expandedSlot}
              setExpandedSlot={setExpandedSlot}
              prevNutritionDay={prevNutritionDay}
              frequentBySlot={frequentBySlot}
              onOpenQuickAdd={onOpenQuickAdd}
              onOpenLegacyQuickAdd={() => setIsQuickAddMealOpen(true)}
              onLogMeal={handleLogWithFridgeCheck}
              onRemoveEntry={removeEntryByIndex}
              hapticsEnabled={iosSettings.hapticsEnabled}
              showToast={showToast}
              finisherSlot={
                showProteinFinisher && remainProt > 8 ? (
                  <MacroFinisherCard
                    remainProt={remainProt}
                    remainKcal={remainKcal}
                    mealTemplates={mealTemplates}
                    selectedFridgeItems={selectedFridgeItems}
                    setNutritionLog={setNutritionLog}
                    onClose={() => setShowProteinFinisher(false)}
                    hapticsEnabled={iosSettings.hapticsEnabled}
                    showToast={showToast}
                  />
                ) : undefined
              }
            />
          </div>

          {/* 3. Unified Daily Vitals (Weight · Water · Supplements) */}
          <DailyVitalsCard
            bodyweight={effectiveBodyweight}
            targetProtein={targetProtein}
            setNutritionLog={setNutritionLog}
            waterMl={waterMl}
            setWaterMl={setWaterMl}
            waterTargetMl={waterTargetMl}
            waterRemainingMl={waterRemainingMl}
            waterPct={waterPct}
            waterTrainingBoost={waterTrainingBoost}
            setWaterTrainingBoost={setWaterTrainingBoost}
            waterPulseKey={waterPulseKey}
            setWaterPulseKey={setWaterPulseKey}
            supplementsDone={supplementsDone}
            setSupplementsDone={setSupplementsDone}
            hapticsEnabled={iosSettings.hapticsEnabled}
          />

          {/* 4. Collapsible Weekly Meal Prep */}
          <MealPrepCard
            mealPrepPlan={mealPrepPlan}
            setMealPrepPlan={setMealPrepPlan}
            mealTemplates={mealTemplates}
            dayTonnage={dayTonnage}
            showMealPrep={showMealPrep}
            setShowMealPrep={setShowMealPrep}
            prepDayKey={prepDayKey}
            setPrepDayKey={setPrepDayKey}
            prepBatchDays={prepBatchDays}
            setPrepBatchDays={setPrepBatchDays}
            prepSummary={prepSummary}
            setShoppingList={setShoppingList}
            onBuildWeeklyShopping={handleBuildWeeklyShopping}
            onCookRecipe={setCookModeRecipe}
            hapticsEnabled={iosSettings.hapticsEnabled}
            showToast={showToast}
          />
        </div>
      )}

      {/* ================= SUB-TAB 2: ХОЛОДИЛЬНИК ================= */}
      {kitchenSubTab === 'fridge' && (
        <FridgeChefSubTab
          selectedFridgeItems={selectedFridgeItems}
          setSelectedFridgeItems={setSelectedFridgeItems}
          toggleFridgeItem={toggleFridgeItem}
          chefRecipe={chefRecipe}
          setChefRecipe={setChefRecipe}
          remainKcal={remainKcal}
          remainProt={remainProt}
          setMealTemplates={setMealTemplates}
          addMealToLog={addMealToLog}
          fridgeMatchedRecipes={fridgeMatchedRecipes}
          setRecipePortionScale={setRecipePortionScale}
          setActiveRecipeSheet={setActiveRecipeSheet}
          setShoppingList={setShoppingList}
          hapticsEnabled={iosSettings.hapticsEnabled}
          showToast={showToast}
          animClass={subAnimClass}
        />
      )}

      {/* ================= SUB-TAB 3: ПОКУПКИ ================= */}
      {kitchenSubTab === 'shopping' && (
        <ShoppingSubTab
          shoppingList={shoppingList}
          setShoppingList={setShoppingList}
          newShoppingInput={newShoppingInput}
          setNewShoppingInput={setNewShoppingInput}
          handleAddManualShoppingItem={handleAddManualShoppingItem}
          hapticsEnabled={iosSettings.hapticsEnabled}
          animClass={subAnimClass}
        />
      )}

      {cookModeRecipe && (
        <Suspense fallback={null}>
          <CookModeModal
            recipe={cookModeRecipe}
            onClose={() => setCookModeRecipe(null)}
            hapticsEnabled={iosSettings.hapticsEnabled}
            soundEnabled={iosSettings.soundEffectsEnabled}
            winterMode={iosSettings.winterMode !== false}
            onLogRecipe={(rec: MealTemplate, sc: number) => handleLogWithFridgeCheck(rec, sc)}
          />
        </Suspense>
      )}

      {isBarcodeOpen && (
        <Suspense fallback={null}>
          <BarcodeScannerSheet
        isOpen={isBarcodeOpen}
        onClose={() => setIsBarcodeOpen(false)}
        hapticsEnabled={iosSettings.hapticsEnabled}
        onAddFood={(food) => {
          const slot = getDefaultMealSlotByHour();
          setNutritionLog((prev) => ({
            ...prev,
            entries: [
              ...prev.entries,
              {
                id: `bc-${Date.now()}`,
                uid: Date.now(),
                category: slot,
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
          showToast(`Добавлено в ${slot.toLowerCase()}: ${food.name}`, 2400);
        }}
      />
        </Suspense>
      )}
    </div>
  );
});
