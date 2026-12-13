import React, { useEffect, useMemo, useState } from 'react';
import { EXERCISE_CATALOG } from '../data/exerciseCatalog';
import { NativeiOSBridge } from '../engine/iosBridge';
import { roundToStep } from '../engine/math';
import {
  ExerciseConfig,
  ExerciseId,
  TrainingProgram,
  WorkoutDay,
  WorkoutItem,
  WorkoutWeek,
} from '../types';
import { PlusIcon, TrashIcon } from './Icons';
import { IOSPopoverSelect } from './IOSPopoverSelect';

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
  const [badge, setBadge] = useState('Свой цикл');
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

  const removeDay = (idx: number) => {
    if (days.length <= 1) return;
    NativeiOSBridge.haptic('light', hapticsEnabled);
    setDays((prev) => prev.filter((_, i) => i !== idx));
    setActiveDayIdx(Math.max(0, idx - 1));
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
      const pctDelta =
        progression === 'linear'
          ? wIdx * 2.5
          : progression === 'wave'
          ? wIdx % 2 === 0
            ? (wIdx / 2) * 2.5
            : Math.floor(wIdx / 2) * 2.5 + 5
          : 0;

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

  return (
    <div className="space-y-3.5 mt-2">
      {initialProgram && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl luma-surface-tile text-[11px]">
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
        <input
          type="text"
          placeholder="Название цикла (напр. Сила 4 нед.)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="col-span-2 slate-well rounded-xl px-3 py-2 text-xs luma-title placeholder:opacity-50 focus:outline-none"
        />
        <input
          type="text"
          placeholder="Тег"
          value={badge}
          onChange={(e) => setBadge(e.target.value)}
          className="slate-well rounded-xl px-3 py-2 text-xs luma-title placeholder:opacity-50 focus:outline-none"
        />
      </div>

      {/* Weeks & Progression Selector */}
      <div className="slate-well rounded-2xl p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] luma-muted">Длительность цикла</span>
          <div className="flex items-center gap-1">
            {[1, 4, 6, 8].map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', hapticsEnabled);
                  setWeeksCount(w);
                }}
                className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-semibold transition-colors ${
                  weeksCount === w ? 'luma-primary-btn' : 'luma-surface-tile luma-muted'
                }`}
              >
                {w} нед.
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--ic-card-border)]">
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
                className={`px-2 py-1 rounded-lg text-[10px] font-semibold transition-colors ${
                  progression === p.id ? 'luma-primary-btn' : 'luma-surface-tile luma-muted'
                }`}
              >
                {p.label}
              </button>
            ))}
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
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                active ? 'luma-primary-btn font-semibold' : 'luma-surface-pill luma-muted'
              }`}
            >
              День {idx + 1} ({d.items.length})
            </button>
          );
        })}
        <button
          type="button"
          onClick={addDay}
          className="shrink-0 px-3 py-1.5 rounded-full luma-surface-tile text-xs font-medium inline-flex items-center gap-1 active:scale-95"
        >
          <PlusIcon className="w-3 h-3" />
          <span>День</span>
        </button>
      </div>

      {/* Active Day Editor */}
      {currentDay && (
        <div className="slate-well rounded-2xl p-3 space-y-2.5">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={currentDay.title}
              onChange={(e) =>
                setDays((prev) =>
                  prev.map((d, i) => (i === safeDayIdx ? { ...d, title: e.target.value } : d))
                )
              }
              className="flex-1 bg-transparent text-xs font-semibold luma-title focus:outline-none border-b border-[var(--ic-card-border)] pb-1"
              placeholder="Название дня..."
            />
            {days.length > 1 && (
              <button
                type="button"
                onClick={() => removeDay(safeDayIdx)}
                className="p-1.5 rounded-lg luma-muted hover:text-rose-400"
                title="Удалить день"
              >
                <TrashIcon className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Exercise List */}
          <div className="space-y-2">
            {currentDay.items.map((it) => {
              const cfg = it.exId ? oneRmMap[it.exId] : null;
              const estKg =
                cfg && it.pct > 0
                  ? roundToStep((cfg.oneRepMax * it.pct) / 100, cfg.step || 2.5, cfg.barbellWeight || 20)
                  : null;
              return (
                <div key={it.id} className="p-2.5 rounded-xl luma-surface-tile space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold luma-title truncate">{it.name}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      {estKg !== null && (
                        <span className="font-mono tabular text-[11px] font-bold ic-signal-text">
                          {estKg} кг
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => removeItem(it.id)}
                        className="luma-muted hover:text-rose-400"
                      >
                        <TrashIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5">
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
                      className="col-span-2 luma-surface-tile rounded-lg px-2.5 py-1.5 text-[11px] font-medium luma-title"
                    />
                    <div className="luma-surface-tile rounded-lg px-2 py-1 flex items-center justify-between">
                      <span className="text-[9px] luma-muted">Подх</span>
                      <input
                        type="number" inputMode="decimal"
                        min={1}
                        max={12}
                        value={it.sets}
                        onChange={(e) => updateItem(it.id, { sets: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                        className="w-8 text-right bg-transparent font-mono text-[11px] font-bold luma-title focus:outline-none"
                      />
                    </div>
                    <div className="luma-surface-tile rounded-lg px-2 py-1 flex items-center justify-between">
                      <span className="text-[9px] luma-muted">Повт</span>
                      <input
                        type="number" inputMode="decimal"
                        min={1}
                        max={30}
                        value={it.reps}
                        onChange={(e) => updateItem(it.id, { reps: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                        className="w-8 text-right bg-transparent font-mono text-[11px] font-bold luma-title focus:outline-none"
                      />
                    </div>
                  </div>

                  {it.exId && (
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-[10px] luma-muted">Интенсивность (% от 1ПМ)</span>
                      <div className="flex items-center gap-1">
                        {[65, 70, 75, 80, 85].map((pctVal) => (
                          <button
                            key={pctVal}
                            type="button"
                            onClick={() => updateItem(it.id, { pct: pctVal })}
                            className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-semibold ${
                              it.pct === pctVal ? 'bg-[var(--ic-accent)] text-[var(--ic-accent-fg)]' : 'luma-surface-pill luma-muted'
                            }`}
                          >
                            {pctVal}%
                          </button>
                        ))}
                      </div>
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
                  className="flex-1 luma-surface-tile rounded-xl px-3 py-2 text-xs luma-title focus:outline-none"
                />
                {pickerQuery.trim() && (
                  <button
                    type="button"
                    onClick={() => addExerciseToDay(pickerQuery.trim())}
                    className="luma-primary-btn px-3 rounded-xl text-xs font-semibold"
                  >
                    +
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                {catalogMatches.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => addExerciseToDay(cat.name)}
                    className="px-2.5 py-1 rounded-full luma-surface-pill text-[11px] luma-title hover:opacity-100 active:scale-95"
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
              className="w-full py-2 rounded-xl luma-surface-tile text-xs font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98]"
            >
              <PlusIcon className="w-3.5 h-3.5" />
              <span>Добавить упражнение</span>
            </button>
          )}
        </div>
      )}

      {/* Create Button */}
      <button
        type="button"
        disabled={totalExercises === 0}
        onClick={handleBuildProgram}
        className="luma-primary-btn w-full h-11 rounded-2xl text-xs font-semibold disabled:opacity-40 active:scale-[0.98] transition-transform"
      >
        {initialProgram && !initialProgram.isBuiltIn ? 'Сохранить изменения' : 'Создать программу'} ({weeksCount} нед. · {days.length} дн. · {totalExercises} упр.)
      </button>
    </div>
  );
});
