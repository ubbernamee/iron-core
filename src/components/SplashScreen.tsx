import React, { useEffect, useRef, useState } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';

interface SplashScreenProps {
  isReady: boolean;
  hapticsEnabled?: boolean;
  soundEnabled?: boolean;
  calibrationKg?: number;
  onExitStart?: () => void;
}

interface SplashPalette {
  surface: string;
  cavity: string;
  plateTop: string;
  plateEdge: string;
  bevelHighlight: string;
  bevelShadow: string;
  ink: string;
  muted: string;
  hairline: string;
  accent: string;
  accentRgb: string;
  grainAlpha: number;
  light: boolean;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  life: number;
  maxLife: number;
  accent: boolean;
}

const WARM_START_KEY = 'ironcore_splash_warm_v7';
const LAST_SBD_KEY = 'ironcore_last_sbd_v1';

function readCachedCalibrationKg(propKg?: number): number {
  if (typeof propKg === 'number' && Number.isFinite(propKg) && propKg >= 40) {
    return propKg;
  }
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(LAST_SBD_KEY);
      if (raw) {
        const parsed = parseFloat(raw);
        if (Number.isFinite(parsed) && parsed >= 40) return parsed;
      }
    }
  } catch {}
  return 200;
}

function hexToRgbString(color: string, fallback: string): string {
  const clean = color.trim().replace('#', '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `${r}, ${g}, ${b}`;
  }
  return fallback;
}

/**
 * Reads live IRON CORE CSS design tokens directly from :root / [data-theme]
 * so the splash screen matches all 4 themes + all 5 accent presets 1:1.
 */
function readLiveAppPalette(): SplashPalette {
  const rootEl = typeof document !== 'undefined' ? document.documentElement : null;
  const theme = rootEl?.getAttribute('data-theme') || 'graphite';
  const cs = rootEl ? getComputedStyle(rootEl) : null;
  const getVar = (name: string, fallback: string) => cs?.getPropertyValue(name).trim() || fallback;

  const isLight = theme === 'luma-light';
  const toOpaque = (val: string, fallback: string) =>
    !val || val.startsWith('rgba') || val.startsWith('hsla') || val === 'transparent' ? fallback : val;
  const surface = toOpaque(
    getVar('--ic-surface', ''),
    isLight ? '#f2f2f0' : theme === 'ios-dark' ? '#000000' : '#090b0b'
  );
  const cardBg = toOpaque(
    getVar('--ic-card-solid', '') || getVar('--ic-card-bg', ''),
    isLight ? '#ffffff' : theme === 'ios-dark' ? '#0c0d10' : '#101413'
  );
  const wellBg = toOpaque(
    getVar('--ic-well-bg', ''),
    isLight ? '#e8e8e4' : theme === 'ios-dark' ? '#050608' : '#060808'
  );
  const ink = getVar('--ic-ink', isLight ? '#111214' : '#ffffff');
  const muted = getVar('--ic-ink-muted', isLight ? '#767c86' : '#8b93a1');
  const hairline = getVar('--ic-card-border', isLight ? 'rgba(17,18,20,0.1)' : 'rgba(255,255,255,0.09)');
  const accent = getVar('--ic-accent', isLight ? '#e54826' : theme === 'ios-dark' ? '#ff5a1f' : '#c8f550');
  const accentRgb = getVar('--ic-accent-rgb', hexToRgbString(accent, isLight ? '229, 72, 38' : '200, 245, 80'));

  return {
    surface,
    cavity: isLight ? '#16181c' : wellBg,
    plateTop: surface,
    plateEdge: cardBg,
    bevelHighlight: isLight ? 'rgba(255, 255, 255, 0.95)' : 'rgba(255, 255, 255, 0.22)',
    bevelShadow: isLight ? 'rgba(17, 18, 20, 0.14)' : 'rgba(0, 0, 0, 0.9)',
    ink,
    muted,
    hairline,
    accent,
    accentRgb,
    grainAlpha: isLight ? 0.016 : 0.024,
    light: isLight,
  };
}

/**
 * Pre-renders subtle matte brushed grain once on an offscreen tile (zero per-frame cost).
 */
function createBrushedMetalPattern(
  ctx: CanvasRenderingContext2D,
  isLight: boolean,
  alpha: number
): CanvasPattern | null {
  try {
    const off = document.createElement('canvas');
    off.width = 128;
    off.height = 64;
    const octx = off.getContext('2d');
    if (!octx) return null;

    for (let y = 0; y < off.height; y++) {
      const bright = Math.random() > 0.5;
      const a = (0.35 + Math.random() * 0.65) * alpha;
      octx.fillStyle = isLight
        ? bright
          ? `rgba(255,255,255,${a * 1.3})`
          : `rgba(17,18,20,${a})`
        : bright
          ? `rgba(255,255,255,${a})`
          : `rgba(0,0,0,${a * 1.25})`;
      octx.fillRect(0, y, off.width, 1);
    }
    return ctx.createPattern(off, 'repeat');
  } catch {
    return null;
  }
}

const clamp01 = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 1 : v);
const easeOutCubic = (t: number): number => {
  const x = 1 - clamp01(t);
  return 1 - x * x * x;
};
const easeOutExpo = (t: number): number => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp01(t)));
const easeInExpo = (t: number): number => {
  const x = clamp01(t);
  return x === 0 ? 0 : Math.pow(2, 10 * x - 10);
};
const easeInOutQuart = (t: number): number => {
  const x = clamp01(t);
  return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
};

const LETTERS = ['I', 'R', 'O', 'N', ' ', 'C', 'O', 'R', 'E'];

export const SplashScreen: React.FC<SplashScreenProps> = React.memo(
  ({ isReady, hapticsEnabled = false, soundEnabled = false, calibrationKg, onExitStart }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const isReadyRef = useRef(isReady);
    const calibrationKgRef = useRef<number>(readCachedCalibrationKg(calibrationKg));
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
      if (typeof calibrationKg === 'number' && Number.isFinite(calibrationKg) && calibrationKg >= 40) {
        calibrationKgRef.current = calibrationKg;
        try {
          localStorage.setItem(LAST_SBD_KEY, String(Math.round(calibrationKg * 10) / 10));
        } catch {}
      }
    }, [calibrationKg]);

    useEffect(() => {
      onExitStartRef.current = onExitStart;
    }, [onExitStart]);

    useEffect(() => {
      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      if (prefersReduced) {
        onExitStartRef.current?.();
        const t = window.setTimeout(() => setDone(true), 100);
        return () => window.clearTimeout(t);
      }

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d', { alpha: true });
      if (!ctx) {
        onExitStartRef.current?.();
        setDone(true);
        return;
      }

      const pal = readLiveAppPalette();
      const brushedPattern = window.innerWidth >= 768 ? createBrushedMetalPattern(ctx, pal.light, pal.grainAlpha) : null;

      let W = window.innerWidth;
      let H = window.innerHeight;
      const maxDpr = window.innerWidth < 768 ? 1.5 : 2;
      let DPR = Math.min(window.devicePixelRatio || 1, maxDpr);
      let fontSize = 28;
      let letterWidths: number[] = [];
      let baseTotalW = 0;

      const resize = () => {
        DPR = Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 1.5 : 2);
        W = canvas.clientWidth || window.innerWidth;
        H = canvas.clientHeight || window.visualViewport?.height || window.innerHeight;
        canvas.width = Math.round(W * DPR);
        canvas.height = Math.round(H * DPR);
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

        // Pre-measure wordmark widths once on resize (0 measureText calls in 120Hz loop)
        fontSize = Math.min(34, Math.max(24, W * 0.07));
        ctx.font = `600 ${fontSize}px Inter, -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif`;
        letterWidths = LETTERS.map((ch) => ctx.measureText(ch).width);
        baseTotalW = letterWidths.reduce((a, b) => a + b, 0);
      };
      resize();
      window.addEventListener('resize', resize);
      window.visualViewport?.addEventListener('resize', resize);

      // Subtle damped gyroscope specular shift on mobile (gracefully ignored if unavailable)
      let targetTiltX = 0;
      let currentTiltX = 0;
      const onDeviceOrientation = (ev: DeviceOrientationEvent) => {
        if (typeof ev.gamma === 'number' && Number.isFinite(ev.gamma)) {
          targetTiltX = Math.max(-1, Math.min(1, ev.gamma / 32));
        }
      };
      if (typeof window !== 'undefined' && 'DeviceOrientationEvent' in window) {
        window.addEventListener('deviceorientation', onDeviceOrientation, { passive: true });
      }

      const pressMs = isWarmStart ? 150 : 340;
      const holdUntilMs = isWarmStart ? 270 : 760;
      const releaseDurMs = isWarmStart ? 200 : 300;

      const startMs = performance.now();
      let lastFrameMs = startMs;
      let impactFired = false;
      let ticksFired = 0;
      let releaseStartMs: number | null = null;
      let rafId = 0;
      const sparks: Spark[] = [];

      const spawnImpactSparks = (cx: number, cy: number) => {
        const count = isWarmStart ? 8 : 18;
        for (let i = 0; i < count; i++) {
          const dir = i % 2 === 0 ? 1 : -1;
          const spreadX = (Math.random() - 0.5) * W * 0.38;
          const speed = (220 + Math.random() * 440) * dir;
          const vy = (Math.random() - 0.5) * 120;
          sparks.push({
            x: cx + spreadX,
            y: cy + (Math.random() - 0.5) * 2,
            vx: speed,
            vy,
            len: 5 + Math.random() * 11,
            life: 0,
            maxLife: 0.24 + Math.random() * 0.28,
            accent: Math.random() > 0.35,
          });
        }
      };

      const renderFrame = (now: number) => {
        const dt = Math.min(0.05, (now - lastFrameMs) / 1000);
        lastFrameMs = now;
        currentTiltX += (targetTiltX - currentTiltX) * Math.min(1, dt * 8);
        const elapsed = now - startMs;
        const cx = W * 0.5;
        const cy = H * 0.48;

        // Mechanical ratchet ticks during hydraulic press
        if (!isWarmStart && elapsed < pressMs - 40) {
          const tickTimes = [130, 290, 430, 535];
          if (ticksFired < tickTimes.length && elapsed >= tickTimes[ticksFired]) {
            ticksFired += 1;
            NativeiOSBridge.haptic('light', hapticsEnabled);
          }
        }

        // Synchronized heavy lock-in impact
        if (!impactFired && elapsed >= pressMs) {
          impactFired = true;
          spawnImpactSparks(cx, cy);
          NativeiOSBridge.haptic('heavy', hapticsEnabled);
        }

        // Hydraulic vault release
        if (
          releaseStartMs === null &&
          isReadyRef.current &&
          (elapsed >= holdUntilMs || (skipRequestedRef.current && elapsed >= pressMs * 0.45))
        ) {
          releaseStartMs = now;
          setIsReleasing(true);
          NativeiOSBridge.haptic('medium', hapticsEnabled);
          onExitStartRef.current?.();
        }

        const releaseRawT = releaseStartMs !== null ? (now - releaseStartMs) / releaseDurMs : 0;
        const releaseT = releaseStartMs !== null ? easeInOutQuart(releaseRawT) : 0;

        ctx.clearRect(0, 0, W, H);
        if (releaseStartMs === null) {
          ctx.fillStyle = pal.surface;
          ctx.fillRect(0, 0, W, H);
        }

        // Crisp micro-impact jolt (lightweight translate only, no expensive full-canvas scale)
        let shakeY = 0;
        if (elapsed >= pressMs && elapsed < pressMs + 190 && releaseStartMs === null) {
          const st = (elapsed - pressMs) / 190;
          const decay = (1 - st) * (1 - st);
          shakeY = Math.sin(st * Math.PI * 5) * (isWarmStart ? 1 : 2.6) * decay;
        }

        const pressProgress = clamp01(elapsed / pressMs);
        const pressCurve =
          pressProgress < 0.72
            ? easeInOutQuart(pressProgress / 0.72) * 0.58
            : 0.58 + easeInExpo((pressProgress - 0.72) / 0.28) * 0.42;

        let recoil = 0;
        if (elapsed >= pressMs && elapsed < pressMs + 140 && releaseStartMs === null) {
          const rt = (elapsed - pressMs) / 140;
          recoil = Math.sin(rt * Math.PI) * (1 - rt) * (isWarmStart ? 0.6 : 1.4);
        }

        const startGap = H * 0.22;
        const currentGap =
          releaseStartMs === null
            ? startGap * (1 - pressCurve) + recoil
            : releaseT * (H * 0.58);

        const topBottomY = cy - currentGap + shakeY;
        const botTopY = cy + currentGap + shakeY;

        // ================= 1. COMPRESSION CAVITY (only while slit is closing) =================
        if (releaseStartMs === null && currentGap > 0.5) {
          ctx.fillStyle = pal.cavity;
          ctx.fillRect(0, topBottomY - 2, W, currentGap * 2 + 4);

          const energy = pressCurve * pressCurve;
          ctx.strokeStyle = `rgba(${pal.accentRgb}, ${0.14 + energy * 0.34})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let k = -2; k <= 2; k++) {
            const ly = cy + shakeY + (k / 2.6) * currentGap;
            ctx.moveTo(W * 0.14, ly);
            ctx.lineTo(W * 0.86, ly);
          }
          ctx.stroke();
        }

        // ================= 2. TOP & BOTTOM MACHINED MONOLITHS (Zero shadowBlur — pure 120Hz gradients) =================
        const rimEnergy =
          releaseStartMs === null ? pressCurve * pressCurve : Math.max(0, 1 - releaseT * 2.5);

        const drawPlate = (y: number, h: number, isTop: boolean) => {
          if (h <= 0) return;

          const grad = ctx.createLinearGradient(0, y, 0, y + h);
          if (isTop) {
            grad.addColorStop(0, pal.plateTop);
            grad.addColorStop(0.75, pal.plateTop);
            grad.addColorStop(1, pal.plateEdge);
          } else {
            grad.addColorStop(0, pal.plateEdge);
            grad.addColorStop(0.25, pal.plateTop);
            grad.addColorStop(1, pal.plateTop);
          }
          ctx.fillStyle = grad;
          ctx.fillRect(0, y, W, h);

          if (brushedPattern) {
            ctx.fillStyle = brushedPattern;
            ctx.fillRect(0, y, W, h);
          }

          const edgeY = isTop ? y + h : y;

          // Reflected accent light on the chamfer as plates approach lock-in
          if (rimEnergy > 0.02) {
            const bounceH = 22;
            const bg = ctx.createLinearGradient(
              0,
              isTop ? edgeY - bounceH : edgeY,
              0,
              isTop ? edgeY : edgeY + bounceH
            );
            const alpha = rimEnergy * (pal.light ? 0.13 : 0.16);
            if (isTop) {
              bg.addColorStop(0, 'rgba(0,0,0,0)');
              bg.addColorStop(1, `rgba(${pal.accentRgb}, ${alpha})`);
              ctx.fillStyle = bg;
              ctx.fillRect(0, edgeY - bounceH, W, bounceH);
            } else {
              bg.addColorStop(0, `rgba(${pal.accentRgb}, ${alpha})`);
              bg.addColorStop(1, 'rgba(0,0,0,0)');
              ctx.fillStyle = bg;
              ctx.fillRect(0, edgeY, W, bounceH);
            }
          }

          // 2px machined bevel edge with gyroscope-reactive specular highlight
          const glintCenter = W * (0.5 + currentTiltX * 0.28 + (pressCurve - 0.5) * 0.14);
          const bevelGrad = ctx.createLinearGradient(glintCenter - W * 0.36, 0, glintCenter + W * 0.36, 0);
          bevelGrad.addColorStop(0, pal.hairline);
          bevelGrad.addColorStop(0.5, pal.bevelHighlight);
          bevelGrad.addColorStop(1, pal.hairline);
          ctx.fillStyle = bevelGrad;
          ctx.fillRect(0, isTop ? edgeY - 2 : edgeY, W, 1);
          ctx.fillStyle = pal.bevelShadow;
          ctx.fillRect(0, isTop ? edgeY - 1 : edgeY + 1, W, 1);

          // Fast GPU-friendly linear gradient drop shadow during vault opening (replaces slow shadowBlur)
          if (releaseStartMs !== null && releaseT > 0.005 && releaseT < 0.98) {
            const shH = 28;
            const shAlpha = (1 - releaseT) * (pal.light ? 0.16 : 0.62);
            const sg = ctx.createLinearGradient(
              0,
              isTop ? edgeY : edgeY - shH,
              0,
              isTop ? edgeY + shH : edgeY
            );
            if (isTop) {
              sg.addColorStop(0, `rgba(0,0,0,${shAlpha})`);
              sg.addColorStop(1, 'rgba(0,0,0,0)');
              ctx.fillStyle = sg;
              ctx.fillRect(0, edgeY, W, shH);
            } else {
              sg.addColorStop(0, 'rgba(0,0,0,0)');
              sg.addColorStop(1, `rgba(0,0,0,${shAlpha})`);
              ctx.fillStyle = sg;
              ctx.fillRect(0, edgeY - shH, W, shH);
            }
          }
        };

        drawPlate(0, Math.max(0, topBottomY), true);
        drawPlate(botTopY, Math.max(0, H - botTopY), false);

        // ================= 3. HUD, VERNIER SCALES, SPARKS & WORDMARK =================
        const sceneAlpha = 1 - easeOutCubic(releaseT * 1.65);
        if (sceneAlpha > 0.01) {
          ctx.save();
          ctx.globalAlpha = sceneAlpha;

          // Corner registration brackets (batched into a single path)
          const lockSnap = elapsed >= pressMs ? easeOutExpo((elapsed - pressMs) / 200) : 0;
          const bPadX = 20 + lockSnap * 6;
          const bPadTop = Math.max(24, Math.min(52, H * 0.058)) + lockSnap * 6;
          const bPadBot = Math.max(26, Math.min(52, H * 0.058)) + lockSnap * 6;
          const bSize = 11;
          const bAccented = elapsed >= pressMs && elapsed < pressMs + 400;

          ctx.strokeStyle = bAccented ? pal.accent : pal.hairline;
          ctx.lineWidth = bAccented ? 1.3 : 1;
          ctx.beginPath();
          // Top-left
          ctx.moveTo(bPadX, bPadTop + bSize);
          ctx.lineTo(bPadX, bPadTop);
          ctx.lineTo(bPadX + bSize, bPadTop);
          // Top-right
          ctx.moveTo(W - bPadX, bPadTop + bSize);
          ctx.lineTo(W - bPadX, bPadTop);
          ctx.lineTo(W - bPadX - bSize, bPadTop);
          // Bottom-left
          ctx.moveTo(bPadX, H - bPadBot - bSize);
          ctx.lineTo(bPadX, H - bPadBot);
          ctx.lineTo(bPadX + bSize, H - bPadBot);
          // Bottom-right
          ctx.moveTo(W - bPadX, H - bPadBot - bSize);
          ctx.lineTo(W - bPadX, H - bPadBot);
          ctx.lineTo(W - bPadX - bSize, H - bPadBot);
          ctx.stroke();

          // Opposing moving vernier scales (batched into 2 paths: standard + zero-mark)
          const halfTicks = 14;
          const tickSpacing = Math.min(13, (H * 0.28) / halfTicks);
          ctx.strokeStyle = pal.hairline;
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let i = 1; i <= halfTicks; i++) {
            const len = i % 5 === 0 ? 11 : 5;
            const tyTop = topBottomY - i * tickSpacing;
            const tyBot = botTopY + i * tickSpacing;
            if (tyTop > bPadTop + 14) {
              ctx.moveTo(16, tyTop);
              ctx.lineTo(16 + len, tyTop);
              ctx.moveTo(W - 16, tyTop);
              ctx.lineTo(W - 16 - len, tyTop);
            }
            if (tyBot < H - bPadBot - 14) {
              ctx.moveTo(16, tyBot);
              ctx.lineTo(16 + len, tyBot);
              ctx.moveTo(W - 16, tyBot);
              ctx.lineTo(W - 16 - len, tyBot);
            }
          }
          ctx.stroke();

          // Zero-index calibration mark
          ctx.strokeStyle = elapsed >= pressMs ? pal.accent : pal.hairline;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(16, topBottomY);
          ctx.lineTo(38, topBottomY);
          ctx.moveTo(W - 16, topBottomY);
          ctx.lineTo(W - 38, topBottomY);
          ctx.stroke();

          // Impact optics: razor anamorphic seam flash + dual harmonic wave + batched sparks
          if (elapsed >= pressMs - 14) {
            const impElapsed = Math.max(0, elapsed - (pressMs - 14));
            const impT = clamp01(impElapsed / 780);
            const seamY = cy + shakeY;

            if (impT < 0.45) {
              const ft = impT / 0.45;
              const flashA = Math.pow(1 - ft, 1.7);
              const flareW = W * (0.24 + easeOutExpo(ft) * 0.8);
              const fg = ctx.createLinearGradient(cx - flareW * 0.5, seamY, cx + flareW * 0.5, seamY);
              fg.addColorStop(0, 'rgba(255,255,255,0)');
              fg.addColorStop(0.5, pal.accent);
              fg.addColorStop(1, 'rgba(255,255,255,0)');
              ctx.globalAlpha = sceneAlpha * flashA;
              ctx.fillStyle = fg;
              ctx.fillRect(cx - flareW * 0.5, seamY - 1, flareW, 2);
            }

            // Crisp harmonic tension wave (64 segments for 120Hz smoothness)
            const amp = Math.pow(1 - impT, 2.35) * (isWarmStart ? 9 : 19);
            const phase = impElapsed * 0.03;
            const steps = 64;

            ctx.strokeStyle = pal.accent;
            ctx.lineWidth = 1.3;
            ctx.globalAlpha = sceneAlpha * (0.28 + (1 - impT) * 0.72);
            ctx.beginPath();
            for (let i = 0; i <= steps; i++) {
              const u = i / steps;
              const x = u * W;
              const env = Math.sin(u * Math.PI);
              const wave = Math.sin((x - cx) * 0.036 - phase) * amp * env * env;
              if (i === 0) ctx.moveTo(x, seamY + wave);
              else ctx.lineTo(x, seamY + wave);
            }
            ctx.stroke();

            // Batched sparks (no save/restore per particle)
            if (sparks.length > 0) {
              ctx.lineWidth = 1.25;
              ctx.lineCap = 'round';
              for (let i = sparks.length - 1; i >= 0; i--) {
                const sp = sparks[i];
                sp.life += dt;
                if (sp.life >= sp.maxLife) {
                  sparks.splice(i, 1);
                  continue;
                }
                const lr = 1 - sp.life / sp.maxLife;
                sp.vx *= Math.pow(0.08, dt);
                sp.vy += 240 * dt;
                sp.x += sp.vx * dt;
                sp.y += sp.vy * dt;

                const invSpeed = 1 / (Math.hypot(sp.vx, sp.vy) || 1);
                const tail = sp.len * lr;
                ctx.globalAlpha = sceneAlpha * lr * lr;
                ctx.strokeStyle = sp.accent ? pal.accent : pal.ink;
                ctx.beginPath();
                ctx.moveTo(sp.x - sp.vx * invSpeed * tail, sp.y - sp.vy * invSpeed * tail);
                ctx.lineTo(sp.x, sp.y);
                ctx.stroke();
              }
            }
          }

          // Masked Stamped Wordmark (pre-measured widths, zero source-atop offscreen compositing)
          const wmStart = isWarmStart ? 100 : pressMs + 20;
          const wmElapsed = elapsed - wmStart;
          if (wmElapsed > 0) {
            const trackT = easeOutExpo(wmElapsed / (isWarmStart ? 200 : 480));
            const trackingPx = 15 - trackT * 8.5;
            const totalW = baseTotalW + trackingPx * (LETTERS.length - 1);
            const wmY = cy - 44 + shakeY;

            ctx.save();
            ctx.beginPath();
            ctx.rect(cx - totalW * 0.8, wmY - fontSize * 0.72, totalW * 1.6, fontSize * 1.44);
            ctx.clip();

            ctx.font = `600 ${fontSize}px Inter, -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = pal.ink;

            let lx = cx - totalW * 0.5;
            for (let i = 0; i < LETTERS.length; i++) {
              const lw = letterWidths[i];
              const delay = i * (isWarmStart ? 9 : 22);
              const lt = easeOutCubic((wmElapsed - delay) / (isWarmStart ? 130 : 270));
              if (lt > 0.005) {
                ctx.globalAlpha = sceneAlpha * lt;
                ctx.fillText(LETTERS[i], lx + lw * 0.5, wmY + (1 - lt) * (fontSize * 0.56));
              }
              lx += lw + trackingPx;
            }
            ctx.restore();
          }

          // Minimal App-Style Telemetry below the seam
          const locked = elapsed >= pressMs;
          const targetKg = calibrationKgRef.current;
          const isSbdTarget = targetKg !== 200;
          const loadKg = (pressCurve * targetKg).toFixed(1).padStart(5, '0');
          const finalKg = targetKg.toFixed(1);
          const subAlpha = easeOutCubic((elapsed - 80) / 220);
          ctx.globalAlpha = sceneAlpha * subAlpha;
          ctx.font = '600 10.5px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';

          const statusText = locked
            ? `${isSbdTarget ? 'SBD  ·  ' : ''}${finalKg} KG  ·  LOCKED`
            : `${isSbdTarget ? 'SBD  ·  ' : 'PRESS  ·  '}${loadKg} KG`;
          const statusY = cy + 38 + shakeY;

          ctx.fillStyle = locked ? pal.ink : pal.muted;
          ctx.fillText(statusText, cx, statusY);

          // 1px precision calibration line
          const barW = Math.min(168, W * 0.4);
          const barY = statusY + 17;
          ctx.fillStyle = pal.hairline;
          ctx.fillRect(cx - barW * 0.5, barY, barW, 1);
          ctx.fillStyle = locked ? pal.accent : pal.ink;
          ctx.fillRect(cx - barW * 0.5, barY, barW * (locked ? 1 : pressCurve), 1.25);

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
        window.visualViewport?.removeEventListener('resize', resize);
        if (typeof window !== 'undefined' && 'DeviceOrientationEvent' in window) {
          window.removeEventListener('deviceorientation', onDeviceOrientation);
        }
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
  }
);
