import { describe, expect, it } from 'vitest';
import { playRestTimerAlert } from '../engine/timerAlert';
import {
  getWinterDaysRemaining,
  getWinterSeasonMilestone,
  resolveWinterModeLevel,
} from '../utils/winterFx';

describe('Winter Edition 2.0', () => {
  it('supports winterMode parameter in playRestTimerAlert safely in node env', () => {
    expect(() => playRestTimerAlert(true, true)).not.toThrow();
    expect(() => playRestTimerAlert(false, true)).not.toThrow();
  });

  it('computes melting frost opacity cleanly from workout progress 0..1', () => {
    const calcFrost = (progress: number) => Math.max(0, Math.min(1, 1 - progress * 1.15));
    expect(calcFrost(0)).toBe(1);
    expect(calcFrost(0.5)).toBeCloseTo(0.425, 3);
    expect(calcFrost(1)).toBe(0);
  });

  it('migrates legacy boolean winterMode to WinterModeLevel cleanly', () => {
    expect(resolveWinterModeLevel({})).toBe('full');
    expect(resolveWinterModeLevel({ winterMode: true })).toBe('full');
    expect(resolveWinterModeLevel({ winterMode: false })).toBe('off');
    expect(resolveWinterModeLevel({ winterMode: true, winterModeLevel: 'light' })).toBe('light');
    expect(resolveWinterModeLevel({ winterMode: false, winterModeLevel: 'full' })).toBe('full');
    expect(resolveWinterModeLevel({ winterMode: true, winterModeLevel: 'off' })).toBe('off');
  });

  it('maps 50-ton winter progression to crystallization tiers at 25/50/75/100%', () => {
    expect(getWinterSeasonMilestone(0).tier).toBe(0);
    expect(getWinterSeasonMilestone(24).tier).toBe(0);
    expect(getWinterSeasonMilestone(25).tier).toBe(1);
    expect(getWinterSeasonMilestone(50).tier).toBe(2);
    expect(getWinterSeasonMilestone(75).tier).toBe(3);
    expect(getWinterSeasonMilestone(100).tier).toBe(4);
  });

  it('computes winter days remaining consistently in Dec/Jan/Feb and null off-season', () => {
    expect(getWinterDaysRemaining(new Date('2026-12-21T12:00:00Z'))).toBe(11);
    expect(getWinterDaysRemaining(new Date('2027-01-15T12:00:00Z'))).toBeGreaterThan(0);
    expect(getWinterDaysRemaining(new Date('2027-02-28T12:00:00Z'))).toBeGreaterThanOrEqual(1);
    expect(getWinterDaysRemaining(new Date('2027-07-10T12:00:00Z'))).toBeNull();
  });
});
