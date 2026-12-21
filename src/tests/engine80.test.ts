import { describe, expect, it } from 'vitest';
import {
  evaluateWarmupAutoRegulation,
  fitLoadVelocityProfile,
  LvpSample,
} from '../engine/lvpEngine';
import { computeAcwrReport } from '../engine/acwrEngine';
import { computeGhostPacer } from '../engine/ghostPacer';
import { buildCycleCsvString, escapeCsvCell, escapeHtml } from '../utils/cycleReportExport';
import { WorkoutSessionRecord } from '../types';

describe('IRON CORE 8.0 Flagship Engines', () => {
  it('fits Load-Velocity linear regression and recommends +2.5/+5kg on fast warmup', () => {
    const samples: LvpSample[] = [
      { id: '1', exerciseKey: 'bench', exerciseName: 'Жим лёжа', weightKg: 60, velocityMs: 0.92, ts: 1 },
      { id: '2', exerciseKey: 'bench', exerciseName: 'Жим лёжа', weightKg: 80, velocityMs: 0.68, ts: 2 },
      { id: '3', exerciseKey: 'bench', exerciseName: 'Жим лёжа', weightKg: 100, velocityMs: 0.44, ts: 3 },
      { id: '4', exerciseKey: 'bench', exerciseName: 'Жим лёжа', weightKg: 115, velocityMs: 0.26, ts: 4 },
    ];
    const reg = fitLoadVelocityProfile(samples, 'bench', 120);
    expect(reg.r2).toBeGreaterThan(0.95);
    expect(reg.estimated1RM).toBeGreaterThanOrEqual(118);
    expect(reg.estimated1RM).toBeLessThanOrEqual(125);

    const fastWarmup = evaluateWarmupAutoRegulation(samples, 'Жим лёжа', 80, 0.78, 120);
    expect(fastWarmup.suggestedLoadDeltaKg).toBeGreaterThanOrEqual(2.5);
    expect(fastWarmup.dailyEstimated1RM).toBeGreaterThan(120);
  });

  it('detects ACWR overload (>1.50) and recommends Deload', () => {
    const now = Date.UTC(2026, 11, 11);
    const makeSess = (daysAgo: number, ton: number): WorkoutSessionRecord => ({
      id: `s-${daysAgo}`,
      date: new Date(now - daysAgo * 86_400_000).toISOString().slice(0, 10),
      programId: 'p1',
      programTitle: 'P1',
      dayTitle: 'Day 1',
      tonnageKg: ton,
      completedSets: 12,
      totalSets: 12,
      week: 1,
      exercises: [],
      updatedAt: new Date(now).toISOString(),
      muscleLoad: {},
    });
    // Low base in weeks -3..-1, spike in last 7 days
    const sessions = [
      makeSess(24, 3000),
      makeSess(17, 3000),
      makeSess(10, 3000),
      makeSess(3, 6500),
      makeSess(1, 6500),
    ];
    const report = computeAcwrReport(sessions, 0, now);
    expect(report.ratio).toBeGreaterThan(1.5);
    expect(report.zone).toBe('overload');
    expect(report.recommendDeload).toBe(true);
  });

  it('computes Ghost Pacer delta against previous matching session', () => {
    const prev: WorkoutSessionRecord[] = [
      {
        id: 'old',
        date: '2026-11-01',
        programId: 'p1',
        programTitle: 'P1',
        dayTitle: 'День 1',
        tonnageKg: 4000,
        completedSets: 10,
        totalSets: 10,
        week: 1,
        exercises: [],
        updatedAt: '2026-11-01T10:00:00.000Z',
        muscleLoad: {},
      },
    ];
    const snap = computeGhostPacer(prev, 'p1', 'День 1', 2400, 5, 10);
    expect(snap.hasGhost).toBe(true);
    expect(snap.tonnageDeltaKg).toBe(400);
    expect(snap.isAhead).toBe(true);
    expect(snap.compactBadge).toContain('+400 кг');
  });

  it('exports RFC-4180 CSV with UTF-8 BOM for workouts and nutrition', () => {
    const csv = buildCycleCsvString(
      [
        {
          id: '1',
          date: '2026-12-10',
          programId: 'p1',
          programTitle: 'Шейко, База',
          dayTitle: 'День 1',
          tonnageKg: 5400,
          completedSets: 16,
          totalSets: 16,
          week: 1,
          exercises: [],
          updatedAt: '2026-12-10T10:00:00.000Z',
          muscleLoad: {},
        },
      ],
      [{ date: '2026-12-10', dayType: 'workout', kcal: 2700, p: 180, f: 75, c: 320, bodyweight: 82, waterMl: 2500, entries: [], updatedAt: '2026-12-10T10:00:00.000Z' }]
    );
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"Шейко, База"');
    expect(csv).toContain('nutrition,2026-12-10');
  });

  it('neutralizes CSV formula injection and escapes single quotes in HTML', () => {
    expect(escapeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell('+1+1')).toBe("'+1+1");
    expect(escapeCsvCell('@cmd')).toBe("'@cmd");
    expect(escapeCsvCell('  =1+1')).toBe("'  =1+1");
    expect(escapeCsvCell('-cmd|calc')).toBe("'-cmd|calc");
    expect(escapeCsvCell('\t=1+1')).toBe("'\t=1+1");
    expect(escapeCsvCell('\r=1+1')).toBe("\"'\\r=1+1\"".replace('\\r', '\r'));
    // Ordinary negative numbers stay numeric
    expect(escapeCsvCell(-42.5)).toBe('-42.5');
    expect(escapeCsvCell('-100')).toBe('-100');

    expect(escapeHtml(`<script>'alert("x")'</script>`)).toBe(
      '&lt;script&gt;&#39;alert(&quot;x&quot;)&#39;&lt;/script&gt;'
    );
  });
});
