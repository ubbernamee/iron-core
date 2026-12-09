import React from 'react';
import { BottomSheet } from '../../components/BottomSheet';
import { PlusIcon } from '../../components/Icons';
import { NativeiOSBridge } from '../../engine/iosBridge';
import { IOSSettings, TrainingProgram, WorkoutWeek } from '../../types';

export interface WorkoutNavigatorSheetProps {
  isOpen: boolean;
  onClose: () => void;
  setSheetDragRatio: React.Dispatch<React.SetStateAction<number>>;
  activeProgram: TrainingProgram;
  programsCount: number;
  weekObj: WorkoutWeek;
  selectedDayIdx: number;
  setSelectedWeek: (week: number) => void;
  setSelectedDayIdx: (idx: number) => void;
  readinessShift: number;
  setReadinessShift: (val: number) => void;
  readinessOptions: { label: string; val: number }[];
  activeReadinessIdx: number;
  onOpenPrograms: (mode: 'list' | 'add') => void;
  iosSettings: IOSSettings;
}

export const WorkoutNavigatorSheet: React.FC<WorkoutNavigatorSheetProps> = ({
  isOpen,
  onClose,
  setSheetDragRatio,
  activeProgram,
  programsCount,
  weekObj,
  selectedDayIdx,
  setSelectedWeek,
  setSelectedDayIdx,
  readinessShift,
  setReadinessShift,
  readinessOptions,
  activeReadinessIdx,
  onOpenPrograms,
  iosSettings,
}) => {
  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      onDragProgress={setSheetDragRatio}
      title={activeProgram.title}
      subtitle={`Неделя ${weekObj.week} из ${activeProgram.weeks.length} · ${weekObj.title}`}
      hapticsEnabled={iosSettings.hapticsEnabled}
    >
      <div className="space-y-4 mt-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
              onClose();
              onOpenPrograms('list');
            }}
            className="flex-1 py-2.5 px-3 rounded-xl slate-well text-xs font-semibold luma-title active:scale-95 transition-transform"
          >
            Сменить программу ({programsCount})
          </button>
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
              onClose();
              onOpenPrograms('add');
            }}
            className="py-2.5 px-3.5 rounded-xl ic-mono-btn text-xs font-semibold inline-flex items-center gap-1 active:scale-95 transition-transform"
          >
            <PlusIcon className="w-3.5 h-3.5" />
            <span>Новая</span>
          </button>
        </div>

        <div>
          <div className="text-[11px] luma-muted mb-2">Неделя цикла:</div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {activeProgram.weeks.map((w) => {
              const active = weekObj.week === w.week;
              return (
                <button
                  key={w.week}
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    NativeiOSBridge.playTick(iosSettings.soundEffectsEnabled);
                    setSelectedWeek(w.week);
                  }}
                  className={`px-3.5 py-2 rounded-xl font-mono tabular text-xs font-semibold shrink-0 transition-all active:scale-95 ${
                    active ? 'ic-mono-pill-active luma-title' : 'slate-well luma-muted hover:opacity-100'
                  }`}
                >
                  Нед {w.week}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="text-[11px] luma-muted mb-2">Тренировочный день:</div>
          <div
            className="relative slate-well rounded-full p-1 grid border border-[var(--ic-card-border)]"
            style={{ gridTemplateColumns: `repeat(${weekObj.days.length}, minmax(0, 1fr))` }}
          >
            <div
              style={{
                width: `${100 / weekObj.days.length}%`,
                transform: `translate3d(${selectedDayIdx * 100}%, 0, 0)`,
              }}
              className="magnetic-pill absolute inset-y-1 left-0 px-1 pointer-events-none"
            >
              <div className="w-full h-full rounded-full ic-mono-pill-active" />
            </div>
            {weekObj.days.map((d, idx) => (
              <button
                key={`${d.day}-${idx}`}
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                  NativeiOSBridge.playTick(iosSettings.soundEffectsEnabled);
                  setSelectedDayIdx(idx);
                }}
                className={`relative z-10 py-2 px-2 rounded-full text-xs font-semibold transition-colors truncate ${
                  selectedDayIdx === idx ? 'luma-title' : 'luma-muted hover:opacity-100'
                }`}
              >
                {d.day}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-2 border-t border-[var(--ic-card-border)]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] luma-muted">Авто-регуляция дня (сдвиг %):</span>
            <span className="font-mono tabular text-xs font-bold ic-signal-text">
              {readinessShift > 0 ? `+${readinessShift}%` : `${readinessShift}%`}
            </span>
          </div>
          <div className="relative slate-well rounded-full p-1 grid grid-cols-4 border border-[var(--ic-card-border)]">
            <div
              style={{
                width: '25%',
                transform: `translate3d(${activeReadinessIdx * 100}%, 0, 0)`,
              }}
              className="magnetic-pill absolute inset-y-1 left-0 px-1 pointer-events-none"
            >
              <div className="w-full h-full rounded-full ic-mono-pill-active" />
            </div>
            {readinessOptions.map((opt) => (
              <button
                key={opt.val}
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                  NativeiOSBridge.playTick(iosSettings.soundEffectsEnabled);
                  setReadinessShift(opt.val);
                }}
                className={`relative z-10 py-2 rounded-full font-mono text-[11px] font-medium transition-colors ${
                  readinessShift === opt.val ? 'luma-title font-semibold' : 'luma-muted'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-3 rounded-xl luma-primary-btn text-xs font-semibold active:scale-95 transition-transform"
        >
          Готово
        </button>
      </div>
    </BottomSheet>
  );
};
