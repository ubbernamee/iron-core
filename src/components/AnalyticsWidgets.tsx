import React from 'react';
import { useRestTimer } from '../hooks/useRestTimerStore';

export const Sparkline1RM = React.memo(function Sparkline1RM({
  history,
  currentWeight,
  id,
}: {
  history?: { date: string; weight: number }[];
  currentWeight: number;
  id: string;
}) {
  const pts = (history && history.length > 0 ? history : [{ date: '', weight: currentWeight }]).slice(-12);
  const weights = pts.map((p) => p.weight);
  const first = weights[0] ?? currentWeight;
  const last = weights[weights.length - 1] ?? currentWeight;
  const delta = Number((last - first).toFixed(1));
  const minW = Math.min(...weights);
  const maxW = Math.max(...weights);
  const span = Math.max(1, maxW - minW);

  const width = 220;
  const height = 34;
  const padX = 4;
  const padY = 5;

  const coords =
    pts.length === 1
      ? [
          { x: padX, y: height / 2 },
          { x: width - padX, y: height / 2 },
        ]
      : pts.map((p, idx) => {
          const x = padX + (idx / (pts.length - 1)) * (width - padX * 2);
          const y = height - padY - ((p.weight - minW) / span) * (height - padY * 2);
          return { x, y };
        });

  const linePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPath = `M ${coords[0].x.toFixed(1)} ${height} L ${coords
    .map((c) => `${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' L ')} L ${coords[coords.length - 1].x.toFixed(1)} ${height} Z`;
  const lastPt = coords[coords.length - 1];
  const gradId = `spark-grad-${id}`;

  return (
    <div className="mt-2.5 pt-2.5 border-t border-white/[0.045] flex items-center justify-between gap-3">
      <div className="flex-1 min-w-0">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-8 overflow-visible" preserveAspectRatio="none">
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--ic-accent, #c8f550)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--ic-accent, #c8f550)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={areaPath} fill={`url(#${gradId})`} className="ic-spark-area" />
          <polyline
            fill="none"
            stroke="var(--ic-accent, #c8f550)"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={100}
            points={linePoints}
            className="ic-spark-line"
          />
          <circle cx={lastPt.x} cy={lastPt.y} r="3" fill="var(--ic-accent, #c8f550)" className="ic-spark-dot" />
        </svg>
      </div>
      <div className="text-right shrink-0">
        <div
          className={`font-mono tabular text-[11px] font-bold ${
            delta > 0 ? 'ic-signal-text' : delta < 0 ? 'text-rose-300' : 'luma-muted'
          }`}
        >
          {pts.length > 1 ? `${delta > 0 ? '+' : ''}${delta} кг` : 'База'}
        </div>
        <div className="font-mono text-[9px] luma-muted">
          {pts.length > 1 ? `${pts.length} зам.` : '1 запись'}
        </div>
      </div>
    </div>
  );
});

export function RestTimerEdgeBar() {
  const { timerSec, timerTotal, timerRunning } = useRestTimer();
  if (!timerRunning || timerTotal <= 0) return null;
  return (
    <div className="absolute top-0 left-0 right-0 h-[2px] bg-white/[0.06] pointer-events-none">
      <div
        style={{
          transform: `scaleX(${Math.max(0, Math.min(1, timerSec / timerTotal))})`,
          backgroundColor: 'var(--ic-accent, #c8f550)',
        }}
        className="w-full h-full origin-left transition-transform duration-500 ease-linear"
      />
    </div>
  );
}
