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
  const ticks: { idx: number; offsetPx: number; isMajor: boolean; val: number }[] = [];
  for (let d = -VISIBLE_TICKS_HALF; d <= VISIBLE_TICKS_HALF; d++) {
    const idx = currentStepIndex + d;
    if (idx < 0 || idx > totalSteps) continue;
    ticks.push({
      idx,
      offsetPx: d * PX_PER_STEP,
      isMajor: idx % 5 === 0,
      val: Number((min + idx * step).toFixed(2)),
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

      {/* Calibrated Interactive Ruler Track with Flick Inertia */}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        style={{ touchAction: 'pan-y' }}
        className="ic-dial-track relative h-10 rounded-xl overflow-hidden cursor-ew-resize"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1 bottom-1 w-[2px] -translate-x-1/2 rounded-full z-10"
          style={{ backgroundColor: 'var(--ic-accent, #ffffff)' }}
        />

        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          {ticks.map((t) => {
            const stepDist = Math.abs(t.offsetPx) / PX_PER_STEP;
            const distRatio = Math.min(1, stepDist / VISIBLE_TICKS_HALF);
            // Gaussian optical crown magnification near center needle
            const crownBoost = Math.exp(-(stepDist * stepDist) / 7.5);
            const opacity = Math.max(0.12, Math.min(1, (1 - distRatio * 0.84) * (0.68 + crownBoost * 0.42)));
            const barHeightPx = (t.isMajor ? 14 : 9) + crownBoost * (t.isMajor ? 7.5 : 5.5);
            const isNearCenter = stepDist <= 1.25;
            return (
              <div
                key={t.idx}
                style={{
                  transform: `translate3d(${t.offsetPx}px, 0, 0)`,
                  opacity,
                }}
                className="absolute flex flex-col items-center justify-center"
              >
                <div
                  style={{
                    height: `${barHeightPx.toFixed(1)}px`,
                    backgroundColor: isNearCenter
                      ? 'var(--ic-accent)'
                      : t.isMajor
                      ? 'var(--ic-ink)'
                      : 'var(--ic-ink-muted)',
                    opacity: isNearCenter ? 0.95 : t.isMajor ? 0.72 : 0.45,
                    transition: 'height 110ms ease-out, background-color 140ms ease',
                  }}
                  className={`rounded-full ${t.isMajor ? 'w-[1.5px]' : 'w-[1px]'}`}
                />
                {t.isMajor && (
                  <span
                    style={{
                      transform: `scale(${(0.92 + crownBoost * 0.18).toFixed(3)})`,
                      color: isNearCenter ? 'var(--ic-ink)' : 'var(--ic-ink-muted)',
                    }}
                    className="text-[8px] font-mono tabular mt-0.5 leading-none transition-transform duration-100"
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
