import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  CameraIcon,
  CloseIcon,
  PlayIcon,
  PlusIcon,
  SearchIcon,
} from '../../components/Icons';
import { NativeiOSBridge } from '../../engine/iosBridge';
import type { IOSSettings, MealTemplate } from '../../types';
import type { MealSlot, RecipeSortMode } from '../../utils/appHelpers';
import {
  getDefaultMealSlotByHour,
  matchesRecipeFilters,
  type RecipeQuickFilterId,
} from '../../utils/kitchenEngine';
import { RecipeCard } from './components/RecipeCard';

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
  addMealToLog: (meal: MealTemplate, scale?: number, targetSlot?: MealSlot) => void;
  showToast: (msg: string, ms?: number) => void;
}

const CATEGORIES = ['Все', 'Зимнее', 'Завтрак', 'Обед', 'Ужин', 'Десерты', 'Салаты', 'Выпечка'];
const SLOTS: MealSlot[] = ['Завтрак', 'Обед', 'Ужин', 'Перекус'];

const QUICK_FILTERS: { id: RecipeQuickFilterId; label: string; withVideoIcon?: boolean }[] = [
  { id: 'high_protein', label: 'Белок 30+ г' },
  { id: 'low_carb', label: 'Низкие угли' },
  { id: 'quick_15', label: '≤ 15 мин' },
  { id: 'under_350', label: '≤ 350 ккал' },
  { id: 'over_450', label: '450+ ккал' },
  { id: 'with_video', label: 'С видео', withVideoIcon: true },
];

export const RecipesTab: React.FC<RecipesTabProps> = React.memo(({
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
  const [activeFilters, setActiveFilters] = useState<RecipeQuickFilterId[]>([]);
  const [targetSlot, setTargetSlot] = useState<MealSlot>(() => getDefaultMealSlotByHour());
  const [viewDir, setViewDir] = useState<'none' | 'left' | 'right'>('none');

  const isFavoritesTab = recipeCategory === 'Избранное';

  const toggleFilter = (id: RecipeQuickFilterId) => {
    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
    setActiveFilters((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      const next = prev.filter((x) => {
        if (id === 'under_350' && x === 'over_450') return false;
        if (id === 'over_450' && x === 'under_350') return false;
        return true;
      });
      return [...next, id];
    });
  };

  const visibleRecipes = useMemo(() => {
    if (activeFilters.length === 0) return filteredRecipes;
    const matched = filteredRecipes.filter((m) => matchesRecipeFilters(m, activeFilters));
    if (activeFilters.includes('high_protein') && recipeSort === 'default') {
      return [...matched].sort((a, b) => b.p - a.p);
    }
    return matched;
  }, [filteredRecipes, activeFilters, recipeSort]);

  const handleOpenRecipe = useCallback(
    (meal: MealTemplate) => {
      NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
      setRecipePortionScale(1);
      setActiveRecipeSheet(meal);
    },
    [iosSettings.hapticsEnabled, setRecipePortionScale, setActiveRecipeSheet]
  );

  const handleQuickLog = useCallback(
    (meal: MealTemplate, slot: MealSlot) => {
      addMealToLog(meal, 1, slot);
      showToast(`+ ${meal.name} (${slot.toLowerCase()})`, 2000);
    },
    [addMealToLog, showToast]
  );

  const hasAnyFilter =
    activeFilters.length > 0 ||
    recipeSort !== 'default' ||
    Boolean(recipeSearch.trim()) ||
    (!isFavoritesTab && recipeCategory !== 'Все');

  const resetAllFilters = () => {
    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
    setRecipeSearch('');
    if (!isFavoritesTab) setRecipeCategory('Все');
    setRecipeSort('default');
    setActiveFilters([]);
  };

  return (
    <div className="max-w-3xl mx-auto mt-1 space-y-3.5">
      {/* Top Bar: Обзор / Избранные + Свой */}
      <div className="flex items-center justify-between gap-3 px-1 border-b border-[var(--ic-divider)]">
        <div className="relative inline-grid grid-cols-2">
          <div
            aria-hidden="true"
            style={{
              width: '50%',
              transform: `translate3d(${isFavoritesTab ? 100 : 0}%, 0, 0)`,
            }}
            className="ic-segmented-thumb pointer-events-none absolute bottom-0 left-0 h-[2px] rounded-full bg-[var(--ic-ink)]"
          />
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
              if (isFavoritesTab) {
                setViewDir('left');
                setRecipeCategory('Все');
              }
            }}
            className={`pb-2.5 px-3 text-sm font-semibold text-center whitespace-nowrap transition-colors ${
              !isFavoritesTab ? 'luma-title' : 'luma-muted hover:opacity-100'
            }`}
          >
            Обзор
          </button>
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
              if (!isFavoritesTab) {
                setViewDir('right');
                setRecipeCategory('Избранное');
              }
            }}
            className={`pb-2.5 px-3 text-sm font-semibold text-center whitespace-nowrap transition-colors inline-flex items-center justify-center gap-1.5 ${
              isFavoritesTab ? 'luma-title' : 'luma-muted hover:opacity-100'
            }`}
          >
            <span>Избранные</span>
            {favoriteRecipes.length > 0 && (
              <span className="font-mono tabular text-[10px] luma-muted">
                {favoriteRecipes.length}
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
            setIsAddRecipeSheetOpen(true);
          }}
          className="ic-tactile mb-2 luma-primary-btn h-8 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1"
        >
          <PlusIcon className="w-3.5 h-3.5" />
          <span>Свой</span>
        </button>
      </div>

      {/* Native iOS Search Field (16px to prevent iOS auto-zoom) + AI Photo */}
      <div className="flex items-center gap-2 slate-card rounded-2xl px-3.5 h-11">
        <SearchIcon className="w-4 h-4 luma-muted shrink-0" />
        <input
          type="text"
          placeholder="Поиск рецепта или продукта..."
          value={recipeSearch}
          onChange={(e) => setRecipeSearch(e.target.value)}
          className="w-full bg-transparent text-[16px] leading-snug luma-title placeholder:opacity-50 focus:outline-none"
        />
        {recipeSearch && (
          <button
            type="button"
            onClick={() => setRecipeSearch('')}
            aria-label="Очистить"
            className="w-7 h-7 rounded-full hover:bg-[var(--ic-pill-hover)] luma-muted flex items-center justify-center shrink-0"
          >
            <CloseIcon className="w-3 h-3" />
          </button>
        )}
        <input
          ref={foodPhotoInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void handleFoodPhotoUpload(file);
          }}
        />
        <button
          type="button"
          disabled={aiFoodLoading}
          onClick={() => {
            NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
            foodPhotoInputRef.current?.click();
          }}
          className="ic-press-sm h-7 px-2.5 rounded-lg luma-surface-tile text-[11px] font-medium inline-flex items-center gap-1 shrink-0 disabled:opacity-50"
          title="Оценить по фото"
        >
          <CameraIcon className="w-3.5 h-3.5" />
          <span>{aiFoodLoading ? '…' : 'Фото'}</span>
        </button>
      </div>

      <div
        key={isFavoritesTab ? 'favorites' : 'explore'}
        className={`space-y-3.5 ${
          viewDir === 'right'
            ? 'ic-subtab-from-right'
            : viewDir === 'left'
            ? 'ic-subtab-from-left'
            : ''
        }`}
      >
        {!isFavoritesTab && (
          <div className="space-y-2">
            {/* 1. Categories Strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {CATEGORIES.map((cat) => {
                const active = recipeCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                      setRecipeCategory(cat);
                    }}
                    className={`ic-tactile shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                      active ? 'luma-primary-btn font-semibold' : 'luma-surface-pill luma-muted'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* 2. Unified Combinable Macro & Prep-Time Filter Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {QUICK_FILTERS.map((flt) => {
                const active = activeFilters.includes(flt.id);
                return (
                  <button
                    key={flt.id}
                    type="button"
                    onClick={() => toggleFilter(flt.id)}
                    aria-pressed={active}
                    className={`ic-press-sm min-h-[32px] shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
                      active
                        ? 'bg-[var(--ic-accent-soft)] border border-[var(--ic-accent-border)] ic-signal-text font-semibold'
                        : 'luma-surface-tile luma-muted'
                    }`}
                  >
                    {flt.withVideoIcon && <PlayIcon className="w-2.5 h-2.5 fill-current" />}
                    <span className="font-mono tabular">{flt.label}</span>
                  </button>
                );
              })}

              {hasAnyFilter && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="ic-press-sm shrink-0 px-2.5 py-1 rounded-full text-[11px] luma-muted hover:text-[var(--ic-ink)] underline"
                >
                  Сбросить
                </button>
              )}
            </div>
          </div>
        )}

        {/* 3. Feed Header + 1-Tap Target Slot Picker */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 px-1 flex-wrap">
            <div className="flex items-baseline gap-2">
              <h3 className="text-[14px] font-semibold luma-title">
                {isFavoritesTab ? 'Избранные' : 'Рецепты'}
              </h3>
              <span className="font-mono tabular text-xs luma-muted">{visibleRecipes.length}</span>
            </div>

            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full">
              <span className="text-[10.5px] luma-muted mr-0.5 hidden sm:inline shrink-0">Добавлять в:</span>
              {SLOTS.map((sl) => {
                const active = targetSlot === sl;
                return (
                  <button
                    key={sl}
                    type="button"
                    onClick={() => {
                      NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                      setTargetSlot(sl);
                    }}
                    className={`ic-press-sm min-h-[30px] shrink-0 px-2.5 py-1 rounded-full text-[10.5px] font-medium transition-colors ${
                      active
                        ? 'bg-[var(--ic-accent-soft)] ic-signal-text font-semibold border border-[var(--ic-accent-border)]'
                        : 'luma-surface-tile luma-muted'
                    }`}
                  >
                    {sl}
                  </button>
                );
              })}
            </div>
          </div>

          {visibleRecipes.length === 0 ? (
            <div className="slate-card rounded-[20px] py-10 px-6 text-center flex flex-col items-center">
              <div className="text-sm font-semibold luma-title">Ничего не найдено</div>
              <button
                type="button"
                onClick={resetAllFilters}
                className="ic-press-sm mt-3 px-4 py-2 rounded-xl luma-surface-tile text-xs font-semibold"
              >
                Сбросить фильтры
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {visibleRecipes.map((meal, idx) => (
                <RecipeCard
                  key={meal.id}
                  meal={meal}
                  index={idx}
                  isFav={favoriteRecipes.includes(meal.id)}
                  targetSlot={targetSlot}
                  onOpen={handleOpenRecipe}
                  onToggleFav={toggleFavoriteRecipe}
                  onAddToShopping={addRecipeIngredientsToShoppingList}
                  onQuickLog={handleQuickLog}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
