import * as THREE from 'three';
import { mergeBufferGeometries } from './studio3dEnv';

export type HandSide = 'left' | 'right';
export type HandPose = 'relaxed' | 'grip';

const ELBOW_X = 0.355;
const ELBOW_Y = 0.29;
const ELBOW_Z = -0.014;

export const FORE_VEC_RIGHT = new THREE.Vector3(0.11, -0.27, 0.039);
export const FORE_VEC_LEFT = new THREE.Vector3(-0.11, -0.27, 0.039);

// Narrowest anatomical wrist ring along forearm (t ~ 0.305)
export const WRIST_POS_RIGHT = new THREE.Vector3(0.469, 0.014, 0.036);
export const WRIST_POS_LEFT = new THREE.Vector3(-0.469, 0.014, 0.036);

/** Exact distance (in hand-local/model space) from barbell axis to grip hand wrist cuff. */
export const BARBELL_GRIP_WRIST_OFFSET = 0.092;

/**
 * Cleanly removes primitive mitten-hand triangles past the wrist (t > 0.312 along forearm)
 * and smoothly evens the final boundary ring to t = 0.304 so there is no sawtooth wrist step.
 */
export function trimPrimitiveHands(
  positions: Float32Array,
  indices: Uint16Array
): { positions: Float32Array; indices: Uint16Array } {
  const pos = new Float32Array(positions);
  const foreDirR = FORE_VEC_RIGHT.clone().normalize();
  const foreDirL = FORE_VEC_LEFT.clone().normalize();
  const numVerts = pos.length / 3;
  const isHandVert = new Uint8Array(numVerts);

  const WRIST_TRIM_T = 0.312;
  const WRIST_CUFF_T = 0.304;
  const WRIST_SMOOTH_START = 0.284;

  for (let i = 0; i < numVerts; i++) {
    const x = pos[i * 3];
    const y = pos[i * 3 + 1];
    const z = pos[i * 3 + 2];
    if (y > 0.25 || Math.abs(x) < 0.33) continue;

    const isRight = x > 0;
    const ex = isRight ? ELBOW_X : -ELBOW_X;
    const dir = isRight ? foreDirR : foreDirL;
    const t = (x - ex) * dir.x + (y - ELBOW_Y) * dir.y + (z - ELBOW_Z) * dir.z;

    if (t > WRIST_TRIM_T) {
      isHandVert[i] = 1;
    } else if (t > WRIST_SMOOTH_START) {
      // Gently align the final forearm ring along the wrist plane & soften any lip
      const u = (t - WRIST_SMOOTH_START) / (WRIST_TRIM_T - WRIST_SMOOTH_START);
      const targetT = WRIST_SMOOTH_START + (WRIST_CUFF_T - WRIST_SMOOTH_START) * (u * u * (3 - 2 * u));
      const dt = targetT - t;
      pos[i * 3] = x + dir.x * dt;
      pos[i * 3 + 1] = y + dir.y * dt;
      pos[i * 3 + 2] = z + dir.z * dt;
    }
  }

  const kept: number[] = [];
  for (let f = 0; f < indices.length; f += 3) {
    const a = indices[f];
    const b = indices[f + 1];
    const c = indices[f + 2];
    if (isHandVert[a] || isHandVert[b] || isHandVert[c]) continue;
    kept.push(a, b, c);
  }

  return { positions: pos, indices: new Uint16Array(kept) };
}

interface FingerSample {
  center: THREE.Vector3;
  tangent: THREE.Vector3;
  rx: number;
  rz: number;
}

/**
 * Smooth continuous 3-phalanx finger mesh with gentle organic taper (no lumpy joint bumps).
 */
function buildLoftedFingerGeometry(
  dir: number,
  lengths: [number, number, number],
  curls: [number, number, number],
  baseRx: number,
  baseRz: number,
  radialSegs = 12
): THREE.BufferGeometry {
  const [l1, l2, l3] = lengths;
  const [c1, c2, c3] = curls;

  const p0 = new THREE.Vector3(0, 0, 0);
  const a1 = c1;
  const d1 = new THREE.Vector3(-dir * Math.sin(a1), -Math.cos(a1), 0);
  const p1 = p0.clone().addScaledVector(d1, l1);

  const a2 = a1 + c2;
  const d2 = new THREE.Vector3(-dir * Math.sin(a2), -Math.cos(a2), 0);
  const p2 = p1.clone().addScaledVector(d2, l2);

  const a3 = a2 + c3;
  const d3 = new THREE.Vector3(-dir * Math.sin(a3), -Math.cos(a3), 0);
  const p3 = p2.clone().addScaledVector(d3, l3);

  const samples: FingerSample[] = [];
  const addSeg = (
    start: THREE.Vector3,
    end: THREE.Vector3,
    tan: THREE.Vector3,
    rStart: number,
    rEnd: number,
    steps: number,
    skipFirst: boolean
  ) => {
    for (let s = skipFirst ? 1 : 0; s <= steps; s++) {
      const u = s / steps;
      const center = new THREE.Vector3().lerpVectors(start, end, u);
      const rScale = rStart + (rEnd - rStart) * u;
      samples.push({
        center,
        tangent: tan.clone(),
        rx: baseRx * rScale,
        rz: baseRz * rScale,
      });
    }
  };

  addSeg(p0, p1, d1, 1.0, 0.92, 4, false);
  addSeg(p1, p2, d2, 0.92, 0.84, 3, true);
  addSeg(p2, p3, d3, 0.84, 0.62, 3, true);

  const tipStart = p3.clone();
  for (let k = 1; k <= 3; k++) {
    const theta = (k / 3) * (Math.PI * 0.5);
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    samples.push({
      center: tipStart.clone().addScaledVector(d3, sinT * baseRx * 0.65),
      tangent: d3.clone(),
      rx: Math.max(0.0004, baseRx * 0.62 * cosT),
      rz: Math.max(0.0004, baseRz * 0.62 * cosT),
    });
  }

  const positions: number[] = [];
  const indices: number[] = [];
  const ringCount = samples.length;
  const latAxis = new THREE.Vector3(0, 0, 1);

  for (let r = 0; r < ringCount; r++) {
    const { center, tangent, rx, rz } = samples[r];
    const dpAxis = new THREE.Vector3().crossVectors(latAxis, tangent).normalize();

    for (let j = 0; j <= radialSegs; j++) {
      const phi = (j / radialSegs) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      const px = center.x + dpAxis.x * cosP * rx + latAxis.x * sinP * rz;
      const py = center.y + dpAxis.y * cosP * rx + latAxis.y * sinP * rz;
      const pz = center.z + dpAxis.z * cosP * rx + latAxis.z * sinP * rz;
      positions.push(px, py, pz);
    }
  }

  const stride = radialSegs + 1;
  for (let r = 0; r < ringCount - 1; r++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = r * stride + j;
      const b = a + 1;
      const c = (r + 1) * stride + j;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Smooth continuous anatomical palm lofted cleanly from inside the wrist cuff to rounded knuckles,
 * with natural thenar/hypothenar thickness (avoids flat paddle/flipper silhouette).
 */
function buildLoftedPalmGeometry(dir: number, radialSegs = 20): THREE.BufferGeometry {
  const slices: Array<{ y: number; rx: number; rz: number; xOff: number; zOff: number }> = [
    { y: 0.036, rx: 0.0195, rz: 0.0255, xOff: 0.0, zOff: 0.0 },
    { y: 0.014, rx: 0.0218, rz: 0.0278, xOff: 0.0, zOff: 0.0 },
    { y: -0.006, rx: 0.0226, rz: 0.0292, xOff: dir * 0.0005, zOff: 0.001 },
    { y: -0.028, rx: 0.0228, rz: 0.0322, xOff: dir * 0.001, zOff: 0.0018 },
    { y: -0.052, rx: 0.0208, rz: 0.0332, xOff: dir * 0.0012, zOff: 0.001 },
    { y: -0.072, rx: 0.0172, rz: 0.0302, xOff: dir * 0.0004, zOff: 0.0 },
    { y: -0.082, rx: 0.0112, rz: 0.0242, xOff: 0.0, zOff: 0.0 },
  ];

  const positions: number[] = [];
  const indices: number[] = [];

  for (let s = 0; s < slices.length; s++) {
    const sl = slices[s];
    for (let j = 0; j <= radialSegs; j++) {
      const phi = (j / radialSegs) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      // Slight subtle cup on inner palm side (-dir) & rounded fullness on thumb side (+sinP)
      const palmSide = cosP * dir < 0 ? 0.90 : 1.04;
      const px = sl.xOff + cosP * sl.rx * palmSide;
      const py = sl.y;
      const pz = sl.zOff + sinP * sl.rz;
      positions.push(px, py, pz);
    }
  }

  const stride = radialSegs + 1;
  for (let s = 0; s < slices.length - 1; s++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = s * stride + j;
      const b = a + 1;
      const c = (s + 1) * stride + j;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a smooth, natural 5-finger human hand (palm + 4 fingers + thumb)
 * with zero seams or bumps.
 */
export function createAnatomicalHand(
  side: HandSide,
  pose: HandPose,
  material: THREE.Material
): THREE.Group {
  const dir = side === 'left' ? -1 : 1;
  const isGrip = pose === 'grip';
  const hand = new THREE.Group();
  const partGeos: THREE.BufferGeometry[] = [];
  const tmpEuler = new THREE.Euler();
  const tmpMat = new THREE.Matrix4();

  partGeos.push(buildLoftedPalmGeometry(dir));

  const fingers: Array<{
    pos: [number, number, number];
    lengths: [number, number, number];
    relaxedCurls: [number, number, number];
    gripCurls: [number, number, number];
    splayX: number;
    rx: number;
    rz: number;
  }> = [
    {
      pos: [dir * 0.001, -0.075, 0.020],
      lengths: [0.036, 0.022, 0.016],
      relaxedCurls: [0.22, 0.34, 0.22],
      gripCurls: [1.18, 1.38, 0.78],
      splayX: 0.012,
      rx: 0.0098,
      rz: 0.0102,
    },
    {
      pos: [dir * 0.002, -0.078, 0.0065],
      lengths: [0.040, 0.025, 0.017],
      relaxedCurls: [0.30, 0.42, 0.26],
      gripCurls: [1.22, 1.42, 0.82],
      splayX: 0.0,
      rx: 0.0102,
      rz: 0.0106,
    },
    {
      pos: [dir * 0.002, -0.076, -0.007],
      lengths: [0.037, 0.023, 0.016],
      relaxedCurls: [0.38, 0.50, 0.30],
      gripCurls: [1.25, 1.44, 0.84],
      splayX: -0.01,
      rx: 0.0096,
      rz: 0.0100,
    },
    {
      pos: [-dir * 0.001, -0.071, -0.020],
      lengths: [0.029, 0.018, 0.013],
      relaxedCurls: [0.46, 0.56, 0.34],
      gripCurls: [1.28, 1.42, 0.82],
      splayX: -0.018,
      rx: 0.0085,
      rz: 0.0089,
    },
  ];

  for (const f of fingers) {
    const fGeo = buildLoftedFingerGeometry(
      dir,
      f.lengths,
      isGrip ? f.gripCurls : f.relaxedCurls,
      f.rx,
      f.rz,
      10
    );
    tmpEuler.set(isGrip ? f.splayX * 0.2 : f.splayX, 0, 0);
    tmpMat.makeRotationFromEuler(tmpEuler).setPosition(f.pos[0], f.pos[1], f.pos[2]);
    fGeo.applyMatrix4(tmpMat);
    partGeos.push(fGeo);
  }

  // Smooth opposable thumb tucked naturally along radial edge
  const thumbGeo = buildLoftedFingerGeometry(
    dir,
    [0.024, 0.024, 0.018],
    isGrip ? [0.25, 0.62, 0.55] : [0.16, 0.28, 0.18],
    0.0102,
    0.0108,
    10
  );
  tmpEuler.set(
    isGrip ? 0.62 : 0.44,
    dir * (isGrip ? -0.68 : -0.38),
    -dir * (isGrip ? 0.35 : -0.10)
  );
  tmpMat.makeRotationFromEuler(tmpEuler).setPosition(-dir * 0.006, -0.032, 0.024);
  thumbGeo.applyMatrix4(tmpMat);
  partGeos.push(thumbGeo);

  const mergedHandGeo = mergeBufferGeometries(partGeos, true);
  const handMesh = new THREE.Mesh(mergedHandGeo, material);
  handMesh.castShadow = true;
  hand.add(handMesh);

  return hand;
}

function buildWrappedFingerGeometry(
  xPos: number,
  barR: number,
  rx: number,
  rz: number,
  startAngle: number,
  endAngle: number,
  arcSteps = 12,
  radialSegs = 10
): THREE.BufferGeometry {
  const pathR = barR + rx * 0.92;
  const samples: Array<{ center: THREE.Vector3; tangent: THREE.Vector3; radN: THREE.Vector3; rx: number; rz: number }> = [];

  for (let i = 0; i <= arcSteps; i++) {
    const u = i / arcSteps;
    const ang = startAngle + (endAngle - startAngle) * u;
    const dirSign = endAngle >= startAngle ? 1 : -1;
    const taper = 1.02 - 0.30 * u;
    const cy = Math.sin(ang) * pathR;
    const cz = Math.cos(ang) * pathR;
    const center = new THREE.Vector3(xPos, cy, cz);
    const tangent = new THREE.Vector3(0, Math.cos(ang) * dirSign, -Math.sin(ang) * dirSign).normalize();
    const radN = new THREE.Vector3(0, Math.sin(ang), Math.cos(ang)).normalize();
    samples.push({ center, tangent, radN, rx: rx * taper, rz: rz * taper });
  }

  const last = samples[samples.length - 1];
  for (let k = 1; k <= 2; k++) {
    const th = (k / 2) * (Math.PI * 0.5);
    samples.push({
      center: last.center.clone().addScaledVector(last.tangent, Math.sin(th) * last.rx * 0.7),
      tangent: last.tangent,
      radN: last.radN,
      rx: Math.max(0.0005, last.rx * Math.cos(th)),
      rz: Math.max(0.0005, last.rz * Math.cos(th)),
    });
  }

  const positions: number[] = [];
  const indices: number[] = [];
  const xAxis = new THREE.Vector3(1, 0, 0);

  for (let s = 0; s < samples.length; s++) {
    const { center, radN, rx: srx, rz: srz } = samples[s];
    for (let j = 0; j <= radialSegs; j++) {
      const phi = (j / radialSegs) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      const px = center.x + xAxis.x * sinP * srz + radN.x * cosP * srx;
      const py = center.y + xAxis.y * sinP * srz + radN.y * cosP * srx;
      const pz = center.z + xAxis.z * sinP * srz + radN.z * cosP * srx;
      positions.push(px, py, pz);
    }
  }

  const stride = radialSegs + 1;
  for (let s = 0; s < samples.length - 1; s++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = s * stride + j;
      const b = a + 1;
      const c = (s + 1) * stride + j;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createBarbellGripHand(
  side: HandSide,
  material: THREE.Material
): THREE.Group {
  const inward = side === 'left' ? 1 : -1;
  const barR = 0.0255;
  const hand = new THREE.Group();

  const palmSlices: Array<{ y: number; zOff: number; rx: number; rz: number }> = [
    { y: -BARBELL_GRIP_WRIST_OFFSET - 0.014, zOff: 0.0, rx: 0.023, rz: 0.020 },
    { y: -BARBELL_GRIP_WRIST_OFFSET + 0.008, zOff: 0.002, rx: 0.026, rz: 0.022 },
    { y: -0.056, zOff: 0.007, rx: 0.031, rz: 0.021 },
    { y: -0.032, zOff: 0.014, rx: 0.035, rz: 0.018 },
    { y: -0.010, zOff: 0.022, rx: 0.036, rz: 0.014 },
    { y: 0.012, zOff: 0.027, rx: 0.033, rz: 0.010 },
    { y: 0.024, zOff: 0.024, rx: 0.027, rz: 0.006 },
  ];
  const radialSegs = 16;
  const pPos: number[] = [];
  const pIdx: number[] = [];
  for (let s = 0; s < palmSlices.length; s++) {
    const sl = palmSlices[s];
    for (let j = 0; j <= radialSegs; j++) {
      const phi = (j / radialSegs) * Math.PI * 2;
      const px = Math.cos(phi) * sl.rx;
      const py = sl.y;
      const pz = sl.zOff + Math.sin(phi) * sl.rz;
      pPos.push(px, py, pz);
    }
  }
  const stride = radialSegs + 1;
  for (let s = 0; s < palmSlices.length - 1; s++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = s * stride + j;
      const b = a + 1;
      const c = (s + 1) * stride + j;
      const d = c + 1;
      pIdx.push(a, c, b);
      pIdx.push(b, c, d);
    }
  }
  const palmGeo = new THREE.BufferGeometry();
  palmGeo.setAttribute('position', new THREE.Float32BufferAttribute(pPos, 3));
  palmGeo.setIndex(pIdx);
  palmGeo.computeVertexNormals();

  const partGeos: THREE.BufferGeometry[] = [palmGeo];

  const fingerLayout: Array<{ x: number; rx: number; rz: number; endAng: number }> = [
    { x: inward * 0.026, rx: 0.0084, rz: 0.0088, endAng: Math.PI * 1.18 },
    { x: inward * 0.009, rx: 0.0088, rz: 0.0092, endAng: Math.PI * 1.24 },
    { x: -inward * 0.009, rx: 0.0083, rz: 0.0087, endAng: Math.PI * 1.20 },
    { x: -inward * 0.025, rx: 0.0074, rz: 0.0078, endAng: Math.PI * 1.10 },
  ];

  for (const f of fingerLayout) {
    partGeos.push(buildWrappedFingerGeometry(f.x, barR, f.rx, f.rz, 0.08, f.endAng, 12, 10));
  }

  partGeos.push(
    buildWrappedFingerGeometry(
      inward * 0.022,
      barR + 0.006,
      0.0094,
      0.0102,
      Math.PI * 1.28,
      Math.PI * 0.42,
      10,
      10
    )
  );

  const mergedGripGeo = mergeBufferGeometries(partGeos, true);
  const handMesh = new THREE.Mesh(mergedGripGeo, material);
  handMesh.castShadow = true;
  hand.add(handMesh);

  return hand;
}
