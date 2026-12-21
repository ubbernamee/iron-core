import React, { useEffect, useRef, useState } from 'react';
import {
  EYE_STRIP_UV_TOP_DOWN,
  GAZE_MAX_X,
  GAZE_MAX_Y,
  ONBOARDING_EYE_GEOMETRY,
  computeInitialEyeState,
  getOnboardingAssetPaths,
  nextBlinkIntervalSec,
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
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

varying vec2 vUv;

uniform sampler2D uColorA;
uniform sampler2D uDepthA;
uniform sampler2D uColorB;
uniform sampler2D uDepthB;
uniform sampler2D uMaleEyes;
uniform sampler2D uFemaleEyes;
uniform float uMaleEyesReady;
uniform float uFemaleEyesReady;
uniform float uMix;
uniform float uMorphWave;
uniform float uIntro;
uniform float uEyeOpen;
uniform vec2 uGaze;
uniform float uScanY;
uniform float uPulse;
uniform float uAspect;
uniform float uTexAspect;
uniform float uReduced;
uniform vec2 uParallax;
uniform vec2 uLightBias;
uniform vec3 uAccent;

vec2 coverUv(vec2 uv, float canvasAspect, float texAspect) {
  vec2 centered = uv - 0.5;
  if (canvasAspect <= 0.85) {
    // Portrait phones (iPhone 390x844): exact monumental cover framing unchanged
    float ratio = canvasAspect / texAspect;
    if (ratio > 1.0) {
      centered.y *= 1.0 / ratio;
    } else {
      centered.x *= ratio;
    }
    centered *= 0.90;
    centered.y += 0.06;
  } else {
    // Wide screens (desktop 1440x900 / 1920x1080): scale bust by window height (~1.05x)
    // so forehead, eyes, nose, lips, and neck stay framed above the bottom card
    centered.x *= canvasAspect / texAspect;
    centered *= 0.95;
    centered.y += 0.02;
  }
  return centered + 0.5;
}

float inBoundsMask(vec2 uv) {
  float xEdge = uAspect > 0.85 ? 0.09 : 0.06;
  float xOk = smoothstep(0.0, xEdge, uv.x) * smoothstep(0.0, xEdge, 1.0 - uv.x);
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

// Living eye evaluation inside symmetric eye pair in TOP-DOWN UV
// x = closed->open blend mask (1.0 cleanly across entire fissure & both lids when open)
// y = flat-top rigid iris gaze weight (1.0 for r <= 0.48, smooth falloff 0.48..0.78 strictly inside eyeball)
vec2 evalEyeLayer(vec2 uv, vec4 eye, float openVal) {
  vec2 outerR = eye.zw * vec2(1.35, 1.55);
  vec2 oRel = (uv - eye.xy) / max(outerR, vec2(0.001));
  float oDistSq = dot(oRel, oRel);
  if (oDistSq > 1.02) return vec2(0.0, 0.0);

  float oDist = sqrt(max(oDistSq, 0.0));
  // Pure 1.0 across entire eye opening & eyelashes; feather STRICTLY outside eyelids
  float outerMask = 1.0 - smoothstep(0.76, 1.0, oDist);

  vec2 rel = (uv - eye.xy) / max(eye.zw, vec2(0.001));
  float eDist = sqrt(max(dot(rel, rel), 0.0));

  // Vertical parabolic arch curtain opening from lash line (cy) with generous margin past both lids
  float arch = max(0.0, 1.0 - min(1.0, rel.x * rel.x));
  float openSpan = openVal * 1.65;
  float openUpper = openSpan * (0.62 + 0.58 * arch);
  float openLower = openSpan * (0.52 + 0.48 * arch);
  float lidLimit = rel.y < 0.0 ? openUpper : openLower;
  float yMask = 1.0 - smoothstep(max(0.0, lidLimit - 0.24), lidLimit + 0.10, abs(rel.y));
  // Guarantee 100% open texture (0% closed-lid ghosting) once fully awake/open
  float curtain = mix(yMask, 1.0, smoothstep(0.92, 1.0, openVal));
  float openMask = outerMask * curtain * smoothstep(0.0, 0.06, openVal);

  // Flat-top gaze core: rigid, undeformed iris/pupil translation up to r <= 0.48,
  // smoothly clamped to 0.0 before reaching eyelids (0.48..0.78)
  float gazeWeight = 1.0 - smoothstep(0.48, 0.78, eDist);

  return vec2(openMask, gazeWeight);
}

void main() {
  // Flip Y because HTMLImageElement uploads with Y=0 at top
  vec2 screenUv = vec2(vUv.x, 1.0 - vUv.y);
  vec2 baseUv = coverUv(screenUv, uAspect, uTexAspect);

  // Subtle collapse/expand wave during M <-> F morph
  vec2 centered = screenUv - 0.5;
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

  // Living eyes overlay (locked to parallaxUv; zero seam fallback when textures missing)
  vec2 eyeStripMin = vec2(${EYE_STRIP_UV_TOP_DOWN[0].toFixed(5)}, ${EYE_STRIP_UV_TOP_DOWN[1].toFixed(5)});
  vec2 eyeStripMax = vec2(${EYE_STRIP_UV_TOP_DOWN[2].toFixed(5)}, ${EYE_STRIP_UV_TOP_DOWN[3].toFixed(5)});
  vec2 eyeStripSize = eyeStripMax - eyeStripMin;
  float eyesMaskAny = 0.0;
  if (
    uEyeOpen > 0.002 &&
    parallaxUv.x >= eyeStripMin.x && parallaxUv.x <= eyeStripMax.x &&
    parallaxUv.y >= eyeStripMin.y && parallaxUv.y <= eyeStripMax.y
  ) {
    vec4 maleL = vec4(${ONBOARDING_EYE_GEOMETRY.male.left.cx.toFixed(5)}, ${ONBOARDING_EYE_GEOMETRY.male.left.cy.toFixed(5)}, ${ONBOARDING_EYE_GEOMETRY.male.left.rx.toFixed(5)}, ${ONBOARDING_EYE_GEOMETRY.male.left.ry.toFixed(5)});
    vec4 maleR = vec4(${ONBOARDING_EYE_GEOMETRY.male.right.cx.toFixed(5)}, ${ONBOARDING_EYE_GEOMETRY.male.right.cy.toFixed(5)}, ${ONBOARDING_EYE_GEOMETRY.male.right.rx.toFixed(5)}, ${ONBOARDING_EYE_GEOMETRY.male.right.ry.toFixed(5)});
    vec4 femL = vec4(${ONBOARDING_EYE_GEOMETRY.female.left.cx.toFixed(5)}, ${ONBOARDING_EYE_GEOMETRY.female.left.cy.toFixed(5)}, ${ONBOARDING_EYE_GEOMETRY.female.left.rx.toFixed(5)}, ${ONBOARDING_EYE_GEOMETRY.female.left.ry.toFixed(5)});
    vec4 femR = vec4(${ONBOARDING_EYE_GEOMETRY.female.right.cx.toFixed(5)}, ${ONBOARDING_EYE_GEOMETRY.female.right.cy.toFixed(5)}, ${ONBOARDING_EYE_GEOMETRY.female.right.rx.toFixed(5)}, ${ONBOARDING_EYE_GEOMETRY.female.right.ry.toFixed(5)});

    vec4 eyeL = mix(maleL, femL, uMix);
    vec4 eyeR = mix(maleR, femR, uMix);
    // Symmetrize radii so left and right eyes have identical generous opening masks
    vec2 symR = max(eyeL.zw, eyeR.zw);
    vec2 mL = evalEyeLayer(parallaxUv, vec4(eyeL.xy, symR), uEyeOpen);
    vec2 mR = evalEyeLayer(parallaxUv, vec4(eyeR.xy, symR), uEyeOpen);

    float openMask = clamp(max(mL.x, mR.x), 0.0, 1.0);
    float innerBall = clamp(max(mL.y, mR.y), 0.0, 1.0);

    // Weight male/female eye textures strictly by availability (safe if one fails)
    float wM = (1.0 - uMix) * uMaleEyesReady;
    float wF = uMix * uFemaleEyesReady;
    float wSum = wM + wF;

    if (openMask > 0.001 && wSum > 0.001) {
      vec2 sampleUv = clamp(parallaxUv - uGaze * innerBall, eyeStripMin + 0.002, eyeStripMax - 0.002);
      vec2 stripUv = (sampleUv - eyeStripMin) / eyeStripSize;
      vec3 eMale = texture2D(uMaleEyes, stripUv).rgb;
      vec3 eFem = texture2D(uFemaleEyes, stripUv).rgb;
      vec3 eyeCol = (eMale * wM + eFem * wF) / wSum;
      float blendAmt = openMask * clamp(wSum, 0.0, 1.0);
      color = mix(color, eyeCol, blendAmt);
      eyesMaskAny = blendAmt;
    }
  }

  // Virtual directional lighting influenced by 1RM/goal input
  vec3 lightDir = normalize(vec3(uLightBias.x * 0.9 + uParallax.x * 10.0, 0.35 + uLightBias.y * 0.6, 0.85));
  float diff = clamp(dot(normal, lightDir), 0.0, 1.0);
  float rimTerm = clamp(1.0 - normal.z, 0.0, 1.0);
  float rim = rimTerm * rimTerm * subjectMask;

  // Delicate forged-carbon micro sheen
  float carbonGrid = hash21(floor(gl_FragCoord.xy * 0.5)) * 0.06;
  vec3 iceRim = mix(vec3(0.81, 0.91, 1.0), uAccent, 0.28);

  // Attenuate scanner beam slightly over open eyes so pupils stay crisp and never blow out
  float eyeBeamDamp = 1.0 - eyesMaskAny * 0.54;

  // Base dark studio shading (relies on razor-sharp baked corneal catchlights in eye textures)
  vec3 lit = color * (0.64 + diff * 0.48);
  lit += iceRim * rim * (0.26 + uPulse * 0.36) * (1.0 - eyesMaskAny * 0.35);
  lit += iceRim * scanBand * eyeBeamDamp * (0.22 + carbonGrid * 1.4) * (0.45 + depth * 0.72);
  lit += vec3(0.89, 0.95, 1.0) * scanCore * eyeBeamDamp * 0.52;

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
  vec2 vigUv = vec2((screenUv.x - 0.5) * (uAspect > 1.25 ? 1.55 : 1.18), (screenUv.y - 0.43) * 1.12);
  float vigDist = length(vigUv);
  float vignette = 1.0 - smoothstep(0.36, 0.88, vigDist);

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
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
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
      canvas.remove();
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vert);
      gl.deleteShader(frag);
      setWebglSupported(false);
      canvas.remove();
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
      canvas.remove();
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
      uMaleEyes: gl.getUniformLocation(program, 'uMaleEyes'),
      uFemaleEyes: gl.getUniformLocation(program, 'uFemaleEyes'),
      uMaleEyesReady: gl.getUniformLocation(program, 'uMaleEyesReady'),
      uFemaleEyesReady: gl.getUniformLocation(program, 'uFemaleEyesReady'),
      uMix: gl.getUniformLocation(program, 'uMix'),
      uMorphWave: gl.getUniformLocation(program, 'uMorphWave'),
      uIntro: gl.getUniformLocation(program, 'uIntro'),
      uEyeOpen: gl.getUniformLocation(program, 'uEyeOpen'),
      uGaze: gl.getUniformLocation(program, 'uGaze'),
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
    gl.uniform1i(uniforms.uMaleEyes, 4);
    gl.uniform1i(uniforms.uFemaleEyes, 5);

    const textures: WebGLTexture[] = [];
    const ph0 = createPlaceholderTexture(gl, 0, 12);
    const ph1 = createPlaceholderTexture(gl, 1, 128);
    const ph2 = createPlaceholderTexture(gl, 2, 12);
    const ph3 = createPlaceholderTexture(gl, 3, 128);
    const ph4 = createPlaceholderTexture(gl, 4, 12);
    const ph5 = createPlaceholderTexture(gl, 5, 12);
    if (ph0) textures.push(ph0);
    if (ph1) textures.push(ph1);
    if (ph2) textures.push(ph2);
    if (ph3) textures.push(ph3);
    if (ph4) textures.push(ph4);
    if (ph5) textures.push(ph5);

    let texAspect = 1.0;
    let alive = true;
    let isContextLost = false;
    let texturesLoaded = false;
    let maleEyesReady = false;
    let femaleEyesReady = false;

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

    // Optional open-eye strip textures (graceful fallback: closed eyelids, 0 console errors)
    loadImage(malePaths.eyesUrl)
      .then((mEyes) => {
        if (!alive || !gl || isContextLost) return;
        const t4 = uploadTexture(gl, mEyes, 4);
        if (t4) {
          textures.push(t4);
          maleEyesReady = true;
        }
      })
      .catch(() => {
        maleEyesReady = false;
      });

    loadImage(femalePaths.eyesUrl)
      .then((fEyes) => {
        if (!alive || !gl || isContextLost) return;
        const t5 = uploadTexture(gl, fEyes, 5);
        if (t5) {
          textures.push(t5);
          femaleEyesReady = true;
        }
      })
      .catch(() => {
        femaleEyesReady = false;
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

    // Pointer / touch parallax & gaze targets
    const isCoarsePointer = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches);
    let pTargetX = 0;
    let pTargetY = 0;
    let pCurrX = 0;
    let pCurrY = 0;

    let gTargetX = 0;
    let gTargetY = 0;
    let gCurrX = 0;
    let gCurrY = 0;
    let inputFocused = false;
    let touchActive = false;
    let microSeed = 42;
    let microTimer = 2.4;
    let microOffsetX = 0;
    let microOffsetY = 0;

    const updateTargetsFromClient = (clientX: number, clientY: number) => {
      const nx = Math.max(-1, Math.min(1, (clientX / Math.max(1, window.innerWidth)) * 2 - 1));
      const ny = Math.max(-1, Math.min(1, (clientY / Math.max(1, window.innerHeight)) * 2 - 1));
      pTargetX = nx * 0.016;
      pTargetY = ny * 0.010;
      gTargetX = nx * GAZE_MAX_X;
      gTargetY = ny * GAZE_MAX_Y;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (reducedRef.current) return;
      if (e.pointerType === 'touch') {
        touchActive = true;
      }
      updateTargetsFromClient(e.clientX, e.clientY);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (reducedRef.current) return;
      updateTargetsFromClient(e.clientX, e.clientY);
    };

    const onPointerUp = () => {
      if (isCoarsePointer || touchActive) {
        touchActive = false;
        pTargetX = 0;
        pTargetY = 0;
        gTargetX = 0;
        gTargetY = 0;
      }
    };

    const onPointerLeave = () => {
      touchActive = false;
      pTargetX = 0;
      pTargetY = 0;
      gTargetX = 0;
      gTargetY = 0;
    };

    const onFocusIn = (e: FocusEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        inputFocused = true;
      }
    };

    const onFocusOut = () => {
      inputFocused = false;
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
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerLeave, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave, { passive: true });
    document.addEventListener('focusin', onFocusIn, { passive: true });
    document.addEventListener('focusout', onFocusOut, { passive: true });
    canvas.addEventListener('webglcontextlost', onContextLost, false);
    canvas.addEventListener('webglcontextrestored', onContextRestored, false);

    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    const initEye = computeInitialEyeState(reducedRef.current);
    let introProgress = reducedRef.current ? 1 : 0;
    let wakeElapsed = 0;
    let eyeWakeOpen = initEye.eyeOpen;
    let blinkSeed = 1337;
    let blinkCountdown = nextBlinkIntervalSec(blinkSeed);
    let blinkPhase = -1; // -1 = idle, 0..0.23s = closing (0.09s) + opening (0.14s)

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
        let eyeOpenVal = 1.0;

        if (reduced) {
          introProgress = 1;
          mixCurrentRef.current = mixTargetRef.current;
          morphWaveRef.current = 0;
          pulseRef.current = 0;
          pCurrX = 0;
          pCurrY = 0;
          gCurrX = 0;
          gCurrY = 0;
          eyeWakeOpen = 1;
          eyeOpenVal = 1;
          blinkPhase = -1;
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

          // Awakening eyelids: closed during sphere reveal, open ~0.62s later over ~0.45s (ease-out)
          if (introProgress >= 0.9) {
            wakeElapsed += dt;
            const openT = Math.max(0, Math.min(1, (wakeElapsed - 0.62) / 0.45));
            const inv = 1 - openT;
            eyeWakeOpen = 1 - inv * inv * inv;
          } else {
            eyeWakeOpen = 0;
          }

          // Natural deterministic blinking every 5..8s (close 90ms, open 140ms)
          let blinkFactor = 1.0;
          if (eyeWakeOpen > 0.98) {
            if (blinkPhase < 0) {
              blinkCountdown -= dt;
              if (blinkCountdown <= 0) {
                blinkPhase = 0;
                blinkSeed += 1;
                blinkCountdown = nextBlinkIntervalSec(blinkSeed);
              }
            } else {
              blinkPhase += dt;
              if (blinkPhase < 0.09) {
                blinkFactor = 1 - blinkPhase / 0.09;
              } else if (blinkPhase < 0.23) {
                blinkFactor = (blinkPhase - 0.09) / 0.14;
              } else {
                blinkPhase = -1;
                blinkFactor = 1.0;
              }
            }
          }

          // Short eyelid dip at peak of M <-> F morph wave
          const morphDip = morphWaveRef.current > 0
            ? Math.max(0, 1 - Math.sin(morphWaveRef.current * Math.PI) * 1.15)
            : 1.0;

          eyeOpenVal = eyeWakeOpen * blinkFactor * morphDip;

          // Gentle background breathing added to pointer parallax
          const breathX = Math.sin(elapsed * 0.65) * 0.0045;
          const breathY = Math.cos(elapsed * 0.48) * 0.003;
          const pLerp = 1 - Math.exp(-dt * 4.5);
          pCurrX += (pTargetX + breathX - pCurrX) * pLerp;
          pCurrY += (pTargetY + breathY - pCurrY) * pLerp;

          // Gaze tracking: faster spring than head parallax so eyes lead
          let desiredGX = gTargetX;
          let desiredGY = gTargetY;
          if (isCoarsePointer && !touchActive) {
            if (inputFocused) {
              desiredGX = 0;
              desiredGY = GAZE_MAX_Y * 0.72;
            } else {
              microTimer -= dt;
              if (microTimer <= 0) {
                microSeed += 1;
                const rx = Math.sin(microSeed * 19.31) * 43758.5453;
                const ry = Math.sin(microSeed * 41.73) * 29731.1219;
                microOffsetX = ((rx - Math.floor(rx)) * 2 - 1) * 0.0014;
                microOffsetY = ((ry - Math.floor(ry)) * 2 - 1) * 0.0008;
                microTimer = 2.6 + (rx - Math.floor(rx)) * 1.8;
              }
              desiredGX = microOffsetX;
              desiredGY = microOffsetY;
            }
          } else if (inputFocused) {
            desiredGY = Math.max(desiredGY, GAZE_MAX_Y * 0.45);
          }

          desiredGX = Math.max(-GAZE_MAX_X, Math.min(GAZE_MAX_X, desiredGX));
          desiredGY = Math.max(-GAZE_MAX_Y, Math.min(GAZE_MAX_Y, desiredGY));
          const gLerp = 1 - Math.exp(-dt * 11.0);
          gCurrX += (desiredGX - gCurrX) * gLerp;
          gCurrY += (desiredGY - gCurrY) * gLerp;
        }

        const lLerp = 1 - Math.exp(-dt * 3.8);
        lightCurrentXRef.current += (lightTargetXRef.current - lightCurrentXRef.current) * lLerp;
        lightCurrentYRef.current += (lightTargetYRef.current - lightCurrentYRef.current) * lLerp;

        const scanCycle = (elapsed * 0.24) % 1.45;
        const scanY = scanCycle - 0.2;

        gl.useProgram(program);
        gl.uniform1f(uniforms.uMaleEyesReady, maleEyesReady ? 1 : 0);
        gl.uniform1f(uniforms.uFemaleEyesReady, femaleEyesReady ? 1 : 0);
        gl.uniform1f(uniforms.uMix, mixCurrentRef.current);
        gl.uniform1f(uniforms.uMorphWave, morphWaveRef.current);
        gl.uniform1f(uniforms.uIntro, introProgress);
        gl.uniform1f(uniforms.uEyeOpen, eyeOpenVal);
        gl.uniform2f(uniforms.uGaze, gCurrX, gCurrY);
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
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerLeave);
      document.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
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
      className={`absolute inset-0 z-0 overflow-hidden bg-black pointer-events-none select-none ${className}`}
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

      {/* Top vignette so header label & Skip button stay readable over close-up framing */}
      <div
        className="absolute inset-x-0 top-0 z-10 h-[24%] pointer-events-none"
        style={{
          background:
            'linear-gradient(to bottom, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.58) 54%, rgba(0,0,0,0) 100%)',
        }}
      />

      {/* Subtle bottom vignette to blend seamlessly behind compact bottom card */}
      <div
        className="absolute inset-x-0 bottom-0 z-10 h-[44%] pointer-events-none"
        style={{
          background:
            'linear-gradient(to top, rgba(0,0,0,0.96) 0%, rgba(0,0,0,0.72) 52%, rgba(0,0,0,0) 100%)',
        }}
      />
    </div>
  );
};
