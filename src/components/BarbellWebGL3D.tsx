import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { createDarkStudioEnvironment, createDracoGLTFLoader, getBarbellKnurlingTexture, getPowerRackUprightTexture } from '../utils/studio3dEnv';
import { NativeiOSBridge } from '../engine/iosBridge';
import { PauseIcon, PlayIcon } from './Icons';
import { subscribeAppLifecycle } from '../utils/ios-lifecycle';
import { calculatePlatesPerSide } from '../engine/math';
import { ExerciseId, MuscleGroupId, PlateSpec } from '../types';
import { loadAthleteSculpture } from '../utils/athleteSculptureLoader';
import { createSkinnedAthleteRig, SkinnedAthleteRig } from '../utils/skinnedAthleteRig';
import { AnimatedNumber } from './AnimatedNumber';

interface BarbellWebGL3DProps {
  targetWeight: number;
  barbellWeight?: number;
  title: string;
  exerciseType?: ExerciseId;
  hapticsEnabled: boolean;
  soundEnabled?: boolean;
  compact?: boolean;
  embedded?: boolean;
  gender?: 'male' | 'female';
  winterMode?: boolean;
}

type LiftPhaseLabel = 'Опускание' | 'Пауза' | 'Взрыв' | 'Локаут';

// Real-life IPF / IWF olympic proportions (450mm diameter = 0.235u radius relative to 1.62u athlete)
const PLATE_RADIUS_MAP: Record<number, number> = {
  25: 0.235,
  20: 0.235,
  15: 0.205,
  10: 0.175,
  5: 0.135,
  2.5: 0.105,
  1.25: 0.085,
};

const PLATE_THICKNESS_MAP: Record<number, number> = {
  25: 0.036,
  20: 0.032,
  15: 0.028,
  10: 0.024,
  5: 0.02,
  2.5: 0.017,
  1.25: 0.014,
};

function detectExerciseFromTitle(title: string): ExerciseId {
  const lower = title.toLowerCase();
  if (lower.includes('ягодич') || lower.includes('мостик') || lower.includes('мост') || lower.includes('хип траст') || lower.includes('hip thrust')) return 'hip_thrust';
  if (lower.includes('присед') || lower.includes('squat')) return 'squat';
  if (lower.includes('станов') || lower.includes('тяга') || lower.includes('deadlift')) return 'deadlift';
  return 'bench';
}

// 4-phase realistic lifting biomechanics cycle (Total 3.7s):
// 0.0 -> 1.8s: Controlled Eccentric (0 -> 1)
// 1.8 -> 2.2s: Bottom Pause (1)
// 2.2 -> 3.0s: Explosive Concentric (1 -> 0)
// 3.0 -> 3.7s: Lockout Hold (0)
function evaluateFourPhaseRep(cycleTimeSec: number): {
  rep: number;
  effort: number;
  stickingPoint: number;
  phaseLabel: LiftPhaseLabel;
} {
  const total = 3.7;
  const t = ((cycleTimeSec % total) + total) % total;

  if (t < 1.8) {
    // Controlled lowering (ease-in-out)
    const u = t / 1.8;
    const rep = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
    return { rep, effort: 0.25 + rep * 0.45, stickingPoint: 0, phaseLabel: 'Опускание' };
  }
  if (t < 2.2) {
    // Brief pause at peak stretch/bottom
    return { rep: 1, effort: 0.85, stickingPoint: 0.2, phaseLabel: 'Пауза' };
  }
  if (t < 3.0) {
    // Explosive concentric push/pull (fast out of the hole, slight sticking point mid-way)
    const u = (t - 2.2) / 0.8;
    const easeOut = 1 - Math.pow(1 - u, 2.6);
    const rep = 1 - easeOut;
    const sticking = Math.exp(-Math.pow((u - 0.42) / 0.18, 2));
    return { rep, effort: 0.75 + sticking * 0.25, stickingPoint: sticking, phaseLabel: 'Взрыв' };
  }
  // Lockout hold
  return { rep: 0, effort: 0.15, stickingPoint: 0, phaseLabel: 'Локаут' };
}

const plateTextureCache = new Map<string, THREE.CanvasTexture>();

function createPlateLabelTexture(label: string, bgColor: string, lightText: boolean): THREE.CanvasTexture {
  const cacheKey = `${label}|${bgColor}|${lightText ? 1 : 0}`;
  const cached = plateTextureCache.get(cacheKey);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Base calibrated steel/urethane fill with subtle radial studio shading
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 512);

  const radial = ctx.createRadialGradient(256, 256, 48, 256, 256, 256);
  radial.addColorStop(0, 'rgba(255,255,255,0.08)');
  radial.addColorStop(0.68, 'rgba(0,0,0,0.04)');
  radial.addColorStop(0.88, 'rgba(0,0,0,0.28)');
  radial.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, 512, 512);

  // Machined outer lip bevel shadow + fine metallic inner groove
  ctx.strokeStyle = 'rgba(0,0,0,0.34)';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.arc(256, 256, 224, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = lightText ? 'rgba(255,255,255,0.24)' : 'rgba(15,17,21,0.22)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(256, 256, 198, 0, Math.PI * 2);
  ctx.stroke();

  // Concentric hub collar ring + 4 precision calibration bolts
  ctx.strokeStyle = lightText ? 'rgba(255,255,255,0.32)' : 'rgba(15,17,21,0.28)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(256, 256, 96, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = lightText ? 'rgba(255,255,255,0.45)' : 'rgba(15,17,21,0.4)';
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    ctx.beginPath();
    ctx.arc(256 + Math.cos(a) * 76, 256 + Math.sin(a) * 76, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp IPF-style embossed weight typography
  const ink = lightText ? '#F8FAFC' : '#111214';
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 68px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(label, 256, 114);

  ctx.font = '700 26px "JetBrains Mono", ui-monospace, monospace';
  ctx.globalAlpha = 0.72;
  ctx.fillText('IRON CORE · KG', 256, 404);
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  plateTextureCache.set(cacheKey, tex);
  return tex;
}

function createKnurlingBumpTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#d0d0d0';
  ctx.lineWidth = 2;
  for (let i = -128; i < 256; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + 128, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 2);
  return tex;
}

function createOakWoodTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#7c5634';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 64; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(42, 24, 10, 0.16)' : 'rgba(210, 165, 115, 0.1)';
    ctx.fillRect(i * 4, 0, 2, 256);
  }
  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = 'rgba(20, 12, 5, 0.12)';
    ctx.fillRect(0, y, 256, 1.5);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 3);
  return tex;
}

function createRubberSpeckleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0a0e17';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 240; i++) {
    const x = (i * 53) % 128;
    const y = (i * 97) % 128;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(56, 189, 248, 0.14)' : 'rgba(148, 163, 184, 0.08)';
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

function createStudioFloorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#090a0c';
  ctx.fillRect(0, 0, 512, 512);

  // Soft overhead studio spotlight pool
  const grad = ctx.createRadialGradient(256, 256, 12, 256, 256, 240);
  grad.addColorStop(0, '#1e2128');
  grad.addColorStop(0.35, '#13151a');
  grad.addColorStop(0.7, '#0c0d10');
  grad.addColorStop(1, '#090a0c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle architectural studio micro-grid
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.028)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 512; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createLimbSegment(
  length: number,
  topR: number,
  botR: number,
  mat: THREE.Material,
  _jointMat: THREE.Material,
  geos: THREE.BufferGeometry[]
): THREE.Group {
  const g = new THREE.Group();
  // Seamless sculpted anatomical joint & smooth organic muscle-belly taper (no toy robot seams)
  const jointGeo = new THREE.SphereGeometry(topR * 0.98, 22, 22);
  const bellyR = Math.max(topR, botR) * 1.16;
  const pts = [
    new THREE.Vector2(botR * 0.88, -length),
    new THREE.Vector2(botR * 0.98, -length * 0.84),
    new THREE.Vector2((botR + bellyR) * 0.5, -length * 0.58),
    new THREE.Vector2(bellyR, -length * 0.32),
    new THREE.Vector2(topR * 1.02, -length * 0.1),
    new THREE.Vector2(topR * 0.94, 0),
  ];
  const segGeo = new THREE.LatheGeometry(pts, 26);
  geos.push(jointGeo, segGeo);

  const joint = new THREE.Mesh(jointGeo, mat);
  joint.castShadow = true;
  const seg = new THREE.Mesh(segGeo, mat);
  seg.castShadow = true;
  g.add(joint, seg);
  return g;
}

export const BarbellWebGL3D: React.FC<BarbellWebGL3DProps> = React.memo(({
  targetWeight,
  barbellWeight,
  title,
  exerciseType,
  hapticsEnabled,
  soundEnabled = true,
  compact = false,
  embedded = false,
  gender = 'male',
  winterMode = false,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglReady, setWebglReady] = useState<boolean>(true);
  const [activeStation, setActiveStation] = useState<ExerciseId>(() => exerciseType || detectExerciseFromTitle(title));
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<0.5 | 1 | 1.5>(1);
  const [assemblyTick, setAssemblyTick] = useState<number>(0);
  const [showHeatmap, setShowHeatmap] = useState<boolean>(true);
  const [showBarPath, setShowBarPath] = useState<boolean>(true);
  const [cameraPreset, setCameraPreset] = useState<'macro' | 'quarter' | 'side' | 'front'>('quarter');
  const [phaseLabel, setPhaseLabel] = useState<LiftPhaseLabel>('Опускание');
  const [techniqueMode, setTechniqueMode] = useState<'reference' | 'fault'>('reference');
  const [scrubPct, setScrubPct] = useState<number>(0);
  const [muscleReadout, setMuscleReadout] = useState<{ label: string; pct: number }[]>([]);
  const [customGlbLoaded, setCustomGlbLoaded] = useState<boolean>(false);
  const [localWeight, setLocalWeight] = useState<number>(targetWeight);
  const resolvedBarbell = barbellWeight ?? (gender === 'female' ? 15 : 20);
  const [localBarbell, setLocalBarbell] = useState<number>(resolvedBarbell);
  const localBarbellRef = useRef<number>(resolvedBarbell);
  localBarbellRef.current = localBarbell;
  const [highlightedPlateIdx, setHighlightedPlateIdx] = useState<number | null>(null);

  useEffect(() => {
    setLocalWeight(targetWeight);
  }, [targetWeight]);

  useEffect(() => {
    setLocalBarbell(resolvedBarbell);
  }, [resolvedBarbell]);

  useEffect(() => {
    setActiveStation(exerciseType || detectExerciseFromTitle(title));
  }, [exerciseType, title]);

  const { plates, perSideKg } = useMemo(
    () => calculatePlatesPerSide(localWeight, localBarbell),
    [localWeight, localBarbell]
  );

  const orbitRef = useRef({
    rotY: 0.62,
    rotX: 0.24,
    targetRotY: 0.62,
    targetRotX: 0.24,
    isDragging: false,
    lastX: 0,
    lastY: 0,
  });

  const isPlayingRef = useRef(isPlaying);
  const playbackSpeedRef = useRef<number>(playbackSpeed);

  useEffect(() => {
    playbackSpeedRef.current = playbackSpeed;
  }, [playbackSpeed]);
  const showHeatmapRef = useRef(showHeatmap);
  const showBarPathRef = useRef(showBarPath);
  const cameraPresetRef = useRef(cameraPreset);
  const highlightedPlateIdxRef = useRef<number | null>(highlightedPlateIdx);
  const lastPhaseRef = useRef<LiftPhaseLabel>('Опускание');
  const techniqueModeRef = useRef<'reference' | 'fault'>(techniqueMode);
  const manualCycleRef = useRef<number | null>(null);
  const lastUiSyncRef = useRef<number>(0);
  const activeStationRef = useRef<ExerciseId>(activeStation);
  const localWeightRef = useRef<number>(localWeight);
  const platesRef = useRef<PlateSpec[]>(plates);
  const syncStationVisibilityRef = useRef<((st: ExerciseId) => void) | null>(null);
  const rebuildPlatesRef = useRef<((nextPlates: PlateSpec[]) => void) | null>(null);

  useEffect(() => {
    activeStationRef.current = activeStation;
    syncStationVisibilityRef.current?.(activeStation);
  }, [activeStation]);

  useEffect(() => {
    localWeightRef.current = localWeight;
  }, [localWeight]);

  useEffect(() => {
    platesRef.current = plates;
    rebuildPlatesRef.current?.(plates);
  }, [plates, assemblyTick]);

  useEffect(() => {
    techniqueModeRef.current = techniqueMode;
  }, [techniqueMode]);

  useEffect(() => {
    cameraPresetRef.current = cameraPreset;
  }, [cameraPreset]);

  useEffect(() => {
    highlightedPlateIdxRef.current = highlightedPlateIdx;
  }, [highlightedPlateIdx]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    showHeatmapRef.current = showHeatmap;
  }, [showHeatmap]);

  useEffect(() => {
    showBarPathRef.current = showBarPath;
  }, [showBarPath]);

  useEffect(() => {
    if (cameraPreset === 'macro') {
      orbitRef.current.targetRotY = 0.42;
      orbitRef.current.targetRotX = 0.14;
    } else if (cameraPreset === 'quarter') {
      orbitRef.current.targetRotY = activeStation === 'hip_thrust' ? 1.08 : activeStation === 'bench' ? 0.68 : 0.56;
      orbitRef.current.targetRotX = 0.24;
    } else if (cameraPreset === 'side') {
      orbitRef.current.targetRotY = Math.PI / 2 - 0.04;
      orbitRef.current.targetRotX = 0.1;
    } else {
      orbitRef.current.targetRotY = 0.0;
      orbitRef.current.targetRotX = 0.14;
    }
  }, [cameraPreset, activeStation]);

  // Main Three.js 3D Pro Studio Scene
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        stencil: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglReady(false);
      return;
    }

    const width = container.clientWidth || 360;
    const height = container.clientHeight || 256;
    const isMobileViewport = window.innerWidth < 768;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobileViewport ? 1.25 : 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const isLightTheme = document.documentElement.getAttribute('data-theme') === 'luma-light';
    renderer.toneMappingExposure = isLightTheme ? 1.1 : 1.02;
    renderer.shadowMap.enabled = !isMobileViewport;
    if (!isMobileViewport) renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.replaceChildren();
    container.appendChild(renderer.domElement);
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
    scene.background = null;
    renderer.setClearColor(0x000000, 0);

    // Custom Dark Graphite Studio IBL reflections
    const cssAccent = getComputedStyle(document.documentElement).getPropertyValue('--ic-accent').trim();
    const envRT = createDarkStudioEnvironment(renderer, isLightTheme, cssAccent);
    scene.environment = envRT.texture;

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
    if (activeStation === 'hip_thrust') {
      camera.position.set(0, 0.92, 3.05);
      camera.lookAt(0, 0.36, 0);
    } else {
      camera.position.set(0, 1.48, 4.85);
      camera.lookAt(0, 0.86, 0);
    }

    // Direct WebGL PBR render preserves true alpha transparency & crisp 120Hz edges on iPhone

    // Luxury Product-Photography Three-Point Studio Lighting (Zero muddy green tint)
    scene.add(new THREE.HemisphereLight(isLightTheme ? 0xffffff : 0xeef2f9, isLightTheme ? 0xdad8d2 : 0x10131a, isLightTheme ? 1.15 : 0.62));

    const keyLight = new THREE.DirectionalLight(0xfffaf2, isLightTheme ? 1.9 : 1.75);
    keyLight.position.set(3.8, 6.8, 4.6);
    keyLight.castShadow = true;
    const shadowRes = window.innerWidth < 768 ? 1024 : 2048;
    keyLight.shadow.mapSize.width = shadowRes;
    keyLight.shadow.mapSize.height = shadowRes;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 16;
    keyLight.shadow.camera.left = -2.6;
    keyLight.shadow.camera.right = 2.6;
    keyLight.shadow.camera.top = 2.6;
    keyLight.shadow.camera.bottom = -2.6;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const topSpot = new THREE.SpotLight(0xfff8f0, isLightTheme ? 8.5 : 10.5, 12, Math.PI / 4.2, 0.82, 1.4);
    topSpot.position.set(0, 5.4, 0.35);
    topSpot.target.position.set(0, 0.3, 0);
    scene.add(topSpot, topSpot.target);

    // Crisp cool-silver edge rim light to sculpt metallic barbell & shoulder silhouettes
    const rimLight = new THREE.DirectionalLight(isLightTheme ? 0xffe4d6 : 0xdbeafe, isLightTheme ? 0.85 : 1.45);
    rimLight.position.set(-4.6, 3.6, -4.4);
    if (winterMode) {
      rimLight.color.setHex(0x93c5fd);
      rimLight.intensity = Math.max(rimLight.intensity, 1.45);
    }
    scene.add(rimLight);

    const vaporGeo = new THREE.SphereGeometry(0.055, 10, 8);
    const vaporMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const vaporMesh = new THREE.Mesh(vaporGeo, vaporMat);
    vaporMesh.visible = winterMode;
    scene.add(vaporMesh);

    const coolFill = new THREE.DirectionalLight(0xe2e8f0, 0.68);
    coolFill.position.set(3.2, 1.5, -3.2);
    scene.add(coolFill);

    const createdGeos: THREE.BufferGeometry[] = [];
    const createdMats: THREE.Material[] = [];
    const createdTextures: THREE.Texture[] = [];

    const addGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      createdGeos.push(g);
      return g;
    };
    const addMat = <T extends THREE.Material>(m: T): T => {
      createdMats.push(m);
      return m;
    };

    const knurlTex = createKnurlingBumpTexture();
    const oakTex = createOakWoodTexture();
    const rubberTex = createRubberSpeckleTexture();
    const studioFloorTex = createStudioFloorTexture();
    createdTextures.push(knurlTex, oakTex, rubberTex, studioFloorTex);

    // PBR Materials
    const chromeMat = addMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf8fafc,
        metalness: 0.97,
        roughness: 0.11,
        clearcoat: 0.85,
        clearcoatRoughness: 0.08,
      })
    );
    const brushedSteelMat = addMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xd4dce6,
        metalness: 0.91,
        roughness: 0.23,
        clearcoat: 0.4,
        clearcoatRoughness: 0.2,
      })
    );
    const knurledSteelMat = addMat(
      new THREE.MeshStandardMaterial({
        color: 0xa3abb8,
        metalness: 0.88,
        roughness: 0.42,
        bumpMap: knurlTex,
        bumpScale: 0.032,
      })
    );
    const darkSteelMat = addMat(new THREE.MeshStandardMaterial({ color: 0x1b1e26, metalness: 0.82, roughness: 0.28 }));
    const frameAccentMat = addMat(new THREE.MeshStandardMaterial({ color: 0x111318, metalness: 0.72, roughness: 0.38 }));
    const leatherMat = addMat(new THREE.MeshStandardMaterial({ color: 0x12141a, metalness: 0.06, roughness: 0.74 }));
    const rubberMat = addMat(new THREE.MeshStandardMaterial({ map: rubberTex, metalness: 0.05, roughness: 0.9 }));
    const oakMat = addMat(new THREE.MeshStandardMaterial({ color: 0x16181e, metalness: 0.18, roughness: 0.72 }));
    const neonTrimMat = addMat(
      new THREE.MeshStandardMaterial({ color: 0x3f4451, emissive: 0x1e222b, emissiveIntensity: 0.15, roughness: 0.35, metalness: 0.65 })
    );

    // Cohesive Sculpted Anatomical Figure Materials (matches MuscleLoad3D gallery sculpture)
    const suitMat = addMat(
      new THREE.MeshPhysicalMaterial({
        color: isLightTheme ? 0xc8ccd4 : 0x383e4a,
        metalness: isLightTheme ? 0.12 : 0.36,
        roughness: isLightTheme ? 0.52 : 0.42,
        clearcoat: 0.22,
        clearcoatRoughness: 0.35,
      })
    );
    const shortsMat = addMat(
      new THREE.MeshPhysicalMaterial({
        color: isLightTheme ? 0xb8bdc6 : 0x2a2f3a,
        metalness: isLightTheme ? 0.1 : 0.28,
        roughness: 0.54,
        clearcoat: 0.12,
        clearcoatRoughness: 0.45,
      })
    );
    const skinMat = addMat(
      new THREE.MeshPhysicalMaterial({
        color: isLightTheme ? 0xd2d5dc : 0x454c5a,
        metalness: isLightTheme ? 0.1 : 0.34,
        roughness: isLightTheme ? 0.48 : 0.4,
        clearcoat: 0.22,
        clearcoatRoughness: 0.32,
      })
    );
    const shoeMat = addMat(new THREE.MeshStandardMaterial({ color: isLightTheme ? 0x262930 : 0x16181e, metalness: 0.2, roughness: 0.68 }));
    const jointAccentMat = addMat(
      new THREE.MeshPhysicalMaterial({
        color: isLightTheme ? 0xcbd0d8 : 0x424856,
        metalness: isLightTheme ? 0.1 : 0.34,
        roughness: 0.44,
        clearcoat: 0.18,
      })
    );

    // Muscle Heatmap Materials (dynamically driven each frame)
    const makeHeatMat = () =>
      addMat(
        new THREE.MeshStandardMaterial({
          color: 0xc8f550,
          emissive: 0x84cc16,
          emissiveIntensity: 0.0,
          transparent: true,
          opacity: 0.0,
          roughness: 0.35,
        })
      );
    const pecsHeatMat = makeHeatMat();
    const deltsHeatMat = makeHeatMat();
    const tricepsHeatMat = makeHeatMat();
    const quadsHeatMat = makeHeatMat();
    const glutesHeatMat = makeHeatMat();
    const backHeatMat = makeHeatMat();
    const faultHaloMat = addMat(
      new THREE.MeshStandardMaterial({
        color: 0xff453a,
        emissive: 0xff453a,
        emissiveIntensity: 1.4,
        transparent: true,
        opacity: 0.0,
        roughness: 0.25,
        depthWrite: false,
      })
    );

    // Root World Pivot
    const world = new THREE.Group();
    world.position.y = -0.15;
    scene.add(world);

    // Interactive 3D Plate Tap: tap any plate on the barbell to remove it (-2 * plateWeight)
    const tapRaycaster = new THREE.Raycaster();
    const tapNdc = new THREE.Vector2();
    let tapDownX = 0;
    let tapDownY = 0;
    const onPlatePointerDown = (ev: PointerEvent) => {
      tapDownX = ev.clientX;
      tapDownY = ev.clientY;
    };
    const onPlatePointerUp = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - tapDownX, ev.clientY - tapDownY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      tapNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      tapNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      tapRaycaster.setFromCamera(tapNdc, camera);
      const hits = tapRaycaster.intersectObjects(barbellGroup.children, true);
      for (const hit of hits) {
        let obj: THREE.Object3D | null = hit.object;
        while (obj) {
          if (typeof obj.userData?.plateWeight === 'number') {
            const pw = obj.userData.plateWeight as number;
            NativeiOSBridge.haptic('medium', hapticsEnabled);
            setLocalWeight((w) => Math.max(localBarbellRef.current, Number((w - pw * 2).toFixed(2))));
            return;
          }
          obj = obj.parent;
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPlatePointerDown);
    renderer.domElement.addEventListener('pointerup', onPlatePointerUp);

    // Studio Render 3.0: Seamless Radial-Faded Graphite Stage (dissolves organically into card background)
    const stageAlphaCanvas = document.createElement('canvas');
    stageAlphaCanvas.width = 256;
    stageAlphaCanvas.height = 256;
    const stCtx = stageAlphaCanvas.getContext('2d')!;
    const stGrad = stCtx.createRadialGradient(128, 128, 34, 128, 128, 124);
    stGrad.addColorStop(0, 'rgba(255,255,255,1)');
    stGrad.addColorStop(0.62, 'rgba(255,255,255,0.72)');
    stGrad.addColorStop(1, 'rgba(0,0,0,0)');
    stCtx.fillStyle = stGrad;
    stCtx.fillRect(0, 0, 256, 256);
    const stageAlphaTex = new THREE.CanvasTexture(stageAlphaCanvas);
    createdTextures.push(stageAlphaTex);

    const podiumMat = addMat(
      new THREE.MeshStandardMaterial({
        color: isLightTheme ? 0xe7e7e3 : 0x14171f,
        roughness: 0.88,
        metalness: 0.08,
        transparent: true,
        alphaMap: stageAlphaTex,
        depthWrite: false,
      })
    );
    const podium = new THREE.Mesh(addGeo(new THREE.CircleGeometry(2.45, 72)), podiumMat);
    podium.rotation.x = -Math.PI / 2;
    podium.position.y = -0.002;
    podium.receiveShadow = true;
    world.add(podium);

    // Soft radial contact shadow under bench / rack
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 256;
    shadowCanvas.height = 256;
    const sCtx = shadowCanvas.getContext('2d')!;
    const sGrad = sCtx.createRadialGradient(128, 128, 18, 128, 128, 124);
    sGrad.addColorStop(0, isLightTheme ? 'rgba(17,18,20,0.22)' : 'rgba(0,0,0,0.62)');
    sGrad.addColorStop(0.58, isLightTheme ? 'rgba(17,18,20,0.08)' : 'rgba(0,0,0,0.24)');
    sGrad.addColorStop(1, 'rgba(0,0,0,0)');
    sCtx.fillStyle = sGrad;
    sCtx.fillRect(0, 0, 256, 256);
    const contactShadowTex = new THREE.CanvasTexture(shadowCanvas);
    createdTextures.push(contactShadowTex);
    const contactShadow = new THREE.Mesh(
      addGeo(new THREE.PlaneGeometry(2.7, 2.7)),
      addMat(
        new THREE.MeshBasicMaterial({
          map: contactShadowTex,
          transparent: true,
          depthWrite: false,
        })
      )
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.002;
    world.add(contactShadow);

    // ================= BUILD LOADED IPF BARBELL WITH SCULPTED COMPETITION PLATES =================
    const barbellGroup = new THREE.Group();
    world.add(barbellGroup);

    const shaft = new THREE.Mesh(addGeo(new THREE.CylinderGeometry(0.022, 0.022, 1.38, 20)), knurledSteelMat);
    shaft.rotation.z = Math.PI / 2;
    shaft.castShadow = true;
    barbellGroup.add(shaft);

    // Machined IPF 81cm Grip Rings + Center Marker
    const gripRingGeo = addGeo(new THREE.CylinderGeometry(0.0235, 0.0235, 0.012, 18));
    gripRingGeo.rotateZ(Math.PI / 2);
    [-0.405, 0.405].forEach((gx) => {
      const gr = new THREE.Mesh(gripRingGeo, chromeMat);
      gr.position.x = gx;
      barbellGroup.add(gr);
    });
    const centerMark = new THREE.Mesh(gripRingGeo, neonTrimMat);
    centerMark.scale.set(0.6, 1.02, 1.02);
    barbellGroup.add(centerMark);

    // Left & Right Sleeve Pivots (for realistic heavy-weight barbell whip/bend)
    const leftEndPivot = new THREE.Group();
    leftEndPivot.position.x = -0.68;
    const rightEndPivot = new THREE.Group();
    rightEndPivot.position.x = 0.68;
    barbellGroup.add(leftEndPivot, rightEndPivot);

    const shoulderGeo = addGeo(new THREE.CylinderGeometry(0.052, 0.052, 0.042, 22));
    shoulderGeo.rotateZ(Math.PI / 2);
    const lSh = new THREE.Mesh(shoulderGeo, chromeMat);
    lSh.position.x = -0.021;
    lSh.castShadow = true;
    const rSh = new THREE.Mesh(shoulderGeo, chromeMat);
    rSh.position.x = 0.021;
    rSh.castShadow = true;
    leftEndPivot.add(lSh);
    rightEndPivot.add(rSh);

    const sleeveGeo = addGeo(new THREE.CylinderGeometry(0.034, 0.034, 0.48, 22));
    sleeveGeo.rotateZ(Math.PI / 2);
    const lSl = new THREE.Mesh(sleeveGeo, chromeMat);
    lSl.position.x = -0.26;
    lSl.castShadow = true;
    const rSl = new THREE.Mesh(sleeveGeo, chromeMat);
    rSl.position.x = 0.26;
    rSl.castShadow = true;
    leftEndPivot.add(lSl);
    rightEndPivot.add(rSl);

    // Competition Sculpted Bumper Plates (Beveled outer lip + Recessed face + Brushed steel hub)
    interface AnimatedPlatePair {
      rightP: THREE.Group;
      leftP: THREE.Group;
      targetX: number;
      startX: number;
      delaySec: number;
      clanked: boolean;
    }
    const animatedPlates: AnimatedPlatePair[] = [];
    let animatedCollar: { rCol: THREE.Group; lCol: THREE.Group; rLever: THREE.Group; lLever: THREE.Group; targetX: number; startX: number; delaySec: number; snapped: boolean } | null = null;
    let plateLoadStartMs = performance.now();
    const platesContainer = new THREE.Group();
    barbellGroup.add(platesContainer);
    let plateGeos: THREE.BufferGeometry[] = [];
    let plateMats: THREE.Material[] = [];
    let plateTexs: THREE.Texture[] = [];

    const addPlateGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      plateGeos.push(g);
      return g;
    };
    const addPlateMat = <T extends THREE.Material>(m: T): T => {
      plateMats.push(m);
      return m;
    };

    const rebuildPlates = (nextPlates: PlateSpec[]) => {
      while (platesContainer.children.length > 0) {
        platesContainer.remove(platesContainer.children[0]);
      }
      plateGeos.forEach((g) => g.dispose());
      plateMats.forEach((m) => m.dispose());
      plateTexs.forEach((t) => t.dispose());
      plateGeos = [];
      plateMats = [];
      plateTexs = [];
      animatedPlates.length = 0;
      animatedCollar = null;
      plateLoadStartMs = performance.now();

      let plateOffset = 0.05;
      nextPlates.forEach((plate: PlateSpec, plateIdx: number) => {
      const r = PLATE_RADIUS_MAP[plate.weight] || 0.3;
      const th = PLATE_THICKNESS_MAP[plate.weight] || 0.045;
      const lightText = plate.weight !== 5 && plate.weight !== 1.25;
      const tex = createPlateLabelTexture(plate.label, plate.color, lightText);
      // Cached in plateTextureCache for instant 0ms weight changes

      const rimMat = addPlateMat(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(plate.edge),
          roughness: 0.54,
          metalness: 0.16,
        })
      );
      const faceMat = addPlateMat(
        new THREE.MeshPhysicalMaterial({
          map: tex,
          roughness: 0.3,
          metalness: 0.18,
          clearcoat: 0.38,
          clearcoatRoughness: 0.24,
        })
      );

      // Slightly recessed core disc so outer lip stands proud like a real Eleiko/IPF plate
      const innerDiscGeo = addPlateGeo(new THREE.CylinderGeometry(r * 0.94, r * 0.94, th * 0.78, 36));
      innerDiscGeo.rotateZ(Math.PI / 2);

      // Rounded outer rubber bumper tire
      const outerLipGeo = addPlateGeo(new THREE.TorusGeometry(r - th * 0.34, th * 0.48, 12, 36));
      outerLipGeo.rotateY(Math.PI / 2);

      // Brushed steel center hub insert
      const hubGeo = addPlateGeo(new THREE.CylinderGeometry(0.044, 0.044, th * 0.92, 22));
      hubGeo.rotateZ(Math.PI / 2);

      const buildPlateMesh = () => {
        const pg = new THREE.Group();
        pg.userData.plateWeight = plate.weight;
        const core = new THREE.Mesh(innerDiscGeo, [rimMat, faceMat, faceMat]);
        core.castShadow = true;
        const lip = new THREE.Mesh(outerLipGeo, rimMat);
        lip.castShadow = true;
        const hub = new THREE.Mesh(hubGeo, brushedSteelMat);
        pg.add(core, lip, hub);
        return pg;
      };

      const targetX = plateOffset + th / 2;
      const startX = targetX + 0.34;
      const rightP = buildPlateMesh();
      rightP.position.x = startX;
      const leftP = buildPlateMesh();
      leftP.position.x = -startX;

      rightEndPivot.add(rightP);
      leftEndPivot.add(leftP);
      animatedPlates.push({
        rightP,
        leftP,
        targetX,
        startX,
        delaySec: plateIdx * 0.055,
        clanked: false,
      });
      plateOffset += th + 0.008;
    });

    // Competition Machined Metallic Lock-Jaw Collars with Snap-Shut Lever
    if (nextPlates.length > 0) {
      const colBodyGeo = addPlateGeo(new THREE.CylinderGeometry(0.058, 0.058, 0.052, 24));
      colBodyGeo.rotateZ(Math.PI / 2);
      const colRingGeo = addPlateGeo(new THREE.TorusGeometry(0.058, 0.005, 10, 24));
      colRingGeo.rotateY(Math.PI / 2);
      const leverGeo = addPlateGeo(new THREE.BoxGeometry(0.024, 0.068, 0.018));

      const buildCollar = () => {
        const cg = new THREE.Group();
        const body = new THREE.Mesh(colBodyGeo, chromeMat);
        body.castShadow = true;
        const ring = new THREE.Mesh(colRingGeo, darkSteelMat);
        const leverPivot = new THREE.Group();
        leverPivot.position.set(0, 0.052, 0);
        const lever = new THREE.Mesh(leverGeo, darkSteelMat);
        lever.position.set(0, 0.03, 0.014);
        leverPivot.add(lever);
        leverPivot.rotation.x = -0.95; // Starts open before snapping shut
        cg.add(body, ring, leverPivot);
        return { cg, leverPivot };
      };

      const colTargetX = plateOffset + 0.03;
      const colStartX = colTargetX + 0.28;
      const rightCol = buildCollar();
      rightCol.cg.position.x = colStartX;
      const leftCol = buildCollar();
      leftCol.cg.position.x = -colStartX;
      rightEndPivot.add(rightCol.cg);
      leftEndPivot.add(leftCol.cg);
      animatedCollar = {
        rCol: rightCol.cg,
        lCol: leftCol.cg,
        rLever: rightCol.leverPivot,
        lLever: leftCol.leverPivot,
        targetX: colTargetX,
        startX: colStartX,
        delaySec: nextPlates.length * 0.055 + 0.04,
        snapped: false,
      };
    }

    };
    rebuildPlates(platesRef.current);
    rebuildPlatesRef.current = rebuildPlates;

    // Clean Studio Podium — GridHelper & neon rings removed in Studio Render 2.0

    // ================= 3D BAR PATH TRAJECTORY TRAIL (VOLT LIME) =================
    const BAR_PATH_POINTS = 56;
    const barPathPositions = new Float32Array(BAR_PATH_POINTS * 3);
    const barPathGeo = addGeo(new THREE.BufferGeometry());
    barPathGeo.setAttribute('position', new THREE.BufferAttribute(barPathPositions, 3));
    const barPathMat = addMat(
      new THREE.LineBasicMaterial({
        color: 0xc8f550,
        transparent: true,
        opacity: 0.72,
      })
    );
    const barPathLine = new THREE.Line(barPathGeo, barPathMat);
    barPathLine.frustumCulled = false;
    world.add(barPathLine);

    const barPathDot = new THREE.Mesh(
      addGeo(new THREE.SphereGeometry(0.026, 12, 12)),
      neonTrimMat
    );
    world.add(barPathDot);
    let barPathInitialized = false;

    // Center of Pressure (CoP) glowing balance ring on the platform under midfoot
    const copRing = new THREE.Mesh(
      addGeo(new THREE.RingGeometry(0.032, 0.056, 28)),
      addMat(
        new THREE.MeshBasicMaterial({
          color: 0x34d399,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      )
    );
    copRing.rotation.x = -Math.PI / 2;
    copRing.position.set(0, 0.078, 0.04);
    world.add(copRing);

    // ================= BUILD ALL 4 STATION EQUIPMENT GROUPS ONCE (0ms INSTANT SWITCH) =================
    const rackUprights: Array<{ mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial }> = [];
    const benchGroup = new THREE.Group();
    const htGroup = new THREE.Group();
    const rackGroup = new THREE.Group();
    const platGroup = new THREE.Group();
    world.add(benchGroup, htGroup, rackGroup, platGroup);

    // 1. Bench Press Equipment
    {

      const baseBar = new THREE.Mesh(addGeo(new THREE.BoxGeometry(1.18, 0.06, 1.45)), frameAccentMat);
      baseBar.position.set(0, 0.03, 0.05);
      baseBar.receiveShadow = true;
      benchGroup.add(baseBar);

      const pad = new THREE.Mesh(addGeo(new THREE.BoxGeometry(0.34, 0.1, 1.08)), leatherMat);
      pad.position.set(0, 0.46, 0.02);
      pad.castShadow = true;
      pad.receiveShadow = true;
      benchGroup.add(pad);

      const legGeo = addGeo(new THREE.BoxGeometry(0.08, 0.4, 0.08));
      const fLeg = new THREE.Mesh(legGeo, darkSteelMat);
      fLeg.position.set(0, 0.23, 0.48);
      fLeg.castShadow = true;
      const bLeg = new THREE.Mesh(legGeo, darkSteelMat);
      bLeg.position.set(0, 0.23, -0.4);
      bLeg.castShadow = true;
      benchGroup.add(fLeg, bLeg);

      const postGeo = addGeo(new THREE.BoxGeometry(0.075, 1.18, 0.075));
      const lPost = new THREE.Mesh(postGeo, darkSteelMat);
      lPost.position.set(-0.56, 0.62, -0.44);
      lPost.castShadow = true;
      const rPost = new THREE.Mesh(postGeo, darkSteelMat);
      rPost.position.set(0.56, 0.62, -0.44);
      rPost.castShadow = true;
      benchGroup.add(lPost, rPost);

      const cupGeo = addGeo(new THREE.BoxGeometry(0.09, 0.08, 0.12));
      const lCup = new THREE.Mesh(cupGeo, neonTrimMat);
      lCup.position.set(-0.56, 1.05, -0.4);
      const rCup = new THREE.Mesh(cupGeo, neonTrimMat);
      rCup.position.set(0.56, 1.05, -0.4);
      benchGroup.add(lCup, rCup);

      const safeGeo = addGeo(new THREE.BoxGeometry(0.05, 0.05, 0.45));
      const lSafe = new THREE.Mesh(safeGeo, chromeMat);
      lSafe.position.set(-0.56, 0.66, -0.2);
      const rSafe = new THREE.Mesh(safeGeo, chromeMat);
      rSafe.position.set(0.56, 0.66, -0.2);
      benchGroup.add(lSafe, rSafe);
    }
    // 2. Hip Thrust Equipment
    {

      // Rubber floor mat under athlete's feet
      const matMesh = new THREE.Mesh(addGeo(new THREE.BoxGeometry(1.5, 0.02, 1.35)), frameAccentMat);
      matMesh.position.set(0, 0.01, 0.12);
      matMesh.receiveShadow = true;
      htGroup.add(matMesh);

      // Dedicated Hip-Thrust Padded Bench behind upper back
      const htPad = new THREE.Mesh(addGeo(new THREE.BoxGeometry(0.96, 0.14, 0.38)), leatherMat);
      htPad.position.set(0, 0.39, -0.52);
      htPad.castShadow = true;
      htPad.receiveShadow = true;
      htGroup.add(htPad);

      const htFrontRoll = new THREE.Mesh(
        addGeo(new THREE.CylinderGeometry(0.07, 0.07, 0.96, 16)),
        leatherMat
      );
      htFrontRoll.rotation.z = Math.PI / 2;
      htFrontRoll.position.set(0, 0.39, -0.33);
      htFrontRoll.castShadow = true;
      htGroup.add(htFrontRoll);

      const htLegGeo = addGeo(new THREE.BoxGeometry(0.07, 0.34, 0.32));
      const htLegL = new THREE.Mesh(htLegGeo, darkSteelMat);
      htLegL.position.set(-0.38, 0.17, -0.52);
      htLegL.castShadow = true;
      const htLegR = new THREE.Mesh(htLegGeo, darkSteelMat);
      htLegR.position.set(0.38, 0.17, -0.52);
      htLegR.castShadow = true;
      htGroup.add(htLegL, htLegR);

      // Soft cylindrical foam pad wrapped around center of barbell
      const barPad = new THREE.Mesh(
        addGeo(new THREE.CylinderGeometry(0.038, 0.038, 0.42, 16)),
        leatherMat
      );
      barPad.rotation.z = Math.PI / 2;
      barPad.name = 'hipThrustBarPad';
      barbellGroup.add(barPad);
    }
    // 3. Squat Power Rack Equipment
    {

      const postGeo = addGeo(new THREE.BoxGeometry(0.078, 2.25, 0.078));
      const rackTex = getPowerRackUprightTexture();
      const postPositions: [number, number][] = [
        [-0.64, -0.45],
        [0.64, -0.45],
        [-0.64, 0.45],
        [0.64, 0.45],
      ];
      const footPadGeo = addGeo(new THREE.BoxGeometry(0.11, 0.024, 0.11));
      const jHookGeo = addGeo(new THREE.BoxGeometry(0.095, 0.12, 0.11));
      postPositions.forEach(([px, pz]) => {
        const uMat = addMat(
          new THREE.MeshStandardMaterial({
            map: rackTex,
            color: isLightTheme ? 0x6b7280 : 0xa1aab8,
            metalness: 0.62,
            roughness: 0.36,
            transparent: true,
            opacity: 1,
          })
        );
        const post = new THREE.Mesh(postGeo, uMat);
        post.position.set(px, 1.125, pz);
        post.castShadow = true;
        rackGroup.add(post);
        rackUprights.push({ mesh: post, mat: uMat });

        const footPad = new THREE.Mesh(footPadGeo, darkSteelMat);
        footPad.position.set(px, 0.012, pz);
        rackGroup.add(footPad);

        // Steel J-hooks on rear uprights
        if (pz < 0) {
          const jHook = new THREE.Mesh(jHookGeo, chromeMat);
          jHook.position.set(px, 1.36, pz + 0.065);
          rackGroup.add(jHook);
        }
      });

      const sideBeamGeo = addGeo(new THREE.BoxGeometry(0.07, 0.07, 0.96));
      const frontBeamGeo = addGeo(new THREE.BoxGeometry(1.36, 0.07, 0.07));
      [-0.64, 0.64].forEach((px) => {
        const topB = new THREE.Mesh(sideBeamGeo, frameAccentMat);
        topB.position.set(px, 2.22, 0);
        const botB = new THREE.Mesh(sideBeamGeo, frameAccentMat);
        botB.position.set(px, 0.04, 0);
        rackGroup.add(topB, botB);
      });
      const topFront = new THREE.Mesh(frontBeamGeo, neonTrimMat);
      topFront.position.set(0, 2.22, 0.45);
      const topBack = new THREE.Mesh(frontBeamGeo, frameAccentMat);
      topBack.position.set(0, 2.22, -0.45);
      const botBack = new THREE.Mesh(frontBeamGeo, frameAccentMat);
      botBack.position.set(0, 0.04, -0.45);
      rackGroup.add(topFront, topBack, botBack);

      const spotterGeo = addGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.92, 12));
      spotterGeo.rotateX(Math.PI / 2);
      [-0.64, 0.64].forEach((px) => {
        const sp = new THREE.Mesh(spotterGeo, chromeMat);
        sp.position.set(px, 0.72, 0);
        sp.castShadow = true;
        rackGroup.add(sp);
      });
    }
    // 4. Deadlift Oak Platform Equipment
    {

      const centerOak = new THREE.Mesh(addGeo(new THREE.BoxGeometry(1.05, 0.07, 1.65)), oakMat);
      centerOak.position.set(0, 0.035, 0);
      centerOak.receiveShadow = true;
      const leftRub = new THREE.Mesh(addGeo(new THREE.BoxGeometry(0.68, 0.07, 1.65)), rubberMat);
      leftRub.position.set(-0.87, 0.035, 0);
      leftRub.receiveShadow = true;
      const rightRub = new THREE.Mesh(addGeo(new THREE.BoxGeometry(0.68, 0.07, 1.65)), rubberMat);
      rightRub.position.set(0.87, 0.035, 0);
      rightRub.receiveShadow = true;

      const trimFront = new THREE.Mesh(addGeo(new THREE.BoxGeometry(2.44, 0.075, 0.04)), neonTrimMat);
      trimFront.position.set(0, 0.038, 0.84);
      const trimBack = new THREE.Mesh(addGeo(new THREE.BoxGeometry(2.44, 0.075, 0.04)), darkSteelMat);
      trimBack.position.set(0, 0.038, -0.84);

      platGroup.add(centerOak, leftRub, rightRub, trimFront, trimBack);
    }

    const syncStationVisibility = (st: ExerciseId) => {
      benchGroup.visible = st === 'bench';
      htGroup.visible = st === 'hip_thrust';
      rackGroup.visible = st === 'squat';
      platGroup.visible = st !== 'bench' && st !== 'hip_thrust' && st !== 'squat';
      const padObj = barbellGroup.getObjectByName('hipThrustBarPad');
      if (padObj) padObj.visible = st === 'hip_thrust';
      barPathInitialized = false;
    };
    syncStationVisibility(activeStationRef.current);
    syncStationVisibilityRef.current = syncStationVisibility;

    // ================= BUILD SCULPTED 3D ATHLETE MANNEQUIN + MUSCLE HEATMAP =================
    const athlete = new THREE.Group();
    world.add(athlete);

    // Sculpted Pelvis & Athletic Waistband
    const pelvis = new THREE.Group();
    athlete.add(pelvis);

    const pelvisCore = new THREE.Mesh(addGeo(new THREE.CylinderGeometry(0.145, 0.135, 0.16, 24)), shortsMat);
    pelvisCore.scale.set(1.12, 1, 0.74);
    pelvisCore.castShadow = true;
    pelvis.add(pelvisCore);

    const beltBand = new THREE.Mesh(addGeo(new THREE.CylinderGeometry(0.148, 0.148, 0.032, 24)), neonTrimMat);
    beltBand.scale.set(1.13, 1, 0.75);
    beltBand.position.y = 0.072;
    pelvis.add(beltBand);

    // Contoured Glutes Heatmap Shells
    const gluteGeo = addGeo(new THREE.SphereGeometry(0.088, 18, 18));
    const lGlute = new THREE.Mesh(gluteGeo, glutesHeatMat);
    lGlute.scale.set(1.05, 0.95, 0.75);
    lGlute.position.set(-0.078, -0.02, -0.082);
    const rGlute = new THREE.Mesh(gluteGeo, glutesHeatMat);
    rGlute.scale.set(1.05, 0.95, 0.75);
    rGlute.position.set(0.078, -0.02, -0.082);
    pelvis.add(lGlute, rGlute);

    // Sculpted V-Tapered Athletic Torso (Waist -> Ribcage -> Lats -> Traps)
    const torso = new THREE.Group();
    torso.position.y = 0.08;
    pelvis.add(torso);

    // Continuous V-Tapered Sculpted Athletic Torso (LatheGeometry: waist -> obliques -> lats -> chest)
    const torsoProfile = [
      new THREE.Vector2(0.128, 0.0),
      new THREE.Vector2(0.142, 0.08),
      new THREE.Vector2(0.152, 0.18),
      new THREE.Vector2(0.178, 0.30),
      new THREE.Vector2(0.204, 0.41),
      new THREE.Vector2(0.188, 0.475),
      new THREE.Vector2(0.085, 0.505),
    ];
    const sculptedTorsoGeo = addGeo(new THREE.LatheGeometry(torsoProfile, 28));
    const sculptedTorso = new THREE.Mesh(sculptedTorsoGeo, suitMat);
    sculptedTorso.scale.set(1.12, 1.0, 0.68);
    sculptedTorso.castShadow = true;
    torso.add(sculptedTorso);

    // Trapezius / Upper Back Slope
    const trapsMesh = new THREE.Mesh(addGeo(new THREE.SphereGeometry(0.165, 22, 16)), suitMat);
    trapsMesh.scale.set(1.22, 0.42, 0.68);
    trapsMesh.position.y = 0.47;
    trapsMesh.castShadow = true;
    torso.add(trapsMesh);



    // Contoured Pecs Heatmap Shells (flush with chest)
    const pecGeo = addGeo(new THREE.SphereGeometry(0.082, 20, 18));
    const lPec = new THREE.Mesh(pecGeo, pecsHeatMat);
    lPec.scale.set(1.08, 0.78, 0.32);
    lPec.position.set(-0.082, 0.355, 0.108);
    const rPec = new THREE.Mesh(pecGeo, pecsHeatMat);
    rPec.scale.set(1.08, 0.78, 0.32);
    rPec.position.set(0.082, 0.355, 0.108);
    torso.add(lPec, rPec);

    // Sculpted Lats / Lower Back Heatmap Shells
    const backGeo = addGeo(new THREE.CapsuleGeometry(0.052, 0.2, 10, 14));
    const lBack = new THREE.Mesh(backGeo, backHeatMat);
    lBack.position.set(-0.068, 0.24, -0.102);
    lBack.rotation.z = -0.12;
    const rBack = new THREE.Mesh(backGeo, backHeatMat);
    rBack.position.set(0.068, 0.24, -0.102);
    rBack.rotation.z = 0.12;
    torso.add(lBack, rBack);

    // Neck + Sculpted Athletic Head + Sleek Dark Visor
    const neck = new THREE.Mesh(addGeo(new THREE.CylinderGeometry(0.052, 0.062, 0.095, 18)), skinMat);
    neck.position.y = 0.535;
    neck.castShadow = true;
    torso.add(neck);

    const headGroup = new THREE.Group();
    headGroup.position.y = 0.655;
    const headProfile = [
      new THREE.Vector2(0.025, -0.108),
      new THREE.Vector2(0.068, -0.072),
      new THREE.Vector2(0.094, -0.015),
      new THREE.Vector2(0.104, 0.045),
      new THREE.Vector2(0.092, 0.096),
      new THREE.Vector2(0.045, 0.122),
      new THREE.Vector2(0.0, 0.128),
    ];
    const cranium = new THREE.Mesh(addGeo(new THREE.LatheGeometry(headProfile, 24)), skinMat);
    cranium.scale.set(0.92, 1.0, 1.02);
    cranium.castShadow = true;
    headGroup.add(cranium);

    // Smooth featureless sculpted head (cohesive with MuscleLoad3D)
    torso.add(headGroup);

    // Sculpted Arms (Deltoids + Tapered Upper Arm + Forearm + Gripping Hand)
    const upperArmLen = 0.31;
    const foreArmLen = 0.29;
    const deltGeo = addGeo(new THREE.SphereGeometry(0.068, 18, 18));
    const triGeo = addGeo(new THREE.CapsuleGeometry(0.048, 0.12, 10, 14));
    const handGeo = addGeo(new THREE.SphereGeometry(0.044, 14, 14));

    const buildArm = (side: -1 | 1) => {
      const shoulderG = createLimbSegment(upperArmLen, 0.054, 0.044, skinMat, jointAccentMat, createdGeos);
      shoulderG.position.set(side * 0.235, 0.445, 0);

      const delt = new THREE.Mesh(deltGeo, suitMat);
      delt.scale.set(1.05, 1.15, 0.95);
      delt.position.set(side * 0.008, -0.015, 0);
      delt.castShadow = true;
      shoulderG.add(delt);

      const deltHeat = new THREE.Mesh(deltGeo, deltsHeatMat);
      deltHeat.scale.set(1.08, 1.16, 0.98);
      deltHeat.position.set(side * 0.01, -0.012, 0.012);
      shoulderG.add(deltHeat);

      const tri = new THREE.Mesh(triGeo, tricepsHeatMat);
      tri.position.set(0, -0.15, -0.018);
      shoulderG.add(tri);

      const elbowG = createLimbSegment(foreArmLen, 0.044, 0.032, skinMat, jointAccentMat, createdGeos);
      elbowG.position.y = -upperArmLen;

      const hand = new THREE.Mesh(handGeo, shoeMat);
      hand.scale.set(0.9, 1.1, 0.85);
      hand.position.y = -foreArmLen;
      elbowG.add(hand);

      shoulderG.add(elbowG);
      return { shoulderG, elbowG };
    };

    const { shoulderG: leftShoulderG, elbowG: leftElbowG } = buildArm(-1);
    const { shoulderG: rightShoulderG, elbowG: rightElbowG } = buildArm(1);
    torso.add(leftShoulderG, rightShoulderG);

    // Sculpted Legs (Thigh + Quads Heatmap + Tapered Calf + Athletic Shoe)
    const thighLen = 0.42;
    const shinLen = 0.42;
    const quadGeo = addGeo(new THREE.CapsuleGeometry(0.068, 0.18, 12, 16));
    const calfGeo = addGeo(new THREE.SphereGeometry(0.056, 16, 16));
    const shoeGeo = addGeo(new THREE.CapsuleGeometry(0.046, 0.11, 10, 14));

    const buildLeg = (side: -1 | 1) => {
      const hipG = createLimbSegment(thighLen, 0.078, 0.056, shortsMat, jointAccentMat, createdGeos);
      hipG.position.set(side * 0.108, -0.04, 0);

      const quad = new THREE.Mesh(quadGeo, quadsHeatMat);
      quad.position.set(0, -0.2, 0.022);
      hipG.add(quad);

      const kneeG = createLimbSegment(shinLen, 0.054, 0.038, skinMat, jointAccentMat, createdGeos);
      kneeG.position.y = -thighLen;

      const calf = new THREE.Mesh(calfGeo, skinMat);
      calf.scale.set(0.95, 1.65, 1.05);
      calf.position.set(0, -0.14, -0.018);
      calf.castShadow = true;
      kneeG.add(calf);

      const shoe = new THREE.Mesh(shoeGeo, shoeMat);
      shoe.rotation.x = Math.PI / 2;
      shoe.scale.set(1.0, 1.0, 0.72);
      shoe.position.set(0, -shinLen - 0.015, 0.048);
      shoe.castShadow = true;
      kneeG.add(shoe);

      hipG.add(kneeG);
      return { hipG, kneeG };
    };

    const { hipG: leftHipG, kneeG: leftKneeG } = buildLeg(-1);
    const { hipG: rightHipG, kneeG: rightKneeG } = buildLeg(1);
    pelvis.add(leftHipG, rightHipG);

    // Fault-Mode Joint Overload Halos (pulse red-orange on overloaded joints)
    const haloGeo = addGeo(new THREE.SphereGeometry(0.095, 18, 18));
    const faultHaloA = new THREE.Mesh(haloGeo, faultHaloMat);
    const faultHaloB = new THREE.Mesh(haloGeo, faultHaloMat);
    faultHaloA.visible = false;
    faultHaloB.visible = false;
    world.add(faultHaloA, faultHaloB);
    const tmpWorldPosA = new THREE.Vector3();
    const tmpWorldPosB = new THREE.Vector3();

    // ================= OPTIONAL CUSTOM .GLB MODEL LOADER (public/models/athlete.glb) =================
    let mixer: THREE.AnimationMixer | null = null;
    let glbModel: THREE.Group | null = null;
    const { loader: gltfLoader, dispose: disposeDraco } = createDracoGLTFLoader();
    const preferredGlbUrl = gender === 'female' ? './models/athlete-female.glb' : './models/athlete-male.glb';
    gltfLoader.load(
      preferredGlbUrl,
      (gltf) => {
        glbModel = gltf.scene;
        glbModel.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });
        athlete.visible = false;
        world.add(glbModel);
        if (gltf.animations && gltf.animations.length > 0) {
          mixer = new THREE.AnimationMixer(glbModel);
          const clip =
            gltf.animations.find((a) => a.name.toLowerCase().includes(activeStation)) || gltf.animations[0];
          mixer.clipAction(clip).play();
        }
        setCustomGlbLoaded(true);
      },
      undefined,
      () => {
        // No custom athlete.glb placed yet -> use skinned anatomical sculpture
        setCustomGlbLoaded(false);
      }
    );

    // ================= ANATOMICAL SKINNED 3D SCULPTURE (SAME MODEL AS MUSCLE MAP) =================
    let skinnedRig: SkinnedAthleteRig | null = null;
    let sculptureCancelled = false;
    loadAthleteSculpture()
      .then((sc) => {
        if (sculptureCancelled || glbModel) return;
        skinnedRig = createSkinnedAthleteRig(sc, isLightTheme, gender);
        world.add(skinnedRig.root);
        athlete.visible = false;
      })
      .catch(() => {
        // Graceful fallback to procedural figure if binary fails to load
      });

    // ================= ANIMATION LOOP =================
    let frameId = 0;
    let cycleSec = 0;
    let lastTime = performance.now();
    let isBgPaused = false;
    let isInView = true;
    const startLoop = () => {
      if (!frameId && isInView && !isBgPaused && !document.hidden) {
        lastTime = performance.now();
        frameId = requestAnimationFrame(animate);
      }
    };
    const stopLoop = () => {
      if (frameId) {
        cancelAnimationFrame(frameId);
        frameId = 0;
      }
    };
    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isInView = Boolean(entries[0]?.isIntersecting);
              if (isInView && !isBgPaused) startLoop();
              else stopLoop();
            },
            { threshold: 0.05 }
          )
        : null;
    io?.observe(container);
    const unsubscribeLifecycle = subscribeAppLifecycle((state) => {
      isBgPaused = state === 'background' || state === 'hidden';
      if (!isBgPaused && isInView) startLoop();
      else stopLoop();
    });
    const loadRatio = Math.max(0, Math.min(1, (localWeight - 60) / 140)); // 0 at <=60kg, 1 at >=200kg

    const setHeat = (mat: THREE.MeshStandardMaterial, intensity: number) => {
      const active = showHeatmapRef.current ? intensity : 0;
      mat.opacity = active * 0.72;
      mat.emissiveIntensity = active * 0.75;
    };

    const animate = (now: number) => {
      if (isBgPaused || !isInView || document.hidden) {
        frameId = 0;
        return;
      }
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (manualCycleRef.current !== null) {
        cycleSec = manualCycleRef.current;
      } else if (isPlayingRef.current) {
        const scaledDt = dt * playbackSpeedRef.current;
        cycleSec += scaledDt;
        mixer?.update(scaledDt);
      }

      const { rep, effort, stickingPoint, phaseLabel: curPhase } = evaluateFourPhaseRep(cycleSec);
      if (curPhase !== lastPhaseRef.current) {
        lastPhaseRef.current = curPhase;
        setPhaseLabel(curPhase);
      }

      // Staggered plate slide-on choreography with micro-overshoot & synchronized metallic clank
      const loadElapsedSec = (now - plateLoadStartMs) / 1000;
      if (loadElapsedSec < 2.2) {
        for (let pi = 0; pi < animatedPlates.length; pi++) {
          const ap = animatedPlates[pi];
          const localT = Math.max(0, Math.min(1, (loadElapsedSec - ap.delaySec) / 0.26));
          const ease =
            localT < 1
              ? 1 - Math.pow(1 - localT, 3) + Math.sin(localT * Math.PI) * 0.025 * (1 - localT)
              : 1;
          const curX = ap.startX + (ap.targetX - ap.startX) * Math.min(1.015, ease);
          ap.rightP.position.x = curX;
          ap.leftP.position.x = -curX;
          if (localT >= 0.96 && !ap.clanked) {
            ap.clanked = true;
          }
        }
        if (animatedCollar) {
          const cT = Math.max(0, Math.min(1, (loadElapsedSec - animatedCollar.delaySec) / 0.22));
          const cEase = 1 - Math.pow(1 - cT, 3);
          const colX = animatedCollar.startX + (animatedCollar.targetX - animatedCollar.startX) * cEase;
          animatedCollar.rCol.position.x = colX;
          animatedCollar.lCol.position.x = -colX;

          // Lever latch snaps shut right after collar seats
          const snapT = Math.max(0, Math.min(1, (loadElapsedSec - (animatedCollar.delaySec + 0.18)) / 0.12));
          const leverAngle = -0.95 + snapT * 1.15;
          animatedCollar.rLever.rotation.x = leverAngle;
          animatedCollar.lLever.rotation.x = leverAngle;
          if (snapT >= 0.95 && !animatedCollar.snapped) {
            animatedCollar.snapped = true;
          }
        }
      }

      // Realistic Bar Whip Physics (activates from 140+ kg, elastic flex + bottom/liftoff vibration)
      const whipLoad = localWeightRef.current >= 140 ? Math.min(1, (localWeightRef.current - 135) / 145) : 0;
      const bottomBounce = rep > 0.85 ? (rep - 0.85) / 0.15 : 0;
      const whipOsc = Math.sin(now * 0.032) * (0.015 * stickingPoint + 0.011 * bottomBounce);
      const whipAngle = whipLoad * (0.055 + stickingPoint * 0.05 + bottomBounce * 0.025 + whipOsc);
      rightEndPivot.rotation.z = -whipAngle;
      leftEndPivot.rotation.z = whipAngle;
      const microShake = (stickingPoint + bottomBounce * 0.4) * Math.max(whipLoad, loadRatio * 0.35) * Math.sin(now * 0.09) * 0.007;

      const isFault = techniqueModeRef.current === 'fault';
      const driftZ = Math.abs(barbellGroup.position.z - (activeStationRef.current === 'deadlift' ? 0.12 : activeStationRef.current === 'squat' ? -0.05 : -0.11));
      const isDrifting = isFault || driftZ > 0.085;
      barPathMat.color.setHex(isDrifting ? 0xf43f5e : 0x34d399);
      copRing.visible = showBarPathRef.current && activeStationRef.current !== 'bench';
      copRing.position.set(0, activeStationRef.current === 'deadlift' ? 0.076 : 0.008, barbellGroup.position.z);
      (copRing.material as THREE.MeshBasicMaterial).color.setHex(isDrifting ? 0xf43f5e : 0x34d399);

      let activeReadout: { label: string; pct: number }[] = [];

      // Phase-Dynamic Muscle Activation + Reference vs. Fault Kinematics
      if (activeStationRef.current === 'bench') {
        const pecInt = Math.min(1, (0.24 + rep * 0.76) * (0.55 + effort * 0.45));
        const deltInt = Math.min(1, (0.18 + stickingPoint * 0.62 + (1 - rep) * 0.3) * (0.5 + effort * 0.5));
        const triInt = Math.min(1, (0.14 + (1 - rep) * 0.86) * (0.48 + effort * 0.52));
        setHeat(pecsHeatMat, pecInt);
        setHeat(deltsHeatMat, deltInt);
        setHeat(tricepsHeatMat, triInt);
        setHeat(quadsHeatMat, 0);
        setHeat(glutesHeatMat, 0);
        setHeat(backHeatMat, 0);
        activeReadout = [
          { label: 'Грудь', pct: Math.round(pecInt * 100) },
          { label: 'Дельты', pct: Math.round(deltInt * 100) },
          { label: 'Трицепс', pct: Math.round(triInt * 100) },
        ];

        // Fault: hips lift off bench pad
        const hipLiftFault = isFault ? rep * 0.085 : 0;
        pelvis.position.set(0, 0.58 + hipLiftFault, 0.38);
        pelvis.rotation.set(-Math.PI / 2 + (isFault ? rep * 0.14 : 0), 0, 0);
        torso.rotation.set(0.03 - (isFault ? rep * 0.1 : 0), 0, 0);

        leftHipG.rotation.set(0.28, 0, -0.34);
        rightHipG.rotation.set(0.28, 0, 0.34);
        leftKneeG.rotation.set(1.25, 0, 0.18);
        rightKneeG.rotation.set(1.25, 0, -0.18);

        // Fault: bar drifts high toward neck + elbows flare to 90 deg
        const barY = 1.13 - rep * 0.39 + microShake;
        const barZ = isFault ? -0.14 - rep * 0.085 : -0.14 + rep * 0.05;
        barbellGroup.position.set(0, barY, barZ);

        const shoulderY = 0.593;
        const shoulderZ = -0.145;
        const localDy = -(barZ - shoulderZ);
        const localDz = barY - shoulderY;
        const dist = Math.min(upperArmLen + foreArmLen - 0.01, Math.max(0.14, Math.hypot(localDy, localDz)));
        const cosElbow = Math.max(
          -1,
          Math.min(1, (upperArmLen * upperArmLen + foreArmLen * foreArmLen - dist * dist) / (2 * upperArmLen * foreArmLen))
        );
        const elbowFlex = Math.PI - Math.acos(cosElbow);
        const cosAlpha = Math.max(
          -1,
          Math.min(1, (upperArmLen * upperArmLen + dist * dist - foreArmLen * foreArmLen) / (2 * upperArmLen * dist))
        );
        const alpha = Math.acos(cosAlpha);
        const rxTarget = Math.atan2(-localDz, -localDy);
        const upperArmPitch = rxTarget + alpha;
        const flareOut = isFault ? 0.58 + rep * 0.34 : 0.12 + rep * 0.16;

        leftShoulderG.rotation.set(upperArmPitch, 0, -flareOut);
        rightShoulderG.rotation.set(upperArmPitch, 0, flareOut);
        leftElbowG.rotation.set(-elbowFlex, 0, flareOut * (isFault ? 0.45 : 0.9));
        rightElbowG.rotation.set(-elbowFlex, 0, -flareOut * (isFault ? 0.45 : 0.9));

        if (isFault) {
          leftShoulderG.getWorldPosition(tmpWorldPosA);
          rightShoulderG.getWorldPosition(tmpWorldPosB);
          world.worldToLocal(tmpWorldPosA);
          world.worldToLocal(tmpWorldPosB);
          faultHaloA.position.copy(tmpWorldPosA);
          faultHaloB.position.copy(tmpWorldPosB);
          faultHaloA.visible = true;
          faultHaloB.visible = true;
        } else {
          faultHaloA.visible = false;
          faultHaloB.visible = false;
        }
      } else if (activeStationRef.current === 'hip_thrust') {
        const gluteInt = Math.min(1, (0.28 + (1 - rep) * 0.72) * (0.58 + effort * 0.42));
        const hamInt = Math.min(1, (0.22 + (1 - rep) * 0.56 + stickingPoint * 0.25) * (0.5 + effort * 0.5));
        const quadInt = Math.min(1, (0.16 + rep * 0.44) * effort);
        setHeat(pecsHeatMat, 0);
        setHeat(deltsHeatMat, 0);
        setHeat(tricepsHeatMat, 0);
        setHeat(quadsHeatMat, quadInt);
        setHeat(glutesHeatMat, gluteInt);
        setHeat(backHeatMat, isFault ? 0.75 : 0.15);
        activeReadout = [
          { label: 'Ягодицы', pct: Math.round(gluteInt * 100) },
          { label: 'Бицепс бедра', pct: Math.round(hamInt * 100) },
          { label: 'Квадрицепс', pct: Math.round(quadInt * 100) },
        ];

        const pelvisY = 0.46 - rep * 0.24;
        const pelvisZ = 0.09 - rep * 0.05;
        pelvis.position.set(0, pelvisY, pelvisZ);
        pelvis.rotation.set(-Math.PI / 2 + rep * 0.54, 0, 0);
        torso.rotation.set(0.06 - (isFault ? (1 - rep) * 0.22 : 0), 0, 0);

        leftHipG.rotation.set(0.25 + rep * 0.72, 0, -0.14);
        rightHipG.rotation.set(0.25 + rep * 0.72, 0, 0.14);
        leftKneeG.rotation.set(1.48 - rep * 0.18, 0, 0);
        rightKneeG.rotation.set(1.48 - rep * 0.18, 0, 0);

        leftShoulderG.rotation.set(0.45, 0, -0.25);
        rightShoulderG.rotation.set(0.45, 0, 0.25);
        leftElbowG.rotation.set(-0.35, 0, 0);
        rightElbowG.rotation.set(-0.35, 0, 0);

        barbellGroup.position.set(0, pelvisY + 0.115 + microShake, pelvisZ + 0.03);
        faultHaloA.visible = false;
        faultHaloB.visible = false;
      } else if (activeStationRef.current === 'squat') {
        const gluteInt = Math.min(1, (0.2 + rep * 0.8) * (0.55 + effort * 0.45));
        const quadInt = Math.min(1, (0.3 + rep * 0.38 + stickingPoint * 0.35) * (0.55 + effort * 0.45));
        const backInt = Math.min(1, (0.22 + rep * 0.5) * effort);
        setHeat(pecsHeatMat, 0);
        setHeat(deltsHeatMat, 0);
        setHeat(tricepsHeatMat, 0);
        setHeat(quadsHeatMat, quadInt);
        setHeat(glutesHeatMat, gluteInt);
        setHeat(backHeatMat, backInt);
        activeReadout = [
          { label: 'Квадрицепс', pct: Math.round(quadInt * 100) },
          { label: 'Ягодицы', pct: Math.round(gluteInt * 100) },
          { label: 'Спина', pct: Math.round(backInt * 100) },
        ];

        const hipDrop = rep * 0.42;
        const hipBack = -rep * 0.16;
        pelvis.position.set(0, 0.9 - hipDrop, hipBack);
        pelvis.rotation.set(0, 0, 0);

        const torsoLean = isFault ? 0.12 + rep * 0.78 : 0.08 + rep * 0.48;
        torso.rotation.set(torsoLean, 0, 0);

        const hipFlex = -rep * 1.28;
        const kneeFlex = rep * 1.65;
        // Fault: knee valgus (knees cave inward)
        const valgus = isFault ? rep * 0.26 : 0;
        leftHipG.rotation.set(hipFlex, 0, -0.14 + valgus);
        rightHipG.rotation.set(hipFlex, 0, 0.14 - valgus);
        leftKneeG.rotation.set(kneeFlex, 0, -valgus * 0.7);
        rightKneeG.rotation.set(kneeFlex, 0, valgus * 0.7);

        leftShoulderG.rotation.set(-0.35, 0, -0.85);
        rightShoulderG.rotation.set(-0.35, 0, 0.85);
        leftElbowG.rotation.set(-1.75, 0, 0.35);
        rightElbowG.rotation.set(-1.75, 0, -0.35);

        const barY = pelvis.position.y + Math.cos(torsoLean) * 0.48 + 0.08 + microShake;
        const barZ = pelvis.position.z + Math.sin(torsoLean) * 0.48 - 0.11 + (isFault ? rep * 0.1 : 0);
        barbellGroup.position.set(0, barY, barZ);

        if (isFault) {
          leftKneeG.getWorldPosition(tmpWorldPosA);
          rightKneeG.getWorldPosition(tmpWorldPosB);
          world.worldToLocal(tmpWorldPosA);
          world.worldToLocal(tmpWorldPosB);
          faultHaloA.position.copy(tmpWorldPosA);
          faultHaloB.position.copy(tmpWorldPosB);
          faultHaloA.visible = true;
          faultHaloB.visible = true;
        } else {
          faultHaloA.visible = false;
          faultHaloB.visible = false;
        }
      } else {
        const backInt = Math.min(1, (0.26 + rep * 0.74) * (0.55 + effort * 0.45));
        const quadInt = Math.min(1, (0.2 + rep * 0.68) * (0.5 + effort * 0.5));
        const gluteInt = Math.min(1, (0.18 + (1 - rep) * 0.82) * (0.55 + effort * 0.45));
        setHeat(pecsHeatMat, 0);
        setHeat(deltsHeatMat, 0);
        setHeat(tricepsHeatMat, 0);
        setHeat(quadsHeatMat, quadInt);
        setHeat(glutesHeatMat, gluteInt);
        setHeat(backHeatMat, backInt);
        activeReadout = [
          { label: 'Спина', pct: Math.round(backInt * 100) },
          { label: 'Ягодицы', pct: Math.round(gluteInt * 100) },
          { label: 'Ноги', pct: Math.round(quadInt * 100) },
        ];

        const floorBarY = platesRef.current.length > 0 ? Math.max(0.24, (PLATE_RADIUS_MAP[platesRef.current[0].weight] || 0.44) + 0.07) : 0.24;
        const lockoutBarY = 0.78;
        const barY = lockoutBarY - rep * (lockoutBarY - floorBarY) + microShake;
        const barZ = isFault ? 0.22 + rep * 0.15 : 0.22;
        barbellGroup.position.set(0, barY, barZ);

        const hipDrop = rep * 0.26;
        const hipBack = -rep * 0.22;
        pelvis.position.set(0, 0.9 - hipDrop, hipBack);
        pelvis.rotation.set(0, 0, 0);

        // Fault: excessive lumbar rounding / forward pitch
        const torsoLean = isFault ? 0.1 + rep * 1.16 : 0.05 + rep * 0.92;
        torso.rotation.set(torsoLean, 0, 0);

        leftHipG.rotation.set(-rep * 0.85, 0, -0.1);
        rightHipG.rotation.set(-rep * 0.85, 0, 0.1);
        leftKneeG.rotation.set(rep * 0.92, 0, 0);
        rightKneeG.rotation.set(rep * 0.92, 0, 0);

        leftShoulderG.rotation.set(-torsoLean + 0.08 + (isFault ? rep * 0.18 : 0), 0, -0.08);
        rightShoulderG.rotation.set(-torsoLean + 0.08 + (isFault ? rep * 0.18 : 0), 0, 0.08);
        leftElbowG.rotation.set(-0.04, 0, 0);
        rightElbowG.rotation.set(-0.04, 0, 0);

        if (isFault) {
          pelvis.getWorldPosition(tmpWorldPosA);
          world.worldToLocal(tmpWorldPosA);
          faultHaloA.position.set(tmpWorldPosA.x, tmpWorldPosA.y + 0.18, tmpWorldPosA.z - 0.08);
          faultHaloA.visible = true;
          faultHaloB.visible = false;
        } else {
          faultHaloA.visible = false;
          faultHaloB.visible = false;
        }
      }

      // Sync Skinned Anatomical Sculpture (same model as 3D Muscle Map) with exact 3D IK & welded barbell position
      if (skinnedRig) {
        const deadliftPlateFloorY =
          platesRef.current.length > 0 ? Math.max(0.38, (PLATE_RADIUS_MAP[platesRef.current[0].weight] || 0.44) + 0.072) : 0.38;
        const poseRes = skinnedRig.updatePose({
          station: activeStationRef.current,
          rep,
          isFault,
          barY: barbellGroup.position.y,
          barZ: barbellGroup.position.z,
          floorBarY: deadliftPlateFloorY,
        });
        barbellGroup.position.set(0, poseRes.barY + microShake, poseRes.barZ);
        if (isFault && poseRes.faultPosA) {
          world.worldToLocal(poseRes.faultPosA);
          faultHaloA.position.copy(poseRes.faultPosA);
          faultHaloA.visible = true;
          if (poseRes.faultPosB) {
            world.worldToLocal(poseRes.faultPosB);
            faultHaloB.position.copy(poseRes.faultPosB);
            faultHaloB.visible = true;
          } else {
            faultHaloB.visible = false;
          }
        }

        const muscleLoads: Partial<Record<MuscleGroupId, number>> = {};
        if (activeStationRef.current === 'bench') {
          muscleLoads.chest = Math.min(1, (0.24 + rep * 0.76) * (0.55 + effort * 0.45));
          muscleLoads.front_delts = Math.min(1, (0.18 + stickingPoint * 0.62 + (1 - rep) * 0.3) * (0.5 + effort * 0.5));
          muscleLoads.triceps = Math.min(1, (0.14 + (1 - rep) * 0.86) * (0.48 + effort * 0.52));
        } else if (activeStationRef.current === 'hip_thrust') {
          muscleLoads.glutes = Math.min(1, (0.3 + (1 - rep) * 0.7) * (0.6 + effort * 0.4));
          muscleLoads.hamstrings = Math.min(1, (0.24 + (1 - rep) * 0.54) * (0.5 + effort * 0.5));
          muscleLoads.quads = Math.min(1, (0.16 + rep * 0.42) * effort);
          muscleLoads.lower_back = isFault ? 0.72 : Math.min(1, 0.18 * effort);
          muscleLoads.core = Math.min(1, 0.28 * effort);
        } else if (activeStationRef.current === 'squat') {
          muscleLoads.quads = Math.min(1, (0.3 + rep * 0.38 + stickingPoint * 0.35) * (0.55 + effort * 0.45));
          muscleLoads.glutes = Math.min(1, (0.2 + rep * 0.8) * (0.55 + effort * 0.45));
          muscleLoads.lower_back = Math.min(1, (0.22 + rep * 0.5) * effort);
          muscleLoads.core = Math.min(1, 0.32 * effort);
        } else {
          muscleLoads.lower_back = Math.min(1, (0.26 + rep * 0.74) * (0.55 + effort * 0.45));
          muscleLoads.upper_back = Math.min(1, (0.2 + rep * 0.55) * effort);
          muscleLoads.lats = Math.min(1, (0.18 + rep * 0.5) * effort);
          muscleLoads.glutes = Math.min(1, (0.18 + (1 - rep) * 0.82) * (0.55 + effort * 0.45));
          muscleLoads.hamstrings = Math.min(1, (0.25 + rep * 0.7) * (0.5 + effort * 0.5));
          muscleLoads.quads = Math.min(1, (0.18 + rep * 0.52) * effort);
        }
        skinnedRig.updateMuscleHeatmap(muscleLoads, showHeatmapRef.current);
      }

      if (isFault) {
        const pulse = 0.34 + 0.26 * Math.sin(now * 0.011);
        faultHaloMat.opacity = pulse;
        const sc = 0.95 + 0.18 * Math.sin(now * 0.011);
        faultHaloA.scale.setScalar(sc);
        faultHaloB.scale.setScalar(sc);
      }

      // Throttled UI sync for timeline scrubber & live muscle tension readout (~8fps)
      if (now - lastUiSyncRef.current > 125) {
        lastUiSyncRef.current = now;
        if (manualCycleRef.current === null) {
          const pct = Math.round((((cycleSec % 3.7) + 3.7) % 3.7) / 3.7 * 100);
          setScrubPct(pct);
        }
        setMuscleReadout(activeReadout);
      }

      // Update 3D Bar Path Trajectory Trail
      const showPath = showBarPathRef.current;
      barPathLine.visible = showPath;
      barPathDot.visible = showPath;
      if (showPath) {
        const bx = barbellGroup.position.x;
        const by = barbellGroup.position.y;
        const bz = barbellGroup.position.z;
        barPathDot.position.set(bx, by, bz);

        if (!barPathInitialized) {
          for (let i = 0; i < BAR_PATH_POINTS; i++) {
            barPathPositions[i * 3] = bx;
            barPathPositions[i * 3 + 1] = by;
            barPathPositions[i * 3 + 2] = bz;
          }
          barPathInitialized = true;
        } else if (isPlayingRef.current) {
          for (let i = 0; i < BAR_PATH_POINTS - 1; i++) {
            barPathPositions[i * 3] = barPathPositions[(i + 1) * 3];
            barPathPositions[i * 3 + 1] = barPathPositions[(i + 1) * 3 + 1];
            barPathPositions[i * 3 + 2] = barPathPositions[(i + 1) * 3 + 2];
          }
          const last = (BAR_PATH_POINTS - 1) * 3;
          barPathPositions[last] = bx;
          barPathPositions[last + 1] = by;
          barPathPositions[last + 2] = bz;
        }
        (barPathGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      }

      // Studio Framing: 'macro' zooms in tightly onto the barbell & athlete's lift mechanics, 'quarter' shows full lift
      const isMacro = cameraPresetRef.current === 'macro';
      athlete.visible = !glbModel && !skinnedRig;
      const isHipThrust = activeStationRef.current === 'hip_thrust';
      const targetCamZ = isMacro ? (isHipThrust ? 2.15 : 3.25) : isHipThrust ? 3.05 : 4.85;
      const targetCamY = isMacro ? barbellGroup.position.y + 0.38 : isHipThrust ? 0.92 : 1.54;
      const targetLookY = isMacro ? barbellGroup.position.y * 0.65 + 0.2 : isHipThrust ? 0.36 : 0.86;
      camera.position.z += (targetCamZ - camera.position.z) * 0.1;
      camera.position.y += (targetCamY - camera.position.y) * 0.1;
      camera.lookAt(0, targetLookY, 0);

      // Highlight selected plate pair from 2D interactive sleeve diagram
      const hiIdx = highlightedPlateIdxRef.current;
      for (let pi = 0; pi < animatedPlates.length; pi++) {
        const ap = animatedPlates[pi];
        const targetScale = hiIdx === pi ? 1.075 : 1.0;
        const curS = ap.rightP.scale.y;
        const nextS = curS + (targetScale - curS) * 0.16;
        ap.rightP.scale.set(1, nextS, nextS);
        ap.leftP.scale.set(1, nextS, nextS);
      }

      const st = orbitRef.current;
      st.rotY += (st.targetRotY - st.rotY) * 0.12;
      st.rotX += (st.targetRotX - st.rotX) * 0.12;
      world.rotation.y = st.rotY;
      world.rotation.x = st.rotX;

      if (activeStationRef.current === 'squat' && rackUprights.length > 0) {
        world.updateMatrixWorld(true);
        let nearestIdx = -1;
        let nearestDistSq = Infinity;
        for (let r = 0; r < rackUprights.length; r++) {
          rackUprights[r].mesh.getWorldPosition(tmpWorldPosA);
          const dSq = tmpWorldPosA.distanceToSquared(camera.position);
          if (dSq < nearestDistSq) {
            nearestDistSq = dSq;
            nearestIdx = r;
          }
        }
        for (let r = 0; r < rackUprights.length; r++) {
          const targetOp = r === nearestIdx ? 0.16 : 0.94;
          rackUprights[r].mat.opacity += (targetOp - rackUprights[r].mat.opacity) * 0.14;
          rackUprights[r].mat.depthWrite = rackUprights[r].mat.opacity > 0.5;
        }
      }
      if (!contextLost && !document.hidden) renderer.render(scene, camera);
      frameId = requestAnimationFrame(animate);
    };

    frameId = requestAnimationFrame(animate);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 360;
      const h = container.clientHeight || 256;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      sculptureCancelled = true;
      renderer.domElement.removeEventListener('pointerdown', onPlatePointerDown);
      renderer.domElement.removeEventListener('pointerup', onPlatePointerUp);
      skinnedRig?.dispose();
      disposeDraco();
      io?.disconnect();
      unsubscribeLifecycle();
      cancelAnimationFrame(frameId);
      window.removeEventListener('resize', handleResize);
      envRT.dispose();
      syncStationVisibilityRef.current = null;
      rebuildPlatesRef.current = null;
      plateGeos.forEach((g) => g.dispose());
      plateMats.forEach((m) => m.dispose());
      plateTexs.forEach((t) => t.dispose());
      createdTextures.forEach((t) => t.dispose());
      createdGeos.forEach((g) => g.dispose());
      vaporGeo.dispose();
      vaporMat.dispose();
      createdMats.forEach((m) => m.dispose());
      renderer.domElement.removeEventListener('webglcontextlost', onWebglContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onWebglContextRestored);
      renderer.dispose();
      try {
        renderer.forceContextLoss();
      } catch {}
    };
  }, [gender]);

  const handlePointerDown = (e: React.PointerEvent) => {
    orbitRef.current.isDragging = true;
    orbitRef.current.lastX = e.clientX;
    orbitRef.current.lastY = e.clientY;
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!orbitRef.current.isDragging) return;
    const dx = e.clientX - orbitRef.current.lastX;
    const dy = e.clientY - orbitRef.current.lastY;
    orbitRef.current.lastX = e.clientX;
    orbitRef.current.lastY = e.clientY;
    orbitRef.current.targetRotY += dx * 0.012;
    orbitRef.current.targetRotX = Math.max(-0.2, Math.min(0.65, orbitRef.current.targetRotX + dy * 0.008));
  };

  const handlePointerUp = () => {
    orbitRef.current.isDragging = false;
  };

  const stationLabels: { id: ExerciseId; label: string }[] = [
    { id: 'bench', label: 'Жим' },
    { id: 'squat', label: 'Присед' },
    { id: 'deadlift', label: 'Становая' },
    { id: 'hip_thrust', label: 'Мостик' },
  ];
  const activeStationIdx = Math.max(0, stationLabels.findIndex((s) => s.id === activeStation));

  const getPlateHeightPx = (w: number): number => {
    if (w >= 25) return 38;
    if (w >= 20) return 35;
    if (w >= 15) return 31;
    if (w >= 10) return 27;
    if (w >= 5) return 22;
    return 18;
  };

  return (
    <div
      className={
        embedded
          ? 'relative select-none space-y-3'
          : 'slate-card slate-card-active rounded-[20px] p-4 relative overflow-hidden select-none space-y-3'
      }
    >
      {/* Luxury Minimalist Weight Header & Unified Stepper */}
      <div className="flex items-center justify-between gap-3 px-0.5">
        <div className="min-w-0">
          {!embedded && (
            <div className="text-[11px] font-medium luma-muted truncate mb-0.5">{title}</div>
          )}
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('medium', hapticsEnabled);
              setAssemblyTick((t) => t + 1);
            }}
            title="Нажми, чтобы повторить сборку блинов"
            className="flex items-baseline gap-1.5 text-left active:scale-[0.98] transition-transform"
          >
            <span className="font-mono tabular text-[32px] font-semibold tracking-[-0.04em] luma-title leading-none">
              <AnimatedNumber value={localWeight} />
            </span>
            <span className="text-xs font-medium luma-muted">кг</span>
            <span className="text-[11px] font-mono tabular luma-muted opacity-70 ml-1">
              +{perSideKg} / ст.
            </span>
          </button>
        </div>

        {/* Unified Hairline Stepper Pill */}
        <div className="inline-flex items-center rounded-full slate-well border border-white/[0.08] overflow-hidden shrink-0">
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              setLocalWeight((w) => Math.max(localBarbell, Number((w - 2.5).toFixed(1))));
              setHighlightedPlateIdx(null);
            }}
            aria-label="Убавить 2.5 кг"
            className="h-8 px-3 font-mono text-xs font-semibold luma-title hover:bg-white/[0.05] active:scale-90 transition-all"
          >
            −2.5
          </button>
          <span className="w-[1px] h-4 bg-current opacity-15" />
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              setLocalWeight((w) => Math.min(400, Number((w + 2.5).toFixed(1))));
              setHighlightedPlateIdx(null);
            }}
            aria-label="Добавить 2.5 кг"
            className="h-8 px-3 font-mono text-xs font-semibold luma-title hover:bg-white/[0.05] active:scale-90 transition-all"
          >
            +2.5
          </button>
        </div>
      </div>

      {/* Understated Monochrome Segmented Control (Жим / Присед / Становая / Мостик) */}
      <div className="slate-well rounded-full p-1 border border-white/[0.06] overflow-hidden">
        <div className="relative grid grid-cols-4">
          <div
            style={{
              width: `${100 / stationLabels.length}%`,
              transform: `translate3d(${activeStationIdx * 100}%, 0, 0)`,
            }}
            className="magnetic-pill absolute inset-y-0 left-0 px-0.5 pointer-events-none"
          >
            <div className="w-full h-full rounded-full ic-mono-pill-active" />
          </div>
          {stationLabels.map((st) => {
            const isAct = activeStation === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('medium', hapticsEnabled);
                  setActiveStation(st.id);
                }}
                className={`relative z-10 py-1.5 px-1 rounded-full text-[11px] sm:text-xs font-semibold truncate transition-colors ${
                  isAct ? 'luma-title' : 'luma-muted hover:opacity-100'
                }`}
              >
                {st.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Uncluttered Gallery 3D Viewport */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative ${
          compact ? 'h-60' : 'h-[272px]'
        } ic-zero-box-3d rounded-[22px] overflow-hidden cursor-grab active:cursor-grabbing touch-none`}
      >
        {webglReady ? (
          <div ref={mountRef} className="w-full h-full" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-xs luma-muted font-mono">
            3D-режим недоступен · {plates.map((p) => p.label).join(' + ') || 'Пустой гриф'}
          </div>
        )}

        {/* Top-Left Minimal Camera Angles */}
        <div className="absolute top-3 left-3 flex items-center gap-0.5 bg-black/45 backdrop-blur-md border border-white/[0.08] rounded-full p-0.5">
          {(
            [
              { id: 'macro', label: 'Макро' },
              { id: 'quarter', label: '3D' },
              { id: 'side', label: 'Сбоку' },
            ] as const
          ).map((cam) => (
            <button
              key={cam.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                NativeiOSBridge.haptic('light', hapticsEnabled);
                setCameraPreset(cam.id);
              }}
              className={`px-2.5 py-1 rounded-full text-[10px] font-medium transition-colors ${
                cameraPreset === cam.id
                  ? 'bg-white/90 text-[#0b0d11] font-semibold'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              {cam.label}
            </button>
          ))}
        </div>

        {/* Top-Right Subtle Phase Indicator (No heavy border clutter) */}
        <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-black/40 backdrop-blur-md font-mono tabular text-[10px] font-medium text-white/85 flex items-center gap-1.5 pointer-events-none">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              techniqueMode === 'fault' ? 'bg-[#ff5a1f]' : 'bg-[var(--ic-accent)]'
            }`}
          />
          <span>{phaseLabel}</span>
          {localWeight >= 140 && (
            <span className="text-[9px] ic-signal-text font-semibold">· WHIP</span>
          )}
        </div>

        {/* Bottom-Center Single Floating Apple-Style Control Dock */}
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-0.5 bg-black/55 backdrop-blur-xl border border-white/[0.09] rounded-full px-1 py-0.5 shadow-lg max-w-[94%]">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              NativeiOSBridge.haptic('light', hapticsEnabled);
              setIsPlaying((p) => {
                if (!p) manualCycleRef.current = null;
                return !p;
              });
            }}
            aria-label={isPlaying ? 'Пауза' : 'Воспроизвести'}
            className="w-6 h-6 rounded-full bg-white/[0.12] hover:bg-white/20 text-white text-[9px] flex items-center justify-center active:scale-90 transition-transform shrink-0"
          >
            {isPlaying ? <PauseIcon className="w-3 h-3" /> : <PlayIcon className="w-3 h-3 ml-0.5 fill-current" />}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              NativeiOSBridge.haptic('light', hapticsEnabled);
              setPlaybackSpeed((s) => (s === 1 ? 0.5 : s === 0.5 ? 1.5 : 1));
            }}
            className={`px-2 py-1 rounded-full font-mono tabular text-[10px] font-medium transition-colors shrink-0 ${
              playbackSpeed !== 1 ? 'ic-signal-text' : 'text-white/65 hover:text-white'
            }`}
          >
            {playbackSpeed}×
          </button>

          <span className="w-[1px] h-3.5 bg-white/15 mx-0.5 shrink-0" />

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              NativeiOSBridge.haptic('light', hapticsEnabled);
              setShowBarPath((v) => !v);
            }}
            className={`px-2 py-1 rounded-full text-[10px] font-medium transition-colors shrink-0 ${
              showBarPath ? 'text-white bg-white/[0.12]' : 'text-white/45 hover:text-white/80'
            }`}
          >
            Путь
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              NativeiOSBridge.haptic('light', hapticsEnabled);
              setShowHeatmap((v) => !v);
            }}
            className={`px-2 py-1 rounded-full text-[10px] font-medium transition-colors shrink-0 ${
              showHeatmap ? 'text-white bg-white/[0.12]' : 'text-white/45 hover:text-white/80'
            }`}
          >
            Мышцы
          </button>

          <span className="w-[1px] h-3.5 bg-white/15 mx-0.5 shrink-0" />

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              NativeiOSBridge.haptic('medium', hapticsEnabled);
              setTechniqueMode((m) => (m === 'reference' ? 'fault' : 'reference'));
            }}
            className={`px-2.5 py-1 rounded-full text-[10px] font-semibold transition-colors shrink-0 ${
              techniqueMode === 'fault'
                ? 'bg-[#ff5a1f] text-white'
                : 'text-white/75 hover:text-white'
            }`}
          >
            {techniqueMode === 'fault' ? 'Ошибка' : 'Эталон'}
          </button>
        </div>
      </div>

      {/* Sleek Hardware Timeline Scrubber + Live Muscle Telemetry */}
      <div className="px-1 space-y-2">
        <div className="flex items-center gap-3">
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={scrubPct}
            onChange={(e) => {
              const val = Number(e.target.value);
              setScrubPct(val);
              manualCycleRef.current = (val / 100) * 3.7;
              setIsPlaying(false);
            }}
            aria-label="Таймлайн повторения"
            className="ic-luxury-slider flex-1"
          />
          <span className="font-mono tabular text-[10px] luma-muted w-8 text-right shrink-0">
            {scrubPct}%
          </span>
        </div>

        {showHeatmap && muscleReadout.length > 0 && (
          <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono tabular">
            {muscleReadout.map((m) => (
              <div key={m.label} className="flex items-center gap-1.5 min-w-0">
                <span className="luma-muted truncate">{m.label}</span>
                <span className="luma-title font-semibold">{m.pct}%</span>
              </div>
            ))}
          </div>
        )}

        {techniqueMode === 'fault' && (
          <div className="px-3 py-2 rounded-xl bg-[#ff5a1f]/10 border border-[#ff5a1f]/25 text-[11px] text-[#ff8a65] leading-snug">
            {activeStation === 'bench'
              ? 'Ошибка: развод локтей на 90°, уход грифа к шее и отрыв таза — перегрузка плечевых суставов.'
              : activeStation === 'squat'
                ? 'Ошибка: завал коленей внутрь (вальгус) и сильный наклон корпуса — перегрузка коленных связок.'
                : activeStation === 'hip_thrust'
                  ? 'Ошибка: переразгибание поясницы в верхней точке и слишком далёкая постановка стоп — нагрузка уходит с ягодиц в поясницу.'
                  : 'Ошибка: округление поясницы и уход грифа от голеней — избыточная нагрузка на поясничный отдел.'}
          </div>
        )}
      </div>

      {/* Refined Brushed-Steel Sleeve Diagram & Barbell Weight Selector */}
      <div className="slate-well rounded-2xl p-3 space-y-2 border border-white/[0.05]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium luma-muted">
            Блины на сторону
          </span>
          <div className="inline-flex items-center gap-1">
            {[20, 15, 10].map((bw) => (
              <button
                key={bw}
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', hapticsEnabled);
                  setLocalBarbell(bw);
                  setLocalWeight((w) => Math.max(bw, w));
                  setHighlightedPlateIdx(null);
                }}
                className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-semibold transition-colors ${
                  localBarbell === bw
                    ? 'ic-mono-pill-active luma-title'
                    : 'luma-muted hover:opacity-100'
                }`}
              >
                {bw} кг
              </button>
            ))}
          </div>
        </div>

        <div className="relative h-11 flex items-center px-1.5">
          <div className="w-7 h-1.5 rounded-l-full bg-gradient-to-b from-white/35 to-white/15 shrink-0" />
          <div className="w-2 h-4 rounded-[3px] bg-gradient-to-b from-white/50 to-white/20 shrink-0 mr-1" />

          {plates.length === 0 ? (
            <div className="flex-1 flex items-center gap-2">
              <div className="h-2 flex-1 rounded-r-full bg-white/[0.12]" />
              <span className="font-mono text-[11px] luma-muted shrink-0">
                Пустой гриф · {localBarbell} кг
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-1 flex-1 overflow-x-auto no-scrollbar">
              {plates.map((p, idx) => {
                const isSelected = highlightedPlateIdx === idx;
                const hPx = getPlateHeightPx(p.weight);
                return (
                  <button
                    key={`${p.weight}-${idx}`}
                    type="button"
                    onClick={() => {
                      NativeiOSBridge.haptic('light', hapticsEnabled);
                      setHighlightedPlateIdx(isSelected ? null : idx);
                      if (!isSelected) {
                        orbitRef.current.targetRotY = 0.36;
                      }
                    }}
                    style={{
                      height: `${hPx}px`,
                      backgroundColor: p.color,
                      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.28), inset 0 -1px 0 rgba(0,0,0,0.25)',
                    }}
                    className={`min-w-[26px] px-1.5 rounded-[5px] flex items-center justify-center font-mono tabular text-[10px] font-bold transition-transform active:scale-95 shrink-0 ${
                      p.weight === 5 || p.weight === 1.25 ? 'text-[#0b0d11]' : 'text-white'
                    } ${
                      isSelected
                        ? 'ring-2 ring-white ring-offset-2 ring-offset-[#111318] scale-105'
                        : 'opacity-[0.92] hover:opacity-100'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
              <div className="w-2 h-4 rounded-[3px] bg-gradient-to-b from-white/45 to-white/20 shrink-0 ml-0.5" />
              <div className="h-1.5 flex-1 min-w-[16px] rounded-r-full bg-white/[0.12]" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
