import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { createDarkStudioEnvironment, createDracoGLTFLoader, getMicroReliefBumpMap } from '../utils/studio3dEnv';
import { createAnatomicalHand, FORE_VEC_LEFT, FORE_VEC_RIGHT, trimPrimitiveHands, WRIST_POS_LEFT, WRIST_POS_RIGHT } from '../utils/humanHands3D';
import { applyAnatomyMorph, applyAthletePoseSmooth, AthleteGender, AthletePoseId, AthletePoseRig, attachAthleteSkinWeights, buildApparelOverlayGeometry, createFemalePonytail, createPremiumApparelMaterial, getApparelShadeMultiplier } from '../utils/athleteAnatomy3D';
import { BodyMeasurementEntry, MuscleGroupId } from '../types';
import type { UserProfile } from '../utils/appHelpers';
import { NativeiOSBridge } from '../engine/iosBridge';
import { CheckIcon } from './Icons';
import { loadAthleteSculpture, resetSculptureCache } from '../utils/athleteSculptureLoader';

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
  const [isAutoSpin, setIsAutoSpin] = useState<boolean>(true);
  const [renderMode, setRenderMode] = useState<'titanium' | 'bioscan' | 'wireframe' | 'xray'>('titanium');
  const renderModeRef = useRef<'titanium' | 'bioscan' | 'wireframe' | 'xray'>('titanium');
  const [poseId, setPoseId] = useState<AthletePoseId>('stance');
  const poseIdRef = useRef<AthletePoseId>('stance');
  const cachedScrollTiltRef = useRef<number>(0);
  const lastRectReadRef = useRef<number>(0);
  const winterModeRef = useRef<boolean>(winterMode);
  winterModeRef.current = winterMode;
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

  // Digital Twin morph ratios from profile & selected measurement
  const morphParams = useMemo(() => {
    const isFemale = localGender === 'female';
    const bw = bodyWeightKg || (isFemale ? 60 : 78);
    const baseBw = isFemale ? 60 : 78;
    const massScale = Math.max(0.84, Math.min(1.24, Math.pow(bw / baseBw, 0.36)));
    const chestScale = activeMeasurement?.chest
      ? Math.max(0.85, Math.min(1.28, activeMeasurement.chest / (isFemale ? 90 : 102)))
      : massScale * (isFemale ? 0.94 : 1.0);
    const waistScale = activeMeasurement?.waist
      ? Math.max(0.78, Math.min(1.32, activeMeasurement.waist / (isFemale ? 68 : 82)))
      : massScale * (isFemale ? 0.88 : 1.0);
    const shoulderScale = activeMeasurement?.shoulders
      ? Math.max(0.85, Math.min(1.25, activeMeasurement.shoulders / (isFemale ? 102 : 120)))
      : massScale * (isFemale ? 0.91 : 1.02);
    const thighScale = activeMeasurement?.thigh
      ? Math.max(0.84, Math.min(1.28, activeMeasurement.thigh / (isFemale ? 55 : 59)))
      : massScale * (isFemale ? 1.04 : 1.0);
    const armScale = activeMeasurement?.biceps
      ? Math.max(0.82, Math.min(1.32, activeMeasurement.biceps / (isFemale ? 29 : 37)))
      : massScale * (isFemale ? 0.88 : 1.0);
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

    const dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 1.25 : 2);
    renderer.setPixelRatio(dpr);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = document.documentElement.getAttribute('data-theme') === 'luma-light' ? 1.12 : 1.02;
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
    const isLightStudioInit = document.documentElement.getAttribute('data-theme') === 'luma-light';
    const initAccent = getComputedStyle(document.documentElement).getPropertyValue('--ic-accent').trim();
    const envRT = createDarkStudioEnvironment(renderer, isLightStudioInit, initAccent);
    scene.environment = envRT.texture;
    const width = Math.max(host.clientWidth, 180);
    const height = Math.max(host.clientHeight, 300);
    renderer.setSize(width, height, false);

    const camera = new THREE.PerspectiveCamera(31, width / height, 0.1, 30);
    camera.position.set(0, 0.03, 4.35);
    camera.lookAt(0, -0.02, 0);

    // Dark Graphite Studio 3-point + theme-aware anatomical rim lighting
    const isLightStudio = document.documentElement.getAttribute('data-theme') === 'luma-light';
    const cssAccent = getComputedStyle(document.documentElement).getPropertyValue('--ic-accent').trim();
    const themeRimColor = new THREE.Color(cssAccent || (isLightStudio ? '#e54826' : '#ff6b9d'));

    const hemi = new THREE.HemisphereLight(
      isLightStudio ? 0xffffff : 0xdbe6f6,
      isLightStudio ? 0xd4d4d0 : 0x0a0d14,
      isLightStudio ? 1.18 : 0.62
    );
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff9f2, isLightStudio ? 1.85 : 1.55);
    keyLight.position.set(2.4, 3.9, 3.4);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x7ea2cc, isLightStudio ? 0.68 : 0.56);
    fillLight.position.set(-2.9, 1.4, 2.2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(themeRimColor, isLightStudio ? 0.65 : 1.35);
    rimLight.position.set(-1.9, 2.5, -3.3);
    scene.add(rimLight);

    const backFill = new THREE.DirectionalLight(0x9cb4d4, isLightStudio ? 0.7 : 0.68);
    backFill.position.set(2.3, 1.3, -3.0);
    scene.add(backFill);

    const athleteGroup = new THREE.Group();
    scene.add(athleteGroup);

    // Lightweight 3D Winter Snow Particles around the studio podium
    const snowCount = 72;
    const snowPositions = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      snowPositions[i * 3] = (Math.random() - 0.5) * 2.4;
      snowPositions[i * 3 + 1] = -0.95 + Math.random() * 2.3;
      snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 2.0;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
    const snowMat = new THREE.PointsMaterial({
      color: 0xdbeafe,
      size: 0.022,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    const snowPoints = new THREE.Points(snowGeo, snowMat);
    const shaderUniforms = {
      uTime: { value: 0 },
      uMode: { value: 0 },
      uWinter: { value: winterModeRef.current ? 1 : 0 },
    };
    snowPoints.visible = shaderUniforms.uWinter.value > 0.5;
    scene.add(snowPoints);

    // Dual concentric calibrated studio turntable pedestal under feet
    const ringGeo = new THREE.RingGeometry(0.42, 0.44, 72);
    const ringMat = new THREE.MeshBasicMaterial({
      color: themeRimColor,
      transparent: true,
      opacity: 0.34,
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

    // Soft radial contact shadow directly beneath feet so the athlete stands grounded
    const ftShadowCanvas = document.createElement('canvas');
    ftShadowCanvas.width = 128;
    ftShadowCanvas.height = 128;
    const ftCtx = ftShadowCanvas.getContext('2d');
    if (ftCtx) {
      const g = ftCtx.createRadialGradient(64, 64, 6, 64, 64, 58);
      g.addColorStop(0, isLightStudio ? 'rgba(15,23,42,0.48)' : 'rgba(0,0,0,0.90)');
      g.addColorStop(0.55, isLightStudio ? 'rgba(15,23,42,0.18)' : 'rgba(0,0,0,0.42)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ftCtx.fillStyle = g;
      ftCtx.fillRect(0, 0, 128, 128);
    }
    const ftShadowTex = new THREE.CanvasTexture(ftShadowCanvas);
    const ftShadowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.86, 0.86),
      new THREE.MeshBasicMaterial({ map: ftShadowTex, transparent: true, depthWrite: false })
    );
    ftShadowMesh.rotation.x = -Math.PI / 2;
    ftShadowMesh.position.y = -0.992;
    athleteGroup.add(ftShadowMesh);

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
    let baseTrimmedPos: Float32Array | null = null;
    let posAttr: THREE.BufferAttribute | null = null;
    let customGlbGroup: THREE.Group | null = null;
    let handMat: THREE.MeshPhysicalMaterial | null = null;
    const wireBodyMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      wireframe: true,
      transparent: true,
      opacity: 0.78,
    });
    const wireHandMat = new THREE.MeshBasicMaterial({
      color: isLightStudio ? 0x64748b : 0x94a3b8,
      wireframe: true,
      transparent: true,
      opacity: 0.68,
    });
    let leftHandGroup: THREE.Group | null = null;
    let rightHandGroup: THREE.Group | null = null;
    let femalePonytailGroup: THREE.Group | null = null;
    let femaleApparelMesh: THREE.SkinnedMesh | null = null;
    let femaleApparelGeo: THREE.BufferGeometry | null = null;
    let femaleApparelMat: THREE.MeshStandardMaterial | null = null;
    let femaleApparelMap: Int32Array | null = null;

    // X-Ray / Biomechanics internal joint stress indicators (shoulders, lower back, knees)
    const jointNodesGroup = new THREE.Group();
    jointNodesGroup.visible = false;
    athleteGroup.add(jointNodesGroup);
    const jointSpecs: Array<{ pos: [number, number, number]; muscles: MuscleGroupId[] }> = [
      { pos: [-0.22, 0.56, -0.01], muscles: ['front_delts', 'side_delts', 'chest'] },
      { pos: [0.22, 0.56, -0.01], muscles: ['front_delts', 'side_delts', 'chest'] },
      { pos: [0, 0.12, -0.05], muscles: ['lower_back', 'glutes', 'core'] },
      { pos: [-0.14, -0.47, 0.02], muscles: ['quads', 'hamstrings', 'calves'] },
      { pos: [0.14, -0.47, 0.02], muscles: ['quads', 'hamstrings', 'calves'] },
    ];
    const jointMeshes = jointSpecs.map((js) => {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
        depthTest: false,
      });
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 12), mat);
      m.position.set(js.pos[0], js.pos[1], js.pos[2]);
      jointNodesGroup.add(m);
      return { mesh: m, mat, muscles: js.muscles };
    });

    const applyDigitalTwinMorph = () => {
      if (!baseTrimmedPos || !posAttr || !bodyGeo) return;
      const mp = morphParamsRef.current;
      const arr = posAttr.array as Float32Array;
      applyAnatomyMorph(baseTrimmedPos, arr, {
        gender: mp.gender,
        chestScale: mp.chestScale,
        waistScale: mp.waistScale,
        shoulderScale: mp.shoulderScale,
        thighScale: mp.thighScale,
        armScale: mp.armScale,
      });
      posAttr.needsUpdate = true;
      bodyGeo.computeVertexNormals();

      // Scale hands proportionally while staying locked to exact anatomical wrist landmark (zero gap)
      const handScale = mp.isFemale ? 0.90 : 1.0;
      if (leftHandGroup) {
        leftHandGroup.scale.setScalar(handScale);
      }
      if (rightHandGroup) {
        rightHandGroup.scale.setScalar(handScale);
      }
      if (femalePonytailGroup) {
        femalePonytailGroup.visible = mp.isFemale && !customGlbGroup;
      }
      if (femaleApparelMesh && femaleApparelGeo && femaleApparelMap && bodyGeo) {
        const bPos = bodyGeo.getAttribute('position') as THREE.BufferAttribute;
        const bNorm = bodyGeo.getAttribute('normal') as THREE.BufferAttribute;
        const aPos = femaleApparelGeo.getAttribute('position') as THREE.BufferAttribute;
        const aNorm = femaleApparelGeo.getAttribute('normal') as THREE.BufferAttribute;
        const offset = 0.008;
        for (let i = 0; i < femaleApparelMap.length; i++) {
          const src = femaleApparelMap[i];
          const nx = bNorm.getX(src);
          const ny = bNorm.getY(src);
          const nz = bNorm.getZ(src);
          aPos.setXYZ(i, bPos.getX(src) + nx * offset, bPos.getY(src) + ny * offset, bPos.getZ(src) + nz * offset);
          aNorm.setXYZ(i, nx, ny, nz);
        }
        aPos.needsUpdate = true;
        aNorm.needsUpdate = true;
        femaleApparelMesh.visible = mp.isFemale && !customGlbGroup && renderModeRef.current !== 'wireframe' && renderModeRef.current !== 'xray';
      }
    };
    let bodyMesh: THREE.SkinnedMesh | null = null;
    let poseRig: AthletePoseRig | null = null;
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
        const rawSmooth = heat * heat * (3 - 2 * heat);
        const smoothHeat = Math.pow(rawSmooth, 1.32);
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
          const isRec = viewModeRef.current === 'recovery';
          const mix = Math.min(0.94, smoothHeat * 0.92);
          const peakT = Math.max(0, Math.min(1, (smoothHeat - 0.35) / 0.55));
          // Load mode: Amber -> Coral-Crimson; Recovery mode: Emerald-Ready (low fatigue) -> Deep Ruby (fatigued)
          const hR = isRec ? 0.22 + (0.94 - 0.22) * peakT : 0.98 + (0.96 - 0.98) * peakT;
          const hG = isRec ? 0.82 + (0.22 - 0.82) * peakT : 0.60 + (0.24 - 0.60) * peakT;
          const hB = isRec ? 0.62 + (0.38 - 0.62) * peakT : 0.22 + (0.48 - 0.22) * peakT;
          const aoMix = 0.62 + 0.38 * shade;
          colors[cOff] = bR + (hR * aoMix - bR) * mix;
          colors[cOff + 1] = bG + (hG * aoMix - bG) * mix;
          colors[cOff + 2] = bB + (hB * aoMix - bB) * mix;
          glows[i] = smoothHeat * (isRec ? 0.44 : 0.52);
        } else {
          // Matte athletic apparel (male compression shorts / female sports top + high-waisted shorts)
          const vx = baseTrimmedPos ? baseTrimmedPos[i * 3] : 0;
          const vy = baseTrimmedPos ? baseTrimmedPos[i * 3 + 1] : 0;
          const vz = baseTrimmedPos ? baseTrimmedPos[i * 3 + 2] : 0;
          const shortsMul = getApparelShadeMultiplier(vx, vy, vz, morphParamsRef.current.gender);
          colors[cOff] = bR * shortsMul;
          colors[cOff + 1] = bG * shortsMul;
          colors[cOff + 2] = bB * shortsMul;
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
        const trimmed = trimPrimitiveHands(sc.positions, sc.indices);
        baseTrimmedPos = new Float32Array(trimmed.positions);
        const livePos = new Float32Array(trimmed.positions);
        posAttr = new THREE.BufferAttribute(livePos, 3);
        bodyGeo.setAttribute('position', posAttr);
        bodyGeo.setAttribute('normal', new THREE.BufferAttribute(sc.normals, 3));
        bodyGeo.setIndex(new THREE.BufferAttribute(trimmed.indices, 1));

        // Optional Draco-compressed custom .glb athlete (athlete-male.glb / athlete-female.glb)
        const { loader: glbLoader, dispose: disposeGlbDraco } = createDracoGLTFLoader();
        const glbUrl = morphParamsRef.current.isFemale ? './models/athlete-female.glb' : './models/athlete-male.glb';
        glbLoader.load(
          glbUrl,
          (gltf) => {
            if (cancelled) return;
            customGlbGroup = gltf.scene;
            customGlbGroup.position.set(0, -0.99, 0);
            athleteGroup.add(customGlbGroup);
            if (bodyMesh) bodyMesh.visible = false;
            if (leftHandGroup) leftHandGroup.visible = false;
            if (rightHandGroup) rightHandGroup.visible = false;
            if (femalePonytailGroup) femalePonytailGroup.visible = false;
            disposeGlbDraco();
          },
          undefined,
          () => {
            disposeGlbDraco();
          }
        );

        const colors = new Float32Array(sc.numVerts * 3);
        const glows = new Float32Array(sc.numVerts);
        colorAttr = new THREE.BufferAttribute(colors, 3);
        glowAttr = new THREE.BufferAttribute(glows, 1);
        bodyGeo.setAttribute('color', colorAttr);
        bodyGeo.setAttribute('aGlow', glowAttr);

        bodyMat = new THREE.MeshPhysicalMaterial({
          vertexColors: true,
          bumpMap: getMicroReliefBumpMap(),
          bumpScale: 0.011,
          roughness: 0.68,
          metalness: 0.14,
          clearcoat: 0.08,
          clearcoatRoughness: 0.55,
        });

        // Custom Titanium / Bioscan / Wireframe Studio Shader Patch
        bodyMat.onBeforeCompile = (shader) => {
          shader.uniforms.uTime = shaderUniforms.uTime;
          shader.uniforms.uMode = shaderUniforms.uMode;
          shader.uniforms.uWinter = shaderUniforms.uWinter;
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
              float breath = sin(uTime * 1.85) * 0.0058 * chestMask;
              transformed.xz *= (1.0 + breath);`
            );
          shader.fragmentShader = shader.fragmentShader
            .replace(
              '#include <common>',
              '#include <common>\nvarying float vGlow;\nvarying float vLocalY;\nuniform float uTime;\nuniform float uMode;\nuniform float uWinter;'
            )
            .replace(
              '#include <emissivemap_fragment>',
              `#include <emissivemap_fragment>
              vec3 nDir = normalize(vNormal);
              vec3 vDir = normalize(vViewPosition);
              float fresnel = pow(1.0 - clamp(abs(dot(nDir, vDir)), 0.0, 1.0), 2.8);
              // Sculpted titanium studio rim contour (crisp icy-cyan hologram edge in X-Ray mode)
              if (uMode > 2.5) {
                totalEmissiveRadiance += vec3(0.42, 0.86, 1.0) * fresnel * 0.78;
              } else {
                vec3 baseRim = mix(vec3(0.84, 0.90, 1.0), vec3(0.54, 0.86, 1.0), uWinter * (1.0 - smoothstep(0.05, 0.45, vGlow)));
                totalEmissiveRadiance += baseRim * fresnel * (uMode > 0.5 ? 0.32 : (uWinter > 0.5 ? 0.28 : 0.18));
              }
              // 3-tier subsurface muscle heatmap: ice-silver (low) -> amber (mid) -> coral-crimson (peak)
              vec3 lowHeat = vec3(0.66, 0.80, 0.96);
              vec3 midHeat = vec3(0.98, 0.62, 0.22);
              vec3 peakHeat = vec3(0.96, 0.24, 0.46);
              vec3 heatCol = mix(lowHeat, midHeat, smoothstep(0.08, 0.44, vGlow));
              heatCol = mix(heatCol, peakHeat, smoothstep(0.45, 0.86, vGlow));
              float pulse = 0.92 + 0.08 * sin(uTime * 3.1);
              float reliefMask = 0.46 + 0.54 * fresnel;
              totalEmissiveRadiance += heatCol * vGlow * reliefMask * pulse * (uMode > 0.5 ? 0.92 : 0.64);
              // Bioscan animated laser sweep
              if (uMode > 0.5 && uMode < 1.5) {
                float scanY = sin(uTime * 1.35) * 0.88;
                float band = exp(-pow((vLocalY - scanY) * 14.0, 2.0));
                totalEmissiveRadiance += vec3(0.96, 0.36, 0.58) * band * 0.55;
              }`
            );
        };

        poseRig = attachAthleteSkinWeights(bodyGeo, baseTrimmedPos);
        bodyMesh = new THREE.SkinnedMesh(bodyGeo, bodyMat);
        bodyMesh.frustumCulled = false;
        bodyMesh.add(poseRig.pelvis);
        bodyMesh.bind(poseRig.skeleton);
        athleteGroup.add(bodyMesh);

        // Attach sculpted 5-finger human hands to forearm bones so they follow every pose cleanly
        handMat = new THREE.MeshPhysicalMaterial({
          color: isLightStudio ? 0xd4d8e0 : 0x7b8596,
          roughness: 0.64,
          metalness: 0.14,
          clearcoat: 0.08,
          clearcoatRoughness: 0.55,
          bumpMap: getMicroReliefBumpMap(),
          bumpScale: 0.008,
        });
        const downAxis = new THREE.Vector3(0, -1, 0);
        leftHandGroup = createAnatomicalHand('left', 'relaxed', handMat);
        leftHandGroup.position.set(WRIST_POS_LEFT.x + 0.355, WRIST_POS_LEFT.y - 0.29, WRIST_POS_LEFT.z + 0.014);
        leftHandGroup.quaternion.setFromUnitVectors(downAxis, FORE_VEC_LEFT.clone().normalize());

        rightHandGroup = createAnatomicalHand('right', 'relaxed', handMat);
        rightHandGroup.position.set(WRIST_POS_RIGHT.x - 0.355, WRIST_POS_RIGHT.y - 0.29, WRIST_POS_RIGHT.z + 0.014);
        rightHandGroup.quaternion.setFromUnitVectors(downAxis, FORE_VEC_RIGHT.clone().normalize());
        if (customGlbGroup) {
          leftHandGroup.visible = false;
          rightHandGroup.visible = false;
        }
        poseRig.lForeArm.add(leftHandGroup);
        poseRig.rForeArm.add(rightHandGroup);

        femalePonytailGroup = createFemalePonytail(handMat);
        femalePonytailGroup.position.set(0, -0.14, 0);
        femalePonytailGroup.visible = morphParamsRef.current.isFemale && !customGlbGroup;
        poseRig.torso.add(femalePonytailGroup);

        if (bodyGeo && baseTrimmedPos) {
          const builtApp = buildApparelOverlayGeometry(bodyGeo, baseTrimmedPos, 'female', 0.008);
          femaleApparelGeo = builtApp.geo;
          femaleApparelMap = builtApp.sourceVertexMap;
          femaleApparelMat = createPremiumApparelMaterial(isLightStudio);
          femaleApparelMesh = new THREE.SkinnedMesh(femaleApparelGeo, femaleApparelMat);
          femaleApparelMesh.castShadow = true;
          femaleApparelMesh.receiveShadow = true;
          femaleApparelMesh.frustumCulled = false;
          femaleApparelMesh.bind(poseRig.skeleton, bodyMesh.bindMatrix);
          femaleApparelMesh.visible = morphParamsRef.current.isFemale && !customGlbGroup;
          athleteGroup.add(femaleApparelMesh);
        }
        // Start immediately in natural relaxed athletic stance
        applyAthletePoseSmooth(poseRig, poseIdRef.current, morphParamsRef.current.gender, 1.0);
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
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isDraggingRef.current) return;
      isDraggingRef.current = false;
      try { if (renderer.domElement.hasPointerCapture?.(e.pointerId)) renderer.domElement.releasePointerCapture(e.pointerId); } catch {}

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
    let frameId = 0;
    const clock = new THREE.Clock();
    const projVec = new THREE.Vector3();

    const startAnim = () => {
      if (!frameId && isVisible && !document.hidden) {
        frameId = requestAnimationFrame(animate);
      }
    };
    const stopAnim = () => {
      if (frameId) {
        cancelAnimationFrame(frameId);
        frameId = 0;
      }
    };

    const interObs = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
        if (isVisible && !document.hidden) startAnim();
        else stopAnim();
      },
      { threshold: 0.05 }
    );
    interObs.observe(host);

    const onVisChange = () => {
      if (document.hidden) stopAnim();
      else startAnim();
    };
    document.addEventListener('visibilitychange', onVisChange);

    let lastMobileRenderMs = 0;
    const isMobileViewport = window.innerWidth < 768;

    const animate = () => {
      if (!isVisible || document.hidden) {
        frameId = 0;
        return;
      }
      frameId = requestAnimationFrame(animate);

      const now = performance.now();
      const t = clock.getElapsedTime();
      shaderUniforms.uTime.value = t;
      shaderUniforms.uWinter.value = winterModeRef.current ? 1 : 0;
      snowPoints.visible = shaderUniforms.uWinter.value > 0.5;
      if (snowPoints.visible) {
        const sp = snowGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < snowCount; i++) {
          let sy = sp.getY(i) - 0.0035;
          if (sy < -1.0) sy = 1.35;
          sp.setY(i, sy);
        }
        sp.needsUpdate = true;
      }
      if (dirtyMorphRef.current && baseTrimmedPos) {
        applyDigitalTwinMorph();
        dirtyMorphRef.current = false;
      }
      const mode = renderModeRef.current;
      shaderUniforms.uMode.value = mode === 'titanium' ? 0 : mode === 'bioscan' ? 1 : mode === 'wireframe' ? 2 : 3;
      if (bodyMat && bodyMesh) {
        const wantWire = mode === 'wireframe';
        const wantXray = mode === 'xray';
        const targetBodyMat = wantWire ? wireBodyMat : bodyMat;
        if (bodyMesh.material !== targetBodyMat) {
          bodyMesh.material = targetBodyMat;
        }
        if (bodyMat.transparent !== wantXray) {
          bodyMat.transparent = wantXray;
          bodyMat.opacity = wantXray ? 0.28 : 1.0;
          bodyMat.depthWrite = !wantXray;
          bodyMat.needsUpdate = true;
        }
        bodyMat.metalness = mode === 'titanium' ? 0.42 : mode === 'bioscan' ? 0.18 : mode === 'xray' ? 0.1 : 0.25;
        bodyMat.roughness = mode === 'titanium' ? 0.32 : mode === 'bioscan' ? 0.46 : mode === 'xray' ? 0.15 : 0.35;
        if (handMat) {
          const targetHandMat = wantWire ? wireHandMat : handMat;
          [leftHandGroup, rightHandGroup].forEach((hg) => {
            hg?.traverse((obj) => {
              const hm = obj as THREE.Mesh;
              if (hm.isMesh && hm.material !== targetHandMat) {
                hm.material = targetHandMat;
              }
            });
          });
          if (handMat.transparent !== wantXray) {
            handMat.transparent = wantXray;
            handMat.opacity = wantXray ? 0.28 : 1.0;
            handMat.depthWrite = !wantXray;
            handMat.needsUpdate = true;
          }
        }
        if (femaleApparelMesh) {
          femaleApparelMesh.visible = morphParamsRef.current.isFemale && !customGlbGroup && !wantWire && !wantXray;
        }
        if (femalePonytailGroup) {
          femalePonytailGroup.traverse((obj) => {
            const hm = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
            if (!hm) return;
            if (hm.wireframe !== wantWire) {
              hm.wireframe = wantWire;
              hm.needsUpdate = true;
            }
            if (hm.transparent !== wantXray) {
              hm.transparent = wantXray;
              hm.opacity = wantXray ? 0.24 : 1.0;
              hm.depthWrite = !wantXray;
              hm.needsUpdate = true;
            }
          });
        }
      }
      jointNodesGroup.visible = mode === 'xray';
      if (mode === 'xray') {
        const loads = activeLoadRef.current;
        const jPulse = 0.88 + 0.12 * Math.sin(t * 4.2);
        for (const jm of jointMeshes) {
          let maxRaw = 0;
          for (const mId of jm.muscles) {
            const v = loads[mId] || 0;
            if (v > maxRaw) maxRaw = v;
          }
          const normL = Math.max(0, Math.min(1, maxRaw > 1 ? maxRaw / 100 : maxRaw));
          jm.mesh.scale.setScalar((0.75 + normL * 0.45) * jPulse);
          if (normL >= 0.72) jm.mat.color.setHex(0xf43f5e);
          else if (normL >= 0.35) jm.mat.color.setHex(0xf59e0b);
          else jm.mat.color.setHex(0x38bdf8);
        }
      }

      if (autoSpinRef.current && !isDraggingRef.current) {
        targetAngleRef.current += 0.0036;
      }

      currentAngleRef.current += (targetAngleRef.current - currentAngleRef.current) * 0.11;
      currentPitchRef.current += (targetPitchRef.current - currentPitchRef.current) * 0.11;

      // Subtle living-metal scroll parallax tilt (±3.5°) — throttled rect read avoids 120Hz layout thrashing
      let scrollTiltX = cachedScrollTiltRef.current;
      if (!isDraggingRef.current && host && now - lastRectReadRef.current > 250) {
        lastRectReadRef.current = now;
        const rect = host.getBoundingClientRect();
        const vh = window.innerHeight || 800;
        const centerOffset = ((rect.top + rect.height * 0.5) / vh - 0.5) * 2;
        scrollTiltX = Math.max(-0.06, Math.min(0.06, centerOffset * 0.055));
        cachedScrollTiltRef.current = scrollTiltX;
      }

      if (poseRig) {
        applyAthletePoseSmooth(poseRig, poseIdRef.current, morphParamsRef.current.gender, 0.12, t);
      }
      athleteGroup.rotation.y = currentAngleRef.current;
      athleteGroup.rotation.x = currentPitchRef.current + scrollTiltX;
      athleteGroup.rotation.z = !isDraggingRef.current ? Math.sin(t * 0.85) * 0.011 : 0;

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

      const isInteractive = isDraggingRef.current || autoSpinRef.current || dirtyColorsRef.current;
      const shouldRenderFrame = !isMobileViewport || isInteractive || (now - lastMobileRenderMs >= 32);
      if (shouldRenderFrame && !contextLost && !document.hidden) {
        lastMobileRenderMs = now;
        renderer.render(scene, camera);
      }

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
      document.removeEventListener('visibilitychange', onVisChange);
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
      handMat?.dispose();
      femaleApparelGeo?.dispose();
      femaleApparelMat?.dispose();
      poseRig?.skeleton.dispose();
      wireBodyMat.dispose();
      wireHandMat.dispose();
      snowGeo.dispose();
      snowMat.dispose();
      const disposedMats = new Set<THREE.Material>();
      [leftHandGroup, rightHandGroup, femalePonytailGroup, customGlbGroup].forEach((grp) => {
        grp?.traverse((obj) => {
          const m = obj as THREE.Mesh;
          if (m.isMesh) {
            m.geometry?.dispose();
            const mats = Array.isArray(m.material) ? m.material : [m.material];
            for (const mat of mats) {
              if (mat && mat !== handMat && !disposedMats.has(mat)) {
                mat.dispose();
                disposedMats.add(mat);
              }
            }
          }
        });
      });
      jointMeshes.forEach((jm) => {
        jm.mesh.geometry.dispose();
        jm.mat.dispose();
      });
      ftShadowMesh.geometry.dispose();
      (ftShadowMesh.material as THREE.Material).dispose();
      ftShadowTex.dispose();
      envRT.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onWebglContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onWebglContextRestored);
      renderer.dispose();
      try {
        renderer.forceContextLoss();
      } catch {}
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

        {/* Mode & Period Toggles */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              setViewMode((prev) => (prev === 'load' ? 'recovery' : 'load'));
            }}
            className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold transition-all border ${
              viewMode === 'recovery'
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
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
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-all ${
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
              className={`py-2 rounded-xl text-xs font-semibold transition-all active:scale-[0.98] ${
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
                className={`w-full px-3 py-2 rounded-full border flex items-center justify-between gap-1.5 text-left transition-all active:scale-[0.97] ${
                  isFocused
                    ? 'border-[var(--ic-accent)] bg-[var(--ic-accent-soft)]'
                    : isLoaded
                    ? 'border-[var(--ic-accent-border)] bg-[var(--ic-accent-soft)]'
                    : 'border-white/[0.1] bg-white/[0.02] hover:bg-white/[0.05]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      isFocused || isLoaded
                        ? 'bg-[var(--ic-accent)] text-[var(--ic-accent-fg)]'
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
                  resetSculptureCache();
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
                <div className="px-2.5 py-1 rounded-full bg-[#0b0d11]/90 border border-[var(--ic-accent-border)] shadow-lg flex items-center gap-1.5 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--ic-accent)]" />
                  <span className="text-[11px] font-semibold text-white">{focusedItem.label}</span>
                  <span className="font-mono tabular text-[11px] font-bold ic-signal-text">
                    {focusedPct}%
                  </span>
                </div>
                <div className="w-[1px] h-3 bg-[var(--ic-accent)] opacity-75" />
                <div className="w-2 h-2 rounded-full bg-[var(--ic-accent)]" />
              </div>
            )}
          </div>

          <div className="absolute top-2.5 left-2.5 z-20 flex items-center gap-0.5 bg-black/55 backdrop-blur-md border border-white/10 rounded-full p-0.5">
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
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold transition-all ${
                  localGender === g.id ? 'bg-white text-[#0b0d11]' : 'text-white/60 hover:text-white'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>

          <div className="pointer-events-none absolute top-2.5 right-2.5 max-w-[54%] px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-md border border-white/[0.12] text-[9.5px] font-mono tabular text-white/75 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--ic-accent)] opacity-85 shrink-0" />
            <span className="truncate">{focusedItem ? `${viewMode === 'recovery' ? 'ГОТОВ.' : 'ФОКУС'} · ${focusedItem.label}` : 'STUDIO'}</span>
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
                isAutoSpin ? 'bg-[var(--ic-accent)] text-[var(--ic-accent-fg)]' : 'text-white/60 hover:text-white'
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
        <div className="inline-flex items-center gap-0.5 p-0.5 rounded-full luma-surface-pill border border-white/[0.08]">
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
              className={`px-3 py-1 rounded-full text-[11px] font-medium transition-all active:scale-95 ${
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
        <div className="inline-flex items-center gap-0.5 p-0.5 rounded-full luma-surface-pill border border-white/[0.08]">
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
              className={`px-3 py-1 rounded-full text-[11px] font-medium transition-all active:scale-95 ${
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
        <div className="pt-2.5 border-t border-white/[0.06] flex items-center gap-3">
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
