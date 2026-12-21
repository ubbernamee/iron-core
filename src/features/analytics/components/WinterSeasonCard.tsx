import React, { useMemo } from 'react';
import { getWinterDaysRemaining, getWinterSeasonMilestone } from '../../../utils/winterFx';
import type { WorkoutSessionRecord } from '../../../types';

interface WinterSeasonCardProps {
  workoutSessions: WorkoutSessionRecord[];
}

export const WinterSeasonCard: React.FC<WinterSeasonCardProps> = ({ workoutSessions }) => {
  const { winterSessionsCount, tons, pct, milestone, daysRemaining, seasonYear } = useMemo(() => {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth();
    const targetYear = curMonth === 11 ? curYear + 1 : curYear;
    const decStart = new Date(targetYear - 1, 11, 1).getTime();
    const marEnd = new Date(targetYear, 2, 1).getTime();
    const winterSessions = workoutSessions.filter((s) => {
      const ts = new Date(s.date).getTime();
      return ts >= decStart && ts < marEnd;
    });
    const winterTonnageKg = winterSessions.reduce((sum, s) => sum + (s.tonnageKg || 0), 0);
    const targetKg = 50000;
    const rawPct = Math.min(100, Math.round((winterTonnageKg / targetKg) * 100));
    return {
      winterSessionsCount: winterSessions.length,
      tons: (winterTonnageKg / 1000).toFixed(1),
      pct: rawPct,
      milestone: getWinterSeasonMilestone(rawPct),
      daysRemaining: getWinterDaysRemaining(now),
      seasonYear: targetYear,
    };
  }, [workoutSessions]);

  const progressGradient =
    milestone.tier >= 4
      ? 'linear-gradient(90deg, #7dd3fc 0%, #e0f2fe 52%, #bae6fd 100%)'
      : milestone.tier === 3
        ? 'linear-gradient(90deg, #38bdf8 0%, #bae6fd 65%, #e0f2fe 100%)'
        : 'linear-gradient(90deg, #38bdf8 0%, #7dd3fc 60%, #bae6fd 100%)';

  return (
    <div
      className={`slate-card ic-winter-season-card ic-winter-card-tier-${milestone.tier} rounded-[20px] p-4 space-y-2.5 mb-4`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] ic-signal-text font-semibold">
              ЗИМНИЙ СЕЗОН · {seasonYear}
            </span>
            {daysRemaining !== null && daysRemaining > 0 && (
              <span className="ic-winter-days-chip font-mono text-[10px] px-1.5 py-0.5 rounded-full">
                {daysRemaining}д
              </span>
            )}
          </div>
          <div className="text-sm font-semibold luma-title mt-0.5">
            Цель на зиму: 50 тонн
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className="font-mono tabular text-base font-bold luma-title">{tons} / 50 т</div>
          <div className="font-mono text-[10px] luma-muted">
            {winterSessionsCount} трен. · {pct}% · {milestone.label}
          </div>
        </div>
      </div>

      <div className="ic-bar-track w-full relative">
        <div
          className={`ic-bar-fill ${pct <= 0 ? '' : pct >= 100 ? 'is-full' : 'is-drift'}`}
          style={
            {
              '--ic-p': `${Math.max(0, Math.min(1, pct / 100))}`,
              '--ic-bar-color': progressGradient,
            } as React.CSSProperties
          }
        />
      </div>

      <div className="grid grid-cols-4 gap-1 pt-0.5" aria-hidden="true">
        {[25, 50, 75, 100].map((mark) => {
          const reached = pct >= mark;
          return (
            <div
              key={mark}
              className={`font-mono text-[9.5px] text-center py-0.5 rounded-full border ${
                reached ? 'ic-winter-milestone-active' : 'luma-muted border-transparent opacity-60'
              }`}
            >
              {mark}%
            </div>
          );
        })}
      </div>
    </div>
  );
};
