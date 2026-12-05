import React, { useEffect, useRef } from 'react';

interface AnimatedNumberProps {
  value: number;
  decimals?: number;
}

function formatNum(val: number, target: number, decimals: number): string {
  if (decimals > 0) return String(Number(val.toFixed(decimals)));
  const isHalf = Math.abs(target % 1) > 0.01;
  if (isHalf) return String(Math.round(val * 4) / 4);
  return String(Math.round(val));
}

export const AnimatedNumber: React.FC<AnimatedNumberProps> = React.memo(({ value, decimals = 0 }) => {
  const numericTarget = Number(value) || 0;
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const prevValRef = useRef<number>(numericTarget);

  useEffect(() => {
    const el = spanRef.current;
    const startVal = prevValRef.current;
    const endVal = numericTarget;

    if (!el || Math.abs(endVal - startVal) < 0.01) {
      if (el) el.textContent = formatNum(endVal, endVal, decimals);
      prevValRef.current = endVal;
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      el.textContent = formatNum(endVal, endVal, decimals);
      prevValRef.current = endVal;
      return;
    }

    const duration = 260;
    const startTime = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const easeOut = 1 - Math.pow(1 - t, 3);
      const current = startVal + (endVal - startVal) * easeOut;
      if (spanRef.current) {
        spanRef.current.textContent = formatNum(current, endVal, decimals);
      }
      if (t < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        if (spanRef.current) {
          spanRef.current.textContent = formatNum(endVal, endVal, decimals);
        }
        prevValRef.current = endVal;
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [numericTarget, decimals]);

  return <span ref={spanRef}>{formatNum(numericTarget, numericTarget, decimals)}</span>;
});
