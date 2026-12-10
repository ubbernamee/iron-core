/**
 * IRON CORE 8.0 — Load-Velocity Profile (LVP) & Auto-1RM Calibration Engine
 *
 * Persists (exerciseKey, weightKg, velocityMs) pairs from Sensor VBT / Camera VBT,
 * fits a least-squares linear regression v(w) = a + b * w, and estimates daily readiness 1RM
 * from a single warmup set (Vitruve / GymAware-grade autoregulation on iPhone).
 */

export interface LvpSample {
  id: string;
  exerciseKey: string;
  exerciseName: string;
  weightKg: number;
  velocityMs: number;
  ts: number;
}

export interface LvpRegression {
  exerciseKey: string;
  sampleCount: number;
  slope: number;         // m/s per kg (negative)
  intercept: number;     // m/s at 0 kg
  r2: number;            // fit quality 0..1
  mvtMs: number;         // minimal velocity threshold (1RM speed, default 0.18 m/s)
  estimated1RM: number;  // predicted 1RM from LVP line
  expectedVelocityAt: (weightKg: number) => number;
}

export interface WarmupAutoRegResult {
  warmupWeightKg: number;
  observedVelocityMs: number;
  expectedVelocityMs: number;
  deltaMs: number;
  dailyEstimated1RM: number;
  suggestedLoadDeltaKg: number; // -5, -2.5, 0, +2.5, +5
  verdict: string;
}

const LVP_STORAGE_KEY = 'ironcore_lvp_samples_v1';
const MAX_LVP_SAMPLES = 300;
const DEFAULT_MVT_MS = 0.18;

export function normalizeLvpKey(name: string): string {
  const lower = name.toLowerCase();
  if (/жим.*л[её]жа|bench/i.test(lower)) return 'bench';
  if (/присед|squat/i.test(lower)) return 'squat';
  if (/станов|тяга|deadlift/i.test(lower)) return 'deadlift';
  return lower.replace(/[^a-zа-яё0-9]+/gi, '_').replace(/^_|_$/g, '').slice(0, 32) || 'lift';
}

export function loadLvpSamples(): LvpSample[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(LVP_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LvpSample[]) : [];
  } catch {
    return [];
  }
}

export function saveLvpSample(
  exerciseName: string,
  weightKg: number,
  velocityMs: number
): LvpSample[] {
  if (!Number.isFinite(weightKg) || weightKg < 20 || !Number.isFinite(velocityMs) || velocityMs < 0.08 || velocityMs > 2.5) {
    return loadLvpSamples();
  }
  const exerciseKey = normalizeLvpKey(exerciseName);
  const sample: LvpSample = {
    id: `lvp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    exerciseKey,
    exerciseName: exerciseName.trim().slice(0, 48),
    weightKg: Number(weightKg.toFixed(1)),
    velocityMs: Number(velocityMs.toFixed(2)),
    ts: Date.now(),
  };
  const next = [...loadLvpSamples(), sample].slice(-MAX_LVP_SAMPLES);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LVP_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {}
  return next;
}

/**
 * Pure least-squares Load-Velocity linear regression.
 * Falls back to validated sports-science generic slope if < 2 distinct weights exist.
 */
export function fitLoadVelocityProfile(
  samples: LvpSample[],
  exerciseKey: string,
  known1RM = 100
): LvpRegression {
  const mvtMs = exerciseKey === 'squat' ? 0.28 : exerciseKey === 'deadlift' ? 0.16 : DEFAULT_MVT_MS;
  const filtered = samples
    .filter((s) => s.exerciseKey === exerciseKey && s.weightKg >= 20 && s.velocityMs >= 0.1 && s.velocityMs <= 2.2)
    .slice(-40);

  const distinctWeights = new Set(filtered.map((s) => Math.round(s.weightKg)));
  if (filtered.length >= 3 && distinctWeights.size >= 2) {
    const n = filtered.length;
    let sumX = 0;
    let sumY = 0;
    let sumXY = 0;
    let sumXX = 0;
    for (const s of filtered) {
      sumX += s.weightKg;
      sumY += s.velocityMs;
      sumXY += s.weightKg * s.velocityMs;
      sumXX += s.weightKg * s.weightKg;
    }
    const denom = n * sumXX - sumX * sumX;
    if (Math.abs(denom) > 1e-6) {
      const slope = (n * sumXY - sumX * sumY) / denom;
      if (slope < -0.0012 && slope > -0.04) {
        const intercept = (sumY - slope * sumX) / n;
        const meanY = sumY / n;
        let ssTot = 0;
        let ssRes = 0;
        for (const s of filtered) {
          const pred = intercept + slope * s.weightKg;
          ssTot += (s.velocityMs - meanY) ** 2;
          ssRes += (s.velocityMs - pred) ** 2;
        }
        const r2 = ssTot > 1e-6 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : 0.85;
        const raw1RM = (mvtMs - intercept) / slope;
        const estimated1RM = Math.max(20, Math.min(450, Math.round(raw1RM * 2) / 2));
        return {
          exerciseKey,
          sampleCount: n,
          slope,
          intercept,
          r2: Number(r2.toFixed(2)),
          mvtMs,
          estimated1RM,
          expectedVelocityAt: (w: number) => Math.max(0.08, Number((intercept + slope * w).toFixed(2))),
        };
      }
    }
  }

  // Fallback generalized Gonzalez-Badillo LVP calibrated to known1RM
  const safe1RM = Math.max(30, known1RM || 100);
  const vAtZero = 1.38;
  const slope = (mvtMs - vAtZero) / safe1RM;
  return {
    exerciseKey,
    sampleCount: filtered.length,
    slope,
    intercept: vAtZero,
    r2: 0.78,
    mvtMs,
    estimated1RM: safe1RM,
    expectedVelocityAt: (w: number) => Math.max(0.08, Number((vAtZero + slope * w).toFixed(2))),
  };
}

/**
 * Evaluates a single warmup set speed against the athlete's LVP to auto-regulate daily working weight.
 */
export function evaluateWarmupAutoRegulation(
  samples: LvpSample[],
  exerciseName: string,
  warmupWeightKg: number,
  observedVelocityMs: number,
  known1RM: number
): WarmupAutoRegResult {
  const key = normalizeLvpKey(exerciseName);
  const reg = fitLoadVelocityProfile(samples, key, known1RM);
  const expectedVelocityMs = reg.expectedVelocityAt(warmupWeightKg);
  const deltaMs = Number((observedVelocityMs - expectedVelocityMs).toFixed(2));

  // Shift intercept by observed delta to estimate today's readiness 1RM
  const shiftedIntercept = reg.intercept + deltaMs;
  const rawDaily1RM = (reg.mvtMs - shiftedIntercept) / reg.slope;
  const dailyEstimated1RM = Math.max(
    Math.round(known1RM * 0.82),
    Math.min(Math.round(known1RM * 1.15), Math.round(rawDaily1RM * 2) / 2)
  );

  let suggestedLoadDeltaKg = 0;
  let verdict = 'Скорость по плану · работай по базовым весам';
  if (deltaMs >= 0.08) {
    suggestedLoadDeltaKg = 5;
    verdict = `ЦНС на пике (+${deltaMs.toFixed(2)} м/с) · можно добавить +5 кг`;
  } else if (deltaMs >= 0.04) {
    suggestedLoadDeltaKg = 2.5;
    verdict = `Быстрый разминочный (+${deltaMs.toFixed(2)} м/с) · рекомендую +2.5 кг`;
  } else if (deltaMs <= -0.09) {
    suggestedLoadDeltaKg = -5;
    verdict = `Накопленная усталость (${deltaMs.toFixed(2)} м/с) · сбрось −5 кг`;
  } else if (deltaMs <= -0.05) {
    suggestedLoadDeltaKg = -2.5;
    verdict = `Гриф идёт тяжелее (${deltaMs.toFixed(2)} м/с) · можно −2.5 кг`;
  }

  return {
    warmupWeightKg,
    observedVelocityMs: Number(observedVelocityMs.toFixed(2)),
    expectedVelocityMs,
    deltaMs,
    dailyEstimated1RM,
    suggestedLoadDeltaKg,
    verdict,
  };
}
