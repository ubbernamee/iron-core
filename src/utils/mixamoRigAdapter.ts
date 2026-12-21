import * as THREE from 'three';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { dampAlpha, disposeObject3DResources, getMicroReliefBumpMap } from './studio3dEnv';
import {
  GLB_APPAREL_COMMON_GLSL,
  type AthleteGender,
} from './athleteAnatomy3D';
import { type SkinnedAthleteRig } from './skinnedAthleteRig';
import { MUSCLE_SLOT_ORDER } from './athleteSculptureLoader';
import type { MuscleGroupId } from '../types';

// Module-level zero-GC scratch math objects shared across all pose updates
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _vD = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _vPole = new THREE.Vector3();
const _vBend = new THREE.Vector3();
const _vMid = new THREE.Vector3();
const _vUDes = new THREE.Vector3();
const _vFDes = new THREE.Vector3();
const _vX = new THREE.Vector3();
const _vY = new THREE.Vector3();
const _vZ = new THREE.Vector3();
const _qSwing = new THREE.Quaternion();
const _qTmp = new THREE.Quaternion();
const _qParentInv = new THREE.Quaternion();
const _qDelta = new THREE.Quaternion();
const _qDes = new THREE.Quaternion();
const _qCurl = new THREE.Quaternion();
const _mBasis = new THREE.Matrix4();

interface BoneRestState {
  bone: THREE.Bone;
  restLocalQuat: THREE.Quaternion;
  restRigQuat: THREE.Quaternion;
  restRigPos: THREE.Vector3;
  offsetFromParentRig: THREE.Vector3;
}

interface FingerCurlBone {
  bone: THREE.Bone;
  restLocalQuat: THREE.Quaternion;
  curlAxisLocal: THREE.Vector3;
  weight: number;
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

/**
 * Measured torso/pelvis centerline Z (meters) in Mixamo raw bind pose
 * (matches `athlete-male-rigged.glb` and `athlete-female-rigged.glb` slices).
 */
function sampleMixamoSpineZ(ny: number, isFemale: boolean): number {
  if (isFemale) {
    const pelvis = -0.025 * gauss(ny, 0.50, 0.08);
    const lumbar = 0.024 * sStep(0.56, 0.65, ny) * (1 - sStep(0.70, 0.80, ny));
    const upper = -0.042 * sStep(0.74, 0.84, ny);
    const calf = -0.014 * (1 - sStep(0.18, 0.38, ny));
    return pelvis + lumbar + upper + calf;
  }
  const pelvis = -0.006 * gauss(ny, 0.51, 0.07);
  const lumbar = 0.022 * sStep(0.54, 0.63, ny) * (1 - sStep(0.66, 0.76, ny));
  const upper = -0.044 * sStep(0.74, 0.84, ny);
  return pelvis + lumbar + upper;
}

function getBoneNameKey(name: string): string {
  const afterColon = name.includes(':') ? name.slice(name.lastIndexOf(':') + 1) : name;
  return afterColon.replace(/^mixamorig[_:\s-]*/i, '');
}

function makeBasisQuat(
  out: THREE.Quaternion,
  xAxis: THREE.Vector3,
  yAxis: THREE.Vector3,
  zAxis: THREE.Vector3
): THREE.Quaternion {
  _mBasis.makeBasis(xAxis, yAxis, zAxis);
  return out.setFromRotationMatrix(_mBasis);
}

/**
 * Builds top-2 muscle mask (`aMuscle`: `[m1, w1, m2, w2]`) plus `[ao, armMask]` (`aAoArm`)
 * combining Mixamo bind-pose bone weights with anatomical coordinates for crisp, non-bleeding zones.
 */
function buildMixamoVertexAttributes(
  geo: THREE.BufferGeometry,
  jointNames: string[],
  minY: number,
  height: number,
  isFemale: boolean
): { muscleAttr: THREE.BufferAttribute; aoArmAttr: THREE.BufferAttribute } {
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  const normAttr = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;
  const jointAttr = geo.getAttribute('skinIndex') as THREE.BufferAttribute | undefined;
  const weightAttr = geo.getAttribute('skinWeight') as THREE.BufferAttribute | undefined;

  const n = posAttr.count;
  const muscleData = new Float32Array(n * 4);
  const aoArmData = new Float32Array(n * 2);
  const invH = 1 / Math.max(1e-4, height);

  // Classify Mixamo skin joints once for fast per-vertex anatomical masks
  const numJoints = jointNames.length;
  const isArmJoint = new Uint8Array(numJoints);
  const isForeHandJoint = new Uint8Array(numJoints);
  const isHeadJoint = new Uint8Array(numJoints);
  const isFootJoint = new Uint8Array(numJoints);
  const isShoulderJoint = new Uint8Array(numJoints);
  const isLegUpperJoint = new Uint8Array(numJoints);
  const isLegLowerJoint = new Uint8Array(numJoints);
  const isTorsoJoint = new Uint8Array(numJoints);

  for (let j = 0; j < numJoints; j++) {
    const k = getBoneNameKey(jointNames[j]);
    if (k.includes('ForeArm') || k.includes('Hand')) {
      isArmJoint[j] = 1;
      isForeHandJoint[j] = 1;
    } else if (k === 'LeftArm' || k === 'RightArm') {
      isArmJoint[j] = 1;
    } else if (k === 'LeftShoulder' || k === 'RightShoulder') {
      isShoulderJoint[j] = 1;
    } else if (k.includes('Head') || k === 'Neck') {
      isHeadJoint[j] = 1;
    } else if (k.includes('Foot') || k.includes('Toe')) {
      isFootJoint[j] = 1;
    } else if (k.includes('UpLeg')) {
      isLegUpperJoint[j] = 1;
    } else if (k === 'LeftLeg' || k === 'RightLeg') {
      isLegLowerJoint[j] = 1;
    } else if (k === 'Hips' || k.startsWith('Spine')) {
      isTorsoJoint[j] = 1;
    }
  }

  const slotW = new Float32Array(14);

  for (let i = 0; i < n; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    const nx = normAttr ? normAttr.getX(i) : 0;
    const nyN = normAttr ? normAttr.getY(i) : 1;
    const nz = normAttr ? normAttr.getZ(i) : 0;
    const ax = x < 0 ? -x : x;
    const ny = (y - minY) * invH;
    const zRel = z - sampleMixamoSpineZ(ny, isFemale);

    let armW = 0;
    let foreHandW = 0;
    let headW = 0;
    let footW = 0;
    let shoulderW = 0;
    let upperLegW = 0;
    let lowerLegW = 0;
    let torsoW = 0;

    if (jointAttr && weightAttr) {
      for (let c = 0; c < 4; c++) {
        const w =
          c === 0
            ? weightAttr.getX(i)
            : c === 1
              ? weightAttr.getY(i)
              : c === 2
                ? weightAttr.getZ(i)
                : weightAttr.getW(i);
        if (w <= 0) continue;
        const j =
          c === 0
            ? jointAttr.getX(i)
            : c === 1
              ? jointAttr.getY(i)
              : c === 2
                ? jointAttr.getZ(i)
                : jointAttr.getW(i);
        if (j < 0 || j >= numJoints) continue;
        if (isArmJoint[j]) armW += w;
        if (isForeHandJoint[j]) foreHandW += w;
        if (isHeadJoint[j]) headW += w;
        if (isFootJoint[j]) footW += w;
        if (isShoulderJoint[j]) shoulderW += w;
        if (isLegUpperJoint[j]) upperLegW += w;
        if (isLegLowerJoint[j]) lowerLegW += w;
        if (isTorsoJoint[j]) torsoW += w;
      }
    }

    // Subtle analytical AO for studio depth
    const footAo = 0.84 + 0.16 * sStep(0.0, 0.08, ny);
    const thighGapAo = 1 - 0.13 * gauss(ny, 0.42, 0.09) * (1 - sStep(0.01, 0.08, ax));
    const armpitAo = 1 - 0.12 * gauss(ny, 0.72, 0.036) * gauss(ax, isFemale ? 0.155 : 0.19, 0.035);
    const neckAo = 1 - 0.09 * gauss(ny, 0.845, 0.024) * (1 - sStep(0.05, 0.10, ax));
    const hemiAo = 0.89 + 0.13 * clamp01(nyN * 0.5 + 0.5);
    const ao = Math.max(0.70, Math.min(1.06, footAo * thighGapAo * armpitAo * neckAo * hemiAo));

    // Exclude forearms/hands from apparel mask cleanly
    aoArmData[i * 2] = ao;
    aoArmData[i * 2 + 1] = clamp01(armW + foreHandW * 0.5);

    const torsoKeep = clamp01(1 - armW * 1.15 - headW * 1.2);
    const upperArmKeep = clamp01(armW * (1 - foreHandW * 1.65));
    const frontScore = clamp01(sStep(-0.022, 0.028, zRel) * 0.70 + sStep(-0.25, 0.35, nz) * 0.30);
    const backScore = clamp01(sStep(-0.022, 0.028, -zRel) * 0.70 + sStep(-0.25, 0.35, -nz) * 0.30);
    const headFade = clamp01(1 - headW * 1.35) * (1 - sStep(0.835, 0.865, ny));
    const footFade = clamp01(1 - footW * 1.35) * sStep(0.068, 0.115, ny);

    slotW.fill(0);

    // 0: chest
    if (ny > 0.67 && ny < 0.82 && torsoKeep > 0.05) {
      const h = gauss(ny, isFemale ? 0.742 : 0.748, 0.042) * sStep(0.675, 0.705, ny) * (1 - sStep(0.79, 0.82, ny));
      const xW = 1 - sStep(isFemale ? 0.135 : 0.175, isFemale ? 0.18 : 0.225, ax);
      slotW[0] = h * xW * frontScore * torsoKeep;
    }

    // 1/2/3: front / side / rear deltoids
    if (ny > 0.72 && ny < 0.835 && ax > (isFemale ? 0.115 : 0.145) && foreHandW < 0.25) {
      const capH = gauss(ny, isFemale ? 0.780 : 0.778, 0.032) * (1 - sStep(0.815, 0.838, ny));
      const boneW = clamp01(shoulderW * 0.7 + armW * 1.05);
      const capX = sStep(isFemale ? 0.12 : 0.15, isFemale ? 0.165 : 0.20, ax) * (1 - sStep(isFemale ? 0.255 : 0.31, isFemale ? 0.30 : 0.36, ax));
      const cap = capH * capX * boneW * clamp01(1 - foreHandW * 2.0);
      const latW = sStep(0.42, 0.80, Math.abs(nx));
      slotW[1] = cap * frontScore * (1 - latW * 0.35);
      slotW[2] = cap * latW * 0.96;
      slotW[3] = cap * backScore * (1 - latW * 0.35);
    }

    // 4/5: triceps / biceps (upper arm only — stops cleanly above elbow/forearm)
    if (upperArmKeep > 0.05 && ny > 0.62 && ny < 0.785) {
      const uBand = sStep(0.625, 0.665, ny) * (1 - sStep(0.75, 0.785, ny));
      const aFront = clamp01(sStep(-0.025, 0.030, z + 0.055) * 0.55 + sStep(-0.20, 0.35, nz) * 0.45);
      const aBack = clamp01(sStep(-0.025, 0.030, -(z + 0.055)) * 0.55 + sStep(-0.20, 0.35, -nz) * 0.45);
      slotW[5] = upperArmKeep * uBand * aFront;
      slotW[4] = upperArmKeep * uBand * aBack;
    }

    // 6: lats
    if (ny > 0.57 && ny < 0.78 && torsoKeep > 0.05) {
      const h = gauss(ny, 0.695, 0.052) * sStep(0.575, 0.625, ny) * (1 - sStep(0.745, 0.78, ny));
      const xW = sStep(0.032, 0.095, ax) * (1 - sStep(isFemale ? 0.165 : 0.21, isFemale ? 0.21 : 0.255, ax));
      slotW[6] = h * xW * backScore * torsoKeep;
    }

    // 7: upper_back (trapezius & rhomboids)
    if (ny > 0.71 && ny < 0.855) {
      const h = gauss(ny, 0.790, 0.040) * sStep(0.715, 0.748, ny) * headFade;
      const xW = 1 - sStep(isFemale ? 0.125 : 0.16, isFemale ? 0.18 : 0.22, ax);
      slotW[7] = h * xW * backScore * clamp01(torsoKeep + shoulderW * 0.5);
    }

    // 8: lower_back (erector spinae)
    if (ny > 0.53 && ny < 0.68 && torsoKeep > 0.05) {
      const h = gauss(ny, isFemale ? 0.616 : 0.605, 0.044) * sStep(0.54, 0.575, ny) * (1 - sStep(0.645, 0.68, ny));
      const xW = 1 - sStep(isFemale ? 0.08 : 0.075, isFemale ? 0.145 : 0.14, ax);
      slotW[8] = h * xW * backScore * torsoKeep;
    }

    // 9/10: quads / hamstrings (thigh bone driven)
    const thighMask = clamp01(upperLegW * 1.1 + (ny > 0.28 && ny < 0.51 ? 0.25 : 0)) * (1 - footW);
    if (thighMask > 0.04 && ny > 0.265 && ny < 0.525 && ax < 0.255) {
      const h = sStep(0.275, 0.32, ny) * (1 - sStep(0.47, 0.525, ny));
      slotW[9] = thighMask * h * frontScore;
      slotW[10] = thighMask * h * backScore * (1 - sStep(0.45, 0.495, ny) * 0.65);
    }

    // 11: glutes (posterior pelvis)
    if (ny > 0.445 && ny < 0.58 && torsoW + upperLegW > 0.25) {
      const h = gauss(ny, isFemale ? 0.518 : 0.510, 0.040) * sStep(0.45, 0.48, ny) * (1 - sStep(0.55, 0.585, ny));
      const xW = 1 - sStep(isFemale ? 0.19 : 0.195, isFemale ? 0.24 : 0.245, ax);
      slotW[11] = h * xW * backScore;
    }

    // 12: calves (lower leg bone driven)
    const calfMask = clamp01(lowerLegW * 1.15) * footFade;
    if (calfMask > 0.04 && ny > 0.068 && ny < 0.30) {
      const h = gauss(ny, 0.195, 0.056) * (1 - sStep(0.26, 0.30, ny));
      slotW[12] = calfMask * h * (0.42 + 0.58 * backScore);
    }

    // 13: core
    if (ny > 0.53 && ny < 0.71 && torsoKeep > 0.05) {
      const h = gauss(ny, 0.620, 0.052) * sStep(0.535, 0.568, ny) * (1 - sStep(0.67, 0.71, ny));
      const xW = 1 - sStep(isFemale ? 0.13 : 0.15, isFemale ? 0.17 : 0.195, ax);
      slotW[13] = h * xW * frontScore * torsoKeep;
    }

    let m1 = -1;
    let w1 = 0;
    let m2 = -1;
    let w2 = 0;
    for (let m = 0; m < 14; m++) {
      const w = slotW[m];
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

    const o4 = i * 4;
    muscleData[o4] = w1 > 0.04 ? m1 : -1;
    muscleData[o4 + 1] = w1 > 0.04 ? Math.min(1, w1) : 0;
    muscleData[o4 + 2] = w2 > 0.06 ? m2 : -1;
    muscleData[o4 + 3] = w2 > 0.06 ? Math.min(1, w2) : 0;
  }

  return {
    muscleAttr: new THREE.BufferAttribute(muscleData, 4),
    aoArmAttr: new THREE.BufferAttribute(aoArmData, 2),
  };
}

/**
 * Custom Mixamo apparel shader extension: locks matte compression shorts (M+F) and
 * sports top (F) tightly to torso/pelvis using `vArmMask` so garments never bleed onto arms
 * and completely occlude muscle heatmap glow. GLSL ES 1.00 / Metal / Adreno safe.
 */
const MIXAMO_APPAREL_FRAGMENT_GLSL = `
  vec3 mxApparel = vec3(0.0);
  if (vArmMask < 0.45) {
    float mxTorsoFade = 1.0 - smoothstep(0.22, 0.45, vArmMask);
    mxApparel = icEvalGlbApparel(vec3(vBasePos.x, vBasePos.y - uMinY, vBasePos.z), uModelHeight, uGenderFemale);
    mxApparel.x *= mxTorsoFade;
    if (mxApparel.x > 0.001) {
      float rib = 0.95 + 0.05 * sin(((vBasePos.y - uMinY) / max(uModelHeight, 0.001)) * 500.0 + abs(vBasePos.x) * 68.0);
      vec3 fabricBase = mix(vec3(0.032, 0.038, 0.052), vec3(0.056, 0.062, 0.078), uIsLight);
      vec3 fabricCol = fabricBase * mix(rib, 0.72, mxApparel.y) + vec3(0.018, 0.022, 0.030) * mxApparel.z;
      diffuseColor.rgb = mix(diffuseColor.rgb, fabricCol, mxApparel.x);
    }
  }
`;

export function createMixamoAthleteRig(
  gltfScene: THREE.Object3D,
  isLightTheme: boolean,
  gender: AthleteGender = 'male',
  enableShadows = true
): SkinnedAthleteRig {
  const isFemale = gender === 'female';
  const root = new THREE.Group();
  const clonedScene = cloneSkeleton(gltfScene);

  let targetMesh: THREE.SkinnedMesh | null = null;
  clonedScene.traverse((obj) => {
    if (!targetMesh && (obj as THREE.SkinnedMesh).isSkinnedMesh) {
      targetMesh = obj as THREE.SkinnedMesh;
    }
  });
  if (!targetMesh) {
    disposeObject3DResources(clonedScene);
    throw new Error(`Mixamo GLB (${gender}) contains no SkinnedMesh`);
  }
  const mesh = targetMesh as THREE.SkinnedMesh;

  // Clone geometry so per-rig custom attributes & dispose() never mutate cached GLTF template
  const oldGeo = mesh.geometry;
  const geo = oldGeo.clone();
  mesh.geometry = geo;

  // Dispose cloned placeholder material from GLTFLoader before attaching our studio shader
  const prevMats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
  for (let i = 0; i < prevMats.length; i++) {
    prevMats[i].dispose();
  }

  // Ensure normals exist for smooth studio lighting
  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }

  // Measure raw bind-pose height & foot sole height in meters
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  let minY = Infinity;
  let maxY = -Infinity;
  let footMinY = Infinity;
  for (let i = 0; i < posAttr.count; i++) {
    const py = posAttr.getY(i);
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
    if (py < 0.08 && py < footMinY) footMinY = py;
  }
  if (!Number.isFinite(minY)) minY = 0;
  if (!Number.isFinite(maxY)) maxY = 1.9;
  if (!Number.isFinite(footMinY)) footMinY = minY;
  const rawHeight = Math.max(0.5, maxY - minY);

  // Target realistic stature inside gym equipment (male ~1.76m, female ~1.66m)
  const targetHeight = isFemale ? 1.66 : 1.76;
  const MODEL_SCALE = targetHeight / rawHeight;

  // Map skeleton bones safely by stripped Mixamo name
  const bones = mesh.skeleton.bones;
  const boneByKey = new Map<string, THREE.Bone>();
  const jointNames: string[] = [];
  for (let i = 0; i < bones.length; i++) {
    const b = bones[i];
    jointNames.push(b.name);
    boneByKey.set(getBoneNameKey(b.name), b);
  }

  const req = (key: string): THREE.Bone => {
    const b = boneByKey.get(key);
    if (!b) {
      disposeObject3DResources(clonedScene);
      throw new Error(`Mixamo GLB (${gender}) missing required bone: ${key}`);
    }
    return b;
  };
  const opt = (key: string): THREE.Bone | null => boneByKey.get(key) ?? null;

  // Attach scene to unscaled root to snapshot exact rest transforms in unscaled meters
  root.add(clonedScene);
  root.updateMatrixWorld(true);

  const hips = req('Hips');
  const spine = req('Spine');
  const spine1 = req('Spine1');
  const spine2 = req('Spine2');
  const neck = req('Neck');
  const head = req('Head');

  const lShoulder = req('LeftShoulder');
  const lArm = req('LeftArm');
  const lForeArm = req('LeftForeArm');
  const lHand = req('LeftHand');

  const rShoulder = req('RightShoulder');
  const rArm = req('RightArm');
  const rForeArm = req('RightForeArm');
  const rHand = req('RightHand');

  const lUpLeg = req('LeftUpLeg');
  const lLeg = req('LeftLeg');
  const lFoot = req('LeftFoot');

  const rUpLeg = req('RightUpLeg');
  const rLeg = req('RightLeg');
  const rFoot = req('RightFoot');

  // Optional finger/thumb/toe bones (female GLB omits Thumb1..4!)
  const lIndex1 = opt('LeftHandIndex1');
  const lIndex2 = opt('LeftHandIndex2');
  const lIndex3 = opt('LeftHandIndex3');
  const lThumb1 = opt('LeftHandThumb1');
  const lThumb2 = opt('LeftHandThumb2');
  const lThumb3 = opt('LeftHandThumb3');

  const rIndex1 = opt('RightHandIndex1');
  const rIndex2 = opt('RightHandIndex2');
  const rIndex3 = opt('RightHandIndex3');
  const rThumb1 = opt('RightHandThumb1');
  const rThumb2 = opt('RightHandThumb2');
  const rThumb3 = opt('RightHandThumb3');

  // Capture Armature transform (R=+90°X, S=0.01) so Hips moves/rotates in clean unscaled meters
  const armature = hips.parent;
  const invArmatureMat = new THREE.Matrix4();
  const invArmatureQuat = new THREE.Quaternion();
  if (armature) {
    armature.updateMatrix();
    invArmatureMat.copy(armature.matrix).invert();
    invArmatureQuat.copy(armature.quaternion).invert();
  }

  const snapRest = (bone: THREE.Bone, parent?: THREE.Bone): BoneRestState => {
    const restRigPos = new THREE.Vector3();
    const restRigQuat = new THREE.Quaternion();
    bone.getWorldPosition(restRigPos);
    bone.getWorldQuaternion(restRigQuat);
    const offsetFromParentRig = new THREE.Vector3();
    if (parent) {
      const parentPos = new THREE.Vector3();
      parent.getWorldPosition(parentPos);
      offsetFromParentRig.subVectors(restRigPos, parentPos);
    }
    return {
      bone,
      restLocalQuat: bone.quaternion.clone(),
      restRigQuat,
      restRigPos,
      offsetFromParentRig,
    };
  };

  const sHips = snapRest(hips);
  const sSpine = snapRest(spine, hips);
  const sSpine1 = snapRest(spine1, spine);
  const sSpine2 = snapRest(spine2, spine1);
  const sNeck = snapRest(neck, spine2);
  const sHead = snapRest(head, neck);

  const sLShoulder = snapRest(lShoulder, spine2);
  const sLArm = snapRest(lArm, lShoulder);
  const sLFore = snapRest(lForeArm, lArm);
  const sLHand = snapRest(lHand, lForeArm);

  const sRShoulder = snapRest(rShoulder, spine2);
  const sRArm = snapRest(rArm, rShoulder);
  const sRFore = snapRest(rForeArm, rArm);
  const sRHand = snapRest(rHand, rForeArm);

  const sLUpLeg = snapRest(lUpLeg, hips);
  const sLLeg = snapRest(lLeg, lUpLeg);
  const sLFoot = snapRest(lFoot, lLeg);

  const sRUpLeg = snapRest(rUpLeg, hips);
  const sRLeg = snapRest(rLeg, rUpLeg);
  const sRFoot = snapRest(rFoot, rLeg);

  // Rest segment directions & exact lengths in unscaled meters
  const makeSeg = (a: BoneRestState, b: BoneRestState) => {
    const vec = new THREE.Vector3().subVectors(b.restRigPos, a.restRigPos);
    return { len: vec.length(), dir: vec.clone().normalize() };
  };

  const lUpperSeg = makeSeg(sLArm, sLFore);
  const lForeSeg = makeSeg(sLFore, sLHand);
  const rUpperSeg = makeSeg(sRArm, sRFore);
  const rForeSeg = makeSeg(sRFore, sRHand);

  const lThighSeg = makeSeg(sLUpLeg, sLLeg);
  const lShinSeg = makeSeg(sLLeg, sLFoot);
  const rThighSeg = makeSeg(sRUpLeg, sRLeg);
  const rShinSeg = makeSeg(sRLeg, sRFoot);

  const ankleHeightL = Math.max(0.06, sLFoot.restRigPos.y - footMinY);
  const ankleHeightR = Math.max(0.06, sRFoot.restRigPos.y - footMinY);
  const avgAnkleHeight = (ankleHeightL + ankleHeightR) * 0.5;
  const standHipsToAnkle =
    ((sHips.restRigPos.y - sLFoot.restRigPos.y) + (sHips.restRigPos.y - sRFoot.restRigPos.y)) * 0.5;
  const standHipsYUnscaled = avgAnkleHeight + standHipsToAnkle;
  const hipsToSpine2Len = sSpine2.restRigPos.y - sHips.restRigPos.y;
  const maxArmReach = Math.min(lUpperSeg.len + lForeSeg.len, rUpperSeg.len + rForeSeg.len);
  const shoulderHalfWidthScaled =
    Math.abs(sLArm.restRigPos.x - sRArm.restRigPos.x) * 0.5 * MODEL_SCALE;

  // Build anatomical hand rest bases & finger curl axes (handles distinct male/female rest quats)
  const buildHandSetup = (
    side: 'left' | 'right',
    sHand: BoneRestState,
    foreDir: THREE.Vector3,
    indexBones: Array<THREE.Bone | null>,
    thumbBones: Array<THREE.Bone | null>
  ) => {
    const fDir = new THREE.Vector3().copy(foreDir);
    if (indexBones[0]) {
      const idxPos = new THREE.Vector3();
      indexBones[0].getWorldPosition(idxPos);
      fDir.subVectors(idxPos, sHand.restRigPos);
      if (fDir.lengthSq() > 1e-6) fDir.normalize();
      else fDir.copy(foreDir);
    }
    // Both GLBs stand facing +Z with thumbs pointing +Z and palms inward (-X for left, +X for right)
    const tBase = new THREE.Vector3(0, 0, 1);
    if (thumbBones[0]) {
      const tbPos = new THREE.Vector3();
      thumbBones[0].getWorldPosition(tbPos);
      tBase.subVectors(tbPos, sHand.restRigPos);
    }
    tBase.addScaledVector(fDir, -tBase.dot(fDir));
    if (tBase.lengthSq() < 1e-5) tBase.set(0, 0, 1);
    tBase.normalize();
    if (tBase.z < 0) tBase.negate();

    // Anatomical right-handed basis: Left palm = f x t, Right palm = t x f
    const pDir = new THREE.Vector3();
    if (side === 'left') pDir.crossVectors(fDir, tBase).normalize();
    else pDir.crossVectors(tBase, fDir).normalize();

    // Enforce right-handed basis Z = side === 'left' ? -palm : +palm
    const zAxis = pDir.clone();
    if (side === 'left') zAxis.negate();
    const restBasisQuat = new THREE.Quaternion();
    makeBasisQuat(restBasisQuat, tBase, fDir, zAxis);
    const restBasisInv = restBasisQuat.clone().invert();

    // Universal curl axis: rotating by +angle curls fDir -> pDir
    const curlAxisRig = new THREE.Vector3().crossVectors(fDir, pDir).normalize();

    const makeCurlList = (
      list: Array<THREE.Bone | null>,
      weights: number[],
      axisRig: THREE.Vector3
    ): FingerCurlBone[] => {
      const out: FingerCurlBone[] = [];
      let parentRigQuat = sHand.restRigQuat;
      const pQ = new THREE.Quaternion();
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        if (!b) break;
        const axisLocal = axisRig.clone().applyQuaternion(parentRigQuat.clone().invert()).normalize();
        out.push({
          bone: b,
          restLocalQuat: b.quaternion.clone(),
          curlAxisLocal: axisLocal,
          weight: weights[i] ?? 0.5,
        });
        b.getWorldQuaternion(pQ);
        parentRigQuat = pQ.clone();
      }
      return out;
    };

    const indexCurl = makeCurlList(indexBones, [1.0, 1.18, 0.85], curlAxisRig);
    // Thumb wraps across the opposite side of the bar toward palm/fingers
    const thumbAxisRig = new THREE.Vector3()
      .crossVectors(tBase, pDir)
      .addScaledVector(curlAxisRig, 0.35)
      .normalize();
    const thumbCurl = makeCurlList(thumbBones, [0.52, 0.65, 0.42], thumbAxisRig);

    return { restBasisInv, indexCurl, thumbCurl };
  };

  const lHandSetup = buildHandSetup(
    'left',
    sLHand,
    lForeSeg.dir,
    [lIndex1, lIndex2, lIndex3],
    [lThumb1, lThumb2, lThumb3]
  );
  const rHandSetup = buildHandSetup(
    'right',
    sRHand,
    rForeSeg.dir,
    [rIndex1, rIndex2, rIndex3],
    [rThumb1, rThumb2, rThumb3]
  );

  // Build vertex muscle masks & AO/arm-exclusion attributes on cloned geometry
  const { muscleAttr, aoArmAttr } = buildMixamoVertexAttributes(
    geo,
    jointNames,
    minY,
    rawHeight,
    isFemale
  );
  geo.setAttribute('aMuscle', muscleAttr);
  geo.setAttribute('aAoArm', aoArmAttr);

  // Apply uniform stature scale AFTER rest-pose snapshot
  root.scale.setScalar(MODEL_SCALE);

  // GPU uniforms (zero CPU vertex loops during animation!)
  const muscleLoadValues = new Float32Array(14);
  const uIsLight = { value: isLightTheme ? 1 : 0 };
  const uGenderFemale = { value: isFemale ? 1 : 0 };
  const uModelHeight = { value: rawHeight };
  const uMinY = { value: minY };
  const uTime = { value: 0 };
  const uReducedMotion = { value: 0 };
  const uBaseAlbedo = {
    value: isLightTheme
      ? new THREE.Color(0.24, 0.25, 0.27)
      : new THREE.Color(0.18, 0.20, 0.24),
  };
  const uMuscleLoad = { value: muscleLoadValues };

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    dithering: true,
    bumpMap: getMicroReliefBumpMap(),
    bumpScale: 0.0055,
    roughness: isLightTheme ? 0.76 : 0.72,
    metalness: isLightTheme ? 0.02 : 0.04,
    envMapIntensity: isLightTheme ? 0.34 : 0.42,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uIsLight = uIsLight;
    shader.uniforms.uGenderFemale = uGenderFemale;
    shader.uniforms.uModelHeight = uModelHeight;
    shader.uniforms.uMinY = uMinY;
    shader.uniforms.uTime = uTime;
    shader.uniforms.uReducedMotion = uReducedMotion;
    shader.uniforms.uBaseAlbedo = uBaseAlbedo;
    shader.uniforms.uMuscleLoad = uMuscleLoad;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 aMuscle;
attribute vec2 aAoArm;
uniform float uMuscleLoad[14];
varying vec3 vBasePos;
varying float vHeat;
varying float vAo;
varying float vArmMask;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vBasePos = position;
vAo = aAoArm.x;
vArmMask = aAoArm.y;
float mHeat = 0.0;
for (int i = 0; i < 14; i++) {
  float fi = float(i);
  if (abs(aMuscle.x - fi) < 0.25) mHeat += uMuscleLoad[i] * aMuscle.y;
  if (abs(aMuscle.z - fi) < 0.25) mHeat += uMuscleLoad[i] * aMuscle.w * 0.72;
}
float cHeat = clamp(mHeat, 0.0, 1.0);
float sHeat = cHeat * cHeat * (3.0 - 2.0 * cHeat);
vHeat = sHeat * (0.65 + 0.35 * sHeat);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vBasePos;
varying float vHeat;
varying float vAo;
varying float vArmMask;
uniform float uIsLight;
uniform float uGenderFemale;
uniform float uModelHeight;
uniform float uMinY;
uniform float uTime;
uniform float uReducedMotion;
uniform vec3 uBaseAlbedo;
${GLB_APPAREL_COMMON_GLSL}`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec3 skinBase = uBaseAlbedo * vAo;
if (vHeat > 0.01) {
  vec3 lowH = vec3(0.95, 0.56, 0.16);
  vec3 highH = vec3(0.94, 0.18, 0.38);
  float ht = clamp((vHeat - 0.30) * 1.65, 0.0, 1.0);
  vec3 heatRgb = mix(lowH, highH, ht) * (0.64 + 0.36 * vAo);
  float hMix = clamp(vHeat * mix(0.84, 0.78, uIsLight), 0.0, 0.88);
  skinBase = mix(skinBase, heatRgb, hMix);
}
diffuseColor.rgb = skinBase;
${MIXAMO_APPAREL_FRAGMENT_GLSL}`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
if (mxApparel.x > 0.001) {
  roughnessFactor = mix(roughnessFactor, 0.86, mxApparel.x);
}`
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
if (mxApparel.x > 0.001) {
  metalnessFactor = mix(metalnessFactor, 0.02, mxApparel.x);
}`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
vec3 mxN = normalize(vNormal);
vec3 mxV = normalize(vViewPosition);
float mxF = 1.0 - clamp(abs(dot(mxN, mxV)), 0.0, 1.0);
float mxFresnel = mxF * mxF * mxF;
float mxPulse = uReducedMotion > 0.5 ? 1.0 : (0.90 + 0.10 * sin(uTime * 3.4));
vec3 darkRim = vec3(0.76, 0.84, 0.96) * mxFresnel * 0.13 * (1.0 - uIsLight);
vec3 heatGlow = mix(vec3(0.96, 0.54, 0.18), vec3(0.96, 0.22, 0.44), clamp((vHeat - 0.32) * 1.6, 0.0, 1.0));
vec3 skinEm = darkRim + heatGlow * vHeat * (0.48 + 0.42 * mxFresnel) * mxPulse * 0.52 * (1.0 - uIsLight);
vec3 fabricSheen = vec3(0.08, 0.10, 0.14) * mxFresnel * 0.14 * (1.0 - uIsLight);
totalEmissiveRadiance += mix(skinEm, fabricSheen, mxApparel.x);`
      );
  };

  mesh.material = material;
  mesh.castShadow = enableShadows;
  mesh.receiveShadow = enableShadows;
  mesh.frustumCulled = false;

  // Preallocated tracked rig transforms (zero updateMatrixWorld thrashing mid-pose)
  const hipsPos = new THREE.Vector3();
  const hipsQuat = new THREE.Quaternion();
  const spinePos = new THREE.Vector3();
  const spineQuat = new THREE.Quaternion();
  const spine1Pos = new THREE.Vector3();
  const spine1Quat = new THREE.Quaternion();
  const spine2Pos = new THREE.Vector3();
  const spine2Quat = new THREE.Quaternion();
  const lShPos = new THREE.Vector3();
  const lShQuat = new THREE.Quaternion();
  const rShPos = new THREE.Vector3();
  const rShQuat = new THREE.Quaternion();
  const lArmPos = new THREE.Vector3();
  const rArmPos = new THREE.Vector3();
  const lUpLegPos = new THREE.Vector3();
  const rUpLegPos = new THREE.Vector3();
  const lForeQuatOut = new THREE.Quaternion();
  const rForeQuatOut = new THREE.Quaternion();
  const lShinQuatOut = new THREE.Quaternion();
  const rShinQuatOut = new THREE.Quaternion();
  const lKneePosOut = new THREE.Vector3();
  const rKneePosOut = new THREE.Vector3();

  const tmpTargetL = new THREE.Vector3();
  const tmpTargetR = new THREE.Vector3();
  const tmpPoleL = new THREE.Vector3();
  const tmpPoleR = new THREE.Vector3();
  const tmpThumb = new THREE.Vector3();
  const tmpFinger = new THREE.Vector3();
  const tmpPalm = new THREE.Vector3();
  const tmpWorldA = new THREE.Vector3();
  const tmpWorldB = new THREE.Vector3();
  const poseResult = {
    barY: 0,
    barZ: 0,
    faultPosA: null as THREE.Vector3 | null,
    faultPosB: null as THREE.Vector3 | null,
  };

  // Helper: update child world position in unscaled root space from parent's rig delta
  const computeChildRigPos = (
    out: THREE.Vector3,
    parentPos: THREE.Vector3,
    parentQuat: THREE.Quaternion,
    parentRest: BoneRestState,
    childRest: BoneRestState
  ) => {
    _qParentInv.copy(parentRest.restRigQuat).invert();
    _qDelta.multiplyQuaternions(parentQuat, _qParentInv);
    out.copy(childRest.offsetFromParentRig).applyQuaternion(_qDelta).add(parentPos);
  };

  // Helper: assign bone local quaternion given desired rig-space quaternion & parent rig quaternion
  const applyRigQuat = (
    bone: THREE.Bone,
    parentRigQuat: THREE.Quaternion,
    desiredRigQuat: THREE.Quaternion
  ) => {
    _qParentInv.copy(parentRigQuat).invert();
    bone.quaternion.multiplyQuaternions(_qParentInv, desiredRigQuat);
  };

  // Helper: swing bone around its parent by Euler X (pitch) and optional spine-local Y (scapular retraction)
  const setChainPitch = (
    s: BoneRestState,
    parentPos: THREE.Vector3,
    parentQuat: THREE.Quaternion,
    parentRest: BoneRestState,
    outPos: THREE.Vector3,
    outQuat: THREE.Quaternion,
    pitchX: number,
    retractLocalY = 0
  ) => {
    computeChildRigPos(outPos, parentPos, parentQuat, parentRest, s);
    _vX.set(1, 0, 0);
    _qTmp.setFromAxisAngle(_vX, pitchX);
    if (retractLocalY !== 0) {
      // Apply retraction in torso-local frame before pitch so it pinches shoulder blades in supine & standing poses
      _vY.set(0, 1, 0);
      _qSwing.setFromAxisAngle(_vY, retractLocalY);
      _qTmp.multiply(_qSwing);
    }
    outQuat.multiplyQuaternions(_qTmp, s.restRigQuat);
    applyRigQuat(s.bone, parentQuat, outQuat);
  };

  // Exact analytical 3D Two-Bone IK solver in unscaled root space
  const solveTwoBoneIKRig = (
    sUpper: BoneRestState,
    sLower: BoneRestState,
    upperStart: THREE.Vector3,
    parentRigQuat: THREE.Quaternion,
    upperRestDir: THREE.Vector3,
    lowerRestDir: THREE.Vector3,
    L1: number,
    L2: number,
    targetRig: THREE.Vector3,
    poleDirRig: THREE.Vector3,
    outLowerRigQuat: THREE.Quaternion,
    outMidPos?: THREE.Vector3
  ) => {
    _vD.subVectors(targetRig, upperStart);
    const rawDist = _vD.length();
    if (rawDist < 1e-5) return;

    const minDist = Math.abs(L1 - L2) + 0.015;
    const maxDist = L1 + L2 - 0.0005;
    const d = Math.max(minDist, Math.min(maxDist, rawDist));

    _vDir.copy(_vD).divideScalar(rawDist);
    const cosA = Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)));
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

    _vPole.copy(poleDirRig);
    _vBend.copy(_vPole).addScaledVector(_vDir, -_vPole.dot(_vDir));
    if (_vBend.lengthSq() < 1e-6) {
      _vBend.set(0, 0, 1).cross(_vDir);
      if (_vBend.lengthSq() < 1e-6) _vBend.set(1, 0, 0);
    }
    _vBend.normalize();

    _vMid.copy(upperStart).addScaledVector(_vDir, L1 * cosA).addScaledVector(_vBend, L1 * sinA);
    if (outMidPos) outMidPos.copy(_vMid);

    _vUDes.subVectors(_vMid, upperStart).normalize();
    _vFDes.subVectors(targetRig, _vMid).normalize();

    // Upper bone world quat
    _qSwing.setFromUnitVectors(upperRestDir, _vUDes);
    _qDes.multiplyQuaternions(_qSwing, sUpper.restRigQuat);
    applyRigQuat(sUpper.bone, parentRigQuat, _qDes);

    // Lower bone world quat
    _qSwing.setFromUnitVectors(lowerRestDir, _vFDes);
    outLowerRigQuat.multiplyQuaternions(_qSwing, sLower.restRigQuat);
    applyRigQuat(sLower.bone, _qDes, outLowerRigQuat);
  };

  // Align palm tightly onto horizontal X-axis barbell & curl real Mixamo fingers (+ optional thumbs)
  const alignHandAndCurl = (
    side: 'left' | 'right',
    sHand: BoneRestState,
    foreRigQuat: THREE.Quaternion,
    setup: ReturnType<typeof buildHandSetup>,
    fingerDirY: number,
    fingerDirZ: number,
    fingerCurlRad: number,
    thumbCurlRad: number
  ) => {
    tmpThumb.set(side === 'left' ? -1 : 1, 0, 0);
    tmpFinger.set(0, fingerDirY, fingerDirZ).normalize();
    if (side === 'left') tmpPalm.crossVectors(tmpFinger, tmpThumb).normalize();
    else tmpPalm.crossVectors(tmpThumb, tmpFinger).normalize();

    _vZ.copy(tmpPalm);
    if (side === 'left') _vZ.negate();
    makeBasisQuat(_qDes, tmpThumb, tmpFinger, _vZ);
    _qTmp.multiplyQuaternions(_qDes, setup.restBasisInv).multiply(sHand.restRigQuat);
    applyRigQuat(sHand.bone, foreRigQuat, _qTmp);

    for (let i = 0; i < setup.indexCurl.length; i++) {
      const fb = setup.indexCurl[i];
      _qCurl.setFromAxisAngle(fb.curlAxisLocal, fingerCurlRad * fb.weight);
      fb.bone.quaternion.multiplyQuaternions(_qCurl, fb.restLocalQuat);
    }
    for (let i = 0; i < setup.thumbCurl.length; i++) {
      const tb = setup.thumbCurl[i];
      _qCurl.setFromAxisAngle(tb.curlAxisLocal, thumbCurlRad * tb.weight);
      tb.bone.quaternion.multiplyQuaternions(_qCurl, tb.restLocalQuat);
    }
  };

  // Compute wrist IK target offset cleanly behind/under/above bar center along anatomical palm
  const aimWrist = (
    out: THREE.Vector3,
    side: 'left' | 'right',
    gripX: number,
    barYWorld: number,
    barZWorld: number,
    fingerDirY: number,
    fingerDirZ: number,
    palmAlong: number,
    palmIn: number
  ) => {
    tmpThumb.set(side === 'left' ? -1 : 1, 0, 0);
    tmpFinger.set(0, fingerDirY, fingerDirZ).normalize();
    if (side === 'left') tmpPalm.crossVectors(tmpFinger, tmpThumb).normalize();
    else tmpPalm.crossVectors(tmpThumb, tmpFinger).normalize();

    out.set(
      gripX / MODEL_SCALE,
      barYWorld / MODEL_SCALE - tmpFinger.y * palmAlong - tmpPalm.y * palmIn,
      barZWorld / MODEL_SCALE - tmpFinger.z * palmAlong - tmpPalm.z * palmIn
    );
  };

  // Place flat foot parallel to floor with slight natural toe-out yaw
  const plantFlatFoot = (
    sFoot: BoneRestState,
    shinRigQuat: THREE.Quaternion,
    toeOutYaw: number
  ) => {
    _vY.set(0, 1, 0);
    _qSwing.setFromAxisAngle(_vY, toeOutYaw);
    _qDes.multiplyQuaternions(_qSwing, sFoot.restRigQuat);
    applyRigQuat(sFoot.bone, shinRigQuat, _qDes);
  };

  const applyHipsAndSpine = (
    hipsYWorld: number,
    hipsZWorld: number,
    hipsPitch: number,
    spineTotalPitch: number,
    neckPitch: number,
    retractShoulders = 0
  ) => {
    hipsPos.set(0, hipsYWorld / MODEL_SCALE, hipsZWorld / MODEL_SCALE);
    _vX.set(1, 0, 0);
    _qTmp.setFromAxisAngle(_vX, hipsPitch);
    hipsQuat.multiplyQuaternions(_qTmp, sHips.restRigQuat);

    hips.position.copy(hipsPos).applyMatrix4(invArmatureMat);
    hips.quaternion.multiplyQuaternions(invArmatureQuat, hipsQuat);

    setChainPitch(sSpine, hipsPos, hipsQuat, sHips, spinePos, spineQuat, hipsPitch + spineTotalPitch * 0.40);
    setChainPitch(
      sSpine1,
      spinePos,
      spineQuat,
      sSpine,
      spine1Pos,
      spine1Quat,
      hipsPitch + spineTotalPitch * 0.75
    );
    setChainPitch(sSpine2, spine1Pos, spine1Quat, sSpine1, spine2Pos, spine2Quat, hipsPitch + spineTotalPitch);

    setChainPitch(sNeck, spine2Pos, spine2Quat, sSpine2, _vA, _qDes, hipsPitch + spineTotalPitch + neckPitch * 0.5);
    setChainPitch(sHead, _vA, _qDes, sNeck, _vB, _qTmp, hipsPitch + spineTotalPitch + neckPitch);

    setChainPitch(
      sLShoulder,
      spine2Pos,
      spine2Quat,
      sSpine2,
      lShPos,
      lShQuat,
      hipsPitch + spineTotalPitch,
      retractShoulders
    );
    setChainPitch(
      sRShoulder,
      spine2Pos,
      spine2Quat,
      sSpine2,
      rShPos,
      rShQuat,
      hipsPitch + spineTotalPitch,
      -retractShoulders
    );
    computeChildRigPos(lArmPos, lShPos, lShQuat, sLShoulder, sLArm);
    computeChildRigPos(rArmPos, rShPos, rShQuat, sRShoulder, sRArm);
    computeChildRigPos(lUpLegPos, hipsPos, hipsQuat, sHips, sLUpLeg);
    computeChildRigPos(rUpLegPos, hipsPos, hipsQuat, sHips, sRUpLeg);
  };

  // Precompute neutral palm offset in unscaled meters
  const PALM_ALONG = 0.048;
  const PALM_IN = 0.022;

  const setTheme = (nextLight: boolean) => {
    uIsLight.value = nextLight ? 1 : 0;
    if (nextLight) {
      uBaseAlbedo.value.setRGB(0.24, 0.25, 0.27);
    } else {
      uBaseAlbedo.value.setRGB(0.18, 0.20, 0.24);
    }
    material.roughness = nextLight ? 0.76 : 0.72;
    material.metalness = nextLight ? 0.02 : 0.04;
    material.envMapIntensity = nextLight ? 0.34 : 0.42;
  };

  let heatmapInitialized = false;
  let lastShowHeatmap = false;
  const updateMuscleHeatmap: SkinnedAthleteRig['updateMuscleHeatmap'] = (
    loads,
    showHeatmap,
    dt = 1 / 60,
    reducedMotion = false
  ) => {
    uReducedMotion.value = reducedMotion ? 1 : 0;
    if (showHeatmap && !reducedMotion) {
      uTime.value = (uTime.value + Math.min(0.05, Math.max(0, dt))) % 1000;
    }

    const alpha = !heatmapInitialized || reducedMotion ? 1 : dampAlpha(11, dt);
    let maxDelta = 0;
    for (let m = 0; m < 14; m++) {
      const raw = showHeatmap ? (loads[MUSCLE_SLOT_ORDER[m]] || 0) : 0;
      const target = raw <= 0 ? 0 : raw >= 1 ? 1 : raw;
      const prev = muscleLoadValues[m];
      const diff = target - prev;
      const absDiff = diff < 0 ? -diff : diff;
      if (absDiff > maxDelta) maxDelta = absDiff;
      muscleLoadValues[m] = absDiff < 1e-3 ? target : prev + diff * alpha;
    }

    heatmapInitialized = true;
    const activeChanged = showHeatmap !== lastShowHeatmap;
    lastShowHeatmap = showHeatmap;
    return maxDelta > 1e-3 || activeChanged;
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
      // Pad top = 0.51, base top = 0.065; back rests flush on pad without sinking into leather
      const backDepth = (isFemale ? 0.150 : 0.170) * MODEL_SCALE;
      const hipLiftFault = isFault ? rep * 0.08 : 0;
      const hipsY = 0.51 + backDepth + hipLiftFault;
      const hipsZ = 0.30;
      const hipsPitch = -Math.PI / 2 + (isFault ? rep * 0.12 : 0);
      const spinePitch = isFault ? 0.02 : -0.06;
      applyHipsAndSpine(hipsY, hipsZ, hipsPitch, spinePitch, 0.06, isFault ? 0 : 0.09);

      const shY = (lArmPos.y + rArmPos.y) * 0.5 * MODEL_SCALE;
      const shZ = (lArmPos.z + rArmPos.z) * 0.5 * MODEL_SCALE;
      const gripX = isFemale ? 0.30 : 0.35;
      const gripDx = Math.max(0.02, gripX - shoulderHalfWidthScaled);
      const reachScaled = maxArmReach * MODEL_SCALE;
      const maxVertReach = Math.sqrt(Math.max(0.04, reachScaled * reachScaled - gripDx * gripDx));
      const lockoutY = shY + maxVertReach * 0.92;
      // Calibrated against GLB chest peak + shaft radius (0.022m) => ~1.9cm crisp surface clearance at rep=1
      const bottomY = shY + (isFemale ? 0.268 : 0.275) * MODEL_SCALE;
      outBarY = lockoutY - rep * (lockoutY - bottomY);
      outBarZ = shZ + (isFault ? 0.02 - rep * 0.06 : 0.04 + rep * 0.09);

      const fY = 0.92;
      const fZ = -0.39;
      aimWrist(tmpTargetL, 'left', gripX, outBarY, outBarZ, fY, fZ, PALM_ALONG, PALM_IN);
      aimWrist(tmpTargetR, 'right', -gripX, outBarY, outBarZ, fY, fZ, PALM_ALONG, PALM_IN);

      if (isFault) {
        // Flared 90-deg elbows pointing toward head (-Z)
        tmpPoleL.set(0.92, -0.18, -0.35).normalize();
        tmpPoleR.set(-0.92, -0.18, -0.35).normalize();
      } else {
        // Safe tucked elbows (~45-60 deg toward feet +Z)
        tmpPoleL.set(0.70, -0.52, 0.49).normalize();
        tmpPoleR.set(-0.70, -0.52, 0.49).normalize();
      }

      solveTwoBoneIKRig(sLArm, sLFore, lArmPos, lShQuat, lUpperSeg.dir, lForeSeg.dir, lUpperSeg.len, lForeSeg.len, tmpTargetL, tmpPoleL, lForeQuatOut);
      solveTwoBoneIKRig(sRArm, sRFore, rArmPos, rShQuat, rUpperSeg.dir, rForeSeg.dir, rUpperSeg.len, rForeSeg.len, tmpTargetR, tmpPoleR, rForeQuatOut);
      alignHandAndCurl('left', sLHand, lForeQuatOut, lHandSetup, fY, fZ, 1.05, 0.85);
      alignHandAndCurl('right', sRHand, rForeQuatOut, rHandSetup, fY, fZ, 1.05, 0.85);

      // Feet planted firmly on bench base (y = 0.065) straddling bench front leg
      const ankleY = (0.065 + avgAnkleHeight * MODEL_SCALE) / MODEL_SCALE;
      tmpTargetL.set(0.26 / MODEL_SCALE, ankleY, 0.65 / MODEL_SCALE);
      tmpTargetR.set(-0.26 / MODEL_SCALE, ankleY, 0.65 / MODEL_SCALE);
      tmpPoleL.set(0.22, 0.72, 0.66).normalize();
      tmpPoleR.set(-0.22, 0.72, 0.66).normalize();
      solveTwoBoneIKRig(sLUpLeg, sLLeg, lUpLegPos, hipsQuat, lThighSeg.dir, lShinSeg.dir, lThighSeg.len, lShinSeg.len, tmpTargetL, tmpPoleL, lShinQuatOut);
      solveTwoBoneIKRig(sRUpLeg, sRLeg, rUpLegPos, hipsQuat, rThighSeg.dir, rShinSeg.dir, rThighSeg.len, rShinSeg.len, tmpTargetR, tmpPoleR, rShinQuatOut);
      plantFlatFoot(sLFoot, lShinQuatOut, 0.18);
      plantFlatFoot(sRFoot, rShinQuatOut, -0.18);

      if (isFault) {
        tmpWorldA.copy(lArmPos).multiplyScalar(MODEL_SCALE);
        tmpWorldB.copy(rArmPos).multiplyScalar(MODEL_SCALE);
        faultPosA = tmpWorldA;
        faultPosB = tmpWorldB;
      }
    } else if (station === 'hip_thrust') {
      // Scapulae pivot pinned against dedicated bench front roll (top = 0.46, front = -0.26)
      const scapY = 0.47;
      const scapZ = -0.29;
      const torsoLen = hipsToSpine2Len * MODEL_SCALE;
      const hingeAngle = rep * 0.62;
      const hipsY = scapY - Math.sin(hingeAngle) * torsoLen;
      const hipsZ = scapZ + Math.cos(hingeAngle) * torsoLen;
      const hipsPitch = -Math.PI / 2 + hingeAngle;
      const spinePitch = 0.08 + (isFault ? -(1 - rep) * 0.24 : 0);
      const neckPitch = isFault ? -0.25 : 0.28;
      applyHipsAndSpine(hipsY, hipsZ, hipsPitch, spinePitch, neckPitch, 0.04);

      // Clear hip crease surface + 0.038m foam pad radius (zero clipping)
      const hipFrontDepth = (isFemale ? 0.125 : 0.138) * MODEL_SCALE;
      outBarY = hipsY + hipFrontDepth + 0.042;
      outBarZ = hipsZ + 0.025;

      // Wide bare-shaft grip cleanly outside foam pad (|x|<=0.21) and thighs (|x|<=0.22)
      const hipGripX = isFemale ? 0.30 : 0.34;
      // Neutral overhand grip matching forearm elevation (no limp 90-deg wrist droop)
      const fY = 0.26 - rep * 0.18;
      const fZ = Math.sqrt(Math.max(0.01, 1 - fY * fY));
      aimWrist(tmpTargetL, 'left', hipGripX, outBarY, outBarZ, fY, fZ, PALM_ALONG * 0.80, PALM_IN);
      aimWrist(tmpTargetR, 'right', -hipGripX, outBarY, outBarZ, fY, fZ, PALM_ALONG * 0.80, PALM_IN);
      // Elbows tucked naturally down-and-back toward bench/sides instead of flaring up
      tmpPoleL.set(0.58, -0.78, -0.24).normalize();
      tmpPoleR.set(-0.58, -0.78, -0.24).normalize();

      solveTwoBoneIKRig(sLArm, sLFore, lArmPos, lShQuat, lUpperSeg.dir, lForeSeg.dir, lUpperSeg.len, lForeSeg.len, tmpTargetL, tmpPoleL, lForeQuatOut);
      solveTwoBoneIKRig(sRArm, sRFore, rArmPos, rShQuat, rUpperSeg.dir, rForeSeg.dir, rUpperSeg.len, rForeSeg.len, tmpTargetR, tmpPoleR, rForeQuatOut);
      alignHandAndCurl('left', sLHand, lForeQuatOut, lHandSetup, fY, fZ, 1.04, 0.82);
      alignHandAndCurl('right', sRHand, rForeQuatOut, rHandSetup, fY, fZ, 1.04, 0.82);

      // Feet planted on rubber mat (y = 0.02); knees point UP toward ceiling (+Y)
      const footZ = isFault ? 0.74 : scapZ + torsoLen + 0.40;
      const ankleY = (0.02 + avgAnkleHeight * MODEL_SCALE) / MODEL_SCALE;
      tmpTargetL.set(0.20 / MODEL_SCALE, ankleY, footZ / MODEL_SCALE);
      tmpTargetR.set(-0.20 / MODEL_SCALE, ankleY, footZ / MODEL_SCALE);
      tmpPoleL.set(0.14, 0.78, 0.61).normalize();
      tmpPoleR.set(-0.14, 0.78, 0.61).normalize();
      solveTwoBoneIKRig(sLUpLeg, sLLeg, lUpLegPos, hipsQuat, lThighSeg.dir, lShinSeg.dir, lThighSeg.len, lShinSeg.len, tmpTargetL, tmpPoleL, lShinQuatOut);
      solveTwoBoneIKRig(sRUpLeg, sRLeg, rUpLegPos, hipsQuat, rThighSeg.dir, rShinSeg.dir, rThighSeg.len, rShinSeg.len, tmpTargetR, tmpPoleR, rShinQuatOut);
      plantFlatFoot(sLFoot, lShinQuatOut, 0.14);
      plantFlatFoot(sRFoot, rShinQuatOut, -0.14);

      if (isFault) {
        tmpWorldA.copy(hipsPos).multiplyScalar(MODEL_SCALE);
        tmpWorldA.y += 0.07;
        tmpWorldA.z -= 0.06;
        faultPosA = tmpWorldA;
      }
    } else if (station === 'squat') {
      const standHipsWorld = standHipsYUnscaled * MODEL_SCALE * 0.985;
      const hipsY = standHipsWorld - rep * 0.36 * MODEL_SCALE;
      const hipsZ = -rep * 0.16 * MODEL_SCALE;
      const hipsPitch = rep * (isFault ? 0.38 : 0.28);
      const spinePitch = 0.05 + rep * (isFault ? 0.32 : 0.16);
      const neckPitch = -0.58 * (hipsPitch + spinePitch);
      applyHipsAndSpine(hipsY, hipsZ, hipsPitch, spinePitch, neckPitch, 0.10);

      // Weld bar across actual posed upper traps / rear delts
      const trapY = (lArmPos.y + rArmPos.y) * 0.5 * MODEL_SCALE;
      const trapZ = (lArmPos.z + rArmPos.z) * 0.5 * MODEL_SCALE;
      outBarY = trapY + 0.052 * MODEL_SCALE;
      outBarZ = trapZ - (isFemale ? 0.095 : 0.108) * MODEL_SCALE + (isFault ? rep * 0.045 : 0);

      const squatGripX = isFemale ? 0.35 : 0.41;
      const fY = 0.84;
      const fZ = 0.54;
      aimWrist(tmpTargetL, 'left', squatGripX, outBarY, outBarZ, fY, fZ, PALM_ALONG, PALM_IN);
      aimWrist(tmpTargetR, 'right', -squatGripX, outBarY, outBarZ, fY, fZ, PALM_ALONG, PALM_IN);
      tmpPoleL.set(0.46, -0.78, -0.42).normalize();
      tmpPoleR.set(-0.46, -0.78, -0.42).normalize();

      solveTwoBoneIKRig(sLArm, sLFore, lArmPos, lShQuat, lUpperSeg.dir, lForeSeg.dir, lUpperSeg.len, lForeSeg.len, tmpTargetL, tmpPoleL, lForeQuatOut);
      solveTwoBoneIKRig(sRArm, sRFore, rArmPos, rShQuat, rUpperSeg.dir, rForeSeg.dir, rUpperSeg.len, rForeSeg.len, tmpTargetR, tmpPoleR, rForeQuatOut);
      alignHandAndCurl('left', sLHand, lForeQuatOut, lHandSetup, fY, fZ, 1.02, 0.82);
      alignHandAndCurl('right', sRHand, rForeQuatOut, rHandSetup, fY, fZ, 1.02, 0.82);

      // Feet glued flat to floor (y = 0)
      const footX = isFemale ? 0.16 : 0.18;
      const ankleY = avgAnkleHeight;
      tmpTargetL.set(footX / MODEL_SCALE, ankleY, 0.04 / MODEL_SCALE);
      tmpTargetR.set(-footX / MODEL_SCALE, ankleY, 0.04 / MODEL_SCALE);
      if (isFault) {
        // Knee valgus collapse inward
        tmpPoleL.set(-0.48 * rep, 0.12, 0.87).normalize();
        tmpPoleR.set(0.48 * rep, 0.12, 0.87).normalize();
      } else {
        tmpPoleL.set(0.24, 0.14, 0.96).normalize();
        tmpPoleR.set(-0.24, 0.14, 0.96).normalize();
      }
      solveTwoBoneIKRig(sLUpLeg, sLLeg, lUpLegPos, hipsQuat, lThighSeg.dir, lShinSeg.dir, lThighSeg.len, lShinSeg.len, tmpTargetL, tmpPoleL, lShinQuatOut, lKneePosOut);
      solveTwoBoneIKRig(sRUpLeg, sRLeg, rUpLegPos, hipsQuat, rThighSeg.dir, rShinSeg.dir, rThighSeg.len, rShinSeg.len, tmpTargetR, tmpPoleR, rShinQuatOut, rKneePosOut);
      plantFlatFoot(sLFoot, lShinQuatOut, 0.18);
      plantFlatFoot(sRFoot, rShinQuatOut, -0.18);

      if (isFault) {
        tmpWorldA.copy(lKneePosOut).multiplyScalar(MODEL_SCALE);
        tmpWorldB.copy(rKneePosOut).multiplyScalar(MODEL_SCALE);
        faultPosA = tmpWorldA;
        faultPosB = tmpWorldB;
      }
    } else {
      // Deadlift on oak platform (top = 0.072)
      const PLATFORM_TOP = 0.072;
      const r = rep <= 0 ? 0 : rep >= 1 ? 1 : rep;
      const dlFootX = isFemale ? 0.13 : 0.15;
      const dlGripX = isFemale ? 0.21 : 0.25;
      const fY = -0.99;
      const fZ = 0.14;
      const wrOffY = -fY * PALM_ALONG + fZ * PALM_IN;
      const wrOffZ = -fZ * PALM_ALONG - fY * PALM_IN;

      // Exact straight-leg lockout hip height (knee flexion ~4 deg, zero half-squat)
      const lockLegSpan = Math.min(lThighSeg.len + lShinSeg.len, rThighSeg.len + rShinSeg.len) * 0.9994;
      const dlDxLock = dlFootX / MODEL_SCALE - sLUpLeg.offsetFromParentRig.x;
      const dlDzLock = -(sLUpLeg.restRigPos.z - sHips.restRigPos.z);
      const lockUpLegDy = Math.sqrt(Math.max(0.01, lockLegSpan * lockLegSpan - dlDxLock * dlDxLock - dlDzLock * dlDzLock));
      const lockHipsY =
        PLATFORM_TOP + (avgAnkleHeight + lockUpLegDy - (sLUpLeg.restRigPos.y - sHips.restRigPos.y)) * MODEL_SCALE;

      // Cancel Mixamo's slight backward bind thoracic lean so torso stands truly upright at lockout
      const lockSpP = isFemale ? 0.06 : 0.08;
      const armDyRest = sLArm.restRigPos.y - sHips.restRigPos.y;
      const armDzRest = sLArm.restRigPos.z - sHips.restRigPos.z;
      const lockShY = lockHipsY + (armDyRest * Math.cos(lockSpP) - armDzRest * Math.sin(lockSpP)) * MODEL_SCALE;
      const lockShZ = (armDyRest * Math.sin(lockSpP) + armDzRest * Math.cos(lockSpP)) * MODEL_SCALE;

      // Exact 3D Pythagorean arm reach at lockout (accounts for retractShoulders) so dropExcess === 0
      const lockBarZ = (isFemale ? 0.134 : 0.168) + (isFault ? 0.045 : 0);
      const lockArmSpan = maxArmReach * 0.988;
      const lockWrDx = dlGripX / MODEL_SCALE - sLArm.restRigPos.x;
      const lockWrDz = lockBarZ / MODEL_SCALE + wrOffZ - lockShZ / MODEL_SCALE;
      const lockVert = Math.sqrt(Math.max(0.04, lockArmSpan * lockArmSpan - lockWrDx * lockWrDx - lockWrDz * lockWrDz));
      const lockoutBarY = lockShY - (lockVert + wrOffY) * MODEL_SCALE;

      const bottomBarY = Math.max(PLATFORM_TOP + 0.235, floorBarY);
      const botBarZ = (isFemale ? 0.195 : 0.220) + (isFault ? 0.055 : 0);
      const botHipsPitch = isFault ? 0.72 : isFemale ? 1.08 : 1.06;
      const botSpPitch = isFault ? 0.36 : 0.06;
      const botTotP = botHipsPitch + botSpPitch;
      const botShOffY = (armDyRest * Math.cos(botTotP) - armDzRest * Math.sin(botTotP)) * MODEL_SCALE;
      const botShOffZ = (armDyRest * Math.sin(botTotP) + armDzRest * Math.cos(botTotP)) * MODEL_SCALE;
      const botHipsZ = isFemale ? -0.28 : -0.30;
      const botWrY = bottomBarY + wrOffY * MODEL_SCALE;
      const botWrZ = botBarZ + wrOffZ * MODEL_SCALE;
      const botDx = lockWrDx * MODEL_SCALE;
      const botDz = botHipsZ + botShOffZ - botWrZ;
      const armSpanScaled = lockArmSpan * MODEL_SCALE;
      const botArmVert = Math.sqrt(Math.max(0.04, armSpanScaled * armSpanScaled - botDx * botDx - botDz * botDz));
      const botHipsY = botWrY + botArmVert - botShOffY;

      // Hip-hinge eccentric curve: hips shoot back early so shins clear barbell smoothly past knees
      const hipsY = lockHipsY + (botHipsY - lockHipsY) * Math.pow(r, 1.15);
      const hipsZ = botHipsZ * Math.pow(r, 0.55);
      const hipsPitch = Math.pow(r, 0.80) * botHipsPitch;
      const spinePitch = lockSpP + r * (botSpPitch - lockSpP);
      const neckPitch = -0.52 * (hipsPitch + spinePitch);
      applyHipsAndSpine(hipsY, hipsZ, hipsPitch, spinePitch, neckPitch, 0.03);

      outBarY = lockoutBarY - r * (lockoutBarY - bottomBarY);
      const kneeBump = Math.sin(r * Math.PI) * (isFemale ? 0.040 : 0.030);
      outBarZ = lockBarZ + r * (botBarZ - lockBarZ) + kneeBump;

      aimWrist(tmpTargetL, 'left', dlGripX, outBarY, outBarZ, fY, fZ, PALM_ALONG, PALM_IN);
      aimWrist(tmpTargetR, 'right', -dlGripX, outBarY, outBarZ, fY, fZ, PALM_ALONG, PALM_IN);

      // Guard mid-rep reach smoothly without affecting straight-leg lockout (dropExcess === 0 at r=0)
      const shToTargetDist = tmpTargetL.distanceTo(lArmPos);
      if (shToTargetDist > maxArmReach - 0.003) {
        const dropExcess = (shToTargetDist - (maxArmReach - 0.003)) * MODEL_SCALE;
        applyHipsAndSpine(hipsY - dropExcess, hipsZ, hipsPitch, spinePitch, neckPitch, 0.03);
      }

      tmpPoleL.set(0.14, 0.0, -0.99).normalize();
      tmpPoleR.set(-0.14, 0.0, -0.99).normalize();
      solveTwoBoneIKRig(sLArm, sLFore, lArmPos, lShQuat, lUpperSeg.dir, lForeSeg.dir, lUpperSeg.len, lForeSeg.len, tmpTargetL, tmpPoleL, lForeQuatOut);
      solveTwoBoneIKRig(sRArm, sRFore, rArmPos, rShQuat, rUpperSeg.dir, rForeSeg.dir, rUpperSeg.len, rForeSeg.len, tmpTargetR, tmpPoleR, rForeQuatOut);
      alignHandAndCurl('left', sLHand, lForeQuatOut, lHandSetup, fY, fZ, 1.08, 0.85);
      alignHandAndCurl('right', sRHand, rForeQuatOut, rHandSetup, fY, fZ, 1.08, 0.85);

      const ankleY = (PLATFORM_TOP + avgAnkleHeight * MODEL_SCALE) / MODEL_SCALE;
      tmpTargetL.set(dlFootX / MODEL_SCALE, ankleY, 0.0 / MODEL_SCALE);
      tmpTargetR.set(-dlFootX / MODEL_SCALE, ankleY, 0.0 / MODEL_SCALE);
      tmpPoleL.set(0.14, 0.12, 0.98).normalize();
      tmpPoleR.set(-0.14, 0.12, 0.98).normalize();
      solveTwoBoneIKRig(sLUpLeg, sLLeg, lUpLegPos, hipsQuat, lThighSeg.dir, lShinSeg.dir, lThighSeg.len, lShinSeg.len, tmpTargetL, tmpPoleL, lShinQuatOut);
      solveTwoBoneIKRig(sRUpLeg, sRLeg, rUpLegPos, hipsQuat, rThighSeg.dir, rShinSeg.dir, rThighSeg.len, rShinSeg.len, tmpTargetR, tmpPoleR, rShinQuatOut);
      plantFlatFoot(sLFoot, lShinQuatOut, 0.10);
      plantFlatFoot(sRFoot, rShinQuatOut, -0.10);

      if (isFault) {
        tmpWorldA.copy(spine1Pos).multiplyScalar(MODEL_SCALE);
        tmpWorldA.y += 0.05;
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

  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    disposeObject3DResources(root);
    geo.dispose();
    material.dispose();
    mesh.skeleton.dispose();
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
