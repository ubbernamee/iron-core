import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatedNumber } from '../../components/AnimatedNumber';
const ExerciseHistorySheet = lazy(() => import('../../components/ExerciseHistorySheet').then((m) => ({ default: m.ExerciseHistorySheet })));
const ExerciseSwapSheet = lazy(() => import('../../components/ExerciseSwapSheet').then((m) => ({ default: m.ExerciseSwapSheet })));
import { PendingSetInfo } from '../../components/DynamicIslandBar';
import type { HudTelemetryTarget } from '../../components/HudVideoRecorder';
import {
  CheckIcon,
  ChevronDownIcon,
  Cube3DIcon,
  DumbbellIcon,
  MicIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  RotateCcwIcon,
  SaveIcon,
  TrashIcon,
  CameraIcon,
  FlameIcon,
  PlayIcon,
  ShareIcon,
  VideoIcon,
} from '../../components/Icons';
import { NativeiOSBridge } from '../../engine/iosBridge';
import { DraftNumberInput } from '../../components/DraftNumberInput';
import { sanitizeNumericDraft } from '../../utils/numericInput';
import { ExerciseId, IOSSettings, MorningCheckIn, SeasonPhase, SetBlock, SetTag, TrainingProgram, WorkoutDay, WorkoutSessionRecord, WorkoutWeek } from '../../types';
import {
  FREESTYLE_QUICK_EXERCISES,
  type BlockOverride,
  type DayOverride,
  type ExtraWorkoutItem,
} from '../../utils/appHelpers';

export interface ComputedBlock extends SetBlock {
  effectivePct: number;
  weightKg: number | null;
  barbellWeight: number;
  oneRepMax: number | null;
  blockKey: string;
}

export interface ComputedDayItem {
  name: string;
  exId: ExerciseId | null;
  blocks: SetBlock[];
  isBase: boolean;
  note: string;
  exName: string;
  oneRepMax: number | null;
  isExtra: boolean;
  extraId?: string;
  rememberedWeight: number | null;
  computedBlocks: ComputedBlock[];
}

export interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
}

export interface WorkoutTabProps {
  isFreestyleMode: boolean;
  isFreestyleBuilderOpen: boolean;
  setIsFreestyleBuilderOpen: React.Dispatch<React.SetStateAction<boolean>>;
  freestyleItems: ExtraWorkoutItem[];
  setFreestyleItems: React.Dispatch<React.SetStateAction<ExtraWorkoutItem[]>>;
  fsName: string;
  setFsName: React.Dispatch<React.SetStateAction<string>>;
  fsWeight: string;
  setFsWeight: React.Dispatch<React.SetStateAction<string>>;
  fsReps: number;
  setFsReps: React.Dispatch<React.SetStateAction<number>>;
  fsSets: number;
  setFsSets: React.Dispatch<React.SetStateAction<number>>;
  handleAddFreestyleExercise: (presetName?: string) => void;
  handleSaveFreestyleAsProgram: () => void;
  activeProgram: TrainingProgram;
  weekObj: WorkoutWeek;
  dayObj: WorkoutDay;
  selectedDayIdx: number;
  dayTransitionDir: 'next' | 'prev';
  currentDayStorageKey: string;
  currentDayOverride?: DayOverride;
  readinessShift: number;
  setReadinessShift: React.Dispatch<React.SetStateAction<number>>;
  recoveryIndex: { score: number; verdict: string };
  computedDayItems: ComputedDayItem[];
  flatDaySets: PendingSetInfo[];
  nextPendingSet: PendingSetInfo | null;
  completedSets: Record<string, boolean>;
  completedSetsCount: number;
  dayTonnage: number;
  tonnageDelta: { diff: number; pct: number } | null;
  recentBurstSetKey: string | null;
  editingItemIdx: number | null;
  setEditingItemIdx: React.Dispatch<React.SetStateAction<number | null>>;
  openMenuIdx: number | null;
  setOpenMenuIdx: React.Dispatch<React.SetStateAction<number | null>>;
  expandedDoneItems: Record<string, boolean>;
  setExpandedDoneItems: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  isAddingExtraEx: boolean;
  setIsAddingExtraEx: React.Dispatch<React.SetStateAction<boolean>>;
  extraExName: string;
  setExtraExName: React.Dispatch<React.SetStateAction<string>>;
  extraExWeight: string;
  setExtraExWeight: React.Dispatch<React.SetStateAction<string>>;
  extraExReps: number;
  setExtraExReps: React.Dispatch<React.SetStateAction<number>>;
  extraExSets: number;
  setExtraExSets: React.Dispatch<React.SetStateAction<number>>;
  handleAddExtraExerciseToday: () => void;
  handleRemoveExtraExercise: (extraId: string) => void;
  handleResetDayOverrides: () => void;
  handleUpdateItemOverride: (
    itemIdx: number,
    isExtra: boolean,
    extraId: string | undefined,
    patch: { name?: string; note?: string }
  ) => void;
  handleUpdateBlockOverride: (
    itemIdx: number,
    bIdx: number,
    isExtra: boolean,
    extraId: string | undefined,
    exName: string,
    patch: BlockOverride
  ) => void;
  handleWorkoutTouchStart: (e: React.TouchEvent) => void;
  handleWorkoutTouchEnd: (e: React.TouchEvent) => void;
  toggleSet: (setKey: string, isBase: boolean, effectivePct?: number) => void;
  openHudRecorder: (custom?: Partial<HudTelemetryTarget>) => void;
  setActivePlateTarget: React.Dispatch<
    React.SetStateAction<{ weight: number; barbell: number; title: string } | null>
  >;
  setIsBarbellSheetOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setConfirmDialog: React.Dispatch<React.SetStateAction<ConfirmDialogState | null>>;
  iosSettings: IOSSettings;
  showToast: (msg: string, ms?: number) => void;
  onOpenFocus: () => void;
  onOpenDaySelector: () => void;
  onToggleFreestyle: () => void;
  onOpenFormCheck: () => void;
  onShareWorkout: () => void;
  onOpenSummary?: () => void;
  voiceActive: boolean;
  onToggleVoiceCoach: () => void;
  seasonPhase: SeasonPhase;
  morningCheckIn: MorningCheckIn | null;
  onSaveCheckIn: (ci: MorningCheckIn) => void;
  setTags: Record<string, SetTag>;
  onCycleSetTag: (setKey: string) => void;
  equipmentNotes: Record<string, string>;
  onUpdateEquipmentNote: (exName: string, note: string) => void;
  progressionStreaks: Record<string, number>;
  onApplyAutoProgression: (exName: string, exId: ExerciseId | null) => void;
  workoutSessions?: WorkoutSessionRecord[];
}

interface SwipeableSetRowProps {
  done: boolean;
  canOpenPlates: boolean;
  hapticsEnabled: boolean;
  onSwipeComplete: () => void;
  onSwipeSecondary: () => void;
  className: string;
  children: React.ReactNode;
}

const SwipeableSetRow: React.FC<SwipeableSetRowProps> = ({
  done,
  canOpenPlates,
  hapticsEnabled,
  onSwipeComplete,
  onSwipeSecondary,
  className,
  children,
}) => {
  const [offsetX, setOffsetX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startRef = useRef<{ x: number; y: number; locked: 'none' | 'h' | 'v' }>({
    x: 0,
    y: 0,
    locked: 'none',
  });
  const firedHapticRef = useRef(false);

  const onTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    startRef.current = { x: t.clientX, y: t.clientY, locked: 'none' };
    firedHapticRef.current = false;
  };

  const onTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    const dx = t.clientX - startRef.current.x;
    const dy = t.clientY - startRef.current.y;

    if (startRef.current.locked === 'none') {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.25) {
        startRef.current.locked = 'h';
        setDragging(true);
      } else {
        startRef.current.locked = 'v';
        return;
      }
    }

    if (startRef.current.locked !== 'h') return;
    e.stopPropagation();
    const clamped = Math.max(-76, Math.min(82, dx * 0.85));
    setOffsetX(clamped);

    if (Math.abs(clamped) >= 54 && !firedHapticRef.current) {
      firedHapticRef.current = true;
      NativeiOSBridge.haptic('medium', hapticsEnabled);
    } else if (Math.abs(clamped) < 44) {
      firedHapticRef.current = false;
    }
  };

  const onTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (startRef.current.locked === 'h') {
      e.stopPropagation();
      if (offsetX >= 54) {
        onSwipeComplete();
      } else if (offsetX <= -54) {
        onSwipeSecondary();
      }
    }
    startRef.current.locked = 'none';
    setDragging(false);
    setOffsetX(0);
  };

  return (
    <div className="relative overflow-hidden rounded-xl">
      {/* Left-to-right green complete backdrop */}
      {offsetX > 4 && (
        <div
          style={{ opacity: Math.min(1, offsetX / 54) }}
          className="pointer-events-none absolute inset-0 rounded-xl bg-[var(--ic-status-done-bg)] border border-[var(--ic-status-done-border)] flex items-center pl-3 text-[11px] font-semibold text-[var(--ic-status-done-ink)]"
        >
          {done ? 'Снять' : 'Зачесть'}
        </div>
      )}

      {/* Right-to-left quick action backdrop */}
      {offsetX < -4 && (
        <div
          style={{ opacity: Math.min(1, Math.abs(offsetX) / 54) }}
          className="pointer-events-none absolute inset-0 rounded-xl bg-[var(--ic-pill-bg)] border border-[var(--ic-card-active-border)] flex items-center justify-end pr-3 text-[11px] font-semibold luma-title"
        >
          {canOpenPlates ? '3D блины' : 'Изм.'}
        </div>
      )}

      <div
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        style={{
          transform: offsetX !== 0 ? `translate3d(${offsetX}px, 0, 0)` : undefined,
          transition: dragging ? 'none' : 'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className={className}
      >
        {children}
      </div>
    </div>
  );
};

export const WorkoutTab: React.FC<WorkoutTabProps> = React.memo(({
  isFreestyleMode,
  isFreestyleBuilderOpen,
  setIsFreestyleBuilderOpen,
  freestyleItems,
  setFreestyleItems,
  fsName,
  setFsName,
  fsWeight,
  setFsWeight,
  fsReps,
  setFsReps,
  fsSets,
  setFsSets,
  handleAddFreestyleExercise,
  handleSaveFreestyleAsProgram,
  activeProgram,
  weekObj,
  dayObj,
  selectedDayIdx,
  dayTransitionDir,
  currentDayStorageKey,
  currentDayOverride,
  readinessShift,
  setReadinessShift,
  recoveryIndex,
  computedDayItems,
  flatDaySets,
  nextPendingSet,
  completedSets,
  completedSetsCount,
  dayTonnage,
  tonnageDelta,
  recentBurstSetKey,
  editingItemIdx,
  setEditingItemIdx,
  openMenuIdx,
  setOpenMenuIdx,
  expandedDoneItems,
  setExpandedDoneItems,
  isAddingExtraEx,
  setIsAddingExtraEx,
  extraExName,
  setExtraExName,
  extraExWeight,
  setExtraExWeight,
  extraExReps,
  setExtraExReps,
  extraExSets,
  setExtraExSets,
  handleAddExtraExerciseToday,
  handleRemoveExtraExercise,
  handleResetDayOverrides,
  handleUpdateItemOverride,
  handleUpdateBlockOverride,
  handleWorkoutTouchStart,
  handleWorkoutTouchEnd,
  toggleSet,
  openHudRecorder,
  setActivePlateTarget,
  setIsBarbellSheetOpen,
  setConfirmDialog,
  iosSettings,
  showToast,
  onOpenFocus,
  onOpenDaySelector,
  onToggleFreestyle,
  onOpenFormCheck,
  onShareWorkout,
  onOpenSummary,
  voiceActive,
  onToggleVoiceCoach,
  seasonPhase = 'maintain',
  morningCheckIn = null,
  onSaveCheckIn,
  setTags = {},
  onCycleSetTag,
  equipmentNotes = {},
  onUpdateEquipmentNote,
  progressionStreaks = {},
  onApplyAutoProgression,
  workoutSessions = [],
}) => {
  const [historyExerciseName, setHistoryExerciseName] = useState<string | null>(null);
  const [swapTarget, setSwapTarget] = useState<{ idx: number; isExtra: boolean; extraId?: string; name: string; refWeight?: number } | null>(null);
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [draftSleep, setDraftSleep] = useState<number>(morningCheckIn?.sleepHours ?? 7.5);
  const [draftEnergy, setDraftEnergy] = useState<number>(morningCheckIn?.energy ?? 4);
  const [editingNoteEx, setEditingNoteEx] = useState<string | null>(null);
  const [draftNoteText, setDraftNoteText] = useState<string>('');
  const todayIsoStr = new Date().toISOString().slice(0, 10);
  const hasTodayCheckIn = morningCheckIn?.date === todayIsoStr;
  const [showWarmup, setShowWarmup] = useState(false);
  const [showMoreTools, setShowMoreTools] = useState(false);
  const [headerCollapsed, setHeaderCollapsed] = useState(false);
  const heroTitleRef = useRef<HTMLHeadingElement | null>(null);
  const exerciseCardRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const prevActiveItemIdxRef = useRef<number | null>(null);

  useEffect(() => {
    const curIdx = nextPendingSet ? nextPendingSet.itemIdx : null;
    if (
      curIdx !== null &&
      prevActiveItemIdxRef.current !== null &&
      curIdx !== prevActiveItemIdxRef.current
    ) {
      const targetEl = exerciseCardRefs.current[curIdx];
      if (targetEl) {
        window.setTimeout(() => {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 240);
      }
    }
    prevActiveItemIdxRef.current = curIdx;
  }, [nextPendingSet?.itemIdx]);

  const rawDayTitle = isFreestyleMode ? 'Свободная тренировка' : dayObj.title;
  const parenMatch = rawDayTitle.match(/\(([^)]+)\)/);
  const heroTitle = isFreestyleMode
    ? 'Свободная тренировка'
    : parenMatch
    ? parenMatch[1].replace(/\s*\|\s*/g, ' · ')
    : rawDayTitle;

  useEffect(() => {
    const el = heroTitleRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        const passed = !entries[0]?.isIntersecting && window.scrollY > 170;
        setHeaderCollapsed(passed);
      },
      { threshold: 0, rootMargin: '-175px 0px 0px 0px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [heroTitle]);
  const hasWarmup = !isFreestyleMode && Boolean(dayObj.warmup && dayObj.warmup.length > 0);
  const progressPct = flatDaySets.length > 0 ? Math.round((completedSetsCount / flatDaySets.length) * 100) : 0;
  const prevProgressRef = useRef<number>(progressPct);
  const [completionPulse, setCompletionPulse] = useState<boolean>(false);

  useEffect(() => {
    if (prevProgressRef.current < 100 && progressPct === 100 && flatDaySets.length > 0) {
      setCompletionPulse(true);
      NativeiOSBridge.haptic('success', iosSettings.hapticsEnabled);
      const tHaptic = window.setTimeout(() => {
        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
      }, 150);
      const tPulse = window.setTimeout(() => setCompletionPulse(false), 1100);
      prevProgressRef.current = progressPct;
      return () => {
        window.clearTimeout(tHaptic);
        window.clearTimeout(tPulse);
      };
    }
    prevProgressRef.current = progressPct;
  }, [progressPct, flatDaySets.length, iosSettings.hapticsEnabled]);

  const compactHeaderPortal =
    typeof document !== 'undefined'
      ? createPortal(
          <div
            aria-hidden={!headerCollapsed}
            className={`ic-compact-header fixed top-[calc(max(0.8rem,var(--sat))+2.85rem)] left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-xl pointer-events-none ${
              headerCollapsed ? 'is-visible' : ''
            }`}
          >
            <div className={`${headerCollapsed ? 'pointer-events-auto' : 'pointer-events-none'} ic-compact-header-pill rounded-2xl px-3.5 py-2 flex items-center justify-between gap-3`}>
              <div className="min-w-0">
                <div className="text-xs font-semibold luma-title truncate">{heroTitle}</div>
                <div className="ic-bar-track ic-bar-track--sm w-24 mt-1">
                  <div
                    style={
                      {
                        '--ic-p': `${Math.max(0, Math.min(1, progressPct / 100))}`,
                        '--ic-bar-color': 'var(--ic-accent)',
                      } as React.CSSProperties
                    }
                    className={`ic-bar-fill ${progressPct <= 0 ? '' : progressPct >= 100 ? 'is-full' : 'is-drift'}`}
                  />
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono tabular text-[11px] font-semibold text-[var(--ic-status-done-ink)]">
                  {completedSetsCount}/{flatDaySets.length}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    onOpenFocus();
                  }}
                  className="ic-press-sm luma-primary-btn px-2.5 py-1 rounded-lg text-[11px] font-semibold"
                >
                  Зал
                </button>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
          <div className="max-w-3xl mx-auto space-y-3 mt-1">
            {/* Collapsing Large Title -> Compact Floating Header (portaled to escape stage transforms) */}
            {compactHeaderPortal}
            {/* Collapsible Freestyle Builder */}
            {isFreestyleMode && isFreestyleBuilderOpen && (
              <div className="animate-cascade slate-card rounded-[24px] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-300">Добавить в свободную тренировку</span>
                  <button
                    onClick={() => setIsFreestyleBuilderOpen(false)}
                    className="text-[11px] luma-muted hover:luma-title"
                  >
                    Готово
                  </button>
                </div>

                <div className="space-y-2">
                  <input
                    type="text"
                    placeholder="Название упражнения (напр. Жим гантелей)"
                    value={fsName}
                    onChange={(e) => setFsName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddFreestyleExercise()}
                    className="w-full slate-well rounded-xl px-3 py-2 text-xs luma-title focus:outline-none"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <div className="slate-well rounded-xl px-2.5 py-1.5">
                      <span className="text-[10px] luma-muted block">Вес (кг)</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="0"
                        value={fsWeight}
                        onChange={(e) => setFsWeight(sanitizeNumericDraft(e.target.value, true))}
                        className="w-full bg-transparent font-mono tabular-nums text-base font-bold luma-title focus:outline-none"
                      />
                    </div>
                    <div className="slate-well rounded-xl px-2.5 py-1.5">
                      <span className="text-[10px] luma-muted block">Повторы</span>
                      <DraftNumberInput
                        allowDecimal={false}
                        integer
                        min={1}
                        max={200}
                        fallback={fsReps}
                        value={fsReps}
                        onCommit={(val) => setFsReps(val)}
                        className="w-full bg-transparent font-mono text-base font-bold luma-title focus:outline-none"
                      />
                    </div>
                    <div className="slate-well rounded-xl px-2.5 py-1.5">
                      <span className="text-[10px] luma-muted block">Подходы</span>
                      <DraftNumberInput
                        allowDecimal={false}
                        integer
                        min={1}
                        max={12}
                        fallback={fsSets}
                        value={fsSets}
                        onCommit={(val) => setFsSets(val)}
                        className="w-full bg-transparent font-mono text-base font-bold luma-title focus:outline-none"
                      />
                    </div>
                  </div>
                  <button
                    onClick={() => handleAddFreestyleExercise()}
                    className="w-full py-2.5 rounded-xl luma-primary-btn text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
                  >
                    <PlusIcon className="w-3.5 h-3.5" />
                    <span>Добавить упражнение</span>
                  </button>
                </div>

                <div className="pt-2 border-t border-[var(--ic-card-border)]">
                  <div className="text-[10px] uppercase tracking-wider luma-muted mb-1.5">
                    Быстро в 1 тап:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {FREESTYLE_QUICK_EXERCISES.map((exTitle) => (
                      <button
                        key={exTitle}
                        onClick={() => handleAddFreestyleExercise(exTitle)}
                        className="px-2.5 py-1 rounded-lg luma-surface-tile border border-[var(--ic-card-border)] text-[11px] luma-title active:scale-95"
                      >
                        + {exTitle}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--ic-card-border)]">
                  <button
                    disabled={freestyleItems.length === 0}
                    onClick={handleSaveFreestyleAsProgram}
                    className="py-2 rounded-xl ic-mono-btn text-[11px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-40 active:scale-95"
                  >
                    <SaveIcon className="w-3.5 h-3.5" />
                    <span>В программы</span>
                  </button>
                  <button
                    disabled={freestyleItems.length === 0}
                    onClick={() => {
                      setConfirmDialog({
                        title: 'Очистить тренировку?',
                        message: 'Все упражнения текущей свободной тренировки будут удалены.',
                        confirmLabel: 'Очистить',
                        danger: true,
                        onConfirm: () => {
                          setConfirmDialog(null);
                          setFreestyleItems([]);
                          showToast('Свободная тренировка очищена');
                        },
                      });
                    }}
                    className="py-2 rounded-xl luma-surface-tile luma-muted hover:text-rose-300 text-[11px] font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40 active:scale-95"
                  >
                    <TrashIcon className="w-3.5 h-3.5" />
                    <span>Очистить</span>
                  </button>
                </div>
              </div>
            )}

            {/* ================= LUMA-STYLE CLEAN SESSION HEADER ================= */}
            <section
              className="animate-cascade pt-1 pb-3 space-y-4 border-b ic-hairline-divider"
              style={{ animationDelay: '20ms' }}
              onTouchStart={handleWorkoutTouchStart}
              onTouchEnd={handleWorkoutTouchEnd}
            >
              {/* Title & Clean Meta */}
              <div className="space-y-1.5 px-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="luma-muted text-xs font-medium">
                    {isFreestyleMode
                      ? 'Свободный режим'
                      : `${activeProgram.title} · Нед ${weekObj.week} · ${dayObj.day}`}
                  </span>
                  <span className="text-xs font-medium text-[var(--ic-status-done-ink)] tabular-nums">
                    {completedSetsCount} из {flatDaySets.length}
                  </span>
                </div>

                <h2 ref={heroTitleRef} className="luma-title text-[26px] sm:text-[29px] font-semibold tracking-[-0.035em] leading-[1.12]">
                  {heroTitle}
                </h2>

                <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                  <div className="luma-muted flex items-center gap-2 text-xs">
                    <span>
                      Тоннаж{' '}
                      <strong className="luma-title font-mono tabular font-semibold">
                        <AnimatedNumber value={dayTonnage} /> кг
                      </strong>
                    </span>
                    {tonnageDelta && (
                      <span className="font-mono tabular text-[var(--ic-status-done-ink)] font-medium">
                        {tonnageDelta.diff >= 0 ? `+${tonnageDelta.diff}` : tonnageDelta.diff}
                      </span>
                    )}
                    <span className="opacity-35">·</span>
                    <span>Готовность {recoveryIndex.score}%</span>
                    <span className="opacity-35">·</span>
                    <span>
                      {seasonPhase === 'bulk' ? 'Набор' : seasonPhase === 'cut' ? 'Сушка' : 'Норма'}
                    </span>
                  </div>

                  {!isFreestyleMode && (() => {
                    const readinessOpts = [
                      { label: '-2.5%', val: -2.5 },
                      { label: '0%', val: 0 },
                      { label: '+2.5%', val: 2.5 },
                    ] as const;
                    const activeReadinessIdx = readinessOpts.findIndex((o) => o.val === readinessShift);
                    return (
                      <div className="ic-readiness-dial relative inline-grid grid-cols-3 p-0.5 rounded-full">
                        {activeReadinessIdx >= 0 && (
                          <div
                            aria-hidden="true"
                            style={{
                              width: 'calc((100% - 4px) / 3)',
                              transform: `translate3d(${activeReadinessIdx * 100}%, 0, 0)`,
                            }}
                            className="ic-segmented-thumb pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 rounded-full ic-mono-pill-active"
                          />
                        )}
                        {readinessOpts.map((opt) => {
                          const active = readinessShift === opt.val;
                          return (
                            <button
                              key={opt.val}
                              type="button"
                              onClick={() => {
                                NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                                setReadinessShift(opt.val);
                              }}
                              className={`ic-press-sm relative z-10 px-2.5 py-0.5 rounded-full text-[11px] font-medium tabular-nums text-center whitespace-nowrap transition-colors ${
                                active
                                  ? 'luma-title font-semibold'
                                  : 'luma-muted hover:opacity-100'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>

                {/* Continuous smooth progress bar with shadow sheen */}
                <div className="ic-bar-track w-full mt-2.5">
                  <div
                    style={
                      {
                        '--ic-p': `${Math.max(0, Math.min(1, progressPct / 100))}`,
                        '--ic-bar-color': 'var(--ic-accent)',
                      } as React.CSSProperties
                    }
                    className={`ic-bar-fill ${progressPct <= 0 ? '' : progressPct >= 100 ? 'is-full' : 'is-drift'}`}
                  >
                    {completionPulse && <span className="ic-bar-sheen" />}
                  </div>
                </div>
              </div>

              {/* ================= NATIVE iOS HORIZONTAL ACTION ROW ================= */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-tour="gym-focus-btn"
                  onClick={() => {
                    NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
                    onOpenFocus();
                  }}
                  className="luma-primary-btn flex-1 h-11 px-4 rounded-xl inline-flex items-center justify-center gap-2 text-[13px] font-semibold active:scale-[0.98] transition-transform"
                >
                  <PlayIcon className="w-3.5 h-3.5 fill-current" />
                  <span>Режим зала</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    if (isFreestyleMode) {
                      setIsFreestyleBuilderOpen((v) => !v);
                    } else {
                      onOpenDaySelector();
                    }
                  }}
                  className="ic-tactile luma-surface-tile h-11 px-4 rounded-xl inline-flex items-center justify-center gap-1.5 text-[13px] font-medium shrink-0"
                >
                  <span>{isFreestyleMode ? '+ Упражн.' : 'План дня'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    setShowMoreTools((v) => !v);
                  }}
                  className={`ic-tactile h-11 w-11 rounded-xl border inline-flex items-center justify-center shrink-0 ${
                    showMoreTools
                      ? 'luma-surface-tile-active'
                      : 'luma-surface-tile'
                  }`}
                  title="Инструменты"
                  aria-label="Инструменты"
                >
                  <MoreHorizontalIcon className="w-4 h-4" />
                </button>
              </div>

              {/* Smooth GPU Accordion for Secondary Tools Drawer */}
              <div className={`ic-accordion ${showMoreTools ? 'is-open' : ''}`} aria-hidden={!showMoreTools}>
                <div className="ic-accordion-inner">
                  <div className="slate-card rounded-2xl p-2.5 grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {hasWarmup && (
                    <button
                      type="button"
                      onClick={() => {
                        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                        setShowWarmup((v) => !v);
                      }}
                      className={`ic-tactile py-2 px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 ${
                        showWarmup ? 'luma-primary-btn' : 'luma-surface-tile'
                      }`}
                    >
                      <span>Разминка</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreTools(false);
                      onToggleFreestyle();
                    }}
                    className={`ic-tactile py-2 px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 ${
                      isFreestyleMode ? 'luma-primary-btn' : 'luma-surface-tile'
                    }`}
                  >
                    <FlameIcon className="w-3.5 h-3.5" />
                    <span>Свободная</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreTools(false);
                      openHudRecorder();
                    }}
                    className="luma-surface-tile py-2 px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 active:scale-95"
                  >
                    <VideoIcon className="w-3.5 h-3.5" />
                    <span>Видео</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreTools(false);
                      onToggleVoiceCoach();
                    }}
                    className={`ic-tactile py-2 px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 ${
                      voiceActive
                        ? 'bg-[var(--ic-status-danger-bg)] text-[var(--ic-status-danger-ink)] border border-[var(--ic-status-danger-border)]'
                        : 'luma-surface-tile'
                    }`}
                  >
                    <MicIcon className="w-3.5 h-3.5" />
                    <span>{voiceActive ? 'Голос: Вкл' : 'Голос'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreTools(false);
                      NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
                      onOpenFormCheck();
                    }}
                    className="luma-surface-tile py-2 px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 active:scale-95"
                  >
                    <CameraIcon className="w-3.5 h-3.5" />
                    <span>Разбор техники</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreTools(false);
                      if (onOpenSummary) onOpenSummary();
                      else void onShareWorkout();
                    }}
                    className="luma-surface-tile py-2 px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 active:scale-95"
                  >
                    <ShareIcon className="w-3.5 h-3.5" />
                    <span>Итоги</span>
                  </button>
                  {!isFreestyleMode && currentDayOverride && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreTools(false);
                        handleResetDayOverrides();
                      }}
                      className="luma-surface-tile py-2 px-3 rounded-xl text-[var(--ic-status-warn-ink)] text-xs font-medium flex items-center justify-center gap-1.5 active:scale-95"
                    >
                      <RotateCcwIcon className="w-3.5 h-3.5" />
                      <span>Сброс дня</span>
                    </button>
                  )}
                  </div>
                </div>
              </div>

              {/* Collapsible Warmup Card (Smooth Accordion) */}
              {hasWarmup && dayObj.warmup && (
                <div className={`ic-accordion ${showWarmup ? 'is-open' : ''}`} aria-hidden={!showWarmup}>
                  <div className="ic-accordion-inner">
                    <div className="slate-card rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="luma-title text-xs font-semibold">Разминка</span>
                    <button
                      type="button"
                      onClick={() => setShowWarmup(false)}
                      className="text-xs luma-muted hover:text-[var(--ic-ink)] transition-colors"
                    >
                      Скрыть
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {dayObj.warmup.map((wLine, wIdx) => (
                      <span
                        key={wIdx}
                        className="luma-surface-tile px-3 py-1.5 rounded-xl text-xs"
                      >
                        {wLine}
                      </span>
                    ))}
                  </div>
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* ================= LUMA STACKED EXERCISE CARDS (Select Ticket style) ================= */}
            <div
              className="animate-cascade"
              style={{ animationDelay: '60ms' }}
              onTouchStart={handleWorkoutTouchStart}
              onTouchEnd={handleWorkoutTouchEnd}
            >
              <div
                key={`${isFreestyleMode ? 'free' : activeProgram.id}-${weekObj.week}-${selectedDayIdx}`}
                className={dayTransitionDir === 'next' ? 'animate-day-next' : 'animate-day-prev'}
              >
                <div className="space-y-3">
                  {computedDayItems.length === 0 && (
                    <div className="py-10 px-6 text-center flex flex-col items-center">
                      <div className="w-11 h-11 rounded-2xl bg-white/[0.04] border border-white/[0.07] flex items-center justify-center luma-muted mb-3">
                        <DumbbellIcon className="w-5 h-5" />
                      </div>
                      <div className="text-sm font-semibold luma-title">Тренировка пока пуста</div>
                      <p className="text-xs luma-muted mt-1 max-w-[240px]">
                        Добавь первое упражнение, чтобы начать считать подходы и тоннаж.
                      </p>
                      {isFreestyleMode && (
                        <button
                          onClick={() => setIsFreestyleBuilderOpen(true)}
                          className="mt-4 px-4 py-2.5 rounded-xl luma-primary-btn text-xs font-semibold inline-flex items-center gap-1.5 active:scale-95 transition-transform"
                        >
                          <PlusIcon className="w-3.5 h-3.5" />
                          <span>Добавить упражнение</span>
                        </button>
                      )}
                    </div>
                  )}

                  {computedDayItems.map((item, idx) => {
                    const isCurrentItem = nextPendingSet?.itemIdx === idx;
                    const isEditingThis = editingItemIdx === idx;
                    const isMenuOpen = openMenuIdx === idx;
                    const hasFocusedCard = editingItemIdx !== null || openMenuIdx !== null;
                    const isDimmedByFocus = hasFocusedCard && !isEditingThis && !isMenuOpen;
                    const itemCollapseKey = `${currentDayStorageKey}-${item.extraId || idx}`;
                    const allBlocksDone =
                      item.computedBlocks.length > 0 &&
                      item.computedBlocks.every((b) =>
                        Array.from({ length: b.sets }).every((_, sIdx) => Boolean(completedSets[`${b.blockKey}-s${sIdx}`]))
                      );

                    const totalItemSets = item.computedBlocks.reduce((acc, b) => acc + b.sets, 0);
                    const itemTonnage = Math.round(
                      item.computedBlocks.reduce(
                        (acc, b) => acc + (b.weightKg ? b.weightKg * b.reps * b.sets : 0),
                        0
                      )
                    );

                    // Auto-collapse completed exercise into 1 sleek line
                    if (allBlocksDone && !expandedDoneItems[itemCollapseKey] && !isEditingThis) {
                      return (
                        <button
                          key={item.extraId || idx}
                          onClick={() => {
                            NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                            setExpandedDoneItems((prev) => ({ ...prev, [itemCollapseKey]: true }));
                          }}
                          className={`ic-done-collapse ic-tactile w-full slate-card rounded-2xl px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-white/[0.06] ${isDimmedByFocus ? 'opacity-40 scale-[0.992]' : ''}`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-5 h-5 rounded-full bg-emerald-400/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0">
                              <CheckIcon className="w-3 h-3" />
                            </span>
                            <span className="text-xs font-medium luma-muted line-through truncate">
                              {idx + 1}. {item.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 font-mono text-[11px] luma-muted">
                            <span>
                              {totalItemSets} подх.{itemTonnage > 0 ? ` · ${itemTonnage} кг` : ''}
                            </span>
                            <ChevronDownIcon className="w-3.5 h-3.5" />
                          </div>
                        </button>
                      );
                    }

                    return (
                      <div
                        key={item.extraId || idx}
                        data-tour={idx === 0 ? 'workout-card' : undefined}
                        ref={(el) => {
                          exerciseCardRefs.current[idx] = el;
                        }}
                        style={{ animationDelay: `${Math.min(idx, 5) * 32}ms` }}
                        className={`ic-card-stagger slate-card perf-card rounded-[20px] p-4 transition-[transform,opacity,border-color] duration-300 ${
                          isDimmedByFocus
                            ? 'opacity-45 scale-[0.992]'
                            : isEditingThis || isMenuOpen
                            ? 'ic-active-exercise opacity-100'
                            : isCurrentItem
                            ? 'ic-active-exercise'
                            : !allBlocksDone && nextPendingSet
                            ? 'opacity-85 hover:opacity-100'
                            : 'opacity-100'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            {isEditingThis ? (
                              <input
                                type="text"
                                value={item.name}
                                onChange={(e) =>
                                  handleUpdateItemOverride(idx, item.isExtra, item.extraId, {
                                    name: e.target.value,
                                  })
                                }
                                className="w-full slate-well rounded-xl px-2.5 py-1.5 text-sm font-semibold luma-title focus:outline-none"
                              />
                            ) : (
                              <div className="flex items-baseline gap-2 flex-wrap">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                                    setHistoryExerciseName(item.name);
                                  }}
                                  title="История и рекорд упражнения"
                                  className="ic-tactile text-left text-[16px] font-semibold tracking-[-0.02em] luma-title leading-snug hover:opacity-80"
                                >
                                  {item.name}
                                </button>
                                {!item.isBase && item.rememberedWeight && (
                                  <span className="px-2 py-0.5 text-[10px] font-mono rounded-full bg-emerald-500/10 text-emerald-400">
                                    прошл. {item.rememberedWeight} кг
                                  </span>
                                )}
                              </div>
                            )}
                            {item.note && !isEditingThis && (
                              <p className="text-[12px] luma-muted mt-0.5 leading-snug">{item.note}</p>
                            )}
                            {!isEditingThis &&
                              ((progressionStreaks[item.name] || 0) >= 2 ||
                                editingNoteEx === item.name ||
                                Boolean(equipmentNotes[item.name])) && (
                                <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                                  {(progressionStreaks[item.name] || 0) >= 2 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        NativeiOSBridge.haptic('success', iosSettings.hapticsEnabled);
                                        onApplyAutoProgression(item.name, item.exId);
                                      }}
                                      className="px-2 py-0.5 rounded-full bg-[var(--ic-accent)] text-[var(--ic-accent-fg)] font-mono text-[10px] font-bold active:scale-95 transition-transform"
                                      title="Последние подходы были лёгкими — поднять вес"
                                    >
                                      +2.5 кг · Прогрессия
                                    </button>
                                  )}
                                  {editingNoteEx === item.name ? (
                                    <div className="flex items-center gap-1 w-full max-w-[260px]">
                                      <input
                                        type="text"
                                        autoFocus
                                        placeholder="Напр. стойка 5, скамья 30°"
                                        value={draftNoteText}
                                        onChange={(e) => setDraftNoteText(e.target.value)}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') {
                                            onUpdateEquipmentNote(item.name, draftNoteText);
                                            setEditingNoteEx(null);
                                          }
                                        }}
                                        className="flex-1 luma-surface-tile rounded-lg px-2 py-1 text-[11px] luma-title focus:outline-none"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onUpdateEquipmentNote(item.name, draftNoteText);
                                          setEditingNoteEx(null);
                                        }}
                                        className="ic-mono-btn px-2.5 py-1 rounded-lg text-[10px] font-semibold"
                                      >
                                        Ок
                                      </button>
                                    </div>
                                  ) : equipmentNotes[item.name] ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                                        setDraftNoteText(equipmentNotes[item.name] || '');
                                        setEditingNoteEx(item.name);
                                      }}
                                      className="text-[10.5px] luma-muted hover:opacity-100 truncate max-w-[240px]"
                                    >
                                      Снаряд: {equipmentNotes[item.name]}
                                    </button>
                                  ) : null}
                                </div>
                              )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {allBlocksDone && (
                              <button
                                type="button"
                                onClick={() => {
                                  NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                                  setExpandedDoneItems((prev) => ({ ...prev, [itemCollapseKey]: false }));
                                }}
                                className="px-2 h-8 rounded-full luma-surface-tile text-[10px] font-mono text-emerald-400"
                              >
                                Свернуть
                              </button>
                            )}
                            {!isEditingThis &&
                              item.computedBlocks.some((b) => b.weightKg && b.weightKg >= 20) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                                    const wBlock = item.computedBlocks.find(
                                      (b) => b.weightKg && b.weightKg >= 20
                                    );
                                    if (wBlock && wBlock.weightKg) {
                                      setActivePlateTarget({
                                        weight: wBlock.weightKg,
                                        barbell: wBlock.barbellWeight || 20,
                                        title: `${item.name} · ${
                                          wBlock.effectivePct > 0 ? `${wBlock.effectivePct}% × ` : ''
                                        }${wBlock.reps} повт.`,
                                      });
                                      setIsBarbellSheetOpen(true);
                                    }
                                  }}
                                  title="3D-сборка штанги"
                                  aria-label="3D-сборка штанги"
                                  className="w-8 h-8 rounded-full luma-surface-tile luma-title flex items-center justify-center active:scale-90 transition-transform"
                                >
                                  <Cube3DIcon className="w-3.5 h-3.5" />
                                </button>
                              )}
                            {isEditingThis ? (
                              <button
                                type="button"
                                onClick={() => {
                                  NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                                  setEditingItemIdx(null);
                                }}
                                className="px-2.5 h-8 rounded-full ic-mono-pill-active luma-title text-xs font-semibold flex items-center gap-1 active:scale-90"
                              >
                                <CheckIcon className="w-3.5 h-3.5" />
                                <span>Готово</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                                  setOpenMenuIdx(isMenuOpen ? null : idx);
                                }}
                                className={`w-8 h-8 rounded-full flex items-center justify-center active:scale-90 transition-colors ${
                                  isMenuOpen
                                    ? 'ic-mono-pill-active luma-title'
                                    : 'luma-muted hover:opacity-100 hover:bg-white/[0.06]'
                                }`}
                                title="Действия"
                                aria-label="Действия"
                              >
                                <MoreHorizontalIcon className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Compact ••• Overflow Menu (All secondary actions tucked cleanly away) */}
                        {isMenuOpen && !isEditingThis && (
                          <div className="mt-2.5 p-1.5 rounded-2xl slate-well border border-[var(--ic-card-border)] flex items-center flex-wrap gap-1.5 animate-cascade">
                            <button
                              type="button"
                              onClick={() => {
                                NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                                setOpenMenuIdx(null);
                                setSwapTarget({
                                  idx,
                                  isExtra: Boolean(item.isExtra),
                                  extraId: item.extraId,
                                  name: item.name,
                                  refWeight: item.rememberedWeight || undefined,
                                });
                              }}
                              className="px-2.5 py-1.5 rounded-full luma-primary-btn text-[11px] font-semibold inline-flex items-center gap-1.5 active:scale-95"
                            >
                              <span>⇄ Заменить</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuIdx(null);
                                setHistoryExerciseName(item.name);
                              }}
                              className="px-2.5 py-1.5 rounded-full ic-mono-btn text-[11px] font-medium inline-flex items-center gap-1.5 active:scale-95"
                            >
                              <span>История и PR</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuIdx(null);
                                setDraftNoteText(equipmentNotes[item.name] || '');
                                setEditingNoteEx(item.name);
                              }}
                              className="px-2.5 py-1.5 rounded-full ic-mono-btn text-[11px] font-medium inline-flex items-center gap-1.5 active:scale-95"
                            >
                              <span>{equipmentNotes[item.name] ? 'Снаряд' : '+ Заметка'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuIdx(null);
                                setEditingItemIdx(idx);
                              }}
                              className="px-2.5 py-1.5 rounded-full ic-mono-btn text-[11px] font-medium inline-flex items-center gap-1.5 active:scale-95"
                            >
                              <PencilIcon className="w-3 h-3 opacity-80" />
                              <span>Изменить</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuIdx(null);
                                const firstB = item.computedBlocks[0];
                                openHudRecorder({
                                  exerciseName: item.name,
                                  weightKg: firstB?.weightKg ?? null,
                                  reps: firstB?.reps || 1,
                                  setNumber: 1,
                                  effectivePct: firstB?.effectivePct || 0,
                                });
                              }}
                              className="px-2.5 py-1.5 rounded-full ic-mono-btn text-[11px] font-medium inline-flex items-center gap-1.5 active:scale-95"
                            >
                              <VideoIcon className="w-3 h-3 opacity-80" />
                              <span>Видео</span>
                            </button>
                            {item.isExtra && item.extraId && (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuIdx(null);
                                  handleRemoveExtraExercise(item.extraId!);
                                }}
                                className="px-2.5 py-1.5 rounded-full bg-[var(--ic-status-danger-bg)] border border-[var(--ic-status-danger-border)] text-[var(--ic-status-danger-ink)] text-[11px] font-semibold inline-flex items-center gap-1.5 ml-auto active:scale-95"
                              >
                                <TrashIcon className="w-3 h-3" />
                                <span>Удалить</span>
                              </button>
                            )}
                          </div>
                        )}

                        <div className="mt-3.5 space-y-3">
                          {item.computedBlocks.map((b, bIdx) => (
                            <div
                              key={bIdx}
                              className={bIdx > 0 ? 'pt-3 border-t border-[var(--ic-divider)]' : ''}
                            >
                              {(item.computedBlocks.length > 1 || b.effectivePct > 0) && (
                                <div className="flex items-center justify-between gap-2 mb-2 px-1">
                                  <span className="luma-muted text-xs font-medium tabular-nums">
                                    {b.effectivePct > 0
                                      ? `${b.effectivePct}% · ${b.sets}×${b.reps}`
                                      : `${b.sets}×${b.reps}`}
                                  </span>
                                  {b.weightKg && b.weightKg >= 20 && (
                                    <button
                                      type="button"
                                      data-tour={
                                        idx ===
                                          computedDayItems.findIndex((it) =>
                                            it.computedBlocks.some((bl) => Boolean(bl.weightKg && bl.weightKg >= 20))
                                          ) &&
                                        bIdx ===
                                          item.computedBlocks.findIndex((bl) => Boolean(bl.weightKg && bl.weightKg >= 20))
                                          ? 'plates-btn'
                                          : undefined
                                      }
                                      onClick={() => {
                                        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                                        setActivePlateTarget({
                                          weight: b.weightKg!,
                                          barbell: b.barbellWeight || 20,
                                          title: `${item.name} · ${b.effectivePct > 0 ? `${b.effectivePct}% × ` : ''}${b.reps} повт.`,
                                        });
                                        setIsBarbellSheetOpen(true);
                                      }}
                                      className="luma-muted hover:opacity-100 text-[11px] font-medium inline-flex items-center gap-1 transition-opacity"
                                    >
                                      <Cube3DIcon className="w-3 h-3" />
                                      <span>Блины и 3D</span>
                                    </button>
                                  )}
                                </div>
                              )}

                              {isEditingThis && (
                                <div
                                  className="grid grid-cols-3 gap-2 mb-2.5 p-2.5 rounded-xl slate-well"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div>
                                    <span className="text-[10px] luma-muted block">Вес (кг)</span>
                                    <DraftNumberInput
                                      allowDecimal
                                      min={0}
                                      max={600}
                                      value={b.weightKg}
                                      placeholder="0"
                                      onEmptyBlur={() =>
                                        handleUpdateBlockOverride(idx, bIdx, item.isExtra, item.extraId, item.name, {
                                          weightKg: null,
                                        })
                                      }
                                      onCommit={(val) =>
                                        handleUpdateBlockOverride(idx, bIdx, item.isExtra, item.extraId, item.name, {
                                          weightKg: val <= 0 ? null : val,
                                        })
                                      }
                                      className="w-full bg-transparent font-mono text-base font-bold luma-title focus:outline-none"
                                    />
                                  </div>
                                  <div>
                                    <span className="text-[10px] luma-muted block">Повторы</span>
                                    <DraftNumberInput
                                      allowDecimal={false}
                                      integer
                                      min={1}
                                      max={200}
                                      fallback={b.reps}
                                      value={b.reps}
                                      onCommit={(val) =>
                                        handleUpdateBlockOverride(idx, bIdx, item.isExtra, item.extraId, item.name, {
                                          reps: val,
                                        })
                                      }
                                      className="w-full bg-transparent font-mono text-base font-bold luma-title focus:outline-none"
                                    />
                                  </div>
                                  <div>
                                    <span className="text-[10px] luma-muted block">Подходы</span>
                                    <div className="flex items-center gap-1.5 mt-0.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateBlockOverride(idx, bIdx, item.isExtra, item.extraId, item.name, {
                                            sets: b.sets - 1,
                                          })
                                        }
                                        className="w-6 h-6 rounded-lg luma-surface-tile font-mono text-xs font-bold"
                                      >
                                        -
                                      </button>
                                      <span className="font-mono text-xs font-bold luma-title">{b.sets}</span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateBlockOverride(idx, bIdx, item.isExtra, item.extraId, item.name, {
                                            sets: b.sets + 1,
                                          })
                                        }
                                        className="w-6 h-6 rounded-lg luma-surface-tile font-mono text-xs font-bold"
                                      >
                                        +
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              )}

                              {/* Surgical Native iOS Set Table (Zero Empty Canyon) */}
                              <div className="space-y-1.5">
                                <div className="grid grid-cols-[26px_minmax(0,1.18fr)_minmax(0,0.82fr)_40px] items-center gap-2 px-1 pb-1 border-b ic-hairline-divider text-[10.5px] font-mono uppercase tracking-[0.06em] luma-muted opacity-75">
                                  <span className="text-center">#</span>
                                  <span className="text-center">Вес</span>
                                  <span className="text-center">Повт</span>
                                  <span className="text-center"></span>
                                </div>

                                {Array.from({ length: b.sets }).map((_, sIdx) => {
                                  const setKey = `${b.blockKey}-s${sIdx}`;
                                  const done = Boolean(completedSets[setKey]);
                                  const isNextFocus = nextPendingSet?.setKey === setKey;
                                  const showBurst = recentBurstSetKey === setKey;
                                  return (
                                    <SwipeableSetRow
                                      key={sIdx}
                                      done={done}
                                      canOpenPlates={Boolean(b.weightKg && b.weightKg >= 20)}
                                      hapticsEnabled={iosSettings.hapticsEnabled}
                                      onSwipeComplete={() => toggleSet(setKey, item.isBase, b.effectivePct)}
                                      onSwipeSecondary={() => {
                                        if (b.weightKg && b.weightKg >= 20) {
                                          setActivePlateTarget({
                                            weight: b.weightKg,
                                            barbell: b.barbellWeight || 20,
                                            title: `${item.name} · Подход #${sIdx + 1}`,
                                          });
                                          setIsBarbellSheetOpen(true);
                                        } else {
                                          setEditingItemIdx(idx);
                                        }
                                      }}
                                      className={`native-set-row relative overflow-hidden grid grid-cols-[26px_minmax(0,1.18fr)_minmax(0,0.82fr)_40px] items-center gap-2 px-1 py-1 rounded-xl transition-colors ${
                                        done
                                          ? 'native-set-row-done'
                                          : isNextFocus
                                          ? 'native-set-row-next'
                                          : ''
                                      } ${showBurst ? 'ic-set-lock-flash' : ''}`}
                                    >
                                      {/* Set index / clickable Set Type tag (W=Warmup, D=Drop, F=Failure) */}
                                      {(() => {
                                        const tag = setTags[setKey] || 'working';
                                        const tagLabel =
                                          tag === 'warmup' ? 'W' : tag === 'drop' ? 'D' : tag === 'failure' ? 'F' : String(sIdx + 1);
                                        const tagClass =
                                          tag === 'warmup'
                                            ? 'bg-[var(--ic-status-warn-bg)] text-[var(--ic-status-warn-ink)] font-bold'
                                            : tag === 'drop'
                                            ? 'ic-mono-pill-active ic-signal-text font-bold'
                                            : tag === 'failure'
                                            ? 'bg-[var(--ic-status-danger-bg)] text-[var(--ic-status-danger-ink)] font-bold'
                                            : done
                                            ? 'text-[var(--ic-status-done-ink)]'
                                            : isNextFocus
                                            ? 'luma-title'
                                            : 'luma-muted';
                                        return (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                                              onCycleSetTag(setKey);
                                            }}
                                            title="Тип подхода: Рабочий / Разминка (W) / Дроп (D) / Отказ (F)"
                                            className={`w-6 h-6 rounded-md flex items-center justify-center font-mono tabular text-[11px] font-medium transition-colors active:scale-90 ${tagClass}`}
                                          >
                                            {tagLabel}
                                          </button>
                                        );
                                      })()}

                                      {/* Tactile Weight Cell */}
                                      {b.weightKg && b.weightKg >= 20 ? (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                                            setActivePlateTarget({
                                              weight: b.weightKg!,
                                              barbell: b.barbellWeight || 20,
                                              title: `${item.name} · Подход #${sIdx + 1}`,
                                            });
                                            setIsBarbellSheetOpen(true);
                                          }}
                                          className="native-cell-pill ic-tactile h-9 px-3 rounded-[10px] flex items-center justify-center gap-1 ic-metric-display text-[15px] font-semibold luma-title"
                                          title="Открыть раскладку блинов и 3D"
                                        >
                                          <span className="tabular-nums">{Math.abs(b.weightKg % 1) > 0.01 ? Math.round(b.weightKg * 4) / 4 : Math.round(b.weightKg)}</span>
                                          <span className="font-sans text-[11px] font-normal luma-muted">кг</span>
                                        </button>
                                      ) : (
                                        <div className="native-cell-pill h-9 px-3 rounded-[10px] flex items-center justify-center font-mono tabular text-xs luma-muted">
                                          {b.weightKg ? `${b.weightKg} кг` : 'Свой вес'}
                                        </div>
                                      )}

                                      {/* Tactile Reps Cell */}
                                      <div className="native-cell-pill h-9 px-3 rounded-[10px] flex items-center justify-center ic-metric-display text-[15px] font-semibold luma-title">
                                        {b.reps}
                                      </div>

                                      {/* Checkmark Button */}
                                      <button
                                        type="button"
                                        onClick={() => toggleSet(setKey, item.isBase, b.effectivePct)}
                                        className={`native-check-btn ic-press-sm relative mx-auto w-9 h-9 rounded-[10px] flex items-center justify-center ${
                                          done
                                            ? 'is-done'
                                            : isNextFocus
                                            ? 'is-next'
                                            : 'is-idle'
                                        }`}
                                        aria-label={`Отметить подход ${sIdx + 1}`}
                                      >
                                        <CheckIcon className="w-4 h-4 relative z-10" />
                                      </button>
                                    </SwipeableSetRow>
                                  );
                                })}

                                <button
                                  type="button"
                                  onClick={() => {
                                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                                    handleUpdateBlockOverride(idx, bIdx, item.isExtra, item.extraId, item.name, {
                                      sets: b.sets + 1,
                                    });
                                  }}
                                  className="w-full mt-1 py-1.5 rounded-lg text-xs font-medium luma-muted hover:opacity-100 flex items-center justify-center gap-1 transition-opacity active:scale-[0.98]"
                                >
                                  <PlusIcon className="w-3.5 h-3.5" />
                                  <span>Добавить подход</span>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}

                  {!isFreestyleMode && (
                    <div className="p-4">
                      {isAddingExtraEx ? (
                        <div className="p-3 rounded-2xl slate-well space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold ic-signal-text">+ Упражнение на сегодня</span>
                            <button
                              onClick={() => setIsAddingExtraEx(false)}
                              className="text-[11px] luma-muted"
                            >
                              Отмена
                            </button>
                          </div>
                          <input
                            type="text"
                            placeholder="Напр. Разгибания на трицепс"
                            value={extraExName}
                            onChange={(e) => setExtraExName(e.target.value)}
                            className="w-full slate-well border border-[var(--ic-card-border)] rounded-xl px-3 py-2 text-xs luma-title focus:outline-none"
                          />
                          <div className="grid grid-cols-3 gap-2">
                            <div className="slate-well rounded-xl px-2.5 py-1.5">
                              <span className="text-[10px] luma-muted block">Вес (кг)</span>
                              <input
                                type="text"
                                inputMode="decimal"
                                placeholder="0"
                                value={extraExWeight}
                                onChange={(e) => setExtraExWeight(sanitizeNumericDraft(e.target.value, true))}
                                className="w-full bg-transparent font-mono tabular-nums text-base font-bold luma-title focus:outline-none"
                              />
                            </div>
                            <div className="slate-well rounded-xl px-2.5 py-1.5">
                              <span className="text-[10px] luma-muted block">Повторы</span>
                              <DraftNumberInput
                                allowDecimal={false}
                                integer
                                min={1}
                                max={200}
                                fallback={extraExReps}
                                value={extraExReps}
                                onCommit={(val) => setExtraExReps(val)}
                                className="w-full bg-transparent font-mono text-base font-bold luma-title focus:outline-none"
                              />
                            </div>
                            <div className="slate-well rounded-xl px-2.5 py-1.5">
                              <span className="text-[10px] luma-muted block">Подходы</span>
                              <DraftNumberInput
                                allowDecimal={false}
                                integer
                                min={1}
                                max={12}
                                fallback={extraExSets}
                                value={extraExSets}
                                onCommit={(val) => setExtraExSets(val)}
                                className="w-full bg-transparent font-mono text-base font-bold luma-title focus:outline-none"
                              />
                            </div>
                          </div>
                          <button
                            onClick={handleAddExtraExerciseToday}
                            className="w-full py-2.5 rounded-xl luma-primary-btn text-xs font-extrabold active:scale-95"
                          >
                            Добавить в сегодняшний день
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => {
                            NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                            setIsAddingExtraEx(true);
                          }}
                          className="w-full py-2.5 rounded-xl border border-dashed border-[var(--ic-card-active-border)] hover:border-[var(--ic-card-active-border)] text-xs font-semibold luma-muted hover:ic-signal-text flex items-center justify-center gap-1.5 transition-colors active:scale-95"
                        >
                          <PlusIcon className="w-3.5 h-3.5" />
                          <span>Добавить упражнение на сегодня</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
                {/* Morning Check-In & 1-Tap Lighten Day Strip */}
                <div className="pt-2 border-t border-[var(--ic-card-border)]">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                        setCheckInOpen((v) => !v);
                      }}
                      className="text-[11px] font-medium luma-muted hover:opacity-100 inline-flex items-center gap-1.5"
                    >
                      <span>
                        {hasTodayCheckIn
                          ? `Чек-ин: сон ${morningCheckIn.sleepHours} ч · энергия ${morningCheckIn.energy}/5`
                          : 'Утренний чек-ин (сон и энергия)'}
                      </span>
                    </button>
                    {!isFreestyleMode && (
                      <button
                        type="button"
                        onClick={() => {
                          NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
                          const nextLight = readinessShift > -10;
                          setReadinessShift(nextLight ? -15 : 0);
                          onSaveCheckIn({
                            date: todayIsoStr,
                            sleepHours: draftSleep,
                            energy: draftEnergy,
                            lightened: nextLight,
                          });
                        }}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-semibold transition-colors active:scale-95 ${
                          readinessShift <= -10 ? 'bg-[var(--ic-accent)] text-[var(--ic-accent-fg)]' : 'luma-surface-tile luma-muted'
                        }`}
                      >
                        {readinessShift <= -10 ? 'Облегчён −15%' : 'Облегчить день'}
                      </button>
                    )}
                  </div>

                  {checkInOpen && (
                    <div className="mt-2.5 p-3 rounded-xl slate-well space-y-2.5 ic-collapse-in">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] luma-muted">Сон</span>
                        <div className="flex items-center gap-1">
                          {[5, 6, 7, 8, 9].map((h) => (
                            <button
                              key={h}
                              type="button"
                              onClick={() => setDraftSleep(h)}
                              className={`px-2 py-0.5 rounded-lg font-mono text-[11px] font-semibold ${
                                Math.round(draftSleep) === h ? 'luma-primary-btn' : 'luma-surface-tile luma-muted'
                              }`}
                            >
                              {h}ч
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] luma-muted">Энергия</span>
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((lvl) => (
                            <button
                              key={lvl}
                              type="button"
                              onClick={() => setDraftEnergy(lvl)}
                              className={`w-7 py-0.5 rounded-lg font-mono text-[11px] font-semibold ${
                                draftEnergy === lvl ? 'luma-primary-btn' : 'luma-surface-tile luma-muted'
                              }`}
                            >
                              {lvl}
                            </button>
                          ))}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          NativeiOSBridge.haptic('success', iosSettings.hapticsEnabled);
                          const lowReady = draftSleep <= 5.5 || draftEnergy <= 2;
                          onSaveCheckIn({
                            date: todayIsoStr,
                            sleepHours: draftSleep,
                            energy: draftEnergy,
                            lightened: lowReady,
                          });
                          if (lowReady && !isFreestyleMode) {
                            setReadinessShift(-15);
                            showToast('Низкая готовность · вес снижен на 15%', 2600);
                          } else {
                            showToast('Чек-ин сохранён', 2000);
                          }
                          setCheckInOpen(false);
                        }}
                        className="luma-primary-btn w-full py-2 rounded-xl text-xs font-semibold active:scale-[0.98]"
                      >
                        Сохранить чек-ин
                      </button>
                    </div>
                  )}
                </div>


              </div>
            </div>
        {Boolean(swapTarget) && (
          <Suspense fallback={null}>
            <ExerciseSwapSheet
              isOpen={Boolean(swapTarget)}
              exerciseName={swapTarget?.name || null}
              referenceWeightKg={swapTarget?.refWeight}
              hapticsEnabled={iosSettings.hapticsEnabled}
              onClose={() => setSwapTarget(null)}
              onSelectAlternative={(alt) => {
                if (!swapTarget) return;
                handleUpdateItemOverride(swapTarget.idx, swapTarget.isExtra, swapTarget.extraId, {
                  name: alt.name,
                  note: alt.tip,
                });
                showToast(`Заменено на «${alt.name}» ✓`, 2400);
                setSwapTarget(null);
              }}
            />
          </Suspense>
        )}
        {historyExerciseName && (
          <Suspense fallback={null}>
            <ExerciseHistorySheet
              exerciseName={historyExerciseName}
              onClose={() => setHistoryExerciseName(null)}
              workoutSessions={workoutSessions}
              equipmentNote={historyExerciseName ? equipmentNotes[historyExerciseName] : undefined}
              hapticsEnabled={iosSettings.hapticsEnabled}
            />
          </Suspense>
        )}
      </div>
  );
});