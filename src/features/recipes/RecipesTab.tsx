import React, { useMemo, useRef, useState } from 'react';
import {
  CameraIcon,
  CartIcon,
  CloseIcon,
  HeartIcon,
  PlayIcon,
  PlusIcon,
  SearchIcon,
} from '../../components/Icons';
import { NativeiOSBridge } from '../../engine/iosBridge';
import { IOSSettings, MealTemplate } from '../../types';
import { type RecipeSortMode } from '../../utils/appHelpers';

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

const CATEGORIES = ['Все', 'Зимнее', 'Завтрак', 'Обед', 'Ужин', 'Десерты', 'Салаты', 'Выпечка'];

const EDITORIAL_COLLECTIONS = [
  {
    id: 'high-protein',
    eyebrow: '30+ г белка',
    title: 'Топ белок',
    apply: (setCat: (c: string) => void, setSort: (s: RecipeSortMode) => void) => {
      setCat('Все');
      setSort('protein');
    },
  },
  {
    id: 'light-cut',
    eyebrow: 'До 420 ккал',
    title: 'Лёгкие',
    apply: (setCat: (c: string) => void, setSort: (s: RecipeSortMode) => void) => {
      setCat('Все');
      setSort('light');
    },
  },
  {
    id: 'power-breakfast',
    eyebrow: 'Утро',
    title: 'Завтраки',
    apply: (setCat: (c: string) => void, setSort: (s: RecipeSortMode) => void) => {
      setCat('Завтрак');
      setSort('default');
    },
  },
];

type CalorieBucket = 'all' | 'under300' | '300to450' | 'over450';

const CALORIE_BUCKETS: { id: CalorieBucket; range: string; unit: string }[] = [
  { id: 'under300', range: '≤ 300', unit: 'ккал' },
  { id: '300to450', range: '300–450', unit: 'ккал' },
  { id: 'over450', range: '450+', unit: 'ккал' },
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
  const [calorieBucket, setCalorieBucket] = useState<CalorieBucket>('all');
  const [viewDir, setViewDir] = useState<'none' | 'left' | 'right'>('none');

  const isFavoritesTab = recipeCategory === 'Избранное';

  const visibleRecipes = useMemo(() => {
    if (calorieBucket === 'all') return filteredRecipes;
    return filteredRecipes.filter((m) => {
      if (calorieBucket === 'under300') return m.kcal <= 300;
      if (calorieBucket === '300to450') return m.kcal > 300 && m.kcal <= 450;
      return m.kcal > 450;
    });
  }, [filteredRecipes, calorieBucket]);

  return (
    <div className="max-w-3xl mx-auto mt-1 space-y-5">
      {/* Top Bar: Обзор / Избранные + Свой */}
      <div className="flex items-center justify-between gap-3 px-1 border-b border-[var(--ic-card-border)]">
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
              !isFavoritesTab
                ? 'luma-title'
                : 'luma-muted hover:opacity-100'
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
              isFavoritesTab
                ? 'luma-title'
                : 'luma-muted hover:opacity-100'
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

      {/* Native iOS Search Field with Embedded Photo Scanner */}
      <div className="flex items-center gap-2 slate-card rounded-2xl px-3.5 h-11">
        <SearchIcon className="w-4 h-4 luma-muted shrink-0" />
        <input
          type="text"
          placeholder="Поиск рецепта или продукта..."
          value={recipeSearch}
          onChange={(e) => setRecipeSearch(e.target.value)}
          className="w-full bg-transparent text-xs luma-title placeholder:opacity-50 focus:outline-none"
        />
        {recipeSearch && (
          <button
            type="button"
            onClick={() => setRecipeSearch('')}
            aria-label="Очистить"
            className="w-6 h-6 rounded-full hover:bg-white/10 luma-muted flex items-center justify-center"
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
          onChange={(e) => void handleFoodPhotoUpload(e.target.files?.[0])}
        />
        <button
          type="button"
          disabled={aiFoodLoading}
          onClick={() => {
            NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
            foodPhotoInputRef.current?.click();
          }}
          className="h-7 px-2.5 rounded-lg luma-surface-tile text-[11px] font-medium inline-flex items-center gap-1 shrink-0 active:scale-95 transition-transform"
          title="Оценить по фото"
        >
          <CameraIcon className="w-3.5 h-3.5" />
          <span>{aiFoodLoading ? '…' : 'Фото'}</span>
        </button>
      </div>

      <div
        key={isFavoritesTab ? 'favorites' : 'explore'}
        className={`space-y-5 ${
          viewDir === 'right'
            ? 'ic-subtab-from-right'
            : viewDir === 'left'
            ? 'ic-subtab-from-left'
            : ''
        }`}
      >
      {!isFavoritesTab && (
        <>
          {/* 1. Categories Strip (Clean Typographic Pills) */}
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
                  className={`ic-tactile shrink-0 px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors ${
                    active ? 'luma-primary-btn font-semibold' : 'luma-surface-pill luma-muted'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          {/* 2. Curated Collections (Quiet Architectural Cards, Zero Emojis) */}
          <div className="space-y-2">
            <h3 className="text-[14px] font-semibold luma-title px-1">Подборки</h3>
            <div className="grid grid-cols-3 gap-2.5">
              {EDITORIAL_COLLECTIONS.map((col) => {
                const isActive =
                  (col.id === 'high-protein' && recipeSort === 'protein') ||
                  (col.id === 'light-cut' && recipeSort === 'light') ||
                  (col.id === 'power-breakfast' && recipeCategory === 'Завтрак');
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => {
                      NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                      setCalorieBucket('all');
                      col.apply(setRecipeCategory, setRecipeSort);
                    }}
                    className={`ic-tactile min-w-0 overflow-hidden rounded-[18px] p-3 text-left flex flex-col justify-between gap-3.5 transition-colors ${
                      isActive ? 'slate-card-active' : 'slate-card'
                    }`}
                  >
                    <span className="font-mono tabular text-[10px] luma-muted truncate w-full">
                      {col.eyebrow}
                    </span>
                    <span className="text-[13px] font-semibold luma-title leading-tight truncate w-full">
                      {col.title}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Calorie Range Filter (Clean Numeric Telemetry Tiles) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-[14px] font-semibold luma-title">Калорийность</h3>
              {calorieBucket !== 'all' && (
                <button
                  type="button"
                  onClick={() => setCalorieBucket('all')}
                  className="text-xs luma-muted hover:opacity-100 underline"
                >
                  Сбросить
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {CALORIE_BUCKETS.map((b) => {
                const active = calorieBucket === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                      setCalorieBucket(active ? 'all' : b.id);
                    }}
                    className={`ic-tactile min-w-0 overflow-hidden rounded-2xl py-2.5 px-2 text-center transition-colors ${
                      active ? 'luma-primary-btn' : 'slate-card'
                    }`}
                  >
                    <div className="font-mono tabular text-[13px] sm:text-sm font-semibold whitespace-nowrap">{b.range}</div>
                    <div className={`text-[10px] mt-0.5 ${active ? 'opacity-75' : 'luma-muted'}`}>
                      {b.unit}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* 4. Recipe Feed */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-[14px] font-semibold luma-title">
            {isFavoritesTab ? 'Избранные' : 'Все рецепты'}
          </h3>
          <span className="font-mono tabular text-xs luma-muted">{visibleRecipes.length}</span>
        </div>

        {visibleRecipes.length === 0 ? (
          <div className="slate-card rounded-[20px] py-10 px-6 text-center flex flex-col items-center">
            <div className="text-sm font-semibold luma-title">Ничего не найдено</div>
            <button
              type="button"
              onClick={() => {
                setRecipeSearch('');
                setRecipeCategory('Все');
                setRecipeSort('default');
                setCalorieBucket('all');
              }}
              className="mt-3 px-4 py-2 rounded-xl luma-surface-tile text-xs font-semibold active:scale-95"
            >
              Сбросить фильтры
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {visibleRecipes.map((meal, idx) => {
              const isFav = favoriteRecipes.includes(meal.id);
              const totalMacroG = Math.max(1, meal.p + meal.f + meal.c);
              const pShare = Math.round((meal.p / totalMacroG) * 100);
              const fShare = Math.round((meal.f / totalMacroG) * 100);
              const cShare = Math.max(0, 100 - pShare - fShare);

              return (
                <div
                  key={meal.id}
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    setRecipePortionScale(1);
                    setActiveRecipeSheet(meal);
                  }}
                  style={{ animationDelay: `${Math.min(idx, 5) * 24}ms` }}
                  className="ic-card-stagger slate-card perf-card ic-tactile rounded-[20px] p-4 cursor-pointer flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0 text-[11px] luma-muted">
                        <span className="truncate">{meal.category}</span>
                        <span className="opacity-35">·</span>
                        <span className="font-mono tabular font-semibold luma-title">
                          {meal.kcal} ккал
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {meal.video && (
                          <span className="w-6 h-6 rounded-full luma-surface-tile flex items-center justify-center luma-muted">
                            <PlayIcon className="w-2.5 h-2.5 fill-current" />
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavoriteRecipe(meal.id);
                          }}
                          aria-label="В избранное"
                          className={`w-7 h-7 rounded-full flex items-center justify-center active:scale-90 transition-transform ${
                            isFav ? 'ic-signal-text' : 'luma-muted hover:opacity-100'
                          }`}
                        >
                          <HeartIcon className="w-3.5 h-3.5" filled={isFav} />
                        </button>
                      </div>
                    </div>

                    <h4 className="text-[15px] font-semibold tracking-[-0.015em] luma-title leading-snug">
                      {meal.name}
                    </h4>
                    {meal.portionNote && (
                      <p className="text-[11px] luma-muted line-clamp-1">{meal.portionNote}</p>
                    )}
                  </div>

                  <div className="space-y-2.5 pt-2.5 border-t border-white/[0.06]">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 font-mono tabular text-[11px]">
                        <span className="ic-signal-text font-semibold">Б {meal.p}</span>
                        <span className="luma-title opacity-80">Ж {meal.f}</span>
                        <span className="luma-muted">У {meal.c}</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            addRecipeIngredientsToShoppingList(meal);
                          }}
                          aria-label="В покупки"
                          className="w-8 h-8 rounded-xl luma-surface-tile flex items-center justify-center active:scale-90"
                        >
                          <CartIcon className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            addMealToLog(meal, 1);
                            showToast(`+ ${meal.name}`, 2000);
                          }}
                          className="luma-primary-btn h-8 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1 active:scale-95"
                        >
                          <PlusIcon className="w-3 h-3" />
                          <span>В дневник</span>
                        </button>
                      </div>
                    </div>

                    {/* Restrained 3-Segment P/F/C Bar */}
                    <div className="w-full h-1 rounded-full overflow-hidden flex gap-[2px] bg-white/[0.05]">
                      <div style={{ width: `${pShare}%`, backgroundColor: 'var(--ic-accent)' }} className="h-full" />
                      <div style={{ width: `${fShare}%`, backgroundColor: 'rgba(255, 255, 255, 0.72)' }} className="h-full" />
                      <div style={{ width: `${cShare}%`, backgroundColor: 'rgba(255, 255, 255, 0.28)' }} className="h-full" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      </div>
    </div>
  );
});
