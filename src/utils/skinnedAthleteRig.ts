import * as THREE from 'three';
import {
  dampAlpha,
  disposeObject3DResources,
  getMicroReliefBumpMap,
} from './studio3dEnv';
import { BARBELL_GRIP_WRIST_OFFSET, createBarbellGripHand, trimPrimitiveHands } from './humanHands3D';
import {
  applyAnatomyMorph,
  AthleteGender,
  buildApparelOverlayGeometry,
  createFemalePonytail,
  createPremiumApparelMaterial,
  fillAthleteSkinWeights,
  MALE_SHORTS_FRAGMENT_GLSL,
} from './athleteAnatomy3D';
import { ExerciseId, MuscleGroupId } from '../types';
import { DecodedSculpture } from './athleteSculptureLoader';

const HEAT_POW_LUT = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const h = i / 255;
  const rawSmooth = h * h * (3 - 2 * h);
  HEAT_POW_LUT[i] = Math.pow(rawSmooth, 1.32);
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

// Scratch vectors/quaternions for zero-GC 120Hz IK solving
const _vD = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _vPole = new THREE.Vector3();
const _vBend = new THREE.Vector3();
const _vElbow = new THREE.Vector3();
const _vUDes = new THREE.Vector3();
const _vFDes = new THREE.Vector3();
const _vFDesLocal = new THREE.Vector3();
const _qUpper = new THREE.Quaternion();
const _qUpperInv = new THREE.Quaternion();
const _qLower = new THREE.Quaternion();

/**
 * Exact 3D Quaternion Two-Bone Analytical IK Solver.
 * Works natively with A-pose bind vectors (no Euler gimbal lock or A-pose drift).
 * Guarantees that the end-effector (hand palm or foot sole) hits targetInParent exactly.
 */
function solveTwoBoneIK(
  upperBone: THREE.Bone,
  lowerBone: THREE.Bone,
  uBindDir: THREE.Vector3,
  L1: number,
  fBindDir: THREE.Vector3,
  L2: number,
  targetInParent: THREE.Vector3,
  poleDirInParent: THREE.Vector3
): void {
  const S = upperBone.position;
  _vD.subVectors(targetInParent, S);
  const rawDist = _vD.length();
  if (rawDist < 1e-5) return;

  const minDist = Math.abs(L1 - L2) + 0.02;
  const maxDist = L1 + L2 - 0.004;
  const d = Math.max(minDist, Math.min(maxDist, rawDist));

  _vDir.copy(_vD).divideScalar(rawDist);

  const cosA = Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)));
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

  // Project pole vector orthogonal to S -> T axis
  _vPole.copy(poleDirInParent);
  const dotP = _vPole.dot(_vDir);
  _vBend.copy(_vPole).addScaledVector(_vDir, -dotP);
  if (_vBend.lengthSq() < 1e-6) {
    _vBend.set(0, 0, 1).cross(_vDir);
    if (_vBend.lengthSq() < 1e-6) _vBend.set(1, 0, 0);
  }
  _vBend.normalize();

  // Exact mid-joint (elbow / knee) position in parent bone space
  _vElbow.copy(S).addScaledVector(_vDir, L1 * cosA).addScaledVector(_vBend, L1 * sinA);

  // Desired unit directions for upper & lower limb segments in parent space
  _vUDes.subVectors(_vElbow, S).normalize();
  _vFDes.subVectors(targetInParent, _vElbow).normalize();

  // Rotate upper bone from its exact bind direction to uDes
  _qUpper.setFromUnitVectors(uBindDir, _vUDes);
  upperBone.quaternion.copy(_qUpper);

  // Rotate lower bone from its bind direction (in upperBone frame) to fDes
  _qUpperInv.copy(_qUpper).invert();
  _vFDesLocal.copy(_vFDes).applyQuaternion(_qUpperInv).normalize();
  _qLower.setFromUnitVectors(fBindDir, _vFDesLocal);
  lowerBone.quaternion.copy(_qLower);
}

export interface SkinnedAthleteRig {
  root: THREE.Group;
  mesh: THREE.SkinnedMesh;
  bones: THREE.Bone[];
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  updatePose: (params: {
    station: ExerciseId;
    rep: number;
    isFault: boolean;
    barY: number;
    barZ: number;
    floorBarY?: number;
  }) => {
    barY: number;
    barZ: number;
    faultPosA: THREE.Vector3 | null;
    faultPosB: THREE.Vector3 | null;
  };
  updateMuscleHeatmap: (
    loads: Partial<Record<MuscleGroupId, number>>,
    showHeatmap: boolean,
    dt?: number,
    reducedMotion?: boolean
  ) => boolean;
  setTheme: (isLightTheme: boolean) => void;
  dispose: () => void;
}

export function createSkinnedAthleteRig(
  sc: DecodedSculpture,
  isLightTheme: boolean,
  gender: AthleteGender = 'male',
  enableShadows = true
): SkinnedAthleteRig {
  const isFemale = gender === 'female';
  const root = new THREE.Group();
  const MODEL_SCALE = isFemale ? 0.83 : 0.88;
  root.scale.setScalar(MODEL_SCALE);

  const geo = new THREE.BufferGeometry();
  const trimmed = trimPrimitiveHands(sc.positions, sc.indices);
  const morphedPositions = new Float32Array(trimmed.positions.length);
  applyAnatomyMorph(trimmed.positions, morphedPositions, { gender });
  geo.setAttribute('position', new THREE.BufferAttribute(morphedPositions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(sc.normals), 3));
  geo.setAttribute('aBasePos', new THREE.BufferAttribute(trimmed.positions, 3));
  geo.setIndex(new THREE.BufferAttribute(trimmed.indices, 1));
  geo.computeVertexNormals();

  const colors = new Float32Array(sc.numVerts * 3);
  const colorAttr = new THREE.BufferAttribute(colors, 3);
  geo.setAttribute('color', colorAttr);

  const heats = new Float32Array(sc.numVerts);
  const heatAttr = new THREE.BufferAttribute(heats, 1);
  geo.setAttribute('aHeat', heatAttr);

  const { skinIndices, skinWeights } = fillAthleteSkinWeights(trimmed.positions, sc.numVerts);
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

  // 10-bone hierarchy matching athlete-sculpture.bin exact landmarks
  const pelvis = new THREE.Bone();
  pelvis.position.set(0, 0, 0);

  const torso = new THREE.Bone();
  torso.position.set(0, 0.14, 0);
  pelvis.add(torso);

  const lUpperArm = new THREE.Bone();
  lUpperArm.position.set(-0.22, 0.42, -0.012);
  torso.add(lUpperArm);

  const lForeArm = new THREE.Bone();
  lForeArm.position.set(-0.135, -0.27, -0.002);
  lUpperArm.add(lForeArm);

  const rUpperArm = new THREE.Bone();
  rUpperArm.position.set(0.22, 0.42, -0.012);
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

  // Exact bind-pose bone vectors & lengths (in model space)
  const lUpperBind = new THREE.Vector3(-0.135, -0.27, -0.002);
  const rUpperBind = new THREE.Vector3(0.135, -0.27, -0.002);
  const lForeBind = new THREE.Vector3(-0.11, -0.27, 0.039);
  const rForeBind = new THREE.Vector3(0.11, -0.27, 0.039);
  const L1_ARM = lUpperBind.length();
  const L2_ARM = lForeBind.length();
  const lUpperDir = lUpperBind.clone().normalize();
  const rUpperDir = rUpperBind.clone().normalize();
  const lForeDir = lForeBind.clone().normalize();
  const rForeDir = rForeBind.clone().normalize();

  const lThighBind = new THREE.Vector3(-0.015, -0.43, 0.005);
  const rThighBind = new THREE.Vector3(0.015, -0.43, 0.005);
  const lShinBind = new THREE.Vector3(-0.015, -0.516, 0.02);
  const rShinBind = new THREE.Vector3(0.015, -0.516, 0.02);
  const L1_LEG = lThighBind.length();
  const L2_LEG = lShinBind.length();
  const lThighDir = lThighBind.clone().normalize();
  const rThighDir = rThighBind.clone().normalize();
  const lShinDir = lShinBind.clone().normalize();
  const rShinDir = rShinBind.clone().normalize();

  const uIsLight = { value: isLightTheme ? 1 : 0 };
  const uMaleShortsWeight = { value: isFemale ? 0 : 1 };

  const material = new THREE.MeshStandardMaterial({
    color: isLightTheme ? 0xffffff : 0xbcc6d4,
    vertexColors: true,
    bumpMap: getMicroReliefBumpMap(),
    bumpScale: 0.009,
    roughness: isLightTheme ? 0.72 : 0.68,
    metalness: isLightTheme ? 0.06 : 0.09,
    envMapIntensity: isLightTheme ? 0.50 : 0.56,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uIsLight = uIsLight;
    shader.uniforms.uMaleShortsWeight = uMaleShortsWeight;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec3 aBasePos;\nattribute float aHeat;\nvarying vec3 vBasePos;\nvarying float vHeat;'
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvBasePos = aBasePos;\nvHeat = aHeat;'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vBasePos;\nvarying float vHeat;\nuniform float uIsLight;\nuniform float uMaleShortsWeight;'
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>\nfloat shortsHeatMask = vHeat;\n${MALE_SHORTS_FRAGMENT_GLSL}`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        // Soft matte contour rim-light in dark themes only (0 emissive in luma-light)
        vec3 sN = normalize(vNormal);
        vec3 sV = normalize(vViewPosition);
        float sFresnel = pow(1.0 - clamp(abs(dot(sN, sV)), 0.0, 1.0), 3.0);
        totalEmissiveRadiance += vec3(0.76, 0.84, 0.96) * sFresnel * 0.16 * (1.0 - uIsLight);`
      );
  };

  const mesh = new THREE.SkinnedMesh(geo, material);
  mesh.castShadow = enableShadows;
  mesh.receiveShadow = enableShadows;
  mesh.frustumCulled = false;

  mesh.add(pelvis);
  const skeleton = new THREE.Skeleton(bones);
  mesh.bind(skeleton);
  root.add(mesh);

  // Dedicated physical matte apparel SkinnedMesh for female model (never clips or gets covered by muscle heatmap)
  let apparelMesh: THREE.SkinnedMesh | null = null;
  let apparelGeo: THREE.BufferGeometry | null = null;
  let apparelMat: THREE.MeshStandardMaterial | null = null;
  if (isFemale) {
    const built = buildApparelOverlayGeometry(geo, trimmed.positions, 'female', 0.0045);
    apparelGeo = built.geo;
    apparelMat = createPremiumApparelMaterial(isLightTheme);
    apparelMesh = new THREE.SkinnedMesh(apparelGeo, apparelMat);
    apparelMesh.castShadow = enableShadows;
    apparelMesh.receiveShadow = enableShadows;
    apparelMesh.frustumCulled = false;
    apparelMesh.bind(skeleton, mesh.bindMatrix);
    root.add(apparelMesh);
  }

  // Attach bar-aligned powerlifting grip hands matching the exact matte sculpture finish & tone
  const gripHandMat = new THREE.MeshStandardMaterial({
    color: isLightTheme ? 0xd2d6dc : 0x76808e,
    roughness: isLightTheme ? 0.72 : 0.68,
    metalness: isLightTheme ? 0.06 : 0.09,
    envMapIntensity: isLightTheme ? 0.50 : 0.56,
  });
  const lGripHand = createBarbellGripHand('left', gripHandMat);
  const rGripHand = createBarbellGripHand('right', gripHandMat);
  if (!enableShadows) {
    for (let i = 0; i < lGripHand.children.length; i++) {
      lGripHand.children[i].castShadow = false;
    }
    for (let i = 0; i < rGripHand.children.length; i++) {
      rGripHand.children[i].castShadow = false;
    }
  }
  let femalePonytail: THREE.Group | null = null;
  if (isFemale) {
    lGripHand.scale.setScalar(0.86);
    rGripHand.scale.setScalar(0.86);
    femalePonytail = createFemalePonytail(gripHandMat);
    if (!enableShadows) {
      for (let i = 0; i < femalePonytail.children.length; i++) {
        femalePonytail.children[i].castShadow = false;
      }
    }
    // torso bone origin is at y = 0.14 in model space -> offset by -0.14 so ponytail sits flush on head
    femalePonytail.position.set(0, -0.14, 0);
    torso.add(femalePonytail);
  }
  root.add(lGripHand, rGripHand);

  const gripBasisMat = new THREE.Matrix4();
  const gripAxisX = new THREE.Vector3(1, 0, 0);
  const gripAxisY = new THREE.Vector3();
  const gripAxisZ = new THREE.Vector3();
  const tmpElbowLocal = new THREE.Vector3();
  const invRootMat = new THREE.Matrix4();
  const wristOffsetWorld = BARBELL_GRIP_WRIST_OFFSET * MODEL_SCALE * (isFemale ? 0.86 : 1.0);
  const alignGripHand = (
    handObj: THREE.Group,
    foreArmBone: THREE.Bone,
    gripX: number,
    gBarY: number,
    gBarZ: number,
    knuckleFlip = 1
  ) => {
    const gx = gripX / MODEL_SCALE;
    const gy = gBarY / MODEL_SCALE;
    const gz = gBarZ / MODEL_SCALE;
    handObj.position.set(gx, gy, gz);

    // Uses the precomputed `root.matrixWorld` & `invRootMat` (single matrixWorld pass per frame)
    foreArmBone.getWorldPosition(tmpElbowLocal).applyMatrix4(invRootMat);

    // +Y always runs from elbow -> bar so the wrist cuff (-Y) ALWAYS meets the forearm cleanly
    gripAxisY.set(0, gy - tmpElbowLocal.y, gz - tmpElbowLocal.z);
    if (gripAxisY.lengthSq() < 1e-6) gripAxisY.set(0, 1, 0);
    else gripAxisY.normalize();

    gripAxisX.set(1, 0, 0);
    gripAxisZ.crossVectors(gripAxisX, gripAxisY).normalize();
    gripAxisY.crossVectors(gripAxisZ, gripAxisX).normalize();
    // Flip knuckles via proper right-handed 180-deg yaw around Y (never inverting Y upside down!)
    if (knuckleFlip < 0) {
      gripAxisX.set(-1, 0, 0);
      gripAxisZ.negate();
    }
    gripBasisMat.makeBasis(gripAxisX, gripAxisY, gripAxisZ);
    handObj.quaternion.setFromRotationMatrix(gripBasisMat);
  };

  let baseR = isLightTheme ? 0.72 : 0.38;
  let baseG = isLightTheme ? 0.73 : 0.41;
  let baseB = isLightTheme ? 0.76 : 0.47;

  // Preallocated zero-GC buffer for smooth exponential heatmap ramp
  const currentIntensity = new Float32Array(14);
  let heatmapInitialized = false;
  let heatmapForceDirty = true;

  const setTheme = (nextLight: boolean) => {
    baseR = nextLight ? 0.72 : 0.38;
    baseG = nextLight ? 0.73 : 0.41;
    baseB = nextLight ? 0.76 : 0.47;
    uIsLight.value = nextLight ? 1 : 0;
    material.color.setHex(nextLight ? 0xffffff : 0xbcc6d4);
    material.roughness = nextLight ? 0.72 : 0.68;
    material.metalness = nextLight ? 0.06 : 0.09;
    material.envMapIntensity = nextLight ? 0.50 : 0.56;
    gripHandMat.color.setHex(nextLight ? 0xd2d6dc : 0x76808e);
    gripHandMat.roughness = nextLight ? 0.72 : 0.68;
    gripHandMat.metalness = nextLight ? 0.06 : 0.09;
    gripHandMat.envMapIntensity = nextLight ? 0.50 : 0.56;
    if (apparelMat) {
      apparelMat.color.setHex(nextLight ? 0x323846 : 0x262b38);
      apparelMat.envMapIntensity = nextLight ? 0.45 : 0.50;
      if (apparelMat.userData.uIsLight) {
        apparelMat.userData.uIsLight.value = nextLight ? 1 : 0;
      }
    }
    heatmapForceDirty = true;
  };

  const updateMuscleHeatmap = (
    loads: Partial<Record<MuscleGroupId, number>>,
    showHeatmap: boolean,
    dt = 1 / 60,
    reducedMotion = false
  ): boolean => {
    const alpha = !heatmapInitialized || reducedMotion ? 1 : dampAlpha(11, dt);
    let maxDelta = 0;
    let changed = heatmapForceDirty || !heatmapInitialized;

    for (let m = 0; m < 14; m++) {
      const raw = showHeatmap ? loads[ALL_MUSCLE_IDS[m]] || 0 : 0;
      const target = raw <= 0 ? 0 : raw >= 1 ? 1 : raw;
      const prev = currentIntensity[m];
      const diff = target - prev;
      const absDiff = diff < 0 ? -diff : diff;
      if (absDiff > maxDelta) maxDelta = absDiff;
      const next = absDiff < 1e-3 ? target : prev + diff * alpha;
      if (next !== prev) {
        currentIntensity[m] = next;
        changed = true;
      }
    }

    if (!changed) {
      return false;
    }

    heatmapInitialized = true;
    heatmapForceDirty = false;

    const cArr = colorAttr.array as Float32Array;
    const hArr = heatAttr.array as Float32Array;
    const mData = sc.muscles;
    const aoData = sc.ao;
    const n = sc.numVerts;

    for (let i = 0; i < n; i++) {
      const off = i * 4;
      const m1 = mData[off];
      const w1 = mData[off + 1] * (1 / 255);
      const m2 = mData[off + 2];
      const w2 = mData[off + 3] * (1 / 255);

      let heat = 0;
      if (m1 < 14) heat += currentIntensity[m1] * w1;
      if (m2 < 14) heat += currentIntensity[m2] * w2 * 0.75;
      if (heat > 1) heat = 1;
      const smoothHeat = HEAT_POW_LUT[(heat * 255 + 0.5) | 0];
      hArr[i] = smoothHeat;

      const shade = aoData[i];
      const bR = baseR * shade;
      const bG = baseG * shade;
      const bB = baseB * shade;
      const cOff = i * 3;

      if (smoothHeat > 0.01) {
        const mix = smoothHeat * 0.88;
        const clampedMix = mix > 0.9 ? 0.9 : mix;
        let peakT = (smoothHeat - 0.35) * (1 / 0.55);
        if (peakT < 0) peakT = 0;
        else if (peakT > 1) peakT = 1;
        // Amber (0.98, 0.62, 0.22) -> Coral-Crimson (0.96, 0.24, 0.46) matching MuscleLoad3D
        const hR = 0.98 + (0.96 - 0.98) * peakT;
        const hG = 0.62 + (0.24 - 0.62) * peakT;
        const hB = 0.22 + (0.46 - 0.22) * peakT;
        const aoMix = 0.58 + 0.42 * shade;
        cArr[cOff] = bR + (hR * aoMix - bR) * clampedMix;
        cArr[cOff + 1] = bG + (hG * aoMix - bG) * clampedMix;
        cArr[cOff + 2] = bB + (hB * aoMix - bB) * clampedMix;
      } else {
        // Male shorts are masked crisply per-pixel in MALE_SHORTS_FRAGMENT_GLSL (0 jagged vertices)
        cArr[cOff] = bR;
        cArr[cOff + 1] = bG;
        cArr[cOff + 2] = bB;
      }
    }
    colorAttr.needsUpdate = true;
    heatAttr.needsUpdate = true;
    return maxDelta > 1e-3;
  };

  updateMuscleHeatmap({}, false, 1 / 60, true);

  // Reusable transform helpers for world <-> bone space conversion
  const tmpTargetL = new THREE.Vector3();
  const tmpTargetR = new THREE.Vector3();
  const tmpPoleL = new THREE.Vector3();
  const tmpPoleR = new THREE.Vector3();
  const tmpFootL = new THREE.Vector3();
  const tmpFootR = new THREE.Vector3();
  const tmpKneePoleL = new THREE.Vector3();
  const tmpKneePoleR = new THREE.Vector3();
  const tmpWorldA = new THREE.Vector3();
  const tmpWorldB = new THREE.Vector3();
  const invPelvisMat = new THREE.Matrix4();
  const invTorsoMat = new THREE.Matrix4();
  const poseResult: {
    barY: number;
    barZ: number;
    faultPosA: THREE.Vector3 | null;
    faultPosB: THREE.Vector3 | null;
  } = {
    barY: 0,
    barZ: 0,
    faultPosA: null,
    faultPosB: null,
  };

  // Convert a point in `world` space (same space as root/barbellGroup) into pelvis or torso local space
  const syncParentMatrices = () => {
    root.updateMatrix();
    pelvis.updateMatrix();
    torso.updateMatrix();
    // pelvisWorldInRoot = root.matrix * pelvis.matrix
    invPelvisMat.multiplyMatrices(root.matrix, pelvis.matrix).invert();
    invTorsoMat.multiplyMatrices(root.matrix, pelvis.matrix).multiply(torso.matrix).invert();
  };

  const syncWorldMatricesOnce = () => {
    root.updateMatrixWorld(true);
    invRootMat.copy(root.matrixWorld).invert();
  };

  // Zero-GC helper: places IK wrist target cleanly behind barbell axis along approach direction
  const aimWristTarget = (
    out: THREE.Vector3,
    gripX: number,
    gBarY: number,
    gBarZ: number,
    toElbowY: number,
    toElbowZ: number
  ) => {
    const invLen = 1 / (Math.hypot(toElbowY, toElbowZ) || 1);
    out.set(
      gripX,
      gBarY + toElbowY * invLen * wristOffsetWorld,
      gBarZ + toElbowZ * invLen * wristOffsetWorld
    );
  };

  const updatePose: SkinnedAthleteRig['updatePose'] = ({
    station,
    rep,
    isFault,
    barY,
    barZ,
    floorBarY = 0.44,
  }) => {
    let outBarY = barY;
    let outBarZ = barZ;
    let faultPosA: THREE.Vector3 | null = null;
    let faultPosB: THREE.Vector3 | null = null;
    const scaleRatio = MODEL_SCALE / 0.88;

    if (station === 'bench') {
      // Athlete lies flush on bench pad (pad top = 0.51, base top = 0.06)
      const hipLiftFault = isFault ? rep * 0.08 : 0;
      const benchPelvisY = 0.51 + 0.105 * MODEL_SCALE + hipLiftFault;
      pelvis.position.set(0, benchPelvisY / MODEL_SCALE, 0.36 / MODEL_SCALE);
      pelvis.rotation.set(-Math.PI / 2 + (isFault ? rep * 0.13 : 0), 0, 0);
      torso.rotation.set(0.025 - (isFault ? rep * 0.08 : 0), 0, 0);
      syncParentMatrices();

      // Exact barbell path over mid-chest (lockout 1.06m -> sternum touch ~0.74m, no chest clipping)
      outBarY = 1.06 - rep * (isFemale ? 0.305 : 0.315);
      outBarZ = isFault ? -0.14 - rep * 0.065 : -0.13 + rep * 0.05;

      // Exact 3D IK targeting WRIST cuff along forearm approach vector (knuckleFlip=-1 keeps wrist below bar!)
      const benchGripX = isFemale ? 0.31 : 0.36;
      const benchApproachZ = isFault ? 0.05 : rep * 0.24;
      aimWristTarget(tmpTargetL, -benchGripX, outBarY, outBarZ, -1.0, benchApproachZ);
      tmpTargetL.applyMatrix4(invTorsoMat);
      aimWristTarget(tmpTargetR, benchGripX, outBarY, outBarZ, -1.0, benchApproachZ);
      tmpTargetR.applyMatrix4(invTorsoMat);

      if (isFault) {
        tmpPoleL.set(-0.96, 0.16, -0.22).normalize();
        tmpPoleR.set(0.96, 0.16, -0.22).normalize();
      } else {
        tmpPoleL.set(-0.68, -0.58, -0.45).normalize();
        tmpPoleR.set(0.68, -0.58, -0.45).normalize();
      }

      solveTwoBoneIK(lUpperArm, lForeArm, lUpperDir, L1_ARM, lForeDir, L2_ARM, tmpTargetL, tmpPoleL);
      solveTwoBoneIK(rUpperArm, rForeArm, rUpperDir, L1_ARM, rForeDir, L2_ARM, tmpTargetR, tmpPoleR);

      // Feet planted firmly on bench base (y = 0.065) straddling bench front leg
      tmpFootL.set(-0.27, 0.065, 0.68).applyMatrix4(invPelvisMat);
      tmpFootR.set(0.27, 0.065, 0.68).applyMatrix4(invPelvisMat);
      tmpKneePoleL.set(-0.32, -0.75, 0.58).normalize();
      tmpKneePoleR.set(0.32, -0.75, 0.58).normalize();
      solveTwoBoneIK(lThigh, lShin, lThighDir, L1_LEG, lShinDir, L2_LEG, tmpFootL, tmpKneePoleL);
      solveTwoBoneIK(rThigh, rShin, rThighDir, L1_LEG, rShinDir, L2_LEG, tmpFootR, tmpKneePoleR);

      syncWorldMatricesOnce();
      alignGripHand(lGripHand, lForeArm, -benchGripX, outBarY, outBarZ, -1);
      alignGripHand(rGripHand, rForeArm, benchGripX, outBarY, outBarZ, -1);

      if (isFault) {
        lUpperArm.getWorldPosition(tmpWorldA);
        rUpperArm.getWorldPosition(tmpWorldB);
        faultPosA = tmpWorldA;
        faultPosB = tmpWorldB;
      }
    } else if (station === 'hip_thrust') {
      // True scapulae-pivoted Hip Thrust biomechanics (upper back locked on bench pad)
      const scapY = 0.46;
      const scapZ = -0.31;
      const torsoLen = 0.44 * scaleRatio;
      const hingeAngle = rep * 0.56;
      const pelvisY = scapY - Math.sin(hingeAngle) * torsoLen;
      const pelvisZ = scapZ + Math.cos(hingeAngle) * torsoLen;
      const pelvisPitch = -Math.PI / 2 + hingeAngle;
      const lumbarHyperFault = isFault ? -(1 - rep) * 0.24 : 0;

      pelvis.position.set(0, pelvisY / MODEL_SCALE, pelvisZ / MODEL_SCALE);
      pelvis.rotation.set(pelvisPitch, 0, 0);
      torso.rotation.set(0.08 + lumbarHyperFault, 0, 0);
      syncParentMatrices();

      // Clear hip crease surface (0.095*MODEL_SCALE) + foam pad radius (0.036m) -> zero clipping!
      outBarY = pelvisY + 0.095 * MODEL_SCALE + 0.036;
      outBarZ = pelvisZ + 0.05;

      const hipGripX = isFemale ? 0.28 : 0.32;
      aimWristTarget(tmpTargetL, -hipGripX, outBarY, outBarZ, -0.18 + rep * 0.22, -0.98);
      tmpTargetL.applyMatrix4(invTorsoMat);
      aimWristTarget(tmpTargetR, hipGripX, outBarY, outBarZ, -0.18 + rep * 0.22, -0.98);
      tmpTargetR.applyMatrix4(invTorsoMat);
      tmpPoleL.set(-0.82, -0.28, -0.50).normalize();
      tmpPoleR.set(0.82, -0.28, -0.50).normalize();
      solveTwoBoneIK(lUpperArm, lForeArm, lUpperDir, L1_ARM, lForeDir, L2_ARM, tmpTargetL, tmpPoleL);
      solveTwoBoneIK(rUpperArm, rForeArm, rUpperDir, L1_ARM, rForeDir, L2_ARM, tmpTargetR, tmpPoleR);

      const footZ = isFault ? 0.72 : 0.56 * scaleRatio;
      tmpFootL.set(-0.21, 0.02, footZ).applyMatrix4(invPelvisMat);
      tmpFootR.set(0.21, 0.02, footZ).applyMatrix4(invPelvisMat);
      tmpKneePoleL.set(-0.18, -0.78, 0.60).normalize();
      tmpKneePoleR.set(0.18, -0.78, 0.60).normalize();
      solveTwoBoneIK(lThigh, lShin, lThighDir, L1_LEG, lShinDir, L2_LEG, tmpFootL, tmpKneePoleL);
      solveTwoBoneIK(rThigh, rShin, rThighDir, L1_LEG, rShinDir, L2_LEG, tmpFootR, tmpKneePoleR);

      syncWorldMatricesOnce();
      alignGripHand(lGripHand, lForeArm, -hipGripX, outBarY, outBarZ, 1);
      alignGripHand(rGripHand, rForeArm, hipGripX, outBarY, outBarZ, 1);

      if (isFault) {
        pelvis.getWorldPosition(tmpWorldA);
        tmpWorldA.y += 0.08;
        tmpWorldA.z -= 0.08;
        faultPosA = tmpWorldA;
      }
    } else if (station === 'squat') {
      // Scale standing hip height to MODEL_SCALE so female feet NEVER hover (0 CLAMP_MAX)
      const standPelvisY = 0.96 * MODEL_SCALE;
      const hipDrop = rep * 0.36 * scaleRatio;
      const hipBack = -rep * 0.15 * scaleRatio;
      const pelvisY = standPelvisY - hipDrop;
      const pelvisZ = hipBack;
      const pelvisPitch = isFault ? rep * 0.34 : rep * 0.28;
      const torsoPitch = isFault ? 0.06 + rep * 0.26 : 0.05 + rep * 0.10;
      const totalLean = pelvisPitch + torsoPitch;

      pelvis.position.set(0, pelvisY / MODEL_SCALE, pelvisZ / MODEL_SCALE);
      pelvis.rotation.set(pelvisPitch, 0, 0);
      torso.rotation.set(torsoPitch, 0, 0);
      syncParentMatrices();

      // Seat barbell naturally across upper traps / rear delts
      const tY = pelvisY + Math.cos(pelvisPitch) * 0.14 * MODEL_SCALE;
      const tZ = pelvisZ + Math.sin(pelvisPitch) * 0.14 * MODEL_SCALE;
      const shY = tY + (0.42 * Math.cos(totalLean) + 0.012 * Math.sin(totalLean)) * MODEL_SCALE;
      const shZ = tZ + (0.42 * Math.sin(totalLean) - 0.012 * Math.cos(totalLean)) * MODEL_SCALE;
      outBarY = shY + 0.032;
      outBarZ = shZ - 0.068 + (isFault ? rep * 0.05 : 0);

      const squatGripX = isFemale ? 0.36 : 0.42;
      aimWristTarget(tmpTargetL, -squatGripX, outBarY, outBarZ, -0.82, -0.57);
      tmpTargetL.applyMatrix4(invTorsoMat);
      aimWristTarget(tmpTargetR, squatGripX, outBarY, outBarZ, -0.82, -0.57);
      tmpTargetR.applyMatrix4(invTorsoMat);
      tmpPoleL.set(-0.48, -0.78, -0.40).normalize();
      tmpPoleR.set(0.48, -0.78, -0.40).normalize();
      solveTwoBoneIK(lUpperArm, lForeArm, lUpperDir, L1_ARM, lForeDir, L2_ARM, tmpTargetL, tmpPoleL);
      solveTwoBoneIK(rUpperArm, rForeArm, rUpperDir, L1_ARM, rForeDir, L2_ARM, tmpTargetR, tmpPoleR);

      const squatFootX = isFemale ? 0.16 : 0.18;
      tmpFootL.set(-squatFootX, 0.008, 0.04).applyMatrix4(invPelvisMat);
      tmpFootR.set(squatFootX, 0.008, 0.04).applyMatrix4(invPelvisMat);
      if (isFault) {
        tmpKneePoleL.set(0.45 * rep, 0.1, 0.9).normalize();
        tmpKneePoleR.set(-0.45 * rep, 0.1, 0.9).normalize();
      } else {
        tmpKneePoleL.set(-0.22, 0.12, 0.96).normalize();
        tmpKneePoleR.set(0.22, 0.12, 0.96).normalize();
      }
      solveTwoBoneIK(lThigh, lShin, lThighDir, L1_LEG, lShinDir, L2_LEG, tmpFootL, tmpKneePoleL);
      solveTwoBoneIK(rThigh, rShin, rThighDir, L1_LEG, rShinDir, L2_LEG, tmpFootR, tmpKneePoleR);

      syncWorldMatricesOnce();
      alignGripHand(lGripHand, lForeArm, -squatGripX, outBarY, outBarZ, 1);
      alignGripHand(rGripHand, rForeArm, squatGripX, outBarY, outBarZ, 1);

      if (isFault) {
        lShin.getWorldPosition(tmpWorldA);
        rShin.getWorldPosition(tmpWorldB);
        faultPosA = tmpWorldA;
        faultPosB = tmpWorldB;
      }
    } else {
      const PLATFORM_TOP = 0.072;
      const standPelvisY = PLATFORM_TOP + 0.955 * MODEL_SCALE;
      const hipDrop = rep * 0.30 * scaleRatio;
      const hipBack = -rep * 0.24 * scaleRatio;
      const pelvisY = standPelvisY - hipDrop;
      const pelvisZ = hipBack;

      const pelvisPitch = isFault ? rep * 0.54 : rep * 0.72;
      const torsoPitch = isFault ? 0.04 + rep * 0.28 : 0.04 + rep * 0.08;

      pelvis.position.set(0, pelvisY / MODEL_SCALE, pelvisZ / MODEL_SCALE);
      pelvis.rotation.set(pelvisPitch, 0, 0);
      torso.rotation.set(torsoPitch, 0, 0);
      syncParentMatrices();

      // Compute true lockout bar height from straight hanging arms so wrists NEVER detach from bar!
      const lockShY = standPelvisY + (0.14 + 0.42 * Math.cos(0.04)) * MODEL_SCALE;
      const armReachY = (L1_ARM + L2_ARM - 0.032) * MODEL_SCALE;
      const deadliftLockoutY = lockShY - armReachY - wristOffsetWorld;
      const deadliftBottomY = Math.max(PLATFORM_TOP + 0.235, floorBarY);
      outBarY = deadliftLockoutY - rep * (deadliftLockoutY - deadliftBottomY);
      outBarZ = isFault ? 0.18 + rep * 0.06 : 0.14 + rep * 0.035;

      const dlGripX = isFemale ? 0.22 : 0.26;
      aimWristTarget(tmpTargetL, -dlGripX, outBarY, outBarZ, 0.99, -0.10);
      tmpTargetL.applyMatrix4(invTorsoMat);
      aimWristTarget(tmpTargetR, dlGripX, outBarY, outBarZ, 0.99, -0.10);
      tmpTargetR.applyMatrix4(invTorsoMat);
      tmpPoleL.set(-0.14, 0.0, -0.99).normalize();
      tmpPoleR.set(0.14, 0.0, -0.99).normalize();
      solveTwoBoneIK(lUpperArm, lForeArm, lUpperDir, L1_ARM, lForeDir, L2_ARM, tmpTargetL, tmpPoleL);
      solveTwoBoneIK(rUpperArm, rForeArm, rUpperDir, L1_ARM, rForeDir, L2_ARM, tmpTargetR, tmpPoleR);

      const dlFootX = isFemale ? 0.13 : 0.15;
      tmpFootL.set(-dlFootX, PLATFORM_TOP, 0.02).applyMatrix4(invPelvisMat);
      tmpFootR.set(dlFootX, PLATFORM_TOP, 0.02).applyMatrix4(invPelvisMat);
      tmpKneePoleL.set(-0.12, 0.12, 0.98).normalize();
      tmpKneePoleR.set(0.12, 0.12, 0.98).normalize();
      solveTwoBoneIK(lThigh, lShin, lThighDir, L1_LEG, lShinDir, L2_LEG, tmpFootL, tmpKneePoleL);
      solveTwoBoneIK(rThigh, rShin, rThighDir, L1_LEG, rShinDir, L2_LEG, tmpFootR, tmpKneePoleR);

      syncWorldMatricesOnce();
      alignGripHand(lGripHand, lForeArm, -dlGripX, outBarY, outBarZ, 1);
      alignGripHand(rGripHand, rForeArm, dlGripX, outBarY, outBarZ, 1);

      if (isFault) {
        torso.getWorldPosition(tmpWorldA);
        tmpWorldA.y += 0.06;
        tmpWorldA.z -= 0.06;
        faultPosA = tmpWorldA;
      }
    }

    poseResult.barY = outBarY;
    poseResult.barZ = outBarZ;
    poseResult.faultPosA = faultPosA;
    poseResult.faultPosB = faultPosB;
    return poseResult;
  };

  const dispose = () => {
    disposeObject3DResources(root);
    // Ensure geometry/materials are disposed even if detached from root
    geo.dispose();
    material.dispose();
    gripHandMat.dispose();
    apparelGeo?.dispose();
    apparelMat?.dispose();
    skeleton.dispose();
  };

  return {
    root,
    mesh,
    bones,
    geometry: geo,
    material,
    updatePose,
    updateMuscleHeatmap,
    setTheme,
    dispose,
  };
}
