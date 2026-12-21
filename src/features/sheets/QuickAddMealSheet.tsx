import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet';
import { CameraIcon, CheckIcon, CloseIcon, PlusIcon, SearchIcon } from '../../components/Icons';
import { NativeiOSBridge } from '../../engine/iosBridge';
import type { MealTemplate, NutritionDayRecord } from '../../types';
import { QUICK_SNACK_PRESETS, type MealSlot } from '../../utils/appHelpers';
import { calcMacrosKcal } from '../../utils/kitchenEngine';
import { parseNumericDraft, sanitizeNumericDraft } from '../../utils/numericInput';

const SLOTS: MealSlot[] = ['Завтрак', 'Обед', 'Ужин', 'Перекус'];
const SCALES = [0.5, 1, 1.5] as const;

export interface CustomQuickMealPayload {
  name: string;
  kcal: number;
  p: number;
  f: number;
  c: number;
  slot: MealSlot;
}

export interface QuickAddMealSheetProps {
  isOpen: boolean;
  onClose: () => void;
  initialSlot: MealSlot;
  mealTemplates: MealTemplate[];
  nutritionDays: NutritionDayRecord[];
  onLogMeal: (meal: MealTemplate, scale?: number, targetSlot?: MealSlot) => void;
  onAddCustomMeal: (payload: CustomQuickMealPayload) => void;
  hapticsEnabled: boolean;
  onOpenBarcode?: () => void;
  onUploadFoodPhoto?: (file?: File) => Promise<void>;
  aiFoodLoading?: boolean;
}

export const QuickAddMealSheet: React.FC<QuickAddMealSheetProps> = React.memo(({
  isOpen,
  onClose,
  initialSlot,
  mealTemplates,
  nutritionDays,
  onLogMeal,
  onAddCustomMeal,
  hapticsEnabled,
  onOpenBarcode,
  onUploadFoodPhoto,
  aiFoodLoading = false,
}) => {
  const [slot, setSlot] = useState<MealSlot>(initialSlot);
  const [mode, setMode] = useState<'quick' | 'custom'>('quick');
  const [search, setSearch] = useState('');
  const [scale, setScale] = useState<number>(1);
  const [name, setName] = useState('');
  const [kcalInput, setKcalInput] = useState('');
  const [pInput, setPInput] = useState('');
  const [fInput, setFInput] = useState('');
  const [cInput, setCInput] = useState('');
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSlot(initialSlot);
      setMode('quick');
      setSearch('');
      setScale(1);
      setName('');
      setKcalInput('');
      setPInput('');
      setFInput('');
      setCInput('');
    }
  }, [isOpen, initialSlot]);

  const slotIdx = Math.max(0, SLOTS.indexOf(slot));

  const recentAndCatalog = useMemo(() => {
    const seen = new Set<string>();
    const combined: (MealTemplate & { isRecent?: boolean })[] = [];

    for (let i = nutritionDays.length - 1; i >= 0; i--) {
      const entries = nutritionDays[i]?.entries || [];
      for (let j = entries.length - 1; j >= 0; j--) {
        const e = entries[j];
        const key = e.name.trim().toLowerCase();
        if (!key || seen.has(key)) continue;
        seen.add(key);
        combined.push({ ...e, isRecent: true });
      }
    }

    for (const tpl of mealTemplates) {
      const key = tpl.name.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      combined.push(tpl);
    }

    return combined;
  }, [nutritionDays, mealTemplates]);

  const trimmedQuery = search.trim().toLowerCase();

  const matchingPresets = useMemo(() => {
    if (!trimmedQuery) return QUICK_SNACK_PRESETS;
    return QUICK_SNACK_PRESETS.filter((pr) => pr.name.toLowerCase().includes(trimmedQuery));
  }, [trimmedQuery]);

  const matchingItems = useMemo(() => {
    const list = trimmedQuery
      ? recentAndCatalog.filter(
          (m) =>
            m.name.toLowerCase().includes(trimmedQuery) ||
            (m.ingredients && m.ingredients.toLowerCase().includes(trimmedQuery))
        )
      : recentAndCatalog;
    return list.slice(0, 12);
  }, [recentAndCatalog, trimmedQuery]);

  const parsedP = parseNumericDraft(pInput) ?? 0;
  const parsedF = parseNumericDraft(fInput) ?? 0;
  const parsedC = parseNumericDraft(cInput) ?? 0;
  const parsedKcal = Math.round(parseNumericDraft(kcalInput) ?? 0);
  const autoKcal = calcMacrosKcal(parsedP, parsedF, parsedC);
  const effectiveKcal = parsedKcal > 0 ? parsedKcal : autoKcal;

  const handleSubmitCustom = () => {
    const cleanName = name.trim();
    if (!cleanName || effectiveKcal <= 0) return;
    onAddCustomMeal({
      name: cleanName,
      kcal: effectiveKcal,
      p: Math.round(Math.max(0, parsedP)),
      f: Math.round(Math.max(0, parsedF)),
      c: Math.round(Math.max(0, parsedC)),
      slot,
    });
    onClose();
  };

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Быстрая запись"
      subtitle="В 1–2 тапа: поиск по базе, частые или свой КБЖУ"
      hapticsEnabled={hapticsEnabled}
    >
      <div className="space-y-3.5 mt-1">
        {/* Slot Selector (GPU Segmented Thumb) */}
        <div className="slate-well relative grid grid-cols-4 p-0.5 rounded-full border border-[var(--ic-card-border)]">
          <div
            aria-hidden="true"
            style={{
              width: 'calc((100% - 4px) / 4)',
              transform: `translate3d(${slotIdx * 100}%, 0, 0)`,
            }}
            className="ic-segmented-thumb pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 rounded-full bg-[var(--ic-accent)]"
          />
          {SLOTS.map((sl) => {
            const active = slot === sl;
            return (
              <button
                key={sl}
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', hapticsEnabled);
                  setSlot(sl);
                }}
                className={`ic-press-sm relative z-10 min-w-0 px-1 py-1.5 rounded-full text-[11px] text-center truncate transition-colors ${
                  active ? 'text-[var(--ic-accent-fg)] font-semibold' : 'luma-muted font-medium hover:opacity-100'
                }`}
              >
                {sl}
              </button>
            );
          })}
        </div>

        {/* Mode Switch: Quick Pick vs Manual Macros */}
        <div className="flex items-center justify-between gap-2">
          <div className="ic-readiness-dial relative inline-grid grid-cols-2 p-0.5 rounded-full flex-1">
            <div
              aria-hidden="true"
              style={{
                width: 'calc((100% - 4px) / 2)',
                transform: `translate3d(${mode === 'custom' ? 100 : 0}%, 0, 0)`,
              }}
              className="ic-segmented-thumb pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 rounded-full bg-[var(--ic-accent)]"
            />
            {(
              [
                { id: 'quick', label: 'Быстрый выбор' },
                { id: 'custom', label: 'Свой КБЖУ' },
              ] as const
            ).map((tab) => {
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', hapticsEnabled);
                    setMode(tab.id);
                  }}
                  className={`ic-press-sm relative z-10 py-1.5 px-3 rounded-full text-[11px] text-center whitespace-nowrap transition-colors ${
                    active ? 'text-[var(--ic-accent-fg)] font-semibold' : 'luma-muted font-medium hover:opacity-100'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {onOpenBarcode && (
            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('light', hapticsEnabled);
                onClose();
                onOpenBarcode();
              }}
              className="ic-press-sm px-3 py-1.5 rounded-full luma-surface-tile text-[11px] font-semibold luma-title shrink-0"
            >
              Штрихкод
            </button>
          )}
        </div>

        {mode === 'quick' ? (
          <div className="space-y-3">
            {/* Search Field (16px to prevent iOS Safari auto-zoom) */}
            <div className="flex items-center gap-2 slate-well rounded-2xl px-3 h-11 border border-[var(--ic-card-border)]">
              <SearchIcon className="w-4 h-4 luma-muted shrink-0" />
              <input
                type="text"
                placeholder="Найти блюдо или перекус..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-transparent text-[16px] leading-snug luma-title placeholder:opacity-50 focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Очистить поиск"
                  className="w-6 h-6 rounded-full hover:bg-[var(--ic-pill-hover)] luma-muted flex items-center justify-center shrink-0"
                >
                  <CloseIcon className="w-3 h-3" />
                </button>
              )}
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
                      if (file) {
                        onClose();
                        void onUploadFoodPhoto(file);
                      }
                    }}
                  />
                  <button
                    type="button"
                    disabled={aiFoodLoading}
                    onClick={() => {
                      NativeiOSBridge.haptic('light', hapticsEnabled);
                      photoInputRef.current?.click();
                    }}
                    aria-label="Оценить по фото"
                    className="ic-press-sm h-7 px-2 rounded-lg luma-surface-tile text-[11px] font-medium inline-flex items-center gap-1 shrink-0"
                  >
                    <CameraIcon className="w-3.5 h-3.5" />
                    <span>{aiFoodLoading ? '…' : 'Фото'}</span>
                  </button>
                </>
              )}
            </div>

            {/* Portion Scale Selector */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] luma-muted">Порция</span>
              <div className="flex items-center gap-1.5">
                {SCALES.map((sc) => {
                  const active = scale === sc;
                  return (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => {
                        NativeiOSBridge.haptic('light', hapticsEnabled);
                        setScale(sc);
                      }}
                      className={`ic-press-sm px-2.5 py-1 rounded-full font-mono tabular text-[11px] font-semibold transition-colors ${
                        active ? 'luma-primary-btn' : 'luma-surface-tile luma-muted'
                      }`}
                    >
                      {sc}×
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Presets */}
            {matchingPresets.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider luma-muted px-0.5">
                  В 1 тап
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {matchingPresets.map((pr, idx) => (
                    <button
                      key={`pr-${idx}`}
                      type="button"
                      onClick={() => {
                        onAddCustomMeal({
                          name: scale === 1 ? pr.name : `${pr.name} (${scale}×)`,
                          kcal: Math.round(pr.kcal * scale),
                          p: Math.round(pr.p * scale),
                          f: Math.round(pr.f * scale),
                          c: Math.round(pr.c * scale),
                          slot,
                        });
                        onClose();
                      }}
                      className="ic-press-sm min-h-[34px] px-2.5 py-1.5 rounded-xl slate-well border border-[var(--ic-well-border)] text-[11px] font-semibold luma-title inline-flex items-center gap-1"
                    >
                      <PlusIcon className="w-3 h-3 ic-signal-text shrink-0" />
                      <span>{pr.name}</span>
                      <span className="font-mono tabular luma-muted">{Math.round(pr.kcal * scale)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Recent & Recipes Catalog */}
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-semibold uppercase tracking-wider luma-muted px-0.5">
                {trimmedQuery ? 'Совпадения в базе' : 'Недавние и рецепты'}
              </div>
              {matchingItems.length === 0 ? (
                <div className="slate-well rounded-2xl p-4 text-center space-y-2.5">
                  <div className="text-xs luma-muted">Ничего не нашлось в базе</div>
                  <button
                    type="button"
                    onClick={() => {
                      NativeiOSBridge.haptic('light', hapticsEnabled);
                      setName(search.trim());
                      setMode('custom');
                    }}
                    className="ic-press-sm luma-primary-btn px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <PlusIcon className="w-3.5 h-3.5" />
                    <span>Записать «{search.trim()}» вручную</span>
                  </button>
                </div>
              ) : (
                <div className="ic-grouped-section max-h-[260px] overflow-y-auto overscroll-contain">
                  {matchingItems.map((item) => {
                    const scaledKcal = Math.round(item.kcal * scale);
                    const scaledP = Math.round(item.p * scale);
                    const scaledF = Math.round(item.f * scale);
                    const scaledC = Math.round(item.c * scale);
                    return (
                      <button
                        key={`qa-${item.id}-${item.name}`}
                        type="button"
                        onClick={() => {
                          onLogMeal(item, scale, slot);
                          onClose();
                        }}
                        className="ic-grouped-row ic-tactile w-full text-left flex items-center justify-between gap-2.5 hover:bg-[var(--ic-pill-hover)]"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-xs font-semibold luma-title truncate">{item.name}</span>
                            {item.isRecent && (
                              <span className="shrink-0 px-1.5 py-0.5 rounded-full bg-[var(--ic-accent-soft)] text-[9px] font-semibold ic-signal-text">
                                Недавнее
                              </span>
                            )}
                          </div>
                          <div className="font-mono tabular text-[10.5px] luma-muted mt-0.5">
                            Б {scaledP} · Ж {scaledF} · У {scaledC}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono tabular text-xs font-semibold luma-title">
                            {scaledKcal} ккал
                          </span>
                          <span className="w-7 h-7 rounded-full luma-surface-pill flex items-center justify-center">
                            <PlusIcon className="w-3.5 h-3.5" />
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Manual Custom Macros Form (16px inputs, 100% --ic-* tokens) */
          <div className="space-y-3">
            <input
              type="text"
              placeholder="Название (напр. Банановые панкейки)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full slate-well rounded-xl px-3.5 py-2.5 text-[16px] leading-snug luma-title placeholder:opacity-50 focus:outline-none border border-[var(--ic-card-border)]"
            />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="slate-well rounded-xl px-3 py-2 border border-[var(--ic-card-border)]">
                <label className="text-[10.5px] luma-muted block">Ккал</label>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder={autoKcal > 0 ? String(autoKcal) : '250'}
                  value={kcalInput}
                  onChange={(e) => setKcalInput(sanitizeNumericDraft(e.target.value, false))}
                  className="w-full bg-transparent font-mono tabular-nums text-[16px] font-bold ic-signal-text focus:outline-none mt-0.5"
                />
              </div>
              <div className="slate-well rounded-xl px-3 py-2 border border-[var(--ic-card-border)]">
                <label className="text-[10.5px] luma-muted block">Белки (г)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="20"
                  value={pInput}
                  onChange={(e) => setPInput(sanitizeNumericDraft(e.target.value, true))}
                  className="w-full bg-transparent font-mono tabular-nums text-[16px] font-bold luma-title focus:outline-none mt-0.5"
                />
              </div>
              <div className="slate-well rounded-xl px-3 py-2 border border-[var(--ic-card-border)]">
                <label className="text-[10.5px] luma-muted block">Жиры (г)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="8"
                  value={fInput}
                  onChange={(e) => setFInput(sanitizeNumericDraft(e.target.value, true))}
                  className="w-full bg-transparent font-mono tabular-nums text-[16px] font-bold luma-title focus:outline-none mt-0.5"
                />
              </div>
              <div className="slate-well rounded-xl px-3 py-2 border border-[var(--ic-card-border)]">
                <label className="text-[10.5px] luma-muted block">Углев. (г)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="25"
                  value={cInput}
                  onChange={(e) => setCInput(sanitizeNumericDraft(e.target.value, true))}
                  className="w-full bg-transparent font-mono tabular-nums text-[16px] font-bold luma-title focus:outline-none mt-0.5"
                />
              </div>
            </div>

            {autoKcal > 0 && parsedKcal <= 0 && (
              <div className="text-[11px] luma-muted font-mono tabular px-0.5">
                Авторасчёт по БЖУ: <span className="luma-title font-semibold">{autoKcal} ккал</span>
              </div>
            )}

            <button
              type="button"
              disabled={!name.trim() || effectiveKcal <= 0}
              onClick={handleSubmitCustom}
              className="ic-tactile mt-1 w-full h-11 rounded-xl luma-primary-btn disabled:opacity-40 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <CheckIcon className="w-3.5 h-3.5" />
              <span>Добавить в {slot.toLowerCase()}</span>
            </button>
          </div>
        )}
      </div>
    </BottomSheet>
  );
});
