/**
 * IRON CORE Motion Sensor Engine (60–100Hz iPhone Accelerometer + 1D Kalman Filter)
 *
 * Powers two hardware features without opening the camera:
 *  1. Camera-free VBT / Auto-Rep Velocity Tracker (phone in pocket/belt/rack)
 *  2. Physical "Shake to Start Rest Timer" gesture in the gym
 */

export interface SensorVbtSnapshot {
  repsCount: number;
  lastRepVelocityMs: number;
  peakVelocityMs: number;
  liveAccelG: number;
  phase: 'idle' | 'eccentric' | 'concentric';
}

export class Kalman1D {
  private x = 0;
  private p = 1;
  private readonly q: number;
  private readonly r: number;

  constructor(processNoise = 0.08, measurementNoise = 0.42) {
    this.q = processNoise;
    this.r = measurementNoise;
  }

  update(measurement: number): number {
    this.p += this.q;
    const k = this.p / (this.p + this.r);
    this.x += k * (measurement - this.x);
    this.p *= 1 - k;
    return this.x;
  }

  reset(): void {
    this.x = 0;
    this.p = 1;
  }
}

/**
 * Pure, testable accelerometer VBT & rep state machine.
 */
export class SensorVbtTracker {
  private kalman = new Kalman1D(0.09, 0.36);
  private gravityEstimate = 9.81;
  private velocity = 0;
  private phase: 'idle' | 'eccentric' | 'concentric' = 'idle';
  private repPeakVel = 0;
  private peakVelocityMs = 0;
  private lastRepVelocityMs = 0;
  private repsCount = 0;
  private lastRepTimeMs = 0;
  private lastSampleMs = 0;

  pushSample(ax: number, ay: number, az: number, nowMs: number, includesGravity = true): SensorVbtSnapshot {
    const dt = this.lastSampleMs > 0 ? Math.min(0.08, Math.max(0.005, (nowMs - this.lastSampleMs) / 1000)) : 0.016;
    this.lastSampleMs = nowMs;

    const mag = Math.sqrt(ax * ax + ay * ay + az * az);
    let linearAccel: number;
    if (includesGravity) {
      // Adaptive gravity baseline removal
      this.gravityEstimate = this.gravityEstimate * 0.94 + mag * 0.06;
      linearAccel = mag - this.gravityEstimate;
    } else {
      linearAccel = ay;
    }

    const smoothAccel = this.kalman.update(linearAccel);

    // Integrate velocity with natural high-pass bleed to eliminate sensor drift
    this.velocity = (this.velocity + smoothAccel * dt) * 0.92;
    if (Math.abs(smoothAccel) < 0.25 && Math.abs(this.velocity) < 0.06) {
      this.velocity *= 0.7;
    }

    // Rep state machine (eccentric dip -> concentric drive -> lockout)
    if (this.phase === 'idle') {
      if (smoothAccel < -1.15) {
        this.phase = 'eccentric';
        this.repPeakVel = 0;
      } else if (smoothAccel > 1.35) {
        this.phase = 'concentric';
        this.repPeakVel = Math.abs(this.velocity);
      }
    } else if (this.phase === 'eccentric') {
      if (smoothAccel > 1.1) {
        this.phase = 'concentric';
        this.repPeakVel = Math.max(0.18, Math.abs(this.velocity));
      }
    } else if (this.phase === 'concentric') {
      const instVel = Math.min(2.6, Math.abs(this.velocity) + Math.max(0, smoothAccel) * 0.085);
      if (instVel > this.repPeakVel) {
        this.repPeakVel = instVel;
      }
      if (smoothAccel < 0.35 && nowMs - this.lastRepTimeMs > 680) {
        const cleanVel = Number(Math.max(0.18, Math.min(2.4, this.repPeakVel)).toFixed(2));
        this.repsCount += 1;
        this.lastRepVelocityMs = cleanVel;
        if (cleanVel > this.peakVelocityMs) {
          this.peakVelocityMs = cleanVel;
        }
        this.lastRepTimeMs = nowMs;
        this.phase = 'idle';
        this.repPeakVel = 0;
      }
    }

    return {
      repsCount: this.repsCount,
      lastRepVelocityMs: this.lastRepVelocityMs,
      peakVelocityMs: this.peakVelocityMs,
      liveAccelG: Number((smoothAccel / 9.81).toFixed(2)),
      phase: this.phase,
    };
  }

  reset(): void {
    this.kalman.reset();
    this.velocity = 0;
    this.phase = 'idle';
    this.repPeakVel = 0;
    this.peakVelocityMs = 0;
    this.lastRepVelocityMs = 0;
    this.repsCount = 0;
    this.lastRepTimeMs = 0;
    this.lastSampleMs = 0;
  }
}

export function isMotionSensorSupported(): boolean {
  return typeof window !== 'undefined' && 'DeviceMotionEvent' in window;
}

/**
 * Requests iOS 13+ DeviceMotion permission inside a user tap handler.
 */
export async function requestMotionSensorPermission(): Promise<boolean> {
  if (!isMotionSensorSupported()) return false;
  try {
    const Dme = window.DeviceMotionEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof Dme?.requestPermission === 'function') {
      const res = await Dme.requestPermission();
      return res === 'granted';
    }
    return true;
  } catch {
    return false;
  }
}

export function startSensorVbtSession(
  onUpdate: (snap: SensorVbtSnapshot) => void
): () => void {
  if (!isMotionSensorSupported()) return () => {};
  const tracker = new SensorVbtTracker();
  let lastEmitMs = 0;

  const onMotion = (ev: DeviceMotionEvent) => {
    const now = performance.now();
    const lin = ev.acceleration;
    const grav = ev.accelerationIncludingGravity;
    let snap: SensorVbtSnapshot;

    if (lin && typeof lin.x === 'number' && typeof lin.y === 'number' && typeof lin.z === 'number') {
      snap = tracker.pushSample(lin.x, lin.y, lin.z, now, false);
    } else if (grav && typeof grav.x === 'number' && typeof grav.y === 'number' && typeof grav.z === 'number') {
      snap = tracker.pushSample(grav.x, grav.y, grav.z, now, true);
    } else {
      return;
    }

    // Throttle React state updates to ~15Hz while sensor math runs at full 60–100Hz
    if (now - lastEmitMs >= 66) {
      lastEmitMs = now;
      onUpdate(snap);
    }
  };

  window.addEventListener('devicemotion', onMotion, { passive: true });
  return () => {
    window.removeEventListener('devicemotion', onMotion);
  };
}

/**
 * Subscribes to physical double-jerk shake gesture with 1.8s debounce.
 */
export function subscribeShakeGesture(onShake: () => void): () => void {
  if (!isMotionSensorSupported()) return () => {};
  let lastShakeAt = 0;
  let peakCount = 0;
  let windowStart = 0;

  const onMotion = (ev: DeviceMotionEvent) => {
    const a = ev.accelerationIncludingGravity;
    if (!a || typeof a.x !== 'number' || typeof a.y !== 'number' || typeof a.z !== 'number') return;
    const mag = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
    const linear = Math.abs(mag - 9.81);
    const now = Date.now();

    if (linear > 15.5) {
      if (now - windowStart > 650) {
        windowStart = now;
        peakCount = 1;
      } else {
        peakCount += 1;
      }
      if (peakCount >= 2 && now - lastShakeAt > 1800) {
        lastShakeAt = now;
        peakCount = 0;
        onShake();
      }
    }
  };

  window.addEventListener('devicemotion', onMotion, { passive: true });
  return () => {
    window.removeEventListener('devicemotion', onMotion);
  };
}
