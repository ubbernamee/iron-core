import { describe, expect, it } from 'vitest';
import { playRestTimerAlert } from '../engine/timerAlert';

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
});
