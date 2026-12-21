import React, { useEffect, useMemo, useRef, useState } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';
import { clampOnBlur, parseNumericDraft, sanitizeNumericDraft } from '../utils/numericInput';
import { formatTime } from '../engine/math';
import { playRestTimerAlert } from '../engine/timerAlert';
import { MealTemplate } from '../types';
import { CheckIcon, CloseIcon, PlusIcon, TrashIcon } from './Icons';

interface CookTimer {
  id: string;
  label: string;
  totalSec: number;
  remainingSec: number;
  running: boolean;
  done: boolean;
}

interface CookModeModalProps {
  recipe: MealTemplate | null;
  onClose: () => void;
  hapticsEnabled: boolean;
  soundEnabled: boolean;
  winterMode?: boolean;
  onLogRecipe?: (recipe: MealTemplate, scale: number) => void;
}

const QUICK_TIMERS: Array<{ label: string; min: number }> = [
  { label: 'Рис', min: 15 },
  { label: 'Курица', min: 12 },
  { label: 'Яйца', min: 7 },
  { label: 'Паста', min: 9 },
];

export const CookModeModal: React.FC<CookModeModalProps> = React.memo(({
  recipe,
  onClose,
  hapticsEnabled,
  soundEnabled,
  winterMode = false,
  onLogRecipe,
}) => {
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});
  const [checkedIngs, setCheckedIngs] = useState<Record<number, boolean>>({});
  const [timers, setTimers] = useState<CookTimer[]>([]);
  const [customMin, setCustomMin] = useState<string>('10');
  const [customLabel, setCustomLabel] = useState<string>('');
  const [wakeLocked, setWakeLocked] = useState<boolean>(false);
  const [portionScale, setPortionScale] = useState<number>(1);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  useEffect(() => {
    setCheckedSteps({});
    setCheckedIngs({});
    setPortionScale(1);
  }, [recipe?.id]);

  useEffect(() => {
    if (!recipe) return;
    let active = true;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    if (nav.wakeLock) {
      nav.wakeLock
        .request('screen')
        .then((sentinel) => {
          if (!active) {
            void sentinel.release();
            return;
          }
          wakeLockRef.current = sentinel;
          setWakeLocked(true);
        })
        .catch(() => {
          setWakeLocked(false);
        });
    }
    return () => {
      active = false;
      if (wakeLockRef.current) {
        void wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
      setWakeLocked(false);
    };
  }, [recipe]);

  useEffect(() => {
    if (!recipe) return;
    const hasRunning = timers.some((t) => t.running && t.remainingSec > 0);
    if (!hasRunning) return;

    const id = window.setInterval(() => {
      let justFinished = false;
      setTimers((prev) =>
        prev.map((t) => {
          if (!t.running || t.remainingSec <= 0) return t;
          const nextRem = t.remainingSec - 1;
          if (nextRem <= 0) {
            justFinished = true;
            return { ...t, remainingSec: 0, running: false, done: true };
          }
          return { ...t, remainingSec: nextRem };
        })
      );
      if (justFinished) {
        NativeiOSBridge.haptic('success', hapticsEnabled);
        if (soundEnabled) {
          playRestTimerAlert(true, winterMode);
        }
      }
    }, 1000);

    return () => window.clearInterval(id);
  }, [recipe, timers, hapticsEnabled, soundEnabled]);

  const ingredientsList = useMemo(() => {
    if (!recipe?.ingredients) return [];
    return recipe.ingredients
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }, [recipe?.ingredients]);

  const stepsList = useMemo(() => {
    if (!recipe?.steps) {
      return ['Подготовь ингредиенты и прогрей сковороду или духовку.', 'Доведи до готовности и подавай тёплым.'];
    }
    const parsed = recipe.steps
      .split(/\n+|(?<=\.)\s+(?=[А-ЯA-Z0-9])/)
      .map((s) => s.replace(/^\d+[.)]\s*/, '').trim())
      .filter((s) => s.length > 2);
    return parsed.length > 0 ? parsed : [recipe.steps];
  }, [recipe?.steps]);

  if (!recipe) return null;

  const addTimer = (label: string, minutes: number) => {
    const safeMin = Math.max(1, Math.min(180, Math.round(minutes)));
    NativeiOSBridge.haptic('light', hapticsEnabled);
    setTimers((prev) => [
      ...prev,
      {
        id: `cook-t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label: label.trim() || `Таймер ${safeMin}м`,
        totalSec: safeMin * 60,
        remainingSec: safeMin * 60,
        running: true,
        done: false,
      },
    ]);
  };

  return (
    <div
      style={{ backgroundColor: 'var(--ic-surface)' }}
      className="fixed inset-0 z-[116] flex flex-col pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]"
    >
      <div className="max-w-xl w-full mx-auto px-4 pb-3 flex items-center justify-between gap-3 border-b border-[var(--ic-card-border)]">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] ic-signal-text font-semibold">
              РЕЖИМ ГОТОВКИ
            </span>
            {wakeLocked && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-[9.5px] font-medium text-emerald-300">
                Экран не гаснет
              </span>
            )}
          </div>
          <h2 className="text-lg font-bold luma-title truncate mt-0.5">{recipe.name}</h2>
        </div>
        <button
          type="button"
          onClick={() => {
            NativeiOSBridge.haptic('light', hapticsEnabled);
            onClose();
          }}
          aria-label="Закрыть режим готовки"
          className="w-9 h-9 rounded-full luma-surface-pill flex items-center justify-center shrink-0 active:scale-90"
        >
          <CloseIcon className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 max-w-xl w-full mx-auto space-y-4">
        <div className="slate-card rounded-[20px] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold luma-title">Параллельные таймеры</div>
            <div className="flex items-center gap-1">
              {QUICK_TIMERS.map((qt) => (
                <button
                  key={qt.label}
                  type="button"
                  onClick={() => addTimer(qt.label, qt.min)}
                  className="px-2 py-1 rounded-full luma-surface-tile text-[10.5px] font-medium luma-title active:scale-95"
                >
                  +{qt.label} {qt.min}м
                </button>
              ))}
            </div>
          </div>

          {timers.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {timers.map((tm) => (
                <div
                  key={tm.id}
                  className={`rounded-2xl p-3 flex items-center justify-between gap-2 border ${
                    tm.done
                      ? 'bg-emerald-500/15 border-emerald-400/40'
                      : 'slate-well border-[var(--ic-card-border)]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold luma-title truncate">{tm.label}</div>
                    <div className="font-mono tabular text-xl font-bold ic-signal-text mt-0.5">
                      {tm.done ? 'Готово!' : formatTime(tm.remainingSec)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!tm.done && (
                      <button
                        type="button"
                        onClick={() =>
                          setTimers((prev) =>
                            prev.map((x) => (x.id === tm.id ? { ...x, running: !x.running } : x))
                          )
                        }
                        className="px-2.5 py-1.5 rounded-xl luma-surface-pill text-[11px] font-semibold luma-title"
                      >
                        {tm.running ? 'Пауза' : 'Старт'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setTimers((prev) => prev.filter((x) => x.id !== tm.id))}
                      aria-label="Удалить таймер"
                      className="w-7 h-7 rounded-xl luma-surface-tile luma-muted flex items-center justify-center"
                    >
                      <TrashIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              placeholder="Название (напр. Соус)"
              className="flex-1 min-w-0 slate-well border border-[var(--ic-card-border)] rounded-xl px-3 py-2 text-xs luma-title focus:outline-none"
            />
            <input
              type="text"
              inputMode="decimal"
              value={customMin}
              onChange={(e) => setCustomMin(sanitizeNumericDraft(e.target.value, true))}
              onBlur={() => {
                if (customMin.trim()) {
                  setCustomMin(String(clampOnBlur(customMin, { min: 1, max: 180, fallback: 10 })));
                }
              }}
              className="w-16 slate-well border border-[var(--ic-card-border)] rounded-xl px-2.5 py-2 text-base font-mono tabular-nums text-center luma-title focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                const m = parseNumericDraft(customMin);
                if (m === null || m <= 0) return;
                const safeM = Math.max(1, Math.min(180, m));
                addTimer(customLabel || `Таймер ${safeM}м`, safeM);
                setCustomLabel('');
              }}
              className="luma-primary-btn h-9 px-3 rounded-xl text-xs font-semibold flex items-center gap-1 shrink-0 active:scale-95"
            >
              <PlusIcon className="w-3.5 h-3.5" />
              <span>Мин</span>
            </button>
          </div>
        </div>

        {ingredientsList.length > 0 && (
          <div className="slate-card rounded-[20px] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold luma-title">Ингредиенты</div>
              <div className="flex items-center gap-1">
                {[1, 2, 3].map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => {
                      NativeiOSBridge.haptic('light', hapticsEnabled);
                      setPortionScale(sc);
                    }}
                    className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold ${
                      portionScale === sc ? 'luma-primary-btn' : 'luma-surface-tile luma-muted'
                    }`}
                  >
                    ×{sc}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              {ingredientsList.map((ing, idx) => {
                const done = Boolean(checkedIngs[idx]);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      NativeiOSBridge.haptic('light', hapticsEnabled);
                      setCheckedIngs((prev) => ({ ...prev, [idx]: !done }));
                    }}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl flex items-center gap-3 transition-colors ${
                      done ? 'bg-white/[0.03] opacity-55 line-through' : 'slate-well'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                        done ? 'bg-emerald-500 border-emerald-400 text-black' : 'border-white/25'
                      }`}
                    >
                      {done && <CheckIcon className="w-3 h-3" />}
                    </span>
                    <span className="text-sm luma-title">
                      {ing}
                      {portionScale > 1 ? ` (×${portionScale})` : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="slate-card rounded-[20px] p-4 space-y-2.5">
          <div className="text-xs font-semibold luma-title">Пошаговое приготовление</div>
          <div className="space-y-2">
            {stepsList.map((step, idx) => {
              const done = Boolean(checkedSteps[idx]);
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', hapticsEnabled);
                    setCheckedSteps((prev) => ({ ...prev, [idx]: !done }));
                  }}
                  className={`w-full text-left p-3.5 rounded-2xl flex items-start gap-3 transition-colors ${
                    done ? 'bg-white/[0.03] opacity-55' : 'slate-well'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                      done ? 'bg-emerald-500 text-black' : 'luma-surface-pill luma-title'
                    }`}
                  >
                    {done ? <CheckIcon className="w-3.5 h-3.5" /> : idx + 1}
                  </span>
                  <span className={`text-[15px] leading-relaxed luma-title ${done ? 'line-through' : ''}`}>
                    {step}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {onLogRecipe && (
        <div className="max-w-xl w-full mx-auto px-4 pt-3 border-t border-[var(--ic-card-border)]">
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('success', hapticsEnabled);
              onLogRecipe(recipe, 1);
              onClose();
            }}
            className="luma-primary-btn w-full h-12 rounded-2xl text-sm font-semibold active:scale-[0.98]"
          >
            Готово · Добавить 1 порцию в дневник ({Math.round(recipe.kcal)} ккал)
          </button>
        </div>
      )}
    </div>
  );
});
