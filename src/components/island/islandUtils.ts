import { calculatePlatesPerSide } from '../../engine/math';
import type { PlateSpec } from '../../types';
import type { PendingSetInfo } from '../DynamicIslandBar';

export interface IslandPlateInfo {
  dots: PlateSpec[];
  extraCount: number;
  summary: string;
  isEmptyBar: boolean;
}

/**
 * Reuses calculatePlatesPerSide from engine/math.ts (zero duplicated math).
 * Returns up to 3 compact plate dots for the collapsed capsule plus a concise
 * per-side summary for the expanded stepper row (e.g. "25+15").
 */
export function getIslandPlateInfo(
  weightKg: number | null | undefined,
  barbellWeight = 20,
  maxDots = 3
): IslandPlateInfo | null {
  if (weightKg == null || !Number.isFinite(weightKg) || weightKg <= 0) {
    return null;
  }
  const safeBar = barbellWeight > 0 ? barbellWeight : 20;
  if (weightKg <= safeBar) {
    return { dots: [], extraCount: 0, summary: `гриф ${safeBar}`, isEmptyBar: true };
  }
  const { plates } = calculatePlatesPerSide(weightKg, safeBar);
  if (plates.length === 0) {
    return { dots: [], extraCount: 0, summary: `гриф ${safeBar}`, isEmptyBar: true };
  }
  return {
    dots: plates.slice(0, maxDots),
    extraCount: Math.max(0, plates.length - maxDots),
    summary: plates.map((p) => p.label).join('+'),
    isEmptyBar: false,
  };
}

export interface IslandExercisePreview {
  itemIdx: number;
  exerciseName: string;
  weightKg: number | null;
  reps: number;
  barbellWeight: number;
  doneCount: number;
  totalCount: number;
}

/**
 * Groups flat workout sets into ordered exercise entries for horizontal swipe
 * preview on the collapsed Dynamic Island capsule.
 */
export function buildExercisePreviews(sets: PendingSetInfo[]): IslandExercisePreview[] {
  const map = new Map<number, IslandExercisePreview>();
  for (const s of sets) {
    const existing = map.get(s.itemIdx);
    if (!existing) {
      map.set(s.itemIdx, {
        itemIdx: s.itemIdx,
        exerciseName: s.exerciseName,
        weightKg: s.weightKg,
        reps: s.reps,
        barbellWeight: s.barbellWeight,
        doneCount: s.done ? 1 : 0,
        totalCount: 1,
      });
    } else {
      existing.totalCount += 1;
      if (s.done) existing.doneCount += 1;
      if (existing.weightKg == null && s.weightKg != null) {
        existing.weightKg = s.weightKg;
      }
    }
  }
  return Array.from(map.values());
}

/**
 * Extracts 1-2 uppercase initials for the Co-op split mini-island avatar.
 */
export function getPartnerInitials(name: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function formatWeightValue(weightKg: number): string {
  return Number.isInteger(weightKg) ? String(weightKg) : weightKg.toFixed(1).replace(/\.0$/, '');
}
