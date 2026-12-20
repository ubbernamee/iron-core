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

/**
 * Smoothly morphs base athlete-sculpture.bin vertices into natural male or feminine
 * athletic proportions without sharp edges, creases, or awkward knee/shoulder bumps.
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

    if (isFemale) {
      // 1. Delicate neck & refined upper silhouette
      const neckMask = gauss(y, 0.71, 0.055) * gauss(absX, 0, 0.12);
      x *= 1 - 0.085 * neckMask;
      z *= 1 - 0.065 * neckMask;

      // 2. Feminine broad, seamless shoulder slope & rounded deltoid transition (no knob/bump)
      const shoulderBand = gauss(y, 0.53, 0.175);
      x *= 1 - 0.145 * shoulderBand;

      // Gentle, wide deltoid contour (avoids sharp local pinch/knob on the outer deltoid)
      const deltBroad = gauss(y, 0.53, 0.125) * gauss(absX, 0.22, 0.115);
      x -= signX * 0.015 * deltBroad;
      z *= 1 - 0.13 * deltBroad;

      // Smoothly round the collar-to-shoulder slope
      const outerShoulderRound = gauss(y, 0.585, 0.085) * gauss(absX, 0.19, 0.125);
      y -= 0.022 * outerShoulderRound;

      // Slender athletic arms (biceps/forearms) with smooth taper
      const armSlender = (1 / (1 + Math.exp(-(absX - 0.205) * 22))) * gauss(y, 0.33, 0.26);
      z *= 1 - 0.12 * armSlender;

      // 3. Natural sculpted bust & chest fullness
      if (z > 0) {
        const bustL = gauss(x, -0.068, 0.056) * gauss(y, 0.445, 0.062);
        const bustR = gauss(x, 0.068, 0.056) * gauss(y, 0.445, 0.062);
        const bustW = (bustL + bustR) * (1 / (1 + Math.exp(-(z - 0.02) * 30)));
        z += 0.040 * bustW;
      }

      // 4. Smooth natural athletic waist taper (wide sigma avoids unnatural pinch)
      const waistMask = gauss(y, 0.19, 0.155) * gauss(absX, 0, 0.25);
      x *= 1 - 0.075 * waistMask;
      z *= 1 - 0.048 * waistMask;

      // 5. Smoothly rounded hips & sculpted glutes
      const hipMask = gauss(y, -0.08, 0.16) * gauss(absX, 0, 0.28);
      x *= 1 + 0.095 * hipMask;
      if (z < 0) {
        const gluteMask = gauss(y, -0.10, 0.125) * gauss(absX, 0.075, 0.13);
        z *= 1 + 0.22 * gluteMask;
      }

      // 6. Smoothly tapered arms & slender calves (leaving knee joint y in [-0.53, -0.41] untouched!)
      const lowerLegMask = gauss(y, -0.74, 0.13) * (1 / (1 + Math.exp(-(absX - 0.06) * 25)));
      const legCenterX = signX * 0.14;
      x = legCenterX + (x - legCenterX) * (1 - 0.06 * lowerLegMask);
      z *= 1 - 0.05 * lowerLegMask;
    }

    // 7. Digital Twin body measurement adjustments (smooth Gaussian weights)
    let sx = 1;
    let sz = 1;
    if (y > 0.34 && y < 0.70 && absX < 0.36) {
      const w = gauss(y, 0.50, 0.12);
      sx = 1 + (shoulderScale - 1) * w * 0.65;
      sz = 1 + (chestScale - 1) * w * 0.72;
    } else if (y >= 0.02 && y <= 0.36 && absX < 0.25) {
      const w = gauss(y, 0.19, 0.11);
      sx = 1 + (waistScale - 1) * w * 0.65;
      sz = 1 + (waistScale - 1) * w * 0.65;
    } else if (y < -0.05 && y > -0.58) {
      const w = gauss(y, -0.30, 0.18);
      sx = 1 + (thighScale - 1) * w * 0.62;
      sz = 1 + (thighScale - 1) * w * 0.68;
    } else if (absX >= 0.28 && y > 0.02 && y < 0.56) {
      const w = gauss(y, 0.28, 0.18);
      sz = 1 + (armScale - 1) * w * 0.65;
    }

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
 * Luxury athletic fabric material with per-pixel analytical SDF clipping:
 * - Smooth curved U-neckline, anatomical armholes & racerback (never boxy/square)
 * - High-waisted biker shorts with contoured waistband & clean leg hems
 * - Subtle fabric sheen + darker elastic trim bands so 3D form & lighting read naturally
 */
export function createPremiumApparelMaterial(isLightTheme: boolean): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: isLightTheme ? 0x2f3545 : 0x262b38,
    roughness: 0.66,
    metalness: 0.06,
    envMapIntensity: isLightTheme ? 0.65 : 0.78,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: THREE.FrontSide,
  });

  mat.onBeforeCompile = (shader) => {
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
        '#include <common>\nvarying vec3 vBasePos;'
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        float ax = abs(vBasePos.x);
        float ay = vBasePos.y;
        float az = vBasePos.z;

        // 1. Ultra-short high-waisted athletic shorts ("короткие шорты")
        float waistTop = 0.125 - 0.010 * smoothstep(0.0, 0.14, ax) * step(0.0, az);
        // Very short cheeky/athletic cut: hugs just below glute crease in back, slightly higher on outer hip
        float legBottom = -0.118 + 0.022 * smoothstep(0.07, 0.19, ax) + 0.012 * step(0.0, az);
        bool inShorts = (ay >= legBottom) && (ay <= waistTop) && (ax <= 0.285);

        // 2. Sculpted Athletic Sports Bra / Crop Top with continuous over-the-shoulder straps
        float underbust = 0.368;
        // Smooth blend between front (0) and back (1) across z so there is NEVER a seam gap on the shoulders
        float backBlend = smoothstep(0.025, -0.035, az);

        // Curved armhole sweeps smoothly from underarm (x=0.198) to unified shoulder strap outer edge (x=0.114)
        float armT = smoothstep(0.39, 0.62, ay);
        float frontOuterX = mix(0.198, 0.114, armT);
        float backOuterX = mix(0.195, 0.114, armT);
        // Subtle racerback pinch mid-back (y ~ 0.52) that widens back to 0.114 at the shoulder crest
        float racerPinch = 0.028 * sin(clamp((ay - 0.43) / 0.20, 0.0, 1.0) * 3.14159);
        float maxSideX = mix(frontOuterX, backOuterX - racerPinch, backBlend);

        // Unified inner neckline: U-scoop in front, slightly higher in back, meeting cleanly at x=0.076 on shoulder top
        float frontInnerX = 0.076 * pow(clamp((ay - 0.495) / 0.155, 0.0, 1.0), 0.55);
        float backInnerX = 0.076 * pow(clamp((ay - 0.555) / 0.105, 0.0, 1.0), 0.55);
        float minInnerX = mix(frontInnerX, backInnerX, backBlend);

        // Continuous shoulder strap cap over the entire shoulder crest (up to y=0.74)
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
        if (vBasePos.y >= 0.092 && vBasePos.y <= 0.128) isBand = 1.0;
        if (vBasePos.y >= 0.368 && vBasePos.y <= 0.394) isBand = 1.0;
        float seamHighlight = 0.0;
        if (abs(vBasePos.y - 0.092) < 0.004 || abs(vBasePos.y - 0.394) < 0.004) seamHighlight = 1.0;
        float rib = 0.96 + 0.04 * sin(vBasePos.x * 260.0);
        diffuseColor.rgb *= mix(rib, 0.76, isBand);
        diffuseColor.rgb += vec3(0.035, 0.04, 0.055) * seamHighlight;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        // Subtle athletic microfiber sheen so 3D form reads cleanly under studio light
        vec3 fN = normalize(vNormal);
        vec3 fV = normalize(vViewPosition);
        float fabricSheen = pow(1.0 - clamp(abs(dot(fN, fV)), 0.0, 1.0), 2.6);
        totalEmissiveRadiance += vec3(0.16, 0.19, 0.26) * fabricSheen * 0.42;`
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
  const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 768;

  // Soft satin-matte hair material (standard PBR on mobile avoids clearcoat dual-IBL cost)
  const hairMat: THREE.Material = isMobileViewport
    ? new THREE.MeshStandardMaterial({
        color: new THREE.Color(0x2a303d),
        roughness: 0.64,
        metalness: 0.08,
        side: THREE.DoubleSide,
      })
    : new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(0x2a303d),
        roughness: 0.64,
        metalness: 0.08,
        clearcoat: 0.08,
        clearcoatRoughness: 0.55,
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
}

function smoothstepPose(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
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
    const armBoundaryX = y < 0.4 ? 0.215 + Math.max(0, 0.36 - y) * 0.14 : 0.205;

    let b0 = BONE_PELVIS;
    let b1 = BONE_TORSO;
    let w0 = 1;
    let w1 = 0;

    if (y > -0.16 && absX > armBoundaryX) {
      const proj = ((absX - shX) * armDx + (y - shY) * armDy) / armLenSq;
      const upperBone = isRight ? BONE_R_UPPER_ARM : BONE_L_UPPER_ARM;
      const foreBone = isRight ? BONE_R_FOREARM : BONE_L_FOREARM;

      if (y > 0.34 && absX < 0.305) {
        const xBlend = smoothstepPose(0.155, 0.295, absX);
        const yBlend = smoothstepPose(0.61, 0.36, y);
        const armBlend = Math.min(1, Math.max(0, xBlend * 0.72 + yBlend * 0.28));
        b0 = BONE_TORSO;
        b1 = upperBone;
        w0 = 1 - armBlend;
        w1 = armBlend;
      } else {
        const foreBlend = smoothstepPose(0.41, 0.59, proj);
        b0 = upperBone;
        b1 = foreBone;
        w0 = 1 - foreBlend;
        w1 = foreBlend;
      }
    } else if (y < 0.04) {
      const thighBone = isRight ? BONE_R_THIGH : BONE_L_THIGH;
      const shinBone = isRight ? BONE_R_SHIN : BONE_L_SHIN;

      if (y > -0.1) {
        const legBlend = smoothstepPose(0.03, -0.09, y);
        b0 = BONE_PELVIS;
        b1 = thighBone;
        w0 = 1 - legBlend;
        w1 = legBlend;
      } else {
        const shinBlend = smoothstepPose(-0.39, -0.53, y);
        b0 = thighBone;
        b1 = shinBone;
        w0 = 1 - shinBlend;
        w1 = shinBlend;
      }
    } else {
      const torsoBlend = smoothstepPose(0.04, 0.2, y);
      b0 = BONE_PELVIS;
      b1 = BONE_TORSO;
      w0 = 1 - torsoBlend;
      w1 = torsoBlend;
    }

    const off = i * 4;
    skinIndices[off] = b0;
    skinIndices[off + 1] = b1;
    skinWeights[off] = w0;
    skinWeights[off + 1] = w1;
  }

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
 * Smoothly interpolates the 10-bone skeleton into one of the studio poses:
 * - stance: Natural relaxed athletic stance (default, replaces stiff A-pose)
 * - hips: Hands on hips / Power Stance (contrapposto for female)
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
    // Confident lifted chest, relaxed shoulders (no shrug), elbows angled slightly back,
    // hands resting cleanly on the iliac crest, natural contrapposto weight shift.
    const hipTilt = isFemale ? 0.068 : 0.022;
    const hipTurn = isFemale ? -0.095 : -0.025;
    lerpEuler(rig.pelvis, 0.015, hipTurn + idleSway * 0.008, hipTilt, effectiveAlpha);
    lerpEuler(rig.torso, -0.055 + breath * 0.008, -hipTurn * 0.78, -hipTilt * 0.92, effectiveAlpha);

    // Arms: slightly wider upper-arm abduction for male lats, sleeker for female
    const armOut = isFemale ? 0.19 : 0.23;
    const foreIn = isFemale ? 1.18 : 1.14;
    lerpEuler(rig.lUpperArm, 0.10 + breath * 0.006, 0.22, -armOut, effectiveAlpha);
    lerpEuler(rig.rUpperArm, 0.10 + breath * 0.006, -0.22, armOut, effectiveAlpha);
    lerpEuler(rig.lForeArm, -0.26, 0.10, foreIn, effectiveAlpha);
    lerpEuler(rig.rForeArm, -0.26, -0.10, -foreIn, effectiveAlpha);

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
    const armAdduct = isFemale ? 0.185 : 0.155;
    lerpEuler(rig.lUpperArm, 0.06 + breath * 0.005, 0.08, armAdduct, effectiveAlpha);
    lerpEuler(rig.rUpperArm, 0.06 + breath * 0.005, -0.08, -armAdduct, effectiveAlpha);
    lerpEuler(rig.lForeArm, -0.28, -0.04, -0.03, effectiveAlpha);
    lerpEuler(rig.rForeArm, -0.28, 0.04, 0.03, effectiveAlpha);

    // Legs: athletic shoulder-width stance, subtle knee softness
    lerpEuler(rig.lThigh, -0.042, 0.075, -0.052, effectiveAlpha);
    lerpEuler(rig.rThigh, 0.022, -0.075, 0.052, effectiveAlpha);
    lerpEuler(rig.lShin, 0.055, 0, 0, effectiveAlpha);
    lerpEuler(rig.rShin, 0.022, 0, 0, effectiveAlpha);
  }
}
