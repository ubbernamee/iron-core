import React, { useEffect, useMemo, useState } from 'react';
import { EXERCISE_CATALOG } from '../data/exerciseCatalog';
import { NativeiOSBridge } from '../engine/iosBridge';
import { DraftNumberInput } from './DraftNumberInput';
import { roundToStep } from '../engine/math';
import {
  ExerciseConfig,
  ExerciseId,
  TrainingProgram,
  WorkoutDay,
  WorkoutItem,
  WorkoutWeek,
} from '../types';
import { ChevronDownIcon, PlusIcon, TrashIcon } from './Icons';
import { IOSPopoverSelect } from './IOSPopoverSelect';

const DuplicateIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.85"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

function getProgressionDelta(progression: 'none' | 'linear' | 'wave', wIdx: number): number {
  if (progression === 'linear') return wIdx * 2.5;
  if (progression === 'wave') {
    return wIdx % 2 === 0
      ? (wIdx / 2) * 2.5
      : Math.floor(wIdx / 2) * 2.5 + 5;
  }
  return 0;
}

interface ProgramStudioProps {
  exercises: ExerciseConfig[];
  hapticsEnabled: boolean;
  initialProgram?: TrainingProgram | null;
  onCancelEdit?: () => void;
  onCreateProgram: (program: TrainingProgram) => void;
}

interface DraftExercise {
  id: string;
  name: string;
  exId: ExerciseId | null;
  pct: number;
  sets: number;
  reps: number;
  note: string;
}

interface DraftDay {
  id: string;
  title: string;
  items: DraftExercise[];
}

type ProgressionMode = 'none' | 'linear' | 'wave';

const BASE_LINKS: { id: ExerciseId | ''; label: string }[] = [
  { id: '', label: 'Свой вес / без %' },
  { id: 'bench', label: 'От 1ПМ Жим' },
  { id: 'squat', label: 'От 1ПМ Присед' },
  { id: 'deadlift', label: 'От 1ПМ Становая' },
  { id: 'hip_thrust', label: 'От 1ПМ Мостик' },
];

export const ProgramStudio: React.FC<ProgramStudioProps> = React.memo(({
  exercises,
  hapticsEnabled,
  initialProgram = null,
  onCancelEdit,
  onCreateProgram,
}) => {
  const [title, setTitle] = useState('');
  const [badge, setBadge] = useState('');
  const [weeksCount, setWeeksCount] = useState<number>(4);
  const [progression, setProgression] = useState<ProgressionMode>('linear');
  const [days, setDays] = useState<DraftDay[]>([
    {
      id: 'd-1',
      title: 'День 1 · Верх',
      items: [
        {
          id: 'ex-1',
          name: 'Жим лёжа',
          exId: 'bench',
          pct: 75,
          sets: 4,
          reps: 6,
          note: '',
        },
      ],
    },
  ]);
  const [activeDayIdx, setActiveDayIdx] = useState<number>(0);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set(['ex-1']));
  const [pickerQuery, setPickerQuery] = useState<string>('');
  const [showPicker, setShowPicker] = useState<boolean>(false);

  useEffect(() => {
    if (!initialProgram) return;
    setTitle(initialProgram.title);
    setBadge(initialProgram.badge || 'Цикл');
    const wLen = Math.max(1, initialProgram.weeks.length);
    setWeeksCount(wLen >= 8 ? 8 : wLen >= 6 ? 6 : wLen >= 4 ? 4 : 1);
    const firstWeekDays = initialProgram.weeks[0]?.days || [];
    if (firstWeekDays.length > 0) {
      setDays(
        firstWeekDays.map((d, dIdx) => ({
          id: `edit-d-${dIdx}-${Date.now()}`,
          title: d.title || d.day || `День ${dIdx + 1}`,
          items: d.items.map((it, iIdx) => ({
            id: `edit-ex-${dIdx}-${iIdx}-${Date.now()}`,
            name: it.name,
            exId: it.exId,
            pct: it.blocks[0]?.pct || 0,
            sets: it.blocks[0]?.sets || 4,
            reps: it.blocks[0]?.reps || 6,
            note: it.note || '',
          })),
        }))
      );
      setExpandedIds(new Set());
      setActiveDayIdx(0);
    }
  }, [initialProgram]);

  const safeDayIdx = Math.min(activeDayIdx, Math.max(0, days.length - 1));
  const currentDay = days[safeDayIdx];

  const oneRmMap = useMemo(() => {
    const m: Record<string, ExerciseConfig> = {};
    exercises.forEach((e) => {
      m[e.id] = e;
    });
    return m;
  }, [exercises]);

  const catalogMatches = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return EXERCISE_CATALOG.slice(0, 12);
    return EXERCISE_CATALOG.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.aliases.some((a) => a.toLowerCase().includes(q))
    ).slice(0, 12);
  }, [pickerQuery]);

  const addDay = () => {
    NativeiOSBridge.haptic('light', hapticsEnabled);
    const nextNum = days.length + 1;
    setDays((prev) => [
      ...prev,
      { id: `d-${Date.now()}`, title: `День ${nextNum}`, items: [] },
    ]);
    setActiveDayIdx(days.length);
  };

  const duplicateDay = (idx: number) => {
    const src = days[idx];
    if (!src) return;
    NativeiOSBridge.haptic('light', hapticsEnabled);
    const stamp = Date.now();
    const copy: DraftDay = {
      id: `d-${stamp}-${Math.random().toString(36).slice(2, 5)}`,
      title: `${src.title} (копия)`,
      items: src.items.map((it, iIdx) => ({
        ...it,
        id: `ex-${stamp}-${iIdx}-${Math.random().toString(36).slice(2, 5)}`,
      })),
    };
    const nextIdx = idx + 1;
    setDays((prev) => [...prev.slice(0, nextIdx), copy, ...prev.slice(nextIdx)]);
    setActiveDayIdx(nextIdx);
  };

  const removeDay = (idx: number) => {
    if (days.length <= 1) return;
    NativeiOSBridge.haptic('light', hapticsEnabled);
    setDays((prev) => prev.filter((_, i) => i !== idx));
    setActiveDayIdx(Math.max(0, idx - 1));
  };

  const toggleItemExpanded = (itemId: string) => {
    NativeiOSBridge.haptic('light', hapticsEnabled);
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  };

  const duplicateItem = (itemId: string) => {
    const srcIdx = currentDay?.items.findIndex((it) => it.id === itemId) ?? -1;
    if (!currentDay || srcIdx < 0) return;
    NativeiOSBridge.haptic('light', hapticsEnabled);
    const src = currentDay.items[srcIdx];
    const newId = `ex-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const copy: DraftExercise = { ...src, id: newId };
    setDays((prev) =>
      prev.map((d, i) =>
        i === safeDayIdx
          ? {
              ...d,
              items: [...d.items.slice(0, srcIdx + 1), copy, ...d.items.slice(srcIdx + 1)],
            }
          : d
      )
    );
    setExpandedIds((prev) => {
      const next = new Set(prev);
      next.add(newId);
      return next;
    });
  };

  const addExerciseToDay = (name: string, inferredBase: ExerciseId | null = null) => {
    NativeiOSBridge.haptic('light', hapticsEnabled);
    const low = name.toLowerCase();
    const exId: ExerciseId | null =
      inferredBase ||
      (low.includes('жим') && !low.includes('ног')
        ? 'bench'
        : low.includes('присед')
        ? 'squat'
        : low.includes('станов') || low.includes('тяга')
        ? 'deadlift'
        : null);

    const newItem: DraftExercise = {
      id: `ex-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name,
      exId,
      pct: exId ? 75 : 0,
      sets: 4,
      reps: exId ? 6 : 10,
      note: '',
    };
    setDays((prev) =>
      prev.map((d, i) => (i === safeDayIdx ? { ...d, items: [...d.items, newItem] } : d))
    );
    setExpandedIds((prev) => {
      const next = new Set(prev);
      next.add(newItem.id);
      return next;
    });
    setPickerQuery('');
    setShowPicker(false);
  };

  const updateItem = (itemId: string, patch: Partial<DraftExercise>) => {
    setDays((prev) =>
      prev.map((d, i) =>
        i === safeDayIdx
          ? {
              ...d,
              items: d.items.map((it) => (it.id === itemId ? { ...it, ...patch } : it)),
            }
          : d
      )
    );
  };

  const removeItem = (itemId: string) => {
    NativeiOSBridge.haptic('light', hapticsEnabled);
    setDays((prev) =>
      prev.map((d, i) =>
        i === safeDayIdx ? { ...d, items: d.items.filter((it) => it.id !== itemId) } : d
      )
    );
  };

  const totalExercises = days.reduce((s, d) => s + d.items.length, 0);

  const handleBuildProgram = () => {
    if (totalExercises === 0) return;
    NativeiOSBridge.haptic('success', hapticsEnabled);

    const builtWeeks: WorkoutWeek[] = Array.from({ length: weeksCount }, (_, wIdx) => {
      const weekNum = wIdx + 1;
      const pctDelta = getProgressionDelta(progression, wIdx);

      const builtDays: WorkoutDay[] = days.map((d, dIdx) => {
        const items: WorkoutItem[] = d.items.map((it) => ({
          name: it.name,
          exId: it.exId,
          isBase: Boolean(it.exId),
          note: it.note,
          blocks: [
            {
              pct: it.exId ? Math.min(100, Math.round((it.pct + pctDelta) * 2) / 2) : 0,
              reps: it.reps,
              sets: it.sets,
            },
          ],
        }));
        return {
          day: `День ${dIdx + 1}`,
          title: d.title.trim() || `День ${dIdx + 1}`,
          items,
        };
      });

      return {
        week: weekNum,
        title: `Неделя ${weekNum}`,
        days: builtDays,
      };
    });

    const prog: TrainingProgram = {
      id: initialProgram && !initialProgram.isBuiltIn ? initialProgram.id : `studio-${Date.now()}`,
      title: title.trim() || `Мой цикл (${days.length} дн.)`,
      badge: badge.trim() || 'Свой цикл',
      description: `${weeksCount} нед. · ${days.length} дн./нед. · Создано в конструкторе`,
      isBuiltIn: false,
      weeks: builtWeeks,
    };

    onCreateProgram(prog);
  };

  const progressionPreview = useMemo(() => {
    const baseItem = currentDay?.items.find((it) => it.exId && it.pct > 0)
      || days.flatMap((d) => d.items).find((it) => it.exId && it.pct > 0);
    const basePct = baseItem?.pct || 75;
    const fmt = (p: number) => `${Math.min(100, Math.round(p * 2) / 2)}%`;
    if (weeksCount <= 1 || progression === 'none') {
      return `Без повышения: ${fmt(basePct)} на всех неделях`;
    }
    if (progression === 'wave' && weeksCount >= 3) {
      const w1 = fmt(basePct + getProgressionDelta(progression, 0));
      const w2 = fmt(basePct + getProgressionDelta(progression, 1));
      const wLast = fmt(basePct + getProgressionDelta(progression, weeksCount - 1));
      return `Нед 1: ${w1} → Нед 2: ${w2} → Нед ${weeksCount}: ${wLast}`;
    }
    const w1 = fmt(basePct + getProgressionDelta(progression, 0));
    const wLast = fmt(basePct + getProgressionDelta(progression, weeksCount - 1));
    return `Нед 1: ${w1} → Нед ${weeksCount}: ${wLast}`;
  }, [currentDay, days, weeksCount, progression]);

  return (
    <div className="space-y-3.5 mt-2">
      {initialProgram && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--ic-accent-soft)] border border-[var(--ic-accent-border)] text-[11px]">
          <span className="luma-title font-medium truncate">
            {initialProgram.isBuiltIn ? `Копия: ${initialProgram.title}` : `Редактирование: ${initialProgram.title}`}
          </span>
          {onCancelEdit && (
            <button
              type="button"
              onClick={onCancelEdit}
              className="luma-muted hover:opacity-100 underline shrink-0"
            >
              Отмена
            </button>
          )}
        </div>
      )}
      {/* Program Title & Meta */}
      <div className="grid grid-cols-3 gap-2">
        <div className="col-span-2">
          <label className="text-[10px] uppercase tracking-wider luma-muted block mb-1">
            Название
          </label>
          <input
            type="text"
            placeholder="Например: Сила 4 нед."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full min-h-[44px] slate-well rounded-xl px-3 py-2 text-[16px] font-medium luma-title placeholder:opacity-50 focus:outline-none focus:ring-1 focus:ring-[var(--ic-accent-border)]"
          />
        </div>
        <div>
          <label className="text-[10px] uppercase tracking-wider luma-muted block mb-1">
            Короткий тег для иконки
          </label>
          <input
            type="text"
            maxLength={8}
            placeholder="5×5"
            value={badge}
            onChange={(e) => setBadge(e.target.value)}
            className="w-full min-h-[44px] slate-well rounded-xl px-3 py-2 font-mono text-[16px] luma-title placeholder:opacity-50 focus:outline-none focus:ring-1 focus:ring-[var(--ic-accent-border)]"
          />
        </div>
      </div>

      {/* Weeks & Progression Selector */}
      <div className="slate-well rounded-2xl divide-y divide-[var(--ic-divider)] overflow-hidden">
        <div className="p-3 flex items-center justify-between gap-2">
          <span className="text-[11px] luma-muted">Длительность</span>
          <div className="flex items-center gap-1">
            {[1, 4, 6, 8].map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', hapticsEnabled);
                  setWeeksCount(w);
                }}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg font-mono tabular text-[11px] font-semibold transition-colors ${
                  weeksCount === w
                    ? 'bg-[var(--ic-accent-soft)] border border-[var(--ic-accent-border)] text-[var(--ic-ink)]'
                    : 'bg-[var(--ic-card-bg)] luma-muted border border-transparent'
                }`}
              >
                {w} нед
              </button>
            ))}
          </div>
        </div>

        <div className="p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] luma-muted">Прогрессия</span>
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'linear', label: '+2.5%/нед' },
                  { id: 'wave', label: 'Волна' },
                  { id: 'none', label: 'Ровно' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', hapticsEnabled);
                    setProgression(p.id);
                  }}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                    progression === p.id
                      ? 'bg-[var(--ic-accent-soft)] border border-[var(--ic-accent-border)] text-[var(--ic-ink)]'
                      : 'bg-[var(--ic-card-bg)] luma-muted border border-transparent'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <div className="text-[11px] font-mono tabular luma-muted">
            {progressionPreview}
          </div>
        </div>
      </div>

      {/* Day Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {days.map((d, idx) => {
          const active = idx === safeDayIdx;
          return (
            <button
              key={d.id}
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('light', hapticsEnabled);
                setActiveDayIdx(idx);
              }}
              className={`shrink-0 min-h-[38px] px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                active
                  ? 'bg-[var(--ic-accent-soft)] border border-[var(--ic-accent-border)] text-[var(--ic-ink)] font-semibold'
                  : 'bg-[var(--ic-card-bg)] border border-transparent luma-muted'
              }`}
            >
              День {idx + 1} <span className="font-mono tabular opacity-75">({d.items.length})</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={addDay}
          className="shrink-0 min-h-[38px] px-3 py-1.5 rounded-full bg-[var(--ic-card-bg)] text-xs font-medium luma-title inline-flex items-center gap-1 active:scale-95 transition-transform"
        >
          <PlusIcon className="w-3 h-3" />
          <span>День</span>
        </button>
      </div>

      {/* Active Day Editor */}
      {currentDay && (
        <div className="slate-well rounded-2xl p-3 space-y-2.5">
          <div className="flex items-center gap-2 border-b border-[var(--ic-divider)] pb-2">
            <input
              type="text"
              value={currentDay.title}
              onChange={(e) =>
                setDays((prev) =>
                  prev.map((d, i) => (i === safeDayIdx ? { ...d, title: e.target.value } : d))
                )
              }
              className="flex-1 min-w-0 bg-transparent text-[16px] font-semibold luma-title focus:outline-none"
              placeholder="Название дня..."
            />
            <button
              type="button"
              onClick={() => duplicateDay(safeDayIdx)}
              className="min-w-[38px] min-h-[38px] rounded-xl bg-[var(--ic-card-bg)] luma-muted hover:text-[var(--ic-ink)] flex items-center justify-center shrink-0 active:scale-90 transition-transform"
              title="Дублировать день"
              aria-label="Дублировать день"
            >
              <DuplicateIcon className="w-3.5 h-3.5" />
            </button>
            {days.length > 1 && (
              <button
                type="button"
                onClick={() => removeDay(safeDayIdx)}
                className="min-w-[38px] min-h-[38px] rounded-xl bg-[var(--ic-card-bg)] luma-muted hover:text-[var(--ic-status-danger-ink)] flex items-center justify-center shrink-0 active:scale-90 transition-transform"
                title="Удалить день"
                aria-label="Удалить день"
              >
                <TrashIcon className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Collapsible Exercise List */}
          <div className="rounded-xl bg-[var(--ic-card-bg)] divide-y divide-[var(--ic-divider)] overflow-hidden">
            {currentDay.items.map((it) => {
              const cfg = it.exId ? oneRmMap[it.exId] : null;
              const estKg =
                cfg && it.pct > 0
                  ? roundToStep((cfg.oneRepMax * it.pct) / 100, cfg.step || 2.5, cfg.barbellWeight || 20)
                  : null;
              const isExpanded = expandedIds.has(it.id);
              const summaryParts = [
                `${it.sets}×${it.reps}`,
                it.exId && it.pct > 0 ? `${it.pct}%` : null,
                estKg !== null ? `${estKg} кг` : null,
              ].filter(Boolean);

              return (
                <div key={it.id} className="px-3 py-2">
                  {/* Compact Header Row */}
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => toggleItemExpanded(it.id)}
                      aria-expanded={isExpanded}
                      className="flex-1 min-w-0 min-h-[40px] flex items-center justify-between gap-2 text-left"
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold luma-title truncate">{it.name}</div>
                        <div className="text-[11px] font-mono tabular luma-muted mt-0.5 truncate">
                          {summaryParts.join(' · ')}
                        </div>
                      </div>
                      <ChevronDownIcon
                        className={`w-4 h-4 luma-muted shrink-0 transition-transform ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => duplicateItem(it.id)}
                        title="Дублировать упражнение"
                        aria-label={`Дублировать ${it.name}`}
                        className="min-w-[36px] min-h-[36px] rounded-lg luma-muted hover:text-[var(--ic-ink)] flex items-center justify-center active:scale-90 transition-transform"
                      >
                        <DuplicateIcon className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(it.id)}
                        title="Удалить упражнение"
                        aria-label={`Удалить ${it.name}`}
                        className="min-w-[36px] min-h-[36px] rounded-lg luma-muted hover:text-[var(--ic-status-danger-ink)] flex items-center justify-center active:scale-90 transition-transform"
                      >
                        <TrashIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Expanded Editor */}
                  {isExpanded && (
                    <div className="pt-2.5 pb-1 space-y-2.5 border-t border-[var(--ic-divider)] mt-1.5">
                      <IOSPopoverSelect
                        value={it.exId || ''}
                        onChange={(nextVal) => {
                          const val = (nextVal || null) as ExerciseId | null;
                          updateItem(it.id, { exId: val, pct: val ? it.pct || 75 : 0 });
                        }}
                        options={BASE_LINKS.map((b) => ({ value: b.id, label: b.label }))}
                        hapticsEnabled={hapticsEnabled}
                        menuMinWidth={170}
                        ariaLabel="Привязка к 1ПМ"
                        className="w-full min-h-[40px] rounded-xl bg-[var(--ic-well-bg)] px-3 py-2 text-[12px] font-medium luma-title"
                      />

                      <div className="grid grid-cols-2 gap-2">
                        {/* Sets stepper (no double border) */}
                        <div className="space-y-1">
                          <span className="text-[10px] uppercase tracking-wider luma-muted block">Подх</span>
                          <div className="flex items-center justify-between rounded-xl bg-[var(--ic-well-bg)] p-1">
                            <button
                              type="button"
                              aria-label="Меньше подходов"
                              onClick={() => {
                                NativeiOSBridge.haptic('light', hapticsEnabled);
                                updateItem(it.id, { sets: Math.max(1, it.sets - 1) });
                              }}
                              className="min-w-[36px] min-h-[36px] rounded-lg bg-[var(--ic-card-bg)] font-mono text-[15px] font-bold luma-title active:scale-90 transition-transform"
                            >
                              -
                            </button>
                            <DraftNumberInput
                              allowDecimal={false}
                              integer
                              min={1}
                              max={12}
                              fallback={it.sets}
                              aria-label="Подходы"
                              value={it.sets}
                              onCommit={(val) => updateItem(it.id, { sets: val })}
                              className="w-10 text-center bg-transparent font-mono text-[16px] font-bold luma-title focus:outline-none"
                            />
                            <button
                              type="button"
                              aria-label="Больше подходов"
                              onClick={() => {
                                NativeiOSBridge.haptic('light', hapticsEnabled);
                                updateItem(it.id, { sets: Math.min(12, it.sets + 1) });
                              }}
                              className="min-w-[36px] min-h-[36px] rounded-lg bg-[var(--ic-card-bg)] font-mono text-[15px] font-bold luma-title active:scale-90 transition-transform"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        {/* Reps stepper (no double border) */}
                        <div className="space-y-1">
                          <span className="text-[10px] uppercase tracking-wider luma-muted block">Повт</span>
                          <div className="flex items-center justify-between rounded-xl bg-[var(--ic-well-bg)] p-1">
                            <button
                              type="button"
                              aria-label="Меньше повторений"
                              onClick={() => {
                                NativeiOSBridge.haptic('light', hapticsEnabled);
                                updateItem(it.id, { reps: Math.max(1, it.reps - 1) });
                              }}
                              className="min-w-[36px] min-h-[36px] rounded-lg bg-[var(--ic-card-bg)] font-mono text-[15px] font-bold luma-title active:scale-90 transition-transform"
                            >
                              -
                            </button>
                            <DraftNumberInput
                              allowDecimal={false}
                              integer
                              min={1}
                              max={30}
                              fallback={it.reps}
                              aria-label="Повторения"
                              value={it.reps}
                              onCommit={(val) => updateItem(it.id, { reps: val })}
                              className="w-10 text-center bg-transparent font-mono text-[16px] font-bold luma-title focus:outline-none"
                            />
                            <button
                              type="button"
                              aria-label="Больше повторений"
                              onClick={() => {
                                NativeiOSBridge.haptic('light', hapticsEnabled);
                                updateItem(it.id, { reps: Math.min(30, it.reps + 1) });
                              }}
                              className="min-w-[36px] min-h-[36px] rounded-lg bg-[var(--ic-card-bg)] font-mono text-[15px] font-bold luma-title active:scale-90 transition-transform"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>

                      {it.exId && (
                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <span className="text-[10px] luma-muted shrink-0">% от 1ПМ</span>
                          <div className="flex items-center gap-1 flex-wrap justify-end">
                            {[65, 70, 75, 80, 85].map((pctVal) => (
                              <button
                                key={pctVal}
                                type="button"
                                onClick={() => {
                                  NativeiOSBridge.haptic('light', hapticsEnabled);
                                  updateItem(it.id, { pct: pctVal });
                                }}
                                className={`min-h-[32px] px-2 py-1 rounded-lg font-mono tabular text-[11px] font-semibold transition-colors ${
                                  it.pct === pctVal
                                    ? 'bg-[var(--ic-accent-soft)] border border-[var(--ic-accent-border)] text-[var(--ic-ink)]'
                                    : 'bg-[var(--ic-well-bg)] luma-muted border border-transparent'
                                }`}
                              >
                                {pctVal}%
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Add Exercise Picker */}
          {showPicker ? (
            <div className="space-y-2 pt-1">
              <div className="flex gap-1.5">
                <input
                  type="text"
                  autoFocus
                  placeholder="Найти или ввести своё упражнение..."
                  value={pickerQuery}
                  onChange={(e) => setPickerQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && pickerQuery.trim()) {
                      addExerciseToDay(pickerQuery.trim());
                    }
                  }}
                  className="flex-1 min-h-[44px] bg-[var(--ic-card-bg)] rounded-xl px-3 py-2 text-[16px] luma-title focus:outline-none focus:ring-1 focus:ring-[var(--ic-accent-border)]"
                />
                {pickerQuery.trim() && (
                  <button
                    type="button"
                    onClick={() => addExerciseToDay(pickerQuery.trim())}
                    className="luma-primary-btn min-w-[44px] min-h-[44px] px-3 rounded-xl text-[16px] font-semibold"
                  >
                    +
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto overscroll-contain">
                {catalogMatches.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => addExerciseToDay(cat.name)}
                    className="px-2.5 py-1.5 rounded-full bg-[var(--ic-card-bg)] text-[11px] luma-title hover:opacity-100 active:scale-95 transition-transform"
                  >
                    + {cat.name}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('light', hapticsEnabled);
                setShowPicker(true);
              }}
              className="w-full min-h-[44px] py-2 rounded-xl bg-[var(--ic-card-bg)] text-[12px] font-semibold luma-title inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform"
            >
              <PlusIcon className="w-3.5 h-3.5" />
              <span>Добавить упражнение</span>
            </button>
          )}
        </div>
      )}

      {/* Sticky Footer Create Button with smooth gradient */}
      <div
        className="sticky bottom-0 z-20 -mx-5 px-5 pt-6 pb-[max(0.75rem,env(safe-area-inset-bottom))] -mb-[max(1.75rem,calc(1.25rem+env(safe-area-inset-bottom)))] pointer-events-none"
        style={{ background: 'linear-gradient(to top, var(--ic-sheet-bg) 68%, transparent)' }}
      >
        <button
          type="button"
          disabled={totalExercises === 0}
          onClick={handleBuildProgram}
          className="pointer-events-auto luma-primary-btn w-full min-h-[48px] py-3.5 rounded-2xl text-[13px] font-semibold disabled:opacity-40 active:scale-[0.98] transition-transform shadow-lg"
        >
          {initialProgram && !initialProgram.isBuiltIn ? 'Сохранить изменения' : 'Создать программу'} ({weeksCount} нед · {days.length} дн · {totalExercises} упр)
        </button>
      </div>
    </div>
  );
});
