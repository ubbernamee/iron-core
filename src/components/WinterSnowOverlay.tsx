import React, { useEffect, useRef } from 'react';

interface WinterSnowOverlayProps {
  enabled: boolean;
  isLightTheme?: boolean;
  workoutProgress?: number;
  hapticsEnabled?: boolean;
}

interface Flake {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  phase: number;
  swayAmp: number;
  swayFreq: number;
  rot: number;
  vrot: number;
  opacity: number;
  kind: 'dust' | 'bokeh' | 'crystal' | 'sparkle';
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
  spriteIdx: number; // 0 = ice, 1 = champagne, 2 = white
}

export function triggerWinterSnowball(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ironcore:throw-snowball'));
  }
}

export function triggerNewYearFirework(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ironcore:ny-firework'));
  }
}

function makeSprite(size: number, draw: (ctx: CanvasRenderingContext2D, half: number) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) draw(ctx, size / 2);
  return c;
}

function buildSprites(isLightTheme: boolean) {
  const rgb = isLightTheme ? '90, 148, 204' : '236, 246, 255';
  const goldRgb = isLightTheme ? '217, 119, 6' : '254, 243, 199';

  const crystal = makeSprite(32, (ctx, half) => {
    const r = half - 2;
    ctx.translate(half, half);
    ctx.strokeStyle = `rgb(${rgb})`;
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    for (let a = 0; a < 6; a++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -r);
      ctx.moveTo(0, -r * 0.58);
      ctx.lineTo(-r * 0.24, -r * 0.8);
      ctx.moveTo(0, -r * 0.58);
      ctx.lineTo(r * 0.24, -r * 0.8);
      ctx.stroke();
    }
  });

  const bokeh = makeSprite(24, (ctx, half) => {
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, `rgba(${rgb}, 1)`);
    grad.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(half, half, half, 0, Math.PI * 2);
    ctx.fill();
  });

  const sparkle = makeSprite(20, (ctx, half) => {
    const r = half - 1;
    ctx.translate(half, half);
    ctx.fillStyle = `rgb(${goldRgb})`;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.quadraticCurveTo(0, 0, 0, r);
    ctx.quadraticCurveTo(0, 0, -r, 0);
    ctx.quadraticCurveTo(0, 0, 0, -r);
    ctx.fill();
  });

  const snowball = makeSprite(32, (ctx, half) => {
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
    grad.addColorStop(0.55, `rgba(${rgb}, 0.65)`);
    grad.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(half, half, half, 0, Math.PI * 2);
    ctx.fill();
  });

  const burstGold = makeSprite(20, (ctx, half) => {
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, `rgba(${goldRgb}, 0.95)`);
    grad.addColorStop(1, `rgba(${goldRgb}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(half, half, half, 0, Math.PI * 2);
    ctx.fill();
  });

  const burstWhite = makeSprite(20, (ctx, half) => {
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(half, half, half, 0, Math.PI * 2);
    ctx.fill();
  });

  return { crystal, bokeh, sparkle, snowball, burstSprites: [bokeh, burstGold, burstWhite], rgb };
}

export const WinterSnowOverlay: React.FC<WinterSnowOverlayProps> = ({
  enabled,
  isLightTheme = false,
  workoutProgress = 0,
  hapticsEnabled = true,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (enabled) {
      root.classList.add('ic-winter-mode');
    } else {
      root.classList.remove('ic-winter-mode');
    }
    return () => {
      root.classList.remove('ic-winter-mode');
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const sprites = buildSprites(isLightTheme);

    let width = window.innerWidth;
    let isMobile = width < 768;
    let height = window.innerHeight;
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

    const flakeCount = width < 640 ? 44 : Math.min(96, Math.max(54, Math.floor(width / 17)));
    const flakes: Flake[] = Array.from({ length: flakeCount }, (_, i) => {
      const kind: Flake['kind'] =
        i % 13 === 0 ? 'sparkle' : i % 7 === 0 ? 'crystal' : i % 4 === 0 ? 'bokeh' : 'dust';
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        r:
          kind === 'crystal'
            ? 4.2 + Math.random() * 3.0
            : kind === 'bokeh'
              ? 2.8 + Math.random() * 2.4
              : kind === 'sparkle'
                ? 2.4 + Math.random() * 1.8
                : 0.9 + Math.random() * 1.2,
        vy:
          kind === 'crystal'
            ? 0.45 + Math.random() * 0.55
            : kind === 'bokeh'
              ? 0.6 + Math.random() * 0.5
              : kind === 'sparkle'
                ? 0.18 + Math.random() * 0.22
                : 0.28 + Math.random() * 0.45,
        vx: (Math.random() - 0.5) * 0.32,
        phase: Math.random() * Math.PI * 2,
        swayAmp: 0.15 + Math.random() * 0.4,
        swayFreq: 0.5 + Math.random() * 0.9,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.016,
        opacity:
          kind === 'crystal'
            ? 0.32 + Math.random() * 0.3
            : kind === 'bokeh'
              ? 0.22 + Math.random() * 0.18
              : kind === 'sparkle'
                ? 0.35 + Math.random() * 0.38
                : 0.2 + Math.random() * 0.32,
        kind,
      };
    });

    const snowballs: Snowball[] = [];
    const bursts: BurstParticle[] = [];

    const spawnBurst = (cx: number, cy: number, spriteIndices: number[], count = 20, speedScale = 1) => {
      for (let p = 0; p < count; p++) {
        const angle = (Math.PI * 2 * p) / count + (Math.random() - 0.5) * 0.45;
        const speed = (1.3 + Math.random() * 3.6) * speedScale;
        bursts.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.7,
          r: 1.6 + Math.random() * 2.4,
          life: 0,
          maxLife: 24 + Math.random() * 18,
          spriteIdx: spriteIndices[p % spriteIndices.length],
        });
      }
    };

    const onThrowSnowball = () => {
      const fromLeft = Math.random() > 0.5;
      const startX = fromLeft ? width * (0.08 + Math.random() * 0.12) : width * (0.8 + Math.random() * 0.12);
      const startY = height * 0.92;
      const targetX = width * (0.22 + Math.random() * 0.56);
      const targetY = height * (0.2 + Math.random() * 0.38);
      const frames = 25 + Math.floor(Math.random() * 6);
      snowballs.push({
        x: startX,
        y: startY,
        vx: (targetX - startX) / frames,
        vy: (targetY - startY) / frames - 3.9,
        targetY,
        r: 7.5 + Math.random() * 2,
      });
    };

    const onNewYearFirework = () => {
      spawnBurst(width * (0.26 + Math.random() * 0.12), height * 0.28, [1, 1, 0, 2], 24, 1.1);
      window.setTimeout(() => {
        spawnBurst(width * (0.62 + Math.random() * 0.12), height * 0.24, [1, 1, 0, 2], 24, 1.1);
      }, 170);
      window.setTimeout(() => {
        spawnBurst(width * 0.5, height * 0.36, [1, 2, 0, 1], 28, 1.2);
      }, 340);
    };

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('button, [role="button"], .native-check-btn')) return;
      spawnBurst(e.clientX, e.clientY, [0, 1, 2], 5, 0.45);
    };

    let rafId = 0;
    let tick = 0;
    let currentWind = 0;
    let gyroWind = 0;
    let targetWind = (Math.random() - 0.5) * 0.6;
    let nextGustAt = 3 + Math.random() * 4;
    let lastDrawAt = 0;
    let scrollPauseUntil = 0;

    const onScrollOrTouchMove = () => {
      if (isMobile) {
        scrollPauseUntil = performance.now() + 130;
      }
    };

    const render = (now: number) => {
      rafId = window.requestAnimationFrame(render);
      if (isMobile && now < scrollPauseUntil && snowballs.length === 0) return;
      const hasAction = snowballs.length > 0 || bursts.length > 0;
      const minFrameMs = isMobile && !hasAction ? 28 : 16; // ~35fps idle on mobile, 60fps during action
      if (lastDrawAt && now - lastDrawAt < minFrameMs) return;
      const dt = lastDrawAt ? Math.min(0.05, (now - lastDrawAt) / 1000) : 0.016;
      lastDrawAt = now;
      tick += dt;

      if (tick > nextGustAt) {
        targetWind = (Math.random() - 0.5) * 1.1;
        nextGustAt = tick + 2.5 + Math.random() * 5.5;
      }
      currentWind += (targetWind - currentWind) * 0.012;

      ctx.clearRect(0, 0, width, height);

      // 1. Sprite-cached snowfall (zero gradient allocations per frame)
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        const depthMul = f.kind === 'bokeh' ? 1.35 : f.kind === 'crystal' ? 1.05 : 0.7;
        f.y += f.vy;
        f.x += f.vx + (currentWind + gyroWind) * depthMul + Math.sin(tick * f.swayFreq + f.phase) * f.swayAmp;
        f.rot += f.vrot + currentWind * 0.008;

        if (f.y > height + 14) {
          f.y = -14;
          f.x = Math.random() * width;
        }
        if (f.x < -14) f.x = width + 14;
        if (f.x > width + 14) f.x = -14;

        if (f.kind === 'crystal') {
          const d = f.r * 2.2;
          ctx.save();
          ctx.globalAlpha = f.opacity;
          ctx.translate(f.x, f.y);
          ctx.rotate(f.rot);
          ctx.drawImage(sprites.crystal, -d * 0.5, -d * 0.5, d, d);
          ctx.restore();
        } else if (f.kind === 'sparkle') {
          const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(tick * 2.2 + f.phase));
          const d = f.r * (1.4 + twinkle * 0.8);
          ctx.globalAlpha = f.opacity * twinkle;
          ctx.drawImage(sprites.sparkle, f.x - d * 0.5, f.y - d * 0.5, d, d);
        } else if (f.kind === 'bokeh') {
          const d = f.r * 2;
          ctx.globalAlpha = f.opacity;
          ctx.drawImage(sprites.bokeh, f.x - f.r, f.y - f.r, d, d);
        } else {
          ctx.globalAlpha = f.opacity;
          ctx.fillStyle = `rgb(${sprites.rgb})`;
          ctx.fillRect(f.x - f.r * 0.5, f.y - f.r * 0.5, f.r * 1.4, f.r * 1.4);
        }
      }

      // 2. Flying snowballs (pre-rendered sprite)
      ctx.globalAlpha = 1;
      for (let i = snowballs.length - 1; i >= 0; i--) {
        const sb = snowballs[i];
        sb.x += sb.vx;
        sb.y += sb.vy;
        sb.vy += 0.28;

        const d = sb.r * 2.8;
        ctx.drawImage(sprites.snowball, sb.x - d * 0.5, sb.y - d * 0.5, d, d);

        if (sb.y <= sb.targetY && sb.vy >= -2) {
          spawnBurst(sb.x, sb.y, [0, 2, 1], 20, 0.95);
          snowballs.splice(i, 1);
        } else if (sb.y > height + 40) {
          snowballs.splice(i, 1);
        }
      }

      // 3. Burst particles (pre-rendered sprites)
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.life += 1;
        b.x += b.vx;
        b.y += b.vy;
        b.vy += 0.11;
        b.vx *= 0.94;

        const alpha = Math.max(0, 1 - b.life / b.maxLife);
        const d = b.r * (1.8 + alpha * 1.6);
        ctx.globalAlpha = alpha * 0.95;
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
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('scroll', onScrollOrTouchMove, { passive: true, capture: true });
    window.addEventListener('touchmove', onScrollOrTouchMove, { passive: true });
    const onDeviceOrientation = (ev: DeviceOrientationEvent) => {
      if (typeof ev.gamma === 'number' && Number.isFinite(ev.gamma)) {
        const clamped = Math.max(-35, Math.min(35, ev.gamma));
        gyroWind = (clamped / 35) * 1.35;
      }
    };
    window.addEventListener('deviceorientation', onDeviceOrientation, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    startLoop();

    return () => {
      stopLoop();
      window.removeEventListener('resize', resize);
      window.removeEventListener('ironcore:throw-snowball', onThrowSnowball);
      window.removeEventListener('ironcore:ny-firework', onNewYearFirework);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('scroll', onScrollOrTouchMove, true);
      window.removeEventListener('touchmove', onScrollOrTouchMove);
      window.removeEventListener('deviceorientation', onDeviceOrientation);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [enabled, isLightTheme]);

  if (!enabled) return null;

  return (
    <>
      <div
        aria-hidden="true"
        className="fixed top-0 left-0 right-0 h-28 z-[124] pointer-events-none"
        style={{
          background: isLightTheme
            ? 'radial-gradient(60% 100% at 15% 0%, rgba(186, 230, 253, 0.24) 0%, transparent 70%), radial-gradient(50% 100% at 85% 0%, rgba(254, 243, 199, 0.24) 0%, transparent 70%)'
            : 'radial-gradient(60% 100% at 15% 0%, rgba(186, 230, 253, 0.085) 0%, transparent 70%), radial-gradient(50% 100% at 85% 0%, rgba(253, 230, 138, 0.065) 0%, transparent 70%)',
        }}
      />
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="fixed inset-0 z-[125] pointer-events-none"
      />
      {/* Melting Crystalline Frost Edge Vignette (melts from 100% -> 0% as workout sets complete) */}
      <div
        aria-hidden="true"
        data-haptics={hapticsEnabled ? '1' : '0'}
        style={{
          opacity: Math.max(0, Math.min(1, 1 - workoutProgress * 1.15)) * (isLightTheme ? 0.22 : 0.38),
          transition: 'opacity 600ms ease-out',
          background:
            'radial-gradient(ellipse at 0% 0%, rgba(186,230,253,0.44) 0%, transparent 32%), radial-gradient(ellipse at 100% 0%, rgba(186,230,253,0.44) 0%, transparent 32%), radial-gradient(ellipse at 50% 100%, rgba(125,211,252,0.18) 0%, transparent 36%)',
        }}
        className="pointer-events-none fixed inset-0 z-[5]"
      />
    </>
  );
};
