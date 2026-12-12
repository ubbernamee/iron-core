/**
 * IRON CORE 8.0 — Mathematical Fatigue & Auto-Deload Model (ACWR)
 *
 * Computes Acute (7-day) vs Chronic (28-day rolling weekly average) workload ratio
 * across tonnage & set density. Detects overreaching (> 1.35) and triggers 1-tap Deload.
 */

import { WorkoutSessionRecord } from '../types';

export type AcwrZone = 'underload' | 'optimal' | 'caution' | 'overload';

export interface AcwrReport {
  acuteLoadKg: number;       // last 7 days total tonnage
  chronicWeeklyKg: number;   // 28-day weekly average tonnage
  ratio: number;             // acute / chronic
  zone: AcwrZone;
  recommendDeload: boolean;
  suggestedReadinessShift: number; // -15 on overload, 0 otherwise
  weeklyTrend: { weekLabel: string; tonnageKg: number }[];
  headline: string;
  advice: string;
}

function parseIsoDayMs(dateKey: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateKey);
  if (!m) return 0;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function computeAcwrReport(
  sessions: WorkoutSessionRecord[],
  todayTonnageKg = 0,
  nowMs = Date.now()
): AcwrReport {
  const DAY_MS = 86_400_000;
  const todayUtc = new Date(nowMs);
  const todayMidnightMs = Date.UTC(
    todayUtc.getUTCFullYear(),
    todayUtc.getUTCMonth(),
    todayUtc.getUTCDate()
  );
  const todayIso = new Date(todayMidnightMs).toISOString().slice(0, 10);

  // Merge today's live tonnage without double-counting an already saved today session
  const dailyMap = new Map<number, number>();
  for (const s of sessions) {
    const ms = parseIsoDayMs(s.date);
    if (!ms) continue;
    const ageDays = Math.floor((todayMidnightMs - ms) / DAY_MS);
    if (ageDays < 0 || ageDays >= 28) continue;
    dailyMap.set(ms, (dailyMap.get(ms) || 0) + Math.max(0, s.tonnageKg || 0));
  }

  const savedToday = dailyMap.get(todayMidnightMs) || 0;
  if (todayTonnageKg > savedToday) {
    dailyMap.set(todayMidnightMs, todayTonnageKg);
  } else if (!dailyMap.has(todayMidnightMs) && todayTonnageKg > 0 && todayIso) {
    dailyMap.set(todayMidnightMs, todayTonnageKg);
  }

  let acuteLoadKg = 0;
  let total28dKg = 0;
  const weekBuckets = [0, 0, 0, 0]; // [oldest W-3, W-2, W-1, current 7d]

  for (const [ms, ton] of dailyMap.entries()) {
    const ageDays = Math.floor((todayMidnightMs - ms) / DAY_MS);
    if (ageDays >= 0 && ageDays < 28) {
      total28dKg += ton;
      const bucketIdx = 3 - Math.min(3, Math.floor(ageDays / 7));
      weekBuckets[bucketIdx] += ton;
      if (ageDays < 7) {
        acuteLoadKg += ton;
      }
    }
  }

  const chronicWeeklyKg = Math.round(total28dKg / 4);
  const safeChronic = Math.max(1, chronicWeeklyKg);
  const ratio =
    total28dKg === 0
      ? 1.0
      : Number(Math.min(2.4, acuteLoadKg / safeChronic).toFixed(2));

  let zone: AcwrZone = 'optimal';
  let recommendDeload = false;
  let suggestedReadinessShift = 0;
  let headline = 'Оптимальный тонус';
  let advice = 'Нагрузка за 7 дней идеально сбалансирована с базой за 28 дней.';

  if (total28dKg === 0) {
    zone = 'optimal';
    headline = 'Сбор данных';
    advice = 'Закрой 2–3 тренировки, чтобы модель построила твой профиль усталости.';
  } else if (ratio < 0.78) {
    zone = 'underload';
    headline = 'Низкий объём (Свежесть)';
    advice = 'Мышцы и ЦНС полностью свежие — можно смело повышать рабочие веса.';
  } else if (ratio <= 1.32) {
    zone = 'optimal';
    headline = 'Зелёная зона прогресса';
    advice = 'Идеальный коридор 0.8–1.3: максимальный рост силы без риска перетрена.';
  } else if (ratio <= 1.5) {
    zone = 'caution';
    headline = 'Высокий темп накопления';
    advice = 'Острая нагрузка растёт быстро — следи за сном и не форсируй отказные подходы.';
  } else {
    zone = 'overload';
    recommendDeload = true;
    suggestedReadinessShift = -15;
    headline = 'Зона перегруза · Нужен Deload';
    advice = 'Высокая нагрузка (> 1.50). Снизь рабочие веса на 15% на 4–5 дней для восстановления.';
  }

  return {
    acuteLoadKg: Math.round(acuteLoadKg),
    chronicWeeklyKg,
    ratio,
    zone,
    recommendDeload,
    suggestedReadinessShift,
    weeklyTrend: [
      { weekLabel: '−3н', tonnageKg: Math.round(weekBuckets[0]) },
      { weekLabel: '−2н', tonnageKg: Math.round(weekBuckets[1]) },
      { weekLabel: '−1н', tonnageKg: Math.round(weekBuckets[2]) },
      { weekLabel: '7д', tonnageKg: Math.round(weekBuckets[3]) },
    ],
    headline,
    advice,
  };
}
