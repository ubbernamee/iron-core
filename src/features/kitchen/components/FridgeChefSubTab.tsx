import React from 'react';
import { CartIcon, CheckIcon, CloseIcon, PlusIcon } from '../../../components/Icons';
import { FRIDGE_PRODUCTS } from '../../../data/defaults';
import { NativeiOSBridge } from '../../../engine/iosBridge';
import type { MealTemplate, ShoppingItem } from '../../../types';
import { generateChefRecipe } from '../../../utils/appHelpers';
import type { FridgeMatchedRecipe } from '../KitchenTab';

export interface FridgeChefSubTabProps {
  selectedFridgeItems: string[];
  setSelectedFridgeItems: React.Dispatch<React.SetStateAction<string[]>>;
  toggleFridgeItem: (id: string) => void;
  chefRecipe: MealTemplate | null;
  setChefRecipe: React.Dispatch<React.SetStateAction<MealTemplate | null>>;
  remainKcal: number;
  remainProt: number;
  setMealTemplates: React.Dispatch<React.SetStateAction<MealTemplate[]>>;
  addMealToLog: (meal: MealTemplate, scale?: number) => void;
  fridgeMatchedRecipes: FridgeMatchedRecipe[];
  setRecipePortionScale: React.Dispatch<React.SetStateAction<number>>;
  setActiveRecipeSheet: React.Dispatch<React.SetStateAction<MealTemplate | null>>;
  setShoppingList: React.Dispatch<React.SetStateAction<ShoppingItem[]>>;
  hapticsEnabled: boolean;
  showToast: (msg: string, ms?: number) => void;
  animClass: string;
}

export const FridgeChefSubTab: React.FC<FridgeChefSubTabProps> = React.memo(({
  selectedFridgeItems,
  setSelectedFridgeItems,
  toggleFridgeItem,
  chefRecipe,
  setChefRecipe,
  remainKcal,
  remainProt,
  setMealTemplates,
  addMealToLog,
  fridgeMatchedRecipes,
  setRecipePortionScale,
  setActiveRecipeSheet,
  setShoppingList,
  hapticsEnabled,
  showToast,
  animClass,
}) => {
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
    NativeiOSBridge.haptic('medium', hapticsEnabled);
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

  return (
    <div key="fridge" className={`space-y-4 ${animClass}`}>
      <div className="slate-card rounded-[20px] p-4 space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold luma-title">Продукты под рукой</h2>
          {selectedFridgeItems.length > 0 && (
            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('light', hapticsEnabled);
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
            NativeiOSBridge.haptic('medium', hapticsEnabled);
            const generated = generateChefRecipe(selectedFridgeItems, remainKcal, remainProt);
            setChefRecipe(generated);
          }}
          className="ic-press-sm mt-1 luma-primary-btn w-full h-11 rounded-xl text-xs font-semibold flex items-center justify-center gap-2"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="2.5" y1="4.5" x2="13.5" y2="4.5" />
            <line x1="2.5" y1="8" x2="13.5" y2="8" />
            <line x1="2.5" y1="11.5" x2="9.5" y2="11.5" />
          </svg>
          <span>Собрать блюдо</span>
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
                className="ic-press-sm luma-surface-tile py-2 rounded-xl text-xs font-semibold"
              >
                В рецепты
              </button>
              <button
                type="button"
                onClick={() => {
                  addMealToLog(chefRecipe, 1);
                  showToast(`+ ${chefRecipe.name}`);
                }}
                className="ic-press-sm luma-primary-btn py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1"
              >
                <PlusIcon className="w-3 h-3" />
                <span>В дневник</span>
              </button>
            </div>
          </div>
        )}

        <div className="pt-3 border-t border-[var(--ic-divider)] space-y-2">
          <div className="ic-grouped-label !px-0 font-mono tabular">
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
                    NativeiOSBridge.haptic('light', hapticsEnabled);
                    setRecipePortionScale(1);
                    setActiveRecipeSheet(m);
                  }}
                  className="ic-grouped-row ic-tactile cursor-pointer flex items-center justify-between gap-2.5 hover:bg-[var(--ic-pill-hover)]"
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
                        className="ic-press-sm h-7 px-2.5 rounded-lg luma-surface-tile text-[10px] font-mono tabular font-medium inline-flex items-center gap-1"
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
                      aria-label={`Добавить ${m.name} в дневник`}
                      className="ic-press-sm w-7 h-7 rounded-lg luma-primary-btn flex items-center justify-center"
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
  );
});
