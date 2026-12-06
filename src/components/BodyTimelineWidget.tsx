import React, { useMemo, useState } from 'react';
import { BodyMeasurementEntry, WorkoutSessionRecord } from '../types';
import { NativeiOSBridge } from '../engine/iosBridge';
import { AnimatedNumber } from './AnimatedNumber';
import { PlusIcon } from './Icons';

interface BodyTimelineWidgetProps {
  workoutSessions: WorkoutSessionRecord[];
  measurements: BodyMeasurementEntry[];
  setMeasurements: React.Dispatch<React.SetStateAction<BodyMeasurementEntry[]>>;
  hapticsEnabled: boolean;
  onSelectDate?: (dateKey: string) => void;
  onToast?: (msg: string) => void;
}

const MEASUREMENT_FIELDS: { key: keyof Omit<BodyMeasurementEntry, 'date'>; label: string }[] = [
  { key: 'chest', label: 'Грудь' },
  { key: 'waist', label: 'Талия' },
  { key: 'biceps', label: 'Бицепс' },
  { key: 'thigh', label: 'Бедро' },
  { key: 'shoulders', label: 'Плечи' },
];

export const BodyTimelineWidget: React.FC<BodyTimelineWidgetProps> = React.memo(({
  workoutSessions,
  measurements,
  setMeasurements,
  hapticsEnabled,
  onSelectDate,
  onToast,
}) => {
  const [isAdding, setIsAdding] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>({});

  // 16 weeks (112 days) GitHub / Apple Fitness Activity Heatmap
  const heatmapData = useMemo(() => {
    const map = new Map<string, number>();
    let totalTonnage = 0;
    workoutSessions.forEach((s) => {
      const prev = map.get(s.date) || 0;
      map.set(s.date, prev + Math.max(1, s.tonnageKg || s.completedSets * 100));
      totalTonnage += s.tonnageKg || 0;
    });

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const cells: { date: string; level: 0 | 1 | 2 | 3 | 4; val: number }[] = [];
    let activeDays = 0;

    for (let i = 111; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const val = map.get(iso) || 0;
      if (val > 0) activeDays += 1;
      const level: 0 | 1 | 2 | 3 | 4 =
        val === 0 ? 0 : val < 2500 ? 1 : val < 5500 ? 2 : val < 9000 ? 3 : 4;
      cells.push({ date: iso, level, val });
    }

    // Calculate current weekly streak (weeks with >= 1 session)
    let weekStreak = 0;
    for (let w = 0; w < 16; w++) {
      const slice = cells.slice(112 - (w + 1) * 7, 112 - w * 7);
      if (slice.some((c) => c.val > 0)) weekStreak += 1;
      else if (w > 0) break;
    }

    return { cells, activeDays, totalTonnage: Math.round(totalTonnage), weekStreak };
  }, [workoutSessions]);

  const latest = measurements[0] || null;
  const previous = measurements[1] || null;

  const handleSaveMeasurement = () => {
    const next: BodyMeasurementEntry = {
      date: new Date().toISOString().slice(0, 10),
    };
    let hasAny = false;
    MEASUREMENT_FIELDS.forEach(({ key }) => {
      const v = parseFloat(draft[key] || '');
      if (Number.isFinite(v) && v > 0) {
        next[key] = Number(v.toFixed(1));
        hasAny = true;
      } else if (latest && latest[key]) {
        next[key] = latest[key];
      }
    });
    if (!hasAny) return;
    NativeiOSBridge.haptic('success', hapticsEnabled);
    setMeasurements((prev) => [next, ...prev.filter((e) => e.date !== next.date)].slice(0, 30));
    setDraft({});
    setIsAdding(false);
    onToast?.('Замеры сохранены');
  };

  const levelBg = (lvl: 0 | 1 | 2 | 3 | 4) => {
    if (lvl === 0) return 'luma-surface-tile';
    if (lvl === 1) return 'bg-[#c8f550]/25';
    if (lvl === 2) return 'bg-[#c8f550]/50';
    if (lvl === 3) return 'bg-[#c8f550]/75';
    return 'bg-[#c8f550]';
  };

  return (
    <div className="space-y-3.5">
      {/* 1. Activity Heatmap Card */}
      <div className="slate-card rounded-[20px] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold luma-title">Карта активности</h3>
            <p className="text-[11px] luma-muted">Последние 16 недель</p>
          </div>
          <div className="flex items-center gap-3 text-right font-mono tabular">
            <div>
              <div className="text-xs font-bold text-[#c8f550]">{heatmapData.weekStreak} нед.</div>
              <div className="text-[10px] luma-muted">Серия</div>
            </div>
            <div>
              <div className="text-xs font-bold luma-title">{heatmapData.activeDays}</div>
              <div className="text-[10px] luma-muted">Тренировок</div>
            </div>
          </div>
        </div>

        {/* 16 columns x 7 rows GitHub-style Grid */}
        <div className="overflow-x-auto no-scrollbar">
          <div className="grid grid-flow-col grid-rows-7 gap-1 min-w-[280px]">
            {heatmapData.cells.map((cell) => (
              <button
                key={cell.date}
                type="button"
                disabled={cell.val === 0 || !onSelectDate}
                onClick={() => {
                  if (cell.val > 0 && onSelectDate) {
                    NativeiOSBridge.haptic('light', hapticsEnabled);
                    onSelectDate(cell.date);
                  }
                }}
                title={`${cell.date}${cell.val > 0 ? ` · ${Math.round(cell.val)} кг` : ''}`}
                className={`w-full aspect-square min-w-[12px] rounded-[3px] transition-transform ${
                  cell.val > 0 && onSelectDate ? 'cursor-pointer hover:scale-110 active:scale-90' : 'cursor-default'
                } ${levelBg(cell.level)}`}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between text-[10px] luma-muted pt-1 border-t border-current/10">
          <span>
            Тоннаж в истории:{' '}
            <strong className="font-mono tabular luma-title">
              <AnimatedNumber value={heatmapData.totalTonnage} /> кг
            </strong>
          </span>
          <div className="flex items-center gap-1">
            <span>Меньше</span>
            {([0, 1, 2, 3, 4] as const).map((l) => (
              <span key={l} className={`w-2.5 h-2.5 rounded-[2px] ${levelBg(l)}`} />
            ))}
            <span>Больше</span>
          </div>
        </div>
      </div>

      {/* 2. Body Measurements Tracker */}
      <div className="slate-card rounded-[20px] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold luma-title">Замеры тела</h3>
            <p className="text-[11px] luma-muted">
              {latest ? `Обновлено ${latest.date}` : 'Добавь первые объёмы в см'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              setIsAdding((v) => !v);
            }}
            className="luma-primary-btn h-8 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1 active:scale-95 transition-transform"
          >
            <PlusIcon className="w-3.5 h-3.5" />
            <span>{isAdding ? 'Отмена' : 'Замер'}</span>
          </button>
        </div>

        {isAdding && (
          <div className="slate-well rounded-2xl p-3 space-y-2.5 ic-collapse-in">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {MEASUREMENT_FIELDS.map(({ key, label }) => (
                <div key={key} className="space-y-1">
                  <label className="text-[10px] luma-muted block">{label} (см)</label>
                  <input
                    type="number"
                    step="0.5"
                    placeholder={latest?.[key] ? String(latest[key]) : '0'}
                    value={draft[key] || ''}
                    onChange={(e) => setDraft((p) => ({ ...p, [key]: e.target.value }))}
                    className="w-full luma-surface-tile rounded-xl px-2.5 py-1.5 font-mono tabular text-xs font-semibold luma-title focus:outline-none"
                  />
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={handleSaveMeasurement}
              className="luma-primary-btn w-full h-9 rounded-xl text-xs font-semibold active:scale-[0.98] transition-transform"
            >
              Сохранить замеры
            </button>
          </div>
        )}

        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
          {MEASUREMENT_FIELDS.map(({ key, label }) => {
            const val = latest?.[key];
            const prevVal = previous?.[key];
            const delta =
              val !== undefined && prevVal !== undefined
                ? Number((val - prevVal).toFixed(1))
                : null;
            return (
              <div
                key={key}
                className="min-w-0 overflow-hidden slate-well rounded-xl p-2.5 text-center"
              >
                <div className="text-[10px] luma-muted truncate">{label}</div>
                <div className="font-mono tabular text-sm font-bold luma-title mt-0.5">
                  {val !== undefined ? `${val}` : '—'}
                </div>
                {delta !== null && delta !== 0 && (
                  <div
                    className={`font-mono tabular text-[10px] mt-0.5 ${
                      (key === 'waist' ? delta < 0 : delta > 0)
                        ? 'text-[#c8f550]'
                        : 'luma-muted'
                    }`}
                  >
                    {delta > 0 ? `+${delta}` : delta}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});
