import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';

/**
 * Custom Dark Graphite Studio PMREM environment with dual vertical softboxes,
 * an overhead rim strip, and a subtle theme-accent bounce panel.
 * Replaces the overly bright default RoomEnvironment.
 */
export function createDarkStudioEnvironment(
  renderer: THREE.WebGLRenderer,
  isLightTheme: boolean,
  accentHex?: string
): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(isLightTheme ? 0xe9ecf0 : 0x090b10);

  const addPanel = (
    w: number,
    h: number,
    pos: [number, number, number],
    lookAt: [number, number, number],
    colorHex: number | string,
    intensity: number
  ) => {
    const col = new THREE.Color(colorHex).multiplyScalar(intensity);
    const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    envScene.add(mesh);
  };

  // Left vertical key softbox (warm studio white)
  addPanel(2.4, 6.2, [-5.5, 2.2, 3.8], [0, 0.5, 0], 0xfff8f0, isLightTheme ? 2.4 : 2.1);
  // Right vertical fill softbox (cool alpine silver)
  addPanel(2.0, 5.8, [5.6, 1.8, 3.2], [0, 0.5, 0], 0xdbeafe, isLightTheme ? 1.8 : 1.35);
  // Overhead sculpted top-strip light
  addPanel(5.2, 1.4, [0, 6.4, 0.8], [0, 0, 0], 0xf8fafc, isLightTheme ? 2.0 : 1.5);
  // Back-left theme-accent rim softbox
  const rimCol = accentHex || (isLightTheme ? '#e54826' : '#ff6b9d');
  addPanel(2.2, 5.2, [-3.6, 2.6, -5.2], [0, 0.4, 0], rimCol, isLightTheme ? 1.1 : 1.75);
  // Back-right subtle cool rim
  addPanel(1.8, 4.6, [3.8, 2.0, -5.0], [0, 0.4, 0], 0x94a3b8, isLightTheme ? 1.1 : 0.95);

  const envRT = pmrem.fromScene(envScene, 0.045);

  envScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
  });
  pmrem.dispose();

  return envRT;
}

let cachedBumpTex: THREE.CanvasTexture | null = null;

/**
 * Procedural fine-grain matte titanium / anatomical micro-relief bump map.
 * Gives sculptural depth under studio softboxes without extra geometry.
 */
export function getMicroReliefBumpMap(): THREE.CanvasTexture {
  if (cachedBumpTex) return cachedBumpTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(size, size);
    const data = img.data;
    // Deterministic subtle vertical fiber + micro-grain pattern
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const fiber = Math.sin(x * 0.45 + Math.sin(y * 0.12) * 1.6) * 10;
        const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        const grain = (hash - Math.floor(hash) - 0.5) * 18;
        const v = Math.max(0, Math.min(255, Math.round(128 + fiber + grain)));
        const idx = (y * size + x) * 4;
        data[idx] = v;
        data[idx + 1] = v;
        data[idx + 2] = v;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  cachedBumpTex = tex;
  return tex;
}

export interface DracoGLTFLoaderOptions {
  /** When true, initializes DRACOLoader immediately instead of lazily on first load/parse. */
  eagerDraco?: boolean;
  /** Optional custom Draco decoder path. */
  decoderPath?: string;
}

const DEFAULT_DRACO_DECODER_PATH =
  'https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/libs/draco/gltf/';

/**
 * Returns a GLTFLoader pre-configured with lazy DRACOLoader for compressed .glb meshes.
 * DRACOLoader is instantiated only when `load` or `parse` is actually invoked (unless `eagerDraco: true`),
 * preventing unnecessary worker initialization when no custom .glb is loaded.
 */
export function createDracoGLTFLoader(
  options?: DracoGLTFLoaderOptions
): { loader: GLTFLoader; dispose: () => void } {
  const loader = new GLTFLoader();
  let draco: DRACOLoader | null = null;
  const decoderPath = options?.decoderPath ?? DEFAULT_DRACO_DECODER_PATH;

  const ensureDraco = () => {
    if (!draco) {
      draco = new DRACOLoader();
      draco.setDecoderPath(decoderPath);
      loader.setDRACOLoader(draco);
    }
  };

  if (options?.eagerDraco) {
    ensureDraco();
  } else {
    const origLoad = loader.load.bind(loader);
    loader.load = ((url, onLoad, onProgress, onError) => {
      ensureDraco();
      return origLoad(url, onLoad, onProgress, onError);
    }) as GLTFLoader['load'];

    const origParse = loader.parse.bind(loader);
    loader.parse = ((data, path, onLoad, onError) => {
      ensureDraco();
      return origParse(data, path, onLoad, onError);
    }) as GLTFLoader['parse'];
  }

  return {
    loader,
    dispose: () => {
      if (draco) {
        draco.dispose();
        draco = null;
      }
    },
  };
}


let cachedKnurlTex: THREE.CanvasTexture | null = null;
let cachedRackTex: THREE.CanvasTexture | null = null;

function isSharedStudioTexture(tex: THREE.Texture): boolean {
  return tex === cachedBumpTex || tex === cachedKnurlTex || tex === cachedRackTex;
}

/**
 * Disposes shared module-level procedural studio textures (e.g. on WebGL context loss recovery).
 */
export function disposeSharedStudioTextures(): void {
  if (cachedBumpTex) {
    cachedBumpTex.dispose();
    cachedBumpTex = null;
  }
  if (cachedKnurlTex) {
    cachedKnurlTex.dispose();
    cachedKnurlTex = null;
  }
  if (cachedRackTex) {
    cachedRackTex.dispose();
    cachedRackTex = null;
  }
}

/**
 * Clamps frame delta-time in seconds, guarding against negative values, NaN/Infinity,
 * and tab-switch / background resume spikes.
 */
export function clampDelta(rawDt: number, maxDt = 0.05): number {
  if (!Number.isFinite(rawDt) || rawDt <= 0) return 0;
  if (!Number.isFinite(maxDt) || maxDt <= 0) return rawDt;
  return rawDt > maxDt ? maxDt : rawDt;
}

/**
 * Frame-rate-independent exponential damping factor `1 - exp(-lambda * dt)`.
 * Returns 0 when `lambda <= 0` or `dt <= 0`, and 1 when `lambda` is infinite (instant snap).
 */
export function dampAlpha(lambda: number, dt: number): number {
  if (Number.isNaN(lambda) || lambda <= 0) return 0;
  if (!Number.isFinite(lambda)) return 1;
  const safeDt = clampDelta(dt);
  if (safeDt <= 0) return 0;
  return 1 - Math.exp(-lambda * safeDt);
}

/**
 * Normalizes an angular delta in radians to the shortest signed arc `[-PI, +PI]`.
 */
export function normalizeAngleDelta(delta: number): number {
  if (!Number.isFinite(delta)) return 0;
  const twoPi = Math.PI * 2;
  let wrapped = (((delta + Math.PI) % twoPi) + twoPi) % twoPi - Math.PI;
  if (wrapped < -Math.PI) wrapped += twoPi;
  return wrapped;
}

/**
 * Exponentially damps `current` angle toward `target` along the shortest arc `[-PI, +PI]`.
 */
export function dampAngleShortest(
  current: number,
  target: number,
  lambda: number,
  dt: number
): number {
  const delta = normalizeAngleDelta(target - current);
  return current + delta * dampAlpha(lambda, dt);
}

/**
 * SSR/Node-safe check for `prefers-reduced-motion: reduce`.
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * SSR/Node-safe subscription to `prefers-reduced-motion: reduce` changes.
 */
export function subscribeReducedMotion(cb: (reduced: boolean) => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }
  const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
  const onChange = (ev: MediaQueryListEvent) => {
    cb(ev.matches);
  };
  if (typeof mql.addEventListener === 'function') {
    mql.addEventListener('change', onChange);
    return () => {
      mql.removeEventListener('change', onChange);
    };
  }
  if (typeof mql.addListener === 'function') {
    mql.addListener(onChange);
    return () => {
      mql.removeListener(onChange);
    };
  }
  return () => {};
}

const MATERIAL_TEXTURE_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'bumpMap',
  'emissiveMap',
  'aoMap',
  'alphaMap',
  'clearcoatMap',
  'clearcoatNormalMap',
  'clearcoatRoughnessMap',
  'specularColorMap',
  'specularIntensityMap',
] as const;

/**
 * Recursively disposes all BufferGeometries, Materials (including material arrays),
 * and non-shared Textures attached to an Object3D hierarchy.
 */
export function disposeObject3DResources(
  root: THREE.Object3D,
  excludeMaterials?: Set<THREE.Material>
): void {
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  const disposedTexs = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const renderable = obj as THREE.Object3D & {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };

    const geo = renderable.geometry;
    if (geo && !disposedGeos.has(geo)) {
      geo.dispose();
      disposedGeos.add(geo);
    }

    const rawMat = renderable.material;
    if (!rawMat) return;
    const mats = Array.isArray(rawMat) ? rawMat : [rawMat];
    for (let i = 0; i < mats.length; i++) {
      const mat = mats[i];
      if (!mat || disposedMats.has(mat) || excludeMaterials?.has(mat)) continue;
      const matRecord = mat as unknown as Record<string, unknown>;
      for (let k = 0; k < MATERIAL_TEXTURE_KEYS.length; k++) {
        const tex = matRecord[MATERIAL_TEXTURE_KEYS[k]];
        if (
          tex instanceof THREE.Texture &&
          !isSharedStudioTexture(tex) &&
          !disposedTexs.has(tex)
        ) {
          tex.dispose();
          disposedTexs.add(tex);
        }
      }
      mat.dispose();
      disposedMats.add(mat);
    }
  });
}

/**
 * Merges multiple BufferGeometries (indexed or non-indexed) sharing the same material
 * into a single indexed BufferGeometry to cut draw calls.
 * Optionally disposes all input geometries after merging.
 */
export function mergeBufferGeometries(
  geometries: THREE.BufferGeometry[],
  disposeInputs = false
): THREE.BufferGeometry {
  if (geometries.length === 0) {
    return new THREE.BufferGeometry();
  }

  let totalVerts = 0;
  let totalIndices = 0;
  const allHaveNormal = geometries.every((g) => Boolean(g.getAttribute('normal')));
  const allHaveUv = geometries.every((g) => Boolean(g.getAttribute('uv')));

  for (let i = 0; i < geometries.length; i++) {
    const g = geometries[i];
    const pos = g.getAttribute('position');
    if (!pos) continue;
    totalVerts += pos.count;
    const idx = g.getIndex();
    totalIndices += idx ? idx.count : pos.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = allHaveNormal ? new Float32Array(totalVerts * 3) : null;
  const uvs = allHaveUv ? new Float32Array(totalVerts * 2) : null;
  const indices =
    totalVerts > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices);

  let vertOffset = 0;
  let indexOffset = 0;

  for (let i = 0; i < geometries.length; i++) {
    const g = geometries[i];
    const pos = g.getAttribute('position');
    if (!pos) continue;
    const count = pos.count;

    for (let v = 0; v < count; v++) {
      const dst = (vertOffset + v) * 3;
      positions[dst] = pos.getX(v);
      positions[dst + 1] = pos.getY(v);
      positions[dst + 2] = pos.getZ(v);
    }

    if (normals) {
      const norm = g.getAttribute('normal');
      if (norm) {
        for (let v = 0; v < count; v++) {
          const dst = (vertOffset + v) * 3;
          normals[dst] = norm.getX(v);
          normals[dst + 1] = norm.getY(v);
          normals[dst + 2] = norm.getZ(v);
        }
      }
    }

    if (uvs) {
      const uv = g.getAttribute('uv');
      if (uv) {
        for (let v = 0; v < count; v++) {
          const dst = (vertOffset + v) * 2;
          uvs[dst] = uv.getX(v);
          uvs[dst + 1] = uv.getY(v);
        }
      }
    }

    const idx = g.getIndex();
    if (idx) {
      for (let k = 0; k < idx.count; k++) {
        indices[indexOffset + k] = idx.getX(k) + vertOffset;
      }
      indexOffset += idx.count;
    } else {
      for (let k = 0; k < count; k++) {
        indices[indexOffset + k] = vertOffset + k;
      }
      indexOffset += count;
    }

    vertOffset += count;
  }

  if (disposeInputs) {
    for (let i = 0; i < geometries.length; i++) {
      geometries[i].dispose();
    }
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  if (normals) {
    merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  }
  if (uvs) {
    merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  if (!normals) {
    merged.computeVertexNormals();
  }
  return merged;
}

/**
 * Procedural diamond-knurling bump texture for Olympic barbell shaft.
 */
export function getBarbellKnurlingTexture(): THREE.CanvasTexture {
  if (cachedKnurlTex) return cachedKnurlTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#d4d4d8';
    ctx.lineWidth = 1.2;
    const step = 8;
    for (let i = -size; i < size * 2; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i + size, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 2);
  cachedKnurlTex = tex;
  return tex;
}

/**
 * Procedural perforated steel upright texture for the power rack (pin holes + brushed graphite).
 */
export function getPowerRackUprightTexture(): THREE.CanvasTexture {
  if (cachedRackTex) return cachedRackTex;
  const w = 64;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#2a303b');
    grad.addColorStop(0.5, '#3b4352');
    grad.addColorStop(1, '#262b35');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle edge bevel highlights
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(0, 0, 2, h);
    ctx.fillRect(w - 2, 0, 2, h);

    // Laser-cut Westside pin holes along upright
    for (let y = 24; y < h - 24; y += 22) {
      ctx.beginPath();
      ctx.arc(w / 2, y, 5.2, 0, Math.PI * 2);
      ctx.fillStyle = '#0a0c10';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedRackTex = tex;
  return tex;
}
