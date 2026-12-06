import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MuscleGroupId } from '../types';
import { NativeiOSBridge } from '../engine/iosBridge';
import { CheckIcon } from './Icons';

interface MuscleLoad3DProps {
  todayLoad: Partial<Record<MuscleGroupId, number>>;
  weekLoad: Partial<Record<MuscleGroupId, number>>;
  hapticsEnabled: boolean;
}

type BodySide = 'front' | 'back';

interface MusclePillItem {
  id: string;
  label: string;
  muscles: MuscleGroupId[];
  bestAngle: number;
  side: BodySide;
  cameraY: number;
  cameraZ: number;
  anchor: [number, number, number];
}

const ALL_MUSCLE_IDS: MuscleGroupId[] = [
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

const FRONT_PILLS: MusclePillItem[] = [
  { id: 'shoulders', label: 'Плечи', muscles: ['front_delts', 'side_delts'], bestAngle: 0.42, side: 'front', cameraY: 0.46, cameraZ: 2.95, anchor: [0.26, 0.60, 0.04] },
  { id: 'chest', label: 'Грудь', muscles: ['chest'], bestAngle: 0.16, side: 'front', cameraY: 0.44, cameraZ: 2.95, anchor: [0.10, 0.54, 0.12] },
  { id: 'biceps', label: 'Бицепс', muscles: ['biceps'], bestAngle: -0.58, side: 'front', cameraY: 0.38, cameraZ: 3.05, anchor: [0.31, 0.44, 0.05] },
  { id: 'core', label: 'Пресс', muscles: ['core'], bestAngle: 0.0, side: 'front', cameraY: 0.24, cameraZ: 3.05, anchor: [0.0, 0.31, 0.11] },
  { id: 'quads', label: 'Ноги', muscles: ['quads'], bestAngle: 0.22, side: 'front', cameraY: -0.22, cameraZ: 3.15, anchor: [0.13, -0.20, 0.09] },
  { id: 'calves_f', label: 'Икры', muscles: ['calves'], bestAngle: 0.48, side: 'front', cameraY: -0.56, cameraZ: 3.10, anchor: [0.14, -0.62, -0.04] },
];

const BACK_PILLS: MusclePillItem[] = [
  { id: 'upper_back', label: 'Верх спины', muscles: ['upper_back', 'rear_delts'], bestAngle: Math.PI - 0.12, side: 'back', cameraY: 0.48, cameraZ: 2.95, anchor: [0.08, 0.62, -0.11] },
  { id: 'lats', label: 'Широчайшие', muscles: ['lats'], bestAngle: Math.PI + 0.32, side: 'back', cameraY: 0.38, cameraZ: 3.05, anchor: [0.16, 0.46, -0.10] },
  { id: 'triceps', label: 'Трицепс', muscles: ['triceps'], bestAngle: Math.PI - 0.65, side: 'back', cameraY: 0.38, cameraZ: 3.05, anchor: [0.31, 0.44, -0.07] },
  { id: 'lower_back', label: 'Поясница', muscles: ['lower_back'], bestAngle: Math.PI, side: 'back', cameraY: 0.22, cameraZ: 3.05, anchor: [0.0, 0.26, -0.10] },
  { id: 'glutes', label: 'Ягодицы', muscles: ['glutes'], bestAngle: Math.PI + 0.24, side: 'back', cameraY: 0.04, cameraZ: 3.05, anchor: [0.09, 0.05, -0.12] },
  { id: 'hamstrings', label: 'Задн. бедра', muscles: ['hamstrings'], bestAngle: Math.PI - 0.22, side: 'back', cameraY: -0.24, cameraZ: 3.15, anchor: [0.12, -0.22, -0.09] },
  { id: 'calves_b', label: 'Икры', muscles: ['calves'], bestAngle: Math.PI + 0.18, side: 'back', cameraY: -0.56, cameraZ: 3.10, anchor: [0.14, -0.62, -0.08] },
];

const ALL_PILLS: MusclePillItem[] = [...FRONT_PILLS, ...BACK_PILLS];

interface DecodedSculpture {
  positions: Float32Array;
  normals: Float32Array;
  muscles: Uint8Array;
  ao: Float32Array;
  indices: Uint16Array;
  numVerts: number;
}

// Module-level cache so tab switches never re-fetch or re-decode the sculpture
let cachedSculpturePromise: Promise<DecodedSculpture> | null = null;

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

function loadAthleteSculpture(): Promise<DecodedSculpture> {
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

function getGroupLoad(
  load: Partial<Record<MuscleGroupId, number>>,
  muscles: MuscleGroupId[]
): number {
  let max = 0;
  for (const m of muscles) {
    const v = load[m] || 0;
    if (v > max) max = v;
  }
  return Math.max(0, Math.min(100, Math.round(max)));
}

function getRecoveryVerdict(pct: number): { label: string; hint: string; colorClass: string } {
  if (pct >= 75) {
    return { label: 'Пик нагрузки', hint: 'Отдых ~48–72 ч', colorClass: 'text-[#d4ff4d]' };
  }
  if (pct >= 35) {
    return { label: 'Рабочая нагрузка', hint: 'Отдых ~24–48 ч', colorClass: 'text-[#b7eb44]' };
  }
  if (pct > 0) {
    return { label: 'Лёгкий стимул', hint: 'Готова к работе', colorClass: 'text-emerald-400' };
  }
  return { label: 'Свежие мышцы', hint: 'Полностью восстановлены', colorClass: 'text-slate-400' };
}

export const MuscleLoad3D: React.FC<MuscleLoad3DProps> = React.memo(({
  todayLoad,
  weekLoad,
  hapticsEnabled,
}) => {
  const [period, setPeriod] = useState<'week' | 'today'>(() =>
    Object.keys(todayLoad).length > 0 ? 'today' : 'week'
  );
  const [side, setSide] = useState<BodySide>('front');
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [isAutoSpin, setIsAutoSpin] = useState<boolean>(true);
  const [renderMode, setRenderMode] = useState<'titanium' | 'bioscan' | 'wireframe'>('titanium');
  const renderModeRef = useRef<'titanium' | 'bioscan' | 'wireframe'>('titanium');

  useEffect(() => {
    renderModeRef.current = renderMode;
  }, [renderMode]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'webgl-error' | 'model-error'>('loading');
  const [retryTick, setRetryTick] = useState<number>(0);

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const calloutElRef = useRef<HTMLDivElement | null>(null);
  const targetAngleRef = useRef<number>(0.24);
  const targetCamYRef = useRef<number>(0.03);
  const targetCamZRef = useRef<number>(4.35);
  const currentCamYRef = useRef<number>(0.03);
  const currentCamZRef = useRef<number>(4.35);
  const focusedAnchorRef = useRef<[number, number, number] | null>(null);
  const currentAngleRef = useRef<number>(0.24);
  const targetPitchRef = useRef<number>(0.03);
  const currentPitchRef = useRef<number>(0.03);
  const isDraggingRef = useRef<boolean>(false);
  const autoSpinRef = useRef<boolean>(true);
  const activeLoadRef = useRef<Partial<Record<MuscleGroupId, number>>>(todayLoad);
  const focusedIndicesRef = useRef<Set<number>>(new Set());
  const hapticsRef = useRef<boolean>(hapticsEnabled);
  const dirtyColorsRef = useRef<boolean>(true);

  hapticsRef.current = hapticsEnabled;

  const activeLoad = period === 'today' ? todayLoad : weekLoad;
  activeLoadRef.current = activeLoad;

  const pills = side === 'front' ? FRONT_PILLS : BACK_PILLS;

  const pillMetrics = useMemo(
    () =>
      pills.map((item) => ({
        ...item,
        pct: getGroupLoad(activeLoad, item.muscles),
      })),
    [pills, activeLoad]
  );

  const focusedItem = useMemo(
    () => ALL_PILLS.find((p) => p.id === focusedId) || null,
    [focusedId]
  );

  useEffect(() => {
    const idxSet = new Set<number>();
    if (focusedItem) {
      for (const m of focusedItem.muscles) {
        const idx = ALL_MUSCLE_IDS.indexOf(m);
        if (idx >= 0) idxSet.add(idx);
      }
    }
    focusedIndicesRef.current = idxSet;
    if (focusedItem) {
      targetCamYRef.current = focusedItem.cameraY;
      targetCamZRef.current = focusedItem.cameraZ;
      focusedAnchorRef.current = focusedItem.anchor;
    } else {
      targetCamYRef.current = 0.03;
      targetCamZRef.current = 4.35;
      focusedAnchorRef.current = null;
    }
    dirtyColorsRef.current = true;
  }, [focusedItem]);

  useEffect(() => {
    dirtyColorsRef.current = true;
  }, [activeLoad]);

  const handleSelectPill = (item: MusclePillItem) => {
    NativeiOSBridge.haptic('light', hapticsEnabled);
    autoSpinRef.current = false;
    setFocusedId((prev) => {
      if (prev === item.id) return null;
      targetAngleRef.current = item.bestAngle;
      return item.id;
    });
  };

  const handleSwitchSide = (nextSide: BodySide) => {
    NativeiOSBridge.haptic('light', hapticsEnabled);
    setSide(nextSide);
    setFocusedId(null);
    autoSpinRef.current = false;
    targetAngleRef.current = nextSide === 'front' ? 0.18 : Math.PI + 0.18;
  };

  // ================= UNIFIED REALISTIC 3D HUMAN SCULPTURE ENGINE =================
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    let cancelled = false;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setStatus('webgl-error');
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'pan-y';
    host.replaceChildren();
    host.appendChild(renderer.domElement);
    let contextLost = false;
    const onWebglContextLost = (ev: Event) => {
      ev.preventDefault();
      contextLost = true;
    };
    const onWebglContextRestored = () => {
      contextLost = false;
    };
    renderer.domElement.addEventListener('webglcontextlost', onWebglContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onWebglContextRestored, false);


    const scene = new THREE.Scene();
    const pmremGen = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGen.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    const width = Math.max(host.clientWidth, 180);
    const height = Math.max(host.clientHeight, 300);
    renderer.setSize(width, height, false);

    const camera = new THREE.PerspectiveCamera(31, width / height, 0.1, 30);
    camera.position.set(0, 0.03, 4.35);
    camera.lookAt(0, -0.02, 0);

    // Museum-grade 3-point + anatomical rim lighting
    const hemi = new THREE.HemisphereLight(0xe4ecfa, 0x10131a, 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.05);
    keyLight.position.set(2.5, 3.8, 3.6);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x95b2d4, 0.78);
    fillLight.position.set(-2.9, 1.5, 2.4);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xc8f550, 1.15);
    rimLight.position.set(-1.8, 2.4, -3.4);
    scene.add(rimLight);

    const backFill = new THREE.DirectionalLight(0xa3b3c9, 0.85);
    backFill.position.set(2.2, 1.2, -3.0);
    scene.add(backFill);

    const athleteGroup = new THREE.Group();
    scene.add(athleteGroup);

    // Dual concentric calibrated studio turntable pedestal under feet
    const ringGeo = new THREE.RingGeometry(0.42, 0.44, 72);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xc8f550,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
    });
    const floorRing = new THREE.Mesh(ringGeo, ringMat);
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = -0.995;
    athleteGroup.add(floorRing);

    const outerRingGeo = new THREE.RingGeometry(0.54, 0.552, 72);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
    });
    const outerFloorRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerFloorRing.rotation.x = -Math.PI / 2;
    outerFloorRing.position.y = -0.996;
    athleteGroup.add(outerFloorRing);

    const discGeo = new THREE.CircleGeometry(0.42, 48);
    const discMat = new THREE.MeshBasicMaterial({
      color: 0x07090d,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
    });
    const floorDisc = new THREE.Mesh(discGeo, discMat);
    floorDisc.rotation.x = -Math.PI / 2;
    floorDisc.position.y = -1.0;
    athleteGroup.add(floorDisc);

    let bodyGeo: THREE.BufferGeometry | null = null;
    let bodyMat: THREE.MeshPhysicalMaterial | null = null;
    const shaderUniforms = { uTime: { value: 0 }, uMode: { value: 0 } };
    let bodyMesh: THREE.Mesh | null = null;
    let muscleData: Uint8Array | null = null;
    let aoData: Float32Array | null = null;
    let colorAttr: THREE.BufferAttribute | null = null;
    let glowAttr: THREE.BufferAttribute | null = null;

    // Skin base color (matte dark obsidian-graphite sculpture) & active lime glow
    const baseR = 0.16, baseG = 0.18, baseB = 0.22;
    const limeR = 0.78, limeG = 0.98, limeB = 0.22;
    const focusR = 0.90, focusG = 1.00, focusB = 0.46;

    const updateVertexHeatmap = (pulseFactor: number) => {
      if (!muscleData || !colorAttr || !glowAttr) return;
      const loads = activeLoadRef.current;
      const focusedSet = focusedIndicesRef.current;

      const muscleIntensity = new Float32Array(14);
      const muscleFocused = new Uint8Array(14);
      for (let m = 0; m < 14; m++) {
        muscleIntensity[m] = Math.max(0, Math.min(1, (loads[ALL_MUSCLE_IDS[m]] || 0) / 100));
        muscleFocused[m] = focusedSet.has(m) ? 1 : 0;
      }

      const colors = colorAttr.array as Float32Array;
      const glows = glowAttr.array as Float32Array;
      const n = glows.length;

      for (let i = 0; i < n; i++) {
        const off = i * 4;
        const m1 = muscleData[off];
        const w1 = muscleData[off + 1] / 255;
        const m2 = muscleData[off + 2];
        const w2 = muscleData[off + 3] / 255;

        let heat = 0;
        let foc = 0;

        if (m1 < 14) {
          heat += muscleIntensity[m1] * w1;
          if (muscleFocused[m1]) foc = Math.max(foc, w1);
        }
        if (m2 < 14) {
          heat += muscleIntensity[m2] * w2 * 0.75;
          if (muscleFocused[m2]) foc = Math.max(foc, w2 * 0.75);
        }

        if (heat > 1) heat = 1;
        // Smooth organic falloff on the skin
        const smoothHeat = heat * heat * (3 - 2 * heat);
        const smoothFoc = foc * foc * (3 - 2 * foc);

        const shade = aoData ? aoData[i] : 1.0;
        const bR = baseR * shade;
        const bG = baseG * shade;
        const bB = baseB * shade;
        const cOff = i * 3;
        if (smoothFoc > 0.01) {
          const mix = Math.min(1, smoothFoc * 0.95);
          const aoMix = 0.72 + 0.28 * shade;
          colors[cOff] = (bR + (focusR * aoMix - bR) * mix);
          colors[cOff + 1] = (bG + (focusG * aoMix - bG) * mix);
          colors[cOff + 2] = (bB + (focusB * aoMix - bB) * mix);
          glows[i] = smoothFoc * (0.42 + pulseFactor * 0.34);
        } else if (smoothHeat > 0.01) {
          const mix = Math.min(1, smoothHeat * 0.92);
          const aoMix = 0.74 + 0.26 * shade;
          colors[cOff] = (bR + (limeR * aoMix - bR) * mix);
          colors[cOff + 1] = (bG + (limeG * aoMix - bG) * mix);
          colors[cOff + 2] = (bB + (limeB * aoMix - bB) * mix);
          glows[i] = smoothHeat * 0.45;
        } else {
          colors[cOff] = bR;
          colors[cOff + 1] = bG;
          colors[cOff + 2] = bB;
          glows[i] = 0;
        }
      }

      colorAttr.needsUpdate = true;
      glowAttr.needsUpdate = true;
    };

    loadAthleteSculpture()
      .then((sc) => {
        if (cancelled) return;
        muscleData = sc.muscles;
        aoData = sc.ao;

        bodyGeo = new THREE.BufferGeometry();
        bodyGeo.setAttribute('position', new THREE.BufferAttribute(sc.positions, 3));
        bodyGeo.setAttribute('normal', new THREE.BufferAttribute(sc.normals, 3));
        bodyGeo.setIndex(new THREE.BufferAttribute(sc.indices, 1));

        const colors = new Float32Array(sc.numVerts * 3);
        const glows = new Float32Array(sc.numVerts);
        colorAttr = new THREE.BufferAttribute(colors, 3);
        glowAttr = new THREE.BufferAttribute(glows, 1);
        bodyGeo.setAttribute('color', colorAttr);
        bodyGeo.setAttribute('aGlow', glowAttr);

        bodyMat = new THREE.MeshPhysicalMaterial({
          vertexColors: true,
          roughness: 0.34,
          metalness: 0.38,
          clearcoat: 0.52,
          clearcoatRoughness: 0.24,
        });

        // Custom Titanium / Bioscan / Wireframe Studio Shader Patch
        bodyMat.onBeforeCompile = (shader) => {
          shader.uniforms.uTime = shaderUniforms.uTime;
          shader.uniforms.uMode = shaderUniforms.uMode;
          shader.vertexShader = shader.vertexShader
            .replace(
              '#include <common>',
              '#include <common>\nattribute float aGlow;\nvarying float vGlow;\nvarying float vLocalY;\nuniform float uTime;'
            )
            .replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>
              vGlow = aGlow;
              vLocalY = position.y;
              float chestMask = smoothstep(0.18, 0.44, position.y) * (1.0 - smoothstep(0.56, 0.78, position.y));
              float breath = sin(uTime * 1.85) * 0.0042 * chestMask;
              transformed.xz *= (1.0 + breath);`
            );
          shader.fragmentShader = shader.fragmentShader
            .replace(
              '#include <common>',
              '#include <common>\nvarying float vGlow;\nvarying float vLocalY;\nuniform float uTime;\nuniform float uMode;'
            )
            .replace(
              '#include <emissivemap_fragment>',
              `#include <emissivemap_fragment>
              vec3 nDir = normalize(vNormal);
              vec3 vDir = normalize(vViewPosition);
              float fresnel = pow(1.0 - clamp(abs(dot(nDir, vDir)), 0.0, 1.0), 2.8);
              // Titanium studio rim contour
              totalEmissiveRadiance += vec3(0.86, 0.90, 0.98) * fresnel * (uMode > 0.5 ? 0.34 : 0.16);
              // Active muscle subcutaneous glow
              totalEmissiveRadiance += vec3(0.78, 0.97, 0.30) * vGlow * (uMode > 0.5 ? 1.38 : 1.05);
              // Bioscan animated laser sweep
              if (uMode > 0.5 && uMode < 1.5) {
                float scanY = sin(uTime * 1.35) * 0.88;
                float band = exp(-pow((vLocalY - scanY) * 14.0, 2.0));
                totalEmissiveRadiance += vec3(0.78, 0.97, 0.30) * band * 0.65;
              }`
            );
        };

        bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
        athleteGroup.add(bodyMesh);
        updateVertexHeatmap(0.5);
        dirtyColorsRef.current = false;
        setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setStatus('model-error');
      });

    // ================= POINTER ORBIT + DIRECT SKIN RAYCAST =================
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let lastX = 0;
    let lastY = 0;
    let movedDist = 0;

    const onPointerDown = (e: PointerEvent) => {
      isDraggingRef.current = true;
      autoSpinRef.current = false;
      downX = e.clientX;
      downY = e.clientY;
      lastX = e.clientX;
      lastY = e.clientY;
      movedDist = 0;
      renderer.domElement.setPointerCapture?.(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isDraggingRef.current) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      movedDist += Math.abs(dx) + Math.abs(dy);
      targetAngleRef.current += dx * 0.011;
      targetPitchRef.current = Math.max(-0.2, Math.min(0.26, targetPitchRef.current + dy * 0.004));
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isDraggingRef.current) return;
      isDraggingRef.current = false;
      renderer.domElement.releasePointerCapture?.(e.pointerId);

      const norm = ((targetAngleRef.current % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const facingBack = norm > Math.PI * 0.5 && norm < Math.PI * 1.5;
      setSide(facingBack ? 'back' : 'front');

      if (movedDist < 8 && bodyMesh && muscleData) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNdc.x = ((downX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((downY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObject(bodyMesh, false);
        if (hits.length > 0 && hits[0].face) {
          const vIdx = hits[0].face.a;
          const mIdx = muscleData[vIdx * 4];
          if (mIdx < 14) {
            const hitMuscle = ALL_MUSCLE_IDS[mIdx];
            const matchedPill =
              ALL_PILLS.find((p) => p.side === (facingBack ? 'back' : 'front') && p.muscles.includes(hitMuscle)) ||
              ALL_PILLS.find((p) => p.muscles.includes(hitMuscle));
            if (matchedPill) {
              NativeiOSBridge.haptic('light', hapticsRef.current);
              setSide(matchedPill.side);
              setFocusedId((prev) => (prev === matchedPill.id ? null : matchedPill.id));
            }
          }
        }
      }
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('pointerdown', onPointerDown);
    domEl.addEventListener('pointermove', onPointerMove);
    domEl.addEventListener('pointerup', onPointerUp);
    domEl.addEventListener('pointercancel', onPointerUp);

    const resizeObs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(Math.round(entry.contentRect.width), 160);
        const h = Math.max(Math.round(entry.contentRect.height), 280);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    });
    resizeObs.observe(host);

    let isVisible = true;
    const interObs = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    interObs.observe(host);

    let frameId = 0;
    const clock = new THREE.Clock();
    const projVec = new THREE.Vector3();

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      if (!isVisible || document.hidden) return;

      const t = clock.getElapsedTime();
      shaderUniforms.uTime.value = t;
      const mode = renderModeRef.current;
      shaderUniforms.uMode.value = mode === 'titanium' ? 0 : mode === 'bioscan' ? 1 : 2;
      if (bodyMat) {
        const wantWire = mode === 'wireframe';
        if (bodyMat.wireframe !== wantWire) {
          bodyMat.wireframe = wantWire;
          bodyMat.needsUpdate = true;
        }
        bodyMat.metalness = mode === 'titanium' ? 0.42 : mode === 'bioscan' ? 0.18 : 0.25;
        bodyMat.roughness = mode === 'titanium' ? 0.32 : mode === 'bioscan' ? 0.46 : 0.35;
      }

      if (autoSpinRef.current && !isDraggingRef.current) {
        targetAngleRef.current += 0.0036;
      }

      currentAngleRef.current += (targetAngleRef.current - currentAngleRef.current) * 0.11;
      currentPitchRef.current += (targetPitchRef.current - currentPitchRef.current) * 0.11;

      // Subtle living-metal scroll parallax tilt (±3.5°) when not dragging
      let scrollTiltX = 0;
      if (!isDraggingRef.current && host) {
        const rect = host.getBoundingClientRect();
        const vh = window.innerHeight || 800;
        const centerOffset = ((rect.top + rect.height * 0.5) / vh - 0.5) * 2;
        scrollTiltX = Math.max(-0.06, Math.min(0.06, centerOffset * 0.055));
      }

      athleteGroup.rotation.y = currentAngleRef.current;
      athleteGroup.rotation.x = currentPitchRef.current + scrollTiltX;

      // Smooth cinematic camera framing onto focused muscle group
      currentCamYRef.current += (targetCamYRef.current - currentCamYRef.current) * 0.09;
      currentCamZRef.current += (targetCamZRef.current - currentCamZRef.current) * 0.09;
      camera.position.y = currentCamYRef.current;
      camera.position.z = currentCamZRef.current;
      camera.lookAt(0, currentCamYRef.current * 0.88 - 0.02, 0);

      // Update skin heatmap only when dirty or when a muscle is focused (for smooth pulse)
      if (dirtyColorsRef.current || focusedIndicesRef.current.size > 0) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 4.0);
        updateVertexHeatmap(pulse);
        dirtyColorsRef.current = false;
      }

      if (!contextLost && !document.hidden) renderer.render(scene, camera);

      // Project 3D muscle anchor to 2D HUD callout without React re-renders
      const calloutEl = calloutElRef.current;
      const anchor = focusedAnchorRef.current;
      if (calloutEl) {
        if (anchor && host.clientWidth > 0 && host.clientHeight > 0) {
          projVec.set(anchor[0], anchor[1], anchor[2]);
          athleteGroup.updateMatrixWorld();
          projVec.applyMatrix4(athleteGroup.matrixWorld);
          projVec.project(camera);
          const sx = (projVec.x * 0.5 + 0.5) * host.clientWidth;
          const sy = (-projVec.y * 0.5 + 0.5) * host.clientHeight;
          const clampedX = Math.max(16, Math.min(host.clientWidth - 16, sx));
          const clampedY = Math.max(24, Math.min(host.clientHeight - 28, sy));
          calloutEl.style.opacity = '1';
          calloutEl.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0)`;
        } else {
          calloutEl.style.opacity = '0';
        }
      }
    };

    frameId = requestAnimationFrame(animate);

    return () => {
      cancelled = true;
      cancelAnimationFrame(frameId);
      interObs.disconnect();
      resizeObs.disconnect();
      domEl.removeEventListener('pointerdown', onPointerDown);
      domEl.removeEventListener('pointermove', onPointerMove);
      domEl.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('pointercancel', onPointerUp);
      ringGeo.dispose();
      ringMat.dispose();
      outerRingGeo.dispose();
      outerRingMat.dispose();
      discGeo.dispose();
      discMat.dispose();
      bodyGeo?.dispose();
      bodyMat?.dispose();
      envRT.dispose();
      pmremGen.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onWebglContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onWebglContextRestored);
      renderer.dispose();
    };
  }, [retryTick]);

  const totalActiveGroups = pillMetrics.filter((p) => p.pct > 0).length;
  const focusedPct = focusedItem ? getGroupLoad(activeLoad, focusedItem.muscles) : 0;
  const focusedVerdict = getRecoveryVerdict(focusedPct);

  return (
    <div className="slate-card rounded-[24px] p-4 sm:p-5 space-y-4">
      {/* Header Row */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-[16px] font-semibold tracking-[-0.02em] luma-title">
            3D карта нагрузки мышц
          </h3>
          <p className="text-xs luma-muted mt-0.5">
            {totalActiveGroups > 0
              ? `Активно зон: ${totalActiveGroups} · Крути 360° или жми на тело`
              : 'Крути 360° · Выполни подход для теплокарты'}
          </p>
        </div>

        {/* Today / 7 Days Toggle */}
        <div className="flex items-center gap-0.5 p-0.5 rounded-full luma-surface-pill shrink-0">
          {(
            [
              { id: 'today', label: 'Сегодня' },
              { id: 'week', label: '7 дней' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('light', hapticsEnabled);
                setPeriod(tab.id);
              }}
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-all ${
                period === tab.id ? 'luma-primary-btn font-semibold' : 'luma-muted'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Front / Back 3D Camera Switcher */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl slate-well">
        {(
          [
            { id: 'front', label: 'Спереди' },
            { id: 'back', label: 'Спина' },
          ] as const
        ).map((s) => {
          const active = side === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => handleSwitchSide(s.id)}
              className={`py-2 rounded-xl text-xs font-semibold transition-all active:scale-[0.98] ${
                active ? 'luma-primary-btn shadow-sm' : 'luma-muted hover:opacity-100'
              }`}
            >
              {s.label}
            </button>
          );
        })}
      </div>

      {/* Split 2-Column Interactive Stage */}
      <div className="grid grid-cols-[minmax(130px,43%)_1fr] gap-3 items-center">
        {/* Left: Sleek Outlined Muscle Group Pills */}
        <div className="space-y-2">
          {pillMetrics.map((item) => {
            const isLoaded = item.pct > 0;
            const isFocused = focusedId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectPill(item)}
                className={`w-full px-3 py-2 rounded-full border flex items-center justify-between gap-1.5 text-left transition-all active:scale-[0.97] ${
                  isFocused
                    ? 'border-[#c8f550] bg-[#c8f550]/15'
                    : isLoaded
                    ? 'border-[#c8f550]/55 bg-[#c8f550]/[0.06]'
                    : 'border-white/[0.1] bg-white/[0.02] hover:bg-white/[0.05]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      isFocused || isLoaded
                        ? 'bg-[#c8f550] text-[#0f1115]'
                        : 'border border-white/25 text-white/35'
                    }`}
                  >
                    <CheckIcon className="w-2.5 h-2.5" />
                  </span>
                  <span
                    className={`text-xs font-medium truncate ${
                      isFocused || isLoaded ? 'luma-title font-semibold' : 'luma-muted'
                    }`}
                  >
                    {item.label}
                  </span>
                </div>

                <span
                  className={`font-mono tabular text-[11px] shrink-0 ${
                    isFocused || isLoaded ? 'text-[#c8f550] font-semibold' : 'luma-muted opacity-55'
                  }`}
                >
                  {item.pct}%
                </span>
              </button>
            );
          })}
        </div>

        {/* Right: Unified Seamless 3D Human Sculpture */}
        <div className="ic-studio-stage relative h-[330px] sm:h-[360px] rounded-2xl overflow-hidden">
          <div
            ref={canvasHostRef}
            className="w-full h-full cursor-grab active:cursor-grabbing select-none"
          />

          {status === 'loading' && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2.5 p-6">
              <div className="ic-skeleton w-10 h-10 rounded-full" />
              <div className="ic-skeleton w-24 h-24 rounded-2xl" />
              <div className="flex gap-2">
                <div className="ic-skeleton w-9 h-28 rounded-xl" />
                <div className="ic-skeleton w-9 h-28 rounded-xl" />
              </div>
            </div>
          )}

          {status === 'webgl-error' && (
            <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-xs luma-muted">
              WebGL 3D отключён в настройках Safari
            </div>
          )}

          {status === 'model-error' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 p-4 text-center">
              <span className="text-xs luma-muted">Не удалось загрузить 3D-модель</span>
              <button
                type="button"
                onClick={() => {
                  cachedSculpturePromise = null;
                  setStatus('loading');
                  setRetryTick((t) => t + 1);
                }}
                className="luma-surface-pill px-3.5 py-1.5 rounded-full text-xs font-medium luma-title active:scale-95 transition-transform"
              >
                Повторить
              </button>
            </div>
          )}

          {/* 3D-Projected Floating HUD Callout */}
          <div
            ref={calloutElRef}
            style={{ opacity: 0, transition: 'opacity 0.22s ease' }}
            className="pointer-events-none absolute top-0 left-0 z-20 will-change-transform"
          >
            {focusedItem && (
              <div className="-translate-x-1/2 -translate-y-full pb-2 flex flex-col items-center">
                <div className="px-2.5 py-1 rounded-full bg-[#0b0d11]/90 border border-[#c8f550]/50 shadow-lg flex items-center gap-1.5 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#c8f550]" />
                  <span className="text-[11px] font-semibold text-white">{focusedItem.label}</span>
                  <span className="font-mono tabular text-[11px] font-bold text-[#c8f550]">
                    {focusedPct}%
                  </span>
                </div>
                <div className="w-[1px] h-3 bg-gradient-to-b from-[#c8f550]/80 to-transparent" />
                <div className="w-2 h-2 rounded-full bg-[#c8f550] shadow-[0_0_8px_#c8f550]" />
              </div>
            )}
          </div>

          <div className="pointer-events-none absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/12 text-[10px] font-mono tabular text-white/75 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#c8f550]/80" />
            <span>{focusedItem ? `FOCUS · ${focusedItem.label}` : 'STUDIO · 360°'}</span>
          </div>

          <div className="absolute bottom-2.5 left-2.5 z-20 flex items-center gap-0.5 bg-black/55 backdrop-blur-md border border-white/10 rounded-full p-0.5">
            {(
              [
                { id: 'titanium', label: 'Титан' },
                { id: 'bioscan', label: 'Скан' },
                { id: 'wireframe', label: 'Сетка' },
              ] as const
            ).map((rm) => (
              <button
                key={rm.id}
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', hapticsEnabled);
                  setRenderMode(rm.id);
                }}
                className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold transition-colors active:scale-95 ${
                  renderMode === rm.id ? 'bg-white text-[#0b0d11]' : 'text-white/60 hover:text-white'
                }`}
              >
                {rm.label}
              </button>
            ))}
          </div>

          <div className="absolute bottom-2.5 right-2.5 z-20 flex items-center gap-1 bg-black/55 backdrop-blur-md border border-white/10 rounded-full p-0.5">
            {focusedItem && (
              <button
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', hapticsEnabled);
                  setFocusedId(null);
                }}
                className="px-2 py-0.5 rounded-full text-[10px] font-mono font-medium text-white/75 hover:text-white transition-colors active:scale-95"
              >
                Сброс
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('light', hapticsEnabled);
                const next = !isAutoSpin;
                setIsAutoSpin(next);
                autoSpinRef.current = next;
                if (next) setFocusedId(null);
              }}
              className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold transition-colors active:scale-95 ${
                isAutoSpin ? 'bg-[#c8f550] text-[#0b0d11]' : 'text-white/60 hover:text-white'
              }`}
              title="Автовращение 360°"
            >
              360°
            </button>
          </div>

          <div className="pointer-events-none absolute bottom-2.5 left-2.5 flex items-center gap-2.5 px-2.5 py-1 rounded-full bg-black/45 border border-white/10 text-[10px] text-white/70">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#353c49] border border-white/20" />
              Свежие
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#c8f550]" />
              Пик
            </span>
          </div>
        </div>
      </div>

      {/* Focused Muscle Recovery Insight Bar */}
      {focusedItem && (
        <div className="animate-cascade rounded-2xl slate-well px-3.5 py-2.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold luma-title">{focusedItem.label}</span>
              <span className={`text-[11px] font-medium ${focusedVerdict.colorClass}`}>
                · {focusedVerdict.label}
              </span>
            </div>
            <div className="text-[11px] luma-muted mt-0.5">{focusedVerdict.hint}</div>
          </div>
          <div className="font-mono tabular text-base font-bold text-[#c8f550] shrink-0">
            {focusedPct}%
          </div>
        </div>
      )}
    </div>
  );
});
