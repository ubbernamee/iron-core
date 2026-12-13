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

/**
 * Returns a GLTFLoader pre-configured with DRACOLoader for compressed .glb meshes.
 */
export function createDracoGLTFLoader(): { loader: GLTFLoader; dispose: () => void } {
  const loader = new GLTFLoader();
  const draco = new DRACOLoader();
  draco.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/libs/draco/gltf/');
  loader.setDRACOLoader(draco);
  return {
    loader,
    dispose: () => {
      draco.dispose();
    },
  };
}


let cachedKnurlTex: THREE.CanvasTexture | null = null;
let cachedRackTex: THREE.CanvasTexture | null = null;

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
