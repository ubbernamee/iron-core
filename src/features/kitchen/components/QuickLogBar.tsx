import React, { useRef } from 'react';
import { CameraIcon, PlusIcon, RotateCcwIcon } from '../../../components/Icons';
import { NativeiOSBridge } from '../../../engine/iosBridge';
import type { MealTemplate } from '../../../types';
import type { MealSlot } from '../../../utils/appHelpers';

const SLOT_CYCLE: MealSlot[] = ['Завтрак', 'Обед', 'Ужин', 'Перекус'];

export interface QuickLogBarProps {
  activeSlot: MealSlot;
  onChangeActiveSlot: (slot: MealSlot) => void;
  frequentMeals: MealTemplate[];
  yesterdaySlotEntries: MealTemplate[];
  remainProt: number;
  showProteinFinisher: boolean;
  onToggleProteinFinisher: () => void;
  onOpenQuickAdd: (slot?: MealSlot) => void;
  onOpenBarcode: () => void;
  onUploadFoodPhoto?: (file?: File) => Promise<void>;
  aiFoodLoading?: boolean;
  onLogMeal: (meal: MealTemplate, scale?: number, targetSlot?: MealSlot) => void;
  hapticsEnabled: boolean;
  showToast: (msg: string, ms?: number) => void;
}

export const QuickLogBar: React.FC<QuickLogBarProps> = React.memo(({
  activeSlot,
  onChangeActiveSlot,
  frequentMeals,
  yesterdaySlotEntries,
  remainProt,
  showProteinFinisher,
  onToggleProteinFinisher,
  onOpenQuickAdd,
  onOpenBarcode,
  onUploadFoodPhoto,
  aiFoodLoading = false,
  onLogMeal,
  hapticsEnabled,
  showToast,
}) => {
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const cycleSlot = () => {
    NativeiOSBridge.haptic('light', hapticsEnabled);
    const idx = SLOT_CYCLE.indexOf(activeSlot);
    onChangeActiveSlot(SLOT_CYCLE[(idx + 1) % SLOT_CYCLE.length]);
  };

  return (
    <div data-tour="kitchen-quicklog" className="space-y-2">
      {/* Row 1: Section Title + Fast Entry Actions */}
      <div className="flex items-center justify-between gap-2 px-1 flex-wrap">
        <h3 className="text-[15px] font-semibold tracking-[-0.015em] luma-title">Питание</h3>
        <div className="flex items-center gap-1.5 flex-wrap">
          {remainProt > 8 && (
            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('light', hapticsEnabled);
                onToggleProteinFinisher();
              }}
              className={`ic-tactile min-h-[34px] px-2.5 py-1.5 rounded-full text-[11px] font-semibold border ${
                showProteinFinisher
                  ? 'luma-primary-btn border-transparent'
                  : 'bg-[var(--ic-accent-soft)] border-[var(--ic-accent-border)] ic-signal-text'
              }`}
            >
              Добить белок <span className="font-mono tabular">({remainProt} г)</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              onOpenBarcode();
            }}
            className="ic-press-sm min-h-[34px] px-2.5 py-1.5 rounded-full luma-surface-tile text-[11px] font-medium luma-title"
          >
            Штрихкод
          </button>
          {onUploadFoodPhoto && (
            <>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void onUploadFoodPhoto(file);
                }}
              />
              <button
                type="button"
                disabled={aiFoodLoading}
                onClick={() => {
                  NativeiOSBridge.haptic('light', hapticsEnabled);
                  photoInputRef.current?.click();
                }}
                aria-label="Записать блюдо по фото"
                className="ic-press-sm min-h-[34px] px-2.5 py-1.5 rounded-full luma-surface-tile text-[11px] font-medium luma-title inline-flex items-center gap-1 disabled:opacity-50"
              >
                <CameraIcon className="w-3.5 h-3.5" />
                <span>{aiFoodLoading ? '…' : 'Фото'}</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              onOpenQuickAdd(activeSlot);
            }}
            className="ic-press-sm min-h-[34px] px-3 py-1.5 rounded-full luma-primary-btn text-[11px] font-semibold inline-flex items-center gap-1"
          >
            <PlusIcon className="w-3 h-3" />
            <span>Записать</span>
          </button>
        </div>
      </div>

      {/* Row 2: 1-Tap Frequent & Yesterday Strip for Active Slot */}
      {(frequentMeals.length > 0 || yesterdaySlotEntries.length > 0) && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 px-0.5">
          <button
            type="button"
            onClick={cycleSlot}
            title="Нажми, чтобы переключить приём пищи"
            className="ic-press-sm min-h-[34px] shrink-0 px-2.5 py-1.5 rounded-full slate-well border border-[var(--ic-card-border)] text-[10.5px] font-semibold ic-signal-text"
          >
            {activeSlot}
          </button>

          {yesterdaySlotEntries.length > 0 && (
            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('success', hapticsEnabled);
                yesterdaySlotEntries.forEach((ye) => onLogMeal(ye, 1, activeSlot));
                showToast(`Повторили вчерашний ${activeSlot.toLowerCase()}`, 1800);
              }}
              className="ic-press-sm min-h-[34px] shrink-0 px-2.5 py-1.5 rounded-full luma-surface-pill text-[10.5px] font-semibold luma-title inline-flex items-center gap-1"
            >
              <RotateCcwIcon className="w-3 h-3" />
              <span>Вчерашний</span>
            </button>
          )}

          {frequentMeals.map((fm) => (
            <button
              key={`ql-${activeSlot}-${fm.id}`}
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('medium', hapticsEnabled);
                onLogMeal(fm, 1, activeSlot);
              }}
              className="ic-press-sm min-h-[34px] shrink-0 px-2.5 py-1.5 rounded-full luma-surface-tile text-[10.5px] luma-title inline-flex items-center gap-1"
            >
              <PlusIcon className="w-2.5 h-2.5 luma-muted shrink-0" />
              <span className="max-w-[138px] truncate">{fm.name}</span>
              <span className="font-mono tabular text-[10px] luma-muted">{fm.kcal}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
});
