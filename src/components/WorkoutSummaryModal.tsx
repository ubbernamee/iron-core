import React, { useMemo } from 'react';
import { MuscleGroupId } from '../types';
import type { LiveGymPeerState } from '../services/cloudSync';
import { NativeiOSBridge } from '../engine/iosBridge';
import { AnimatedNumber } from './AnimatedNumber';
import { CheckIcon, ChevronLeftIcon, CloseIcon, ShareIcon } from './Icons';
import { useEdgeSwipeBack } from '../hooks/useEdgeSwipeBack';

interface WorkoutSummaryModalProps {
  isOpen: boolean;
  onClose: () => void;
  programTitle: string;
  dayTitle: string;
  dayTonnage: number;
  tonnageDelta: { diff: number; pct: number } | null;
  completedSetsCount: number;
  totalSetsCount: number;
  recoveryScore: number;
  todayMuscleLoad: Partial<Record<MuscleGroupId, number>>;
  hapticsEnabled: boolean;
  onShareWorkout: () => void;
  coopPartner?: LiveGymPeerState | null;
  onShareCoopStory?: () => void;
}

const MUSCLE_LABELS: Record<MuscleGroupId, string> = {
  chest: 'Грудь',
  front_delts: 'Передние дельты',
  side_delts: 'Средние дельты',
  rear_delts: 'Задние дельты',
  triceps: 'Трицепс',
  biceps: 'Бицепс',
  lats: 'Широчайшие',
  upper_back: 'Верх спины',
  lower_back: 'Поясница',
  quads: 'Квадрицепсы',
  hamstrings: 'Задн. бедра',
  glutes: 'Ягодицы',
  calves: 'Икры',
  core: 'Пресс и кор',
};

export const WorkoutSummaryModal: React.FC<WorkoutSummaryModalProps> = React.memo(({
  isOpen,
  onClose,
  programTitle,
  dayTitle,
  dayTonnage,
  tonnageDelta,
  completedSetsCount,
  totalSetsCount,
  recoveryScore,
  todayMuscleLoad,
  hapticsEnabled,
  onShareWorkout,
  coopPartner = null,
  onShareCoopStory,
}) => {
  const topMuscles = useMemo(() => {
    return (Object.entries(todayMuscleLoad) as [MuscleGroupId, number][])
      .filter(([, v]) => (v || 0) > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
  }, [todayMuscleLoad]);

  const edgeSwipe = useEdgeSwipeBack({ enabled: isOpen, onBack: onClose, hapticsEnabled });

  if (!isOpen) return null;

  const dateLabel = new Date().toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
  });

  return (
    <div
      {...edgeSwipe.handlers}
      style={edgeSwipe.style}
      className="ic-summary-overlay fixed inset-0 z-[105] flex flex-col justify-between p-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] overflow-y-auto"
    >
      {edgeSwipe.dragX > 10 && (
        <div
          aria-hidden="true"
          style={{ opacity: Math.min(1, edgeSwipe.dragX / 72) }}
          className="ic-edge-swipe-pill fixed left-2 top-1/2 -translate-y-1/2 z-50 pointer-events-none"
        >
          <ChevronLeftIcon className="w-4 h-4" />
        </div>
      )}
      {/* Top Bar */}
      <div className="max-w-md w-full mx-auto flex items-center justify-between">
        <span className="text-[11px] font-medium uppercase tracking-[0.12em] luma-muted">
          {dateLabel}
        </span>
        <button
          type="button"
          onClick={() => {
            NativeiOSBridge.haptic('light', hapticsEnabled);
            onClose();
          }}
          aria-label="Закрыть итоги"
          className="w-9 h-9 rounded-full luma-surface-pill flex items-center justify-center active:scale-90 transition-transform"
        >
          <CloseIcon className="w-4 h-4" />
        </button>
      </div>

      {/* Main Cinematic Report */}
      <div className="max-w-md w-full mx-auto my-auto py-6 space-y-5">
        {/* Emblem + Title */}
        <div className="text-center space-y-2.5 ic-summary-item" style={{ animationDelay: '40ms' }}>
          <div className="mx-auto w-14 h-14 rounded-full bg-emerald-400/15 border border-emerald-400/35 text-emerald-400 flex items-center justify-center ic-summary-badge">
            <CheckIcon className="w-7 h-7" />
          </div>
          <div className="text-xs font-medium luma-muted">{programTitle}</div>
          <h2 className="text-[24px] font-semibold tracking-[-0.025em] luma-title leading-tight">
            Тренировка завершена
          </h2>
          <p className="text-xs luma-muted">{dayTitle}</p>
        </div>

        {/* Hero Tonnage Telemetry Card */}
        <div
          className="slate-card rounded-[22px] p-5 text-center space-y-1.5 ic-summary-item"
          style={{ animationDelay: '110ms' }}
        >
          <div className="text-[11px] uppercase tracking-[0.1em] luma-muted">Общий тоннаж</div>
          <div className="font-mono tabular text-[42px] font-bold tracking-[-0.04em] luma-title leading-none">
            <AnimatedNumber value={dayTonnage} />
            <span className="font-sans text-base font-medium luma-muted ml-1.5">кг</span>
          </div>
          {tonnageDelta && (
            <div
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold ${
                tonnageDelta.diff >= 0
                  ? 'bg-emerald-400/[0.12] text-emerald-400'
                  : 'bg-white/[0.06] luma-muted'
              }`}
            >
              {tonnageDelta.diff >= 0 ? `+${tonnageDelta.diff}` : tonnageDelta.diff} кг к прошлой сессии
            </div>
          )}
        </div>

        {/* 3-Column Metrics */}
        <div
          className="grid grid-cols-3 gap-2.5 ic-summary-item"
          style={{ animationDelay: '170ms' }}
        >
          <div className="slate-card min-w-0 overflow-hidden rounded-[18px] p-3 text-center">
            <div className="font-mono tabular text-lg font-bold luma-title">
              {completedSetsCount}/{totalSetsCount}
            </div>
            <div className="text-[11px] luma-muted mt-0.5">Подходы</div>
          </div>
          <div className="slate-card min-w-0 overflow-hidden rounded-[18px] p-3 text-center">
            <div className="font-mono tabular text-lg font-bold luma-title">{topMuscles.length}</div>
            <div className="text-[11px] luma-muted mt-0.5">Зон мышц</div>
          </div>
          <div className="slate-card min-w-0 overflow-hidden rounded-[18px] p-3 text-center">
            <div className="font-mono tabular text-lg font-bold luma-title">{recoveryScore}%</div>
            <div className="text-[11px] luma-muted mt-0.5">Готовность</div>
          </div>
        </div>

        {/* Worked Muscles Breakdown */}
        {topMuscles.length > 0 && (
          <div
            className="slate-card rounded-[20px] p-4 space-y-2.5 ic-summary-item"
            style={{ animationDelay: '230ms' }}
          >
            <div className="text-xs font-semibold luma-title">Нагруженные мышцы</div>
            <div className="space-y-2">
              {topMuscles.map(([mId, pct]) => (
                <div key={mId} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="luma-title">{MUSCLE_LABELS[mId] || mId}</span>
                    <span className="font-mono tabular text-[11px] ic-signal-text font-semibold">
                      {Math.round(pct)}%
                    </span>
                  </div>
                  <div className="ic-bar-track w-full">
                    <div
                      style={
                        {
                          '--ic-p': `${Math.max(0, Math.min(1, pct / 100))}`,
                          '--ic-bar-color': 'var(--ic-accent)',
                        } as React.CSSProperties
                      }
                      className={`ic-bar-fill ${pct <= 0 ? '' : pct >= 100 ? 'is-full' : 'is-drift'}`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div
        className="max-w-md w-full mx-auto space-y-2.5 ic-summary-item"
        style={{ animationDelay: '290ms' }}
      >
        {coopPartner && (
          <div className="rounded-2xl p-3.5 bg-emerald-500/10 border border-emerald-400/25 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-emerald-200">Co-op Итог пары</span>
              <span className="font-mono text-[10px] text-emerald-300/80">Вы + {coopPartner.name}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="slate-well rounded-xl p-2.5">
                <div className="text-[10px] luma-muted">Общий тоннаж</div>
                <div className="font-mono text-sm font-bold luma-title mt-0.5">
                  {Math.round(dayTonnage + (coopPartner.tonnageKg || 0)).toLocaleString('ru-RU')} кг
                </div>
              </div>
              <div className="slate-well rounded-xl p-2.5">
                <div className="text-[10px] luma-muted">Подходы пары</div>
                <div className="font-mono text-sm font-bold luma-title mt-0.5">
                  {completedSetsCount} + {coopPartner.completedSets}
                </div>
              </div>
            </div>
            {onShareCoopStory && (
              <button
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('medium', hapticsEnabled);
                  onShareCoopStory();
                }}
                className="w-full py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/35 text-emerald-100 text-[11px] font-bold active:scale-[0.98] transition-transform"
              >
                Скачать Co-op Story 9×16
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            NativeiOSBridge.haptic('medium', hapticsEnabled);
            onShareWorkout();
          }}
          className="luma-primary-btn w-full h-12 rounded-2xl text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
        >
          <ShareIcon className="w-4 h-4" />
          <span>Поделиться карточкой 9:16</span>
        </button>
        <button
          type="button"
          onClick={() => {
            NativeiOSBridge.haptic('light', hapticsEnabled);
            onClose();
          }}
          className="luma-surface-tile w-full h-11 rounded-2xl text-xs font-semibold active:scale-[0.98] transition-transform"
        >
          Готово
        </button>
      </div>
    </div>
  );
});
