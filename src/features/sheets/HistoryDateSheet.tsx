import React from 'react';
import { BottomSheet } from '../../components/BottomSheet';
import { WorkoutSessionRecord } from '../../types';

export interface HistoryDateSheetProps {
  selectedHistoryDate: string | null;
  onClose: () => void;
  setSheetDragRatio: React.Dispatch<React.SetStateAction<number>>;
  workoutSessions: WorkoutSessionRecord[];
  hapticsEnabled: boolean;
}

export const HistoryDateSheet: React.FC<HistoryDateSheetProps> = ({
  selectedHistoryDate,
  onClose,
  setSheetDragRatio,
  workoutSessions,
  hapticsEnabled,
}) => {
  return (
    <BottomSheet
      isOpen={Boolean(selectedHistoryDate)}
      onClose={onClose}
      onDragProgress={setSheetDragRatio}
      title={selectedHistoryDate ? `Дневник · ${selectedHistoryDate}` : 'Дневник'}
      subtitle="Записи дня"
      hapticsEnabled={hapticsEnabled}
    >
      {selectedHistoryDate &&
        (() => {
          const daySessions = workoutSessions.filter((s) => s.date === selectedHistoryDate);
          if (daySessions.length === 0) {
            return (
              <div className="py-8 text-center text-xs luma-muted">
                В этот день тренировок не записано (день отдыха).
              </div>
            );
          }
          return (
            <div className="space-y-3 mt-2">
              {daySessions.map((sess) => (
                <div key={sess.id} className="p-3.5 rounded-2xl slate-well space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold luma-title truncate">{sess.programTitle}</div>
                      <div className="text-[11px] luma-muted truncate">{sess.dayTitle}</div>
                    </div>
                    <div className="text-right font-mono shrink-0">
                      <div className="text-sm font-bold ic-signal-text">{sess.tonnageKg} кг</div>
                      <div className="text-[10px] luma-muted">
                        {sess.completedSets}/{sess.totalSets} подх.
                      </div>
                    </div>
                  </div>
                  <div className="space-y-1 pt-2 border-t border-[var(--ic-card-border)]">
                    {sess.exercises.map((ex, i) => (
                      <div key={i} className="flex items-center justify-between gap-2 text-xs">
                        <span className="luma-title truncate">{ex.name}</span>
                        <span className="font-mono text-[11px] luma-muted shrink-0">
                          {ex.sets.length} подх.
                          {ex.sets[0]?.weightKg ? ` · ${ex.sets[0].weightKg} кг` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          );
        })()}
    </BottomSheet>
  );
};
