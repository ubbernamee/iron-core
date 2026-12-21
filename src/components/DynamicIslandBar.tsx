import React, { useEffect, useRef, useState } from 'react';
import { BoltIcon, CheckIcon, CloseIcon, FlameIcon, TrophyIcon } from './Icons';
import { NativeiOSBridge } from '../engine/iosBridge';
import { formatTime } from '../engine/math';
import { useRestTimer } from '../hooks/useRestTimerStore';
import type { CoopNudgeMessage } from '../stores/coopStore';

export interface PendingSetInfo {
  setKey: string;
  itemIdx: number;
  exerciseName: string;
  isBase: boolean;
  setNumber: number;
  totalSetsInBlock: number;
  reps: number;
  effectivePct: number;
  weightKg: number | null;
  barbellWeight: number;
  done: boolean;
}

interface DynamicIslandBarProps {
  expanded: boolean;
  setExpanded: React.Dispatch<React.SetStateAction<boolean>>;
  activeProgramTitle: string;
  nextPendingSet: PendingSetInfo | null;
  completedCount: number;
  totalCount: number;
  timerSec?: number;
  timerTotal?: number;
  timerRunning?: boolean;
  startTimer: (sec: number) => void;
  stopTimer: () => void;
  onCompleteNext: () => void;
  onOpenPrograms: () => void;
  onOpenSettings: () => void;
  isNativeApp: boolean;
  shortcutsEnabled: boolean;
  hapticsEnabled: boolean;
  toastMessage?: string;
  undoLabel?: string;
  onUndo?: () => void;
  ghostBadge?: string | null;
  coopNudge?: CoopNudgeMessage | null;
  onDismissCoopNudge?: () => void;
}

export const DynamicIslandBar: React.FC<DynamicIslandBarProps> = React.memo(({
  expanded,
  setExpanded,
  activeProgramTitle,
  nextPendingSet,
  completedCount,
  totalCount,
  startTimer,
  stopTimer,
  onCompleteNext,
  onOpenPrograms,
  onOpenSettings,
  isNativeApp,
  shortcutsEnabled,
  hapticsEnabled,
  toastMessage,
  undoLabel,
  onUndo,
  ghostBadge,
  coopNudge = null,
  onDismissCoopNudge,
}) => {
  const { timerSec, timerTotal, timerRunning } = useRestTimer();
  const prevRunningRef = useRef<boolean>(timerRunning);
  const [timerFinishedPulse, setTimerFinishedPulse] = useState<boolean>(false);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (expanded) {
      root.dataset.islandExpanded = 'true';
    } else {
      delete root.dataset.islandExpanded;
    }
    return () => {
      delete root.dataset.islandExpanded;
    };
  }, [expanded]);

  useEffect(() => {
    if (prevRunningRef.current && !timerRunning && timerSec === 0) {
      setTimerFinishedPulse(true);
      const t = window.setTimeout(() => setTimerFinishedPulse(false), 950);
      prevRunningRef.current = timerRunning;
      return () => window.clearTimeout(t);
    }
    prevRunningRef.current = timerRunning;
  }, [timerRunning, timerSec]);

  const progressPct =
    timerRunning && timerTotal > 0
      ? Math.max(0, Math.min(100, (timerSec / timerTotal) * 100))
      : totalCount > 0
      ? (completedCount / totalCount) * 100
      : 0;

  const isFinalThree = timerRunning && timerSec > 0 && timerSec <= 3;
  const isPreStart = timerRunning && timerSec > 0 && timerSec <= 5;
  const isUrgent = timerRunning && timerSec > 0 && timerSec <= 10;
  const radius = 9;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (progressPct / 100) * circumference;

  return (
    <div className="ic-vt-chrome-top fixed top-0 left-0 right-0 z-50 top-fade-cap pt-[max(0.8rem,var(--sat))] pb-3 px-3 pointer-events-none flex justify-center">
      <div
        onClick={() => {
          NativeiOSBridge.haptic('light', hapticsEnabled);
          setExpanded((v) => !v);
        }}
        className={`relative pointer-events-auto island-pill ic-island-spring cursor-pointer select-none overflow-hidden ${
          isUrgent ? 'island-urgent' : ''
        } ${isFinalThree ? 'ic-island-final-pulse' : ''} ${
          timerFinishedPulse ? 'ic-island-done-pulse' : ''
        } ${
          !expanded && (toastMessage || undoLabel)
            ? 'ic-island-toast px-4 py-2 rounded-full max-w-[92vw]'
            : expanded
            ? 'w-full max-w-md rounded-[22px] p-4'
            : timerRunning
            ? 'rounded-full px-4 py-2 min-w-[232px] max-w-[92vw]'
            : 'rounded-full px-3.5 py-2 min-w-[196px] max-w-[92vw]'
        }`}
      >
        {/* Precision perimeter progress hairline on compact capsule while resting */}
        {!expanded && timerRunning && !toastMessage && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 bottom-0 h-[1.5px] rounded-full overflow-hidden bg-[var(--ic-card-border)]"
          >
            <div
              style={{
                transform: `scaleX(${Math.max(0.02, progressPct / 100)})`,
                transformOrigin: 'left center',
                backgroundColor: isFinalThree ? 'var(--ic-status-warn-ink)' : 'var(--ic-accent)',
              }}
              className="w-full h-full transition-transform duration-500 ease-linear"
            />
          </div>
        )}

        {!expanded && coopNudge ? (
          <div
            key={`coop-nudge-${coopNudge.at}`}
            onClick={(e) => {
              e.stopPropagation();
              onDismissCoopNudge?.();
            }}
            className="ic-island-toast-in flex items-center justify-between gap-2.5 min-w-0 px-0.5"
          >
            <div className="flex items-center gap-2 min-w-0">
              {coopNudge.icon === 'flame' ? (
                <FlameIcon className="w-3.5 h-3.5 ic-signal-text shrink-0" />
              ) : coopNudge.icon === 'bolt' ? (
                <BoltIcon className="w-3.5 h-3.5 ic-signal-text shrink-0" />
              ) : coopNudge.icon === 'trophy' ? (
                <TrophyIcon className="w-3.5 h-3.5 ic-signal-text shrink-0" />
              ) : (
                <span className="w-2 h-2 rounded-full bg-[var(--ic-status-done-ink)] ic-live-dot shrink-0" />
              )}
              <span className="text-[11px] font-semibold text-[var(--ic-status-done-ink)] shrink-0">
                {coopNudge.from}:
              </span>
              <span className="text-xs font-bold luma-title truncate max-w-[46vw]">
                {coopNudge.label}
              </span>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-[var(--ic-status-done-bg)] border border-[var(--ic-status-done-border)] font-mono text-[9px] font-bold text-[var(--ic-status-done-ink)] shrink-0">
              CO-OP
            </span>
          </div>
        ) : !expanded && (toastMessage || undoLabel) ? (
          <div key={toastMessage || undoLabel} className="ic-island-toast-in flex items-center justify-between gap-2.5 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-4 h-4 rounded-full luma-primary-btn flex items-center justify-center shrink-0">
                <CheckIcon className="w-2.5 h-2.5" />
              </span>
              <span className="text-xs font-medium luma-title truncate max-w-[54vw]">
                {toastMessage || undoLabel}
              </span>
            </div>
            {undoLabel && onUndo && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onUndo();
                }}
                className="ic-press-sm px-2.5 py-0.5 rounded-full bg-[var(--ic-accent)] text-[var(--ic-accent-fg)] font-mono text-[10px] font-bold shrink-0"
              >
                Отменить
              </button>
            )}
          </div>
        ) : !expanded ? (
          <div className="ic-island-compact-in flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`relative w-5 h-5 flex items-center justify-center shrink-0 ${
                  timerRunning ? 'ic-timer-breathe' : ''
                }`}
              >
                <svg className="w-5 h-5 -rotate-90" viewBox="0 0 24 24">
                  <circle
                    cx="12"
                    cy="12"
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    strokeOpacity="0.14"
                    strokeWidth="2.2"
                  />
                  <circle
                    cx="12"
                    cy="12"
                    r={radius}
                    fill="none"
                    stroke={
                      isPreStart
                        ? 'var(--ic-status-warn-ink)'
                        : timerRunning
                        ? 'var(--ic-accent)'
                        : 'var(--ic-ink)'
                    }
                    strokeOpacity={timerRunning ? 1 : 0.72}
                    strokeWidth="2.2"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    strokeLinecap="round"
                    style={{ transition: 'stroke-dashoffset 0.45s var(--spring-ios)' }}
                  />
                </svg>
              </div>

              <span
                className={`font-mono tabular text-xs font-semibold truncate ${
                  isFinalThree
                    ? 'text-[var(--ic-status-warn-ink)]'
                    : timerRunning
                    ? 'ic-signal-text'
                    : 'luma-title'
                }`}
              >
                {timerRunning
                  ? `${isPreStart ? 'Старт' : 'Отдых'} ${formatTime(timerSec)}`
                  : nextPendingSet
                  ? nextPendingSet.weightKg
                    ? `${nextPendingSet.weightKg} кг × ${nextPendingSet.reps}`
                    : `${nextPendingSet.exerciseName.slice(0, 18)} · ${nextPendingSet.reps}`
                  : 'Тренировка закрыта ✓'}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span className="px-2 py-0.5 rounded-full luma-surface-tile font-mono tabular text-[10px] luma-title font-semibold">
                {completedCount}/{totalCount}
              </span>
              {(isNativeApp || shortcutsEnabled) && (
                <span className="w-1.5 h-1.5 rounded-full bg-current opacity-40" />
              )}
            </div>
          </div>
        ) : (
          <div className="ic-island-content-in space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-medium luma-muted">
                  <span className="w-1.5 h-1.5 rounded-full bg-current opacity-45" />
                  {activeProgramTitle} · {completedCount}/{totalCount}
                </div>
                <div className="text-sm font-semibold luma-title mt-0.5 truncate">
                  {nextPendingSet ? nextPendingSet.exerciseName : 'Все подходы закрыты'}
                </div>
                {nextPendingSet && (
                  <div className="font-mono tabular text-xs luma-muted mt-0.5">
                    {nextPendingSet.weightKg
                      ? `${nextPendingSet.weightKg} кг × ${nextPendingSet.reps} повт. · Подход #${nextPendingSet.setNumber}`
                      : `${nextPendingSet.reps} повт. · Подход #${nextPendingSet.setNumber}`}
                  </div>
                )}
                {ghostBadge && (
                  <div className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-[var(--ic-accent-soft)] border border-[var(--ic-accent-border)] font-mono text-[10px] font-semibold ic-signal-text">
                    <span>{ghostBadge}</span>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', hapticsEnabled);
                  setExpanded(false);
                }}
                aria-label="Свернуть"
                className="ic-press-sm w-7 h-7 rounded-full luma-surface-tile luma-muted hover:opacity-100 flex items-center justify-center shrink-0"
              >
                <CloseIcon className="w-3.5 h-3.5" />
              </button>
            </div>

            {timerRunning && (
              <div className="slate-well rounded-2xl p-2.5 flex items-center gap-3">
                <span
                  className={`ic-metric-display text-[18px] font-semibold ${
                    isFinalThree ? 'text-[var(--ic-status-warn-ink)]' : 'ic-signal-text'
                  }`}
                >
                  {formatTime(timerSec)}
                </span>
                <div className="ic-telemetry-track flex-1">
                  <div
                    style={{
                      transform: `scaleX(${Math.max(0.02, progressPct / 100)})`,
                      backgroundColor: isFinalThree ? 'var(--ic-status-warn-ink)' : 'var(--ic-accent)',
                    }}
                    className="ic-bar-gpu w-full h-full rounded-full"
                  />
                </div>
                <button
                  type="button"
                  onClick={stopTimer}
                  className="ic-press-sm px-2.5 py-1 rounded-lg ic-mono-btn font-mono text-[10px]"
                >
                  Стоп
                </button>
              </div>
            )}

            <div className="grid grid-cols-3 gap-1.5">
              {[
                { label: '60 сек', sec: 60 },
                { label: '3 мин', sec: 180 },
                { label: '5 мин', sec: 300 },
              ].map((t) => (
                <button
                  key={t.sec}
                  type="button"
                  onClick={() => startTimer(t.sec)}
                  className="ic-tactile py-2 rounded-xl luma-surface-tile font-mono text-xs luma-title"
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              {nextPendingSet && (
                <button
                  type="button"
                  onClick={onCompleteNext}
                  className="ic-tactile luma-primary-btn flex-1 py-2.5 rounded-xl text-xs font-semibold"
                >
                  Закрыть подход ✓
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', hapticsEnabled);
                  setExpanded(false);
                  onOpenPrograms();
                }}
                className="ic-tactile luma-surface-tile px-3 py-2.5 rounded-xl text-xs font-medium luma-title"
              >
                Циклы
              </button>
              <button
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', hapticsEnabled);
                  setExpanded(false);
                  onOpenSettings();
                }}
                className="ic-tactile luma-surface-tile px-3 py-2.5 rounded-xl text-xs font-medium luma-title"
              >
                Настройки
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});

DynamicIslandBar.displayName = 'DynamicIslandBar';
