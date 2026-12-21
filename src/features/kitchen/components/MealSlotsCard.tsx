import React from 'react';
import { PlusIcon, RotateCcwIcon, TrashIcon } from '../../../components/Icons';
import { NativeiOSBridge } from '../../../engine/iosBridge';
import type { MealTemplate, NutritionDayRecord } from '../../../types';
import { getMealSlot, type MealSlot } from '../../../utils/appHelpers';

const MEAL_SLOT_SHARE: Record<MealSlot, number> = {
  Завтрак: 0.25,
  Обед: 0.35,
  Ужин: 0.28,
  Перекус: 0.12,
};

export const MealSlotGlyph: React.FC<{ slot: MealSlot; className?: string }> = ({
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

export interface MealSlotsCardProps {
  groupedEntries: Record<MealSlot, { item: MealTemplate; origIdx: number }[]>;
  targetKcal: number;
  expandedSlot: MealSlot | null;
  setExpandedSlot: React.Dispatch<React.SetStateAction<MealSlot | null>>;
  prevNutritionDay: NutritionDayRecord | null;
  frequentBySlot: Record<MealSlot, MealTemplate[]>;
  remainProt: number;
  showProteinFinisher: boolean;
  onToggleProteinFinisher: () => void;
  onOpenBarcode: () => void;
  onOpenQuickAdd?: (slot?: MealSlot) => void;
  onOpenLegacyQuickAdd: () => void;
  onLogMeal: (meal: MealTemplate, scale?: number) => void;
  onRemoveEntry: (origIdx: number) => void;
  hapticsEnabled: boolean;
  showToast: (msg: string, ms?: number) => void;
  finisherSlot?: React.ReactNode;
}

const SLOTS: MealSlot[] = ['Завтрак', 'Обед', 'Ужин', 'Перекус'];

export const MealSlotsCard: React.FC<MealSlotsCardProps> = React.memo(({
  groupedEntries,
  targetKcal,
  expandedSlot,
  setExpandedSlot,
  prevNutritionDay,
  frequentBySlot,
  remainProt,
  showProteinFinisher,
  onToggleProteinFinisher,
  onOpenBarcode,
  onOpenQuickAdd,
  onOpenLegacyQuickAdd,
  onLogMeal,
  onRemoveEntry,
  hapticsEnabled,
  showToast,
  finisherSlot,
}) => {
  const openQuickAdd = (slot?: MealSlot) => {
    NativeiOSBridge.haptic('light', hapticsEnabled);
    if (onOpenQuickAdd) {
      onOpenQuickAdd(slot);
    } else {
      onOpenLegacyQuickAdd();
    }
  };

  return (
    <div className="space-y-2.5">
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
              NativeiOSBridge.haptic('light', hapticsEnabled);
              onOpenBarcode();
            }}
            className="ic-press-sm px-2.5 py-1 rounded-full luma-surface-tile text-[11px] font-medium luma-title"
          >
            Штрихкод
          </button>
          <button
            type="button"
            onClick={() => openQuickAdd()}
            className="ic-press-sm px-2.5 py-1 rounded-full luma-surface-pill text-[11px] font-semibold luma-title inline-flex items-center gap-1"
          >
            <PlusIcon className="w-3 h-3" />
            <span>Записать</span>
          </button>
        </div>
      </div>

      {finisherSlot}

      <div className="slate-card rounded-[20px] divide-y divide-[var(--ic-divider)] overflow-hidden">
        {SLOTS.map((slot) => {
          const rows = groupedEntries[slot];
          const slotKcal = rows.reduce((s, r) => s + r.item.kcal, 0);
          const slotP = Math.round(rows.reduce((s, r) => s + r.item.p, 0));
          const slotF = Math.round(rows.reduce((s, r) => s + r.item.f, 0));
          const slotC = Math.round(rows.reduce((s, r) => s + r.item.c, 0));
          const slotTarget = Math.round(targetKcal * MEAL_SLOT_SHARE[slot]);
          const slotRatio = Math.min(1, slotKcal / Math.max(1, slotTarget));
          const miniR = 18;
          const miniC = 2 * Math.PI * miniR;
          const isExpanded = expandedSlot === slot;
          const previewText = rows.length > 0 ? rows.map((r) => r.item.name).join(', ') : null;
          const hasYesterdaySlot = Boolean(
            prevNutritionDay && prevNutritionDay.entries.some((e) => getMealSlot(e.category) === slot)
          );

          return (
            <div key={slot}>
              <div
                role="button"
                tabIndex={0}
                aria-expanded={isExpanded}
                onClick={() => {
                  NativeiOSBridge.haptic('light', hapticsEnabled);
                  setExpandedSlot(isExpanded ? null : slot);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    NativeiOSBridge.haptic('light', hapticsEnabled);
                    setExpandedSlot(isExpanded ? null : slot);
                  }
                }}
                className="px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-[var(--ic-pill-hover)] transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="relative w-10 h-10 shrink-0 flex items-center justify-center">
                    <svg className="w-10 h-10 -rotate-90" viewBox="0 0 42 42" aria-hidden="true">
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
                    {slotKcal > 0 && (
                      <div className="font-mono tabular text-[10.5px] luma-muted mt-0.5">
                        Б {slotP} · Ж {slotF} · У {slotC}
                      </div>
                    )}
                    {previewText && (
                      <div className="text-xs luma-muted truncate mt-0.5">{previewText}</div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openQuickAdd(slot);
                  }}
                  aria-label={`Добавить в ${slot}`}
                  className="ic-press-sm min-w-[36px] min-h-[36px] w-9 h-9 rounded-full luma-surface-pill flex items-center justify-center shrink-0"
                >
                  <PlusIcon className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className={`ic-accordion !mt-0 ${isExpanded ? 'is-open' : ''}`} aria-hidden={!isExpanded}>
                <div className="ic-accordion-inner">
                  <div className="px-4 pb-3 pt-2 space-y-2 bg-[var(--ic-well-bg)]">
                    {/* Zero-Friction Slot Controls: Repeat Yesterday + Top 3 Frequent */}
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                      {hasYesterdaySlot && prevNutritionDay && (
                        <button
                          type="button"
                          onClick={() => {
                            const yEntries = prevNutritionDay.entries.filter(
                              (e) => getMealSlot(e.category) === slot
                            );
                            NativeiOSBridge.haptic('success', hapticsEnabled);
                            yEntries.forEach((ye) => onLogMeal(ye, 1));
                            showToast(`Повторили вчерашний ${slot.toLowerCase()}`, 1800);
                          }}
                          className="ic-press-sm shrink-0 px-2.5 py-1.5 rounded-full luma-surface-pill text-[10.5px] font-semibold luma-title inline-flex items-center gap-1"
                        >
                          <RotateCcwIcon className="w-3 h-3" />
                          <span>Вчерашний</span>
                        </button>
                      )}
                      {frequentBySlot[slot].map((fm) => (
                        <button
                          key={`fq-${slot}-${fm.id}`}
                          type="button"
                          onClick={() => {
                            NativeiOSBridge.haptic('light', hapticsEnabled);
                            onLogMeal({ ...fm, category: slot }, 1);
                          }}
                          className="ic-press-sm shrink-0 px-2.5 py-1.5 rounded-full luma-surface-tile text-[10.5px] luma-title inline-flex items-center gap-1"
                        >
                          <PlusIcon className="w-2.5 h-2.5 luma-muted shrink-0" />
                          <span>{fm.name.slice(0, 20)}</span>
                        </button>
                      ))}
                    </div>

                    {rows.length === 0 ? (
                      <div className="text-[11px] luma-muted py-1">
                        Пока пусто — выбери быстрый вариант выше или нажми «+»
                      </div>
                    ) : (
                      rows.map(({ item, origIdx }) => (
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
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="font-mono tabular font-medium luma-title mr-0.5">
                              {item.kcal} ккал
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                NativeiOSBridge.haptic('light', hapticsEnabled);
                                onLogMeal({ ...item, category: slot }, 1);
                                showToast(`Повторили: ${item.name}`, 1800);
                              }}
                              aria-label={`Повторить ${item.name}`}
                              className="w-7 h-7 rounded-full hover:bg-[var(--ic-pill-hover)] luma-muted flex items-center justify-center"
                            >
                              <PlusIcon className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveEntry(origIdx)}
                              aria-label={`Удалить ${item.name}`}
                              className="w-7 h-7 rounded-full hover:bg-[var(--ic-pill-hover)] luma-muted flex items-center justify-center"
                            >
                              <TrashIcon className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});
