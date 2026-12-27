import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BoltIcon, CheckIcon, FlameIcon, TrophyIcon } from './Icons';
import { NativeiOSBridge } from '../engine/iosBridge';
import { formatTime } from '../engine/math';
import { restTimerStore, useRestTimer } from '../hooks/useRestTimerStore';
import type { CoopNudgeMessage } from '../stores/coopStore';
import {
  buildExercisePreviews,
  formatWeightValue,
  getIslandPlateInfo,
  getPartnerInitials,
} from './island/islandUtils';
import {
  IslandActiveView,
  IslandCompleteView,
  IslandRestView,
} from './island/IslandExpandedViews';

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
  flatDaySets?: PendingSetInfo[];
  completedCount: number;
  totalCount: number;
  dayTonnage?: number;
  startTimer: (sec: number) => void;
  stopTimer: () => void;
  onCompleteNext: () => void;
  onFinishWorkout?: () => void;
  onOpenBarbell3D?: (set: PendingSetInfo) => void;
  onAdjustWeight?: (set: PendingSetInfo, deltaKg: number) => void;
  onAdjustReps?: (set: PendingSetInfo, deltaReps: number) => void;
  hapticsEnabled: boolean;
  toastMessage?: string;
  undoLabel?: string;
  onUndo?: () => void;
  ghostBadge?: string | null;
  coopNudge?: CoopNudgeMessage | null;
  onDismissCoopNudge?: () => void;
  hidden?: boolean;
}

export const DynamicIslandBar: React.FC<DynamicIslandBarProps> = React.memo(({
  expanded,
  setExpanded,
  nextPendingSet,
  flatDaySets = [],
  completedCount,
  totalCount,
  dayTonnage = 0,
  startTimer,
  stopTimer,
  onCompleteNext,
  onFinishWorkout,
  onOpenBarbell3D,
  onAdjustWeight,
  onAdjustReps,
  hapticsEnabled,
  toastMessage,
  undoLabel,
  onUndo,
  ghostBadge,
  coopNudge = null,
  onDismissCoopNudge,
  hidden = false,
}) => {
  const { timerSec, timerTotal, timerRunning } = useRestTimer();
  const prevRunningRef = useRef<boolean>(timerRunning);
  const [timerFinishedPulse, setTimerFinishedPulse] = useState<boolean>(false);
  const [restUndoVisible, setRestUndoVisible] = useState<boolean>(false);
  const restUndoTimerRef = useRef<number | null>(null);
  const [previewIdx, setPreviewIdx] = useState<number | null>(null);
  const previewResetRef = useRef<number | null>(null);

  // Gesture tracking refs (zero re-renders during drag)
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const didSwipeRef = useRef<boolean>(false);

  const exercisePreviews = useMemo(() => buildExercisePreviews(flatDaySets), [flatDaySets]);
  const isComplete = totalCount > 0 && completedCount >= totalCount;

  // Reset exercise preview when next pending set changes
  useEffect(() => {
    setPreviewIdx(null);
  }, [nextPendingSet?.itemIdx]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (restUndoTimerRef.current !== null) window.clearTimeout(restUndoTimerRef.current);
      if (previewResetRef.current !== null) window.clearTimeout(previewResetRef.current);
    };
  }, []);

  // Track expanded dataset attribute for compact header tuck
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

  // Rest completion elastic pulse
  useEffect(() => {
    if (timerRunning && timerFinishedPulse) {
      setTimerFinishedPulse(false);
    }
    if (prevRunningRef.current && !timerRunning && timerSec === 0) {
      setTimerFinishedPulse(true);
      setRestUndoVisible(false);
      const t = window.setTimeout(() => setTimerFinishedPulse(false), 950);
      prevRunningRef.current = timerRunning;
      return () => window.clearTimeout(t);
    }
    prevRunningRef.current = timerRunning;
  }, [timerRunning, timerSec, timerFinishedPulse]);

  const handleCompleteFromIsland = () => {
    onCompleteNext();
    setRestUndoVisible(true);
    if (restUndoTimerRef.current !== null) window.clearTimeout(restUndoTimerRef.current);
    restUndoTimerRef.current = window.setTimeout(() => {
      setRestUndoVisible(false);
      restUndoTimerRef.current = null;
    }, 4500);
  };

  const handleUndoFromIsland = () => {
    setRestUndoVisible(false);
    if (restUndoTimerRef.current !== null) {
      window.clearTimeout(restUndoTimerRef.current);
      restUndoTimerRef.current = null;
    }
    onUndo?.();
  };

  const handleAdjustRest = (deltaSec: number) => {
    restTimerStore.adjust(deltaSec);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (!t) return;
    // Ignore left-edge gesture to preserve iOS swipe-back navigation
    if (t.clientX < 24) {
      touchStartXRef.current = null;
      touchStartYRef.current = null;
      return;
    }
    touchStartXRef.current = t.clientX;
    touchStartYRef.current = t.clientY;
    didSwipeRef.current = false;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const startX = touchStartXRef.current;
    const startY = touchStartYRef.current;
    touchStartXRef.current = null;
    touchStartYRef.current = null;
    if (startX === null || startY === null) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - startX;
    const dy = t.clientY - startY;

    // Swipe up while expanded -> collapse
    if (expanded && dy < -32 && Math.abs(dy) > Math.abs(dx) * 1.2) {
      didSwipeRef.current = true;
      NativeiOSBridge.haptic('light', hapticsEnabled);
      setExpanded(false);
      return;
    }

    // Horizontal swipe on collapsed capsule -> preview adjacent exercise
    if (
      !expanded &&
      !timerRunning &&
      !showToast &&
      !showSplitCoop &&
      exercisePreviews.length > 1 &&
      Math.abs(dx) > 36 &&
      Math.abs(dx) > Math.abs(dy) * 1.4
    ) {
      didSwipeRef.current = true;
      const currentIdx =
        previewIdx !== null
          ? previewIdx
          : Math.max(
              0,
              exercisePreviews.findIndex((p) => p.itemIdx === nextPendingSet?.itemIdx)
            );
      const step = dx < 0 ? 1 : -1;
      const nextIdx = (currentIdx + step + exercisePreviews.length) % exercisePreviews.length;
      NativeiOSBridge.haptic('light', hapticsEnabled);
      setPreviewIdx(nextIdx);
      if (previewResetRef.current !== null) window.clearTimeout(previewResetRef.current);
      previewResetRef.current = window.setTimeout(() => {
        setPreviewIdx(null);
        previewResetRef.current = null;
      }, 3200);
    }
  };

  const progressPct =
    timerRunning && timerTotal > 0
      ? Math.max(0, Math.min(100, (timerSec / timerTotal) * 100))
      : totalCount > 0
      ? (completedCount / totalCount) * 100
      : 0;

  const isFinalThree = timerRunning && timerSec > 0 && timerSec <= 3;
  const isPreStart = timerRunning && timerSec > 0 && timerSec <= 5;
  const isUrgent = timerRunning && timerSec > 0 && timerSec <= 10;
  const radius = 8;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (progressPct / 100) * circumference;

  const activePreview =
    previewIdx !== null && exercisePreviews[previewIdx] ? exercisePreviews[previewIdx] : null;
  const displayWeight = activePreview ? activePreview.weightKg : nextPendingSet?.weightKg ?? null;
  const displayReps = activePreview ? activePreview.reps : nextPendingSet?.reps ?? 0;
  const displayBarbell = activePreview ? activePreview.barbellWeight : nextPendingSet?.barbellWeight ?? 20;
  const displayName = activePreview ? activePreview.exerciseName : nextPendingSet?.exerciseName ?? '';
  const plateInfo = !timerRunning ? getIslandPlateInfo(displayWeight, displayBarbell, 3) : null;

  const showSplitCoop = !expanded && Boolean(coopNudge);
  const showToast = !expanded && !showSplitCoop && Boolean(toastMessage || (undoLabel && !timerRunning));
  const showZeroPulseDot = !timerRunning && completedCount === 0 && !isComplete;

  return (
    <div
      aria-hidden={hidden || undefined}
      className={`ic-vt-chrome-top fixed top-0 left-0 right-0 z-50 top-fade-cap pt-[max(0.65rem,var(--sat))] pb-2.5 px-3 pointer-events-none flex justify-center transition-[opacity,transform] duration-200 ease-out ${
        hidden ? 'opacity-0 -translate-y-2' : 'opacity-100 translate-y-0'
      }`}
    >
      <div
        className={`flex items-center justify-center max-w-full ${
          showSplitCoop ? 'gap-2 w-full max-w-[366px]' : expanded ? 'w-full max-w-[366px]' : ''
        }`}
      >
        {/* Main Dynamic Island capsule */}
        <div
          data-tour="dynamic-island"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onClick={() => {
            if (hidden) return;
            if (didSwipeRef.current) {
              didSwipeRef.current = false;
              return;
            }
            NativeiOSBridge.haptic('light', hapticsEnabled);
            setExpanded((v) => !v);
          }}
          className={`relative ${hidden ? 'pointer-events-none' : 'pointer-events-auto'} island-pill ic-island-spring cursor-pointer select-none overflow-hidden ${
            isUrgent ? 'island-urgent' : ''
          } ${isFinalThree ? 'ic-island-final-pulse' : ''} ${
            timerFinishedPulse ? 'ic-island-done-pulse' : ''
          } ${
            expanded
              ? 'w-full rounded-[24px] px-4 py-3'
              : showToast
              ? 'ic-island-toast px-3.5 py-2 rounded-full max-w-[92vw]'
              : showSplitCoop
              ? 'rounded-full px-3 py-1.5 shrink-0'
              : 'rounded-full px-3.5 py-1.5 max-w-[92vw]'
          }`}
        >
          {/* Subtle hairline progress bar strictly along the bottom edge (1.5px) */}
          {!expanded && !showToast && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-3.5 bottom-0 h-[1.5px] overflow-hidden bg-[var(--ic-divider)]"
            >
              <div
                style={{
                  transform: `scaleX(${timerRunning ? Math.max(0.02, progressPct / 100) : Math.max(0, progressPct / 100)})`,
                  transformOrigin: 'left center',
                  backgroundColor: isFinalThree
                    ? 'var(--ic-status-warn-ink)'
                    : timerRunning
                    ? 'var(--ic-accent)'
                    : 'var(--ic-ink-muted)',
                }}
                className="w-full h-full transition-transform duration-500 ease-linear"
              />
            </div>
          )}

          {showToast ? (
            <div key={toastMessage || undoLabel} className="ic-island-toast-in flex items-center justify-between gap-2.5 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-4 h-4 rounded-full luma-primary-btn flex items-center justify-center shrink-0">
                  <CheckIcon className="w-2.5 h-2.5" />
                </span>
                <span className="text-xs font-medium luma-title truncate max-w-[52vw]">
                  {toastMessage || undoLabel}
                </span>
              </div>
              {undoLabel && onUndo && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleUndoFromIsland();
                  }}
                  className="ic-press-sm px-2.5 py-0.5 rounded-full bg-[var(--ic-accent)] text-[var(--ic-accent-fg)] font-mono text-[10px] font-bold shrink-0"
                >
                  Отменить
                </button>
              )}
            </div>
          ) : !expanded ? (
            <div className="ic-island-compact-in flex items-center gap-2.5 whitespace-nowrap">
              {/* Left indicator: pulsing dot at 0/N, real progress arc otherwise, countdown arc in rest */}
              <div
                className={`relative w-[18px] h-[18px] flex items-center justify-center shrink-0 ${
                  timerRunning ? 'ic-timer-breathe' : ''
                }`}
              >
                {showZeroPulseDot ? (
                  <span className="w-2 h-2 rounded-full bg-[var(--ic-accent)] opacity-75 ic-live-dot" />
                ) : (
                  <svg className="w-[18px] h-[18px] -rotate-90" viewBox="0 0 20 20">
                    <circle
                      cx="10"
                      cy="10"
                      r={radius}
                      fill="none"
                      stroke="currentColor"
                      strokeOpacity="0.14"
                      strokeWidth="2"
                    />
                    <circle
                      cx="10"
                      cy="10"
                      r={radius}
                      fill="none"
                      stroke={
                        isPreStart
                          ? 'var(--ic-status-warn-ink)'
                          : timerRunning
                          ? 'var(--ic-accent)'
                          : 'var(--ic-ink)'
                      }
                      strokeOpacity={timerRunning ? 1 : 0.78}
                      strokeWidth="2"
                      strokeDasharray={circumference}
                      strokeDashoffset={strokeDashoffset}
                      strokeLinecap="round"
                      style={{ transition: 'stroke-dashoffset 0.45s var(--ic-ease-spring)' }}
                    />
                  </svg>
                )}
              </div>

              {/* Main compact readout */}
              {timerRunning ? (
                <span
                  className={`font-mono tabular text-[12px] font-semibold ${
                    isFinalThree
                      ? 'text-[var(--ic-status-warn-ink)]'
                      : 'luma-title'
                  }`}
                >
                  {formatTime(timerSec)}
                  {!showSplitCoop && nextPendingSet ? (
                    <span className="luma-muted font-medium"> · #{nextPendingSet.setNumber}</span>
                  ) : null}
                </span>
              ) : isComplete ? (
                <span className="font-mono tabular text-[12px] font-semibold text-[var(--ic-status-done-ink)]">
                  Готово · {completedCount}/{totalCount}
                </span>
              ) : (
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono tabular text-[12px] font-semibold luma-title truncate max-w-[140px]">
                    {displayWeight && displayWeight > 0
                      ? `${formatWeightValue(displayWeight)} кг × ${displayReps}`
                      : `${displayName.slice(0, 14)} · ${displayReps}`}
                  </span>

                  {/* Real plate dots per side (hidden on empty bar and during split co-op) */}
                  {!showSplitCoop && plateInfo && !plateInfo.isEmptyBar && (
                    <span className="flex items-center gap-0.5 shrink-0" aria-hidden="true">
                      {plateInfo.dots.map((p, idx) => (
                        <span
                          key={`${p.weight}-${idx}`}
                          className="w-[6px] h-[6px] rounded-full ring-1 ring-black/15"
                          style={{ backgroundColor: p.color }}
                        />
                      ))}
                    </span>
                  )}

                  {!showSplitCoop && (
                    <span className="font-mono tabular text-[11px] font-semibold luma-muted shrink-0">
                      {activePreview ? `${activePreview.doneCount}/${activePreview.totalCount}` : `${completedCount}/${totalCount}`}
                    </span>
                  )}
                </div>
              )}
            </div>
          ) : isComplete && !timerRunning ? (
            <IslandCompleteView
              completedCount={completedCount}
              dayTonnage={dayTonnage}
              hapticsEnabled={hapticsEnabled}
              onFinishWorkout={onFinishWorkout}
              onClose={() => setExpanded(false)}
            />
          ) : timerRunning ? (
            <IslandRestView
              timerSec={timerSec}
              progressPct={progressPct}
              isFinalThree={isFinalThree}
              nextPendingSet={nextPendingSet}
              showUndo={restUndoVisible}
              hapticsEnabled={hapticsEnabled}
              onUndo={onUndo ? handleUndoFromIsland : undefined}
              onAdjustTimer={handleAdjustRest}
              onSkipRest={stopTimer}
              onClose={() => setExpanded(false)}
            />
          ) : nextPendingSet ? (
            <IslandActiveView
              nextPendingSet={nextPendingSet}
              completedCount={completedCount}
              totalCount={totalCount}
              timerTotal={timerTotal}
              ghostBadge={ghostBadge}
              hapticsEnabled={hapticsEnabled}
              startTimer={startTimer}
              onCompleteNext={handleCompleteFromIsland}
              onClose={() => setExpanded(false)}
              onOpenBarbell3D={onOpenBarbell3D}
              onAdjustWeight={onAdjustWeight}
              onAdjustReps={onAdjustReps}
            />
          ) : (
            <IslandCompleteView
              completedCount={completedCount}
              dayTonnage={dayTonnage}
              hapticsEnabled={hapticsEnabled}
              onFinishWorkout={onFinishWorkout}
              onClose={() => setExpanded(false)}
            />
          )}
        </div>

        {/* Split Co-op companion mini-island (never hides active timer or set status) */}
        {showSplitCoop && coopNudge && (
          <button
            key={`coop-split-${coopNudge.at}`}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              NativeiOSBridge.haptic('light', hapticsEnabled);
              onDismissCoopNudge?.();
            }}
            className="pointer-events-auto island-pill ic-island-split-in rounded-full px-2.5 py-1.5 flex items-center gap-1.5 min-w-0 max-w-[56vw] cursor-pointer"
          >
            <span className="w-5 h-5 rounded-full bg-[var(--ic-status-done-bg)] border border-[var(--ic-status-done-border)] text-[var(--ic-status-done-ink)] font-mono text-[9px] font-bold flex items-center justify-center shrink-0">
              {coopNudge.icon === 'flame' ? (
                <FlameIcon className="w-3 h-3" />
              ) : coopNudge.icon === 'bolt' ? (
                <BoltIcon className="w-3 h-3" />
              ) : coopNudge.icon === 'trophy' ? (
                <TrophyIcon className="w-3 h-3" />
              ) : (
                getPartnerInitials(coopNudge.from)
              )}
            </span>
            <span className="text-[11px] font-semibold luma-title truncate">
              {coopNudge.label}
            </span>
          </button>
        )}
      </div>
    </div>
  );
});

DynamicIslandBar.displayName = 'DynamicIslandBar';
