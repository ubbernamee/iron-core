import React, { useState } from 'react';
import { CheckIcon, CloseIcon, Cube3DIcon } from '../Icons';
import { NativeiOSBridge } from '../../engine/iosBridge';
import { formatTime } from '../../engine/math';
import type { PendingSetInfo } from '../DynamicIslandBar';
import { formatWeightValue, getIslandPlateInfo } from './islandUtils';

const REST_PRESETS = [
  { label: '60с', sec: 60 },
  { label: '3м', sec: 180 },
  { label: '5м', sec: 300 },
] as const;

interface IslandActiveViewProps {
  nextPendingSet: PendingSetInfo;
  completedCount: number;
  totalCount: number;
  timerTotal: number;
  ghostBadge?: string | null;
  hapticsEnabled: boolean;
  startTimer: (sec: number) => void;
  onCompleteNext: () => void;
  onClose: () => void;
  onOpenBarbell3D?: (set: PendingSetInfo) => void;
  onAdjustWeight?: (set: PendingSetInfo, deltaKg: number) => void;
  onAdjustReps?: (set: PendingSetInfo, deltaReps: number) => void;
}

export const IslandActiveView: React.FC<IslandActiveViewProps> = ({
  nextPendingSet,
  completedCount,
  totalCount,
  timerTotal,
  ghostBadge,
  hapticsEnabled,
  startTimer,
  onCompleteNext,
  onClose,
  onOpenBarbell3D,
  onAdjustWeight,
  onAdjustReps,
}) => {
  const [editMode, setEditMode] = useState<'weight' | 'reps'>('weight');
  const hasWeight = nextPendingSet.weightKg != null && nextPendingSet.weightKg > 0;
  const plateInfo = getIslandPlateInfo(nextPendingSet.weightKg, nextPendingSet.barbellWeight, 3);
  const canAdjustWeight = Boolean(onAdjustWeight && hasWeight);
  const canAdjustReps = Boolean(onAdjustReps);
  const activeMode = editMode === 'weight' && canAdjustWeight ? 'weight' : 'reps';

  const handleToggleMode = () => {
    if (!canAdjustWeight && !canAdjustReps) return;
    NativeiOSBridge.haptic('light', hapticsEnabled);
    setEditMode((prev) => (prev === 'weight' ? 'reps' : 'weight'));
  };

  const handleStep = (dir: -1 | 1) => {
    NativeiOSBridge.haptic('light', hapticsEnabled);
    if (activeMode === 'weight' && onAdjustWeight) {
      onAdjustWeight(nextPendingSet, dir * 2.5);
    } else if (onAdjustReps) {
      onAdjustReps(nextPendingSet, dir);
    }
  };

  const weightLabel = hasWeight ? `${formatWeightValue(nextPendingSet.weightKg!)} кг × ${nextPendingSet.reps}` : `${nextPendingSet.reps} повт.`;

  return (
    <div className="ic-island-content-in space-y-2.5" onClick={(e) => e.stopPropagation()}>
      {/* Row 1: Exercise · #N | done/total & Close */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[13px] font-semibold luma-title truncate">
            {nextPendingSet.exerciseName}
          </span>
          <span className="font-mono tabular text-[11px] font-semibold luma-muted shrink-0">
            · #{nextPendingSet.setNumber}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {ghostBadge && (
            <span className="px-1.5 py-0.5 rounded-full bg-[var(--ic-accent-soft)] font-mono text-[9px] font-semibold ic-signal-text max-w-[78px] truncate">
              {ghostBadge}
            </span>
          )}
          <span className="font-mono tabular text-[11px] font-semibold luma-muted">
            {completedCount}/{totalCount}
          </span>
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              onClose();
            }}
            aria-label="Свернуть"
            className="ic-press-sm w-6 h-6 rounded-full flex items-center justify-center luma-muted hover:opacity-100"
          >
            <CloseIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Row 2: Weight/Reps toggle + stepper + compact plate summary */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleToggleMode}
          className="ic-press-sm flex items-center gap-2 min-w-0 text-left rounded-lg py-0.5"
          title="Нажми, чтобы переключить правку веса и повторений"
        >
          <span className="font-mono tabular text-[15px] font-bold luma-title whitespace-nowrap">
            {weightLabel}
          </span>
          {(canAdjustWeight || canAdjustReps) && (
            <span className="font-mono text-[9px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-[var(--ic-well-bg)] luma-muted shrink-0">
              {activeMode === 'weight' ? 'кг' : 'повт'}
            </span>
          )}
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {plateInfo && (
            <div className="hidden min-[360px]:flex items-center gap-1 mr-0.5">
              {plateInfo.isEmptyBar ? (
                <span className="font-mono text-[10px] luma-muted">{plateInfo.summary}</span>
              ) : (
                <>
                  <span className="flex items-center gap-0.5" aria-hidden="true">
                    {plateInfo.dots.slice(0, 2).map((p, idx) => (
                      <span
                        key={`${p.weight}-${idx}`}
                        className="w-2 h-2 rounded-full ring-1 ring-black/15"
                        style={{ backgroundColor: p.color }}
                      />
                    ))}
                  </span>
                  <span className="font-mono tabular text-[10px] luma-muted max-w-[60px] truncate">
                    {plateInfo.summary}
                  </span>
                </>
              )}
            </div>
          )}

          {(canAdjustWeight || canAdjustReps) && (
            <div className="flex items-center rounded-lg bg-[var(--ic-well-bg)] border border-[var(--ic-well-border)] overflow-hidden">
              <button
                type="button"
                onClick={() => handleStep(-1)}
                className="ic-press-sm px-2 py-1 font-mono tabular text-[11px] font-semibold luma-title"
                aria-label={activeMode === 'weight' ? 'Минус 2.5 кг' : 'Минус 1 повторение'}
              >
                {activeMode === 'weight' ? '−2.5' : '−1'}
              </button>
              <span className="w-px h-3.5 bg-[var(--ic-divider)]" aria-hidden="true" />
              <button
                type="button"
                onClick={() => handleStep(1)}
                className="ic-press-sm px-2 py-1 font-mono tabular text-[11px] font-semibold luma-title"
                aria-label={activeMode === 'weight' ? 'Плюс 2.5 кг' : 'Плюс 1 повторение'}
              >
                {activeMode === 'weight' ? '+2.5' : '+1'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Row 3: Slim segmented rest timer */}
      <div
        role="group"
        aria-label="Таймер отдыха"
        className="grid grid-cols-3 p-0.5 rounded-xl bg-[var(--ic-well-bg)] border border-[var(--ic-well-border)]"
      >
        {REST_PRESETS.map((t) => {
          const isSelected = timerTotal === t.sec;
          return (
            <button
              key={t.sec}
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('light', hapticsEnabled);
                startTimer(t.sec);
              }}
              className={`ic-press-sm py-1 rounded-[10px] font-mono tabular text-[11px] font-semibold transition-colors duration-150 ${
                isSelected
                  ? 'bg-[var(--ic-pill-bg)] luma-title shadow-sm'
                  : 'luma-muted'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Row 4: Primary CTA + compact 3D button */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onCompleteNext}
          className="ic-tactile luma-primary-btn flex-1 py-2.5 px-3 rounded-xl text-[13px] font-semibold flex items-center justify-center gap-1.5"
        >
          <span>Закрыть подход</span>
          <CheckIcon className="w-3.5 h-3.5" />
        </button>
        {onOpenBarbell3D && (
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              onOpenBarbell3D(nextPendingSet);
            }}
            aria-label="Открыть 3D-сборку штанги"
            className="ic-press-sm luma-surface-tile h-[40px] px-3 rounded-xl font-mono text-[11px] font-bold luma-title flex items-center gap-1 shrink-0"
          >
            <Cube3DIcon className="w-3.5 h-3.5" />
            <span>3D</span>
          </button>
        )}
      </div>
    </div>
  );
};

interface IslandRestViewProps {
  timerSec: number;
  progressPct: number;
  isFinalThree: boolean;
  nextPendingSet: PendingSetInfo | null;
  showUndo: boolean;
  hapticsEnabled: boolean;
  onUndo?: () => void;
  onAdjustTimer: (deltaSec: number) => void;
  onSkipRest: () => void;
  onClose: () => void;
}

export const IslandRestView: React.FC<IslandRestViewProps> = ({
  timerSec,
  progressPct,
  isFinalThree,
  nextPendingSet,
  showUndo,
  hapticsEnabled,
  onUndo,
  onAdjustTimer,
  onSkipRest,
  onClose,
}) => {
  const nextLabel = nextPendingSet
    ? nextPendingSet.weightKg
      ? `След: #${nextPendingSet.setNumber} (${formatWeightValue(nextPendingSet.weightKg)} кг × ${nextPendingSet.reps})`
      : `След: #${nextPendingSet.setNumber} (${nextPendingSet.reps} повт.)`
    : 'Финал';

  return (
    <div className="ic-island-content-in space-y-2.5" onClick={(e) => e.stopPropagation()}>
      {/* Row 1: Rest · Next set | Undo (4.5s) + Close */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0 text-[11px] font-medium">
          <span className="w-1.5 h-1.5 rounded-full bg-[var(--ic-accent)] ic-live-dot shrink-0" />
          <span className="luma-title font-semibold shrink-0">Отдых</span>
          <span className="luma-muted truncate">· {nextLabel}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {showUndo && onUndo && (
            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('light', hapticsEnabled);
                onUndo();
              }}
              className="ic-press-sm px-2 py-0.5 rounded-full bg-[var(--ic-accent-soft)] border border-[var(--ic-accent-border)] font-mono text-[10px] font-bold ic-signal-text"
            >
              Отменить
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              onClose();
            }}
            aria-label="Свернуть"
            className="ic-press-sm w-6 h-6 rounded-full flex items-center justify-center luma-muted hover:opacity-100"
          >
            <CloseIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Row 2: Large tabular countdown + -15s / +30s / skip → */}
      <div className="flex items-center justify-between gap-2">
        <span
          className={`font-mono tabular text-[28px] leading-none font-bold tracking-tight ${
            isFinalThree ? 'text-[var(--ic-status-warn-ink)]' : 'luma-title'
          }`}
        >
          {formatTime(timerSec)}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onAdjustTimer(-15)}
            className="ic-press-sm luma-surface-tile px-2.5 py-1.5 rounded-xl font-mono tabular text-[11px] font-semibold luma-title"
          >
            −15с
          </button>
          <button
            type="button"
            onClick={() => onAdjustTimer(30)}
            className="ic-press-sm luma-surface-tile px-2.5 py-1.5 rounded-xl font-mono tabular text-[11px] font-semibold luma-title"
          >
            +30с
          </button>
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              onSkipRest();
            }}
            aria-label="Пропустить отдых"
            className="ic-press-sm px-2.5 py-1.5 rounded-xl bg-[var(--ic-accent-soft)] border border-[var(--ic-accent-border)] font-mono text-[12px] font-bold ic-signal-text"
          >
            →
          </button>
        </div>
      </div>

      {/* Row 3: Continuous satin rest progress bar with flowing shadow sheen */}
      <div className="ic-bar-track ic-bar-track--sm w-full">
        <div
          style={
            {
              '--ic-p': `${Math.max(0, Math.min(1, progressPct / 100))}`,
              '--ic-bar-color': isFinalThree ? 'var(--ic-status-warn-ink)' : 'var(--ic-accent)',
            } as React.CSSProperties
          }
          className={`ic-bar-fill ic-bar-fill--timer ${timerSec > 0 ? 'is-timer' : ''}`}
        />
      </div>
    </div>
  );
};

interface IslandCompleteViewProps {
  completedCount: number;
  dayTonnage: number;
  hapticsEnabled: boolean;
  onFinishWorkout?: () => void;
  onClose: () => void;
}

export const IslandCompleteView: React.FC<IslandCompleteViewProps> = ({
  completedCount,
  dayTonnage,
  hapticsEnabled,
  onFinishWorkout,
  onClose,
}) => {
  return (
    <div className="ic-island-content-in space-y-2.5" onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-5 h-5 rounded-full bg-[var(--ic-status-done-bg)] border border-[var(--ic-status-done-border)] text-[var(--ic-status-done-ink)] flex items-center justify-center shrink-0">
            <CheckIcon className="w-3 h-3" />
          </span>
          <div className="min-w-0">
            <div className="text-[13px] font-semibold luma-title truncate">
              Тренировка выполнена
            </div>
            <div className="font-mono tabular text-[11px] luma-muted">
              {completedCount} подх. · {dayTonnage > 0 ? `${dayTonnage} кг` : 'тоннаж 0 кг'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            NativeiOSBridge.haptic('light', hapticsEnabled);
            onClose();
          }}
          aria-label="Свернуть"
          className="ic-press-sm w-6 h-6 rounded-full flex items-center justify-center luma-muted hover:opacity-100 shrink-0"
        >
          <CloseIcon className="w-3.5 h-3.5" />
        </button>
      </div>

      {onFinishWorkout && (
        <button
          type="button"
          onClick={() => {
            NativeiOSBridge.haptic('medium', hapticsEnabled);
            onClose();
            onFinishWorkout();
          }}
          className="ic-tactile luma-primary-btn w-full py-2.5 rounded-xl text-[13px] font-semibold"
        >
          Завершить
        </button>
      )}
    </div>
  );
};
