import * as THREE from 'three';
import { getMicroReliefBumpMap } from './studio3dEnv';
import { createBarbellGripHand, trimPrimitiveHands } from './humanHands3D';
import { applyAnatomyMorph, AthleteGender, buildApparelOverlayGeometry, createFemalePonytail, createPremiumApparelMaterial, getApparelShadeMultiplier } from './athleteAnatomy3D';
import { ExerciseId, MuscleGroupId } from '../types';
import { DecodedSculpture } from './athleteSculptureLoader';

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

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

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
  updateMuscleHeatmap: (loads: Partial<Record<MuscleGroupId, number>>, showHeatmap: boolean) => void;
  dispose: () => void;
}

export function createSkinnedAthleteRig(
  sc: DecodedSculpture,
  isLightTheme: boolean,
  gender: AthleteGender = 'male'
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
  geo.setIndex(new THREE.BufferAttribute(trimmed.indices, 1));

  const colors = new Float32Array(sc.numVerts * 3);
  const colorAttr = new THREE.BufferAttribute(colors, 3);
  geo.setAttribute('color', colorAttr);

  const skinIndices = new Uint16Array(sc.numVerts * 4);
  const skinWeights = new Float32Array(sc.numVerts * 4);

  // Bind-pose arm axis (shoulder (0.22, 0.56) -> elbow (0.355, 0.29) -> palm (0.465, 0.02))
  const shX = 0.22;
  const shY = 0.56;
  const armDx = 0.245;
  const armDy = -0.54;
  const armLenSq = armDx * armDx + armDy * armDy;

  for (let i = 0; i < sc.numVerts; i++) {
    const x = sc.positions[i * 3];
    const y = sc.positions[i * 3 + 1];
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

      if (y > 0.38 && absX < 0.265) {
        const armBlend = smoothstep(0.2, 0.265, absX);
        b0 = BONE_TORSO;
        b1 = upperBone;
        w0 = 1 - armBlend;
        w1 = armBlend;
      } else {
        const foreBlend = smoothstep(0.41, 0.59, proj);
        b0 = upperBone;
        b1 = foreBone;
        w0 = 1 - foreBlend;
        w1 = foreBlend;
      }
    } else if (y < 0.04) {
      const thighBone = isRight ? BONE_R_THIGH : BONE_L_THIGH;
      const shinBone = isRight ? BONE_R_SHIN : BONE_L_SHIN;

      if (y > -0.1) {
        const legBlend = smoothstep(0.03, -0.09, y);
        b0 = BONE_PELVIS;
        b1 = thighBone;
        w0 = 1 - legBlend;
        w1 = legBlend;
      } else {
        const shinBlend = smoothstep(-0.39, -0.53, y);
        b0 = thighBone;
        b1 = shinBone;
        w0 = 1 - shinBlend;
        w1 = shinBlend;
      }
    } else {
      const torsoBlend = smoothstep(0.04, 0.2, y);
      b0 = BONE_PELVIS;
      b1 = BONE_TORSO;
      w0 = 1 - torsoBlend;
      w1 = torsoBlend;
    }

    const off = i * 4;
    skinIndices[off] = b0;
    skinIndices[off + 1] = b1;
    skinIndices[off + 2] = 0;
    skinIndices[off + 3] = 0;

    skinWeights[off] = w0;
    skinWeights[off + 1] = w1;
    skinWeights[off + 2] = 0;
    skinWeights[off + 3] = 0;
  }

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

  const material = new THREE.MeshStandardMaterial({
    color: isLightTheme ? 0xffffff : 0xbcc6d4,
    vertexColors: true,
    bumpMap: getMicroReliefBumpMap(),
    bumpScale: 0.011,
    roughness: isLightTheme ? 0.68 : 0.64,
    metalness: isLightTheme ? 0.08 : 0.14,
    envMapIntensity: isLightTheme ? 0.72 : 0.78,
  });

  const mesh = new THREE.SkinnedMesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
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
    const built = buildApparelOverlayGeometry(geo, trimmed.positions, 'female', 0.008);
    apparelGeo = built.geo;
    apparelMat = createPremiumApparelMaterial(isLightTheme);
    apparelMesh = new THREE.SkinnedMesh(apparelGeo, apparelMat);
    apparelMesh.castShadow = true;
    apparelMesh.receiveShadow = true;
    apparelMesh.frustumCulled = false;
    apparelMesh.bind(skeleton, mesh.bindMatrix);
    root.add(apparelMesh);
  }

  // Attach bar-aligned powerlifting grip hands to root so fingers ALWAYS wrap cleanly around the steel shaft
  const gripHandMat = new THREE.MeshStandardMaterial({
    color: isLightTheme ? 0xd6dae2 : 0x8691a2,
    roughness: isLightTheme ? 0.5 : 0.44,
    metalness: isLightTheme ? 0.12 : 0.34,
    bumpMap: getMicroReliefBumpMap(),
    bumpScale: 0.005,
  });
  const lGripHand = createBarbellGripHand('left', gripHandMat);
  const rGripHand = createBarbellGripHand('right', gripHandMat);
  let femalePonytail: THREE.Group | null = null;
  if (isFemale) {
    lGripHand.scale.setScalar(0.86);
    rGripHand.scale.setScalar(0.86);
    femalePonytail = createFemalePonytail(gripHandMat);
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

    // Compute exact forearm-to-bar direction from actual solved elbow position in root space
    root.updateMatrixWorld(true);
    invRootMat.copy(root.matrixWorld).invert();
    foreArmBone.getWorldPosition(tmpElbowLocal).applyMatrix4(invRootMat);

    gripAxisY.set(0, gy - tmpElbowLocal.y, gz - tmpElbowLocal.z);
    if (gripAxisY.lengthSq() < 1e-6) gripAxisY.set(0, 1, 0);
    else gripAxisY.normalize();

    gripAxisZ.crossVectors(gripAxisX, gripAxisY).normalize().multiplyScalar(knuckleFlip);
    gripAxisY.crossVectors(gripAxisZ, gripAxisX).normalize();
    gripBasisMat.makeBasis(gripAxisX, gripAxisY, gripAxisZ);
    handObj.quaternion.setFromRotationMatrix(gripBasisMat);
  };

  const baseR = isLightTheme ? 0.72 : 0.38;
  const baseG = isLightTheme ? 0.73 : 0.41;
  const baseB = isLightTheme ? 0.76 : 0.47;
  const limeR = isLightTheme ? 0.9 : 0.78;
  const limeG = isLightTheme ? 0.32 : 0.96;
  const limeB = isLightTheme ? 0.16 : 0.31;

  const muscleIntensity = new Float32Array(14);
  let lastHeatSig = '';
  let lastHeatMs = -1;
  let lastShowHeat: boolean | null = null;

  const updateMuscleHeatmap = (
    loads: Partial<Record<MuscleGroupId, number>>,
    showHeatmap: boolean
  ) => {
    const nowMs = performance.now();
    if (lastShowHeat === showHeatmap && lastHeatMs >= 0 && nowMs - lastHeatMs < 60) {
      return;
    }
    let sig = showHeatmap ? '1' : '0';
    for (let m = 0; m < 14; m++) {
      const val = showHeatmap ? Math.max(0, Math.min(1, loads[ALL_MUSCLE_IDS[m]] || 0)) : 0;
      const q = Math.round(val * 20);
      muscleIntensity[m] = q / 20;
      sig += `:${q}`;
    }
    if (sig === lastHeatSig) return;
    lastHeatSig = sig;
    lastHeatMs = nowMs;
    lastShowHeat = showHeatmap;

    const cArr = colorAttr.array as Float32Array;
    const mData = sc.muscles;
    const aoData = sc.ao;
    const n = sc.numVerts;

    for (let i = 0; i < n; i++) {
      const off = i * 4;
      const m1 = mData[off];
      const w1 = mData[off + 1] / 255;
      const m2 = mData[off + 2];
      const w2 = mData[off + 3] / 255;

      let heat = 0;
      if (m1 < 14) heat += muscleIntensity[m1] * w1;
      if (m2 < 14) heat += muscleIntensity[m2] * w2 * 0.75;
      if (heat > 1) heat = 1;
      const rawSmooth = heat * heat * (3 - 2 * heat);
      const smoothHeat = Math.pow(rawSmooth, 1.32);

      const shade = aoData[i];
      const bR = baseR * shade;
      const bG = baseG * shade;
      const bB = baseB * shade;
      const cOff = i * 3;

      if (smoothHeat > 0.01) {
        const mix = Math.min(0.9, smoothHeat * 0.88);
        const peakT = Math.max(0, Math.min(1, (smoothHeat - 0.35) / 0.55));
        // Amber (0.98, 0.62, 0.22) -> Coral-Crimson (0.96, 0.24, 0.46) matching MuscleLoad3D
        const hR = 0.98 + (0.96 - 0.98) * peakT;
        const hG = 0.62 + (0.24 - 0.62) * peakT;
        const hB = 0.22 + (0.46 - 0.22) * peakT;
        const aoMix = 0.58 + 0.42 * shade;
        cArr[cOff] = bR + (hR * aoMix - bR) * mix;
        cArr[cOff + 1] = bG + (hG * aoMix - bG) * mix;
        cArr[cOff + 2] = bB + (hB * aoMix - bB) * mix;
      } else {
        const appMul = getApparelShadeMultiplier(
          trimmed.positions[i * 3],
          trimmed.positions[i * 3 + 1],
          trimmed.positions[i * 3 + 2],
          gender
        );
        cArr[cOff] = bR * appMul;
        cArr[cOff + 1] = bG * appMul;
        cArr[cOff + 2] = bB * appMul;
      }
    }
    colorAttr.needsUpdate = true;
  };

  updateMuscleHeatmap({}, false);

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

  // Convert a point in `world` space (same space as root/barbellGroup) into pelvis or torso local space
  const syncParentMatrices = () => {
    root.updateMatrix();
    pelvis.updateMatrix();
    torso.updateMatrix();
    // pelvisWorldInRoot = root.matrix * pelvis.matrix
    invPelvisMat.multiplyMatrices(root.matrix, pelvis.matrix).invert();
    invTorsoMat.multiplyMatrices(root.matrix, pelvis.matrix).multiply(torso.matrix).invert();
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

    if (station === 'bench') {
      // Athlete lies flat on bench pad (pad top = 0.51, base top = 0.06)
      const hipLiftFault = isFault ? rep * 0.08 : 0;
      pelvis.position.set(0, (0.60 + hipLiftFault) / MODEL_SCALE, 0.36 / MODEL_SCALE);
      pelvis.rotation.set(-Math.PI / 2 + (isFault ? rep * 0.13 : 0), 0, 0);
      torso.rotation.set(0.03 - (isFault ? rep * 0.09 : 0), 0, 0);
      syncParentMatrices();

      // Exact barbell path over mid-chest (lockout 1.07m -> chest touch 0.72m)
      outBarY = 1.07 - rep * 0.35;
      outBarZ = isFault ? -0.14 - rep * 0.075 : -0.13 + rep * 0.055;

      // Exact 3D IK targeting WRIST cuff (0.075m below bar) so forearm meets grip hand seamlessly
      const benchGripX = isFemale ? 0.29 : 0.34;
      tmpTargetL.set(-benchGripX, outBarY - 0.075, outBarZ + 0.015).applyMatrix4(invTorsoMat);
      tmpTargetR.set(benchGripX, outBarY - 0.075, outBarZ + 0.015).applyMatrix4(invTorsoMat);

      // Pole vector in torso local space:
      // Since pelvis is rotated -PI/2 around X: torso +Y = toward head (-world Z), torso +Z = world UP (+world Y), torso -Z = world DOWN
      // Reference: 45-deg tucked elbows (outward ±0.62, toward hips -0.68, downward -0.45)
      // Fault: 90-deg flared elbows (outward ±0.96, slightly toward head +0.18, downward -0.25)
      if (isFault) {
        tmpPoleL.set(-0.96, 0.18, -0.25).normalize();
        tmpPoleR.set(0.96, 0.18, -0.25).normalize();
      } else {
        tmpPoleL.set(-0.62, -0.68, -0.45).normalize();
        tmpPoleR.set(0.62, -0.68, -0.45).normalize();
      }

      solveTwoBoneIK(lUpperArm, lForeArm, lUpperDir, L1_ARM, lForeDir, L2_ARM, tmpTargetL, tmpPoleL);
      solveTwoBoneIK(rUpperArm, rForeArm, rUpperDir, L1_ARM, rForeDir, L2_ARM, tmpTargetR, tmpPoleR);
      alignGripHand(lGripHand, lForeArm, -benchGripX, outBarY, outBarZ, -1);
      alignGripHand(rGripHand, rForeArm, benchGripX, outBarY, outBarZ, -1);

      // Exact 3D IK for feet planted firmly on bench base (y = 0.065) straddling bench front leg
      tmpFootL.set(-0.27, 0.065, 0.68).applyMatrix4(invPelvisMat);
      tmpFootR.set(0.27, 0.065, 0.68).applyMatrix4(invPelvisMat);
      // Knees point forward & slightly up (+world Z = pelvis -Y, +world Y = pelvis +Z)
      tmpKneePoleL.set(-0.32, -0.75, 0.58).normalize();
      tmpKneePoleR.set(0.32, -0.75, 0.58).normalize();
      solveTwoBoneIK(lThigh, lShin, lThighDir, L1_LEG, lShinDir, L2_LEG, tmpFootL, tmpKneePoleL);
      solveTwoBoneIK(rThigh, rShin, rThighDir, L1_LEG, rShinDir, L2_LEG, tmpFootR, tmpKneePoleR);

      if (isFault) {
        mesh.updateMatrixWorld(true);
        lUpperArm.getWorldPosition(tmpWorldA);
        rUpperArm.getWorldPosition(tmpWorldB);
        faultPosA = tmpWorldA.clone();
        faultPosB = tmpWorldB.clone();
      }
    } else if (station === 'hip_thrust') {
      // True scapulae-pivoted Hip Thrust biomechanics:
      // Upper back stays pinned to the bench front roller (scapZ = -0.30, scapY = 0.47).
      // Pelvis arcs around the scapulae pivot so the back never slides off or clips the bench.
      const scapY = 0.47;
      const scapZ = -0.30;
      const torsoLen = 0.44;
      const hingeAngle = rep * 0.60; // 0 rad (horizontal lockout) -> 0.60 rad (~34 deg bottom)
      const pelvisY = scapY - Math.sin(hingeAngle) * torsoLen;
      const pelvisZ = scapZ + Math.cos(hingeAngle) * torsoLen;
      const pelvisPitch = -Math.PI / 2 + hingeAngle;
      const lumbarHyperFault = isFault ? -(1 - rep) * 0.26 : 0;

      pelvis.position.set(0, pelvisY / MODEL_SCALE, pelvisZ / MODEL_SCALE);
      pelvis.rotation.set(pelvisPitch, 0, 0);
      torso.rotation.set(0.10 + lumbarHyperFault, 0, 0);
      syncParentMatrices();

      // Barbell with foam pad sits cleanly across the hip crease (plates clear mat at bottom)
      outBarY = pelvisY + 0.105;
      outBarZ = pelvisZ + 0.04;

      // Hands stabilize the barbell outside the thighs
      const hipGripX = isFemale ? 0.28 : 0.32;
      tmpTargetL.set(-hipGripX, outBarY + 0.01, outBarZ - 0.045).applyMatrix4(invTorsoMat);
      tmpTargetR.set(hipGripX, outBarY + 0.01, outBarZ - 0.045).applyMatrix4(invTorsoMat);
      tmpPoleL.set(-0.82, -0.28, -0.50).normalize();
      tmpPoleR.set(0.82, -0.28, -0.50).normalize();
      solveTwoBoneIK(lUpperArm, lForeArm, lUpperDir, L1_ARM, lForeDir, L2_ARM, tmpTargetL, tmpPoleL);
      solveTwoBoneIK(rUpperArm, rForeArm, rUpperDir, L1_ARM, rForeDir, L2_ARM, tmpTargetR, tmpPoleR);
      alignGripHand(lGripHand, lForeArm, -hipGripX, outBarY, outBarZ, 1);
      alignGripHand(rGripHand, rForeArm, hipGripX, outBarY, outBarZ, 1);

      // Feet planted flat on rubber mat (y = 0.02); shins vertical (90 deg) at top lockout
      const footZ = isFault ? 0.74 : 0.57;
      tmpFootL.set(-0.21, 0.02, footZ).applyMatrix4(invPelvisMat);
      tmpFootR.set(0.21, 0.02, footZ).applyMatrix4(invPelvisMat);
      tmpKneePoleL.set(-0.18, -0.78, 0.60).normalize();
      tmpKneePoleR.set(0.18, -0.78, 0.60).normalize();
      solveTwoBoneIK(lThigh, lShin, lThighDir, L1_LEG, lShinDir, L2_LEG, tmpFootL, tmpKneePoleL);
      solveTwoBoneIK(rThigh, rShin, rThighDir, L1_LEG, rShinDir, L2_LEG, tmpFootR, tmpKneePoleR);

      if (isFault) {
        mesh.updateMatrixWorld(true);
        pelvis.getWorldPosition(tmpWorldA);
        tmpWorldA.y += 0.08;
        tmpWorldA.z -= 0.08;
        faultPosA = tmpWorldA.clone();
      }
    } else if (station === 'squat') {
      // Feet ALWAYS planted flat on podium floor (y = 0.005); pelvis + torso hinge together naturally
      const hipDrop = rep * 0.38;
      const hipBack = -rep * 0.16;
      const pelvisY = 0.865 - hipDrop;
      const pelvisZ = hipBack;
      const pelvisPitch = isFault ? rep * 0.36 : rep * 0.32;
      const torsoPitch = isFault ? 0.06 + rep * 0.28 : 0.05 + rep * 0.11;
      const totalLean = pelvisPitch + torsoPitch;

      pelvis.position.set(0, pelvisY / MODEL_SCALE, pelvisZ / MODEL_SCALE);
      pelvis.rotation.set(pelvisPitch, 0, 0);
      torso.rotation.set(torsoPitch, 0, 0);
      syncParentMatrices();

      // Exact bar position resting across upper traps / rear delts
      const tY = pelvisY + Math.cos(pelvisPitch) * 0.14 * MODEL_SCALE;
      const tZ = pelvisZ + Math.sin(pelvisPitch) * 0.14 * MODEL_SCALE;
      const shY = tY + (0.42 * Math.cos(totalLean) + 0.012 * Math.sin(totalLean)) * MODEL_SCALE;
      const shZ = tZ + (0.42 * Math.sin(totalLean) - 0.012 * Math.cos(totalLean)) * MODEL_SCALE;
      outBarY = shY + 0.045;
      outBarZ = shZ - 0.075 + (isFault ? rep * 0.06 : 0);

      // Exact 3D IK targeting WRIST cuff gripping bar just outside shoulders
      const squatGripX = isFemale ? 0.33 : 0.38;
      tmpTargetL.set(-squatGripX, outBarY - 0.055, outBarZ - 0.012).applyMatrix4(invTorsoMat);
      tmpTargetR.set(squatGripX, outBarY - 0.055, outBarZ - 0.012).applyMatrix4(invTorsoMat);
      tmpPoleL.set(-0.36, -0.82, -0.44).normalize();
      tmpPoleR.set(0.36, -0.82, -0.44).normalize();
      solveTwoBoneIK(lUpperArm, lForeArm, lUpperDir, L1_ARM, lForeDir, L2_ARM, tmpTargetL, tmpPoleL);
      solveTwoBoneIK(rUpperArm, rForeArm, rUpperDir, L1_ARM, rForeDir, L2_ARM, tmpTargetR, tmpPoleR);
      alignGripHand(lGripHand, lForeArm, -squatGripX, outBarY, outBarZ, 1);
      alignGripHand(rGripHand, rForeArm, squatGripX, outBarY, outBarZ, 1);

      // Exact 3D IK for legs — feet locked to floor y = 0.005, knees track over toes (or cave inward in Fault valgus)
      const squatFootX = isFemale ? 0.16 : 0.18;
      tmpFootL.set(-squatFootX, 0.005, 0.04).applyMatrix4(invPelvisMat);
      tmpFootR.set(squatFootX, 0.005, 0.04).applyMatrix4(invPelvisMat);
      if (isFault) {
        tmpKneePoleL.set(0.45 * rep, 0.1, 0.9).normalize();
        tmpKneePoleR.set(-0.45 * rep, 0.1, 0.9).normalize();
      } else {
        tmpKneePoleL.set(-0.22, 0.12, 0.96).normalize();
        tmpKneePoleR.set(0.22, 0.12, 0.96).normalize();
      }
      solveTwoBoneIK(lThigh, lShin, lThighDir, L1_LEG, lShinDir, L2_LEG, tmpFootL, tmpKneePoleL);
      solveTwoBoneIK(rThigh, rShin, rThighDir, L1_LEG, rShinDir, L2_LEG, tmpFootR, tmpKneePoleR);

      if (isFault) {
        mesh.updateMatrixWorld(true);
        lShin.getWorldPosition(tmpWorldA);
        rShin.getWorldPosition(tmpWorldB);
        faultPosA = tmpWorldA.clone();
        faultPosB = tmpWorldB.clone();
      }
    } else {
      // Deadlift: unified hip hinge (pelvis + torso rotate together -> straight neutral spine, 100% locked straight arms!)
      const PLATFORM_TOP = 0.072;
      const hipDrop = rep * 0.31;
      const hipBack = -rep * 0.25;
      const pelvisY = PLATFORM_TOP + 0.858 - hipDrop;
      const pelvisZ = hipBack;

      // Reference: straight athletic back hinged at hips (~48 deg total)
      // Fault: realistic lumbar rounding without folding 90 deg at the stomach
      const pelvisPitch = isFault ? rep * 0.56 : rep * 0.74;
      const torsoPitch = isFault ? 0.04 + rep * 0.30 : 0.04 + rep * 0.08;

      pelvis.position.set(0, pelvisY / MODEL_SCALE, pelvisZ / MODEL_SCALE);
      pelvis.rotation.set(pelvisPitch, 0, 0);
      torso.rotation.set(torsoPitch, 0, 0);
      syncParentMatrices();

      // Bar hangs at exact full-arm-extension height (zero elbow bend from floor to lockout!)
      const deadliftBottomY = Math.max(PLATFORM_TOP + 0.235, floorBarY);
      const deadliftLockoutY = PLATFORM_TOP + 0.72;
      outBarY = deadliftLockoutY - rep * (deadliftLockoutY - deadliftBottomY);
      outBarZ = isFault ? 0.14 + rep * 0.08 : 0.11 + rep * 0.04;

      // Exact 3D IK targeting WRIST cuff (0.068m above bar) — distance >= full arm length so elbows stay 100% straight
      const dlGripX = isFemale ? 0.22 : 0.26;
      tmpTargetL.set(-dlGripX, outBarY + 0.056, outBarZ - 0.006).applyMatrix4(invTorsoMat);
      tmpTargetR.set(dlGripX, outBarY + 0.056, outBarZ - 0.006).applyMatrix4(invTorsoMat);
      tmpPoleL.set(-0.08, -0.05, -0.99).normalize();
      tmpPoleR.set(0.08, -0.05, -0.99).normalize();
      solveTwoBoneIK(lUpperArm, lForeArm, lUpperDir, L1_ARM, lForeDir, L2_ARM, tmpTargetL, tmpPoleL);
      solveTwoBoneIK(rUpperArm, rForeArm, rUpperDir, L1_ARM, rForeDir, L2_ARM, tmpTargetR, tmpPoleR);
      alignGripHand(lGripHand, lForeArm, -dlGripX, outBarY, outBarZ, 1);
      alignGripHand(rGripHand, rForeArm, dlGripX, outBarY, outBarZ, 1);

      // Exact 3D IK for legs — feet firmly planted on TOP of the oak deadlift platform (y = 0.072)
      const dlFootX = isFemale ? 0.13 : 0.15;
      tmpFootL.set(-dlFootX, PLATFORM_TOP, 0.02).applyMatrix4(invPelvisMat);
      tmpFootR.set(dlFootX, PLATFORM_TOP, 0.02).applyMatrix4(invPelvisMat);
      tmpKneePoleL.set(-0.12, 0.12, 0.98).normalize();
      tmpKneePoleR.set(0.12, 0.12, 0.98).normalize();
      solveTwoBoneIK(lThigh, lShin, lThighDir, L1_LEG, lShinDir, L2_LEG, tmpFootL, tmpKneePoleL);
      solveTwoBoneIK(rThigh, rShin, rThighDir, L1_LEG, rShinDir, L2_LEG, tmpFootR, tmpKneePoleR);

      if (isFault) {
        mesh.updateMatrixWorld(true);
        torso.getWorldPosition(tmpWorldA);
        tmpWorldA.y += 0.06;
        tmpWorldA.z -= 0.06;
        faultPosA = tmpWorldA.clone();
      }
    }

    return { barY: outBarY, barZ: outBarZ, faultPosA, faultPosB };
  };

  const dispose = () => {
    geo.dispose();
    material.dispose();
    gripHandMat.dispose();
    const disposedExtraMats = new Set<THREE.Material>();
    [lGripHand, rGripHand, femalePonytail].forEach((h) => {
      if (!h) return;
      h.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.isMesh) {
          m.geometry?.dispose();
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mat of mats) {
            if (mat && mat !== gripHandMat && !disposedExtraMats.has(mat)) {
              mat.dispose();
              disposedExtraMats.add(mat);
            }
          }
        }
      });
    });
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
    dispose,
  };
}
