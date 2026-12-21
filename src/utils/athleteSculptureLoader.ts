import * as THREE from 'three';
import { type GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { MuscleGroupId } from '../types';

export type AthleticModelGender = 'male' | 'female';

export const SCULPTURE_TARGET_HEIGHT = 1.988;
export const SCULPTURE_FLOOR_Y = -0.992;

export const MUSCLE_SLOT_ORDER: MuscleGroupId[] = [
  'chest',
  'front_delts',
  'side_delts',
  'rear_delts',
  'triceps',
  'biceps',
  'lats',
  'upper_back',
  'lower_back',
  'quads',
  'hamstrings',
  'glutes',
  'calves',
  'core',
];

export interface DecodedSculpture {
  positions: Float32Array;
  normals: Float32Array;
  muscles: Uint8Array;
  ao: Float32Array;
  indices: Uint16Array;
  numVerts: number;
}

export interface DecodedAthleticModel {
  gender: AthleticModelGender;
  positions: Float32Array;
  normals: Float32Array;
  muscles: Uint8Array;
  ao: Float32Array;
  indices: Uint16Array | Uint32Array;
  numVerts: number;
  height: number;
  hasHands: boolean;
}

let cachedSculpturePromise: Promise<DecodedSculpture> | null = null;
const cachedAthleticPromises: Partial<Record<AthleticModelGender, Promise<DecodedAthleticModel>>> = {};
const cachedRiggedGlbPromises: Partial<Record<AthleticModelGender, Promise<GLTF>>> = {};

export function resetSculptureCache(): void {
  cachedSculpturePromise = null;
}

export function resetAthleticModelCache(gender?: AthleticModelGender): void {
  if (gender) {
    delete cachedAthleticPromises[gender];
  } else {
    delete cachedAthleticPromises.male;
    delete cachedAthleticPromises.female;
  }
}

export function resetRiggedAthleteGlbCache(gender?: AthleticModelGender): void {
  if (gender) {
    delete cachedRiggedGlbPromises[gender];
  } else {
    delete cachedRiggedGlbPromises.male;
    delete cachedRiggedGlbPromises.female;
  }
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function sStep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function gauss(x: number, mu: number, sigma: number): number {
  const d = (x - mu) / sigma;
  return Math.exp(-0.5 * d * d);
}

function disposeObjectTexturesAndMaterials(root: THREE.Object3D): void {
  const textures = new Set<THREE.Texture>();
  const materials = new Set<THREE.Material>();
  const geometries = new Set<THREE.BufferGeometry>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.geometry) geometries.add(mesh.geometry);
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of mats) {
      materials.add(m);
      const rec = m as unknown as Record<string, unknown>;
      for (const key in rec) {
        const val = rec[key];
        if (val && typeof val === 'object' && (val as THREE.Texture).isTexture) {
          textures.add(val as THREE.Texture);
        }
      }
    }
  });

  textures.forEach((tex) => {
    const data = tex.source?.data as { close?: () => void } | undefined;
    tex.dispose();
    if (data && typeof data.close === 'function') {
      try {
        data.close();
      } catch {
        // Ignore already-closed ImageBitmap
      }
    }
  });
  materials.forEach((m) => m.dispose());
  geometries.forEach((g) => g.dispose());
}

/**
 * Local torso/limb spine Z centerline interpolated from measured GLB landmarks
 * (prevents raw z=0 seam splits caused by natural lumbar lordosis & knee curvature).
 */
function sampleSpineZ(ny: number, isFemale: boolean): number {
  if (isFemale) {
    const lower = -0.078 * (1 - sStep(0.18, 0.34, ny));
    const mid = 0.022 * sStep(0.50, 0.65, ny) * (1 - sStep(0.68, 0.80, ny));
    const upper = -0.036 * sStep(0.76, 0.86, ny);
    const pelvis = -0.022 * gauss(ny, 0.48, 0.08);
    return lower + mid + upper + pelvis;
  }
  const lower = -0.062 * (1 - sStep(0.18, 0.32, ny));
  const mid = 0.023 * sStep(0.52, 0.63, ny) * (1 - sStep(0.65, 0.76, ny));
  const upper = -0.034 * sStep(0.74, 0.86, ny);
  return lower + mid + upper;
}

/**
 * Generates smooth top-2 vertex muscle masks (`[m1, w1, m2, w2]`, uint8) matching
 * `MUSCLE_SLOT_ORDER` (indices 0..13) calibrated to normalized athletic GLB geometry.
 */
function buildAthleticMuscleMasks(
  positions: Float32Array,
  normals: Float32Array,
  numVerts: number,
  height: number,
  gender: AthleticModelGender
): { muscles: Uint8Array; ao: Float32Array } {
  const isFemale = gender === 'female';
  const muscles = new Uint8Array(numVerts * 4);
  const ao = new Float32Array(numVerts);
  const invH = 1 / height;

  // Measured shoulder -> elbow -> wrist coordinates in normalized [0..height] space
  const shX = isFemale ? 0.192 : 0.233;
  const shY = isFemale ? 1.528 : 1.527;
  const shZ = isFemale ? -0.043 : -0.038;
  const elX = isFemale ? 0.313 : 0.370;
  const elY = isFemale ? 1.272 : 1.275;
  const elZ = isFemale ? -0.053 : -0.067;
  const wrX = isFemale ? 0.429 : 0.505;
  const wrY = isFemale ? 1.040 : 1.041;
  const wrZ = isFemale ? 0.011 : 0.012;

  const uaDx = elX - shX;
  const uaDy = elY - shY;
  const uaLenSq = uaDx * uaDx + uaDy * uaDy;
  const faDx = wrX - elX;
  const faDy = wrY - elY;
  const faLenSq = faDx * faDx + faDy * faDy;

  const weights = new Float32Array(14);

  for (let i = 0; i < numVerts; i++) {
    const i3 = i * 3;
    const x = positions[i3];
    const y = positions[i3 + 1];
    const z = positions[i3 + 2];
    const nx = normals[i3];
    const nyN = normals[i3 + 1];
    const nz = normals[i3 + 2];
    const ax = x < 0 ? -x : x;
    const ny = y * invH;
    const zRel = z - sampleSpineZ(ny, isFemale);

    // Subtle analytical AO: grounds feet, inner thighs, armpit creases, and chin hollow
    const footAo = 0.86 + 0.14 * sStep(0.0, 0.075, ny);
    const thighGapAo = 1 - 0.12 * gauss(ny, 0.36, 0.09) * (1 - sStep(0.01, 0.08, ax));
    const armpitAo = 1 - 0.10 * gauss(ny, 0.695, 0.032) * gauss(ax, isFemale ? 0.165 : 0.195, 0.035);
    const neckAo = 1 - 0.08 * gauss(ny, 0.852, 0.025) * (1 - sStep(0.05, 0.10, ax));
    const hemiAo = 0.90 + 0.12 * clamp01(nyN * 0.5 + 0.5);
    ao[i] = Math.max(0.72, Math.min(1.06, footAo * thighGapAo * armpitAo * neckAo * hemiAo));

    // Exclude head/face/neck core, feet, and wrist/hands from muscle heatmap
    const torsoCutX =
      ny < 0.60
        ? (isFemale ? 0.25 : 0.26)
        : ny < 0.68
          ? (isFemale ? 0.175 + (0.68 - ny) * 0.75 : 0.215 + (0.68 - ny) * 0.60)
          : (isFemale ? 0.168 : 0.205);

    const armT = ((ax - shX) * uaDx + (y - shY) * uaDy) / uaLenSq;
    const foreT = ((ax - elX) * faDx + (y - elY) * faDy) / faLenSq;
    const isArmZone = ax > torsoCutX && ny > 0.51 && ny < 0.815;
    const armZCenter =
      armT <= 1
        ? shZ + (elZ - shZ) * clamp01(armT)
        : elZ + (wrZ - elZ) * clamp01(foreT);
    const armZRel = z - armZCenter;

    const frontScore = clamp01(sStep(-0.022, 0.026, zRel) * 0.72 + sStep(-0.25, 0.35, nz) * 0.28);
    const backScore = clamp01(sStep(-0.022, 0.026, -zRel) * 0.72 + sStep(-0.25, 0.35, -nz) * 0.28);
    const headFade = 1 - sStep(0.835, 0.865, ny);
    const footFade = sStep(0.068, 0.115, ny);

    weights.fill(0);

    // 0: chest (pectorals — front torso)
    if (!isArmZone && ny > 0.66 && ny < 0.83) {
      const chestH = gauss(ny, isFemale ? 0.742 : 0.748, 0.044) * sStep(0.665, 0.70, ny) * (1 - sStep(0.795, 0.828, ny));
      const chestX = 1 - sStep(isFemale ? 0.132 : 0.175, isFemale ? 0.175 : 0.222, ax);
      weights[0] = chestH * chestX * frontScore;
    }

    // 1/2/3: front / side / rear deltoids (shoulder caps)
    if (ny > 0.715 && ny < 0.845 && ax > (isFemale ? 0.12 : 0.15)) {
      const deltCap = gauss(ny, 0.785, 0.036) * sStep(isFemale ? 0.12 : 0.155, isFemale ? 0.172 : 0.212, ax) * (1 - sStep(isFemale ? 0.265 : 0.315, isFemale ? 0.305 : 0.365, ax));
      const lateralW = sStep(0.42, 0.80, Math.abs(nx));
      weights[1] = deltCap * frontScore * (1 - lateralW * 0.40);
      weights[2] = deltCap * lateralW * 0.96;
      weights[3] = deltCap * backScore * (1 - lateralW * 0.40);
    }

    // 4/5: triceps / biceps (along upper arm, fading cleanly out above wrist & below shoulder cap)
    if (isArmZone && armT > 0.06 && armT < 0.98) {
      const upperArmBand = sStep(0.08, 0.26, armT) * (1 - sStep(0.84, 1.02, armT));
      const armFront = clamp01(sStep(-0.018, 0.022, armZRel) * 0.65 + sStep(-0.20, 0.32, nz) * 0.35);
      const armBack = clamp01(sStep(-0.018, 0.022, -armZRel) * 0.65 + sStep(-0.20, 0.32, -nz) * 0.35);
      weights[5] = upperArmBand * armFront;
      weights[4] = upperArmBand * armBack;
    }

    // 6: lats (wide mid-upper back tapering into armpit)
    if (!isArmZone && ny > 0.56 && ny < 0.78) {
      const latH = gauss(ny, 0.688, 0.056) * sStep(0.565, 0.62, ny) * (1 - sStep(0.745, 0.785, ny));
      const latX = sStep(0.032, 0.095, ax) * (1 - sStep(isFemale ? 0.165 : 0.205, isFemale ? 0.205 : 0.245, ax));
      weights[6] = latH * latX * backScore;
    }

    // 7: upper_back (trapezius & rhomboids — center upper back + upper trap slope)
    if (ny > 0.705 && ny < 0.862) {
      const trapH = gauss(ny, 0.792, 0.042) * sStep(0.71, 0.745, ny) * headFade;
      const trapX = 1 - sStep(isFemale ? 0.125 : 0.155, isFemale ? 0.178 : 0.215, ax);
      weights[7] = trapH * trapX * backScore;
    }

    // 8: lower_back (erector spinae — center lower back above glutes)
    if (!isArmZone && ny > 0.53 && ny < 0.685) {
      const lbH = gauss(ny, isFemale ? 0.614 : 0.605, 0.045) * sStep(0.54, 0.575, ny) * (1 - sStep(0.645, 0.685, ny));
      const lbX = 1 - sStep(isFemale ? 0.085 : 0.075, isFemale ? 0.148 : 0.135, ax);
      weights[8] = lbH * lbX * backScore;
    }

    // 13: core (rectus abdominis & obliques — front midriff)
    if (!isArmZone && ny > 0.525 && ny < 0.71) {
      const coreH = gauss(ny, 0.618, 0.055) * sStep(0.528, 0.562, ny) * (1 - sStep(0.672, 0.712, ny));
      const coreX = 1 - sStep(isFemale ? 0.132 : 0.152, isFemale ? 0.172 : 0.195, ax);
      weights[13] = coreH * coreX * frontScore;
    }

    // 11: glutes (posterior pelvis)
    if (!isArmZone && ny > 0.435 && ny < 0.585) {
      const glH = gauss(ny, isFemale ? 0.512 : 0.506, 0.042) * sStep(0.44, 0.472, ny) * (1 - sStep(0.548, 0.585, ny));
      const glX = 1 - sStep(isFemale ? 0.185 : 0.195, isFemale ? 0.235 : 0.245, ax);
      weights[11] = glH * glX * backScore;
    }

    // 9/10: quads / hamstrings (thighs)
    if (ny > 0.265 && ny < 0.505 && ax < 0.255) {
      const thighH = sStep(0.275, 0.315, ny) * (1 - sStep(0.458, 0.502, ny));
      weights[9] = thighH * frontScore;
      weights[10] = thighH * backScore * (1 - sStep(0.445, 0.485, ny) * 0.65);
    }

    // 12: calves (gastrocnemius / soleus — wraps shin with back emphasis)
    if (ny > 0.068 && ny < 0.285 && ax < 0.265) {
      const calfH = gauss(ny, 0.186, 0.056) * footFade * (1 - sStep(0.255, 0.29, ny));
      const calfBias = 0.42 + 0.58 * backScore;
      weights[12] = calfH * calfBias;
    }

    // Pick top 2 strongest muscle influences
    let m1 = 255;
    let w1 = 0;
    let m2 = 255;
    let w2 = 0;
    for (let m = 0; m < 14; m++) {
      const w = weights[m];
      if (w > w1) {
        m2 = m1;
        w2 = w1;
        m1 = m;
        w1 = w;
      } else if (w > w2) {
        m2 = m;
        w2 = w;
      }
    }

    const off = i * 4;
    muscles[off] = w1 > 0.04 ? m1 : 255;
    muscles[off + 1] = w1 > 0.04 ? Math.min(255, Math.round(w1 * 255)) : 0;
    muscles[off + 2] = w2 > 0.06 ? m2 : 255;
    muscles[off + 3] = w2 > 0.06 ? Math.min(255, Math.round(w2 * 255)) : 0;
  }

  return { muscles, ao };
}

async function fetchNamedGlbBuffer(file: string): Promise<ArrayBuffer> {
  const baseUrl = import.meta.env.BASE_URL || '/';
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const candidates = [
    `${normalizedBase}models/${file}`,
    `./models/${file}`,
    `/models/${file}`,
  ];

  let lastErr: unknown = new Error(`GLB fetch failed: ${file}`);
  for (const url of candidates) {
    try {
      const res = await fetch(url, { cache: 'default' });
      if (!res.ok) {
        lastErr = new Error(`HTTP ${res.status}`);
        continue;
      }
      const buf = await res.arrayBuffer();
      if (buf.byteLength >= 20) {
        const magic = new Uint32Array(buf, 0, 1)[0];
        if (magic === 0x46546c67) return buf;
      }
      lastErr = new Error('Invalid GLB header');
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

function fetchGlbBuffer(gender: AthleticModelGender): Promise<ArrayBuffer> {
  const file = gender === 'female' ? 'athletic-female.glb' : 'athletic-male.glb';
  return fetchNamedGlbBuffer(file);
}

function normalizeExtractedGeometry(
  rawGeo: THREE.BufferGeometry,
  gender: AthleticModelGender
): DecodedAthleticModel {
  const posAttr = rawGeo.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!posAttr || posAttr.count === 0) {
    throw new Error('GLB mesh missing position attribute');
  }

  const numVerts = posAttr.count;
  let normAttr = rawGeo.getAttribute('normal') as THREE.BufferAttribute | undefined;
  let needRecompute = !normAttr || normAttr.count !== numVerts;
  if (!needRecompute && normAttr) {
    let degenerate = 0;
    const step = Math.max(1, Math.floor(numVerts / 400));
    let sampled = 0;
    for (let i = 0; i < numVerts; i += step) {
      const nx = normAttr.getX(i);
      const ny = normAttr.getY(i);
      const nz = normAttr.getZ(i);
      if (nx * nx + ny * ny + nz * nz < 0.25) degenerate++;
      sampled++;
    }
    if (sampled > 0 && degenerate / sampled > 0.05) needRecompute = true;
  }

  if (needRecompute) {
    rawGeo.computeVertexNormals();
    normAttr = rawGeo.getAttribute('normal') as THREE.BufferAttribute;
  }
  const finalNormAttr = normAttr as THREE.BufferAttribute;

  const positions = new Float32Array(numVerts * 3);
  const normals = new Float32Array(numVerts * 3);

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < numVerts; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }

  const rawH = Math.max(1e-4, maxY - minY);
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const scale = SCULPTURE_TARGET_HEIGHT / rawH;

  // Auto-detect facing direction: toes (+Z in feet slice) protrude forward vs calves (-Z)
  let feetZSum = 0;
  let feetCount = 0;
  let calfZSum = 0;
  let calfCount = 0;
  for (let i = 0; i < numVerts; i++) {
    const ny = (posAttr.getY(i) - minY) / rawH;
    const z = posAttr.getZ(i) - cz;
    if (ny < 0.055) {
      feetZSum += z;
      feetCount++;
    } else if (ny >= 0.12 && ny <= 0.22) {
      calfZSum += z;
      calfCount++;
    }
  }
  const flipY180 = feetCount > 0 && calfCount > 0 && feetZSum / feetCount < calfZSum / calfCount;
  const zSign = flipY180 ? -1 : 1;

  let dotOutSum = 0;
  const midY = SCULPTURE_TARGET_HEIGHT * 0.5;
  for (let i = 0; i < numVerts; i++) {
    const i3 = i * 3;
    const px = (posAttr.getX(i) - cx) * scale * zSign;
    const py = (posAttr.getY(i) - minY) * scale;
    const pz = (posAttr.getZ(i) - cz) * scale * zSign;
    positions[i3] = px;
    positions[i3 + 1] = py;
    positions[i3 + 2] = pz;

    let nx = finalNormAttr.getX(i) * zSign;
    let ny = finalNormAttr.getY(i);
    let nz = finalNormAttr.getZ(i) * zSign;
    const nLen = Math.hypot(nx, ny, nz) || 1;
    nx /= nLen;
    ny /= nLen;
    nz /= nLen;
    normals[i3] = nx;
    normals[i3 + 1] = ny;
    normals[i3 + 2] = nz;
    dotOutSum += px * nx + (py - midY) * ny + pz * nz;
  }

  if (dotOutSum < 0) {
    for (let i = 0; i < normals.length; i++) normals[i] = -normals[i];
  }

  const indexAttr = rawGeo.getIndex();
  const indices = indexAttr
    ? indexAttr.array instanceof Uint32Array
      ? new Uint32Array(indexAttr.array)
      : new Uint16Array(indexAttr.array)
    : (() => {
        const seq = numVerts > 65535 ? new Uint32Array(numVerts) : new Uint16Array(numVerts);
        for (let i = 0; i < numVerts; i++) seq[i] = i;
        return seq;
      })();

  // Detect whether sculpted hands are already present in the mesh (high lateral vertex density)
  let handVerts = 0;
  for (let i = 0; i < numVerts; i++) {
    const x = positions[i * 3];
    const ny = positions[i * 3 + 1] / SCULPTURE_TARGET_HEIGHT;
    if (ny > 0.40 && ny < 0.54 && Math.abs(x) > 0.36) handVerts++;
  }

  const { muscles, ao } = buildAthleticMuscleMasks(
    positions,
    normals,
    numVerts,
    SCULPTURE_TARGET_HEIGHT,
    gender
  );

  return {
    gender,
    positions,
    normals,
    muscles,
    ao,
    indices,
    numVerts,
    height: SCULPTURE_TARGET_HEIGHT,
    hasHands: handVerts >= 120,
  };
}

/**
 * Strips unused materials/textures/images from a GLB JSON chunk in memory before `GLTFLoader.parse`.
 * Prevents `GLTFLoader` from creating `blob:` URLs that violate strict `connect-src 'self'` CSP
 * and eliminates wasted embedded-image decoding / GPU uploads on mobile.
 */
function stripGlbTexturesAndMaterials(buf: ArrayBuffer): ArrayBuffer {
  if (buf.byteLength < 20) return buf;
  const view = new DataView(buf);
  const magic = view.getUint32(0, true);
  if (magic !== 0x46546c67) return buf; // 'glTF'

  const jsonLen = view.getUint32(12, true);
  const jsonType = view.getUint32(16, true);
  if (jsonType !== 0x4e4f534a || 20 + jsonLen > buf.byteLength) return buf; // 'JSON'

  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  const gltf = JSON.parse(decoder.decode(new Uint8Array(buf, 20, jsonLen))) as Record<string, unknown>;
  delete gltf.materials;
  delete gltf.textures;
  delete gltf.images;
  delete gltf.samplers;
  if (Array.isArray(gltf.meshes)) {
    for (const mesh of gltf.meshes as Array<{ primitives?: Array<Record<string, unknown>> }>) {
      if (Array.isArray(mesh.primitives)) {
        for (const prim of mesh.primitives) {
          delete prim.material;
        }
      }
    }
  }

  const rawJsonBytes = encoder.encode(JSON.stringify(gltf));
  const paddedJsonLen = (rawJsonBytes.byteLength + 3) & ~3;
  const restOffset = 20 + jsonLen;
  const restLen = buf.byteLength - restOffset;
  const outLen = 20 + paddedJsonLen + restLen;

  const out = new ArrayBuffer(outLen);
  const outView = new DataView(out);
  const outBytes = new Uint8Array(out);
  outView.setUint32(0, 0x46546c67, true);
  outView.setUint32(4, view.getUint32(4, true), true);
  outView.setUint32(8, outLen, true);
  outView.setUint32(12, paddedJsonLen, true);
  outView.setUint32(16, 0x4e4f534a, true);
  outBytes.set(rawJsonBytes, 20);
  for (let i = rawJsonBytes.byteLength; i < paddedJsonLen; i++) {
    outBytes[20 + i] = 0x20; // GLB spec requires JSON chunk padding with ASCII spaces
  }
  outBytes.set(new Uint8Array(buf, restOffset, restLen), 20 + paddedJsonLen);
  return out;
}

/**
 * Loads, normalizes, and caches `athletic-male.glb` or `athletic-female.glb` for `MuscleLoad3D`.
 * Strips unused embedded textures/materials before parsing so zero `blob:` fetches occur under CSP.
 */
export function loadAthleticModel(gender: AthleticModelGender): Promise<DecodedAthleticModel> {
  const existing = cachedAthleticPromises[gender];
  if (existing) return existing;

  const promise = fetchGlbBuffer(gender)
    .then(
      (rawBuf) =>
        new Promise<DecodedAthleticModel>((resolve, reject) => {
          const buf = stripGlbTexturesAndMaterials(rawBuf);
          const loader = new GLTFLoader();
          loader.parse(
            buf,
            '',
            (gltf) => {
              try {
                let targetMesh: THREE.Mesh | null = null;
                gltf.scene.updateMatrixWorld(true);
                gltf.scene.traverse((obj) => {
                  if (!targetMesh && (obj as THREE.Mesh).isMesh) {
                    targetMesh = obj as THREE.Mesh;
                  }
                });
                if (!targetMesh) {
                  throw new Error('GLB contains no mesh');
                }
                const mesh = targetMesh as THREE.Mesh;
                const worldGeo = mesh.geometry.clone();
                worldGeo.applyMatrix4(mesh.matrixWorld);
                let decoded: DecodedAthleticModel;
                try {
                  decoded = normalizeExtractedGeometry(worldGeo, gender);
                } finally {
                  worldGeo.dispose();
                }
                resolve(decoded);
              } catch (err) {
                reject(err);
              } finally {
                disposeObjectTexturesAndMaterials(gltf.scene);
              }
            },
            (err) => reject(err)
          );
        })
    )
    .catch((err) => {
      delete cachedAthleticPromises[gender];
      throw err;
    });

  cachedAthleticPromises[gender] = promise;
  return promise;
}

/**
 * Loads and caches rigged Mixamo GLB (`athlete-male-rigged.glb` / `athlete-female-rigged.glb`)
 * for `BarbellWebGL3D`. Strips unused embedded textures/materials before parsing so zero `blob:`
 * fetches happen under strict CSP. Callers MUST clone `gltf.scene` via `SkeletonUtils.clone`
 * and clone geometry before adding per-instance attributes.
 */
export function loadRiggedAthleteGlb(gender: AthleticModelGender): Promise<GLTF> {
  const existing = cachedRiggedGlbPromises[gender];
  if (existing) return existing;

  const file = gender === 'female' ? 'athlete-female-rigged.glb' : 'athlete-male-rigged.glb';
  const promise = fetchNamedGlbBuffer(file)
    .then(
      (rawBuf) =>
        new Promise<GLTF>((resolve, reject) => {
          const buf = stripGlbTexturesAndMaterials(rawBuf);
          const loader = new GLTFLoader();
          loader.parse(
            buf,
            '',
            (gltf) => {
              resolve(gltf);
            },
            (err) => reject(err)
          );
        })
    )
    .catch((err) => {
      delete cachedRiggedGlbPromises[gender];
      throw err;
    });

  cachedRiggedGlbPromises[gender] = promise;
  return promise;
}

async function fetchSculptureBuffer(): Promise<ArrayBuffer> {
  const baseUrl = import.meta.env.BASE_URL || '/';
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const candidates = [
    `${normalizedBase}models/athlete-sculpture.bin?v=3`,
    '/models/athlete-sculpture.bin?v=3',
    './models/athlete-sculpture.bin',
  ];

  let lastErr: unknown = new Error('Model fetch failed');
  for (const url of candidates) {
    try {
      const res = await fetch(url, { cache: 'default' });
      if (!res.ok) {
        lastErr = new Error(`HTTP ${res.status}`);
        continue;
      }
      const buf = await res.arrayBuffer();
      if (buf.byteLength >= 16) {
        const magic = new Uint32Array(buf, 0, 1)[0];
        if (magic === 0x49433344) return buf;
      }
      lastErr = new Error('Invalid binary header');
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

export function loadAthleteSculpture(): Promise<DecodedSculpture> {
  if (cachedSculpturePromise) return cachedSculpturePromise;

  cachedSculpturePromise = fetchSculptureBuffer()
    .then((buf) => {
      const header = new Uint32Array(buf, 0, 4);
      if (header[0] !== 0x49433344) throw new Error('Invalid sculpture binary');
      const numVerts = header[1];
      const numFaces = header[2];
      const flags = header[3];

      let offset = 16;
      const posQ = new Int16Array(buf, offset, numVerts * 3);
      offset += numVerts * 3 * 2;
      const nrmQ = new Int8Array(buf, offset, numVerts * 3);
      offset += numVerts * 3;
      const muscles = new Uint8Array(buf, offset, numVerts * 4);
      offset += numVerts * 4;
      const ao = new Float32Array(numVerts);
      if ((flags & 1) !== 0) {
        const aoBytes = new Uint8Array(buf, offset, numVerts);
        offset += numVerts;
        for (let i = 0; i < numVerts; i++) {
          ao[i] = (aoBytes[i] / 255) * 1.1;
        }
      } else {
        ao.fill(1.0);
      }
      const indices = new Uint16Array(buf, offset, numFaces * 3);

      const positions = new Float32Array(numVerts * 3);
      const posScale = 1.2 / 32767;
      for (let i = 0; i < posQ.length; i++) {
        positions[i] = posQ[i] * posScale;
      }

      const normals = new Float32Array(numVerts * 3);
      const nrmScale = 1 / 127;
      for (let i = 0; i < nrmQ.length; i++) {
        normals[i] = nrmQ[i] * nrmScale;
      }

      return {
        positions,
        normals,
        muscles: new Uint8Array(muscles),
        ao,
        indices: new Uint16Array(indices),
        numVerts,
      };
    })
    .catch((err) => {
      cachedSculpturePromise = null;
      throw err;
    });

  return cachedSculpturePromise;
}
