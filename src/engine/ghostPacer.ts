/**
 * IRON CORE 8.0 — Ghost Pacer (Real-Time Race Against Your Previous Session)
 *
 * Compares live tonnage and real set cadence (from eventLog) against your previous
 * recorded session for the same program/day.
 */

import { WorkoutSessionRecord } from '../types';
import { computeRealRestTelemetrySec } from '../storage/eventLog';

export interface GhostPacerSnapshot {
  hasGhost: boolean;
  ghostDate: string | null;
  ghostTonnageKg: number;
  liveTonnageKg: number;
  tonnageDeltaKg: number;
  projectedFinishKg: number;
  paceDeltaLabel: string | null;
  isAhead: boolean;
  compactBadge: string | null;
}

export function computeGhostPacer(
  sessions: WorkoutSessionRecord[],
  programId: string,
  dayTitle: string,
  liveTonnageKg: number,
  completedSets: number,
  totalSets: number
): GhostPacerSnapshot {
  const todayIso = new Date().toISOString().slice(0, 10);
  // Prefer matching program + dayTitle, else matching program, else latest previous session
  const prevPool = sessions.filter((s) => s.date < todayIso && s.tonnageKg > 0);
  const ghost =
    prevPool.find((s) => s.programId === programId && s.dayTitle === dayTitle) ||
    prevPool.find((s) => s.programId === programId) ||
    prevPool[0] ||
    null;

  if (!ghost) {
    return {
      hasGhost: false,
      ghostDate: null,
      ghostTonnageKg: 0,
      liveTonnageKg,
      tonnageDeltaKg: 0,
      projectedFinishKg: liveTonnageKg,
      paceDeltaLabel: null,
      isAhead: false,
      compactBadge: null,
    };
  }

  const ratioDone = totalSets > 0 ? Math.max(0, Math.min(1, completedSets / totalSets)) : 0;
  const expectedGhostAtProgress = Math.round(ghost.tonnageKg * ratioDone);
  const tonnageDeltaKg = Math.round(liveTonnageKg - expectedGhostAtProgress);
  const projectedFinishKg =
    ratioDone > 0.12 ? Math.round(liveTonnageKg / ratioDone) : ghost.tonnageKg;

  // Compare live average rest cadence against target 150s baseline
  const restTel = computeRealRestTelemetrySec();
  let paceDeltaLabel: string | null = null;
  if (restTel.avgRestSec !== null && restTel.samples >= 1) {
    const diffSec = restTel.avgRestSec - 150;
    const absM = Math.floor(Math.abs(diffSec) / 60);
    const absS = Math.abs(diffSec) % 60;
    const formatted = absM > 0 ? `${absM}:${String(absS).padStart(2, '0')}` : `${absS}с`;
    paceDeltaLabel = diffSec <= 0 ? `−${formatted} темп` : `+${formatted} отдых`;
  }

  const isAhead = tonnageDeltaKg >= 0;
  const sign = tonnageDeltaKg >= 0 ? '+' : '−';
  const compactBadge =
    completedSets > 0
      ? `Ghost ${sign}${Math.abs(tonnageDeltaKg)} кг${paceDeltaLabel ? ` · ${paceDeltaLabel}` : ''}`
      : null;

  return {
    hasGhost: true,
    ghostDate: ghost.date,
    ghostTonnageKg: Math.round(ghost.tonnageKg),
    liveTonnageKg: Math.round(liveTonnageKg),
    tonnageDeltaKg,
    projectedFinishKg,
    paceDeltaLabel,
    isAhead,
    compactBadge,
  };
}
