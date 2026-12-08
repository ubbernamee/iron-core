import React, { useEffect, useRef, useState } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';

interface SplashScreenProps {
  isReady: boolean;
  hapticsEnabled?: boolean;
  soundEnabled?: boolean;
  onExitStart?: () => void;
}

interface SplashPalette {
  bg: string;
  panel: string;
  plateBody: string;
  ink: string;
  muted: string;
  hairline: string;
  accent: string;
  light: boolean;
}

const WARM_START_KEY = 'ironcore_splash_warm_v3';

function readThemePalette(): SplashPalette {
  const theme =
    typeof document !== 'undefined'
      ? document.documentElement.getAttribute('data-theme') || 'graphite'
      : 'graphite';

  const cssAccent =
    typeof document !== 'undefined'
      ? getComputedStyle(document.documentElement).getPropertyValue('--ic-accent').trim()
      : '';

  if (theme === 'luma-light') {
    return {
      bg: '#f2f2f0',
      panel: '#ecece9',
      plateBody: '#dfdfd9',
      ink: '#111214',
      muted: 'rgba(17, 18, 20, 0.48)',
      hairline: 'rgba(17, 18, 20, 0.12)',
      accent: cssAccent || '#e54826',
      light: true,
    };
  }
  if (theme === 'ios-dark') {
    return {
      bg: '#000000',
      panel: '#060709',
      plateBody: '#111318',
      ink: '#ffffff',
      muted: 'rgba(255, 255, 255, 0.44)',
      hairline: 'rgba(255, 255, 255, 0.11)',
      accent: cssAccent || '#ff5a1f',
      light: false,
    };
  }
  if (theme === 'titanium') {
    return {
      bg: '#0d0f13',
      panel: '#12161e',
      plateBody: '#1b202b',
      ink: '#eef2f7',
      muted: 'rgba(238, 242, 247, 0.46)',
      hairline: 'rgba(238, 242, 247, 0.12)',
      accent: cssAccent || '#cbd5e1',
      light: false,
    };
  }
  return {
    bg: '#0f1115',
    panel: '#12151b',
    plateBody: '#1c2029',
    ink: '#f4f6fa',
    muted: 'rgba(244, 246, 250, 0.46)',
    hairline: 'rgba(244, 246, 250, 0.12)',
    accent: cssAccent || '#c8f550',
    light: false,
  };
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const easeOutCubic = (t: number): number => 1 - Math.pow(1 - clamp01(t), 3);
const easeInOutQuart = (t: number): number => {
  const x = clamp01(t);
  return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
};

export const SplashScreen: React.FC<SplashScreenProps> = React.memo(({
  isReady,
  hapticsEnabled = false,
  soundEnabled = false,
  onExitStart,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isReadyRef = useRef(isReady);
  const skipRequestedRef = useRef(false);
  const onExitStartRef = useRef(onExitStart);
  const [done, setDone] = useState(false);
  const [isReleasing, setIsReleasing] = useState(false);

  const [isWarmStart] = useState<boolean>(() => {
    try {
      if (typeof sessionStorage === 'undefined') return false;
      const seen = sessionStorage.getItem(WARM_START_KEY) === '1';
      if (!seen) sessionStorage.setItem(WARM_START_KEY, '1');
      return seen;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    isReadyRef.current = isReady;
  }, [isReady]);

  useEffect(() => {
    onExitStartRef.current = onExitStart;
  }, [onExitStart]);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      onExitStartRef.current?.();
      const t = window.setTimeout(() => setDone(true), 120);
      return () => window.clearTimeout(t);
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      onExitStartRef.current?.();
      setDone(true);
      return;
    }

    let W = window.innerWidth;
    let H = window.innerHeight;
    let DPR = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.round(W * DPR);
      canvas.height = Math.round(H * DPR);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const pal = readThemePalette();
    const pressMs = isWarmStart ? 240 : 580;
    const holdUntilMs = isWarmStart ? 480 : 1420;
    const releaseDurMs = isWarmStart ? 320 : 480;

    const startMs = performance.now();
    let impactFired = false;
    let releaseStartMs: number | null = null;
    let rafId = 0;

    const drawWordmark = (
      cx: number,
      cy: number,
      alpha: number,
      trackingPx: number,
      glintT: number
    ) => {
      if (alpha <= 0.01) return;
      const letters = ['I', 'R', 'O', 'N', ' ', 'C', 'O', 'R', 'E'];
      const fontSize = Math.min(34, Math.max(22, W * 0.068));
      ctx.save();
      ctx.globalAlpha = clamp01(alpha);
      ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const widths = letters.map((ch) => ctx.measureText(ch).width);
      const totalW = widths.reduce((a, b) => a + b, 0) + trackingPx * (letters.length - 1);
      let x = cx - totalW / 2;

      ctx.fillStyle = pal.ink;
      for (let i = 0; i < letters.length; i++) {
        const w = widths[i];
        ctx.fillText(letters[i], x + w / 2, cy);
        x += w + trackingPx;
      }

      if (glintT > 0 && glintT < 1) {
        const gx = cx - totalW * 0.7 + glintT * totalW * 1.4;
        const grad = ctx.createLinearGradient(gx - 36, cy - 20, gx + 36, cy + 20);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.5, pal.light ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.62)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = grad;
        ctx.fillRect(cx - totalW / 2 - 10, cy - fontSize, totalW + 20, fontSize * 2);
      }
      ctx.restore();
    };

    const renderFrame = (now: number) => {
      const elapsed = now - startMs;
      const cx = W / 2;
      const cy = H * 0.48;

      // Trigger impact haptic + studio steel clank at compression peak
      if (!impactFired && elapsed >= pressMs) {
        impactFired = true;
        NativeiOSBridge.haptic('medium', hapticsEnabled);
        if (soundEnabled) {
          NativeiOSBridge.playPlateClank(true, 0.74);
        }
      }

      // Start hydraulic release once app is ready AND minimum beat passed (or user tapped to skip)
      if (
        releaseStartMs === null &&
        isReadyRef.current &&
        (elapsed >= holdUntilMs || (skipRequestedRef.current && elapsed >= pressMs * 0.5))
      ) {
        releaseStartMs = now;
        setIsReleasing(true);
        NativeiOSBridge.haptic('light', hapticsEnabled);
        if (soundEnabled) {
          NativeiOSBridge.playCollarLatch(true);
        }
        onExitStartRef.current?.();
      }

      const releaseT =
        releaseStartMs !== null ? easeInOutQuart((now - releaseStartMs) / releaseDurMs) : 0;

      ctx.clearRect(0, 0, W, H);

      const pressT = easeInOutQuart(elapsed / pressMs);
      const startGap = H * 0.24;
      const currentGap =
        releaseStartMs === null ? startGap * (1 - pressT) : releaseT * (H * 0.56);

      // Opaque backdrop behind gap during compression, transparent during hydraulic release
      if (releaseStartMs === null) {
        ctx.fillStyle = pal.bg;
        ctx.fillRect(0, 0, W, H);
      }

      const topBottomY = cy - currentGap;
      const botTopY = cy + currentGap;

      const drawMonolith = (y: number, h: number, isTop: boolean) => {
        if (h <= 0) return;
        const grad = ctx.createLinearGradient(0, y, 0, y + h);
        if (isTop) {
          grad.addColorStop(0, pal.bg);
          grad.addColorStop(0.82, pal.panel);
          grad.addColorStop(1, pal.plateBody);
        } else {
          grad.addColorStop(0, pal.plateBody);
          grad.addColorStop(0.18, pal.panel);
          grad.addColorStop(1, pal.bg);
        }
        ctx.fillStyle = grad;
        ctx.fillRect(0, y, W, h);

        ctx.fillStyle = pal.hairline;
        ctx.fillRect(0, isTop ? y + h - 1.5 : y, W, 1.5);
      };

      drawMonolith(0, Math.max(0, topBottomY), true);
      drawMonolith(botTopY, Math.max(0, H - botTopY), false);

      const sceneAlpha = 1 - easeOutCubic(releaseT * 1.45);
      if (sceneAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = sceneAlpha;

        // Vertical precision vernier millimeter scales on left & right margins
        const tickCount = 34;
        const scaleH = Math.min(H * 0.62, 420);
        const y0 = cy - scaleH / 2;
        for (let i = 0; i <= tickCount; i++) {
          const ty = y0 + (i / tickCount) * scaleH;
          const isMid = i === tickCount / 2;
          const isMaj = i % 5 === 0;
          const len = isMid ? 18 : isMaj ? 12 : 6;
          ctx.strokeStyle = isMid ? pal.accent : pal.hairline;
          ctx.lineWidth = isMid ? 1.5 : 1;
          ctx.beginPath();
          ctx.moveTo(16, ty);
          ctx.lineTo(16 + len, ty);
          ctx.moveTo(W - 16, ty);
          ctx.lineTo(W - 16 - len, ty);
          ctx.stroke();
        }

        // Impact horizon glow + damped kinetic strain wave
        if (elapsed >= pressMs - 20) {
          const impElapsed = Math.max(0, elapsed - (pressMs - 20));
          const impT = clamp01(impElapsed / 720);
          const amp = Math.pow(1 - impT, 2.2) * (isWarmStart ? 14 : 26);
          const freq = 0.032;
          const phase = impElapsed * 0.025;

          if (impT < 0.72) {
            const glowA = (1 - impT / 0.72) * 0.32;
            const hg = ctx.createLinearGradient(0, cy - 36, 0, cy + 36);
            hg.addColorStop(0, 'rgba(0,0,0,0)');
            hg.addColorStop(0.5, pal.accent);
            hg.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.save();
            ctx.globalAlpha = sceneAlpha * glowA;
            ctx.fillStyle = hg;
            ctx.fillRect(0, cy - 36, W, 72);
            ctx.restore();
          }

          ctx.save();
          ctx.strokeStyle = pal.accent;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          const steps = 84;
          for (let i = 0; i <= steps; i++) {
            const u = i / steps;
            const x = u * W;
            const env = Math.sin(u * Math.PI);
            const wave = Math.sin((x - cx) * freq - phase) * amp * env * env;
            const y = cy + wave;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
          ctx.restore();
        }

        // Crisp Wordmark centered above the horizon line
        const wmStart = isWarmStart ? 120 : pressMs + 20;
        const wmAlpha = easeOutCubic((elapsed - wmStart) / (isWarmStart ? 180 : 320));
        const wmTrack = 18 - easeOutCubic((elapsed - wmStart) / (isWarmStart ? 240 : 420)) * 10;
        const glintT = (elapsed - (wmStart + 280)) / 420;
        drawWordmark(cx, cy - 42, wmAlpha * sceneAlpha, wmTrack, glintT);

        // Live Force Vector / Boot Telemetry below horizon
        const loadKg = (easeOutCubic(elapsed / pressMs) * 200).toFixed(1);
        const subAlpha = easeOutCubic((elapsed - 100) / 240);
        ctx.save();
        ctx.globalAlpha = sceneAlpha * subAlpha;
        ctx.fillStyle = pal.muted;
        ctx.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(
          elapsed < pressMs ? `FORCE VECTOR  ·  ${loadKg} KG` : 'CALIBRATED  ·  200.0 KG  ·  READY',
          cx,
          cy + 40
        );
        ctx.restore();

        ctx.restore();
      }

      if (releaseStartMs !== null && now - releaseStartMs >= releaseDurMs) {
        setDone(true);
        return;
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [isWarmStart, hapticsEnabled, soundEnabled]);

  if (done) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      onPointerDown={() => {
        skipRequestedRef.current = true;
      }}
      className={`fixed inset-0 w-full h-[100dvh] z-[120] select-none touch-none ${
        isReleasing ? 'pointer-events-none' : 'cursor-pointer'
      }`}
    />
  );
});
