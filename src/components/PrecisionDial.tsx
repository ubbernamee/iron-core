import React, { useCallback, useEffect, useRef } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';

interface PrecisionDialProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (nextValue: number) => void;
  hapticsEnabled?: boolean;
  soundEnabled?: boolean;
}

const PX_PER_STEP = 14;
const VISIBLE_TICKS_HALF = 14;

export const PrecisionDial: React.FC<PrecisionDialProps> = React.memo(({
  label,
  value,
  min,
  max,
  step,
  unit = '',
  onChange,
  hapticsEnabled = true,
  soundEnabled = false,
}) => {
  const dragStartXRef = useRef<number | null>(null);
  const startValRef = useRef<number>(value);
  const lastEmittedRef = useRef<number>(value);
  const floatValRef = useRef<number>(value);

  // Momentum tracking
  const lastXRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const velocityPxPerMsRef = useRef<number>(0);
  const rafRef = useRef<number>(0);

  const stopInertia = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
  }, []);

  useEffect(() => {
    floatValRef.current = value;
    lastEmittedRef.current = value;
  }, [value]);

  useEffect(() => stopInertia, [stopInertia]);

  const clampAndSnap = useCallback(
    (raw: number) => {
      const clamped = Math.max(min, Math.min(max, raw));
      const snapped = Math.round((clamped - min) / step) * step + min;
      return Number(snapped.toFixed(2));
    },
    [min, max, step]
  );

  const commitValue = useCallback(
    (next: number, speedNorm = 0.45) => {
      const snapped = clampAndSnap(next);
      if (snapped !== lastEmittedRef.current) {
        lastEmittedRef.current = snapped;
        NativeiOSBridge.haptic('light', hapticsEnabled);
        onChange(snapped);
      }
    },
    [clampAndSnap, hapticsEnabled, soundEnabled, onChange]
  );

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    stopInertia();
    dragStartXRef.current = e.clientX;
    startValRef.current = value;
    floatValRef.current = value;
    lastEmittedRef.current = value;
    lastXRef.current = e.clientX;
    lastTimeRef.current = performance.now();
    velocityPxPerMsRef.current = 0;
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch {}
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartXRef.current === null) return;
    const now = performance.now();
    const dt = Math.max(1, now - lastTimeRef.current);
    const instantV = (e.clientX - lastXRef.current) / dt;
    velocityPxPerMsRef.current = velocityPxPerMsRef.current * 0.65 + instantV * 0.35;
    lastXRef.current = e.clientX;
    lastTimeRef.current = now;

    const dx = e.clientX - dragStartXRef.current;
    const rawVal = startValRef.current + (-dx / PX_PER_STEP) * step;
    floatValRef.current = Math.max(min, Math.min(max, rawVal));
    const speedNorm = Math.min(1, Math.abs(velocityPxPerMsRef.current) / 1.4);
    commitValue(floatValRef.current, speedNorm);
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartXRef.current === null) return;
    dragStartXRef.current = null;
    try { if (e.currentTarget.hasPointerCapture?.(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch {}

    // Launch smooth inertial flick if velocity is significant
    let v = velocityPxPerMsRef.current;
    if (Math.abs(v) > 0.18) {
      let prevTs = performance.now();
      const stepInertia = (ts: number) => {
        const dt = Math.min(32, Math.max(1, ts - prevTs));
        prevTs = ts;
        const deltaPx = v * dt;
        const nextFloat = floatValRef.current + (-deltaPx / PX_PER_STEP) * step;
        if (nextFloat <= min || nextFloat >= max) {
          floatValRef.current = Math.max(min, Math.min(max, nextFloat));
          commitValue(floatValRef.current, Math.min(1, Math.abs(v) / 1.4));
          rafRef.current = 0;
          return;
        }
        floatValRef.current = nextFloat;
        commitValue(floatValRef.current, Math.min(1, Math.abs(v) / 1.4));
        v *= Math.pow(0.91, dt / 16);
        if (Math.abs(v) > 0.03) {
          rafRef.current = requestAnimationFrame(stepInertia);
        } else {
          rafRef.current = 0;
        }
      };
      rafRef.current = requestAnimationFrame(stepInertia);
    }
  };

  const currentStepIndex = Math.round((value - min) / step);
  const totalSteps = Math.round((max - min) / step);
  const isNearMultiple = (v: number, m: number) => Math.abs(v - Math.round(v / m) * m) < 1e-4;
  const ticks: { idx: number; offsetPx: number; isMajor: boolean; isMid: boolean; val: number }[] = [];
  for (let d = -VISIBLE_TICKS_HALF; d <= VISIBLE_TICKS_HALF; d++) {
    const idx = currentStepIndex + d;
    if (idx < 0 || idx > totalSteps) continue;
    const val = Number((min + idx * step).toFixed(2));
    let isMajor = false;
    let isMid = false;
    if (Math.abs(step - 2.5) < 1e-4) {
      isMajor = isNearMultiple(val, 10);
      isMid = !isMajor && isNearMultiple(val, 5);
    } else if (Math.abs(step - 1) < 1e-4) {
      isMajor = val === min || isNearMultiple(val, 5);
    } else if (Math.abs(step - 0.5) < 1e-4) {
      isMajor = isNearMultiple(val, 5);
      isMid = !isMajor && isNearMultiple(val, 1);
    } else {
      isMajor = isNearMultiple(val, step * 5);
    }
    ticks.push({
      idx,
      offsetPx: d * PX_PER_STEP,
      isMajor,
      isMid,
      val,
    });
  }

  return (
    <div className="slate-well rounded-2xl p-3 select-none space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium luma-muted">{label}</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              stopInertia();
              commitValue(value - step);
            }}
            aria-label={`Уменьшить ${label}`}
            className="w-7 h-7 rounded-lg luma-surface-tile font-mono text-xs font-semibold flex items-center justify-center active:scale-90 transition-transform"
          >
            −
          </button>
          <span className="min-w-[68px] text-center font-mono tabular text-[15px] font-bold luma-title">
            {value}
            {unit ? <span className="font-sans text-[11px] font-normal luma-muted ml-0.5">{unit}</span> : null}
          </span>
          <button
            type="button"
            onClick={() => {
              stopInertia();
              commitValue(value + step);
            }}
            aria-label={`Увеличить ${label}`}
            className="w-7 h-7 rounded-lg luma-surface-tile font-mono text-xs font-semibold flex items-center justify-center active:scale-90 transition-transform"
          >
            +
          </button>
        </div>
      </div>

      {/* Calibrated Interactive Ruler Track with Soft Edge Mask (no recessed box) */}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        style={{ touchAction: 'pan-y' }}
        className="ic-dial-track relative h-11 overflow-hidden cursor-ew-resize"
      >
        {/* Single crisp center needle */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-0.5 h-[22px] w-[1.5px] -translate-x-1/2 rounded-full z-10"
          style={{ backgroundColor: 'var(--ic-accent, #ffffff)' }}
        />

        <div className="pointer-events-none absolute inset-0">
          {ticks.map((t) => {
            const isExact = Math.abs(t.val - value) < 1e-4;
            const barHeightPx = t.isMajor ? 15 : t.isMid ? 11 : 7;
            const tickOpacity = isExact ? 0 : t.isMajor ? 0.42 : t.isMid ? 0.26 : 0.16;
            return (
              <div
                key={t.idx}
                style={{
                  left: '50%',
                  transform: `translate3d(${t.offsetPx}px, 0, 0) translateX(-50%)`,
                }}
                className="absolute top-1.5 flex flex-col items-center"
              >
                <div
                  style={{
                    height: `${barHeightPx}px`,
                    backgroundColor: 'var(--ic-ink)',
                    opacity: tickOpacity,
                  }}
                  className="w-[1px] rounded-full"
                />
                {t.isMajor && (
                  <span
                    style={{
                      color: isExact ? 'var(--ic-ink)' : 'var(--ic-ink-muted)',
                      opacity: isExact ? 1 : 0.72,
                    }}
                    className={`text-[9px] font-mono tabular-nums mt-1.5 leading-none ${
                      isExact ? 'font-semibold' : 'font-normal'
                    }`}
                  >
                    {t.val}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});
