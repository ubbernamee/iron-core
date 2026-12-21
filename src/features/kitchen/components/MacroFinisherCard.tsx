import React, { useMemo } from 'react';
import { CloseIcon, PlusIcon } from '../../../components/Icons';
import { NativeiOSBridge } from '../../../engine/iosBridge';
import type { MealTemplate, NutritionLog } from '../../../types';
import { suggestMacroFinishers } from '../../../utils/macroFinisher';

export interface MacroFinisherCardProps {
  remainProt: number;
  remainKcal: number;
  mealTemplates: MealTemplate[];
  selectedFridgeItems: string[];
  setNutritionLog: React.Dispatch<React.SetStateAction<NutritionLog>>;
  onClose: () => void;
  hapticsEnabled: boolean;
  showToast: (msg: string, ms?: number) => void;
}

export const MacroFinisherCard: React.FC<MacroFinisherCardProps> = React.memo(({
  remainProt,
  remainKcal,
  mealTemplates,
  selectedFridgeItems,
  setNutritionLog,
  onClose,
  hapticsEnabled,
  showToast,
}) => {
  const options = useMemo(
    () => suggestMacroFinishers(remainProt, remainKcal, mealTemplates, selectedFridgeItems),
    [remainProt, remainKcal, mealTemplates, selectedFridgeItems]
  );

  return (
    <div className="slate-card rounded-[20px] p-3.5 space-y-2.5 ic-collapse-in">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold luma-title font-mono tabular">
            Добить остаток: {remainProt} г белка · {remainKcal} ккал
          </div>
          <div className="text-[10.5px] luma-muted">
            Подобрано из твоих рецептов и чистых источников белка
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть"
          className="w-7 h-7 rounded-full luma-muted hover:text-[var(--ic-ink)] flex items-center justify-center shrink-0"
        >
          <CloseIcon className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="space-y-1.5">
        {options.map((opt) => (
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
                NativeiOSBridge.haptic('success', hapticsEnabled);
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
                onClose();
                showToast(`+${opt.p} г белка добавлено в рацион`, 2200);
              }}
              className="ic-press-sm luma-primary-btn px-2.5 py-1.5 rounded-lg text-[11px] font-semibold shrink-0 inline-flex items-center gap-1"
            >
              <PlusIcon className="w-3 h-3" />
              <span>В рацион</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
});
