import { describe, expect, it } from 'vitest';
import {
  clampDelta,
  dampAlpha,
  dampAngleShortest,
  normalizeAngleDelta,
  prefersReducedMotion,
} from '../utils/studio3dEnv';
import { blendMorphedGeometry } from '../utils/athleteAnatomy3D';
import { resolveCoopNudgeIcon } from '../stores/coopStore';

describe('studio3dEnv motion & damping helpers', () => {
  it('clampDelta guards negative, NaN/Infinity, normal dt, default cap (0.05) and custom maxDt', () => {
    expect(clampDelta(-0.016)).toBe(0);
    expect(clampDelta(0)).toBe(0);
    expect(clampDelta(Number.NaN)).toBe(0);
    expect(clampDelta(Number.POSITIVE_INFINITY)).toBe(0);
    expect(clampDelta(Number.NEGATIVE_INFINITY)).toBe(0);

    expect(clampDelta(0.016)).toBeCloseTo(0.016, 6);
    expect(clampDelta(0.05)).toBeCloseTo(0.05, 6);
    expect(clampDelta(0.25)).toBeCloseTo(0.05, 6);

    expect(clampDelta(0.08, 0.1)).toBeCloseTo(0.08, 6);
    expect(clampDelta(0.25, 0.1)).toBeCloseTo(0.1, 6);
    expect(clampDelta(0.04, 0.02)).toBeCloseTo(0.02, 6);
    expect(clampDelta(0.04, 0)).toBeCloseTo(0.04, 6);
  });

  it('dampAlpha handles lambda <= 0, Infinity, standard dt, and monotonicity', () => {
    expect(dampAlpha(0, 1 / 60)).toBe(0);
    expect(dampAlpha(-8, 1 / 60)).toBe(0);
    expect(dampAlpha(Number.NaN, 1 / 60)).toBe(0);
    expect(dampAlpha(10, 0)).toBe(0);
    expect(dampAlpha(10, -0.01)).toBe(0);

    expect(dampAlpha(Number.POSITIVE_INFINITY, 1 / 60)).toBe(1);
    expect(dampAlpha(Number.NEGATIVE_INFINITY, 1 / 60)).toBe(0);

    const a60 = dampAlpha(8, 1 / 60);
    expect(a60).toBeCloseTo(1 - Math.exp(-8 / 60), 6);
    expect(a60).toBeGreaterThan(0);
    expect(a60).toBeLessThan(1);

    // Monotonicity with respect to dt and lambda
    const a120 = dampAlpha(8, 1 / 120);
    const a30 = dampAlpha(8, 1 / 30);
    expect(a120).toBeLessThan(a60);
    expect(a60).toBeLessThan(a30);

    const aSlow = dampAlpha(3, 1 / 60);
    const aFast = dampAlpha(16, 1 / 60);
    expect(aSlow).toBeLessThan(a60);
    expect(a60).toBeLessThan(aFast);
  });

  it('normalizeAngleDelta wraps across ±PI and multi-turn rotations into [-PI, +PI]', () => {
    expect(normalizeAngleDelta(0)).toBeCloseTo(0, 6);
    expect(normalizeAngleDelta(0.5)).toBeCloseTo(0.5, 6);
    expect(normalizeAngleDelta(-0.5)).toBeCloseTo(-0.5, 6);

    expect(normalizeAngleDelta(Math.PI * 1.5)).toBeCloseTo(-Math.PI * 0.5, 6);
    expect(normalizeAngleDelta(-Math.PI * 1.5)).toBeCloseTo(Math.PI * 0.5, 6);

    // Multi-turn rotations
    expect(normalizeAngleDelta(Math.PI * 6 + 0.35)).toBeCloseTo(0.35, 6);
    expect(normalizeAngleDelta(-Math.PI * 8 - 0.42)).toBeCloseTo(-0.42, 6);

    // Non-finite input guard
    expect(normalizeAngleDelta(Number.NaN)).toBe(0);
    expect(normalizeAngleDelta(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('dampAngleShortest takes the shortest arc across the 0 / 2PI boundary', () => {
    const twoPi = Math.PI * 2;
    // Current at +0.1 rad, target at 2PI - 0.1 rad (only -0.2 rad away)
    const nextNeg = dampAngleShortest(0.1, twoPi - 0.1, 10, 1 / 60);
    expect(nextNeg).toBeLessThan(0.1);
    expect(nextNeg).toBeGreaterThan(-0.1);

    // Current at 2PI - 0.1 rad, target at +0.1 rad (only +0.2 rad away)
    const nextPos = dampAngleShortest(twoPi - 0.1, 0.1, 10, 1 / 60);
    expect(nextPos).toBeGreaterThan(twoPi - 0.1);
    expect(nextPos).toBeLessThan(twoPi + 0.1);

    // Instant snap along shortest arc when lambda = Infinity
    const snapped = dampAngleShortest(0.1, twoPi - 0.1, Number.POSITIVE_INFINITY, 1 / 60);
    expect(snapped).toBeCloseTo(-0.1, 6);
  });

  it('prefersReducedMotion returns false safely in Node without window', () => {
    expect(typeof window).toBe('undefined');
    expect(prefersReducedMotion()).toBe(false);
  });
});

describe('athleteAnatomy3D blendMorphedGeometry', () => {
  it('blends positions and renormalizes normals cleanly at t=0, t=0.5, t=1 and degenerate zero vectors', () => {
    // 2 vertices:
    // v0: orthogonal unit normals (1,0,0) -> (0,1,0)
    // v1: opposite unit normals (1,0,0) -> (-1,0,0) (sum is zero vector at t=0.5)
    const fromPos = new Float32Array([0, 0, 0, 10, -2, 4]);
    const toPos = new Float32Array([2, 4, -6, 20, 6, 8]);
    const fromNorm = new Float32Array([1, 0, 0, 1, 0, 0]);
    const toNorm = new Float32Array([0, 1, 0, -1, 0, 0]);
    const outPos = new Float32Array(6);
    const outNorm = new Float32Array(6);

    // t = 0
    blendMorphedGeometry(fromPos, toPos, fromNorm, toNorm, outPos, outNorm, 0);
    expect(Array.from(outPos)).toEqual([0, 0, 0, 10, -2, 4]);
    expect(Array.from(outNorm)).toEqual([1, 0, 0, 1, 0, 0]);

    // t = 0.5
    blendMorphedGeometry(fromPos, toPos, fromNorm, toNorm, outPos, outNorm, 0.5);
    expect(outPos[0]).toBeCloseTo(1, 5);
    expect(outPos[1]).toBeCloseTo(2, 5);
    expect(outPos[2]).toBeCloseTo(-3, 5);
    expect(outPos[3]).toBeCloseTo(15, 5);
    expect(outPos[4]).toBeCloseTo(2, 5);
    expect(outPos[5]).toBeCloseTo(6, 5);

    // v0 normal should be unit-length (sqrt(2)/2, sqrt(2)/2, 0)
    const invSqrt2 = Math.SQRT1_2;
    expect(outNorm[0]).toBeCloseTo(invSqrt2, 5);
    expect(outNorm[1]).toBeCloseTo(invSqrt2, 5);
    expect(outNorm[2]).toBeCloseTo(0, 5);
    const len0 = Math.hypot(outNorm[0], outNorm[1], outNorm[2]);
    expect(len0).toBeCloseTo(1, 5);

    // v1 opposite normals cancel to (0,0,0) -> must fall back to toNorm without NaN
    expect(Number.isFinite(outNorm[3])).toBe(true);
    expect(Number.isFinite(outNorm[4])).toBe(true);
    expect(Number.isFinite(outNorm[5])).toBe(true);
    expect(outNorm[3]).toBeCloseTo(-1, 5);
    expect(outNorm[4]).toBeCloseTo(0, 5);
    expect(outNorm[5]).toBeCloseTo(0, 5);

    // t = 1 (and clamped t > 1)
    blendMorphedGeometry(fromPos, toPos, fromNorm, toNorm, outPos, outNorm, 1);
    expect(Array.from(outPos)).toEqual([2, 4, -6, 20, 6, 8]);
    expect(Array.from(outNorm)).toEqual([0, 1, 0, -1, 0, 0]);

    blendMorphedGeometry(fromPos, toPos, fromNorm, toNorm, outPos, outNorm, 1.5);
    expect(Array.from(outPos)).toEqual([2, 4, -6, 20, 6, 8]);
    blendMorphedGeometry(fromPos, toPos, fromNorm, toNorm, outPos, outNorm, -0.5);
    expect(Array.from(outPos)).toEqual([0, 0, 0, 10, -2, 4]);
  });
});

describe('coopStore resolveCoopNudgeIcon', () => {
  it('maps legacy wire emoji code points to vector icon IDs', () => {
    const fire = String.fromCodePoint(0x1f525);
    const biceps = String.fromCodePoint(0x1f4aa);
    const mechArm = String.fromCodePoint(0x1f9be);
    const bolt = String.fromCodePoint(0x26a1);
    const trophy = String.fromCodePoint(0x1f3c6);

    expect(resolveCoopNudgeIcon(fire)).toBe('flame');
    expect(resolveCoopNudgeIcon(biceps)).toBe('flame');
    expect(resolveCoopNudgeIcon(mechArm)).toBe('flame');
    expect(resolveCoopNudgeIcon(bolt)).toBe('bolt');
    expect(resolveCoopNudgeIcon(trophy)).toBe('trophy');
    // Legacy emoji takes priority over label
    expect(resolveCoopNudgeIcon(bolt, 'Рекорд')).toBe('bolt');
  });

  it('maps Russian and Latin text labels to vector icon IDs', () => {
    expect(resolveCoopNudgeIcon('', 'Мощно')).toBe('flame');
    expect(resolveCoopNudgeIcon(undefined, 'МОЩНЫЙ подход!')).toBe('flame');
    expect(resolveCoopNudgeIcon('', 'Лёгкий вес')).toBe('bolt');
    expect(resolveCoopNudgeIcon('', 'Легкий подход')).toBe('bolt');
    expect(resolveCoopNudgeIcon('', 'Рекорд')).toBe('trophy');
    expect(resolveCoopNudgeIcon('', 'С новым рекордом!')).toBe('trophy');
    expect(resolveCoopNudgeIcon('', 'PR')).toBe('trophy');
    expect(resolveCoopNudgeIcon('', 'New PR 140 kg')).toBe('trophy');
  });

  it('returns undefined for empty, whitespace, or unknown strings', () => {
    expect(resolveCoopNudgeIcon()).toBeUndefined();
    expect(resolveCoopNudgeIcon('', '')).toBeUndefined();
    expect(resolveCoopNudgeIcon('   ', '   ')).toBeUndefined();
    expect(resolveCoopNudgeIcon('', 'Отличная работа')).toBeUndefined();
    expect(resolveCoopNudgeIcon('', 'sprint')).toBeUndefined();
  });
});
