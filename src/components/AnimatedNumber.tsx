import React from 'react';

interface AnimatedNumberProps {
  value: number;
  decimals?: number;
}

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

function formatOdometer(val: number, decimals: number): string {
  const safe = Number.isFinite(val) ? val : 0;
  if (decimals > 0) return Number(safe.toFixed(decimals)).toString();
  const isHalf = Math.abs(safe % 1) > 0.01;
  if (isHalf) return String(Math.round(safe * 4) / 4);
  return String(Math.round(safe));
}

export const AnimatedNumber: React.FC<AnimatedNumberProps> = React.memo(({ value, decimals = 0 }) => {
  const formatted = formatOdometer(Number(value) || 0, decimals);
  const chars = formatted.split('');

  return (
    <span className="ic-odometer inline-flex items-baseline tabular-nums" aria-label={formatted}>
      {chars.map((ch, idx) => {
        const digit = ch >= '0' && ch <= '9' ? Number(ch) : -1;
        // Anchor key from right so adding/removing leading digits keeps lower places rolling smoothly
        const placeFromRight = chars.length - 1 - idx;
        const placeKey = `p-${placeFromRight}`;
        if (digit === -1) {
          return (
            <span key={placeKey} className="inline-block">
              {ch}
            </span>
          );
        }
        // Mechanical Braun/watch drum physics: lower digits spin snappier, higher digits carry slightly more mass
        const durMs = Math.min(540, 290 + placeFromRight * 75);
        return (
          <span
            key={placeKey}
            className="ic-odometer-col relative inline-block overflow-hidden align-bottom h-[1.22em] leading-[1.22em]"
          >
            <span
              style={{
                transform: `translate3d(0, ${-digit * 10}%, 0)`,
                transitionDuration: `${durMs}ms`,
              }}
              className="ic-odometer-strip flex flex-col will-change-transform"
            >
              {DIGITS.map((d) => (
                <span key={d} className="block h-[1.22em] leading-[1.22em] text-center">
                  {d}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
});
