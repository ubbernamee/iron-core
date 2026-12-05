import React, { useRef } from 'react';
import {
  CameraIcon,
  CartIcon,
  HeartIcon,
  PlayIcon,
  PlusIcon,
  SearchIcon,
} from '../../components/Icons';
import { NativeiOSBridge } from '../../engine/iosBridge';
import { IOSSettings, MealTemplate } from '../../types';
import { RECIPE_CATEGORIES, type RecipeSortMode } from '../../utils/appHelpers';

export interface RecipesTabProps {
  recipeSearch: string;
  setRecipeSearch: React.Dispatch<React.SetStateAction<string>>;
  recipeCategory: string;
  setRecipeCategory: React.Dispatch<React.SetStateAction<string>>;
  recipeSort: RecipeSortMode;
  setRecipeSort: React.Dispatch<React.SetStateAction<RecipeSortMode>>;
  filteredRecipes: MealTemplate[];
  favoriteRecipes: string[];
  aiFoodLoading: boolean;
  iosSettings: IOSSettings;
  handleFoodPhotoUpload: (file?: File) => Promise<void>;
  setIsAddRecipeSheetOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setRecipePortionScale: React.Dispatch<React.SetStateAction<number>>;
  setActiveRecipeSheet: React.Dispatch<React.SetStateAction<MealTemplate | null>>;
  toggleFavoriteRecipe: (id: string) => void;
  addRecipeIngredientsToShoppingList: (meal: MealTemplate) => void;
  addMealToLog: (meal: MealTemplate, scale?: number) => void;
  showToast: (msg: string, ms?: number) => void;
}

export const RecipesTab: React.FC<RecipesTabProps> = ({
  recipeSearch,
  setRecipeSearch,
  recipeCategory,
  setRecipeCategory,
  recipeSort,
  setRecipeSort,
  filteredRecipes,
  favoriteRecipes,
  aiFoodLoading,
  iosSettings,
  handleFoodPhotoUpload,
  setIsAddRecipeSheetOpen,
  setRecipePortionScale,
  setActiveRecipeSheet,
  toggleFavoriteRecipe,
  addRecipeIngredientsToShoppingList,
  addMealToLog,
  showToast,
}) => {
  const foodPhotoInputRef = useRef<HTMLInputElement | null>(null);

  return (
          <div className="mt-1 space-y-3.5">
            {/* Search & Action Header */}
            <div
              className="animate-cascade slate-card rounded-[24px] p-3.5 space-y-3"
              style={{ animationDelay: '35ms' }}
            >
              <div className="flex items-center gap-2">
                <div className="flex-1 relative flex items-center slate-well rounded-xl px-3 py-2">
                  <SearchIcon className="w-4 h-4 text-slate-400 shrink-0 mr-2" />
                  <input
                    type="text"
                    placeholder="Поиск рецепта или ингредиента..."
                    value={recipeSearch}
                    onChange={(e) => setRecipeSearch(e.target.value)}
                    className="w-full bg-transparent text-xs text-slate-50 placeholder:text-slate-500 focus:outline-none"
                  />
                  {recipeSearch && (
                    <button
                      onClick={() => setRecipeSearch('')}
                      className="text-slate-400 hover:text-white font-mono text-xs px-1"
                    >
                      ×
                    </button>
                  )}
                </div>

                <input
                  ref={foodPhotoInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => void handleFoodPhotoUpload(e.target.files?.[0])}
                />
                <button
                  disabled={aiFoodLoading}
                  onClick={() => foodPhotoInputRef.current?.click()}
                  className="h-9 px-3 rounded-xl bg-amber-400/20 border border-amber-400/40 text-amber-200 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 active:scale-95 transition-transform"
                  title="Распознать еду по фото (AI)"
                >
                  <CameraIcon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{aiFoodLoading ? 'AI...' : 'Фото'}</span>
                </button>
                <button
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    setIsAddRecipeSheetOpen(true);
                  }}
                  className="h-9 px-3 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1 shrink-0 active:scale-95 transition-transform"
                >
                  <PlusIcon className="w-3.5 h-3.5" />
                  <span>Свой</span>
                </button>
              </div>

              {/* Live Horizontal Category Strip */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {RECIPE_CATEGORIES.map((cat) => {
                  const active = recipeCategory === cat;
                  return (
                    <button
                      key={cat}
                      onClick={() => {
                        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                        setRecipeCategory(cat);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition-all active:scale-95 inline-flex items-center gap-1 ${
                        active
                          ? 'bg-amber-400 text-slate-950 font-bold shadow-md shadow-amber-400/20'
                          : 'bg-slate-950/75 text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      {cat === 'Избранное' && <HeartIcon className="w-3 h-3" filled={active} />}
                      <span>{cat}</span>
                    </button>
                  );
                })}
              </div>

              {/* Quick Sort Pills */}
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-400/10">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {(
                    [
                      { id: 'default', label: 'Все' },
                      { id: 'protein', label: 'Топ белок' },
                      { id: 'light', label: 'До 420 ккал' },
                      { id: 'video', label: 'С видео' },
                    ] as { id: RecipeSortMode; label: string }[]
                  ).map((s) => (
                    <button
                      key={s.id}
                      onClick={() => {
                        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                        setRecipeSort(s.id);
                      }}
                      className={`px-2.5 py-1 rounded-lg font-mono text-[10px] font-bold shrink-0 transition-colors ${
                        recipeSort === s.id
                          ? 'bg-slate-800 text-amber-300 border border-amber-400/30'
                          : 'bg-slate-950/60 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
                <span className="font-mono text-[10px] text-slate-500 shrink-0">{filteredRecipes.length} шт</span>
              </div>
            </div>

            {filteredRecipes.length === 0 ? (
              <div className="slate-card rounded-[24px] py-10 px-6 text-center flex flex-col items-center">
                <div className="w-11 h-11 rounded-2xl bg-white/[0.04] border border-white/[0.07] flex items-center justify-center text-slate-400 mb-3">
                  <SearchIcon className="w-5 h-5" />
                </div>
                <div className="text-sm font-semibold text-slate-100">Ничего не найдено</div>
                <p className="text-xs text-slate-400 mt-1 max-w-[260px]">
                  Попробуй сбросить фильтры или добавь свой рецепт в базу.
                </p>
                <div className="flex items-center gap-2 mt-4">
                  <button
                    onClick={() => {
                      setRecipeCategory('Все');
                      setRecipeSearch('');
                      setRecipeSort('default');
                    }}
                    className="px-3.5 py-2 rounded-xl slate-well text-xs font-semibold text-slate-200 active:scale-95 transition-transform"
                  >
                    Сбросить фильтр
                  </button>
                  <button
                    onClick={() => setIsAddRecipeSheetOpen(true)}
                    className="px-3.5 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1 active:scale-95 transition-transform"
                  >
                    <PlusIcon className="w-3.5 h-3.5" />
                    <span>Свой рецепт</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredRecipes.map((meal, idx) => {
                  const isFav = favoriteRecipes.includes(meal.id);
                  const totalMacros = Math.max(1, meal.p + meal.f + meal.c);
                  const pW = Math.round((meal.p / totalMacros) * 100);
                  const fW = Math.round((meal.f / totalMacros) * 100);
                  const cW = Math.max(0, 100 - pW - fW);

                  return (
                    <div
                      key={meal.id}
                      style={{ animationDelay: `${60 + Math.min(idx, 8) * 30}ms` }}
                      onClick={() => {
                        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                        setRecipePortionScale(1);
                        setActiveRecipeSheet(meal);
                      }}
                      className="animate-cascade slate-card rounded-[26px] p-4 cursor-pointer transition-transform active:scale-[0.985] flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-1.5">
                            <span className="px-2.5 py-0.5 text-[10px] font-mono uppercase rounded-full bg-amber-400/15 text-amber-200 border border-amber-400/25">
                              {meal.category}
                            </span>
                            {meal.video && (
                              <span className="px-2 py-0.5 text-[10px] font-mono rounded-full bg-slate-900/90 text-slate-300 inline-flex items-center gap-1">
                                <PlayIcon className="w-2.5 h-2.5" />
                                <span>Видео</span>
                              </span>
                            )}
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleFavoriteRecipe(meal.id);
                            }}
                            className={`w-8 h-8 rounded-xl flex items-center justify-center active:scale-90 transition-colors ${
                              isFav ? 'text-rose-400 bg-rose-500/15' : 'text-slate-500 hover:text-slate-200 bg-slate-900/70'
                            }`}
                            title="В избранное"
                          >
                            <HeartIcon className="w-4 h-4" filled={isFav} />
                          </button>
                        </div>
                        <h3 className="text-sm font-semibold text-slate-50 leading-snug">{meal.name}</h3>
                        <p className="text-[11px] text-slate-400 mt-1.5 line-clamp-2">{meal.ingredients}</p>
                      </div>

                      <div className="mt-3.5 space-y-2.5">
                        {/* Unified Carbon & Volt Lime Macro Balance Strip */}
                        <div className="w-full h-1 rounded-full overflow-hidden flex gap-0.5 bg-white/[0.04]">
                          <div style={{ width: `${pW}%`, backgroundColor: '#c8f550' }} title={`Белки ${meal.p}г`} />
                          <div style={{ width: `${fW}%`, backgroundColor: '#e4e4e7' }} title={`Жиры ${meal.f}г`} />
                          <div style={{ width: `${cW}%`, backgroundColor: '#52525b' }} title={`Углеводы ${meal.c}г`} />
                        </div>

                        <div className="pt-2 border-t border-slate-400/10 flex items-center justify-between gap-2">
                          <div className="font-mono tabular text-xs">
                            <span className="font-bold text-amber-300">{meal.kcal} ккал</span>
                            <span className="text-slate-400 ml-2">
                              Б {meal.p} · Ж {meal.f} · У {meal.c}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                addRecipeIngredientsToShoppingList(meal);
                              }}
                              className="w-8 h-8 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 flex items-center justify-center active:scale-90 transition-transform"
                              title="В список покупок"
                            >
                              <CartIcon className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                addMealToLog(meal, 1);
                                showToast(`+ ${meal.name} в рацион ✓`, 2200);
                              }}
                              className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-mono text-xs font-extrabold active:scale-90 transition-transform"
                            >
                              + В рацион
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
  );
};
