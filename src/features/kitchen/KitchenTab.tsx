import React from 'react';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import {
  CartIcon,
  CheckIcon,
  DropletIcon,
  PlusIcon,
  RotateCcwIcon,
  SaladIcon,
  SparklesIcon,
} from '../../components/Icons';
import { FRIDGE_PRODUCTS } from '../../data/defaults';
import { NativeiOSBridge } from '../../engine/iosBridge';
import {
  IOSSettings,
  MealTemplate,
  NutritionDayRecord,
  NutritionLog,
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
  handleRepeatYesterdayMeals: () => void;
  addMealToLog: (meal: MealTemplate, scale?: number) => void;
  setIsQuickAddMealOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setRecipePortionScale: React.Dispatch<React.SetStateAction<number>>;
  setActiveRecipeSheet: React.Dispatch<React.SetStateAction<MealTemplate | null>>;
  iosSettings: IOSSettings;
  showToast: (msg: string, ms?: number) => void;
}

export const KitchenTab: React.FC<KitchenTabProps> = ({
  kitchenSubTab,
  setKitchenSubTab,
  targetKcal,
  targetProtein,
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
  handleRepeatYesterdayMeals,
  addMealToLog,
  setIsQuickAddMealOpen,
  setRecipePortionScale,
  setActiveRecipeSheet,
  iosSettings,
  showToast,
}) => {
          const remainKcal = Math.max(0, targetKcal - Math.round(nutritionTotals.kcal));
          const remainProt = Math.max(0, targetProtein - Math.round(nutritionTotals.p));
          const waterTargetMl = Math.max(2000, Math.round((nutritionLog.bodyweight || 78) * 35 / 50) * 50);
          const waterPct = Math.min(100, Math.round((waterMl / waterTargetMl) * 100));

          const sniperPicks =
            remainKcal >= 80
              ? [...mealTemplates]
                  .filter((m) => m.kcal <= remainKcal + 120)
                  .sort((a, b) => {
                    const aScore = Math.abs(remainKcal - a.kcal) - (remainProt > 15 ? a.p * 4 : 0);
                    const bScore = Math.abs(remainKcal - b.kcal) - (remainProt > 15 ? b.p * 4 : 0);
                    return aScore - bScore;
                  })
                  .slice(0, 2)
              : [];

          const kitchenSubTabs: { id: KitchenSubTab; label: string; badge?: number }[] = [
            { id: 'ration', label: 'Рацион' },
            { id: 'fridge', label: 'Холодильник', badge: fridgeMatchedRecipes.length },
            { id: 'shopping', label: 'Покупки', badge: shoppingList.filter((i) => !i.done).length },
          ];
          const activeSubIdx = Math.max(0, kitchenSubTabs.findIndex((t) => t.id === kitchenSubTab));

          const groupedEntries: Record<MealSlot, { item: MealTemplate; origIdx: number }[]> = {
            Завтрак: [],
            Обед: [],
            Ужин: [],
            Перекус: [],
          };
          nutritionLog.entries.forEach((item, origIdx) => {
            groupedEntries[getMealSlot(item.category)].push({ item, origIdx });
          });

          return (
            <div className="max-w-3xl mx-auto space-y-4 mt-1">
              {/* iOS Segmented Control */}
              <div className="animate-cascade slate-card rounded-2xl p-1.5" style={{ animationDelay: '30ms' }}>
                <div className="relative grid grid-cols-3">
                  <div
                    style={{
                      width: '33.3333%',
                      transform: `translateX(${activeSubIdx * 100}%)`,
                    }}
                    className="magnetic-pill absolute inset-y-0 left-0 px-0.5 pointer-events-none"
                  >
                    <div className="w-full h-full rounded-xl bg-teal-400 shadow-lg shadow-teal-400/25" />
                  </div>
                  {kitchenSubTabs.map((st) => {
                    const active = kitchenSubTab === st.id;
                    return (
                      <button
                        key={st.id}
                        onClick={() => {
                          NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                          setKitchenSubTab(st.id);
                        }}
                        className={`relative z-10 py-2 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 ${
                          active ? 'text-slate-950' : 'text-slate-400 hover:text-slate-100'
                        }`}
                      >
                        <span>{st.label}</span>
                        {st.badge !== undefined && st.badge > 0 && (
                          <span
                            className={`px-1.5 py-0.2 rounded-full font-mono text-[10px] ${
                              active ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-800 text-teal-300'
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

              {/* SUB-TAB 1: РАЦИОН (КОЛЬЦА КБЖУ + СНАЙПЕР + ВОДА/БАДЫ + ПРИЁМЫ ПИЩИ) */}
              {kitchenSubTab === 'ration' && (
                <div className="space-y-4 animate-cascade" style={{ animationDelay: '50ms' }}>
                  <div className="slate-card rounded-[26px] p-4 sm:p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs text-slate-400">Рацион за сегодня</div>
                        <div className="font-mono tabular text-2xl font-bold text-slate-50 mt-0.5">
                          <AnimatedNumber value={nutritionTotals.kcal} />{' '}
                          <span className="text-sm font-normal text-slate-400">/ {targetKcal} ккал</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {prevNutritionDay && (
                          <button
                            onClick={handleRepeatYesterdayMeals}
                            className="px-2.5 py-2 rounded-xl slate-well text-[11px] font-semibold text-slate-200 hover:text-white inline-flex items-center gap-1 active:scale-95 transition-transform"
                            title={`Скопировать рацион за ${prevNutritionDay.date}`}
                          >
                            <RotateCcwIcon className="w-3.5 h-3.5 text-sky-300" />
                            <span>Вчера</span>
                          </button>
                        )}
                        <button
                          onClick={() => {
                            NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                            setIsQuickAddMealOpen(true);
                          }}
                          className="px-3.5 py-2 rounded-xl bg-teal-400 hover:bg-teal-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1 shadow-md shadow-teal-400/20 active:scale-95 transition-transform"
                        >
                          <PlusIcon className="w-3.5 h-3.5" />
                          <span>Быстро</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => {
                          NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                          setNutritionLog((p) => ({ ...p, dayType: 'workout' }));
                        }}
                        className={`py-2 px-3 rounded-xl text-xs font-semibold transition-all ${
                          nutritionLog.dayType === 'workout'
                            ? 'bg-teal-400/20 border border-teal-400/40 text-teal-200 font-bold'
                            : 'slate-well text-slate-400'
                        }`}
                      >
                        Тренировочный (3000)
                      </button>
                      <button
                        onClick={() => {
                          NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                          setNutritionLog((p) => ({ ...p, dayType: 'rest' }));
                        }}
                        className={`py-2 px-3 rounded-xl text-xs font-semibold transition-all ${
                          nutritionLog.dayType === 'rest'
                            ? 'bg-teal-400/20 border border-teal-400/40 text-teal-200 font-bold'
                            : 'slate-well text-slate-400'
                        }`}
                      >
                        День отдыха (2500)
                      </button>
                    </div>

                    {/* Apple Activity Rings: Калории / Белки / Углеводы */}
                    {(() => {
                      const targetCarbs = Math.round((targetKcal * 0.45) / 4);
                      const kcalPct = Math.min(1, nutritionTotals.kcal / Math.max(1, targetKcal));
                      const protPct = Math.min(1, nutritionTotals.p / Math.max(1, targetProtein));
                      const carbPct = Math.min(1, nutritionTotals.c / Math.max(1, targetCarbs));
                      const r1 = 50;
                      const r2 = 38;
                      const r3 = 26;
                      const c1 = 2 * Math.PI * r1;
                      const c2 = 2 * Math.PI * r2;
                      const c3 = 2 * Math.PI * r3;
                      return (
                        <div className="flex items-center justify-between gap-4 p-3.5 rounded-2xl slate-well">
                          <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
                            <svg className="w-32 h-32 -rotate-90" viewBox="0 0 120 120">
                              <circle cx="60" cy="60" r={r1} fill="none" stroke="rgba(200,245,80,0.12)" strokeWidth="8" />
                              <circle
                                cx="60"
                                cy="60"
                                r={r1}
                                fill="none"
                                stroke="#C8F550"
                                strokeWidth="8"
                                strokeLinecap="round"
                                strokeDasharray={c1}
                                strokeDashoffset={c1 * (1 - kcalPct)}
                                className="transition-all duration-700"
                              />
                              <circle cx="60" cy="60" r={r2} fill="none" stroke="rgba(244,244,245,0.12)" strokeWidth="8" />
                              <circle
                                cx="60"
                                cy="60"
                                r={r2}
                                fill="none"
                                stroke="#F4F4F5"
                                strokeWidth="8"
                                strokeLinecap="round"
                                strokeDasharray={c2}
                                strokeDashoffset={c2 * (1 - protPct)}
                                className="transition-all duration-700"
                              />
                              <circle cx="60" cy="60" r={r3} fill="none" stroke="rgba(161,161,170,0.14)" strokeWidth="8" />
                              <circle
                                cx="60"
                                cy="60"
                                r={r3}
                                fill="none"
                                stroke="#71717A"
                                strokeWidth="8"
                                strokeLinecap="round"
                                strokeDasharray={c3}
                                strokeDashoffset={c3 * (1 - carbPct)}
                                className="transition-all duration-700"
                              />
                            </svg>
                            <div className="absolute inset-0 flex flex-col items-center justify-center">
                              <span className="font-mono tabular text-sm font-extrabold text-slate-50">
                                {Math.round(kcalPct * 100)}%
                              </span>
                              <span className="text-[9px] uppercase tracking-wider text-slate-400">цель</span>
                            </div>
                          </div>

                          <div className="flex-1 space-y-2 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-slate-300">
                                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: '#C8F550' }} />
                                Калории
                              </span>
                              <span className="font-mono tabular font-bold text-sky-300">
                                {Math.round(nutritionTotals.kcal)} / {targetKcal}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-slate-300">
                                <span className="w-2 h-2 rounded-full bg-zinc-100" />
                                Белки
                              </span>
                              <span className="font-mono tabular font-bold text-slate-100">
                                {Math.round(nutritionTotals.p)} / {targetProtein} г
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-slate-300">
                                <span className="w-2 h-2 rounded-full bg-zinc-500" />
                                Углеводы
                              </span>
                              <span className="font-mono tabular font-bold text-slate-300">
                                {Math.round(nutritionTotals.c)} / {targetCarbs} г
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-400/10">
                              <span className="text-slate-400 text-[11px]">Жиры</span>
                              <span className="font-mono tabular text-[11px] font-bold text-slate-300">
                                {Math.round(nutritionTotals.f)} г
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Снайпер КБЖУ */}
                    {sniperPicks.length > 0 && (
                      <div className="p-3.5 rounded-2xl bg-sky-400/[0.06] border border-sky-400/20 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-sky-300 inline-flex items-center gap-1.5">
                            <SparklesIcon className="w-3.5 h-3.5" />
                            <span>Снайпер КБЖУ · Добить норму</span>
                          </span>
                          <span className="font-mono text-[10px] text-slate-400">
                            ост. {remainKcal} ккал · Б {remainProt}г
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {sniperPicks.map((pick) => (
                            <div
                              key={pick.id}
                              onClick={() => {
                                setRecipePortionScale(1);
                                setActiveRecipeSheet(pick);
                              }}
                              className="p-2.5 rounded-xl bg-slate-950/70 hover:bg-slate-900 flex items-center justify-between gap-2 cursor-pointer"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-slate-100 truncate">{pick.name}</div>
                                <div className="font-mono text-[10px] text-sky-300">
                                  {pick.kcal} ккал · Б {pick.p}г · У {pick.c}г
                                </div>
                              </div>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  addMealToLog(pick, 1);
                                  showToast(`+ ${pick.name} ✓`, 2000);
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-sky-400/20 text-sky-200 font-mono text-xs font-bold shrink-0 active:scale-90"
                              >
                                +
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Вода и БАДы (Креатин / Витамины) */}
                  <div className="slate-card rounded-[26px] p-4 space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-8 h-8 rounded-xl bg-sky-400/15 text-sky-300 flex items-center justify-center">
                          <DropletIcon className="w-4 h-4" />
                        </span>
                        <div>
                          <div className="text-xs font-bold text-slate-50">Вода за сегодня</div>
                          <div className="font-mono text-[11px] text-sky-300">
                            {(waterMl / 1000).toFixed(2)} / {(waterTargetMl / 1000).toFixed(2)} л ({waterPct}%)
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => {
                            NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                            setWaterMl((w) => Math.max(0, w - 250));
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-slate-900 text-slate-400 font-mono text-xs font-bold active:scale-90"
                        >
                          -250
                        </button>
                        <button
                          onClick={() => {
                            NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
                            setWaterMl((w) => w + 250);
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-sky-400/20 border border-sky-400/35 text-sky-200 font-mono text-xs font-bold active:scale-90"
                        >
                          +250
                        </button>
                        <button
                          onClick={() => {
                            NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
                            setWaterMl((w) => w + 500);
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-sky-400 text-slate-950 font-mono text-xs font-extrabold active:scale-90"
                        >
                          +500
                        </button>
                      </div>
                    </div>

                    <div className="w-full h-1.5 rounded-full bg-slate-950/90 overflow-hidden">
                      <div
                        style={{ width: `${waterPct}%` }}
                        className="h-full rounded-full bg-gradient-to-r from-sky-400 to-cyan-300 transition-all duration-500"
                      />
                    </div>

                    <div className="pt-2 border-t border-slate-400/10">
                      <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-2">
                        Ежедневные БАДы:
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {DAILY_SUPPLEMENTS.map((sup) => {
                          const done = Boolean(supplementsDone[sup.id]);
                          return (
                            <button
                              key={sup.id}
                              onClick={() => {
                                NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                                setSupplementsDone((prev) => ({ ...prev, [sup.id]: !prev[sup.id] }));
                              }}
                              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all active:scale-95 inline-flex items-center gap-1.5 ${
                                done
                                  ? 'bg-emerald-400/20 border border-emerald-400/40 text-emerald-200'
                                  : 'slate-well text-slate-400 hover:text-slate-100'
                              }`}
                            >
                              {done && <CheckIcon className="w-3 h-3" />}
                              <span>{sup.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Съедено сегодня (сгруппировано по приёмам пищи) */}
                  <div className="slate-card rounded-[26px] p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-50">Приёмы пищи</h3>
                      {nutritionLog.entries.length > 0 && (
                        <button
                          onClick={() => {
                            NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                            setNutritionLog((p) => ({ ...p, entries: [] }));
                          }}
                          className="text-[11px] text-slate-400 hover:text-slate-200 underline"
                        >
                          Очистить день
                        </button>
                      )}
                    </div>

                    {nutritionLog.entries.length === 0 ? (
                      <div className="py-8 px-4 text-center flex flex-col items-center">
                        <div className="w-10 h-10 rounded-2xl bg-white/[0.04] border border-white/[0.07] flex items-center justify-center text-slate-400 mb-2.5">
                          <SaladIcon className="w-5 h-5" />
                        </div>
                        <div className="text-xs font-semibold text-slate-200">Рацион на сегодня пуст</div>
                        <p className="text-[11px] text-slate-400 mt-1">
                          Запиши перекус или добавь блюдо из базы рецептов.
                        </p>
                        <button
                          onClick={() => {
                            NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                            setIsQuickAddMealOpen(true);
                          }}
                          className="mt-3.5 px-3.5 py-2 rounded-xl bg-teal-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1 active:scale-95 transition-transform"
                        >
                          <PlusIcon className="w-3.5 h-3.5" />
                          <span>Быстрая запись</span>
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {(['Завтрак', 'Обед', 'Ужин', 'Перекус'] as MealSlot[]).map((slot) => {
                          const slotItems = groupedEntries[slot];
                          if (slotItems.length === 0) return null;
                          const slotKcal = slotItems.reduce((s, x) => s + (Number(x.item.kcal) || 0), 0);
                          return (
                            <div key={slot} className="space-y-1.5">
                              <div className="flex items-center justify-between px-1">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-teal-300">
                                  {slot}
                                </span>
                                <span className="font-mono text-[11px] text-slate-400">{slotKcal} ккал</span>
                              </div>
                              {slotItems.map(({ item, origIdx }) => (
                                <div
                                  key={item.uid || origIdx}
                                  className="flex items-center justify-between px-3 py-2.5 rounded-xl slate-well text-xs"
                                >
                                  <div className="min-w-0 pr-2">
                                    <div className="text-slate-100 truncate font-medium">{item.name}</div>
                                    <div className="font-mono text-[10px] text-slate-400">
                                      Б {item.p} · Ж {item.f} · У {item.c}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-3 shrink-0">
                                    <span className="font-mono tabular text-slate-200 font-bold">{item.kcal} ккал</span>
                                    <button
                                      onClick={() => {
                                        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                                        setNutritionLog((p) => ({
                                          ...p,
                                          entries: p.entries.filter((_, i) => i !== origIdx),
                                        }));
                                      }}
                                      className="text-slate-400 hover:text-rose-300 font-mono text-sm px-1"
                                    >
                                      ×
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* SUB-TAB 2: ХОЛОДИЛЬНИК + AI-ШЕФ */}
              {kitchenSubTab === 'fridge' && (
                <div className="space-y-4 animate-cascade" style={{ animationDelay: '50ms' }}>
                  <div className="slate-card rounded-[26px] p-4 space-y-3.5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-semibold text-slate-50">Что есть в холодильнике?</h2>
                      <button
                        onClick={() => {
                          NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                          setSelectedFridgeItems([]);
                          setChefRecipe(null);
                        }}
                        className="text-[11px] text-slate-400 hover:text-slate-200 underline"
                      >
                        Сбросить
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {FRIDGE_PRODUCTS.map((prod) => {
                        const active = selectedFridgeItems.includes(prod.id);
                        return (
                          <button
                            key={prod.id}
                            onClick={() => toggleFridgeItem(prod.id)}
                            className={`px-3 py-2 rounded-xl text-xs font-medium transition-all active:scale-90 ${
                              active
                                ? 'bg-teal-400 text-slate-950 font-bold shadow-md shadow-teal-400/20'
                                : 'slate-well text-slate-300 hover:text-white'
                            }`}
                          >
                            {active ? '✓ ' : '+ '}
                            {prod.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* AI-Chef Generator Button */}
                    <button
                      onClick={() => {
                        NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
                        const generated = generateChefRecipe(selectedFridgeItems, remainKcal, remainProt);
                        setChefRecipe(generated);
                      }}
                      className="w-full py-3 rounded-2xl bg-gradient-to-r from-teal-400 to-sky-400 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-2 shadow-lg shadow-teal-400/20 active:scale-95 transition-transform"
                    >
                      <SparklesIcon className="w-4 h-4" />
                      <span>AI-Шеф: придумать блюдо из выбранного</span>
                    </button>

                    {chefRecipe && (
                      <div className="p-3.5 rounded-2xl bg-teal-400/10 border border-teal-400/35 space-y-2.5 animate-cascade">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-[10px] font-mono uppercase text-teal-300 font-bold">
                              AI-Шеф · {chefRecipe.kcal} ккал (Б {chefRecipe.p} · Ж {chefRecipe.f} · У {chefRecipe.c})
                            </div>
                            <div className="text-sm font-bold text-slate-50 mt-0.5">{chefRecipe.name}</div>
                          </div>
                          <button
                            onClick={() => setChefRecipe(null)}
                            className="text-slate-400 hover:text-white font-mono px-1"
                          >
                            ×
                          </button>
                        </div>
                        <p className="text-[11px] text-slate-300">{chefRecipe.ingredients}</p>
                        <p className="text-[11px] text-slate-400 leading-relaxed">{chefRecipe.steps}</p>
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            onClick={() => {
                              setMealTemplates((prev) => [chefRecipe, ...prev]);
                              showToast('Рецепт от AI-Шефа сохранён в базу ✓');
                            }}
                            className="py-2 rounded-xl bg-slate-900 text-teal-200 text-xs font-bold active:scale-95"
                          >
                            Сохранить в рецепты
                          </button>
                          <button
                            onClick={() => {
                              addMealToLog(chefRecipe, 1);
                              showToast(`+ ${chefRecipe.name} в рацион ✓`);
                            }}
                            className="py-2 rounded-xl bg-teal-400 text-slate-950 text-xs font-extrabold active:scale-95"
                          >
                            + В рацион
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="pt-3 border-t border-slate-400/10 space-y-2">
                      <div className="text-[11px] uppercase tracking-wider text-slate-400 font-medium">
                        Подходящие рецепты из базы ({fridgeMatchedRecipes.length}):
                      </div>
                      {fridgeMatchedRecipes.map((m) => (
                        <div
                          key={m.id}
                          onClick={() => {
                            NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                            setRecipePortionScale(1);
                            setActiveRecipeSheet(m);
                          }}
                          className="p-3 rounded-2xl slate-well cursor-pointer flex items-center justify-between gap-2 active:scale-[0.99] transition-transform"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-50 truncate">{m.name}</div>
                            <div className="font-mono text-[10px] text-teal-300 mt-0.5">
                              Совпадений: {m.hits} · {m.kcal} ккал (Б {m.p}г)
                            </div>
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              addMealToLog(m, 1);
                              showToast(`+ ${m.name} ✓`, 2000);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-teal-400/20 text-teal-200 font-mono text-xs font-bold shrink-0 active:scale-90"
                          >
                            +
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* SUB-TAB 3: СПИСОК ПОКУПОК */}
              {kitchenSubTab === 'shopping' && (
                <div className="slate-card rounded-[26px] p-4 space-y-3 animate-cascade" style={{ animationDelay: '50ms' }}>
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-50">
                      Список покупок ({shoppingList.filter((i) => !i.done).length})
                    </h3>
                    {shoppingList.length > 0 && (
                      <button
                        onClick={() => {
                          NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                          setShoppingList((prev) => prev.filter((i) => !i.done));
                        }}
                        className="text-[11px] text-slate-400 hover:text-slate-200 underline"
                      >
                        Убрать купленное
                      </button>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Добавить продукт (напр. Творог 500 г)..."
                      value={newShoppingInput}
                      onChange={(e) => setNewShoppingInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleAddManualShoppingItem()}
                      className="flex-1 slate-well rounded-xl px-3 py-2.5 text-xs text-slate-50 focus:outline-none"
                    />
                    <button
                      onClick={handleAddManualShoppingItem}
                      className="px-4 py-2.5 rounded-xl bg-teal-400 text-slate-950 font-mono text-xs font-extrabold active:scale-90"
                    >
                      +
                    </button>
                  </div>

                  {shoppingList.length === 0 ? (
                    <div className="py-9 px-4 text-center flex flex-col items-center">
                      <div className="w-10 h-10 rounded-2xl bg-white/[0.04] border border-white/[0.07] flex items-center justify-center text-slate-400 mb-2.5">
                        <CartIcon className="w-5 h-5" />
                      </div>
                      <div className="text-xs font-semibold text-slate-200">Список покупок пуст</div>
                      <p className="text-[11px] text-slate-400 mt-1 max-w-[250px]">
                        Введи продукт выше или нажми на иконку корзины в любом рецепте.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {shoppingList.map((item) => (
                        <div
                          key={item.id}
                          onClick={() => {
                            NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                            setShoppingList((prev) =>
                              prev.map((it) => (it.id === item.id ? { ...it, done: !it.done } : it))
                            );
                          }}
                          className={`px-3 py-2.5 rounded-xl slate-well text-xs flex items-center justify-between gap-2 cursor-pointer transition-opacity ${
                            item.done ? 'opacity-45 line-through' : 'opacity-100'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-4 h-4 rounded flex items-center justify-center font-mono text-[10px] shrink-0 ${
                                item.done ? 'bg-teal-400 text-slate-950 font-bold' : 'bg-slate-800'
                              }`}
                            >
                              {item.done ? '✓' : ''}
                            </span>
                            <span className="text-slate-100 truncate">{item.text}</span>
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setShoppingList((prev) => prev.filter((it) => it.id !== item.id));
                            }}
                            className="text-slate-500 hover:text-white font-mono px-1"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
};
