import React, { useEffect, useRef, useState } from 'react';
import type { WinterModeLevel } from '../types';

interface WinterSnowOverlayProps {
  level?: WinterModeLevel;
  enabled?: boolean;
  isLightTheme?: boolean;
  workoutProgress?: number;
  hapticsEnabled?: boolean;
  isPaused?: boolean;
}

type DepthLayer = 0 | 1 | 2; // 0 = far/quiet, 1 = mid, 2 = near/soft

interface Flake {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  phase: number;
  swayAmp: number;
  swayFreq: number;
  opacity: number;
  layer: DepthLayer;
}

interface Snowball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  r: number;
}

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
  spriteIdx: number; // 0 = ice bokeh, 1 = frost white
}

export { triggerNewYearFirework, triggerWinterFrostBurst, triggerWinterSnowball } from '../utils/winterFx';

function makeSprite(size: number, draw: (ctx: CanvasRenderingContext2D, half: number) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) draw(ctx, size / 2);
  return c;
}

function buildSprites(isLightTheme: boolean) {
  const rgb = isLightTheme ? '92, 138, 184' : '226, 240, 255';

  const bokeh = makeSprite(24, (ctx, half) => {
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, `rgba(${rgb}, 0.95)`);
    grad.addColorStop(0.55, `rgba(${rgb}, 0.40)`);
    grad.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(half, half, half, 0, Math.PI * 2);
    ctx.fill();
  });

  const softNear = makeSprite(36, (ctx, half) => {
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, `rgba(${rgb}, 0.85)`);
    grad.addColorStop(0.45, `rgba(${rgb}, 0.34)`);
    grad.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(half, half, half, 0, Math.PI * 2);
    ctx.fill();
  });

  const snowball = makeSprite(32, (ctx, half) => {
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
    grad.addColorStop(0.55, `rgba(${rgb}, 0.62)`);
    grad.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(half, half, half, 0, Math.PI * 2);
    ctx.fill();
  });

  const burstWhite = makeSprite(20, (ctx, half) => {
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, `rgba(${isLightTheme ? '100, 152, 200' : '240, 249, 255'}, 0.92)`);
    grad.addColorStop(1, `rgba(${isLightTheme ? '100, 152, 200' : '240, 249, 255'}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(half, half, half, 0, Math.PI * 2);
    ctx.fill();
  });

  return { bokeh, softNear, snowball, burstSprites: [bokeh, burstWhite], rgb };
}

export const WinterSnowOverlay: React.FC<WinterSnowOverlayProps> = ({
  level,
  enabled,
  isLightTheme = false,
  workoutProgress = 0,
  hapticsEnabled = true,
  isPaused = false,
}) => {
  const effectiveLevel: WinterModeLevel = level ?? (enabled === false ? 'off' : 'full');
  const isActive = effectiveLevel !== 'off';
  const showSnow = effectiveLevel === 'full';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [is3DInteracting, setIs3DInteracting] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (isActive) {
      root.classList.add('ic-winter-mode');
    } else {
      root.classList.remove('ic-winter-mode');
    }
    return () => {
      root.classList.remove('ic-winter-mode');
    };
  }, [isActive]);

  useEffect(() => {
    if (!showSnow || typeof window === 'undefined') {
      setIs3DInteracting(false);
      return;
    }
    const on3DInteract = (ev: Event) => {
      const detail = (ev as CustomEvent<{ active?: boolean }>).detail;
      setIs3DInteracting(Boolean(detail?.active));
    };
    window.addEventListener('ironcore:3d-interact', on3DInteract);
    return () => window.removeEventListener('ironcore:3d-interact', on3DInteract);
  }, [showSnow]);

  useEffect(() => {
    if (!showSnow || isPaused) return;
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const sprites = buildSprites(isLightTheme);

    let width = window.innerWidth;
    let height = window.innerHeight;
    let isMobile = width < 768;
    let dpr = width < 640 ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      isMobile = width < 768;
      dpr = width < 640 ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    // 3-layer depth snowfall: ~56% far quiet dust, ~32% mid soft bokeh, ~12% rare large near flakes
    const flakeCount = width < 640 ? 28 : Math.min(68, Math.max(40, Math.floor(width / 22)));
    const flakes: Flake[] = Array.from({ length: flakeCount }, (_, i) => {
      const layer: DepthLayer = i % 8 === 0 ? 2 : i % 3 === 0 ? 1 : 0;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        r:
          layer === 2
            ? 5.4 + Math.random() * 3.2
            : layer === 1
              ? 2.6 + Math.random() * 1.8
              : 0.9 + Math.random() * 0.9,
        vy:
          layer === 2
            ? 0.58 + Math.random() * 0.36
            : layer === 1
              ? 0.38 + Math.random() * 0.28
              : 0.20 + Math.random() * 0.22,
        vx: (Math.random() - 0.5) * (layer === 2 ? 0.28 : 0.18),
        phase: Math.random() * Math.PI * 2,
        swayAmp: layer === 2 ? 0.32 + Math.random() * 0.26 : layer === 1 ? 0.20 + Math.random() * 0.18 : 0.10 + Math.random() * 0.12,
        swayFreq: 0.45 + Math.random() * 0.75,
        opacity:
          layer === 2
            ? 0.22 + Math.random() * 0.14
            : layer === 1
              ? 0.18 + Math.random() * 0.12
              : 0.14 + Math.random() * 0.10,
        layer,
      };
    });

    const snowballs: Snowball[] = [];
    const bursts: BurstParticle[] = [];

    const spawnBurst = (cx: number, cy: number, spriteIndices: number[], count = 16, speedScale = 1, maxLifeBase = 24) => {
      for (let p = 0; p < count; p++) {
        const angle = (Math.PI * 2 * p) / count + (Math.random() - 0.5) * 0.42;
        const speed = (1.1 + Math.random() * 2.8) * speedScale;
        bursts.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.45,
          r: 1.4 + Math.random() * 2.0,
          life: 0,
          maxLife: maxLifeBase + Math.random() * 8,
          spriteIdx: spriteIndices[p % spriteIndices.length],
        });
      }
    };

    const onThrowSnowball = () => {
      const fromLeft = Math.random() > 0.5;
      const startX = fromLeft ? width * (0.1 + Math.random() * 0.1) : width * (0.8 + Math.random() * 0.1);
      const startY = height * 0.9;
      const targetX = width * (0.24 + Math.random() * 0.52);
      const targetY = height * (0.22 + Math.random() * 0.34);
      const frames = 24 + Math.floor(Math.random() * 5);
      snowballs.push({
        x: startX,
        y: startY,
        vx: (targetX - startX) / frames,
        vy: (targetY - startY) / frames - 3.6,
        targetY,
        r: 7 + Math.random() * 1.8,
      });
    };

    const fireworkTimers: number[] = [];
    const onNewYearFirework = () => {
      spawnBurst(width * (0.26 + Math.random() * 0.12), height * 0.28, [0, 1], 18, 0.95, 28);
      const id = window.setTimeout(() => {
        spawnBurst(width * (0.62 + Math.random() * 0.12), height * 0.24, [1, 0], 18, 0.95, 28);
      }, 160);
      fireworkTimers.push(id);
    };

    // Subtle ~0.5s frost dust burst for heavy set / PR completion (no confetti)
    const onFrostBurst = (ev: Event) => {
      const detail = (ev as CustomEvent<{ x?: number; y?: number }>).detail;
      const cx = typeof detail?.x === 'number' ? detail.x : width * 0.5;
      const cy = typeof detail?.y === 'number' ? detail.y : height * 0.38;
      spawnBurst(cx, cy, [0, 1], 14, 0.72, 22);
    };

    let rafId = 0;
    let tick = 0;
    let currentWind = 0;
    let targetWind = (Math.random() - 0.5) * 0.45;
    let nextGustAt = 3.5 + Math.random() * 4.5;
    let lastDrawAt = 0;
    let scrollPauseUntil = 0;
    let dragPaused = false;

    const onScrollOrTouchMove = () => {
      scrollPauseUntil = performance.now() + 180;
    };

    const on3DPause = (ev: Event) => {
      const detail = (ev as CustomEvent<{ active?: boolean }>).detail;
      dragPaused = Boolean(detail?.active);
    };

    const render = (now: number) => {
      rafId = window.requestAnimationFrame(render);
      const hasAction = snowballs.length > 0 || bursts.length > 0;
      if ((now < scrollPauseUntil || dragPaused) && !hasAction) return;
      const minFrameMs = isMobile && !hasAction ? 33 : 16;
      if (lastDrawAt && now - lastDrawAt < minFrameMs) return;
      const dt = lastDrawAt ? Math.min(0.05, (now - lastDrawAt) / 1000) : 0.016;
      lastDrawAt = now;
      tick += dt;

      if (tick > nextGustAt) {
        targetWind = (Math.random() - 0.5) * 0.72;
        nextGustAt = tick + 3.5 + Math.random() * 5.5;
      }
      currentWind += (targetWind - currentWind) * 0.012;

      ctx.clearRect(0, 0, width, height);

      const centerX = width * 0.5;
      const centerY = height * 0.46;
      const invRx = 1 / Math.max(120, width * 0.42);
      const invRy = 1 / Math.max(160, height * 0.36);

      // 1. 3-layer sprite-cached snowfall with soft radial attenuation over active central reading/3D zone
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        const depthMul = f.layer === 2 ? 1.4 : f.layer === 1 ? 0.95 : 0.55;
        f.y += f.vy;
        f.x += f.vx + currentWind * depthMul + Math.sin(tick * f.swayFreq + f.phase) * f.swayAmp;

        if (f.y > height + 16) {
          f.y = -16;
          f.x = Math.random() * width;
        }
        if (f.x < -16) f.x = width + 16;
        if (f.x > width + 16) f.x = -16;

        // Soft radial mask: reduce density/opacity over center weights, timer & 3D scene
        const dx = (f.x - centerX) * invRx;
        const dy = (f.y - centerY) * invRy;
        const distSq = dx * dx + dy * dy;
        const centerAtten = distSq >= 1 ? 1 : 0.22 + 0.78 * distSq;

        ctx.globalAlpha = f.opacity * centerAtten;
        if (f.layer === 2) {
          const d = f.r * 2.2;
          ctx.drawImage(sprites.softNear, f.x - d * 0.5, f.y - d * 0.5, d, d);
        } else if (f.layer === 1) {
          const d = f.r * 2.0;
          ctx.drawImage(sprites.bokeh, f.x - f.r, f.y - f.r, d, d);
        } else {
          ctx.fillStyle = `rgb(${sprites.rgb})`;
          ctx.fillRect(f.x - f.r * 0.5, f.y - f.r * 0.5, f.r * 1.25, f.r * 1.25);
        }
      }

      // 2. Flying snowballs (Co-op frosty ping)
      ctx.globalAlpha = 1;
      for (let i = snowballs.length - 1; i >= 0; i--) {
        const sb = snowballs[i];
        sb.x += sb.vx;
        sb.y += sb.vy;
        sb.vy += 0.26;

        const d = sb.r * 2.8;
        ctx.drawImage(sprites.snowball, sb.x - d * 0.5, sb.y - d * 0.5, d, d);

        if (sb.y <= sb.targetY && sb.vy >= -2) {
          spawnBurst(sb.x, sb.y, [0, 1], 14, 0.85, 22);
          snowballs.splice(i, 1);
        } else if (sb.y > height + 40) {
          snowballs.splice(i, 1);
        }
      }

      // 3. Subtle frost dust burst particles (~0.5s)
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.life += 1;
        b.x += b.vx;
        b.y += b.vy;
        b.vy += 0.08;
        b.vx *= 0.94;

        const alpha = Math.max(0, 1 - b.life / b.maxLife);
        const d = b.r * (1.7 + alpha * 1.4);
        ctx.globalAlpha = alpha * 0.88;
        ctx.drawImage(sprites.burstSprites[b.spriteIdx], b.x - d * 0.5, b.y - d * 0.5, d, d);

        if (b.life >= b.maxLife) {
          bursts.splice(i, 1);
        }
      }
      ctx.globalAlpha = 1;
    };

    const startLoop = () => {
      if (!rafId && !document.hidden) {
        rafId = window.requestAnimationFrame(render);
      }
    };
    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };
    const onVisibility = () => {
      if (document.hidden) stopLoop();
      else startLoop();
    };

    window.addEventListener('resize', resize);
    window.addEventListener('ironcore:throw-snowball', onThrowSnowball);
    window.addEventListener('ironcore:ny-firework', onNewYearFirework);
    window.addEventListener('ironcore:frost-burst', onFrostBurst);
    window.addEventListener('ironcore:3d-interact', on3DPause);
    window.addEventListener('scroll', onScrollOrTouchMove, { passive: true, capture: true });
    window.addEventListener('touchmove', onScrollOrTouchMove, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    startLoop();

    return () => {
      stopLoop();
      for (const id of fireworkTimers) window.clearTimeout(id);
      window.removeEventListener('resize', resize);
      window.removeEventListener('ironcore:throw-snowball', onThrowSnowball);
      window.removeEventListener('ironcore:ny-firework', onNewYearFirework);
      window.removeEventListener('ironcore:frost-burst', onFrostBurst);
      window.removeEventListener('ironcore:3d-interact', on3DPause);
      window.removeEventListener('scroll', onScrollOrTouchMove, true);
      window.removeEventListener('touchmove', onScrollOrTouchMove);
      document.removeEventListener('visibilitychange', onVisibility);
      ctx.clearRect(0, 0, width, height);
    };
  }, [showSnow, isPaused, isLightTheme]);

  if (!isActive) return null;

  return (
    <>
      <div
        aria-hidden="true"
        className="fixed top-0 left-0 right-0 h-24 z-[124] pointer-events-none"
        style={{
          background: isLightTheme
            ? 'radial-gradient(65% 100% at 50% 0%, rgba(168, 206, 238, 0.22) 0%, transparent 72%)'
            : 'radial-gradient(65% 100% at 50% 0%, rgba(186, 224, 255, 0.08) 0%, transparent 72%)',
        }}
      />
      {showSnow && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          style={{
            opacity: isPaused ? 0 : is3DInteracting ? 0.14 : 1,
            transition: 'opacity 220ms ease-out',
          }}
          className="fixed inset-0 z-[125] pointer-events-none"
        />
      )}
      {/* Melting Crystalline Frost Edge Vignette (melts from 100% -> 0% as workout sets complete) */}
      <div
        aria-hidden="true"
        data-haptics={hapticsEnabled ? '1' : '0'}
        style={{
          opacity: Math.max(0, Math.min(1, 1 - workoutProgress * 1.15)) * (isLightTheme ? 0.18 : 0.30),
          transition: 'opacity 600ms ease-out',
          background: isLightTheme
            ? 'radial-gradient(ellipse at 0% 0%, rgba(148,196,232,0.34) 0%, transparent 32%), radial-gradient(ellipse at 100% 0%, rgba(148,196,232,0.34) 0%, transparent 32%)'
            : 'radial-gradient(ellipse at 0% 0%, rgba(186,230,253,0.36) 0%, transparent 30%), radial-gradient(ellipse at 100% 0%, rgba(186,230,253,0.36) 0%, transparent 30%), radial-gradient(ellipse at 50% 100%, rgba(125,211,252,0.12) 0%, transparent 34%)',
        }}
        className="pointer-events-none fixed inset-0 z-[5]"
      />
    </>
  );
};
