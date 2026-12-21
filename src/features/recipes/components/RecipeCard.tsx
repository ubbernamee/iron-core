import React, { useMemo } from 'react';
import { CartIcon, ClockIcon, HeartIcon, PlayIcon, PlusIcon } from '../../../components/Icons';
import type { MealTemplate } from '../../../types';
import type { MealSlot } from '../../../utils/appHelpers';
import { estimatePrepMinutes } from '../../../utils/kitchenEngine';

export interface RecipeCardProps {
  meal: MealTemplate;
  index: number;
  isFav: boolean;
  targetSlot: MealSlot;
  onOpen: (meal: MealTemplate) => void;
  onToggleFav: (id: string) => void;
  onAddToShopping: (meal: MealTemplate) => void;
  onQuickLog: (meal: MealTemplate, slot: MealSlot) => void;
}

export const RecipeCard: React.FC<RecipeCardProps> = React.memo(({
  meal,
  index,
  isFav,
  targetSlot,
  onOpen,
  onToggleFav,
  onAddToShopping,
  onQuickLog,
}) => {
  const prep = useMemo(() => estimatePrepMinutes(meal), [meal]);

  const totalMacroG = Math.max(1, meal.p + meal.f + meal.c);
  const pShare = Math.round((meal.p / totalMacroG) * 100);
  const fShare = Math.round((meal.f / totalMacroG) * 100);
  const cShare = Math.max(0, 100 - pShare - fShare);

  return (
    <div
      onClick={() => onOpen(meal)}
      style={{ animationDelay: `${Math.min(index, 5) * 24}ms` }}
      className="ic-card-stagger slate-card perf-card ic-tactile rounded-[20px] p-4 cursor-pointer flex flex-col justify-between gap-3"
    >
      {/* Top Meta & Title */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0 text-[11px] luma-muted">
            <span className="truncate">{meal.category}</span>
            <span className="opacity-35">·</span>
            <span className="inline-flex items-center gap-1 font-mono tabular shrink-0">
              <ClockIcon className="w-3 h-3" />
              <span>{prep.minutes} мин</span>
            </span>
            {prep.isOvernight && (
              <span className="px-1.5 py-0.5 rounded-full bg-[var(--ic-pill-bg)] text-[9.5px] font-medium luma-muted shrink-0">
                На ночь
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {meal.video && (
              <span
                className="w-6 h-6 rounded-full luma-surface-tile flex items-center justify-center luma-muted"
                aria-label="Есть видео"
              >
                <PlayIcon className="w-2.5 h-2.5 fill-current" />
              </span>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFav(meal.id);
              }}
              aria-label={isFav ? 'Убрать из избранного' : 'В избранное'}
              className={`ic-press-sm w-7 h-7 rounded-full flex items-center justify-center ${
                isFav ? 'ic-signal-text' : 'luma-muted hover:opacity-100'
              }`}
            >
              <HeartIcon className="w-3.5 h-3.5" filled={isFav} />
            </button>
          </div>
        </div>

        <h4 className="text-[15px] font-semibold tracking-[-0.015em] luma-title leading-snug line-clamp-2">
          {meal.name}
        </h4>
        {meal.portionNote && (
          <p className="text-[11px] luma-muted line-clamp-1">{meal.portionNote}</p>
        )}
      </div>

      {/* Bottom Macros, Tokenized Bar & 1-Click Actions */}
      <div className="space-y-2.5 pt-2.5 border-t border-[var(--ic-divider)]">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-mono tabular text-[13px] font-bold luma-title shrink-0">
            {meal.kcal} ккал
          </span>
          <div className="flex items-center gap-2 font-mono tabular text-[11px]">
            <span className="ic-signal-text font-semibold">Б {meal.p}</span>
            <span className="luma-title opacity-85">Ж {meal.f}</span>
            <span className="luma-muted">У {meal.c}</span>
          </div>
        </div>

        {/* Tokenized 3-Segment P/F/C Bar (safe in all 6 themes + luma-light) */}
        <div className="w-full h-1 rounded-full overflow-hidden flex gap-[2px] bg-[var(--ic-track-bg)]">
          {pShare > 0 && (
            <div style={{ flexGrow: pShare, backgroundColor: 'var(--ic-accent)' }} className="h-full" />
          )}
          {fShare > 0 && (
            <div style={{ flexGrow: fShare, backgroundColor: 'var(--ic-bar-secondary)' }} className="h-full" />
          )}
          {cShare > 0 && (
            <div style={{ flexGrow: cShare, backgroundColor: 'var(--ic-bar-tertiary)' }} className="h-full" />
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onAddToShopping(meal);
            }}
            aria-label="Добавить ингредиенты в покупки"
            className="ic-press-sm min-h-[36px] h-9 px-2.5 rounded-xl luma-surface-tile inline-flex items-center gap-1.5 text-[11px] font-medium luma-muted hover:text-[var(--ic-ink)] shrink-0"
          >
            <CartIcon className="w-3.5 h-3.5" />
            <span>В покупки</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onQuickLog(meal, targetSlot);
            }}
            className="ic-press-sm luma-primary-btn min-h-[36px] h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1 min-w-0"
          >
            <PlusIcon className="w-3 h-3 shrink-0" />
            <span className="truncate">В {targetSlot.toLowerCase()}</span>
          </button>
        </div>
      </div>
    </div>
  );
});
