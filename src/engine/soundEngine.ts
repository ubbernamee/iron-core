/**
 * IRON CORE Studio Acoustic Engine 2.0 (Web Audio Physical Modeling + FM Synthesis)
 * Zero external audio files — 0ms latency, offline PWA & iOS Safari native.
 * Master bus: Warm Analog Saturation -> Subtle EQ -> Studio Compressor -> Micro-Room Stereo Reverb.
 */

export type SoundProfileId = 'titanium' | 'raw-iron' | 'braun';

const PROFILE_STORAGE_KEY = 'ironcore_sound_profile_v1';

interface ProfileTuning {
  gain: number;
  wetMix: number;
  brightHz: number;
  ironWeight: number; // 0.7 (light/clean) .. 1.35 (heavy cast iron)
  clickPitch: number;
}

const PROFILE_TUNINGS: Record<SoundProfileId, ProfileTuning> = {
  titanium: {
    gain: 0.94,
    wetMix: 0.24,
    brightHz: 4200,
    ironWeight: 1.0,
    clickPitch: 1.0,
  },
  'raw-iron': {
    gain: 1.0,
    wetMix: 0.30,
    brightHz: 5200,
    ironWeight: 1.28,
    clickPitch: 0.84,
  },
  braun: {
    gain: 0.72,
    wetMix: 0.14,
    brightHz: 2600,
    ironWeight: 0.72,
    clickPitch: 1.18,
  },
};

let activeProfile: SoundProfileId = (() => {
  try {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(PROFILE_STORAGE_KEY) : null;
    if (saved === 'titanium' || saved === 'raw-iron' || saved === 'braun') return saved;
  } catch {}
  return 'titanium';
})();

export function getSoundProfile(): SoundProfileId {
  return activeProfile;
}

export function setSoundProfile(profile: SoundProfileId): void {
  activeProfile = profile;
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, profile);
  } catch {}
  if (bus) {
    const t = PROFILE_TUNINGS[profile];
    bus.master.gain.setTargetAtTime(t.gain, bus.ctx.currentTime, 0.02);
    bus.wet.gain.setTargetAtTime(t.wetMix, bus.ctx.currentTime, 0.02);
  }
}

interface AudioBus {
  ctx: AudioContext;
  master: GainNode;
  dry: GainNode;
  wet: GainNode;
  noiseBuffer: AudioBuffer;
}

let bus: AudioBus | null = null;
let unlockRegistered = false;

function makeWarmSaturationCurve(drive = 1.6): Float32Array<ArrayBuffer> {
  const n = 1024;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = Math.tanh(x * drive) / Math.tanh(drive);
  }
  return curve;
}

function createNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * 0.5);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.95 * b2 + white * 0.048;
    data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.44) * 0.68));
  }
  return buffer;
}

function createStudioRoomImpulse(ctx: AudioContext): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  // 165ms damped studio room with distinct early reflections for physical space
  const length = Math.floor(sampleRate * 0.165);
  const impulse = ctx.createBuffer(2, length, sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const earlyBoost = i < sampleRate * 0.018 ? 1.35 : 1.0;
      const env = Math.pow(1 - t, 3.0) * earlyBoost;
      const raw = (Math.random() * 2 - 1) * env;
      lp = lp * 0.62 + raw * 0.38;
      data[i] = lp * (ch === 0 ? 0.96 : 1.0);
    }
  }
  return impulse;
}

function getBus(allowCreateWhenSuspended = false): AudioBus | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!bus || bus.ctx.state === 'closed') {
      const ctx = new AudioCtx();
      const tuning = PROFILE_TUNINGS[activeProfile];

      const dry = ctx.createGain();
      dry.gain.value = 1.0;

      const wet = ctx.createGain();
      wet.gain.value = tuning.wetMix;

      const convolver = ctx.createConvolver();
      convolver.buffer = createStudioRoomImpulse(ctx);

      // Gentle analog saturation for physical punch on iPhone speakers
      const shaper = ctx.createWaveShaper();
      shaper.curve = makeWarmSaturationCurve(1.45);
      shaper.oversample = '2x';

      // Subtle low-end warmth (+2dB @ 95Hz) & smooth high-shelf (-2dB @ 8.5kHz)
      const lowShelf = ctx.createBiquadFilter();
      lowShelf.type = 'lowshelf';
      lowShelf.frequency.value = 95;
      lowShelf.gain.value = 2.2;

      const highShelf = ctx.createBiquadFilter();
      highShelf.type = 'highshelf';
      highShelf.frequency.value = 8500;
      highShelf.gain.value = -2.0;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -13;
      compressor.knee.value = 16;
      compressor.ratio.value = 3.8;
      compressor.attack.value = 0.0025;
      compressor.release.value = 0.12;

      const master = ctx.createGain();
      master.gain.value = tuning.gain;

      dry.connect(shaper);
      wet.connect(convolver);
      convolver.connect(shaper);

      shaper.connect(lowShelf);
      lowShelf.connect(highShelf);
      highShelf.connect(compressor);
      compressor.connect(master);
      master.connect(ctx.destination);

      bus = {
        ctx,
        master,
        dry,
        wet,
        noiseBuffer: createNoiseBuffer(ctx),
      };
    }

    // On iOS Safari, AudioContext stays 'suspended' or 'interrupted' until a user gesture.
    // Never schedule oscillators while suspended — otherwise WebKit piles them at t=0
    // and blasts all queued splash sounds simultaneously on the first tap.
    if (bus.ctx.state !== 'running') {
      void bus.ctx.resume().catch(() => {});
      if (!allowCreateWhenSuspended) return null;
    }
    return bus;
  } catch {
    return null;
  }
}

export function initAudioUnlock(): void {
  if (unlockRegistered || typeof window === 'undefined') return;
  unlockRegistered = true;
  let primed = false;

  const unlock = () => {
    const b = getBus(true);
    if (!b) return;
    if (b.ctx.state !== 'running') {
      void b.ctx.resume().catch(() => {});
    }
    if (!primed) {
      primed = true;
      try {
        const silent = b.ctx.createBuffer(1, 1, 22050);
        const src = b.ctx.createBufferSource();
        src.buffer = silent;
        src.connect(b.ctx.destination);
        src.start(0);
      } catch {}
    }
  };

  const onVisible = () => {
    if (document.visibilityState === 'visible' && bus && bus.ctx.state !== 'running') {
      void bus.ctx.resume().catch(() => {});
    }
  };

  // Persistent passive listeners recover cleanly from iOS 'interrupted' state after calls/lock screen
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
  document.addEventListener('visibilitychange', onVisible);
}

function connectWithPan(b: AudioBus, node: AudioNode, pan = 0, wetSend = 0.2): void {
  if (typeof b.ctx.createStereoPanner === 'function' && Math.abs(pan) > 0.01) {
    const panner = b.ctx.createStereoPanner();
    panner.pan.value = Math.max(-0.85, Math.min(0.85, pan));
    node.connect(panner);
    panner.connect(b.dry);
    if (wetSend > 0) {
      const ws = b.ctx.createGain();
      ws.gain.value = wetSend;
      panner.connect(ws);
      ws.connect(b.wet);
    }
  } else {
    node.connect(b.dry);
    if (wetSend > 0) {
      const ws = b.ctx.createGain();
      ws.gain.value = wetSend;
      node.connect(ws);
      ws.connect(b.wet);
    }
  }
}

function triggerNoiseBurst(
  b: AudioBus,
  startTime: number,
  duration: number,
  filterType: BiquadFilterType,
  freq: number,
  q: number,
  gainPeak: number,
  wetSend = 0.18,
  pan = 0
): void {
  const src = b.ctx.createBufferSource();
  src.buffer = b.noiseBuffer;

  const filter = b.ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(freq, startTime);
  filter.Q.setValueAtTime(q, startTime);

  const g = b.ctx.createGain();
  g.gain.setValueAtTime(0.0001, startTime);
  g.gain.linearRampToValueAtTime(gainPeak, startTime + Math.min(0.002, duration * 0.25));
  g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  src.connect(filter);
  filter.connect(g);
  connectWithPan(b, g, pan, wetSend);

  const offset = Math.random() * 0.22;
  src.start(startTime, offset, duration + 0.01);
  src.stop(startTime + duration + 0.012);
}

/**
 * 1. Swiss Watch / Leica Mechanical Detent Click (tabs, dials, steppers)
 */
export function playMechanicalTick(enabled = true): void {
  if (!enabled) return;
  const b = getBus();
  if (!b) return;
  try {
    const now = b.ctx.currentTime;
    const t = PROFILE_TUNINGS[activeProfile];
    const jitter = 0.96 + Math.random() * 0.08;
    const pan = (Math.random() - 0.5) * 0.14;

    // Ultra-crisp 4ms mechanical escapement transient
    triggerNoiseBurst(
      b,
      now,
      activeProfile === 'braun' ? 0.0035 : 0.005,
      'bandpass',
      3400 * t.clickPitch * jitter,
      2.8,
      activeProfile === 'braun' ? 0.055 : 0.09,
      0.08,
      pan
    );

    // Damped titanium/ceramic housing resonance
    const osc = b.ctx.createOscillator();
    const lp = b.ctx.createBiquadFilter();
    const g = b.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(1040 * t.clickPitch * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(380 * t.clickPitch * jitter, now + 0.011);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(t.brightHz * 0.65, now);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(activeProfile === 'braun' ? 0.04 : 0.06, now + 0.001);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.014);

    osc.connect(lp);
    lp.connect(g);
    connectWithPan(b, g, pan, 0.06);
    osc.start(now);
    osc.stop(now + 0.016);
  } catch {}
}

/**
 * Helper: FM Metallic Partial Impact (authentic cast iron / calibrated steel ring)
 */
function triggerFmMetalStrike(
  b: AudioBus,
  startTime: number,
  carrierFreq: number,
  modRatio: number,
  modDepth: number,
  gainPeak: number,
  dur: number,
  pan = 0
): void {
  const carrier = b.ctx.createOscillator();
  const mod = b.ctx.createOscillator();
  const modGain = b.ctx.createGain();
  const outGain = b.ctx.createGain();

  carrier.type = 'sine';
  mod.type = 'sine';
  carrier.frequency.setValueAtTime(carrierFreq, startTime);
  carrier.frequency.exponentialRampToValueAtTime(carrierFreq * 0.96, startTime + dur);

  mod.frequency.setValueAtTime(carrierFreq * modRatio, startTime);
  modGain.gain.setValueAtTime(modDepth, startTime);
  modGain.gain.exponentialRampToValueAtTime(0.01, startTime + dur * 0.55);

  outGain.gain.setValueAtTime(0.0001, startTime);
  outGain.gain.linearRampToValueAtTime(gainPeak, startTime + 0.002);
  outGain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

  mod.connect(modGain);
  modGain.connect(carrier.frequency);
  carrier.connect(outGain);
  connectWithPan(b, outGain, pan, 0.28);

  carrier.start(startTime);
  mod.start(startTime);
  carrier.stop(startTime + dur + 0.012);
  mod.stop(startTime + dur + 0.012);
}

/**
 * 2. Calibrated IPF Steel & Urethane Barbell Plate Impact (FM metallic synthesis + micro-bounce rattle)
 */
export function playPlateClank(enabled = true, pitchMultiplier = 1): void {
  if (!enabled) return;
  const b = getBus();
  if (!b) return;
  try {
    const now = b.ctx.currentTime;
    const t = PROFILE_TUNINGS[activeProfile];
    const pm = Math.max(0.65, Math.min(1.5, pitchMultiplier));
    const pan = (Math.random() - 0.5) * 0.28;

    // Layer A: Sub-bass mass thud (plate seating on sleeve)
    const thudOsc = b.ctx.createOscillator();
    const thudLp = b.ctx.createBiquadFilter();
    const thudGain = b.ctx.createGain();
    thudOsc.type = 'triangle';
    thudOsc.frequency.setValueAtTime(118 * pm / Math.sqrt(t.ironWeight), now);
    thudOsc.frequency.exponentialRampToValueAtTime(42 * pm, now + 0.095);
    thudLp.type = 'lowpass';
    thudLp.frequency.setValueAtTime(320, now);
    thudGain.gain.setValueAtTime(0.0001, now);
    thudGain.gain.linearRampToValueAtTime(0.24 * t.ironWeight, now + 0.003);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    thudOsc.connect(thudLp);
    thudLp.connect(thudGain);
    connectWithPan(b, thudGain, pan, 0.2);
    thudOsc.start(now);
    thudOsc.stop(now + 0.13);

    // Layer B: FM Metallic Ring (inharmonic steel plate overtones)
    const baseMetal = 310 * pm;
    triggerFmMetalStrike(b, now, baseMetal, 2.76, 420 * t.ironWeight, 0.085, 0.18, pan);
    triggerFmMetalStrike(b, now, baseMetal * 2.18, 1.41, 260 * t.ironWeight, 0.048, 0.13, -pan * 0.5);

    // Layer C: Iron-on-chrome scrape transient
    triggerNoiseBurst(b, now, 0.015, 'bandpass', 2600 * pm, 3.0, 0.13 * t.ironWeight, 0.24, pan);

    // Layer D: Realistic secondary micro-rattle 24ms later (plate settling against collar)
    const bounceTime = now + 0.024;
    triggerFmMetalStrike(b, bounceTime, baseMetal * 1.12, 2.76, 180, 0.032 * t.ironWeight, 0.09, -pan * 0.4);
    triggerNoiseBurst(b, bounceTime, 0.008, 'bandpass', 3400 * pm, 3.4, 0.055 * t.ironWeight, 0.16, -pan * 0.4);
  } catch {}
}

/**
 * 3. Machined Collar Snap-Latch (3D lever-lock collar closing)
 */
export function playCollarLatch(enabled = true): void {
  if (!enabled) return;
  const b = getBus();
  if (!b) return;
  try {
    const now = b.ctx.currentTime;
    triggerNoiseBurst(b, now, 0.008, 'highpass', 3900, 1.5, 0.12, 0.16);
    triggerFmMetalStrike(b, now, 1380, 1.73, 380, 0.058, 0.055, 0.08);
    // Tiny secondary lock-pin click 14ms later
    triggerNoiseBurst(b, now + 0.014, 0.004, 'bandpass', 5200, 3.0, 0.06, 0.1, -0.08);
  } catch {}
}

/**
 * 4. Tactile Titanium Lock-In (Completing a Set — magnetic latch + studio glass confirmation)
 */
export function playSetSnap(enabled = true): void {
  if (!enabled) return;
  const b = getBus();
  if (!b) return;
  try {
    const now = b.ctx.currentTime;
    const t = PROFILE_TUNINGS[activeProfile];

    // Stage 1: Tight physical magnetic lock thump + crisp click
    const thump = b.ctx.createOscillator();
    const thumpG = b.ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(168, now);
    thump.frequency.exponentialRampToValueAtTime(56, now + 0.055);
    thumpG.gain.setValueAtTime(0.0001, now);
    thumpG.gain.linearRampToValueAtTime(0.19 * t.ironWeight, now + 0.002);
    thumpG.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    thump.connect(thumpG);
    connectWithPan(b, thumpG, 0, 0.12);
    thump.start(now);
    thump.stop(now + 0.07);

    triggerNoiseBurst(b, now, 0.006, 'bandpass', 4200, 2.6, 0.085, 0.14);

    // Stage 2: Warm studio harmonic confirmation (22ms later, subtle stereo spread)
    const t2 = now + 0.022;
    const voices = [
      { freq: 739.99, vol: 0.055, dur: 0.17, pan: -0.18 }, // F#5
      { freq: 1108.73, vol: 0.032, dur: 0.14, pan: 0.18 }, // C#6
    ];
    for (const v of voices) {
      const osc = b.ctx.createOscillator();
      const lp = b.ctx.createBiquadFilter();
      const g = b.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(v.freq, t2);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(t.brightHz * 0.65, t2);
      g.gain.setValueAtTime(0.0001, t2);
      g.gain.linearRampToValueAtTime(v.vol, t2 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t2 + v.dur);
      osc.connect(lp);
      lp.connect(g);
      connectWithPan(b, g, v.pan, 0.24);
      osc.start(t2);
      osc.stop(t2 + v.dur + 0.01);
    }
  } catch {}
}

/**
 * 5. Subtle Countdown Pulse (final 3 seconds of rest timer)
 */
export function playCountdownTick(enabled = true, secondsLeft = 3): void {
  if (!enabled) return;
  const b = getBus();
  if (!b) return;
  try {
    const now = b.ctx.currentTime;
    const freq = secondsLeft <= 1 ? 880 : secondsLeft === 2 ? 739.99 : 659.25;
    const osc = b.ctx.createOscillator();
    const lp = b.ctx.createBiquadFilter();
    const g = b.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1650, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.058, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
    osc.connect(lp);
    lp.connect(g);
    connectWithPan(b, g, 0, 0.22);
    osc.start(now);
    osc.stop(now + 0.11);
  } catch {}
}

/**
 * 6. Luxury Studio Rest-Over Bell (Warm Acoustic Glass-Titanium Triad with Stereo Spread)
 */
export function playRestCompleteChime(enabled = true): void {
  if (!enabled) return;
  const b = getBus();
  if (!b) return;
  try {
    const now = b.ctx.currentTime;
    const tTuning = PROFILE_TUNINGS[activeProfile];
    const voices = [
      { delay: 0.0, freq: 587.33, vol: 0.11, dur: 0.72, pan: -0.25 },
      { delay: 0.072, freq: 880.0, vol: 0.095, dur: 0.68, pan: 0.0 },
      { delay: 0.148, freq: 1174.66, vol: 0.078, dur: 0.85, pan: 0.25 },
    ];

    for (const v of voices) {
      const t = now + v.delay;
      const osc = b.ctx.createOscillator();
      const overtone = b.ctx.createOscillator();
      const lp = b.ctx.createBiquadFilter();
      const g = b.ctx.createGain();
      const og = b.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(v.freq, t);

      // Soft bell harmonic shimmer (2x frequency, fast decay)
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(v.freq * 2.002, t);
      og.gain.setValueAtTime(0.0001, t);
      og.gain.linearRampToValueAtTime(v.vol * 0.3, t + 0.004);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);

      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(tTuning.brightHz * 0.85, t);
      lp.frequency.exponentialRampToValueAtTime(920, t + v.dur);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v.vol, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + v.dur);

      osc.connect(lp);
      overtone.connect(og);
      og.connect(lp);
      lp.connect(g);
      connectWithPan(b, g, v.pan, 0.34);

      osc.start(t);
      overtone.start(t);
      osc.stop(t + v.dur + 0.02);
      overtone.stop(t + 0.21);
    }
  } catch {}
}

/**
 * 7. Prestige PR Chord (Warm Analog-Brass / Studio Shimmer + Bell Sparkle for New 1RM / PR)
 */
export function playPrChord(enabled = true): void {
  if (!enabled) return;
  const b = getBus();
  if (!b) return;
  try {
    const now = b.ctx.currentTime;

    // Warm sub-bass anchor (D3)
    const sub = b.ctx.createOscillator();
    const subG = b.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(146.83, now);
    subG.gain.setValueAtTime(0.0001, now);
    subG.gain.linearRampToValueAtTime(0.13, now + 0.024);
    subG.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
    sub.connect(subG);
    connectWithPan(b, subG, 0, 0.14);
    sub.start(now);
    sub.stop(now + 0.82);

    // Lush stereo-detuned Dmaj9 studio swell (D4, A4, E5, F#5)
    const chord = [
      { delay: 0.0, freq: 293.66, vol: 0.065, dur: 0.82, pan: -0.32 },
      { delay: 0.045, freq: 440.0, vol: 0.06, dur: 0.82, pan: 0.28 },
      { delay: 0.092, freq: 659.25, vol: 0.052, dur: 0.86, pan: -0.18 },
      { delay: 0.14, freq: 739.99, vol: 0.068, dur: 0.96, pan: 0.18 },
    ];

    for (const c of chord) {
      const t = now + c.delay;
      const lp = b.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(720, t);
      lp.frequency.exponentialRampToValueAtTime(3600, t + 0.095);
      lp.frequency.exponentialRampToValueAtTime(1050, t + c.dur);

      const g = b.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(c.vol, t + 0.022);
      g.gain.exponentialRampToValueAtTime(0.0001, t + c.dur);

      [-4.5, 4.5].forEach((cents) => {
        const osc = b.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(c.freq, t);
        osc.detune.setValueAtTime(cents, t);
        osc.connect(lp);
        osc.start(t);
        osc.stop(t + c.dur + 0.02);
      });

      lp.connect(g);
      connectWithPan(b, g, c.pan, 0.36);
    }

    // Subtle high titanium bell sparkle on top (A6)
    triggerFmMetalStrike(b, now + 0.16, 1760, 2.0, 90, 0.026, 0.45, 0.12);
  } catch {}
}
