/**
 * IRON CORE Quiet Luxury Rest Timer Alert
 *
 * Zero AudioContext allocation on app launch or UI clicks (Hevy / Strong / Apple Fitness standard).
 * All interface interactions rely purely on native Taptic Engine haptics + 120Hz motion physics.
 * This tiny module allocates an AudioContext lazily ONLY when the rest timer reaches 0:00,
 * plays a restrained, clean two-note tone that does not clash with music in AirPods,
 * and suspends the context immediately afterward.
 */

let sharedCtx: AudioContext | null = null;

function getLazyContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Ctor = w.AudioContext || w.webkitAudioContext;
  if (!Ctor) return null;
  try {
    if (!sharedCtx) {
      sharedCtx = new Ctor();
    }
    if (sharedCtx.state === 'suspended') {
      void sharedCtx.resume().catch(() => {});
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

export function playRestTimerAlert(enabled = true, winterMode = false): void {
  if (!enabled) return;
  const ctx = getLazyContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const notes = winterMode
      ? [
          { freq: 1318.51, start: 0, dur: 0.34, peak: 0.085 },    // E6 crystalline chime
          { freq: 1975.53, start: 0.09, dur: 0.44, peak: 0.075 }, // B6 harmonic bell
          { freq: 2637.02, start: 0.16, dur: 0.36, peak: 0.04 },  // E7 soft ice shimmer
        ]
      : [
          { freq: 587.33, start: 0, dur: 0.26, peak: 0.11 },      // D5
          { freq: 880.0, start: 0.11, dur: 0.38, peak: 0.12 },    // A5
        ];

    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.start);

      gain.gain.setValueAtTime(0.0001, now + n.start);
      gain.gain.linearRampToValueAtTime(n.peak, now + n.start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.02);
    }

    // Release audio session promptly so iOS / AirPods music stays completely unaffected
    window.setTimeout(() => {
      if (sharedCtx && sharedCtx.state === 'running') {
        void sharedCtx.suspend().catch(() => {});
      }
    }, 620);
  } catch {}
}
