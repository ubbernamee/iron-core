import React, { useEffect, useMemo, useState } from 'react';
import { BottomSheet } from './BottomSheet';
import { NativeiOSBridge } from '../engine/iosBridge';
import {
  ExerciseAlternative,
  findSubstitutionsForExercise,
  SUBSTITUTION_GROUPS,
  SWAP_EQUIPMENT_LABELS,
  SwapEquipmentId,
} from '../data/exerciseSubstitutions';

interface ExerciseSwapSheetProps {
  isOpen: boolean;
  exerciseName: string | null;
  referenceWeightKg?: number;
  hapticsEnabled: boolean;
  onClose: () => void;
  onSelectAlternative: (alt: ExerciseAlternative) => void;
}

const EQUIPMENT_FILTERS: Array<{ id: 'all' | SwapEquipmentId; label: string }> = [
  { id: 'all', label: 'Все' },
  { id: 'dumbbell', label: 'Гантели' },
  { id: 'machine', label: 'Тренажёр' },
  { id: 'cable', label: 'Блок' },
  { id: 'barbell', label: 'Штанга' },
  { id: 'smith', label: 'Смит' },
  { id: 'bodyweight', label: 'Свой вес' },
];

export const ExerciseSwapSheet: React.FC<ExerciseSwapSheetProps> = ({
  isOpen,
  exerciseName,
  referenceWeightKg,
  hapticsEnabled,
  onClose,
  onSelectAlternative,
}) => {
  const [equipFilter, setEquipFilter] = useState<'all' | SwapEquipmentId>('all');
  const [mode, setMode] = useState<'matched' | 'directory'>('matched');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (isOpen) {
      setEquipFilter('all');
      setMode('matched');
      setSearch('');
    }
  }, [isOpen, exerciseName]);

  const { group, alternatives, muscleLabels } = useMemo(
    () => (exerciseName ? findSubstitutionsForExercise(exerciseName) : { group: null, alternatives: [], muscleLabels: [] }),
    [exerciseName]
  );

  const filteredMatched = useMemo(() => {
    return alternatives.filter((alt) => equipFilter === 'all' || alt.equipment === equipFilter);
  }, [alternatives, equipFilter]);

  const filteredDirectory = useMemo(() => {
    const q = search.trim().toLowerCase();
    return SUBSTITUTION_GROUPS.map((g) => ({
      ...g,
      alternatives: g.alternatives.filter((alt) => {
        const matchesEq = equipFilter === 'all' || alt.equipment === equipFilter;
        const matchesQ =
          !q ||
          alt.name.toLowerCase().includes(q) ||
          g.title.toLowerCase().includes(q) ||
          alt.tip.toLowerCase().includes(q);
        return matchesEq && matchesQ;
      }),
    })).filter((g) => g.alternatives.length > 0);
  }, [equipFilter, search]);

  const effectiveMode = group ? mode : 'directory';

  const formatSuggestedWeight = (alt: ExerciseAlternative): string | null => {
    if (!referenceWeightKg || referenceWeightKg < 10 || !alt.weightFactor) return null;
    const est = Math.max(5, Math.round((referenceWeightKg * alt.weightFactor) / 2.5) * 2.5);
    return `~${est} кг`;
  };

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Замена упражнения"
      subtitle={exerciseName ? `Вместо: ${exerciseName}` : 'Справочник аналогов по группам мышц'}
      hapticsEnabled={hapticsEnabled}
    >
      <div className="space-y-3.5 mt-1 text-xs">
        {/* Mode Switcher */}
        {group && (
          <div className="slate-well rounded-full p-1 grid grid-cols-2 gap-1 border border-[var(--ic-card-border)]">
            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('light', hapticsEnabled);
                setMode('matched');
              }}
              className={`py-1.5 rounded-full text-[11px] font-semibold transition-colors ${
                effectiveMode === 'matched' ? 'ic-mono-pill-active luma-title' : 'luma-muted'
              }`}
            >
              Подходящие ({alternatives.length})
            </button>
            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('light', hapticsEnabled);
                setMode('directory');
              }}
              className={`py-1.5 rounded-full text-[11px] font-semibold transition-colors ${
                effectiveMode === 'directory' ? 'ic-mono-pill-active luma-title' : 'luma-muted'
              }`}
            >
              Весь справочник
            </button>
          </div>
        )}

        {/* Target Muscles Pill Bar */}
        {effectiveMode === 'matched' && muscleLabels.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] uppercase tracking-wider luma-muted">Целевые мышцы:</span>
            {muscleLabels.map((m) => (
              <span
                key={m}
                className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[var(--ic-accent-soft)] text-[var(--ic-ink)] border border-[var(--ic-accent-border)]"
              >
                {m}
              </span>
            ))}
          </div>
        )}

        {/* Equipment Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {EQUIPMENT_FILTERS.map((f) => {
            const active = equipFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', hapticsEnabled);
                  setEquipFilter(f.id);
                }}
                className={`px-2.5 py-1.5 rounded-full text-[11px] font-medium shrink-0 transition-[transform,background-color,border-color,color] active:scale-95 ${
                  active
                    ? 'luma-primary-btn'
                    : 'luma-surface-tile luma-muted border border-[var(--ic-card-border)]'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {/* Search input in Directory mode */}
        {effectiveMode === 'directory' && (
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск по упражнению или группе мышц..."
            className="w-full slate-well border border-[var(--ic-card-border)] rounded-xl px-3 py-2 text-xs luma-title placeholder:text-[var(--ic-ink-muted)] focus:outline-none"
          />
        )}

        {/* Matched Alternatives List */}
        {effectiveMode === 'matched' ? (
          filteredMatched.length > 0 ? (
            <div className="space-y-2">
              {filteredMatched.map((alt) => {
                const estWeight = formatSuggestedWeight(alt);
                return (
                  <div
                    key={alt.id}
                    className="p-3.5 rounded-2xl slate-well border border-[var(--ic-card-border)] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-[13px] luma-title leading-snug">
                          {alt.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
                        <span className="px-2 py-0.5 rounded-full luma-surface-tile luma-muted font-medium">
                          {SWAP_EQUIPMENT_LABELS[alt.equipment]}
                        </span>
                        <span className="font-mono text-emerald-400 font-semibold">
                          {alt.matchPct}% совпадение
                        </span>
                        {estWeight && (
                          <span className="font-mono luma-muted">
                            · ориентир {estWeight}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] luma-muted leading-snug">{alt.tip}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        NativeiOSBridge.haptic('success', hapticsEnabled);
                        onSelectAlternative(alt);
                      }}
                      className="px-3 py-2 rounded-xl luma-primary-btn text-[11px] font-semibold shrink-0 active:scale-95 transition-transform"
                    >
                      Выбрать
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-5 text-center rounded-2xl slate-well luma-muted text-xs">
              Нет замен с этим оборудованием. Выбери «Все» или открой «Весь справочник».
            </div>
          )
        ) : (
          /* Full Directory Mode */
          <div className="space-y-4">
            {filteredDirectory.map((g) => (
              <div key={g.catalogId} className="space-y-2">
                <div className="text-[10px] uppercase tracking-[0.14em] luma-muted font-semibold px-1">
                  {g.title}
                </div>
                {g.alternatives.map((alt) => (
                  <div
                    key={alt.id}
                    className="p-3 rounded-2xl slate-well border border-[var(--ic-card-border)] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-semibold text-[13px] luma-title leading-snug">
                        {alt.name}
                      </div>
                      <div className="text-[10px] luma-muted">
                        {SWAP_EQUIPMENT_LABELS[alt.equipment]} · {alt.tip}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        NativeiOSBridge.haptic('success', hapticsEnabled);
                        onSelectAlternative(alt);
                      }}
                      className="px-3 py-1.5 rounded-xl luma-surface-tile luma-title text-[11px] font-semibold shrink-0 active:scale-95 transition-transform"
                    >
                      Выбрать
                    </button>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </BottomSheet>
  );
};
