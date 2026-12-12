import React, { useMemo } from 'react';
import { calculateE1RM } from '../engine/math';
import { WorkoutSessionRecord } from '../types';
import { BottomSheet } from './BottomSheet';

interface ExerciseHistorySheetProps {
  exerciseName: string | null;
  onClose: () => void;
  workoutSessions: WorkoutSessionRecord[];
  equipmentNote?: string;
  hapticsEnabled: boolean;
}

interface SessionPoint {
  date: string;
  maxWeight: number;
  bestE1RM: number;
  setsCount: number;
  summary: string;
}

export const ExerciseHistorySheet: React.FC<ExerciseHistorySheetProps> = ({
  exerciseName,
  onClose,
  workoutSessions,
  equipmentNote,
  hapticsEnabled,
}) => {
  const history = useMemo<SessionPoint[]>(() => {
    if (!exerciseName) return [];
    const targetNorm = exerciseName.trim().toLowerCase();
    const points: SessionPoint[] = [];

    for (const s of workoutSessions) {
      if (!Array.isArray(s.exercises)) continue;
      const matches = s.exercises.filter((ex) => {
        const n = (ex.name || '').trim().toLowerCase();
        return n === targetNorm || n.includes(targetNorm) || targetNorm.includes(n);
      });
      if (matches.length === 0) continue;

      let maxWeight = 0;
      let bestE1RM = 0;
      let setsCount = 0;
      const parts: string[] = [];

      for (const m of matches) {
        const loggedSets = Array.isArray(m.sets) ? m.sets : [];
        for (const setItem of loggedSets) {
          const w = Number(setItem.weightKg) || 0;
          const r = Number(setItem.reps) || 1;
          setsCount += 1;
          if (w > maxWeight) maxWeight = w;
          if (w > 0) {
            const e1 = calculateE1RM(w, r);
            if (e1 > bestE1RM) bestE1RM = e1;
            parts.push(`${w} кг × ${r}`);
          } else {
            parts.push(`${r} повт.`);
          }
        }
      }

      points.push({
        date: s.date,
        maxWeight,
        bestE1RM,
        setsCount,
        summary: parts.slice(0, 3).join(' · '),
      });
    }

    return points.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);
  }, [exerciseName, workoutSessions]);

  const bestWeightPR = useMemo(
    () => history.reduce((m, p) => Math.max(m, p.maxWeight), 0),
    [history]
  );
  const bestE1RMPR = useMemo(
    () => history.reduce((m, p) => Math.max(m, p.bestE1RM), 0),
    [history]
  );

  // Build SVG sparkline coordinates (chronological left -> right)
  const sparkPoints = useMemo(() => {
    const chrono = [...history].reverse().filter((p) => p.maxWeight > 0);
    if (chrono.length < 2) return null;
    const minW = Math.min(...chrono.map((c) => c.maxWeight));
    const maxW = Math.max(...chrono.map((c) => c.maxWeight));
    const span = Math.max(2.5, maxW - minW);
    const W = 280;
    const H = 74;
    const pts = chrono.map((c, idx) => {
      const x = 12 + (idx / (chrono.length - 1)) * (W - 24);
      const y = H - 12 - ((c.maxWeight - minW) / span) * (H - 24);
      return { x, y, w: c.maxWeight, date: c.date };
    });
    const polyline = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    return { pts, polyline, W, H };
  }, [history]);

  return (
    <BottomSheet
      isOpen={Boolean(exerciseName)}
      onClose={onClose}
      title={exerciseName || 'История упражнения'}
      subtitle={equipmentNote ? `Снаряд: ${equipmentNote}` : 'Динамика рабочих весов и 1ПМ'}
      hapticsEnabled={hapticsEnabled}
    >
      <div className="space-y-4 mt-2">
        {/* PR Summary Strip */}
        <div className="ic-hud-grid grid-cols-3 text-center">
          <div className="ic-hud-cell">
            <div className="ic-hud-label">Рекорд веса</div>
            <div className="ic-hud-value text-xl font-bold mt-1">
              {bestWeightPR > 0 ? `${bestWeightPR}` : '—'}
              {bestWeightPR > 0 && <span className="text-[11px] font-sans luma-muted ml-0.5">кг</span>}
            </div>
          </div>
          <div className="ic-hud-cell">
            <div className="ic-hud-label">Лучший e1RM</div>
            <div className="ic-hud-value text-xl font-bold ic-signal-text mt-1">
              {bestE1RMPR > 0 ? `${bestE1RMPR}` : '—'}
            </div>
          </div>
          <div className="ic-hud-cell">
            <div className="ic-hud-label">Сессий</div>
            <div className="ic-hud-value text-xl font-bold mt-1">{history.length}</div>
          </div>
        </div>

        {/* SVG Progression Sparkline */}
        {sparkPoints && (
          <div className="slate-well rounded-2xl p-3">
            <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider luma-muted mb-1.5">
              <span>Кривая рабочего веса</span>
              <span>
                {sparkPoints.pts[0].w} → {sparkPoints.pts[sparkPoints.pts.length - 1].w} кг
              </span>
            </div>
            <svg viewBox={`0 0 ${sparkPoints.W} ${sparkPoints.H}`} className="w-full h-20 overflow-visible">
              <polyline
                fill="none"
                stroke="var(--ic-accent)"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={sparkPoints.polyline}
              />
              {sparkPoints.pts.map((p, i) => (
                <circle
                  key={i}
                  cx={p.x}
                  cy={p.y}
                  r={i === sparkPoints.pts.length - 1 ? 4 : 2.6}
                  fill={i === sparkPoints.pts.length - 1 ? 'var(--ic-accent)' : 'var(--ic-ink)'}
                />
              ))}
            </svg>
          </div>
        )}

        {/* Recent Sessions List */}
        {history.length === 0 ? (
          <div className="slate-well rounded-2xl p-6 text-center space-y-1">
            <div className="text-xs font-semibold luma-title">Пока нет истории</div>
            <div className="text-[11px] luma-muted">
              Закрой тренировку с этим упражнением — здесь появится график прогресса и личный рекорд.
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="ic-grouped-label !px-1">Последние сессии</div>
            <div className="ic-grouped-section">
              {history.map((pt, idx) => (
                <div key={`${pt.date}-${idx}`} className="ic-grouped-row flex items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="font-mono tabular text-[11px] font-semibold luma-title">
                      {Number.isNaN(new Date(pt.date).getTime())
                        ? pt.date
                        : new Date(pt.date).toLocaleDateString('ru-RU', {
                            day: '2-digit',
                            month: 'short',
                            year: '2-digit',
                          })}
                    </div>
                    <div className="text-[11px] luma-muted truncate mt-0.5">{pt.summary}</div>
                  </div>
                  <div className="text-right shrink-0">
                    {pt.maxWeight > 0 && (
                      <div className="font-mono tabular text-xs font-bold ic-signal-text">
                        {pt.maxWeight} кг
                      </div>
                    )}
                    {pt.bestE1RM > 0 && (
                      <div className="font-mono tabular text-[10px] luma-muted">
                        e1RM {pt.bestE1RM}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
};
