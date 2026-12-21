import React, { useEffect, useRef, useState } from 'react';
import {
  getOnboardingAssetPaths,
  shouldUseDepthFallback,
  type OnboardingGender,
} from '../utils/onboardingTour';

export interface DepthScannerCanvasProps {
  gender: OnboardingGender;
  pulseSeq: number;
  lightBiasX?: number;
  lightBiasY?: number;
  accentHex?: string;
  className?: string;
}

const VERT_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

// Pure WebGL 1.0 2.5D relief scanner shader (safe on iOS Metal/Adreno: no pow(neg), no inverted smoothstep)
const FRAG_SRC = `
precision mediump float;

varying vec2 vUv;

uniform sampler2D uColorA;
uniform sampler2D uDepthA;
uniform sampler2D uColorB;
uniform sampler2D uDepthB;
uniform float uMix;
uniform float uMorphWave;
uniform float uIntro;
uniform float uScanY;
uniform float uPulse;
uniform float uAspect;
uniform float uTexAspect;
uniform float uReduced;
uniform vec2 uParallax;
uniform vec2 uLightBias;
uniform vec3 uAccent;

// Adaptive contain/fit framing inside the free area between top header and bottom card
vec2 fitBustUv(vec2 uv, float canvasAspect, float texAspect) {
  bool isPortrait = canvasAspect < 0.72;
  float topPad = isPortrait ? 0.105 : 0.115;
  float bottomReserve = isPortrait ? 0.365 : 0.355;
  float sidePad = isPortrait ? 0.05 : 0.12;

  float freeH = max(0.25, 1.0 - topPad - bottomReserve);
  float freeW = max(0.25, 1.0 - sidePad * 2.0);
  float centerY = topPad + freeH * 0.50;

  // Express box aspect relative to texture aspect so the whole bust fits with black margin
  float boxW = freeW * canvasAspect;
  float boxH = freeH;
  float scale = min(boxW / texAspect, boxH);
  float drawW = scale * texAspect / canvasAspect;
  float drawH = scale;

  vec2 rel = vec2(
    (uv.x - 0.5) / max(0.001, drawW) + 0.5,
    (uv.y - centerY) / max(0.001, drawH) + 0.5
  );
  return rel;
}

float inBoundsMask(vec2 uv) {
  float xOk = smoothstep(0.0, 0.06, uv.x) * smoothstep(0.0, 0.06, 1.0 - uv.x);
  float yOk = smoothstep(0.0, 0.05, uv.y) * smoothstep(0.0, 0.06, 1.0 - uv.y);
  return xOk * yOk;
}

float sampleDepthMix(vec2 uv) {
  if (uv.x <= 0.0 || uv.x >= 1.0 || uv.y <= 0.0 || uv.y >= 1.0) return 0.0;
  vec2 clamped = clamp(uv, 0.002, 0.998);
  float dA = texture2D(uDepthA, clamped).r;
  float dB = texture2D(uDepthB, clamped).r;
  return mix(dA, dB, uMix);
}

vec3 sampleColorMix(vec2 uv) {
  if (uv.x <= 0.0 || uv.x >= 1.0 || uv.y <= 0.0 || uv.y >= 1.0) return vec3(0.0);
  vec2 clamped = clamp(uv, 0.002, 0.998);
  vec3 cA = texture2D(uColorA, clamped).rgb;
  vec3 cB = texture2D(uColorB, clamped).rgb;
  return mix(cA, cB, uMix);
}

// Conservative 4-step relief parallax: non-negative displacement + soft edge damping
// prevents sharp skull/ear depth drops from dragging background pixels or ghosting ears
vec2 reliefParallax(vec2 baseUv, vec2 offset) {
  float borderWeight = inBoundsMask(baseUv);
  float baseDepth = sampleDepthMix(baseUv);
  // Attenuate parallax where depth drops into black background around temple/ears
  float silhouetteWeight = smoothstep(0.04, 0.24, baseDepth);
  vec2 dampOffset = offset * borderWeight * silhouetteWeight;

  vec2 uv = baseUv;
  for (int i = 0; i < 4; i++) {
    float d = sampleDepthMix(uv);
    float disp = max(d - 0.12, 0.0);
    uv = baseUv - dampOffset * disp * 0.72;
  }
  return uv;
}

float hash21(vec2 p) {
  p = mod(p, 64.0);
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  // Flip Y because HTMLImageElement uploads with Y=0 at top
  vec2 screenUv = vec2(vUv.x, 1.0 - vUv.y);
  vec2 baseUv = fitBustUv(screenUv, uAspect, uTexAspect);

  // Subtle collapse/expand wave during M <-> F morph
  vec2 centered = screenUv - vec2(0.5, 0.36);
  float distCenter = length(vec2(centered.x * uAspect, centered.y));
  float centeredLen = length(centered);
  vec2 morphDir = centeredLen > 0.0005 ? (centered / centeredLen) : vec2(0.0, 1.0);
  float morphRipple = sin(uMorphWave * 3.14159265) * 0.022;
  vec2 morphUv = baseUv + morphDir * morphRipple * (0.20 + distCenter * 0.5);

  vec2 parallaxUv = reliefParallax(morphUv, uParallax * (1.0 - uReduced));
  float boundsFade = inBoundsMask(parallaxUv);

  float depth = sampleDepthMix(parallaxUv);
  float subjectMask = smoothstep(0.02, 0.14, depth);

  // Finite difference depth gradient for relief normal & rim light
  float eps = 0.0055;
  float dR = sampleDepthMix(parallaxUv + vec2(eps, 0.0));
  float dL = sampleDepthMix(parallaxUv - vec2(eps, 0.0));
  float dU = sampleDepthMix(parallaxUv + vec2(0.0, eps));
  float dD = sampleDepthMix(parallaxUv - vec2(0.0, eps));
  vec3 normal = normalize(vec3((dL - dR) * 4.8, (dU - dD) * 4.8, 0.5));

  // Volumetric depth-hugging scanner beam strictly on the sculpted surface
  float scanDist = abs((parallaxUv.y - uScanY) - (depth - 0.45) * 0.22);
  float scanBand = (1.0 - smoothstep(0.0, 0.08, scanDist)) * (1.0 - uReduced * 0.85) * subjectMask;
  float scanCore = (1.0 - smoothstep(0.0, 0.013, scanDist)) * (1.0 - uReduced * 0.9) * subjectMask;

  // Subtle chromatic aberration strictly inside the scan edge and inside texture bounds
  float caShift = scanBand * 0.003;
  float rCh = sampleColorMix(parallaxUv + vec2(caShift, 0.0)).r;
  float gCh = sampleColorMix(parallaxUv).g;
  float bCh = sampleColorMix(parallaxUv - vec2(caShift, 0.0)).b;
  vec3 color = vec3(rCh, gCh, bCh);

  // Virtual directional lighting influenced by 1RM/goal input
  vec3 lightDir = normalize(vec3(uLightBias.x * 0.9 + uParallax.x * 10.0, 0.35 + uLightBias.y * 0.6, 0.85));
  float diff = clamp(dot(normal, lightDir), 0.0, 1.0);
  float rimTerm = clamp(1.0 - normal.z, 0.0, 1.0);
  float rim = rimTerm * rimTerm * subjectMask;

  // Delicate forged-carbon micro sheen
  float carbonGrid = hash21(floor(gl_FragCoord.xy * 0.5)) * 0.06;
  vec3 iceRim = mix(vec3(0.81, 0.91, 1.0), uAccent, 0.28);

  // Base dark studio shading
  vec3 lit = color * (0.64 + diff * 0.48);
  lit += iceRim * rim * (0.26 + uPulse * 0.36);
  lit += iceRim * scanBand * (0.22 + carbonGrid * 1.4) * (0.45 + depth * 0.72);
  lit += vec3(0.89, 0.95, 1.0) * scanCore * 0.52;

  // Extra pulse halo on 1RM/goal input
  float pulseRing = (1.0 - smoothstep(0.0, 0.14, abs(distCenter - (1.0 - uPulse) * 0.52))) * uPulse;
  lit += iceRim * pulseRing * 0.38 * subjectMask;

  // Appearance from luminous titanium core sphere & radial shockwave
  float revealRadius = uIntro * 1.15;
  float revealMask = 1.0 - smoothstep(revealRadius - 0.18, revealRadius + 0.08, distCenter);
  float shockRing = (1.0 - smoothstep(0.0, 0.075, abs(distCenter - revealRadius * 0.92))) * (1.0 - smoothstep(0.75, 1.0, uIntro));
  float coreGlow = (1.0 - smoothstep(0.0, 0.15, distCenter)) * (1.0 - smoothstep(0.05, 0.65, uIntro));

  // Soft morph cross-flash
  float morphFlash = sin(uMorphWave * 3.14159265) * 0.18;
  lit += iceRim * morphFlash * (0.35 + rim) * subjectMask;

  // Radial vignette dissolving bust edges cleanly into pure #000000
  vec2 vigUv = vec2((screenUv.x - 0.5) * (uAspect > 1.15 ? 1.50 : 1.18), (screenUv.y - 0.37) * 1.18);
  float vigDist = length(vigUv);
  float vignette = 1.0 - smoothstep(0.38, 0.88, vigDist);

  vec3 finalColor = lit * revealMask * vignette * boundsFade;
  finalColor += iceRim * (shockRing * 0.55 + coreGlow * 0.70) * (1.0 - uReduced * 0.65);

  // Clamp subtle floor to pure black studio
  finalColor = clamp(finalColor, 0.0, 1.0);
  gl_FragColor = vec4(finalColor, 1.0);
}
`;

function hexToRgbNorm(hex?: string): [number, number, number] {
  if (!hex) return [0.81, 0.91, 1.0];
  const clean = hex.trim().replace('#', '');
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
      return [r / 255, g / 255, b / 255];
    }
  }
  return [0.81, 0.91, 1.0];
}

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${src}`));
    img.src = src;
  });
}

function uploadTexture(gl: WebGLRenderingContext, img: HTMLImageElement, unit: number): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  return tex;
}

function createPlaceholderTexture(gl: WebGLRenderingContext, unit: number, lum: number): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const px = new Uint8Array([lum, lum, lum, 255]);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
  return tex;
}

export const DepthScannerCanvas: React.FC<DepthScannerCanvasProps> = ({
  gender,
  pulseSeq,
  lightBiasX = 0,
  lightBiasY = 0,
  accentHex,
  className = '',
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [webglSupported, setWebglSupported] = useState(true);
  const [contextLost, setContextLost] = useState(false);
  const [assetsReady, setAssetsReady] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [glEpoch, setGlEpoch] = useState(0);

  // Mutable animation refs for zero-GC rAF loop
  const genderRef = useRef<OnboardingGender>(gender);
  const mixTargetRef = useRef(gender === 'female' ? 1 : 0);
  const mixCurrentRef = useRef(gender === 'female' ? 1 : 0);
  const morphWaveRef = useRef(0);
  const pulseRef = useRef(0);
  const lastPulseSeqRef = useRef(pulseSeq);
  const lightTargetXRef = useRef(lightBiasX);
  const lightTargetYRef = useRef(lightBiasY);
  const lightCurrentXRef = useRef(lightBiasX);
  const lightCurrentYRef = useRef(lightBiasY);
  const accentRef = useRef<[number, number, number]>(hexToRgbNorm(accentHex));
  const reducedRef = useRef(false);

  useEffect(() => {
    const mq = typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    if (!mq) return;
    const sync = () => {
      reducedRef.current = mq.matches;
      setReducedMotion(mq.matches);
    };
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  useEffect(() => {
    if (genderRef.current !== gender) {
      genderRef.current = gender;
      mixTargetRef.current = gender === 'female' ? 1 : 0;
      morphWaveRef.current = reducedRef.current ? 0 : 1;
    }
  }, [gender]);

  useEffect(() => {
    if (pulseSeq !== lastPulseSeqRef.current) {
      lastPulseSeqRef.current = pulseSeq;
      pulseRef.current = reducedRef.current ? 0 : 1;
    }
  }, [pulseSeq]);

  useEffect(() => {
    lightTargetXRef.current = lightBiasX;
    lightTargetYRef.current = lightBiasY;
  }, [lightBiasX, lightBiasY]);

  useEffect(() => {
    accentRef.current = hexToRgbNorm(accentHex);
  }, [accentHex]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    // Create <canvas> dynamically per mount so React.StrictMode double-mount never reuses a lost WebGL canvas
    const canvas = document.createElement('canvas');
    canvas.className = 'w-full h-full block';
    host.innerHTML = '';
    host.appendChild(canvas);

    let gl: WebGLRenderingContext | null = null;
    try {
      gl = (canvas.getContext('webgl', {
        alpha: false,
        antialias: true,
        depth: false,
        stencil: false,
        powerPreference: 'low-power',
      }) ||
        canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    } catch {
      gl = null;
    }

    if (!gl || gl.isContextLost()) {
      setWebglSupported(false);
      canvas.remove();
      return;
    }

    const vert = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const frag = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vert || !frag) {
      if (vert) gl.deleteShader(vert);
      if (frag) gl.deleteShader(frag);
      setWebglSupported(false);
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vert);
      gl.deleteShader(frag);
      setWebglSupported(false);
      return;
    }
    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      gl.deleteShader(vert);
      gl.deleteShader(frag);
      setWebglSupported(false);
      return;
    }

    gl.useProgram(program);

    const quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    const aPos = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uniforms = {
      uColorA: gl.getUniformLocation(program, 'uColorA'),
      uDepthA: gl.getUniformLocation(program, 'uDepthA'),
      uColorB: gl.getUniformLocation(program, 'uColorB'),
      uDepthB: gl.getUniformLocation(program, 'uDepthB'),
      uMix: gl.getUniformLocation(program, 'uMix'),
      uMorphWave: gl.getUniformLocation(program, 'uMorphWave'),
      uIntro: gl.getUniformLocation(program, 'uIntro'),
      uScanY: gl.getUniformLocation(program, 'uScanY'),
      uPulse: gl.getUniformLocation(program, 'uPulse'),
      uAspect: gl.getUniformLocation(program, 'uAspect'),
      uTexAspect: gl.getUniformLocation(program, 'uTexAspect'),
      uReduced: gl.getUniformLocation(program, 'uReduced'),
      uParallax: gl.getUniformLocation(program, 'uParallax'),
      uLightBias: gl.getUniformLocation(program, 'uLightBias'),
      uAccent: gl.getUniformLocation(program, 'uAccent'),
    };

    gl.uniform1i(uniforms.uColorA, 0);
    gl.uniform1i(uniforms.uDepthA, 1);
    gl.uniform1i(uniforms.uColorB, 2);
    gl.uniform1i(uniforms.uDepthB, 3);

    const textures: WebGLTexture[] = [];
    const ph0 = createPlaceholderTexture(gl, 0, 12);
    const ph1 = createPlaceholderTexture(gl, 1, 128);
    const ph2 = createPlaceholderTexture(gl, 2, 12);
    const ph3 = createPlaceholderTexture(gl, 3, 128);
    if (ph0) textures.push(ph0);
    if (ph1) textures.push(ph1);
    if (ph2) textures.push(ph2);
    if (ph3) textures.push(ph3);

    let texAspect = 1.0;
    let alive = true;
    let isContextLost = false;
    let texturesLoaded = false;

    const malePaths = getOnboardingAssetPaths('male');
    const femalePaths = getOnboardingAssetPaths('female');

    Promise.all([
      loadImage(malePaths.colorUrl),
      loadImage(malePaths.depthUrl),
      loadImage(femalePaths.colorUrl),
      loadImage(femalePaths.depthUrl),
    ])
      .then(([mColor, mDepth, fColor, fDepth]) => {
        if (!alive || !gl || isContextLost) return;
        texAspect = mColor.naturalWidth > 0 && mColor.naturalHeight > 0
          ? mColor.naturalWidth / mColor.naturalHeight
          : 1.0;
        const t0 = uploadTexture(gl, mColor, 0);
        const t1 = uploadTexture(gl, mDepth, 1);
        const t2 = uploadTexture(gl, fColor, 2);
        const t3 = uploadTexture(gl, fDepth, 3);
        if (t0) textures.push(t0);
        if (t1) textures.push(t1);
        if (t2) textures.push(t2);
        if (t3) textures.push(t3);
        texturesLoaded = true;
        setAssetsReady(true);
      })
      .catch(() => {
        if (alive) setAssetsReady(false);
      });

    // Resize handler with DPR <= 2
    let canvasAspect = 1.0;
    const resize = () => {
      if (!canvas || !gl || isContextLost) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      canvasAspect = w / h;
      gl.viewport(0, 0, w, h);
    };
    resize();

    // Pointer / touch parallax targets
    let pTargetX = 0;
    let pTargetY = 0;
    let pCurrX = 0;
    let pCurrY = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (reducedRef.current) return;
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      pTargetX = Math.max(-1, Math.min(1, nx)) * 0.016;
      pTargetY = Math.max(-1, Math.min(1, ny)) * 0.010;
    };

    const onPointerLeave = () => {
      pTargetX = 0;
      pTargetY = 0;
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      isContextLost = true;
      setContextLost(true);
    };

    const onContextRestored = () => {
      isContextLost = false;
      setContextLost(false);
      setGlEpoch((e) => e + 1);
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointercancel', onPointerLeave, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave, { passive: true });
    canvas.addEventListener('webglcontextlost', onContextLost, false);
    canvas.addEventListener('webglcontextrestored', onContextRestored, false);

    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    let introProgress = reducedRef.current ? 1 : 0;

    const onVisibilityChange = () => {
      if (!document.hidden && alive && rafId === 0) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const tick = (now: number) => {
      if (!alive) return;
      if (document.hidden) {
        rafId = 0;
        return;
      }

      const rawDt = (now - lastTs) / 1000;
      lastTs = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      elapsed += dt;

      if (gl && !isContextLost && texturesLoaded) {
        const reduced = reducedRef.current;

        if (reduced) {
          introProgress = 1;
          mixCurrentRef.current = mixTargetRef.current;
          morphWaveRef.current = 0;
          pulseRef.current = 0;
          pCurrX = 0;
          pCurrY = 0;
        } else {
          introProgress = Math.min(1, introProgress + dt * 0.72);
          const mixLerp = 1 - Math.exp(-dt * 5.2);
          mixCurrentRef.current += (mixTargetRef.current - mixCurrentRef.current) * mixLerp;
          if (morphWaveRef.current > 0) {
            morphWaveRef.current = Math.max(0, morphWaveRef.current - dt * 1.9);
          }
          if (pulseRef.current > 0) {
            pulseRef.current = Math.max(0, pulseRef.current - dt * 1.55);
          }

          // Gentle background breathing added to pointer parallax
          const breathX = Math.sin(elapsed * 0.65) * 0.0045;
          const breathY = Math.cos(elapsed * 0.48) * 0.003;
          const pLerp = 1 - Math.exp(-dt * 4.5);
          pCurrX += (pTargetX + breathX - pCurrX) * pLerp;
          pCurrY += (pTargetY + breathY - pCurrY) * pLerp;
        }

        const lLerp = 1 - Math.exp(-dt * 3.8);
        lightCurrentXRef.current += (lightTargetXRef.current - lightCurrentXRef.current) * lLerp;
        lightCurrentYRef.current += (lightTargetYRef.current - lightCurrentYRef.current) * lLerp;

        const scanCycle = (elapsed * 0.24) % 1.45;
        const scanY = scanCycle - 0.2;

        gl.useProgram(program);
        gl.uniform1f(uniforms.uMix, mixCurrentRef.current);
        gl.uniform1f(uniforms.uMorphWave, morphWaveRef.current);
        gl.uniform1f(uniforms.uIntro, introProgress);
        gl.uniform1f(uniforms.uScanY, scanY);
        gl.uniform1f(uniforms.uPulse, pulseRef.current);
        gl.uniform1f(uniforms.uAspect, canvasAspect);
        gl.uniform1f(uniforms.uTexAspect, texAspect);
        gl.uniform1f(uniforms.uReduced, reduced ? 1 : 0);
        gl.uniform2f(uniforms.uParallax, pCurrX, pCurrY);
        gl.uniform2f(uniforms.uLightBias, lightCurrentXRef.current, lightCurrentYRef.current);
        gl.uniform3f(
          uniforms.uAccent,
          accentRef.current[0],
          accentRef.current[1],
          accentRef.current[2]
        );
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      alive = false;
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointercancel', onPointerLeave);
      document.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);

      if (gl) {
        for (let i = 0; i < textures.length; i++) {
          gl.deleteTexture(textures[i]);
        }
        gl.deleteBuffer(quadBuf);
        gl.deleteProgram(program);
        gl.deleteShader(vert);
        gl.deleteShader(frag);
        try {
          const loseExt = gl.getExtension('WEBGL_lose_context');
          loseExt?.loseContext();
        } catch {
          // ignore cleanup extension errors
        }
      }
      canvas.remove();
    };
  }, [glEpoch]);

  const showFallback = shouldUseDepthFallback({
    webglSupported,
    contextLost,
    assetsReady,
  });

  return (
    <div
      className={`absolute inset-0 overflow-hidden bg-black pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      <div
        ref={hostRef}
        className={`w-full h-full transition-opacity duration-500 ${
          showFallback ? 'opacity-0' : 'opacity-100'
        }`}
      />

      {/* Procedural dark-titanium fallback sphere + scanner ring (zero errors when WebGL or assets unavailable) */}
      {showFallback && (
        <div className="absolute inset-0 flex items-center justify-center bg-black -translate-y-12">
          <div className="relative w-56 h-56 sm:w-64 sm:h-64">
            <div
              className="absolute inset-0 rounded-full border border-white/10"
              style={{
                background:
                  'radial-gradient(circle at 38% 32%, rgba(207,232,255,0.22) 0%, rgba(36,44,58,0.68) 38%, rgba(8,10,14,0.96) 72%, #000000 100%)',
                boxShadow: '0 0 80px rgba(207,232,255,0.08), inset 0 1px 24px rgba(207,232,255,0.16)',
              }}
            />
            <div
              className={`absolute inset-3 rounded-full border border-[#cfe8ff]/25 ${
                reducedMotion ? '' : 'animate-pulse'
              }`}
            />
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[124%] h-[1px] bg-gradient-to-r from-transparent via-[#cfe8ff]/60 to-transparent opacity-70" />
          </div>
        </div>
      )}

      {/* Top vignette so header label & Skip button stay readable above crown */}
      <div
        className="absolute inset-x-0 top-0 h-[18%]"
        style={{
          background:
            'linear-gradient(to bottom, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.52) 55%, rgba(0,0,0,0) 100%)',
        }}
      />

      {/* Subtle bottom vignette to blend seamlessly behind compact bottom card */}
      <div
        className="absolute inset-x-0 bottom-0 h-[44%]"
        style={{
          background:
            'linear-gradient(to top, rgba(0,0,0,0.96) 0%, rgba(0,0,0,0.72) 52%, rgba(0,0,0,0) 100%)',
        }}
      />
    </div>
  );
};
