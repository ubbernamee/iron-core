import * as THREE from 'three';
import { dampAlpha, mergeBufferGeometries } from './studio3dEnv';

export type AthleteGender = 'male' | 'female';

export interface AnatomyMorphParams {
  gender: AthleteGender;
  chestScale?: number;
  waistScale?: number;
  shoulderScale?: number;
  thighScale?: number;
  armScale?: number;
}

function gauss(val: number, center: number, sigma: number): number {
  const d = (val - center) / sigma;
  return Math.exp(-0.5 * d * d);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Smoothly morphs base athlete-sculpture.bin vertices into natural male or feminine
 * athletic proportions using strictly continuous Gaussian fields (zero hard seams/steps).
 */
export function applyAnatomyMorph(
  basePos: Float32Array,
  outPos: Float32Array,
  params: AnatomyMorphParams
): void {
  const isFemale = params.gender === 'female';
  const chestScale = params.chestScale ?? 1;
  const waistScale = params.waistScale ?? 1;
  const shoulderScale = params.shoulderScale ?? 1;
  const thighScale = params.thighScale ?? 1;
  const armScale = params.armScale ?? 1;

  const n = basePos.length / 3;
  for (let i = 0; i < n; i++) {
    let x = basePos[i * 3];
    let y = basePos[i * 3 + 1];
    let z = basePos[i * 3 + 2];
    const absX = Math.abs(x);
    const signX = x >= 0 ? 1 : -1;

    // Only affect torso/pelvis core (leave arms cleanly untouched by waist/hip expansions)
    const torsoCoreX = 1 - smoothstep(0.20, 0.275, absX);

    if (isFemale) {
      // 1. Delicate neck & refined upper silhouette
      const neckMask = gauss(y, 0.71, 0.058) * (1 - smoothstep(0.09, 0.16, absX));
      x *= 1 - 0.08 * neckMask;
      z *= 1 - 0.06 * neckMask;

      // 2. Balanced feminine shoulders & slightly sleeker arms (smooth radial taper around arm axis)
      const shoulderBand = gauss(y, 0.54, 0.175);
      x *= 1 - 0.155 * shoulderBand;

      const deltBroad = gauss(y, 0.53, 0.125) * gauss(absX, 0.22, 0.12);
      x -= signX * 0.016 * deltBroad;
      z *= 1 - 0.12 * deltBroad;

      const outerShoulderRound = gauss(y, 0.585, 0.09) * gauss(absX, 0.19, 0.13);
      y -= 0.020 * outerShoulderRound;

      // Slender athletic arms (scaled smoothly around the arm centerline so joints stay coaxial)
      const armMask = smoothstep(0.21, 0.29, absX) * gauss(y, 0.31, 0.26);
      if (armMask > 1e-4) {
        const armCx = signX * (0.22 + (0.56 - Math.max(0.01, Math.min(0.56, y))) * 0.453);
        x = armCx + (x - armCx) * (1 - 0.09 * armMask);
        z *= 1 - 0.11 * armMask;
      }

      // 3. Natural sculpted bust & chest fullness
      if (z > 0) {
        const bustL = gauss(x, -0.068, 0.058) * gauss(y, 0.445, 0.064);
        const bustR = gauss(x, 0.068, 0.058) * gauss(y, 0.445, 0.064);
        const bustW = (bustL + bustR) * smoothstep(0.0, 0.055, z);
        z += 0.036 * bustW;
      }

      // 4. Lift base mesh's extreme waist pinch (0.124 -> ~0.146) without inflating lower pelvis
      const fWaistFill = gauss(y, 0.215, 0.088) * torsoCoreX;
      const fObliqueBridge = gauss(y, 0.285, 0.085) * torsoCoreX;
      x *= 1 + 0.19 * fWaistFill + 0.04 * fObliqueBridge;
      z *= 1 + 0.04 * fWaistFill;

      // 5. Gently rounded athletic hips & glutes aligned to mesh's actual glute peak (y ~ -0.02)
      const hipMask = gauss(y, -0.10, 0.155) * torsoCoreX;
      x *= 1 + 0.025 * hipMask;
      if (z < 0) {
        const gluteMask = gauss(y, -0.03, 0.135) * gauss(absX, 0.075, 0.14);
        z *= 1 + 0.065 * gluteMask;
        // Softly fill lower-back lumbar dip so torso flows organically into shorts waistband
        const lumbarBridge = gauss(y, 0.18, 0.095) * gauss(absX, 0, 0.16);
        z *= 1 + 0.05 * lumbarBridge;
      }

      // 6. Very gentle wide calf taper (zero hard step along shin)
      const lowerLegMask = gauss(y, -0.71, 0.17) * smoothstep(0.03, 0.10, absX);
      const legCenterX = signX * 0.14;
      x = legCenterX + (x - legCenterX) * (1 - 0.045 * lowerLegMask);
      z *= 1 - 0.04 * lowerLegMask;
    } else {
      // Male athletic V-taper: fill out base mesh's extreme 0.124 hourglass waist pinch
      // cleanly into a straight athletic waist (~0.164 -> iliac 0.188 -> hip 0.199, no love handles).
      const waistFill = gauss(y, 0.215, 0.085) * torsoCoreX;
      const obliqueFill = gauss(y, 0.295, 0.085) * torsoCoreX;
      x *= 1 + 0.30 * waistFill + 0.08 * obliqueFill;
      z *= 1 + 0.065 * waistFill + 0.025 * obliqueFill;

      // Subtle trim on iliac flare & outer hips so silhouette stays crisp V-taper
      const hipTrim = gauss(y, -0.06, 0.15) * torsoCoreX;
      x *= 1 - 0.038 * hipTrim;

      // Smoothly soften lower-back / upper-glute transition
      if (z < 0) {
        const backSmooth = gauss(y, 0.17, 0.09) * gauss(absX, 0, 0.16);
        z *= 1 + 0.045 * backSmooth;
      }

      // Slightly fuller proportional forearms & wrists around the forearm axis
      const foreMask = smoothstep(0.32, 0.40, absX) * gauss(y, 0.14, 0.14);
      if (foreMask > 1e-4) {
        const armCx = signX * (0.355 + (0.29 - Math.max(0.01, Math.min(0.29, y))) * 0.407);
        const armCz = -0.014 + (0.29 - Math.max(0.01, Math.min(0.29, y))) * 0.175;
        x = armCx + (x - armCx) * (1 + 0.055 * foreMask);
        z = armCz + (z - armCz) * (1 + 0.055 * foreMask);
      }
    }

    // 7. Continuous Digital Twin body measurement adjustments (zero hard if/else seams!)
    let sx = 1;
    let sz = 1;
    const chestW = gauss(y, 0.50, 0.13) * (1 - smoothstep(0.25, 0.37, absX));
    const waistW = gauss(y, 0.20, 0.12) * torsoCoreX;
    const thighW = gauss(y, -0.30, 0.16) * smoothstep(-0.02, -0.10, y);
    const armW = gauss(y, 0.28, 0.19) * smoothstep(0.24, 0.32, absX);

    sx *= 1 + (shoulderScale - 1) * chestW * 0.62;
    sz *= 1 + (chestScale - 1) * chestW * 0.68;

    sx *= 1 + (waistScale - 1) * waistW * 0.62;
    sz *= 1 + (waistScale - 1) * waistW * 0.62;

    sx *= 1 + (thighScale - 1) * thighW * 0.58;
    sz *= 1 + (thighScale - 1) * thighW * 0.64;

    sz *= 1 + (armScale - 1) * armW * 0.60;

    outPos[i * 3] = x * sx;
    outPos[i * 3 + 1] = y;
    outPos[i * 3 + 2] = z * sz;
  }
}

/**
 * Zero-GC linear morph blend between two precomputed anatomy states (positions + normals)
 * with fast per-vertex normal renormalization so smooth gender/timeline transitions
 * never trigger expensive `computeVertexNormals()` on every frame.
 */
export function blendMorphedGeometry(
  fromPos: Float32Array,
  toPos: Float32Array,
  fromNorm: Float32Array,
  toNorm: Float32Array,
  outPos: Float32Array,
  outNorm: Float32Array,
  t: number
): void {
  const u = t <= 0 ? 0 : t >= 1 ? 1 : t;
  const invU = 1 - u;

  const pLen = Math.min(fromPos.length, toPos.length, outPos.length);
  for (let i = 0; i < pLen; i += 3) {
    outPos[i] = fromPos[i] * invU + toPos[i] * u;
    outPos[i + 1] = fromPos[i + 1] * invU + toPos[i + 1] * u;
    outPos[i + 2] = fromPos[i + 2] * invU + toPos[i + 2] * u;
  }

  const nLen = Math.min(fromNorm.length, toNorm.length, outNorm.length);
  for (let i = 0; i < nLen; i += 3) {
    const nx = fromNorm[i] * invU + toNorm[i] * u;
    const ny = fromNorm[i + 1] * invU + toNorm[i + 1] * u;
    const nz = fromNorm[i + 2] * invU + toNorm[i + 2] * u;
    const sq = nx * nx + ny * ny + nz * nz;
    if (sq > 1e-10) {
      const invLen = 1 / Math.sqrt(sq);
      outNorm[i] = nx * invLen;
      outNorm[i + 1] = ny * invLen;
      outNorm[i + 2] = nz * invLen;
    } else {
      outNorm[i] = toNorm[i];
      outNorm[i + 1] = toNorm[i + 1];
      outNorm[i + 2] = toNorm[i + 2];
    }
  }
}

/**
 * Matte athletic apparel shading for unheated skin:
 * - Male: matte graphite compression shorts
 * - Female: matte sports top + high-waisted compression shorts
 */
export function isApparelPoint(
  x: number,
  y: number,
  _z: number,
  gender: AthleteGender
): boolean {
  const absX = Math.abs(x);
  if (gender === 'female') {
    // Generous padded triangle hull for per-pixel SDF clipping in fragment shader
    // (guarantees zero jagged triangle edges and zero gaps on shoulders/hips)
    const inShortsHull = y >= -0.20 && y <= 0.19 && absX < 0.34;
    const inTopHull = y >= 0.31 && y <= 0.76 && absX < 0.28;
    return inShortsHull || inTopHull;
  }
  return y <= 0.03 && y >= -0.24 && absX < 0.25;
}

export function getApparelShadeMultiplier(
  x: number,
  y: number,
  z: number,
  gender: AthleteGender
): number {
  // Female model uses the dedicated pixel-perfect SDF 3D apparel overlay mesh,
  // so the underlying body stays clean without dark bleed halos.
  if (gender === 'female') {
    return 1.0;
  }
  return isApparelPoint(x, y, z, 'male') ? 0.46 : 1.0;
}

/**
 * Builds a dedicated physical 3D apparel overlay mesh (sports top + biker shorts)
 * with rest-pose `aBasePos` attribute for smooth per-pixel SDF clipping in the fragment shader.
 * Offset outward along vertex normals so it NEVER clips into the body.
 */
export function buildApparelOverlayGeometry(
  sourceGeo: THREE.BufferGeometry,
  basePositions: Float32Array,
  gender: AthleteGender,
  normalOffset = 0.0065
): { geo: THREE.BufferGeometry; sourceVertexMap: Int32Array } {
  const posAttr = sourceGeo.getAttribute('position') as THREE.BufferAttribute;
  const normAttr = sourceGeo.getAttribute('normal') as THREE.BufferAttribute;
  const skinIdxAttr = sourceGeo.getAttribute('skinIndex') as THREE.BufferAttribute | undefined;
  const skinWtAttr = sourceGeo.getAttribute('skinWeight') as THREE.BufferAttribute | undefined;
  const index = sourceGeo.getIndex();

  const keptTris: number[] = [];
  const usedVerts = new Map<number, number>();
  const srcList: number[] = [];

  const getNewIdx = (oldIdx: number): number => {
    const existing = usedVerts.get(oldIdx);
    if (existing !== undefined) return existing;
    const next = srcList.length;
    usedVerts.set(oldIdx, next);
    srcList.push(oldIdx);
    return next;
  };

  const triCount = index ? index.count / 3 : posAttr.count / 3;
  for (let t = 0; t < triCount; t++) {
    const a = index ? index.getX(t * 3) : t * 3;
    const b = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const c = index ? index.getX(t * 3 + 2) : t * 3 + 2;

    const cx = (basePositions[a * 3] + basePositions[b * 3] + basePositions[c * 3]) / 3;
    const cy = (basePositions[a * 3 + 1] + basePositions[b * 3 + 1] + basePositions[c * 3 + 1]) / 3;
    const cz = (basePositions[a * 3 + 2] + basePositions[b * 3 + 2] + basePositions[c * 3 + 2]) / 3;

    if (isApparelPoint(cx, cy, cz, gender)) {
      keptTris.push(getNewIdx(a), getNewIdx(b), getNewIdx(c));
    }
  }

  const vCount = srcList.length;
  const outPos = new Float32Array(vCount * 3);
  const outNorm = new Float32Array(vCount * 3);
  const outBasePos = new Float32Array(vCount * 3);
  const outSkinIdx = skinIdxAttr ? new Uint16Array(vCount * 4) : null;
  const outSkinWt = skinWtAttr ? new Float32Array(vCount * 4) : null;

  for (let i = 0; i < vCount; i++) {
    const src = srcList[i];
    const nx = normAttr ? normAttr.getX(src) : 0;
    const ny = normAttr ? normAttr.getY(src) : 0;
    const nz = normAttr ? normAttr.getZ(src) : 1;
    outPos[i * 3] = posAttr.getX(src) + nx * normalOffset;
    outPos[i * 3 + 1] = posAttr.getY(src) + ny * normalOffset;
    outPos[i * 3 + 2] = posAttr.getZ(src) + nz * normalOffset;
    outNorm[i * 3] = nx;
    outNorm[i * 3 + 1] = ny;
    outNorm[i * 3 + 2] = nz;

    outBasePos[i * 3] = basePositions[src * 3];
    outBasePos[i * 3 + 1] = basePositions[src * 3 + 1];
    outBasePos[i * 3 + 2] = basePositions[src * 3 + 2];

    if (outSkinIdx && skinIdxAttr) {
      outSkinIdx[i * 4] = skinIdxAttr.getX(src);
      outSkinIdx[i * 4 + 1] = skinIdxAttr.getY(src);
      outSkinIdx[i * 4 + 2] = skinIdxAttr.getZ(src);
      outSkinIdx[i * 4 + 3] = skinIdxAttr.getW(src);
    }
    if (outSkinWt && skinWtAttr) {
      outSkinWt[i * 4] = skinWtAttr.getX(src);
      outSkinWt[i * 4 + 1] = skinWtAttr.getY(src);
      outSkinWt[i * 4 + 2] = skinWtAttr.getZ(src);
      outSkinWt[i * 4 + 3] = skinWtAttr.getW(src);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(outNorm, 3));
  geo.setAttribute('aBasePos', new THREE.BufferAttribute(outBasePos, 3));
  if (outSkinIdx) geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(outSkinIdx, 4));
  if (outSkinWt) geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(outSkinWt, 4));
  geo.setIndex(keptTris);

  return { geo, sourceVertexMap: new Int32Array(srcList) };
}

/**
 * Shared GLSL fragment snippet for crisp per-pixel male compression shorts masking
 * with smoothstep anti-aliased waistband & leg hems (0 extra draw calls).
 * Expects varying `vBasePos`, uniform `uMaleShortsWeight`, and float `shortsHeatMask` (0 = cold, 1 = heated).
 */
export const MALE_SHORTS_FRAGMENT_GLSL = `
  float sAx = abs(vBasePos.x);
  float sAy = vBasePos.y;
  float sAz = vBasePos.z;
  float sTop = 0.052 - 0.008 * smoothstep(0.0, 0.16, sAx) * smoothstep(-0.03, 0.03, sAz);
  float sBot = -0.228 + 0.015 * smoothstep(0.09, 0.21, sAx);
  float sAaY = 0.0038;
  float sAaX = 0.006;
  float sInH = smoothstep(sBot - sAaY, sBot + sAaY, sAy) * (1.0 - smoothstep(sTop - sAaY, sTop + sAaY, sAy));
  float sInW = 1.0 - smoothstep(0.242 - sAaX, 0.256 + sAaX, sAx);
  float sMask = sInH * sInW * uMaleShortsWeight;
  if (sMask > 0.001) {
    float sBand = smoothstep(sTop - 0.030, sTop - 0.025, sAy) * (1.0 - smoothstep(sTop - 0.002, sTop + 0.002, sAy));
    float sDTop = (sAy - (sTop - 0.028)) / 0.0032;
    float sDBot = (sAy - (sBot + 0.010)) / 0.0032;
    float sSeam = exp(-sDTop * sDTop) + exp(-sDBot * sDBot);
    float sMul = mix(0.62, 0.46, sBand);
    vec3 sColor = diffuseColor.rgb * sMul + vec3(0.024, 0.028, 0.038) * clamp(sSeam, 0.0, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, sColor, sMask);
  }
`;

/**
 * Per-pixel matte compression apparel & Bayer swap-fade helpers for normalized athletic GLBs.
 * Evaluates strictly in normalized rest-pose coordinates (`vBasePos`, `uModelHeight`) so garments
 * stay locked to the anatomy under rotation/posing and completely occlude muscle heatmap glow.
 * GLSL ES 1.00 safe: zero `pow(x, 2.0)`, zero reversed `smoothstep(a, b, x)` where `a > b`.
 */
export const GLB_APPAREL_COMMON_GLSL = `
  float icBayer4x4(vec2 p) {
    vec2 cell = floor(mod(p, 4.0));
    vec2 m2 = mod(cell, 2.0);
    vec2 h2 = floor(cell * 0.5);
    float b0 = mod(m2.x * 2.0 + m2.y * 3.0, 4.0) * 0.25;
    float b1 = mod(h2.x * 2.0 + h2.y * 3.0, 4.0) * 0.0625;
    return b0 + b1 + 0.03125;
  }

  vec3 icEvalGlbApparel(vec3 basePos, float modelH, float isFemale) {
    float ax = abs(basePos.x);
    float ny = basePos.y / max(modelH, 0.001);
    float z = basePos.z;
    float aaY = 0.0028;
    float aaX = 0.0036;

    if (isFemale < 0.5) {
      // Male matte compression shorts aligned to sculpted mesh seams (hem ny=0.373..0.378, waist ny=0.571..0.579)
      float frontS = smoothstep(-0.025, 0.025, z + 0.005);
      float sTop = 0.579 - 0.004 * smoothstep(0.0, 0.16, ax) - 0.008 * frontS * (1.0 - smoothstep(0.0, 0.15, ax));
      float sBot = 0.373 + 0.005 * smoothstep(0.09, 0.21, ax);
      float inH = smoothstep(sBot - aaY, sBot + aaY, ny) * (1.0 - smoothstep(sTop - aaY, sTop + aaY, ny));
      float inW = 1.0 - smoothstep(0.250, 0.268, ax);
      float mask = inH * inW;
      float band = smoothstep(sTop - 0.020, sTop - 0.016, ny) * (1.0 - smoothstep(sTop - 0.001, sTop + 0.002, ny));
      float dWaist = (ny - (sTop - 0.018)) / 0.0022;
      float dHem = (ny - (sBot + 0.006)) / 0.0022;
      float seam = clamp(exp(-dWaist * dWaist) + exp(-dHem * dHem), 0.0, 1.0);
      return vec3(mask, band, seam);
    }

    // 1. Female high-waisted matte biker shorts aligned to sculpted waist ridge (ny=0.602 back .. 0.608 front)
    float frontS = smoothstep(-0.025, 0.025, z + 0.022);
    float fTop = 0.602 + 0.006 * frontS * (1.0 - smoothstep(0.0, 0.14, ax)) + 0.002 * smoothstep(0.0, 0.16, ax);
    float fBot = 0.415 + 0.010 * smoothstep(0.08, 0.20, ax);
    float fInH = smoothstep(fBot - aaY, fBot + aaY, ny) * (1.0 - smoothstep(fTop - aaY, fTop + aaY, ny));
    float fInW = 1.0 - smoothstep(0.242, 0.260, ax);
    float shortsMask = fInH * fInW;
    float sBand = smoothstep(fTop - 0.020, fTop - 0.016, ny) * (1.0 - smoothstep(fTop - 0.001, fTop + 0.002, ny));
    float dsWaist = (ny - (fTop - 0.018)) / 0.0020;
    float dsHem = (ny - (fBot + 0.006)) / 0.0020;
    float sSeam = clamp(exp(-dsWaist * dsWaist) + exp(-dsHem * dsHem), 0.0, 1.0);

    // 2. Female sculpted athletic sports bra / crop top with racerback & continuous shoulder straps
    float localZ = mix(0.022, -0.026, smoothstep(0.66, 0.81, ny));
    float frontT = smoothstep(-0.022, 0.022, z - localZ);
    float underbust = 0.664;
    float bandOuter = 0.162 - 0.022 * smoothstep(0.665, 0.735, ny);
    float frontOuter = mix(0.172, 0.108, smoothstep(0.735, 0.812, ny));
    float backOuter = bandOuter - 0.070 * smoothstep(0.715, 0.770, ny);
    float maxX = mix(backOuter, frontOuter, frontT);
    float scoopArg = clamp((ny - 0.768) / 0.056, 0.0, 1.0);
    float frontInner = 0.070 * sqrt(scoopArg);
    float minX = frontInner * frontT;
    float topCutoff = mix(0.776, 0.848, frontT);
    float bodyInH = smoothstep(underbust - aaY, underbust + aaY, ny) * (1.0 - smoothstep(topCutoff, topCutoff + 0.006, ny));
    float bodyInX = smoothstep(minX - aaX, minX + aaX, ax) * (1.0 - smoothstep(maxX - aaX, maxX + aaX, ax));
    float bodyTop = bodyInH * bodyInX;
    float strapH = smoothstep(0.720, 0.728, ny) * (1.0 - smoothstep(0.848, 0.856, ny));
    float strapX = smoothstep(0.064, 0.070, ax) * (1.0 - smoothstep(0.104, 0.110, ax));
    float topMask = max(bodyTop, strapH * strapX);
    float tBand = smoothstep(underbust, underbust + 0.003, ny) * (1.0 - smoothstep(underbust + 0.015, underbust + 0.019, ny));
    float dtBand = (ny - (underbust + 0.017)) / 0.0020;
    float tSeam = exp(-dtBand * dtBand) * topMask;

    float mask = max(shortsMask, topMask);
    float band = max(sBand * shortsMask, tBand * topMask);
    float seam = max(sSeam * shortsMask, tSeam);
    return vec3(mask, band, seam);
  }
`;

export const GLB_APPAREL_COLOR_GLSL = `
  vec3 icApparel = vec3(0.0);
  if (uShowApparel > 0.5) {
    icApparel = icEvalGlbApparel(vBasePos, uModelHeight, uGenderFemale);
    if (icApparel.x > 0.001) {
      float ribWeave = 0.95 + 0.05 * sin((vBasePos.y / max(uModelHeight, 0.001)) * 520.0 + abs(vBasePos.x) * 70.0);
      vec3 fabricBase = mix(vec3(0.036, 0.042, 0.056), vec3(0.058, 0.066, 0.086), uIsLight);
      vec3 fabricCol = fabricBase * mix(ribWeave, 0.70, icApparel.y) + vec3(0.018, 0.021, 0.030) * icApparel.z;
      diffuseColor.rgb = mix(diffuseColor.rgb, fabricCol, icApparel.x);
    }
  }
`;

export const GLB_APPAREL_EMISSIVE_GLSL = `
  if (uShowApparel > 0.5 && icApparel.x > 0.001) {
    // Full occlusion over heatmap emissive: matte compression fabric with gentle dark-theme sheen only
    vec3 fabricSheen = vec3(0.09, 0.11, 0.16) * fresnel * 0.20 * (1.0 - uIsLight);
    totalEmissiveRadiance = mix(totalEmissiveRadiance, fabricSheen, icApparel.x);
  }
`;

/**
 * Luxury athletic fabric material with per-pixel analytical SDF clipping:
 * - Smooth curved U-neckline, anatomical armholes & racerback (never boxy/square)
 * - High-waisted biker shorts with contoured waistband & clean leg hems
 * - Matte compression fabric finish; sheen emissive disabled in `luma-light` (`uIsLight = 1`)
 */
export function createPremiumApparelMaterial(isLightTheme: boolean): THREE.MeshStandardMaterial {
  const uIsLight = { value: isLightTheme ? 1 : 0 };
  const mat = new THREE.MeshStandardMaterial({
    color: isLightTheme ? 0x323846 : 0x262b38,
    roughness: 0.78,
    metalness: 0.04,
    envMapIntensity: isLightTheme ? 0.45 : 0.50,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: THREE.FrontSide,
  });
  mat.userData.uIsLight = uIsLight;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uIsLight = uIsLight;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec3 aBasePos;\nvarying vec3 vBasePos;'
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvBasePos = aBasePos;'
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vBasePos;\nuniform float uIsLight;'
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        float ax = abs(vBasePos.x);
        float ay = vBasePos.y;
        float az = vBasePos.z;

        // 1. High-waisted athletic shorts with smooth front/back blend (no z=0 seam notch)
        float frontBlend = smoothstep(-0.025, 0.030, az);
        float waistTop = 0.122 - 0.008 * smoothstep(0.0, 0.14, ax) * frontBlend;
        float legBottom = -0.118 + 0.020 * smoothstep(0.07, 0.19, ax) + 0.010 * frontBlend;
        bool inShorts = (ay >= legBottom) && (ay <= waistTop) && (ax <= 0.285);

        // 2. Sculpted Athletic Sports Bra / Crop Top with continuous over-the-shoulder straps
        float underbust = 0.368;
        float backBlend = 1.0 - smoothstep(-0.035, 0.025, az);

        float armT = smoothstep(0.39, 0.62, ay);
        float frontOuterX = mix(0.198, 0.114, armT);
        float backOuterX = mix(0.195, 0.114, armT);
        float racerPinch = 0.028 * sin(clamp((ay - 0.43) / 0.20, 0.0, 1.0) * 3.14159);
        float maxSideX = mix(frontOuterX, backOuterX - racerPinch, backBlend);

        float frontInnerX = 0.076 * pow(clamp((ay - 0.495) / 0.155, 0.0, 1.0), 0.55);
        float backInnerX = 0.076 * pow(clamp((ay - 0.555) / 0.105, 0.0, 1.0), 0.55);
        float minInnerX = mix(frontInnerX, backInnerX, backBlend);

        bool inShoulderStrap = (ay >= 0.58) && (ay <= 0.74) && (ax >= 0.074) && (ax <= 0.116);
        bool inBodyTop = (ay >= underbust) && (ay <= 0.74) && (ax <= maxSideX) && (ax >= minInnerX);
        bool inTop = inBodyTop || inShoulderStrap;

        if (!inShorts && !inTop) {
          discard;
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // Subtle elastic waistband, underbust band & crisp stitched piping trim + micro ribbed weave
        float isBand = 0.0;
        if (vBasePos.y >= 0.092 && vBasePos.y <= 0.125) isBand = 1.0;
        if (vBasePos.y >= 0.368 && vBasePos.y <= 0.394) isBand = 1.0;
        float seamHighlight = 0.0;
        if (abs(vBasePos.y - 0.092) < 0.0038 || abs(vBasePos.y - 0.394) < 0.0038) seamHighlight = 1.0;
        float rib = 0.96 + 0.04 * sin(vBasePos.x * 260.0);
        diffuseColor.rgb *= mix(rib, 0.78, isBand);
        diffuseColor.rgb += vec3(0.03, 0.034, 0.046) * seamHighlight;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        // Subtle matte microfiber sheen (disabled in luma-light where emissiveIntensity must stay 0)
        vec3 fN = normalize(vNormal);
        vec3 fV = normalize(vViewPosition);
        float fabricSheen = pow(1.0 - clamp(abs(dot(fN, fV)), 0.0, 1.0), 3.0);
        totalEmissiveRadiance += vec3(0.14, 0.17, 0.24) * fabricSheen * 0.24 * (1.0 - uIsLight);`
      );
  };

  return mat;
}

/**
 * Builds a single organic flowing hair lock along a 3D Catmull-Rom curve
 * with natural thickness profile and soft strand-grooved cross-sections.
 */
function buildHairLockGeometry(
  points: THREE.Vector3[],
  maxRadius: number,
  widthRatio: number,
  segs = 18,
  radSegs = 12
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const positions: number[] = [];
  const indices: number[] = [];
  const xAxis = new THREE.Vector3(1, 0, 0);

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const pt = curve.getPoint(u);
    const tan = curve.getTangent(u).normalize();
    const norm = new THREE.Vector3().crossVectors(xAxis, tan).normalize();

    // Smooth teardrop volume: swells gently below the tie, then tapers organically
    const rProfile =
      u < 0.22
        ? maxRadius * (0.48 + 0.52 * Math.sin((u / 0.22) * (Math.PI * 0.5)))
        : maxRadius * Math.pow(1 - (u - 0.22) / 0.78, 0.78);

    const rx = Math.max(0.001, rProfile * widthRatio);
    const rn = Math.max(0.001, rProfile);

    for (let j = 0; j <= radSegs; j++) {
      const phi = (j / radSegs) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      const wave = 1 + 0.06 * Math.sin(phi * 6 + u * 4.5);
      const px = pt.x + xAxis.x * cosP * rx * wave + norm.x * sinP * rn * wave;
      const py = pt.y + xAxis.y * cosP * rx * wave + norm.y * sinP * rn * wave;
      const pz = pt.z + xAxis.z * cosP * rx * wave + norm.z * sinP * rn * wave;
      positions.push(px, py, pz);
    }
  }

  const stride = radSegs + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = (i + 1) * stride + j;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a natural, sculpted feminine athletic hairstyle:
 * - Soft satin-matte charcoal hair material (zero glossy swim-cap plastic glare)
 * - Full pulled-back sculpted crown & temple hair volume hugging the skull
 * - Multi-layered lush ponytail (main volume + two side-swept locks) that clears the barbell
 */
export function createFemalePonytail(material: THREE.Material): THREE.Group {
  const group = new THREE.Group();

  // Soft matte hair material (zero glossy plastic glare on mobile or desktop)
  const hairMat: THREE.Material = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x2a303d),
    roughness: 0.72,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });

  const tieMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x161922),
    roughness: 0.72,
    metalness: 0.05,
  });

  // 1. Full-coverage sculpted pulled-back hair shell fitted to exact skull dimensions
  // Skull in model space: center (0, 0.885, -0.008), half-extents (0.076, 0.118, 0.093)
  // Hair shell sits ~6-8mm outside the skull everywhere on top, temples, sides & back (zero bald spots!)
  const capGeo = new THREE.SphereGeometry(1, 36, 28);
  const posAttr = capGeo.attributes.position as THREE.BufferAttribute;
  const keepVert = new Uint8Array(posAttr.count);

  const cx = 0;
  const cy = 0.886;
  const cz = -0.008;

  for (let i = 0; i < posAttr.count; i++) {
    const ux = posAttr.getX(i);
    const uy = posAttr.getY(i);
    const uz = posAttr.getZ(i);

    // Base ellipsoidal fit around skull with natural hair thickness
    let vx = ux * 0.084;
    let vy = uy * 0.125;
    let vz = uz * 0.100;

    // Slight natural crown lift & smooth pulled-back gather toward the ponytail
    if (uy > 0) {
      vy += 0.007 * uy * uy;
    }
    if (uz < 0) {
      vz -= 0.008 * Math.exp(-Math.pow((uy - 0.15) / 0.45, 2));
    }

    // Subtle combed-back strand texture
    const strand = 1 + 0.012 * Math.sin(Math.atan2(ux, uy + 1.2) * 20);
    vx *= strand;
    vz *= strand;

    const worldY = cy + vy;
    const worldZ = cz + vz;

    // Clean, realistic hairline:
    // - Covers 100% of top crown (worldY >= 0.942)
    // - Sweeps cleanly across forehead & temples down behind ears to the nape (worldY >= 0.775)
    // - Never covers the face (worldZ > 0.035 below forehead)
    const foreheadCurve = 0.048 + 0.022 * Math.min(1, (vx * vx) / 0.005);
    const sideSlope = (worldY - 0.935) * 0.95;
    const maxFaceZ = foreheadCurve + sideSlope;
    const isAboveNape = worldY >= 0.775 || (worldZ < -0.045 && worldY >= 0.76);
    const isBehindHairline = worldY >= 0.942 || worldZ <= maxFaceZ;

    keepVert[i] = isAboveNape && isBehindHairline ? 1 : 0;
    posAttr.setXYZ(i, cx + vx, worldY, worldZ);
  }

  const origIdx = capGeo.index!;
  const keptIdx: number[] = [];
  for (let f = 0; f < origIdx.count; f += 3) {
    const a = origIdx.getX(f);
    const b = origIdx.getX(f + 1);
    const c = origIdx.getX(f + 2);
    if (keepVert[a] && keepVert[b] && keepVert[c]) {
      keptIdx.push(a, b, c);
    }
  }
  capGeo.setIndex(keptIdx);
  capGeo.computeVertexNormals();

  // 2. Soft scrunchie / hair tie at the back crown
  const tie = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.0085, 10, 20), tieMat);
  tie.position.set(0, 0.906, -0.110);
  tie.rotation.x = Math.PI * 0.44;
  group.add(tie);

  // 3. Multi-layered lush ponytail (main center wave + 2 softer side-swept locks)
  const mainTailGeo = buildHairLockGeometry(
    [
      new THREE.Vector3(0, 0.906, -0.108),
      new THREE.Vector3(0, 0.916, -0.145),
      new THREE.Vector3(0, 0.858, -0.184),
      new THREE.Vector3(0, 0.765, -0.194),
      new THREE.Vector3(0, 0.672, -0.178),
      new THREE.Vector3(0, 0.595, -0.158),
    ],
    0.042,
    1.28,
    20,
    14
  );

  const leftLockGeo = buildHairLockGeometry(
    [
      new THREE.Vector3(-0.012, 0.896, -0.104),
      new THREE.Vector3(-0.026, 0.894, -0.146),
      new THREE.Vector3(-0.036, 0.825, -0.178),
      new THREE.Vector3(-0.032, 0.735, -0.182),
      new THREE.Vector3(-0.020, 0.650, -0.165),
    ],
    0.024,
    1.12,
    16,
    10
  );

  const rightLockGeo = buildHairLockGeometry(
    [
      new THREE.Vector3(0.012, 0.896, -0.104),
      new THREE.Vector3(0.026, 0.894, -0.146),
      new THREE.Vector3(0.036, 0.825, -0.178),
      new THREE.Vector3(0.032, 0.735, -0.182),
      new THREE.Vector3(0.020, 0.650, -0.165),
    ],
    0.024,
    1.12,
    16,
    10
  );

  // Merge all 4 hair meshes sharing `hairMat` into a single BufferGeometry (-3 draw calls)
  const mergedHairGeo = mergeBufferGeometries(
    [capGeo, mainTailGeo, leftLockGeo, rightLockGeo],
    true
  );
  const hairMesh = new THREE.Mesh(mergedHairGeo, hairMat);
  hairMesh.castShadow = true;
  group.add(hairMesh);

  // Keep reference to passed material unused warning away
  void material;
  return group;
}

export type AthletePoseId = 'stance' | 'hips';

export interface AthletePoseRig {
  bones: THREE.Bone[];
  skeleton: THREE.Skeleton;
  pelvis: THREE.Bone;
  torso: THREE.Bone;
  lUpperArm: THREE.Bone;
  lForeArm: THREE.Bone;
  rUpperArm: THREE.Bone;
  rForeArm: THREE.Bone;
  lThigh: THREE.Bone;
  lShin: THREE.Bone;
  rThigh: THREE.Bone;
  rShin: THREE.Bone;
  lHand?: THREE.Bone;
  rHand?: THREE.Bone;
  lFingers?: THREE.Bone;
  rFingers?: THREE.Bone;
  lThumb?: THREE.Bone;
  rThumb?: THREE.Bone;
}

function smoothstepPose(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Computes C1-continuous 10-bone skinIndex/skinWeight buffers for athlete-sculpture.bin
 * with zero branch seams across shoulders, armpits, biceps, hips, or knees.
 */
export function fillAthleteSkinWeights(
  basePositions: Float32Array,
  numVerts: number
): { skinIndices: Uint16Array; skinWeights: Float32Array } {
  const skinIndices = new Uint16Array(numVerts * 4);
  const skinWeights = new Float32Array(numVerts * 4);

  const BONE_PELVIS = 0;
  const BONE_TORSO = 1;
  const BONE_L_UPPER_ARM = 2;
  const BONE_L_FOREARM = 3;
  const BONE_R_UPPER_ARM = 4;
  const BONE_R_FOREARM = 5;
  const BONE_L_THIGH = 6;
  const BONE_L_SHIN = 7;
  const BONE_R_THIGH = 8;
  const BONE_R_SHIN = 9;

  const shX = 0.22;
  const shY = 0.56;
  const armDx = 0.245;
  const armDy = -0.54;
  const armLenSq = armDx * armDx + armDy * armDy;

  for (let i = 0; i < numVerts; i++) {
    const x = basePositions[i * 3];
    const y = basePositions[i * 3 + 1];
    const absX = Math.abs(x);
    const isRight = x >= 0;

    const upperBone = isRight ? BONE_R_UPPER_ARM : BONE_L_UPPER_ARM;
    const foreBone = isRight ? BONE_R_FOREARM : BONE_L_FOREARM;
    const thighBone = isRight ? BONE_R_THIGH : BONE_L_THIGH;
    const shinBone = isRight ? BONE_R_SHIN : BONE_L_SHIN;

    // Smooth continuous lateral arm mask (wide across deltoid/pec, narrow gap at waist/pelvis)
    const armEdge0 = 0.175 + smoothstepPose(0.45, 0.04, y) * 0.11;
    const armEdge1 =
      0.295 -
      smoothstepPose(0.50, 0.34, y) * 0.04 +
      smoothstepPose(0.30, 0.04, y) * 0.095;
    const wArmX = smoothstepPose(armEdge0, armEdge1, absX);
    const wArmY = smoothstepPose(-0.16, -0.04, y) * (1 - smoothstepPose(0.66, 0.76, y));
    const wArmTotal = wArmX * wArmY;

    const off = i * 4;
    if (y >= 0.08) {
      // Upper body: smooth blend among pelvis, torso, upper arm, forearm (4 slots, zero jumps)
      const wCore = 1 - wArmTotal;
      const torsoBlend = smoothstepPose(0.08, 0.24, y);
      const proj = ((absX - shX) * armDx + (y - shY) * armDy) / armLenSq;
      const foreBlend = smoothstepPose(0.39, 0.61, proj);

      skinIndices[off] = BONE_PELVIS;
      skinIndices[off + 1] = BONE_TORSO;
      skinIndices[off + 2] = upperBone;
      skinIndices[off + 3] = foreBone;

      skinWeights[off] = wCore * (1 - torsoBlend);
      skinWeights[off + 1] = wCore * torsoBlend;
      skinWeights[off + 2] = wArmTotal * (1 - foreBlend);
      skinWeights[off + 3] = wArmTotal * foreBlend;
    } else {
      // Lower body: wide 26cm hip-to-thigh blend (0.08..-0.18) prevents doll-joint pinch in squat/hinge
      const wCore = 1 - wArmTotal;
      const legBlend = smoothstepPose(0.08, -0.18, y);
      const shinBlend = smoothstepPose(-0.37, -0.55, y);

      if (wArmTotal > 0.001) {
        // Distant hand/wrist verts hanging beside upper thighs
        const proj = ((absX - shX) * armDx + (y - shY) * armDy) / armLenSq;
        const foreBlend = smoothstepPose(0.39, 0.61, proj);
        skinIndices[off] = BONE_PELVIS;
        skinIndices[off + 1] = thighBone;
        skinIndices[off + 2] = upperBone;
        skinIndices[off + 3] = foreBone;
        skinWeights[off] = wCore * (1 - legBlend);
        skinWeights[off + 1] = wCore * legBlend;
        skinWeights[off + 2] = wArmTotal * (1 - foreBlend);
        skinWeights[off + 3] = wArmTotal * foreBlend;
      } else {
        skinIndices[off] = BONE_PELVIS;
        skinIndices[off + 1] = thighBone;
        skinIndices[off + 2] = shinBone;
        skinIndices[off + 3] = 0;
        skinWeights[off] = 1 - legBlend;
        skinWeights[off + 1] = legBlend * (1 - shinBlend);
        skinWeights[off + 2] = legBlend * shinBlend;
        skinWeights[off + 3] = 0;
      }
    }
  }

  return { skinIndices, skinWeights };
}

/**
 * Attaches smooth 10-bone skinIndex/skinWeight attributes to athlete-sculpture.bin geometry
 * and creates the matching Three.js Skeleton for live posing in MuscleLoad3D.
 */
export function attachAthleteSkinWeights(
  geo: THREE.BufferGeometry,
  basePositions: Float32Array
): AthletePoseRig {
  const numVerts = basePositions.length / 3;
  const { skinIndices, skinWeights } = fillAthleteSkinWeights(basePositions, numVerts);

  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

  const pelvis = new THREE.Bone();
  pelvis.position.set(0, 0, 0);

  const torso = new THREE.Bone();
  torso.position.set(0, 0.14, 0);
  pelvis.add(torso);

  const lUpperArm = new THREE.Bone();
  lUpperArm.position.set(-0.205, 0.425, -0.012);
  torso.add(lUpperArm);

  const lForeArm = new THREE.Bone();
  lForeArm.position.set(-0.135, -0.27, -0.002);
  lUpperArm.add(lForeArm);

  const rUpperArm = new THREE.Bone();
  rUpperArm.position.set(0.205, 0.425, -0.012);
  torso.add(rUpperArm);

  const rForeArm = new THREE.Bone();
  rForeArm.position.set(0.135, -0.27, -0.002);
  rUpperArm.add(rForeArm);

  const lThigh = new THREE.Bone();
  lThigh.position.set(-0.125, -0.04, 0);
  pelvis.add(lThigh);

  const lShin = new THREE.Bone();
  lShin.position.set(-0.015, -0.43, 0.005);
  lThigh.add(lShin);

  const rThigh = new THREE.Bone();
  rThigh.position.set(0.125, -0.04, 0);
  pelvis.add(rThigh);

  const rShin = new THREE.Bone();
  rShin.position.set(0.015, -0.43, 0.005);
  rThigh.add(rShin);

  const bones = [
    pelvis,
    torso,
    lUpperArm,
    lForeArm,
    rUpperArm,
    rForeArm,
    lThigh,
    lShin,
    rThigh,
    rShin,
  ];
  const skeleton = new THREE.Skeleton(bones);

  return {
    bones,
    skeleton,
    pelvis,
    torso,
    lUpperArm,
    lForeArm,
    rUpperArm,
    rForeArm,
    lThigh,
    lShin,
    rThigh,
    rShin,
  };
}

/**
 * Attaches C1-continuous 16-bone skinIndex/skinWeight attributes calibrated specifically
 * for normalized athletic GLBs (`minY = 0`, `maxY = height`, `facing = +Z`).
 * Includes articulated wrist (`l/rHand`), MCP finger curl (`l/rFingers`), and thumb CMC
 * (`l/rThumb`) bones with smooth transitions across the forearm-wrist-palm-finger joints.
 */
export function attachGlbAthleteSkinWeights(
  geo: THREE.BufferGeometry,
  positions: Float32Array,
  gender: AthleteGender,
  height: number
): AthletePoseRig {
  const isFemale = gender === 'female';
  const numVerts = positions.length / 3;
  const skinIndices = new Uint16Array(numVerts * 4);
  const skinWeights = new Float32Array(numVerts * 4);
  const invH = 1 / height;

  const shX = isFemale ? 0.192 : 0.233;
  const shY = isFemale ? 1.528 : 1.527;
  const shZ = isFemale ? -0.043 : -0.038;
  const elX = isFemale ? 0.313 : 0.370;
  const elY = isFemale ? 1.272 : 1.275;
  const elZ = isFemale ? -0.053 : -0.067;
  const wrX = isFemale ? 0.429 : 0.505;
  const wrY = isFemale ? 1.040 : 1.041;
  const armDx = wrX - shX;
  const armDy = wrY - shY;
  const armLenSq = armDx * armDx + armDy * armDy;

  // Measured anatomical wrist, MCP knuckles, and thumb CMC pivots (normalized [0..1.988] space)
  const wristPivotX = isFemale ? 0.419 : 0.495;
  const wristPivotY = isFemale ? 1.080 : 1.070;
  const wristPivotZ = isFemale ? -0.001 : 0.003;
  const mcpX = isFemale ? 0.466 : 0.558;
  const mcpY = isFemale ? 0.978 : 0.960;
  const mcpZ = isFemale ? -0.003 : 0.003;
  const thumbX = isFemale ? 0.426 : 0.502;
  const thumbY = isFemale ? 1.048 : 1.038;
  const thumbZ = isFemale ? 0.022 : 0.026;

  // Smooth C1 blend bands (wrist ~6.2cm, MCP knuckles ~4.0cm) to avoid sharp bends/pinching
  const wristY0 = isFemale ? 1.112 : 1.106;
  const wristY1 = isFemale ? 1.050 : 1.044;
  const fingerY0 = isFemale ? 0.996 : 0.980;
  const fingerY1 = isFemale ? 0.956 : 0.940;
  const thumbZ0 = isFemale ? 0.022 : 0.028;
  const thumbZ1 = isFemale ? 0.044 : 0.052;
  const thumbX0 = isFemale ? 0.440 : 0.518;
  const thumbX1 = isFemale ? 0.460 : 0.542;
  const thumbYTop0 = isFemale ? 1.062 : 1.052;
  const thumbYTop1 = isFemale ? 1.032 : 1.022;
  const thumbYBot0 = isFemale ? 0.968 : 0.948;
  const thumbYBot1 = isFemale ? 0.955 : 0.935;

  const pelvisY = 0.935;
  const torsoY = 1.100;
  const hipX = isFemale ? 0.095 : 0.109;
  const kneeY = 0.566;
  const kneeX = 0.141;
  const kneeZ = isFemale ? -0.040 : -0.023;

  for (let i = 0; i < numVerts; i++) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    const absX = x < 0 ? -x : x;
    const ny = y * invH;
    const isRight = x >= 0;

    const upperBone = isRight ? 4 : 2;
    const foreBone = isRight ? 5 : 3;
    const handBone = isRight ? 11 : 10;
    const fingersBone = isRight ? 13 : 12;
    const thumbBone = isRight ? 15 : 14;
    const thighBone = isRight ? 8 : 6;
    const shinBone = isRight ? 9 : 7;

    // Lateral arm mask hugging the true torso-to-arm gap (19-32cm empty air at ny=0.44..0.55).
    // Extend wArmY well below lowest fingertips (M=0.441, F=0.451) so 100% of hand/finger verts
    // rotate strictly with the forearm/hand/finger chain (zero shear/drift toward pelvis/thigh).
    const armEdge0 =
      ny < 0.60
        ? (isFemale ? 0.24 : 0.26)
        : (isFemale ? 0.145 + (0.72 - ny) * 0.42 : 0.178 + (0.72 - ny) * 0.42);
    const armEdge1 = armEdge0 + 0.08;
    const wArmX = smoothstepPose(armEdge0, armEdge1, absX);
    const wArmY = smoothstepPose(0.32, 0.39, ny) * (1 - smoothstepPose(0.80, 0.85, ny));
    const wArmTotal = wArmX * wArmY;

    const off = i * 4;
    if (wArmTotal > 0.999 && y < wristY0) {
      // Pure forearm -> wrist -> palm / curled fingers / thumb region (4 influences sum strictly to 1.0)
      const wHand = smoothstepPose(wristY0, wristY1, y);
      const wThumbZ = smoothstepPose(thumbZ0, thumbZ1, z);
      const wThumbX = 1 - smoothstepPose(thumbX0, thumbX1, absX);
      const wThumbY =
        smoothstepPose(thumbYTop0, thumbYTop1, y) * (1 - smoothstepPose(thumbYBot0, thumbYBot1, y));
      const wThumbRaw = wThumbZ * wThumbX * wThumbY;
      const wFinger = smoothstepPose(fingerY0, fingerY1, y) * (1 - wThumbRaw);
      const wThumb = wThumbRaw * (1 - wFinger * 0.5);
      const sumChild = wFinger + wThumb;
      const normFactor = sumChild > 1 ? 1 / sumChild : 1;
      const wf = wFinger * normFactor;
      const wt = wThumb * normFactor;
      const wp = Math.max(0, 1 - wf - wt);

      skinIndices[off] = foreBone;
      skinIndices[off + 1] = handBone;
      skinIndices[off + 2] = fingersBone;
      skinIndices[off + 3] = thumbBone;

      skinWeights[off] = 1 - wHand;
      skinWeights[off + 1] = wHand * wp;
      skinWeights[off + 2] = wHand * wf;
      skinWeights[off + 3] = wHand * wt;
    } else if (ny >= 0.49) {
      const wCore = 1 - wArmTotal;
      const torsoBlend = smoothstepPose(0.49, 0.58, ny);
      const proj = ((absX - shX) * armDx + (y - shY) * armDy) / armLenSq;
      const foreBlend = smoothstepPose(0.44, 0.60, proj);

      skinIndices[off] = 0;
      skinIndices[off + 1] = 1;
      skinIndices[off + 2] = upperBone;
      skinIndices[off + 3] = foreBone;

      skinWeights[off] = wCore * (1 - torsoBlend);
      skinWeights[off + 1] = wCore * torsoBlend;
      skinWeights[off + 2] = wArmTotal * (1 - foreBlend);
      skinWeights[off + 3] = wArmTotal * foreBlend;
    } else {
      const wCore = 1 - wArmTotal;
      const legBlend = smoothstepPose(0.50, 0.39, ny);
      const shinBlend = smoothstepPose(0.32, 0.24, ny);

      if (wArmTotal > 0.001) {
        const proj = ((absX - shX) * armDx + (y - shY) * armDy) / armLenSq;
        const foreBlend = smoothstepPose(0.44, 0.60, proj);
        skinIndices[off] = 0;
        skinIndices[off + 1] = thighBone;
        skinIndices[off + 2] = upperBone;
        skinIndices[off + 3] = foreBone;
        skinWeights[off] = wCore * (1 - legBlend);
        skinWeights[off + 1] = wCore * legBlend;
        skinWeights[off + 2] = wArmTotal * (1 - foreBlend);
        skinWeights[off + 3] = wArmTotal * foreBlend;
      } else {
        skinIndices[off] = 0;
        skinIndices[off + 1] = thighBone;
        skinIndices[off + 2] = shinBone;
        skinIndices[off + 3] = 0;
        skinWeights[off] = 1 - legBlend;
        skinWeights[off + 1] = legBlend * (1 - shinBlend);
        skinWeights[off + 2] = legBlend * shinBlend;
        skinWeights[off + 3] = 0;
      }
    }
  }

  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

  const pelvis = new THREE.Bone();
  pelvis.position.set(0, pelvisY, 0);

  const torso = new THREE.Bone();
  torso.position.set(0, torsoY - pelvisY, 0);
  pelvis.add(torso);

  const lUpperArm = new THREE.Bone();
  lUpperArm.position.set(-shX, shY - torsoY, shZ);
  torso.add(lUpperArm);

  const lForeArm = new THREE.Bone();
  lForeArm.position.set(-(elX - shX), elY - shY, elZ - shZ);
  lUpperArm.add(lForeArm);

  const rUpperArm = new THREE.Bone();
  rUpperArm.position.set(shX, shY - torsoY, shZ);
  torso.add(rUpperArm);

  const rForeArm = new THREE.Bone();
  rForeArm.position.set(elX - shX, elY - shY, elZ - shZ);
  rUpperArm.add(rForeArm);

  const lThigh = new THREE.Bone();
  lThigh.position.set(-hipX, 0, 0);
  pelvis.add(lThigh);

  const lShin = new THREE.Bone();
  lShin.position.set(-(kneeX - hipX), kneeY - pelvisY, kneeZ);
  lThigh.add(lShin);

  const rThigh = new THREE.Bone();
  rThigh.position.set(hipX, 0, 0);
  pelvis.add(rThigh);

  const rShin = new THREE.Bone();
  rShin.position.set(kneeX - hipX, kneeY - pelvisY, kneeZ);
  rThigh.add(rShin);

  const lHand = new THREE.Bone();
  lHand.position.set(-(wristPivotX - elX), wristPivotY - elY, wristPivotZ - elZ);
  lForeArm.add(lHand);

  const rHand = new THREE.Bone();
  rHand.position.set(wristPivotX - elX, wristPivotY - elY, wristPivotZ - elZ);
  rForeArm.add(rHand);

  const lFingers = new THREE.Bone();
  lFingers.position.set(-(mcpX - wristPivotX), mcpY - wristPivotY, mcpZ - wristPivotZ);
  lHand.add(lFingers);

  const rFingers = new THREE.Bone();
  rFingers.position.set(mcpX - wristPivotX, mcpY - wristPivotY, mcpZ - wristPivotZ);
  rHand.add(rFingers);

  const lThumb = new THREE.Bone();
  lThumb.position.set(-(thumbX - wristPivotX), thumbY - wristPivotY, thumbZ - wristPivotZ);
  lHand.add(lThumb);

  const rThumb = new THREE.Bone();
  rThumb.position.set(thumbX - wristPivotX, thumbY - wristPivotY, thumbZ - wristPivotZ);
  rHand.add(rThumb);

  const bones = [
    pelvis,
    torso,
    lUpperArm,
    lForeArm,
    rUpperArm,
    rForeArm,
    lThigh,
    lShin,
    rThigh,
    rShin,
    lHand,
    rHand,
    lFingers,
    rFingers,
    lThumb,
    rThumb,
  ];
  const skeleton = new THREE.Skeleton(bones);

  return {
    bones,
    skeleton,
    pelvis,
    torso,
    lUpperArm,
    lForeArm,
    rUpperArm,
    rForeArm,
    lThigh,
    lShin,
    rThigh,
    rShin,
    lHand,
    rHand,
    lFingers,
    rFingers,
    lThumb,
    rThumb,
  };
}

function lerpEuler(bone: THREE.Bone, tx: number, ty: number, tz: number, alpha: number): void {
  bone.rotation.x += (tx - bone.rotation.x) * alpha;
  bone.rotation.y += (ty - bone.rotation.y) * alpha;
  bone.rotation.z += (tz - bone.rotation.z) * alpha;
}

export interface AthletePoseSmoothOptions {
  /** Clamped frame delta-time in seconds for frame-rate-independent damping. */
  dt?: number;
  /** Exponential damping speed (1/s). Defaults to 8.5 when `dt` is supplied. */
  lambda?: number;
  /** Disables idle breathing/sway and snaps immediately to target pose. */
  reducedMotion?: boolean;
}

/**
 * Smoothly interpolates the 10- or 16-bone skeleton into one of the studio poses:
 * - stance: Natural relaxed athletic stance with gentle wrist drop and curled fingers
 * - hips: Hands on hips / Power Stance (contrapposto for female, calibrated outside shorts/hips)
 */
export function applyAthletePoseSmooth(
  rig: AthletePoseRig,
  pose: AthletePoseId,
  gender: AthleteGender,
  alpha = 0.12,
  timeSec = 0,
  options?: AthletePoseSmoothOptions
): void {
  const isFemale = gender === 'female';
  const reducedMotion = Boolean(options?.reducedMotion);
  const effectiveAlpha = reducedMotion
    ? 1
    : options?.dt !== undefined
      ? dampAlpha(options.lambda ?? 8.5, options.dt)
      : alpha;
  // Subtle organic breathing & micro weight-shift so the sculpture feels alive
  const breath = reducedMotion ? 0 : Math.sin(timeSec * 1.85);
  const idleSway = reducedMotion ? 0 : Math.sin(timeSec * 0.75);

  if (pose === 'hips') {
    // Sculpted Power Stance ("Пояс"):
    // Confident lifted chest, elbows tucked softly back & out, palms angled inward onto the shorts
    // waistband/iliac crest with fingers sweeping diagonally forward and down (no vertical droop),
    // calibrated separately for M/F GLB meshes with 0 clipping across breath ±1 (minSD >= +3.6mm).
    const hipTilt = isFemale ? 0.056 : 0.022;
    const hipTurn = isFemale ? -0.080 : -0.025;
    lerpEuler(rig.pelvis, 0.015, hipTurn + idleSway * 0.008, hipTilt, effectiveAlpha);
    lerpEuler(rig.torso, -0.055 + breath * 0.008, -hipTurn * 0.78, -hipTilt * 0.92, effectiveAlpha);

    // Shoulder internal rotation (uaY) + elbow flexion (faX/faZ) lifts wrists to waistband level and
    // keeps elbows naturally soft; tiny rUaComp balances contrapposto hip lift on the right arm.
    const uaX = (isFemale ? 0.30 : 0.38) + breath * 0.006;
    const uaY = isFemale ? 0.38 : 0.62;
    const uaZ = isFemale ? 0.205 : 0.146;
    const rUaComp = isFemale ? 0.006 : 0.002;
    const faX = isFemale ? -1.26 : -1.15;
    const faZ = isFemale ? 0.96 : 0.80;
    lerpEuler(rig.lUpperArm, uaX, uaY, -uaZ, effectiveAlpha);
    lerpEuler(rig.rUpperArm, uaX, -uaY, uaZ + rUaComp, effectiveAlpha);
    lerpEuler(rig.lForeArm, faX, 0.06, faZ, effectiveAlpha);
    lerpEuler(rig.rForeArm, faX, -0.06, -faZ, effectiveAlpha);

    if (rig.lHand && rig.rHand) {
      // Keep hand aligned inward along the waist contour (negative wrist Z avoids cancelling faZ back to vertical)
      const handX = isFemale ? -0.10 : -0.12;
      const handY = isFemale ? -0.18 : 0.02;
      lerpEuler(rig.lHand, handX, handY, -0.28, effectiveAlpha);
      lerpEuler(rig.rHand, handX, -handY, 0.28, effectiveAlpha);
    }
    if (rig.lFingers && rig.rFingers) {
      const fingerCurlZ = isFemale ? 0.56 : 0.42;
      lerpEuler(rig.lFingers, -0.04, 0, fingerCurlZ, effectiveAlpha);
      lerpEuler(rig.rFingers, -0.04, 0, -fingerCurlZ, effectiveAlpha);
    }
    if (rig.lThumb && rig.rThumb) {
      lerpEuler(rig.lThumb, 0.06, 0, -0.14, effectiveAlpha);
      lerpEuler(rig.rThumb, 0.06, 0, 0.14, effectiveAlpha);
    }

    // Legs: grounded athletic base with natural contrapposto knee bend on the unloaded leg
    lerpEuler(rig.lThigh, isFemale ? -0.105 : -0.045, 0.085, -0.065, effectiveAlpha);
    lerpEuler(rig.rThigh, 0.03, -0.075, 0.058, effectiveAlpha);
    lerpEuler(rig.lShin, isFemale ? 0.135 : 0.055, 0, 0, effectiveAlpha);
    lerpEuler(rig.rShin, 0.02, 0, 0, effectiveAlpha);
  } else {
    // Sculpted Athletic Stance ("Стойка" — default):
    // Broad open chest, shoulders naturally dropped without pinching delts,
    // relaxed external rotation in arms with gentle 16-deg elbow bend, grounded athletic stance.
    const swayZ = (isFemale ? 0.032 : 0.014) + idleSway * 0.006;
    const turnY = isFemale ? 0.048 : 0.024;
    lerpEuler(rig.pelvis, 0.005, turnY, swayZ, effectiveAlpha);
    lerpEuler(rig.torso, -0.035 + breath * 0.008, -turnY * 0.85, -swayZ * 0.88, effectiveAlpha);

    // Arms hang naturally with slight external rotation so biceps/delts read cleanly without clipping torso
    const armAdduct = isFemale ? 0.135 : 0.115;
    lerpEuler(rig.lUpperArm, 0.05 + breath * 0.005, 0.06, armAdduct, effectiveAlpha);
    lerpEuler(rig.rUpperArm, 0.05 + breath * 0.005, -0.06, -armAdduct, effectiveAlpha);
    lerpEuler(rig.lForeArm, -0.24, -0.03, -0.025, effectiveAlpha);
    lerpEuler(rig.rForeArm, -0.24, 0.03, 0.025, effectiveAlpha);

    // Relaxed neutral wrist drop & soft finger curl (eliminates stiff flat paddles in default stance)
    if (rig.lHand && rig.rHand) {
      lerpEuler(rig.lHand, -0.08, 0.04, -0.16, effectiveAlpha);
      lerpEuler(rig.rHand, -0.08, -0.04, 0.16, effectiveAlpha);
    }
    if (rig.lFingers && rig.rFingers) {
      lerpEuler(rig.lFingers, -0.04, 0, 0.22, effectiveAlpha);
      lerpEuler(rig.rFingers, -0.04, 0, -0.22, effectiveAlpha);
    }
    if (rig.lThumb && rig.rThumb) {
      lerpEuler(rig.lThumb, 0.04, 0, 0.08, effectiveAlpha);
      lerpEuler(rig.rThumb, 0.04, 0, -0.08, effectiveAlpha);
    }

    // Legs: athletic shoulder-width stance, subtle knee softness
    lerpEuler(rig.lThigh, -0.042, 0.075, -0.052, effectiveAlpha);
    lerpEuler(rig.rThigh, 0.022, -0.075, 0.052, effectiveAlpha);
    lerpEuler(rig.lShin, 0.055, 0, 0, effectiveAlpha);
    lerpEuler(rig.rShin, 0.022, 0, 0, effectiveAlpha);
  }
}
