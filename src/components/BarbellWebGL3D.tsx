import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { NativeiOSBridge } from '../engine/iosBridge';
import { subscribeAppLifecycle } from '../utils/ios-lifecycle';
import { calculatePlatesPerSide } from '../engine/math';
import { ExerciseId, PlateSpec } from '../types';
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
}

type LiftPhaseLabel = 'Опускание' | 'Пауза' | 'Взрыв' | 'Локаут';

const PLATE_RADIUS_MAP: Record<number, number> = {
  25: 0.45,
  20: 0.44,
  15: 0.38,
  10: 0.33,
  5: 0.27,
  2.5: 0.21,
  1.25: 0.17,
};

const PLATE_THICKNESS_MAP: Record<number, number> = {
  25: 0.068,
  20: 0.06,
  15: 0.052,
  10: 0.045,
  5: 0.036,
  2.5: 0.03,
  1.25: 0.025,
};

function detectExerciseFromTitle(title: string): ExerciseId {
  const lower = title.toLowerCase();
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

function createPlateLabelTexture(label: string, bgColor: string, lightText: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(0,0,0,0.38)';
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.arc(128, 128, 115, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.24)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(128, 128, 52, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = lightText ? '#F8FAFC' : '#090D16';
  ctx.font = '800 36px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 44);
  ctx.fillText('KG', 128, 212);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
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
  jointMat: THREE.Material,
  geos: THREE.BufferGeometry[]
): THREE.Group {
  const g = new THREE.Group();
  const jointGeo = new THREE.SphereGeometry(topR * 1.04, 18, 18);
  // Sculpted anatomical muscle-belly profile (joint -> belly -> distal taper)
  const bellyR = Math.max(topR, botR) * 1.14;
  const pts = [
    new THREE.Vector2(botR * 0.92, -length),
    new THREE.Vector2(botR * 1.02, -length * 0.82),
    new THREE.Vector2((botR + bellyR) * 0.52, -length * 0.56),
    new THREE.Vector2(bellyR, -length * 0.30),
    new THREE.Vector2(topR * 1.03, -length * 0.08),
    new THREE.Vector2(topR * 0.94, 0),
  ];
  const segGeo = new THREE.LatheGeometry(pts, 20);
  geos.push(jointGeo, segGeo);

  const joint = new THREE.Mesh(jointGeo, jointMat);
  joint.castShadow = true;
  const seg = new THREE.Mesh(segGeo, mat);
  seg.castShadow = true;
  g.add(joint, seg);
  return g;
}

export const BarbellWebGL3D: React.FC<BarbellWebGL3DProps> = ({
  targetWeight,
  barbellWeight = 20,
  title,
  exerciseType,
  hapticsEnabled,
  soundEnabled = true,
  compact = false,
  embedded = false,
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
  const [customGlbLoaded, setCustomGlbLoaded] = useState<boolean>(false);
  const [localWeight, setLocalWeight] = useState<number>(targetWeight);
  const [localBarbell, setLocalBarbell] = useState<number>(barbellWeight);
  const [highlightedPlateIdx, setHighlightedPlateIdx] = useState<number | null>(null);

  useEffect(() => {
    setLocalWeight(targetWeight);
  }, [targetWeight]);

  useEffect(() => {
    setLocalBarbell(barbellWeight);
  }, [barbellWeight]);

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
      orbitRef.current.targetRotY = activeStation === 'bench' ? 0.68 : 0.56;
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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 1.5 : 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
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
    scene.background = new THREE.Color(0x07080a);
    scene.fog = new THREE.FogExp2(0x07080a, 0.085);

    // Realistic IBL metallic reflections via RoomEnvironment
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;

    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 100);
    camera.position.set(0, 1.48, 4.85);
    camera.lookAt(0, 0.86, 0);

    // Optional Post-Processing Subtle Studio Bloom
    let composer: EffectComposer | null = null;
    try {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.16, 0.35, 0.9);
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    } catch {
      composer = null;
    }

    // Nike / Apple Studio Three-Point + Overhead Pool Lighting
    scene.add(new THREE.AmbientLight(0xe2e8f0, 0.35));

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.0);
    keyLight.position.set(3.6, 6.8, 4.4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 16;
    keyLight.shadow.camera.left = -2.8;
    keyLight.shadow.camera.right = 2.8;
    keyLight.shadow.camera.top = 2.8;
    keyLight.shadow.camera.bottom = -2.8;
    keyLight.shadow.bias = -0.0006;
    scene.add(keyLight);

    const topSpot = new THREE.SpotLight(0xf8fafc, 18, 12, Math.PI / 4.2, 0.72, 1.4);
    topSpot.position.set(0, 5.2, 0.4);
    topSpot.target.position.set(0, 0.3, 0);
    scene.add(topSpot, topSpot.target);

    const rimLight = new THREE.DirectionalLight(0xc8f550, 0.95);
    rimLight.position.set(-4.8, 3.8, -4.2);
    scene.add(rimLight);

    const coolFill = new THREE.DirectionalLight(0xe2e8f0, 0.72);
    coolFill.position.set(3.2, 1.6, -3.2);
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
        color: 0x9ca3af,
        metalness: 0.9,
        roughness: 0.3,
        bumpMap: knurlTex,
        bumpScale: 0.014,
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

    // Premium Satin Dark Titanium Mannequin Materials (MeshPhysicalMaterial + Clearcoat)
    const suitMat = addMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x2c313d,
        metalness: 0.68,
        roughness: 0.26,
        clearcoat: 0.65,
        clearcoatRoughness: 0.18,
      })
    );
    const shortsMat = addMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x14161c,
        metalness: 0.25,
        roughness: 0.52,
        clearcoat: 0.18,
        clearcoatRoughness: 0.45,
      })
    );
    const skinMat = addMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x525868,
        metalness: 0.58,
        roughness: 0.3,
        clearcoat: 0.5,
        clearcoatRoughness: 0.24,
      })
    );
    const shoeMat = addMat(new THREE.MeshStandardMaterial({ color: 0x111216, metalness: 0.22, roughness: 0.62 }));
    const visorMat = addMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x050608,
        metalness: 0.92,
        roughness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
      })
    );
    const jointAccentMat = addMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x5c6070,
        metalness: 0.72,
        roughness: 0.24,
        clearcoat: 0.4,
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
    const tricepsHeatMat = makeHeatMat();
    const quadsHeatMat = makeHeatMat();
    const glutesHeatMat = makeHeatMat();
    const backHeatMat = makeHeatMat();

    // Root World Pivot
    const world = new THREE.Group();
    world.position.y = -0.15;
    scene.add(world);

    // Seamless Infinite Studio Floor (fades smoothly into #090a0c fog, no cut-out disc)
    const studioFloorMat = addMat(
      new THREE.MeshStandardMaterial({
        map: studioFloorTex,
        roughness: 0.82,
        metalness: 0.08,
      })
    );
    const studioFloor = new THREE.Mesh(addGeo(new THREE.PlaneGeometry(18, 18)), studioFloorMat);
    studioFloor.rotation.x = -Math.PI / 2;
    studioFloor.position.y = 0;
    studioFloor.receiveShadow = true;
    world.add(studioFloor);

    // Subtle hairline calibration ring on studio floor
    const floorRing = new THREE.Mesh(
      addGeo(new THREE.RingGeometry(1.78, 1.805, 72)),
      addMat(new THREE.MeshBasicMaterial({ color: 0xc8f550, transparent: true, opacity: 0.16, side: THREE.DoubleSide }))
    );
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = 0.003;
    world.add(floorRing);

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
    let animatedCollar: { rCol: THREE.Group; lCol: THREE.Group; targetX: number; startX: number; delaySec: number } | null = null;
    const plateLoadStartMs = performance.now();

    let plateOffset = 0.05;
    plates.forEach((plate: PlateSpec, plateIdx: number) => {
      const r = PLATE_RADIUS_MAP[plate.weight] || 0.3;
      const th = PLATE_THICKNESS_MAP[plate.weight] || 0.045;
      const lightText = plate.weight !== 5 && plate.weight !== 1.25;
      const tex = createPlateLabelTexture(plate.label, plate.color, lightText);
      createdTextures.push(tex);

      const rimMat = addMat(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(plate.edge),
          roughness: 0.48,
          metalness: 0.14,
        })
      );
      const faceMat = addMat(
        new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.36,
          metalness: 0.12,
        })
      );

      // Slightly recessed core disc so outer lip stands proud like a real Eleiko/IPF plate
      const innerDiscGeo = addGeo(new THREE.CylinderGeometry(r * 0.94, r * 0.94, th * 0.78, 36));
      innerDiscGeo.rotateZ(Math.PI / 2);

      // Rounded outer rubber bumper tire
      const outerLipGeo = addGeo(new THREE.TorusGeometry(r - th * 0.34, th * 0.48, 12, 36));
      outerLipGeo.rotateY(Math.PI / 2);

      // Brushed steel center hub insert
      const hubGeo = addGeo(new THREE.CylinderGeometry(0.068, 0.068, th * 0.92, 22));
      hubGeo.rotateZ(Math.PI / 2);

      const buildPlateMesh = () => {
        const pg = new THREE.Group();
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

    // Competition Lever-Lock Collars
    if (plates.length > 0) {
      const colBodyGeo = addGeo(new THREE.CylinderGeometry(0.056, 0.056, 0.048, 20));
      colBodyGeo.rotateZ(Math.PI / 2);
      const leverGeo = addGeo(new THREE.BoxGeometry(0.022, 0.065, 0.022));

      const buildCollar = () => {
        const cg = new THREE.Group();
        const body = new THREE.Mesh(colBodyGeo, darkSteelMat);
        body.castShadow = true;
        const lever = new THREE.Mesh(leverGeo, neonTrimMat);
        lever.position.set(0, 0.06, 0.015);
        lever.rotation.x = 0.25;
        cg.add(body, lever);
        return cg;
      };

      const colTargetX = plateOffset + 0.03;
      const colStartX = colTargetX + 0.28;
      const rCol = buildCollar();
      rCol.position.x = colStartX;
      const lCol = buildCollar();
      lCol.position.x = -colStartX;
      rightEndPivot.add(rCol);
      leftEndPivot.add(lCol);
      animatedCollar = {
        rCol,
        lCol,
        targetX: colTargetX,
        startX: colStartX,
        delaySec: plates.length * 0.055 + 0.04,
      };
    }

    // Calibrated Studio Floor Grid (Architectural Telemetry Reference)
    const floorGrid = new THREE.GridHelper(9.6, 24, 0x262b36, 0x151820);
    floorGrid.position.y = 0.002;
    if (Array.isArray(floorGrid.material)) {
      floorGrid.material.forEach((m) => {
        m.transparent = true;
        m.opacity = 0.32;
        addMat(m);
      });
    } else {
      floorGrid.material.transparent = true;
      floorGrid.material.opacity = 0.32;
      addMat(floorGrid.material);
    }
    world.add(floorGrid);

    // Keynote Studio Concentric Pedestal Rings
    const outerStageRing = new THREE.Mesh(
      addGeo(new THREE.RingGeometry(1.78, 1.805, 72)),
      addMat(
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.12,
          side: THREE.DoubleSide,
        })
      )
    );
    outerStageRing.rotation.x = -Math.PI / 2;
    outerStageRing.position.y = 0.004;
    world.add(outerStageRing);

    const innerStageRing = new THREE.Mesh(
      addGeo(new THREE.RingGeometry(1.62, 1.635, 72)),
      addMat(
        new THREE.MeshBasicMaterial({
          color: 0xc8f550,
          transparent: true,
          opacity: 0.22,
          side: THREE.DoubleSide,
        })
      )
    );
    innerStageRing.rotation.x = -Math.PI / 2;
    innerStageRing.position.y = 0.005;
    world.add(innerStageRing);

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

    // ================= BUILD STATION EQUIPMENT =================
    if (activeStation === 'bench') {
      const benchGroup = new THREE.Group();
      world.add(benchGroup);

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
    } else if (activeStation === 'squat') {
      const rackGroup = new THREE.Group();
      world.add(rackGroup);

      const postGeo = addGeo(new THREE.BoxGeometry(0.08, 2.25, 0.08));
      const postPositions: [number, number][] = [
        [-0.64, -0.45],
        [0.64, -0.45],
        [-0.64, 0.45],
        [0.64, 0.45],
      ];
      postPositions.forEach(([px, pz]) => {
        const post = new THREE.Mesh(postGeo, darkSteelMat);
        post.position.set(px, 1.125, pz);
        post.castShadow = true;
        rackGroup.add(post);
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
    } else {
      const platGroup = new THREE.Group();
      world.add(platGroup);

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

    // Subtle Spine Accent Line (Back)
    const spineAccent = new THREE.Mesh(addGeo(new THREE.CapsuleGeometry(0.012, 0.26, 8, 12)), neonTrimMat);
    spineAccent.position.set(0, 0.28, -0.118);
    torso.add(spineAccent);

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

    const visor = new THREE.Mesh(addGeo(new THREE.CylinderGeometry(0.098, 0.094, 0.042, 24, 1, false, -Math.PI * 0.35, Math.PI * 0.7)), visorMat);
    visor.position.set(0, 0.015, 0.015);
    headGroup.add(visor);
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

    // ================= OPTIONAL CUSTOM .GLB MODEL LOADER (public/models/athlete.glb) =================
    let mixer: THREE.AnimationMixer | null = null;
    let glbModel: THREE.Group | null = null;
    const gltfLoader = new GLTFLoader();
    gltfLoader.load(
      './models/athlete.glb',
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
        // No custom athlete.glb placed yet -> silently keep procedural cyber-athlete
        setCustomGlbLoaded(false);
      }
    );

    // ================= ANIMATION LOOP =================
    let frameId = 0;
    let cycleSec = 0;
    let lastTime = performance.now();
    let isBgPaused = false;
    let isInView = true;
    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isInView = Boolean(entries[0]?.isIntersecting);
              if (isInView) lastTime = performance.now();
            },
            { threshold: 0.05 }
          )
        : null;
    io?.observe(container);
    const unsubscribeLifecycle = subscribeAppLifecycle((state) => {
      isBgPaused = state === 'background' || state === 'hidden';
      if (!isBgPaused) {
        lastTime = performance.now();
      }
    });
    const loadRatio = Math.max(0, Math.min(1, (localWeight - 60) / 140)); // 0 at <=60kg, 1 at >=200kg

    const setHeat = (mat: THREE.MeshStandardMaterial, intensity: number) => {
      const active = showHeatmapRef.current ? intensity : 0;
      mat.opacity = active * 0.72;
      mat.emissiveIntensity = active * 0.75;
    };

    const animate = (now: number) => {
      if (isBgPaused || !isInView) {
        frameId = requestAnimationFrame(animate);
        return;
      }
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (isPlayingRef.current) {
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
      if (loadElapsedSec < 2.0) {
        for (let pi = 0; pi < animatedPlates.length; pi++) {
          const ap = animatedPlates[pi];
          const localT = Math.max(0, Math.min(1, (loadElapsedSec - ap.delaySec) / 0.26));
          // Ease-out with tiny damped contact bounce at end
          const ease =
            localT < 1
              ? 1 - Math.pow(1 - localT, 3) + Math.sin(localT * Math.PI) * 0.025 * (1 - localT)
              : 1;
          const curX = ap.startX + (ap.targetX - ap.startX) * Math.min(1.015, ease);
          ap.rightP.position.x = curX;
          ap.leftP.position.x = -curX;
          if (localT >= 0.96 && !ap.clanked) {
            ap.clanked = true;
            if (pi === 0 || pi === animatedPlates.length - 1) {
              NativeiOSBridge.playPlateClank(soundEnabled, 0.72 + pi * 0.08);
            }
          }
        }
        if (animatedCollar) {
          const cT = Math.max(0, Math.min(1, (loadElapsedSec - animatedCollar.delaySec) / 0.22));
          const cEase = 1 - Math.pow(1 - cT, 3);
          const colX = animatedCollar.startX + (animatedCollar.targetX - animatedCollar.startX) * cEase;
          animatedCollar.rCol.position.x = colX;
          animatedCollar.lCol.position.x = -colX;
        }
      }

      // Heavy-weight barbell whip & sticking-point micro-vibration
      const whipAngle = loadRatio * (0.045 + stickingPoint * 0.045 + Math.sin(now * 0.025) * 0.008 * effort);
      rightEndPivot.rotation.z = -whipAngle;
      leftEndPivot.rotation.z = whipAngle;
      const microShake = stickingPoint * loadRatio * Math.sin(now * 0.09) * 0.006;

      // Update Muscle Heatmap intensity per exercise
      if (activeStation === 'bench') {
        setHeat(pecsHeatMat, effort * 0.65);
        setHeat(tricepsHeatMat, effort * 0.55);
        setHeat(quadsHeatMat, 0);
        setHeat(glutesHeatMat, 0);
        setHeat(backHeatMat, 0);

        // Athlete lies flat on bench pad (pad top y = 0.51, front edge z = 0.56)
        pelvis.position.set(0, 0.58, 0.38);
        pelvis.rotation.set(-Math.PI / 2, 0, 0);
        torso.rotation.set(0.03, 0, 0);

        // Legs splay cleanly around front edge of bench, shins go straight down to floor (no clipping)
        leftHipG.rotation.set(0.28, 0, -0.34);
        rightHipG.rotation.set(0.28, 0, 0.34);
        leftKneeG.rotation.set(1.25, 0, 0.18);
        rightKneeG.rotation.set(1.25, 0, -0.18);

        // Barbell travels directly over chest (shoulders are at world y ~ 0.59, z ~ -0.14)
        const barY = 1.13 - rep * 0.39 + microShake;
        const barZ = -0.14 + rep * 0.05;
        barbellGroup.position.set(0, barY, barZ);

        // Exact 2-bone analytical IK in torso local space (pelvis rotated -PI/2 around X: local +Z = world UP, local +Y = world -Z)
        const shoulderY = 0.593;
        const shoulderZ = -0.145;
        // Convert world delta (bar - shoulder) into torso local YZ plane:
        // local_dy (towards head) = -(barZ - shoulderZ), local_dz (UP) = (barY - shoulderY)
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
        // Arm at rest points along local -Y; rotation.x by rx gives (0, -cos(rx), -sin(rx))
        const rxTarget = Math.atan2(-localDz, -localDy);
        const upperArmPitch = rxTarget + alpha; // negative angle -> points UP towards barbell!
        const flareOut = 0.12 + rep * 0.16;

        leftShoulderG.rotation.set(upperArmPitch, 0, -flareOut);
        rightShoulderG.rotation.set(upperArmPitch, 0, flareOut);
        leftElbowG.rotation.set(-elbowFlex, 0, flareOut * 0.9);
        rightElbowG.rotation.set(-elbowFlex, 0, -flareOut * 0.9);
      } else if (activeStation === 'squat') {
        setHeat(pecsHeatMat, 0);
        setHeat(tricepsHeatMat, 0);
        setHeat(quadsHeatMat, effort);
        setHeat(glutesHeatMat, effort * 0.9);
        setHeat(backHeatMat, effort * 0.45);

        const hipDrop = rep * 0.42;
        const hipBack = -rep * 0.16;
        pelvis.position.set(0, 0.9 - hipDrop, hipBack);
        pelvis.rotation.set(0, 0, 0);

        const torsoLean = 0.08 + rep * 0.48;
        torso.rotation.set(torsoLean, 0, 0);

        const hipFlex = -rep * 1.28;
        const kneeFlex = rep * 1.65;
        leftHipG.rotation.set(hipFlex, 0, -0.14);
        rightHipG.rotation.set(hipFlex, 0, 0.14);
        leftKneeG.rotation.set(kneeFlex, 0, 0);
        rightKneeG.rotation.set(kneeFlex, 0, 0);

        leftShoulderG.rotation.set(-0.35, 0, -0.85);
        rightShoulderG.rotation.set(-0.35, 0, 0.85);
        leftElbowG.rotation.set(-1.75, 0, 0.35);
        rightElbowG.rotation.set(-1.75, 0, -0.35);

        const barY = pelvis.position.y + Math.cos(torsoLean) * 0.48 + 0.08 + microShake;
        const barZ = pelvis.position.z + Math.sin(torsoLean) * 0.48 - 0.11;
        barbellGroup.position.set(0, barY, barZ);
      } else {
        setHeat(pecsHeatMat, 0);
        setHeat(tricepsHeatMat, 0);
        setHeat(quadsHeatMat, effort * 0.55);
        setHeat(glutesHeatMat, effort * 0.95);
        setHeat(backHeatMat, effort);

        const floorBarY = plates.length > 0 ? Math.max(0.24, (PLATE_RADIUS_MAP[plates[0].weight] || 0.44) + 0.07) : 0.24;
        const lockoutBarY = 0.78;
        const barY = lockoutBarY - rep * (lockoutBarY - floorBarY) + microShake;
        barbellGroup.position.set(0, barY, 0.22);

        const hipDrop = rep * 0.26;
        const hipBack = -rep * 0.22;
        pelvis.position.set(0, 0.9 - hipDrop, hipBack);
        pelvis.rotation.set(0, 0, 0);

        const torsoLean = 0.05 + rep * 0.92;
        torso.rotation.set(torsoLean, 0, 0);

        leftHipG.rotation.set(-rep * 0.85, 0, -0.1);
        rightHipG.rotation.set(-rep * 0.85, 0, 0.1);
        leftKneeG.rotation.set(rep * 0.92, 0, 0);
        rightKneeG.rotation.set(rep * 0.92, 0, 0);

        leftShoulderG.rotation.set(-torsoLean + 0.08, 0, -0.08);
        rightShoulderG.rotation.set(-torsoLean + 0.08, 0, 0.08);
        leftElbowG.rotation.set(-0.04, 0, 0);
        rightElbowG.rotation.set(-0.04, 0, 0);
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
      athlete.visible = !glbModel;
      const targetCamZ = isMacro ? 3.25 : 4.85;
      const targetCamY = isMacro ? barbellGroup.position.y + 0.45 : 1.54;
      const targetLookY = isMacro ? barbellGroup.position.y * 0.65 + 0.25 : 0.86;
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

      if (composer) {
        composer.render();
      } else {
        if (!contextLost && !document.hidden) renderer.render(scene, camera);
      }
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
      composer?.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      io?.disconnect();
      unsubscribeLifecycle();
      cancelAnimationFrame(frameId);
      window.removeEventListener('resize', handleResize);
      envRT.dispose();
      pmremGenerator.dispose();
      createdTextures.forEach((t) => t.dispose());
      createdGeos.forEach((g) => g.dispose());
      createdMats.forEach((m) => m.dispose());
      composer?.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onWebglContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onWebglContextRestored);
      renderer.dispose();
    };
  }, [activeStation, plates, localWeight, assemblyTick]);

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
      {/* Clean Telemetry Header (Zero Duplicate Title when Embedded in BottomSheet) */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          {!embedded && (
            <div className="text-xs font-medium luma-muted truncate mb-0.5">{title}</div>
          )}
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('medium', hapticsEnabled);
              setAssemblyTick((t) => t + 1);
            }}
            title="Нажми, чтобы повторить сборку блинов"
            className="flex items-baseline gap-1.5 text-left active:scale-95 transition-transform"
          >
            <span className="font-mono tabular text-[28px] font-bold tracking-[-0.035em] luma-title leading-none">
              <AnimatedNumber value={localWeight} />
            </span>
            <span className="text-xs font-medium luma-muted">кг</span>
            <span className="text-[11px] font-mono tabular luma-muted ml-1">
              (+<AnimatedNumber value={perSideKg} /> / ст.)
            </span>
          </button>
        </div>

        {/* Live Weight Quick Adjust (-2.5 / +2.5 kg) */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              setLocalWeight((w) => Math.max(localBarbell, Number((w - 2.5).toFixed(1))));
              setHighlightedPlateIdx(null);
            }}
            aria-label="Убавить 2.5 кг"
            className="h-8 px-2.5 rounded-xl luma-surface-tile font-mono text-xs font-semibold active:scale-90 transition-transform"
          >
            −2.5
          </button>
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              setLocalWeight((w) => Math.min(400, Number((w + 2.5).toFixed(1))));
              setHighlightedPlateIdx(null);
            }}
            aria-label="Добавить 2.5 кг"
            className="h-8 px-2.5 rounded-xl luma-surface-tile font-mono text-xs font-semibold active:scale-90 transition-transform"
          >
            +2.5
          </button>
        </div>
      </div>

      {/* Unified iOS Segmented Control (Жим / Присед / Становая) */}
      <div className="slate-well rounded-xl p-1">
        <div className="relative grid grid-cols-3">
          <div
            style={{
              width: '33.3333%',
              transform: `translate3d(${activeStationIdx * 100}%, 0, 0)`,
            }}
            className="magnetic-pill absolute inset-y-0 left-0 px-0.5 pointer-events-none"
          >
            <div className="w-full h-full rounded-lg luma-primary-btn shadow-sm" />
          </div>
          {stationLabels.map((st) => {
            const isAct = activeStation === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('medium', hapticsEnabled);
                  NativeiOSBridge.playPlateClank(soundEnabled, st.id === 'deadlift' ? 0.85 : 1.05);
                  setActiveStation(st.id);
                }}
                className={`relative z-10 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  isAct ? 'text-[var(--ic-accent-fg)]' : 'luma-muted hover:opacity-100'
                }`}
              >
                {st.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Studio 3D Viewport */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className={`relative ${
          compact ? 'h-56' : 'h-64'
        } rounded-2xl overflow-hidden bg-[#07080a] border border-white/[0.07] cursor-grab active:cursor-grabbing touch-none`}
      >
        {webglReady ? (
          <div ref={mountRef} className="w-full h-full" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-xs luma-muted font-mono">
            3D WebGL недоступен · {plates.map((p) => p.label).join(' + ') || 'Пустой гриф'}
          </div>
        )}

        {/* Frosted Camera Preset Bar (Макро / 3D / Сбоку / Спереди) */}
        <div className="absolute top-2.5 left-2.5 flex items-center gap-0.5 bg-black/55 backdrop-blur-md border border-white/10 rounded-full p-0.5">
          {(
            [
              { id: 'macro', label: 'Макро' },
              { id: 'quarter', label: '3D' },
              { id: 'side', label: 'Сбоку' },
              { id: 'front', label: 'Спереди' },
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
              className={`px-2.5 py-1 rounded-full text-[10px] font-semibold transition-colors ${
                cameraPreset === cam.id
                  ? 'bg-white text-[#0b0d11]'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              {cam.label}
            </button>
          ))}
        </div>

        {/* Phase & Whip Telemetry Pill */}
        <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/12 font-mono tabular text-[10px] font-semibold text-[#c8f550] flex items-center gap-1.5 pointer-events-none">
          <span className="w-1.5 h-1.5 rounded-full bg-[#c8f550]" />
          <span>{phaseLabel}</span>
          <span className="text-white/35">·</span>
          <span className="text-white/75">{Math.round(localWeight)}kg</span>
        </div>

        {/* Clean Frosted Bottom HUD Controls */}
        <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1 bg-black/55 backdrop-blur-md border border-white/10 rounded-full p-0.5">
          {cameraPreset !== 'macro' && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  NativeiOSBridge.haptic('light', hapticsEnabled);
                  setShowBarPath((v) => !v);
                }}
                className={`px-2.5 py-1 rounded-full text-[10px] font-medium transition-colors ${
                  showBarPath ? 'bg-white/15 text-white' : 'text-white/45 hover:text-white/80'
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
                className={`px-2.5 py-1 rounded-full text-[10px] font-medium transition-colors ${
                  showHeatmap ? 'bg-white/15 text-white' : 'text-white/45 hover:text-white/80'
                }`}
              >
                Мышцы
              </button>
            </>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              NativeiOSBridge.haptic('light', hapticsEnabled);
              setPlaybackSpeed((s) => (s === 1 ? 0.5 : s === 0.5 ? 1.5 : 1));
            }}
            title="Скорость анимации"
            className={`px-2 py-1 rounded-full font-mono tabular text-[10px] font-semibold transition-colors active:scale-90 ${
              playbackSpeed !== 1 ? 'bg-[#c8f550] text-[#0b0d11]' : 'text-white/70 hover:text-white'
            }`}
          >
            {playbackSpeed}×
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              NativeiOSBridge.haptic('light', hapticsEnabled);
              setIsPlaying((p) => !p);
            }}
            aria-label={isPlaying ? 'Пауза' : 'Воспроизвести'}
            className="w-7 h-6 rounded-full bg-white/12 hover:bg-white/20 text-white text-[10px] flex items-center justify-center active:scale-90 transition-transform"
          >
            {isPlaying ? '❚❚' : '▶'}
          </button>
        </div>

        <div className="absolute bottom-3 left-3 text-[10px] font-mono text-white/35 pointer-events-none">
          360°
        </div>
      </div>

      {/* Interactive Proportional 2D-to-3D Barbell Sleeve Diagram + Barbell Weight Selector */}
      <div className="slate-well rounded-2xl p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium luma-muted">
            Блины на сторону (нажми для подсветки)
          </span>
          <div className="flex items-center gap-1">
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
                className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold transition-colors ${
                  localBarbell === bw
                    ? 'luma-primary-btn'
                    : 'bg-white/[0.05] luma-muted hover:opacity-100'
                }`}
              >
                {bw} кг
              </button>
            ))}
          </div>
        </div>

        {/* Visual Sleeve Bar with Proportional Competition Plates */}
        <div className="relative h-12 flex items-center px-2">
          {/* Brushed Steel Bar & Sleeve */}
          <div className="w-8 h-1.5 rounded-l-full bg-white/25 shrink-0" />
          <div className="w-2 h-4 rounded-sm bg-white/40 shrink-0 mr-1" />

          {plates.length === 0 ? (
            <div className="flex-1 flex items-center gap-2">
              <div className="h-2.5 flex-1 rounded-r-full bg-white/15" />
              <span className="font-mono text-[11px] luma-muted shrink-0">
                Пустой гриф ({localBarbell} кг)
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
                    }}
                    className={`min-w-[26px] px-1.5 rounded-[5px] flex items-center justify-center font-mono tabular text-[10px] font-bold transition-transform active:scale-95 shrink-0 ${
                      p.weight === 5 || p.weight === 1.25 ? 'text-[#0b0d11]' : 'text-white'
                    } ${
                      isSelected
                        ? 'ring-2 ring-white ring-offset-2 ring-offset-[#111318] scale-105'
                        : 'opacity-90 hover:opacity-100'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
              {/* Locking Collar & Remaining Sleeve */}
              <div className="w-2.5 h-5 rounded-sm bg-white/35 shrink-0 ml-0.5" />
              <div className="h-2 flex-1 min-w-[16px] rounded-r-full bg-white/15" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
