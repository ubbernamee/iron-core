import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  clampDelta,
  createDarkStudioEnvironment,
  dampAlpha,
  dampAngleShortest,
  disposeObject3DResources,
  getMicroReliefBumpMap,
  normalizeAngleDelta,
  prefersReducedMotion,
  subscribeReducedMotion,
} from '../utils/studio3dEnv';
import {
  applyAthletePoseSmooth,
  AthleteGender,
  AthletePoseId,
  AthletePoseRig,
  attachGlbAthleteSkinWeights,
  GLB_APPAREL_COLOR_GLSL,
  GLB_APPAREL_COMMON_GLSL,
  GLB_APPAREL_EMISSIVE_GLSL,
} from '../utils/athleteAnatomy3D';
import { BodyMeasurementEntry, MuscleGroupId } from '../types';
import type { UserProfile } from '../utils/appHelpers';
import { NativeiOSBridge } from '../engine/iosBridge';
import { subscribeAppLifecycle } from '../utils/ios-lifecycle';
import { CheckIcon } from './Icons';
import {
  DecodedAthleticModel,
  loadAthleticModel,
  MUSCLE_SLOT_ORDER,
  resetAthleticModelCache,
  SCULPTURE_FLOOR_Y,
} from '../utils/athleteSculptureLoader';

const HEAT_POW_LUT = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const h = i / 255;
  const rawSmooth = h * h * (3 - 2 * h);
  HEAT_POW_LUT[i] = Math.pow(rawSmooth, 1.32);
}

interface MuscleLoad3DProps {
  todayLoad: Partial<Record<MuscleGroupId, number>>;
  weekLoad: Partial<Record<MuscleGroupId, number>>;
  hapticsEnabled: boolean;
  userProfile?: UserProfile;
  bodyWeightKg?: number;
  bodyMeasurements?: BodyMeasurementEntry[];
  onGenderChange?: (gender: AthleteGender) => void;
  winterMode?: boolean;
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

const ALL_MUSCLE_IDS: MuscleGroupId[] = MUSCLE_SLOT_ORDER;

const FRONT_PILLS: MusclePillItem[] = [
  { id: 'shoulders', label: 'Плечи', muscles: ['front_delts', 'side_delts'], bestAngle: 0.42, side: 'front', cameraY: 0.46, cameraZ: 2.95, anchor: [0.27, 0.56, 0.02] },
  { id: 'chest', label: 'Грудь', muscles: ['chest'], bestAngle: 0.16, side: 'front', cameraY: 0.42, cameraZ: 2.95, anchor: [0.10, 0.46, 0.14] },
  { id: 'biceps', label: 'Бицепс', muscles: ['biceps'], bestAngle: -0.58, side: 'front', cameraY: 0.36, cameraZ: 3.05, anchor: [0.31, 0.40, -0.02] },
  { id: 'core', label: 'Пресс', muscles: ['core'], bestAngle: 0.0, side: 'front', cameraY: 0.22, cameraZ: 3.05, anchor: [0.0, 0.24, 0.14] },
  { id: 'quads', label: 'Ноги', muscles: ['quads'], bestAngle: 0.22, side: 'front', cameraY: -0.26, cameraZ: 3.15, anchor: [0.14, -0.26, 0.09] },
  { id: 'calves_f', label: 'Икры', muscles: ['calves'], bestAngle: 0.48, side: 'front', cameraY: -0.58, cameraZ: 3.10, anchor: [0.16, -0.63, -0.02] },
];

const BACK_PILLS: MusclePillItem[] = [
  { id: 'upper_back', label: 'Верх спины', muscles: ['upper_back', 'rear_delts'], bestAngle: Math.PI - 0.12, side: 'back', cameraY: 0.46, cameraZ: 2.95, anchor: [0.08, 0.58, -0.16] },
  { id: 'lats', label: 'Широчайшие', muscles: ['lats'], bestAngle: Math.PI + 0.32, side: 'back', cameraY: 0.36, cameraZ: 3.05, anchor: [0.15, 0.40, -0.15] },
  { id: 'triceps', label: 'Трицепс', muscles: ['triceps'], bestAngle: Math.PI - 0.65, side: 'back', cameraY: 0.36, cameraZ: 3.05, anchor: [0.31, 0.38, -0.10] },
  { id: 'lower_back', label: 'Поясница', muscles: ['lower_back'], bestAngle: Math.PI, side: 'back', cameraY: 0.20, cameraZ: 3.05, anchor: [0.0, 0.22, -0.10] },
  { id: 'glutes', label: 'Ягодицы', muscles: ['glutes'], bestAngle: Math.PI + 0.24, side: 'back', cameraY: 0.02, cameraZ: 3.05, anchor: [0.09, 0.02, -0.15] },
  { id: 'hamstrings', label: 'Задн. бедра', muscles: ['hamstrings'], bestAngle: Math.PI - 0.22, side: 'back', cameraY: -0.26, cameraZ: 3.15, anchor: [0.13, -0.26, -0.11] },
  { id: 'calves_b', label: 'Икры', muscles: ['calves'], bestAngle: Math.PI + 0.18, side: 'back', cameraY: -0.58, cameraZ: 3.10, anchor: [0.16, -0.63, -0.13] },
];

const ALL_PILLS: MusclePillItem[] = [...FRONT_PILLS, ...BACK_PILLS];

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
    return { label: 'Пик нагрузки', hint: 'Отдых ~48–72 ч', colorClass: 'text-[var(--ic-status-danger-ink)]' };
  }
  if (pct >= 35) {
    return { label: 'Рабочая нагрузка', hint: 'Отдых ~24–48 ч', colorClass: 'text-[var(--ic-status-warn-ink)]' };
  }
  if (pct > 0) {
    return { label: 'Лёгкий стимул', hint: 'Готова к работе', colorClass: 'text-[var(--ic-status-done-ink)]' };
  }
  return { label: 'Свежие мышцы', hint: 'Полностью восстановлены', colorClass: 'luma-muted' };
}

export const MuscleLoad3D: React.FC<MuscleLoad3DProps> = React.memo(({
  todayLoad,
  weekLoad,
  hapticsEnabled,
  userProfile,
  bodyWeightKg,
  bodyMeasurements = [],
  onGenderChange,
  winterMode = false,
}) => {
  const [period, setPeriod] = useState<'week' | 'today'>(() =>
    Object.keys(todayLoad).length > 0 ? 'today' : 'week'
  );
  const [side, setSide] = useState<BodySide>('front');
  const [viewMode, setViewMode] = useState<'load' | 'recovery'>('load');
  const viewModeRef = useRef<'load' | 'recovery'>('load');
  useEffect(() => {
    viewModeRef.current = viewMode;
    dirtyColorsRef.current = true;
  }, [viewMode]);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [isAutoSpin, setIsAutoSpin] = useState<boolean>(() => !prefersReducedMotion());
  const [renderMode, setRenderMode] = useState<'titanium' | 'bioscan' | 'wireframe' | 'xray'>('titanium');
  const renderModeRef = useRef<'titanium' | 'bioscan' | 'wireframe' | 'xray'>('titanium');
  const [poseId, setPoseId] = useState<AthletePoseId>('stance');
  const poseIdRef = useRef<AthletePoseId>('stance');
  const poseChangedAtRef = useRef<number>(0);
  const cachedScrollTiltRef = useRef<number>(0);
  const currentScrollTiltRef = useRef<number>(0);
  const lastRectReadRef = useRef<number>(0);
  const winterModeRef = useRef<boolean>(winterMode);
  winterModeRef.current = winterMode;
  const reducedMotionRef = useRef<boolean>(prefersReducedMotion());
  const sortedMeasurements = useMemo(
    () => [...bodyMeasurements].sort((a, b) => a.date.localeCompare(b.date)),
    [bodyMeasurements]
  );
  const [timelineIdx, setTimelineIdx] = useState<number>(() => Math.max(0, bodyMeasurements.length - 1));
  useEffect(() => {
    setTimelineIdx(Math.max(0, sortedMeasurements.length - 1));
  }, [sortedMeasurements.length]);
  const activeMeasurement = sortedMeasurements[Math.min(timelineIdx, Math.max(0, sortedMeasurements.length - 1))] || null;

  const [localGender, setLocalGender] = useState<AthleteGender>(userProfile?.gender === 'female' ? 'female' : 'male');
  useEffect(() => {
    if (userProfile?.gender) {
      setLocalGender(userProfile.gender === 'female' ? 'female' : 'male');
    }
  }, [userProfile?.gender]);

  // Digital Twin scale ratios from profile & selected measurement (baseline 1.0 per gender GLB)
  const morphParams = useMemo(() => {
    const isFemale = localGender === 'female';
    const bw = bodyWeightKg || (isFemale ? 60 : 78);
    const baseBw = isFemale ? 60 : 78;
    const massScale = Math.max(0.88, Math.min(1.16, Math.pow(bw / baseBw, 0.32)));
    const chestScale = activeMeasurement?.chest
      ? Math.max(0.88, Math.min(1.18, activeMeasurement.chest / (isFemale ? 90 : 102)))
      : massScale;
    const waistScale = activeMeasurement?.waist
      ? Math.max(0.84, Math.min(1.20, activeMeasurement.waist / (isFemale ? 68 : 82)))
      : massScale;
    const shoulderScale = activeMeasurement?.shoulders
      ? Math.max(0.88, Math.min(1.18, activeMeasurement.shoulders / (isFemale ? 102 : 120)))
      : massScale;
    const thighScale = activeMeasurement?.thigh
      ? Math.max(0.88, Math.min(1.18, activeMeasurement.thigh / (isFemale ? 55 : 59)))
      : massScale;
    const armScale = activeMeasurement?.biceps
      ? Math.max(0.86, Math.min(1.20, activeMeasurement.biceps / (isFemale ? 29 : 37)))
      : massScale;
    return { chestScale, waistScale, shoulderScale, thighScale, armScale, isFemale, gender: localGender };
  }, [localGender, bodyWeightKg, activeMeasurement]);
  const morphParamsRef = useRef(morphParams);
  const dirtyMorphRef = useRef(true);
  useEffect(() => {
    morphParamsRef.current = morphParams;
    dirtyMorphRef.current = true;
    dirtyColorsRef.current = true;
  }, [morphParams]);

  useEffect(() => {
    renderModeRef.current = renderMode;
  }, [renderMode]);

  useEffect(() => {
    poseIdRef.current = poseId;
    poseChangedAtRef.current = performance.now();
  }, [poseId]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'webgl-error' | 'model-error'>('loading');
  const [retryTick, setRetryTick] = useState<number>(0);

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const calloutElRef = useRef<HTMLDivElement | null>(null);
  const targetAngleRef = useRef<number>(0.24);
  const targetCamYRef = useRef<number>(0.03);
  const targetCamZRef = useRef<number>(4.35);
  const currentCamYRef = useRef<number>(0.03);
  const currentCamZRef = useRef<number>(4.35);
  const currentLookYRef = useRef<number>(0.03 * 0.88 - 0.02);
  const focusedAnchorRef = useRef<[number, number, number] | null>(null);
  const currentAngleRef = useRef<number>(0.24);
  const targetPitchRef = useRef<number>(0.03);
  const currentPitchRef = useRef<number>(0.03);
  const isDraggingRef = useRef<boolean>(false);
  const autoSpinRef = useRef<boolean>(!prefersReducedMotion());
  const activeLoadRef = useRef<Partial<Record<MuscleGroupId, number>>>(todayLoad);
  const focusedIndicesRef = useRef<Set<number>>(new Set());
  const hapticsRef = useRef<boolean>(hapticsEnabled);
  const dirtyColorsRef = useRef<boolean>(true);
  const wakeRenderRef = useRef<(() => void) | null>(null);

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
    wakeRenderRef.current?.();
  }, [activeLoad, viewMode, renderMode, poseId, winterMode, morphParams, focusedItem]);

  const handleSelectPill = (item: MusclePillItem) => {
    NativeiOSBridge.haptic('light', hapticsEnabled);
    autoSpinRef.current = false;
    setIsAutoSpin(false);
    setFocusedId((prev) => {
      if (prev === item.id) return null;
      // Rotate along the shortest signed arc [-PI, +PI] instead of unwinding multiple turns
      targetAngleRef.current =
        currentAngleRef.current + normalizeAngleDelta(item.bestAngle - currentAngleRef.current);
      return item.id;
    });
    wakeRenderRef.current?.();
  };

  const handleSwitchSide = (nextSide: BodySide) => {
    NativeiOSBridge.haptic('light', hapticsEnabled);
    setSide(nextSide);
    setFocusedId(null);
    autoSpinRef.current = false;
    setIsAutoSpin(false);
    const desired = nextSide === 'front' ? 0.18 : Math.PI + 0.18;
    targetAngleRef.current =
      currentAngleRef.current + normalizeAngleDelta(desired - currentAngleRef.current);
    wakeRenderRef.current?.();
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

    const isMobileViewport = window.innerWidth < 768;
    const dpr = Math.min(window.devicePixelRatio || 1, isMobileViewport ? 1.25 : 2);
    renderer.setPixelRatio(dpr);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    let isLightStudio = document.documentElement.getAttribute('data-theme') === 'luma-light';
    renderer.toneMappingExposure = isLightStudio ? 1.12 : 1.02;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'pan-y';
    host.replaceChildren();
    host.appendChild(renderer.domElement);
    let contextLost = false;
    let needsRender = true;
    let startAnim = () => {};
    const onWebglContextLost = (ev: Event) => {
      ev.preventDefault();
      contextLost = true;
    };
    const onWebglContextRestored = () => {
      contextLost = false;
      needsRender = true;
      startAnim();
    };
    renderer.domElement.addEventListener('webglcontextlost', onWebglContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onWebglContextRestored, false);

    const scene = new THREE.Scene();
    const initAccent = getComputedStyle(document.documentElement).getPropertyValue('--ic-accent').trim();
    let envRT = createDarkStudioEnvironment(renderer, isLightStudio, initAccent);
    scene.environment = envRT.texture;
    let viewportW = Math.max(host.clientWidth, 180);
    let viewportH = Math.max(host.clientHeight, 300);
    renderer.setSize(viewportW, viewportH, false);

    const camera = new THREE.PerspectiveCamera(31, viewportW / viewportH, 0.1, 30);
    camera.position.set(0, 0.03, 4.35);
    camera.lookAt(0, currentLookYRef.current, 0);

    // Dark Graphite Studio 3-point + theme-aware anatomical rim lighting
    const themeRimColor = new THREE.Color(initAccent || (isLightStudio ? '#e54826' : '#ff6b9d'));
    const winterRimColor = new THREE.Color(0xcfe8ff);
    const ringWinterColor = new THREE.Color(isLightStudio ? 0x7aa6d1 : 0xcfe8ff);
    const outerNormalColor = new THREE.Color(isLightStudio ? 0x111214 : 0xffffff);
    const outerWinterColor = new THREE.Color(isLightStudio ? 0x6487ad : 0xcfe8ff);

    const hemi = new THREE.HemisphereLight(
      isLightStudio ? 0xffffff : 0xdbe6f6,
      isLightStudio ? 0xd4d4d0 : 0x0a0d14,
      isLightStudio ? 1.12 : 0.68
    );
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff9f2, isLightStudio ? 1.48 : 1.32);
    keyLight.position.set(2.4, 3.9, 3.4);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x7ea2cc, isLightStudio ? 0.62 : 0.54);
    fillLight.position.set(-2.9, 1.4, 2.2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(
      winterModeRef.current ? winterRimColor : themeRimColor,
      winterModeRef.current ? (isLightStudio ? 0.68 : 1.48) : (isLightStudio ? 0.55 : 1.42)
    );
    rimLight.position.set(-1.9, 2.5, -3.3);
    scene.add(rimLight);

    const backFill = new THREE.DirectionalLight(0x9cb4d4, isLightStudio ? 0.64 : 0.72);
    backFill.position.set(2.3, 1.3, -3.0);
    scene.add(backFill);

    const athleteGroup = new THREE.Group();
    scene.add(athleteGroup);

    // Lightweight 3D Winter Snow Particles around the studio podium
    const snowCount = 52;
    const snowPositions = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      snowPositions[i * 3] = (Math.random() - 0.5) * 2.4;
      snowPositions[i * 3 + 1] = -0.95 + Math.random() * 2.3;
      snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 2.0;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
    const snowMat = new THREE.PointsMaterial({
      color: isLightStudio ? 0x94b8db : 0xdbeafe,
      size: 0.017,
      transparent: true,
      opacity: winterModeRef.current ? (isLightStudio ? 0.28 : 0.42) : 0,
      depthWrite: false,
    });
    const snowPoints = new THREE.Points(snowGeo, snowMat);
    const shaderUniforms = {
      uTime: { value: 0 },
      uMode: { value: 0 },
      uWinter: { value: winterModeRef.current ? 1 : 0 },
      uReducedMotion: { value: reducedMotionRef.current ? 1 : 0 },
      uIsLight: { value: isLightStudio ? 1 : 0 },
      uGenderFemale: { value: morphParamsRef.current.isFemale ? 1 : 0 },
      uShowApparel: { value: 1 },
      uModelHeight: { value: 1.988 },
      uSwapAlpha: { value: 1 },
    };
    snowPoints.visible = shaderUniforms.uWinter.value > 0.01;
    scene.add(snowPoints);

    // Dual concentric calibrated studio turntable pedestal under feet
    const ringGeo = new THREE.RingGeometry(0.42, 0.44, 72);
    const ringMat = new THREE.MeshBasicMaterial({
      color: winterModeRef.current ? ringWinterColor : themeRimColor,
      transparent: true,
      opacity: winterModeRef.current ? (isLightStudio ? 0.38 : 0.46) : 0.34,
      side: THREE.DoubleSide,
    });
    const floorRing = new THREE.Mesh(ringGeo, ringMat);
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = -0.995;
    athleteGroup.add(floorRing);

    const outerRingGeo = new THREE.RingGeometry(0.54, 0.552, 72);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: winterModeRef.current ? outerWinterColor : outerNormalColor,
      transparent: true,
      opacity: winterModeRef.current ? (isLightStudio ? 0.20 : 0.24) : 0.14,
      side: THREE.DoubleSide,
    });
    const outerFloorRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerFloorRing.rotation.x = -Math.PI / 2;
    outerFloorRing.position.y = -0.996;
    athleteGroup.add(outerFloorRing);

    // Soft radial contact shadow directly beneath feet so the athlete stands grounded
    const ftShadowCanvas = document.createElement('canvas');
    ftShadowCanvas.width = 128;
    ftShadowCanvas.height = 128;
    const ftCtx = ftShadowCanvas.getContext('2d');
    if (ftCtx) {
      const g = ftCtx.createRadialGradient(64, 64, 6, 64, 64, 58);
      g.addColorStop(0, 'rgba(0,0,0,0.86)');
      g.addColorStop(0.55, 'rgba(0,0,0,0.38)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ftCtx.fillStyle = g;
      ftCtx.fillRect(0, 0, 128, 128);
    }
    const ftShadowTex = new THREE.CanvasTexture(ftShadowCanvas);
    const ftShadowMat = new THREE.MeshBasicMaterial({
      map: ftShadowTex,
      transparent: true,
      opacity: isLightStudio ? 0.52 : 1.0,
      depthWrite: false,
    });
    const ftShadowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.86, 0.86),
      ftShadowMat
    );
    ftShadowMesh.rotation.x = -Math.PI / 2;
    ftShadowMesh.position.y = -0.992;
    athleteGroup.add(ftShadowMesh);

    const discGeo = new THREE.CircleGeometry(0.42, 48);
    const discMat = new THREE.MeshBasicMaterial({
      color: isLightStudio ? 0xd8dce3 : 0x07090d,
      transparent: true,
      opacity: isLightStudio ? 0.35 : 0.5,
      side: THREE.DoubleSide,
    });
    const floorDisc = new THREE.Mesh(discGeo, discMat);
    floorDisc.rotation.x = -Math.PI / 2;
    floorDisc.position.y = -1.0;
    athleteGroup.add(floorDisc);

    // Grounded pivot anchored at floor level so swap-scale & Digital Twin keep feet glued to pedestal
    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = SCULPTURE_FLOOR_Y;
    athleteGroup.add(bodyPivot);

    interface CachedGenderEntry {
      gender: AthleteGender;
      geo: THREE.BufferGeometry;
      mesh: THREE.SkinnedMesh;
      poseRig: AthletePoseRig;
      muscles: Uint8Array;
      ao: Float32Array;
      colorAttr: THREE.BufferAttribute;
      glowAttr: THREE.BufferAttribute;
      focusAttr: THREE.BufferAttribute;
      height: number;
    }

    const modelCache: Partial<Record<AthleteGender, CachedGenderEntry>> = {};
    const pendingLoads: Partial<Record<AthleteGender, boolean>> = {};
    let activeGender: AthleteGender | null = null;
    let bodyMat: THREE.MeshStandardMaterial | null = null;
    const wireBodyMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      wireframe: true,
      transparent: true,
      opacity: 0.78,
    });

    // Smooth ~200ms fade/scale swap state between male and female GLB meshes (zero-GC in rAF)
    const SWAP_DURATION_SEC = 0.20;
    let swapTargetGender: AthleteGender = morphParamsRef.current.gender;
    let swapProgress = 1;
    let swappedAtMidpoint = true;
    let swapScale = 1;
    let curTwinScaleX = 1;
    let curTwinScaleZ = 1;
    let appliedRenderMode: string | null = null;

    // X-Ray / Biomechanics internal joint stress indicators (shoulders, lower back, knees)
    const jointNodesGroup = new THREE.Group();
    jointNodesGroup.visible = false;
    athleteGroup.add(jointNodesGroup);
    const xrayLowColor = new THREE.Color(0x38bdf8);
    const xrayMidColor = new THREE.Color(0xf59e0b);
    const xrayHighColor = new THREE.Color(0xf43f5e);
    const jointSpecs: Array<{ pos: [number, number, number]; muscles: MuscleGroupId[] }> = [
      { pos: [-0.21, 0.53, -0.04], muscles: ['front_delts', 'side_delts', 'chest'] },
      { pos: [0.21, 0.53, -0.04], muscles: ['front_delts', 'side_delts', 'chest'] },
      { pos: [0, 0.16, -0.06], muscles: ['lower_back', 'glutes', 'core'] },
      { pos: [-0.14, -0.43, -0.03], muscles: ['quads', 'hamstrings', 'calves'] },
      { pos: [0.14, -0.43, -0.03], muscles: ['quads', 'hamstrings', 'calves'] },
    ];
    const jointSphereGeo = new THREE.SphereGeometry(0.036, 14, 12);
    const jointMeshes = jointSpecs.map((js) => {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
        depthTest: false,
      });
      const m = new THREE.Mesh(jointSphereGeo, mat);
      m.position.set(js.pos[0], js.pos[1], js.pos[2]);
      jointNodesGroup.add(m);
      return { mesh: m, mat, muscles: js.muscles };
    });

    const activateCachedGender = (gender: AthleteGender) => {
      const entry = modelCache[gender];
      if (!entry) return;
      if (modelCache.male) modelCache.male.mesh.visible = gender === 'male';
      if (modelCache.female) modelCache.female.mesh.visible = gender === 'female';
      activeGender = gender;
      bodyMesh = entry.mesh;
      poseRig = entry.poseRig;
      muscleData = entry.muscles;
      aoData = entry.ao;
      colorAttr = entry.colorAttr;
      glowAttr = entry.glowAttr;
      focusAttr = entry.focusAttr;
      shaderUniforms.uGenderFemale.value = gender === 'female' ? 1 : 0;
      shaderUniforms.uModelHeight.value = entry.height;
      dirtyColorsRef.current = true;
      applyRenderModeIfDirty(true);
      applyAthletePoseSmooth(poseRig, poseIdRef.current, gender, 1.0, 0, {
        reducedMotion: true,
      });
      updateVertexHeatmap(1 / 60, true);
    };

    const requestGenderSwap = (nextGender: AthleteGender, instant: boolean) => {
      swapTargetGender = nextGender;
      if (!modelCache[nextGender]) {
        ensureGenderModel(nextGender);
        return;
      }
      if (!activeGender || activeGender === nextGender) {
        if (!activeGender) activateCachedGender(nextGender);
        swapProgress = 1;
        swappedAtMidpoint = true;
        swapScale = 1;
        shaderUniforms.uSwapAlpha.value = 1;
        needsRender = true;
        return;
      }
      if (instant) {
        activateCachedGender(nextGender);
        swapProgress = 1;
        swappedAtMidpoint = true;
        swapScale = 1;
        shaderUniforms.uSwapAlpha.value = 1;
        needsRender = true;
      } else {
        swapProgress = 0;
        swappedAtMidpoint = false;
        needsRender = true;
      }
    };

    const stepGenderSwap = (dt: number, reduced: boolean): boolean => {
      if (swapProgress >= 1) return false;
      swapProgress = reduced ? 1 : Math.min(1, swapProgress + dt / SWAP_DURATION_SEC);
      if (swapProgress >= 0.5 && !swappedAtMidpoint) {
        swappedAtMidpoint = true;
        if (modelCache[swapTargetGender]) {
          activateCachedGender(swapTargetGender);
        }
      }
      const local = swapProgress < 0.5 ? 1 - swapProgress * 2 : (swapProgress - 0.5) * 2;
      const eased = local * local * (3 - 2 * local);
      shaderUniforms.uSwapAlpha.value = swapProgress >= 1 ? 1 : eased;
      swapScale = swapProgress >= 1 ? 1 : 0.955 + 0.045 * eased;
      return swapProgress < 1;
    };

    const applyRenderModeIfDirty = (force = false) => {
      const mode = renderModeRef.current;
      if (!force && appliedRenderMode === mode) return;
      appliedRenderMode = mode;
      shaderUniforms.uMode.value = mode === 'titanium' ? 0 : mode === 'bioscan' ? 1 : mode === 'wireframe' ? 2 : 3;
      const wantWire = mode === 'wireframe';
      const wantXray = mode === 'xray';
      shaderUniforms.uShowApparel.value = wantWire || wantXray ? 0 : 1;

      if (bodyMat) {
        const targetBodyMat = wantWire ? wireBodyMat : bodyMat;
        if (modelCache.male && modelCache.male.mesh.material !== targetBodyMat) {
          modelCache.male.mesh.material = targetBodyMat;
        }
        if (modelCache.female && modelCache.female.mesh.material !== targetBodyMat) {
          modelCache.female.mesh.material = targetBodyMat;
        }
        if (bodyMat.transparent !== wantXray) {
          bodyMat.transparent = wantXray;
          bodyMat.opacity = wantXray ? 0.28 : 1.0;
          bodyMat.depthWrite = !wantXray;
          bodyMat.needsUpdate = true;
        }
        bodyMat.metalness = mode === 'titanium' ? 0.10 : mode === 'bioscan' ? 0.10 : 0.08;
        bodyMat.roughness = mode === 'titanium' ? 0.66 : mode === 'bioscan' ? 0.68 : mode === 'xray' ? 0.35 : 0.66;
      }

      jointNodesGroup.visible = wantXray;
      needsRender = true;
    };

    let bodyMesh: THREE.SkinnedMesh | null = null;
    let poseRig: AthletePoseRig | null = null;
    let muscleData: Uint8Array | null = null;
    let aoData: Float32Array | null = null;
    let colorAttr: THREE.BufferAttribute | null = null;
    let glowAttr: THREE.BufferAttribute | null = null;
    let focusAttr: THREE.BufferAttribute | null = null;

    // Preallocated zero-GC arrays for smooth exponential muscle heatmap ramp
    const currentMuscleIntensity = new Float32Array(14);
    const currentMuscleFocused = new Float32Array(14);
    let heatmapInitialized = false;

    // Skin base color (matte dark obsidian-graphite sculpture) & focus tint
    const baseR = 0.16, baseG = 0.18, baseB = 0.22;
    const focusR = 0.90, focusG = 1.00, focusB = 0.46;

    const updateVertexHeatmap = (dt: number, reduced: boolean): boolean => {
      if (!muscleData || !colorAttr || !glowAttr || !focusAttr) return false;
      const loads = activeLoadRef.current;
      const focusedSet = focusedIndicesRef.current;
      const intAlpha = !heatmapInitialized || reduced ? 1 : dampAlpha(10, dt);
      const focAlpha = !heatmapInitialized || reduced ? 1 : dampAlpha(12, dt);

      let maxDelta = 0;
      let changed = dirtyColorsRef.current || !heatmapInitialized;

      for (let m = 0; m < 14; m++) {
        const raw = (loads[ALL_MUSCLE_IDS[m]] || 0) * 0.01;
        const targetI = raw <= 0 ? 0 : raw >= 1 ? 1 : raw;
        const prevI = currentMuscleIntensity[m];
        const diffI = targetI - prevI;
        const absDiffI = diffI < 0 ? -diffI : diffI;
        if (absDiffI > maxDelta) maxDelta = absDiffI;
        const nextI = absDiffI < 1e-3 ? targetI : prevI + diffI * intAlpha;
        if (nextI !== prevI) {
          currentMuscleIntensity[m] = nextI;
          changed = true;
        }

        const targetF = focusedSet.has(m) ? 1 : 0;
        const prevF = currentMuscleFocused[m];
        const diffF = targetF - prevF;
        const absDiffF = diffF < 0 ? -diffF : diffF;
        if (absDiffF > maxDelta) maxDelta = absDiffF;
        const nextF = absDiffF < 1e-3 ? targetF : prevF + diffF * focAlpha;
        if (nextF !== prevF) {
          currentMuscleFocused[m] = nextF;
          changed = true;
        }
      }

      if (!changed) {
        return false;
      }

      heatmapInitialized = true;
      dirtyColorsRef.current = false;

      const colors = colorAttr.array as Float32Array;
      const glows = glowAttr.array as Float32Array;
      const focuses = focusAttr.array as Float32Array;
      const n = glows.length;
      const isRec = viewModeRef.current === 'recovery';

      for (let i = 0; i < n; i++) {
        const off = i * 4;
        const m1 = muscleData[off];
        const w1 = muscleData[off + 1] * (1 / 255);
        const m2 = muscleData[off + 2];
        const w2 = muscleData[off + 3] * (1 / 255);

        let heat = 0;
        let foc = 0;

        if (m1 < 14) {
          heat += currentMuscleIntensity[m1] * w1;
          const f1 = currentMuscleFocused[m1] * w1;
          if (f1 > foc) foc = f1;
        }
        if (m2 < 14) {
          heat += currentMuscleIntensity[m2] * w2 * 0.75;
          const f2 = currentMuscleFocused[m2] * w2 * 0.75;
          if (f2 > foc) foc = f2;
        }

        if (heat > 1) heat = 1;
        if (foc > 1) foc = 1;
        const smoothHeat = HEAT_POW_LUT[(heat * 255 + 0.5) | 0];
        const smoothFoc = foc * foc * (3 - 2 * foc);

        const shade = aoData ? aoData[i] : 1.0;
        const bR = baseR * shade;
        const bG = baseG * shade;
        const bB = baseB * shade;
        const cOff = i * 3;
        if (smoothFoc > 0.01) {
          const mix = smoothFoc * 0.95 > 1 ? 1 : smoothFoc * 0.95;
          const aoMix = 0.72 + 0.28 * shade;
          colors[cOff] = bR + (focusR * aoMix - bR) * mix;
          colors[cOff + 1] = bG + (focusG * aoMix - bG) * mix;
          colors[cOff + 2] = bB + (focusB * aoMix - bB) * mix;
          glows[i] = smoothFoc * 0.6;
          focuses[i] = smoothFoc;
        } else if (smoothHeat > 0.01) {
          const mix = smoothHeat * 0.92 > 0.94 ? 0.94 : smoothHeat * 0.92;
          let peakT = (smoothHeat - 0.35) * (1 / 0.55);
          if (peakT < 0) peakT = 0;
          else if (peakT > 1) peakT = 1;
          // Load mode: Amber -> Coral-Crimson; Recovery mode: Emerald-Ready (low fatigue) -> Deep Ruby (fatigued)
          const hR = isRec ? 0.22 + (0.94 - 0.22) * peakT : 0.98 + (0.96 - 0.98) * peakT;
          const hG = isRec ? 0.82 + (0.22 - 0.82) * peakT : 0.60 + (0.24 - 0.60) * peakT;
          const hB = isRec ? 0.62 + (0.38 - 0.62) * peakT : 0.22 + (0.48 - 0.22) * peakT;
          const aoMix = 0.62 + 0.38 * shade;
          colors[cOff] = bR + (hR * aoMix - bR) * mix;
          colors[cOff + 1] = bG + (hG * aoMix - bG) * mix;
          colors[cOff + 2] = bB + (hB * aoMix - bB) * mix;
          glows[i] = smoothHeat * (isRec ? 0.44 : 0.52);
          focuses[i] = 0;
        } else {
          // Male shorts are masked crisply per-pixel via MALE_SHORTS_FRAGMENT_GLSL (0 jagged vertices)
          colors[cOff] = bR;
          colors[cOff + 1] = bG;
          colors[cOff + 2] = bB;
          glows[i] = 0;
          focuses[i] = 0;
        }
      }

      colorAttr.needsUpdate = true;
      glowAttr.needsUpdate = true;
      focusAttr.needsUpdate = true;
      return maxDelta > 1e-3;
    };

    // Live theme MutationObserver: refreshes studio lighting & PMREM environment without remounting WebGL
    let lastThemeKey = `${isLightStudio}|${initAccent}`;
    const applyStudioTheme = () => {
      const nextLightStudio = document.documentElement.getAttribute('data-theme') === 'luma-light';
      const nextAccent = getComputedStyle(document.documentElement).getPropertyValue('--ic-accent').trim();
      const nextThemeKey = `${nextLightStudio}|${nextAccent}`;
      if (nextThemeKey === lastThemeKey) return;
      lastThemeKey = nextThemeKey;
      isLightStudio = nextLightStudio;
      renderer.toneMappingExposure = isLightStudio ? 1.12 : 1.02;

      themeRimColor.set(nextAccent || (isLightStudio ? '#e54826' : '#ff6b9d'));
      ringWinterColor.setHex(isLightStudio ? 0x7aa6d1 : 0xcfe8ff);
      outerNormalColor.setHex(isLightStudio ? 0x111214 : 0xffffff);
      outerWinterColor.setHex(isLightStudio ? 0x6487ad : 0xcfe8ff);
      const w = shaderUniforms.uWinter.value;
      shaderUniforms.uIsLight.value = isLightStudio ? 1 : 0;
      hemi.color.setHex(isLightStudio ? 0xffffff : 0xdbe6f6);
      hemi.groundColor.setHex(isLightStudio ? 0xd4d4d0 : 0x0a0d14);
      hemi.intensity = isLightStudio ? 1.12 : 0.68;
      keyLight.intensity = isLightStudio ? 1.48 : 1.32;
      fillLight.intensity = isLightStudio ? 0.62 : 0.54;
      rimLight.color.lerpColors(themeRimColor, winterRimColor, w);
      rimLight.intensity = THREE.MathUtils.lerp(
        isLightStudio ? 0.55 : 1.42,
        isLightStudio ? 0.68 : 1.48,
        w
      );
      backFill.intensity = isLightStudio ? 0.64 : 0.72;

      ringMat.color.lerpColors(themeRimColor, ringWinterColor, w);
      ringMat.opacity = THREE.MathUtils.lerp(0.34, isLightStudio ? 0.38 : 0.46, w);
      outerRingMat.color.lerpColors(outerNormalColor, outerWinterColor, w);
      outerRingMat.opacity = THREE.MathUtils.lerp(0.14, isLightStudio ? 0.20 : 0.24, w);
      snowMat.color.setHex(isLightStudio ? 0x94b8db : 0xdbeafe);
      snowMat.opacity = (isLightStudio ? 0.28 : 0.42) * w;
      ftShadowMat.opacity = isLightStudio ? 0.52 : 1.0;
      discMat.color.setHex(isLightStudio ? 0xd8dce3 : 0x07090d);
      discMat.opacity = isLightStudio ? 0.35 : 0.5;

      const oldEnvRT = envRT;
      envRT = createDarkStudioEnvironment(renderer, isLightStudio, nextAccent);
      scene.environment = envRT.texture;
      oldEnvRT.dispose();
      needsRender = true;
      startAnim();
    };

    const themeObs = new MutationObserver(() => {
      if (!cancelled && !contextLost) {
        applyStudioTheme();
      }
    });
    themeObs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'style'],
    });

    const ensureBodyMaterial = (): THREE.MeshStandardMaterial => {
      if (bodyMat) return bodyMat;
      bodyMat = isMobileViewport
        ? new THREE.MeshStandardMaterial({
            vertexColors: true,
            dithering: true,
            bumpMap: getMicroReliefBumpMap(),
            bumpScale: 0.009,
            roughness: 0.66,
            metalness: 0.10,
            envMapIntensity: 0.56,
          })
        : new THREE.MeshPhysicalMaterial({
            vertexColors: true,
            dithering: true,
            bumpMap: getMicroReliefBumpMap(),
            bumpScale: 0.009,
            roughness: 0.66,
            metalness: 0.10,
            clearcoat: 0.05,
            clearcoatRoughness: 0.62,
            envMapIntensity: 0.56,
          });

      // Custom Matte Sculpture / Apparel / Bioscan / Swap-Fade Shader Patch (0 extra draw calls)
      bodyMat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = shaderUniforms.uTime;
        shader.uniforms.uMode = shaderUniforms.uMode;
        shader.uniforms.uWinter = shaderUniforms.uWinter;
        shader.uniforms.uReducedMotion = shaderUniforms.uReducedMotion;
        shader.uniforms.uIsLight = shaderUniforms.uIsLight;
        shader.uniforms.uGenderFemale = shaderUniforms.uGenderFemale;
        shader.uniforms.uShowApparel = shaderUniforms.uShowApparel;
        shader.uniforms.uModelHeight = shaderUniforms.uModelHeight;
        shader.uniforms.uSwapAlpha = shaderUniforms.uSwapAlpha;
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            '#include <common>\nattribute float aGlow;\nattribute float aFocus;\nattribute vec3 aBasePos;\nvarying float vGlow;\nvarying float vFocus;\nvarying float vLocalNy;\nvarying vec3 vBasePos;\nuniform float uTime;\nuniform float uReducedMotion;\nuniform float uModelHeight;'
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            vGlow = aGlow;
            vFocus = aFocus;
            vBasePos = aBasePos;
            vLocalNy = position.y / max(uModelHeight, 0.001);
            float chestMask = smoothstep(0.60, 0.71, vLocalNy) * (1.0 - smoothstep(0.79, 0.86, vLocalNy));
            float breath = (1.0 - uReducedMotion) * sin(uTime * 1.85) * 0.0055 * chestMask;
            transformed.xz *= (1.0 + breath);`
          );
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>\nvarying float vGlow;\nvarying float vFocus;\nvarying float vLocalNy;\nvarying vec3 vBasePos;\nuniform float uTime;\nuniform float uMode;\nuniform float uWinter;\nuniform float uReducedMotion;\nuniform float uIsLight;\nuniform float uGenderFemale;\nuniform float uShowApparel;\nuniform float uModelHeight;\nuniform float uSwapAlpha;\n${GLB_APPAREL_COMMON_GLSL}`
          )
          .replace(
            '#include <clipping_planes_fragment>',
            `#include <clipping_planes_fragment>\nif (uSwapAlpha < 0.999 && icBayer4x4(gl_FragCoord.xy) > uSwapAlpha) discard;`
          )
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>\n${GLB_APPAREL_COLOR_GLSL}`
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `#include <roughnessmap_fragment>\nif (uShowApparel > 0.5 && icApparel.x > 0.001) roughnessFactor = mix(roughnessFactor, 0.88, icApparel.x);`
          )
          .replace(
            '#include <metalnessmap_fragment>',
            `#include <metalnessmap_fragment>\nif (uShowApparel > 0.5 && icApparel.x > 0.001) metalnessFactor = mix(metalnessFactor, 0.03, icApparel.x);`
          )
          .replace(
            '#include <emissivemap_fragment>',
            `#include <emissivemap_fragment>
            vec3 nDir = normalize(vNormal);
            vec3 vDir = normalize(vViewPosition);
            float fresnelBase = 1.0 - clamp(abs(dot(nDir, vDir)), 0.0, 1.0);
            float fresnel = fresnelBase * fresnelBase * fresnelBase;
            float focusPulseWave = uReducedMotion > 0.5 ? 0.5 : (0.5 + 0.5 * sin(uTime * 4.0));
            float effectiveGlow = mix(vGlow, vFocus * (0.42 + focusPulseWave * 0.34), step(0.01, vFocus));
            // Soft matte contour rim-light in dark themes only (0 base emissive in luma-light)
            if (uMode > 2.5) {
              totalEmissiveRadiance += vec3(0.42, 0.86, 1.0) * fresnel * 0.78;
            } else {
              vec3 baseRim = mix(vec3(0.84, 0.90, 1.0), vec3(0.66, 0.82, 1.0), uWinter * (1.0 - smoothstep(0.05, 0.45, effectiveGlow)));
              totalEmissiveRadiance += baseRim * fresnel * (uMode > 0.5 ? 0.28 : (0.16 + uWinter * 0.08)) * (1.0 - uIsLight);
            }
            // 3-tier subsurface muscle heatmap: ice-silver (low) -> amber (mid) -> coral-crimson (peak)
            vec3 lowHeat = vec3(0.66, 0.80, 0.96);
            vec3 midHeat = vec3(0.98, 0.62, 0.22);
            vec3 peakHeat = vec3(0.96, 0.24, 0.46);
            vec3 heatCol = mix(lowHeat, midHeat, smoothstep(0.08, 0.44, effectiveGlow));
            heatCol = mix(heatCol, peakHeat, smoothstep(0.45, 0.86, effectiveGlow));
            float pulse = uReducedMotion > 0.5 ? 1.0 : (0.92 + 0.08 * sin(uTime * 3.1));
            float reliefMask = 0.50 + 0.50 * fresnel;
            float heatGain = mix(uMode > 0.5 ? 0.90 : 0.66, 0.0, uIsLight);
            totalEmissiveRadiance += heatCol * effectiveGlow * reliefMask * pulse * heatGain;
            // Bioscan animated laser sweep
            if (uMode > 0.5 && uMode < 1.5) {
              float scanNy = uReducedMotion > 0.5 ? 0.62 : (0.50 + 0.44 * sin(uTime * 1.35));
              float dScan = (vLocalNy - scanNy) * 28.0;
              float band = exp(-dScan * dScan);
              totalEmissiveRadiance += vec3(0.96, 0.36, 0.58) * band * mix(0.55, 0.25, uIsLight);
            }
            ${GLB_APPAREL_EMISSIVE_GLSL}`
          );
      };
      return bodyMat;
    };

    const buildCachedGenderEntry = (model: DecodedAthleticModel): CachedGenderEntry => {
      const geo = new THREE.BufferGeometry();
      const posCopy = new Float32Array(model.positions);
      const normCopy = new Float32Array(model.normals);
      const basePosCopy = new Float32Array(model.positions);
      geo.setAttribute('position', new THREE.BufferAttribute(posCopy, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(normCopy, 3));
      geo.setAttribute('aBasePos', new THREE.BufferAttribute(basePosCopy, 3));
      geo.setIndex(new THREE.BufferAttribute(model.indices, 1));

      const colors = new Float32Array(model.numVerts * 3);
      const glows = new Float32Array(model.numVerts);
      const focuses = new Float32Array(model.numVerts);
      const cAttr = new THREE.BufferAttribute(colors, 3);
      const gAttr = new THREE.BufferAttribute(glows, 1);
      const fAttr = new THREE.BufferAttribute(focuses, 1);
      geo.setAttribute('color', cAttr);
      geo.setAttribute('aGlow', gAttr);
      geo.setAttribute('aFocus', fAttr);

      const rig = attachGlbAthleteSkinWeights(geo, basePosCopy, model.gender, model.height);
      const mat = renderModeRef.current === 'wireframe' ? wireBodyMat : ensureBodyMaterial();
      const mesh = new THREE.SkinnedMesh(geo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.add(rig.pelvis);
      mesh.bind(rig.skeleton);
      bodyPivot.add(mesh);

      return {
        gender: model.gender,
        geo,
        mesh,
        poseRig: rig,
        muscles: model.muscles,
        ao: model.ao,
        colorAttr: cAttr,
        glowAttr: gAttr,
        focusAttr: fAttr,
        height: model.height,
      };
    };

    const ensureGenderModel = (gender: AthleteGender) => {
      if (modelCache[gender] || pendingLoads[gender]) return;
      pendingLoads[gender] = true;
      loadAthleticModel(gender)
        .then((model) => {
          pendingLoads[gender] = false;
          if (cancelled) return;
          modelCache[gender] = buildCachedGenderEntry(model);
          if (swapTargetGender === gender) {
            if (!activeGender) {
              activateCachedGender(gender);
              dirtyMorphRef.current = false;
              setStatus('ready');
            } else if (activeGender !== gender) {
              requestGenderSwap(gender, reducedMotionRef.current);
            }
            needsRender = true;
            startAnim();
          }
        })
        .catch(() => {
          pendingLoads[gender] = false;
          if (!cancelled && !activeGender) {
            setStatus('model-error');
          }
        });
    };

    ensureGenderModel(morphParamsRef.current.gender);

    // ================= POINTER ORBIT + DIRECT SKIN RAYCAST =================
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let lastX = 0;
    let lastY = 0;
    let movedDist = 0;

    const onPointerDown = (e: PointerEvent) => {
      if (!isDraggingRef.current) {
        isDraggingRef.current = true;
        window.dispatchEvent(new CustomEvent('ironcore:3d-interact', { detail: { active: true } }));
      }
      autoSpinRef.current = false;
      setIsAutoSpin(false);
      downX = e.clientX;
      downY = e.clientY;
      lastX = e.clientX;
      lastY = e.clientY;
      movedDist = 0;
      needsRender = true;
      startAnim();
      try { renderer.domElement.setPointerCapture?.(e.pointerId); } catch {}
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
      needsRender = true;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isDraggingRef.current) return;
      isDraggingRef.current = false;
      window.dispatchEvent(new CustomEvent('ironcore:3d-interact', { detail: { active: false } }));
      try { if (renderer.domElement.hasPointerCapture?.(e.pointerId)) renderer.domElement.releasePointerCapture(e.pointerId); } catch {}

      const norm = ((targetAngleRef.current % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const facingBack = norm > Math.PI * 0.5 && norm < Math.PI * 1.5;
      setSide(facingBack ? 'back' : 'front');

      if (movedDist < 8 && bodyMesh && muscleData) {
        const rect = renderer.domElement.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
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
        if (w !== viewportW || h !== viewportH) {
          viewportW = w;
          viewportH = h;
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h, false);
          needsRender = true;
          startAnim();
        }
      }
    });
    resizeObs.observe(host);

    let isVisible = true;
    let isBgPaused = false;
    let frameId = 0;
    let lastFrameMs = performance.now();
    let elapsedSec = 0;
    const projVec = new THREE.Vector3();

    startAnim = () => {
      if (!frameId && isVisible && !isBgPaused && !document.hidden) {
        lastFrameMs = performance.now();
        frameId = requestAnimationFrame(animate);
      }
    };
    const stopAnim = () => {
      if (frameId) {
        cancelAnimationFrame(frameId);
        frameId = 0;
      }
    };
    wakeRenderRef.current = () => {
      needsRender = true;
      startAnim();
    };

    const interObs =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isVisible = entries[0]?.isIntersecting ?? true;
              if (isVisible && !isBgPaused && !document.hidden) startAnim();
              else stopAnim();
            },
            { threshold: 0.05 }
          )
        : null;
    interObs?.observe(host);

    const unsubscribeLifecycle = subscribeAppLifecycle((state) => {
      isBgPaused = state === 'background' || state === 'hidden';
      if (!isBgPaused && isVisible && !document.hidden) startAnim();
      else stopAnim();
    });

    const unsubscribeReduced = subscribeReducedMotion((reduced) => {
      reducedMotionRef.current = reduced;
      shaderUniforms.uReducedMotion.value = reduced ? 1 : 0;
      if (reduced) {
        autoSpinRef.current = false;
        setIsAutoSpin(false);
      }
      needsRender = true;
      startAnim();
    });

    let lastMobileRenderMs = 0;

    const animate = (now: number) => {
      if (!isVisible || isBgPaused || document.hidden) {
        frameId = 0;
        return;
      }
      frameId = requestAnimationFrame(animate);

      const dt = clampDelta((now - lastFrameMs) / 1000, 0.05);
      lastFrameMs = now;
      const reduced = reducedMotionRef.current;
      shaderUniforms.uReducedMotion.value = reduced ? 1 : 0;
      if (!reduced) {
        elapsedSec += dt;
      }
      shaderUniforms.uTime.value = elapsedSec;

      // Smooth snow, icy rim light & podium ring frost fade (zero-GC)
      const targetWinter = winterModeRef.current ? 1 : 0;
      const prevWinter = shaderUniforms.uWinter.value;
      const nextWinter = reduced
        ? targetWinter
        : THREE.MathUtils.damp(prevWinter, targetWinter, 5.5, dt);
      const wVal = Math.abs(targetWinter - nextWinter) < 1e-3 ? targetWinter : nextWinter;
      shaderUniforms.uWinter.value = wVal;
      const winterTransitioning = Math.abs(targetWinter - wVal) > 1e-3;
      if (winterTransitioning || wVal !== prevWinter) {
        rimLight.color.lerpColors(themeRimColor, winterRimColor, wVal);
        rimLight.intensity = THREE.MathUtils.lerp(
          isLightStudio ? 0.55 : 1.42,
          isLightStudio ? 0.68 : 1.48,
          wVal
        );
        ringMat.color.lerpColors(themeRimColor, ringWinterColor, wVal);
        ringMat.opacity = THREE.MathUtils.lerp(0.34, isLightStudio ? 0.38 : 0.46, wVal);
        outerRingMat.color.lerpColors(outerNormalColor, outerWinterColor, wVal);
        outerRingMat.opacity = THREE.MathUtils.lerp(0.14, isLightStudio ? 0.20 : 0.24, wVal);
      }
      snowMat.opacity = (isLightStudio ? 0.28 : 0.42) * wVal;
      snowPoints.visible = wVal > 0.01;
      if (snowPoints.visible && !reduced) {
        const sp = snowGeo.attributes.position as THREE.BufferAttribute;
        const stepY = 0.15 * dt;
        for (let i = 0; i < snowCount; i++) {
          let sy = sp.getY(i) - stepY;
          if (sy < -1.0) sy = 1.35;
          sp.setY(i, sy);
        }
        sp.needsUpdate = true;
      }

      // Smooth ~200ms M<->F fade/scale swap + zero-GC Digital Twin scale damping
      if (dirtyMorphRef.current) {
        requestGenderSwap(morphParamsRef.current.gender, reduced);
        dirtyMorphRef.current = false;
        needsRender = true;
      }
      const isSwapping = stepGenderSwap(dt, reduced);
      const mpNow = morphParamsRef.current;
      const targetTwinX = Math.max(0.90, Math.min(1.14, 0.5 * (mpNow.shoulderScale + mpNow.thighScale)));
      const targetTwinZ = Math.max(0.90, Math.min(1.14, 0.5 * (mpNow.chestScale + mpNow.waistScale)));
      if (reduced) {
        curTwinScaleX = targetTwinX;
        curTwinScaleZ = targetTwinZ;
      } else {
        curTwinScaleX = THREE.MathUtils.damp(curTwinScaleX, targetTwinX, 9.0, dt);
        curTwinScaleZ = THREE.MathUtils.damp(curTwinScaleZ, targetTwinZ, 9.0, dt);
      }
      const isTwinScaling =
        Math.abs(targetTwinX - curTwinScaleX) > 1e-3 ||
        Math.abs(targetTwinZ - curTwinScaleZ) > 1e-3;
      bodyPivot.scale.set(swapScale * curTwinScaleX, swapScale, swapScale * curTwinScaleZ);

      // Dirty-flagged renderMode switching (zero per-frame arrays or .traverse)
      applyRenderModeIfDirty();

      const mode = renderModeRef.current;
      if (mode === 'xray') {
        const loads = activeLoadRef.current;
        const jPulse = reduced ? 1.0 : 0.88 + 0.12 * Math.sin(elapsedSec * 4.2);
        const colAlpha = reduced ? 1 : dampAlpha(10, dt);
        for (let i = 0; i < jointMeshes.length; i++) {
          const jm = jointMeshes[i];
          let maxRaw = 0;
          for (let j = 0; j < jm.muscles.length; j++) {
            const v = loads[jm.muscles[j]] || 0;
            if (v > maxRaw) maxRaw = v;
          }
          const normL = Math.max(0, Math.min(1, maxRaw > 1 ? maxRaw * 0.01 : maxRaw));
          jm.mesh.scale.setScalar((0.75 + normL * 0.45) * jPulse);
          const targetCol = normL >= 0.72 ? xrayHighColor : normL >= 0.35 ? xrayMidColor : xrayLowColor;
          if (colAlpha >= 1) jm.mat.color.copy(targetCol);
          else jm.mat.color.lerp(targetCol, colAlpha);
        }
      }

      if (autoSpinRef.current && !isDraggingRef.current && !reduced) {
        targetAngleRef.current += 0.22 * dt;
      }

      const prevAngle = currentAngleRef.current;
      const prevPitch = currentPitchRef.current;
      if (reduced) {
        currentAngleRef.current = targetAngleRef.current;
        currentPitchRef.current = targetPitchRef.current;
      } else {
        currentAngleRef.current = dampAngleShortest(
          currentAngleRef.current,
          targetAngleRef.current,
          isDraggingRef.current ? 16 : 7.5,
          dt
        );
        currentPitchRef.current = THREE.MathUtils.damp(
          currentPitchRef.current,
          targetPitchRef.current,
          isDraggingRef.current ? 16 : 7.5,
          dt
        );
      }

      // Subtle living-metal scroll parallax tilt (±3.5°) — throttled rect read avoids 120Hz layout thrashing
      if (!isDraggingRef.current && !reduced && host && now - lastRectReadRef.current > 250) {
        lastRectReadRef.current = now;
        const rect = host.getBoundingClientRect();
        const vh = window.innerHeight || 800;
        const centerOffset = ((rect.top + rect.height * 0.5) / vh - 0.5) * 2;
        cachedScrollTiltRef.current = Math.max(-0.06, Math.min(0.06, centerOffset * 0.055));
      }
      const targetScrollTilt = reduced ? 0 : cachedScrollTiltRef.current;
      currentScrollTiltRef.current = reduced
        ? 0
        : THREE.MathUtils.damp(currentScrollTiltRef.current, targetScrollTilt, 6.0, dt);

      if (poseRig && activeGender) {
        applyAthletePoseSmooth(poseRig, poseIdRef.current, activeGender, 0.12, elapsedSec, {
          dt,
          lambda: 8.5,
          reducedMotion: reduced,
        });
      }
      athleteGroup.rotation.y = currentAngleRef.current;
      athleteGroup.rotation.x = currentPitchRef.current + currentScrollTiltRef.current;
      athleteGroup.rotation.z = !isDraggingRef.current && !reduced ? Math.sin(elapsedSec * 0.85) * 0.011 : 0;

      // Smooth cinematic camera framing onto focused muscle group (including damped lookAt Y)
      const targetLookY = targetCamYRef.current * 0.88 - 0.02;
      if (reduced) {
        currentCamYRef.current = targetCamYRef.current;
        currentCamZRef.current = targetCamZRef.current;
        currentLookYRef.current = targetLookY;
      } else {
        currentCamYRef.current = THREE.MathUtils.damp(currentCamYRef.current, targetCamYRef.current, 6.0, dt);
        currentCamZRef.current = THREE.MathUtils.damp(currentCamZRef.current, targetCamZRef.current, 6.0, dt);
        currentLookYRef.current = THREE.MathUtils.damp(currentLookYRef.current, targetLookY, 6.0, dt);
      }
      camera.position.y = currentCamYRef.current;
      camera.position.z = currentCamZRef.current;
      camera.lookAt(0, currentLookYRef.current, 0);

      // Zero-GC exponential heatmap ramp (VBO updates ONLY while maxDelta > 1e-3 or dirty; focus pulse runs in GPU shader)
      const isHeatmapRamping = updateVertexHeatmap(dt, reduced);

      const isAngleMoving =
        Math.abs(normalizeAngleDelta(targetAngleRef.current - currentAngleRef.current)) > 1e-3 ||
        Math.abs(currentAngleRef.current - prevAngle) > 1e-4 ||
        Math.abs(targetPitchRef.current - currentPitchRef.current) > 1e-3 ||
        Math.abs(currentPitchRef.current - prevPitch) > 1e-4;
      const isCameraMoving =
        Math.abs(targetCamYRef.current - currentCamYRef.current) > 1e-3 ||
        Math.abs(targetCamZRef.current - currentCamZRef.current) > 1e-3 ||
        Math.abs(targetLookY - currentLookYRef.current) > 1e-3;
      const isPoseTransitioning = now - poseChangedAtRef.current < 900;
      const isActivelyTransitioning =
        needsRender ||
        isDraggingRef.current ||
        (autoSpinRef.current && !reduced) ||
        isSwapping ||
        isTwinScaling ||
        isHeatmapRamping ||
        isAngleMoving ||
        isCameraMoving ||
        isPoseTransitioning ||
        winterTransitioning;

      const shouldRenderFrame = reduced
        ? isActivelyTransitioning
        : !isMobileViewport || isActivelyTransitioning || now - lastMobileRenderMs >= 32;
      if (shouldRenderFrame && !contextLost && !document.hidden) {
        lastMobileRenderMs = now;
        needsRender = false;
        renderer.render(scene, camera);

        // Project 3D muscle anchor to 2D HUD callout using cached viewportW/viewportH (zero layout thrash)
        const calloutEl = calloutElRef.current;
        const anchor = focusedAnchorRef.current;
        if (calloutEl) {
          if (anchor && viewportW > 0 && viewportH > 0) {
            projVec.set(anchor[0], anchor[1], anchor[2]);
            athleteGroup.updateMatrixWorld();
            projVec.applyMatrix4(athleteGroup.matrixWorld);
            projVec.project(camera);
            const sx = (projVec.x * 0.5 + 0.5) * viewportW;
            const sy = (-projVec.y * 0.5 + 0.5) * viewportH;
            const clampedX = Math.max(16, Math.min(viewportW - 16, sx));
            const clampedY = Math.max(24, Math.min(viewportH - 28, sy));
            calloutEl.style.opacity = '1';
            calloutEl.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0)`;
          } else {
            calloutEl.style.opacity = '0';
          }
        }
      }
    };

    lastFrameMs = performance.now();
    frameId = requestAnimationFrame(animate);

    return () => {
      cancelled = true;
      wakeRenderRef.current = null;
      if (isDraggingRef.current) {
        isDraggingRef.current = false;
        window.dispatchEvent(new CustomEvent('ironcore:3d-interact', { detail: { active: false } }));
      }
      cancelAnimationFrame(frameId);
      interObs?.disconnect();
      unsubscribeLifecycle();
      unsubscribeReduced();
      themeObs.disconnect();
      resizeObs.disconnect();
      domEl.removeEventListener('pointerdown', onPointerDown);
      domEl.removeEventListener('pointermove', onPointerMove);
      domEl.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('pointercancel', onPointerUp);
      disposeObject3DResources(scene);
      if (modelCache.male) {
        modelCache.male.geo.dispose();
        modelCache.male.poseRig.skeleton.dispose();
        delete modelCache.male;
      }
      if (modelCache.female) {
        modelCache.female.geo.dispose();
        modelCache.female.poseRig.skeleton.dispose();
        delete modelCache.female;
      }
      bodyMat?.dispose();
      wireBodyMat.dispose();
      jointSphereGeo.dispose();
      ftShadowTex.dispose();
      envRT.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onWebglContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onWebglContextRestored);
      renderer.dispose();
      try {
        renderer.forceContextLoss();
      } catch {}
      host.replaceChildren();
    };
  }, [retryTick]);

  const totalActiveGroups = pillMetrics.filter((p) => p.pct > 0).length;
  const focusedPct = focusedItem ? getGroupLoad(activeLoad, focusedItem.muscles) : 0;
  const focusedVerdict = getRecoveryVerdict(focusedPct);

  return (
    <div className="slate-card rounded-[24px] p-4 sm:p-5 space-y-4">
      {/* Header Row */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <h3 className="text-[16px] font-semibold tracking-[-0.02em] leading-snug luma-title">
            3D карта нагрузки мышц
          </h3>
          <p className="text-xs luma-muted mt-0.5 leading-snug">
            {totalActiveGroups > 0
              ? `Активно зон: ${totalActiveGroups} · Крути 360° или жми на тело`
              : 'Крути 360° · Выполни подход для теплокарты'}
          </p>
        </div>

        {/* Mode & Period Toggles */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              setViewMode((prev) => (prev === 'load' ? 'recovery' : 'load'));
            }}
            className={`ic-press-sm px-2.5 py-1 rounded-full text-[10.5px] font-semibold border transition-colors ${
              viewMode === 'recovery'
                ? 'bg-[var(--ic-status-done-bg)] border-[var(--ic-status-done-border)] text-[var(--ic-status-done-ink)]'
                : 'luma-surface-pill border-transparent luma-muted'
            }`}
          >
            {viewMode === 'recovery' ? 'Готовность' : 'Нагрузка'}
          </button>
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
              className={`ic-press-sm px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors ${
                period === tab.id ? 'ic-mono-pill-active luma-title font-semibold' : 'luma-muted'
              }`}
            >
              {tab.label}
            </button>
          ))}
          </div>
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
              className={`ic-tactile py-2 rounded-xl text-xs font-semibold transition-colors ${
                active ? 'ic-mono-pill-active luma-title' : 'luma-muted hover:opacity-100'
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
                className={`ic-tactile w-full px-3 py-2 rounded-full border flex items-center justify-between gap-1.5 text-left transition-colors ${
                  isFocused
                    ? 'border-[var(--ic-accent)] bg-[var(--ic-accent-soft)]'
                    : isLoaded
                    ? 'border-[var(--ic-accent-border)] bg-[var(--ic-accent-soft)]'
                    : 'border-[var(--ic-card-border)] bg-[var(--ic-well-bg)] hover:bg-[var(--ic-pill-hover)]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      isFocused || isLoaded
                        ? 'bg-[var(--ic-accent)] text-[var(--ic-accent-fg)]'
                        : 'border border-[var(--ic-card-active-border)] luma-muted opacity-65'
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
                    isFocused || isLoaded ? 'ic-signal-text font-semibold' : 'luma-muted opacity-55'
                  }`}
                >
                  {item.pct}%
                </span>
              </button>
            );
          })}
        </div>

        {/* Right: Unified Seamless 3D Human Sculpture */}
        <div className="ic-zero-box-3d relative h-[330px] sm:h-[360px] rounded-2xl overflow-hidden">
          <div
            ref={canvasHostRef}
            className="w-full h-full cursor-grab active:cursor-grabbing select-none touch-none"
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
              3D-карта отключена в настройках Safari
            </div>
          )}

          {status === 'model-error' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 p-4 text-center">
              <span className="text-xs luma-muted">Не удалось загрузить 3D-модель</span>
              <button
                type="button"
                onClick={() => {
                  resetAthleticModelCache();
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
                <div className="px-2.5 py-1 rounded-full bg-[var(--ic-nav-bg)] border border-[var(--ic-accent-border)] shadow-lg flex items-center gap-1.5 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--ic-accent)]" />
                  <span className="text-[11px] font-semibold luma-title">{focusedItem.label}</span>
                  <span className="font-mono tabular text-[11px] font-bold ic-signal-text">
                    {focusedPct}%
                  </span>
                </div>
                <div className="w-[1px] h-3 bg-[var(--ic-accent)] opacity-75" />
                <div className="w-2 h-2 rounded-full bg-[var(--ic-accent)]" />
              </div>
            )}
          </div>

          <div className="absolute top-2.5 left-2.5 z-20 flex items-center gap-0.5 bg-[var(--ic-nav-bg)] border border-[var(--ic-nav-border)] rounded-full p-0.5 shadow-md">
            {([
              { id: 'male', label: 'М' },
              { id: 'female', label: 'Ж' },
            ] as const).map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', hapticsEnabled);
                  setLocalGender(g.id);
                  onGenderChange?.(g.id);
                }}
                className={`ic-press-sm px-2 py-0.5 rounded-full text-[10px] font-semibold transition-colors ${
                  localGender === g.id
                    ? 'bg-[var(--ic-accent)] text-[var(--ic-accent-fg)]'
                    : 'text-[var(--ic-ink-soft)] hover:text-[var(--ic-ink)]'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>

          <div className="pointer-events-none absolute top-2.5 right-2.5 max-w-[54%] px-2 py-0.5 rounded-full bg-[var(--ic-nav-bg)] border border-[var(--ic-nav-border)] text-[9.5px] font-mono tabular luma-title flex items-center gap-1 shadow-md">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--ic-accent)] opacity-85 shrink-0" />
            <span className="truncate">{focusedItem ? `${viewMode === 'recovery' ? 'ГОТОВ.' : 'ФОКУС'} · ${focusedItem.label}` : 'STUDIO'}</span>
          </div>

          <div className="absolute bottom-2.5 right-2.5 z-20 flex items-center gap-1 bg-[var(--ic-nav-bg)] border border-[var(--ic-nav-border)] rounded-full p-0.5 shadow-md">
            {focusedItem && (
              <button
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', hapticsEnabled);
                  setFocusedId(null);
                }}
                className="ic-press-sm px-2 py-0.5 rounded-full text-[10px] font-mono font-medium luma-title opacity-85 hover:opacity-100 transition-opacity"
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
                wakeRenderRef.current?.();
              }}
              className={`ic-press-sm px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold transition-colors ${
                isAutoSpin
                  ? 'bg-[var(--ic-accent)] text-[var(--ic-accent-fg)]'
                  : 'text-[var(--ic-ink-soft)] hover:text-[var(--ic-ink)]'
              }`}
              title="Автовращение 360°"
            >
              360°
            </button>
          </div>

          <div className="pointer-events-none absolute bottom-2.5 left-2.5 flex items-center gap-2.5 px-2.5 py-1 rounded-full bg-[var(--ic-nav-bg)] border border-[var(--ic-nav-border)] text-[10px] text-[var(--ic-ink-soft)] shadow-md">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[var(--ic-ink-muted)] border border-[var(--ic-card-border)]" />
              Свежие
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[var(--ic-accent)]" />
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
          <div className="font-mono tabular text-base font-bold ic-signal-text shrink-0">
            {focusedPct}%
          </div>
        </div>
      )}

      {/* 3D Studio Pose Switcher (Стойка / Пояс) */}
      <div className="flex items-center justify-center pt-1.5">
        <div className="inline-flex items-center gap-0.5 p-0.5 rounded-full luma-surface-pill border border-[var(--ic-pill-border)]">
          {(
            [
              { id: 'stance', label: 'Стойка' },
              { id: 'hips', label: 'Пояс' },
            ] as { id: AthletePoseId; label: string }[]
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('light', hapticsEnabled);
                setPoseId(p.id);
              }}
              className={`ic-press-sm px-3 py-1 rounded-full text-[11px] font-medium transition-colors ${
                poseId === p.id ? 'ic-mono-pill-active luma-title font-semibold' : 'luma-muted'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* 3D Render Mode Switcher (full-width below viewport so it never overlaps 360° on iPhone) */}
      <div className="flex items-center justify-center pt-1">
        <div className="inline-flex items-center gap-0.5 p-0.5 rounded-full luma-surface-pill border border-[var(--ic-pill-border)]">
          {(
            [
              { id: 'titanium', label: 'Титан' },
              { id: 'bioscan', label: 'Скан' },
              { id: 'wireframe', label: 'Сетка' },
              { id: 'xray', label: 'Рентген' },
            ] as const
          ).map((rm) => (
            <button
              key={rm.id}
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('light', hapticsEnabled);
                setRenderMode(rm.id);
              }}
              className={`ic-press-sm px-3 py-1 rounded-full text-[11px] font-medium transition-colors ${
                renderMode === rm.id ? 'ic-mono-pill-active luma-title font-semibold' : 'luma-muted'
              }`}
            >
              {rm.label}
            </button>
          ))}
        </div>
      </div>

      {/* Digital Twin Timeline Slider ("Прогресс во времени") */}
      {sortedMeasurements.length >= 2 && (
        <div className="pt-2.5 border-t border-[var(--ic-divider)] flex items-center gap-3">
          <span className="text-[10.5px] font-semibold luma-muted shrink-0">
            Прогресс тела
          </span>
          <input
            type="range"
            min={0}
            max={sortedMeasurements.length - 1}
            step={1}
            value={Math.min(timelineIdx, sortedMeasurements.length - 1)}
            onChange={(e) => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              setTimelineIdx(Number(e.target.value));
            }}
            className="flex-1 accent-emerald-400 h-1.5 cursor-pointer"
          />
          <span className="font-mono tabular text-[10.5px] luma-title shrink-0">
            {activeMeasurement?.date?.slice(5) || ''}
          </span>
        </div>
      )}
    </div>
  );
});
